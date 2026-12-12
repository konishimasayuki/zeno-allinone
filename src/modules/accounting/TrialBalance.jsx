import AcctPrint from "./AcctPrint.jsx";
import PrintSlot from "./PrintSlot.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { fyLabel, makeDbl, fyOpt } from "./fy.js";

// 残高試算表（月次・期間）── 弥生会計の「残高試算表」と同じ見せ方
//  期間(1〜12)・全期間／貸借対照表・損益計算書／科目のグループ開閉・計行／構成比／前期比較／単位切替／Excel(CSV)出力

import { makeTree } from "./tree.js";

const KEYS = ["carry", "debit", "credit", "balance", "prev"];
const { buildBs, buildPl } = makeTree(KEYS, ["carry", "balance", "prev"]);
const UNITS = [["円", 1], ["千円", 1000], ["百万円", 1000000]];

const fmtYm = (ym) => (ym ? ym.replace("-", "/") : "");

export default function TrialBalance({ firstFy, onOpen }) {
  const dbl = useRef(makeDbl()).current;
  const [fy, setFy] = useState(null);
  const [period, setPeriod] = useState(null);
  const [mode, setMode] = useState("month"); // month | all
  const [stmt, setStmt] = useState("bs");
  const [unit, setUnit] = useState(1);
  const [opt, setOpt] = useState({ summary: false, compare: false, zero: true });
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [sel, setSel] = useState(null);
  const [printing, setPrinting] = useState(false);
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (data && data.fy === fy && data.period === period && data.mode === mode) return;
    let alive = true;
    const q = new URLSearchParams({ mode });
    if (fy != null) q.set("fy", fy);
    if (period != null) q.set("period", period);
    fetch(`/api/accounting/journal/trial?${q}`, { credentials: "include" })
      .then((r) => r.json())
      .then((j) => {
        if (!alive) return;
        if (!j.ok) { setErr("試算表を読み込めませんでした"); return; }
        setErr(""); setData(j.data); setFy(j.data.fy); setPeriod(j.data.period);
      })
      .catch(() => alive && setErr("試算表を読み込めませんでした"));
    return () => { alive = false; };
  }, [fy, period, mode, data]);

  const { out, base } = useMemo(() => {
    if (!data) return { out: [], base: 0 };
    const rows = data.rows.filter((r) => opt.zero || KEYS.slice(0, 4).some((k) => r[k]) || (opt.compare && r.prev));
    const ctx = { collapsed, summary: opt.summary };
    return stmt === "bs" ? buildBs(rows, ctx) : buildPl(rows, ctx);
  }, [data, stmt, opt, collapsed]);

  const L = mode === "month" ? ["前月繰越", "当月借方", "当月貸方", "当月残高"] : ["前期繰越", "当期借方", "当期貸方", "当期残高"];
  const num = (v) => { const n = Math.round((Number(v) || 0) / unit); return n.toLocaleString(); };
  const pct = (v) => (base ? (((Number(v) || 0) / base) * 100).toFixed(2) : "0.00");
  const toggle = (key) => setCollapsed((p) => { const n = new Set(p); n.has(key) ? n.delete(key) : n.add(key); return n; });
  const setO = (k) => setOpt((p) => ({ ...p, [k]: !p[k] }));

  function exportCsv() {
    const head = ["勘定科目", ...L, "構成比(%)", ...(opt.compare ? ["前年同期残高", "増減"] : [])];
    const lines = [head];
    for (const r of out) {
      const v = r.vals; const pad = "　".repeat(r.level);
      if (!v) { lines.push([pad + r.label]); continue; }
      const blank = r.kind === "profit";
      lines.push([pad + r.label, v.carry, blank ? "" : v.debit, blank ? "" : v.credit, v.balance, pct(v.balance), ...(opt.compare ? [v.prev, v.balance - v.prev] : [])]);
    }
    const csv = lines.map((l) => l.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿", csv], { type: "text/csv" }));
    a.download = `残高試算表_${data.monthYm}_${mode === "month" ? "月次" : "期間"}_${stmt === "bs" ? "貸借対照表" : "損益計算書"}.csv`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  const printRows = () => {
    const d = (v) => Math.round((Number(v) || 0) / unit);
    return out.map((r) => {
      const v = r.vals;
      if (!v) return { kind: r.kind === "head" ? "head" : "row", level: r.level, c: [r.kind === "head" ? `[${r.label}]` : r.label] };
      const blank = r.kind === "profit";
      const label = r.kind === "head" ? `[${r.label}]` : r.label;
      return { kind: r.kind === "sum" ? "sum" : r.kind === "profit" ? "total" : r.kind === "head" ? "head" : "acct", level: r.level, c: [label, d(v.carry), blank ? "" : d(v.debit), blank ? "" : d(v.credit), d(v.balance), pct(v.balance), ...(opt.compare ? [d(v.prev), d(v.balance - v.prev)] : [])] };
    });
  };

  if (err) return <p className="login-err">{err}</p>;
  if (!data) return <p className="muted">読み込み中…</p>;

  const fyOpts = Array.from({ length: 5 }, (_, i) => data.curFy - i);
  const startYm = (y) => `${y}-${String(data.startMonth).padStart(2, "0")}`;
  const endOf = (y) => { const m = data.startMonth; return m === 1 ? `${y}-12` : `${y + 1}-${String(m - 1).padStart(2, "0")}`; };
  const cell = (v, k, extra = "") => <td className={`num ${extra}${(Number(v?.[k]) || 0) < 0 ? " neg" : ""}`}>{num(v?.[k])}</td>;

  return (
    <div className="yz">
      <div className="yz-title">残高試算表（月次・期間）</div>
      <PrintSlot><button type="button" className="yz-btn" onClick={() => setPrinting(true)}>印刷</button></PrintSlot>

      <div className="yz-opts">
        <label><input type="checkbox" checked={opt.summary} onChange={() => setO("summary")} />要約表示</label>
        <label><input type="checkbox" checked={opt.compare} onChange={() => setO("compare")} />前期比較表示</label>
        <label><input type="checkbox" checked={opt.zero} onChange={() => setO("zero")} />残高 0 を表示</label>
      </div>

      <div className="yz-bar">
        <label className="yz-sel">
          <span>期</span>
          <select value={fy} onChange={(e) => setFy(Number(e.target.value))}>
            {fyOpts.map((y) => <option key={y} value={y}>{fyOpt(y, data.startMonth, firstFy)}</option>)}
          </select>
        </label>
        <div className="yz-periods" role="group" aria-label="期間">
          <span className="yz-plabel">期間</span>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((p) => (
            <button type="button" key={p} className={mode === "all" || p === period ? "on" : ""} title={`第${p}期間（${((data.startMonth + p - 2) % 12) + 1}月）`} onClick={() => { setMode("month"); setPeriod(p); }}>{((data.startMonth + p - 2) % 12) + 1}月</button>
          ))}
        </div>
        <button type="button" className={`yz-btn${mode === "all" ? " on" : ""}`} onClick={() => setMode(mode === "all" ? "month" : "all")}>全期間</button>
        <label className="yz-sel">
          <span>単位</span>
          <select value={unit} onChange={(e) => setUnit(Number(e.target.value))}>{UNITS.map(([n, v]) => <option key={n} value={v}>{n}</option>)}</select>
        </label>
      </div>

      <div className="yz-head">{fyLabel(data.fy, data.startMonth, firstFy)}　<b>{fmtYm(data.monthYm)}</b>{mode === "all" ? "（期首からの累計）" : "（当月）"}</div>

      <div className="yz-tabs">
        <button type="button" className={stmt === "bs" ? "on" : ""} onClick={() => setStmt("bs")}>貸借対照表</button>
        <button type="button" className={stmt === "pl" ? "on" : ""} onClick={() => setStmt("pl")}>損益計算書</button>
      </div>

      <div className="yz-scroll">
        <table className="yz-table">
          <thead>
            <tr>
              <th className="lbl">勘定科目</th>
              {L.map((l) => <th key={l} className="num">{l}</th>)}
              <th className="num">構成比(%)</th>
              {opt.compare && <><th className="num">前年同期残高</th><th className="num">増減</th></>}
            </tr>
          </thead>
          <tbody>
            {out.length === 0 && <tr><td colSpan={opt.compare ? 8 : 6} className="muted" style={{ padding: 18 }}>表示する科目がありません</td></tr>}
            {out.map((r) => {
              const v = r.vals;
              const isAcct = r.kind === "acct";
              return (
                <tr key={r.key} className={`k-${r.kind}${isAcct && sel === r.code ? " sel" : ""}${isAcct && !r.virtual ? " yz-dbl" : ""}`} onClick={isAcct && !r.virtual ? () => { setSel(r.code); dbl(r.code, () => onOpen?.(r.code, { fy: data.fy, from: mode === "all" ? 1 : period, to: period })); } : undefined}>
                  <td className="lbl" style={{ "--lv": r.level }}>
                    {r.kind === "head" ? (
                      <button type="button" className="yz-fold" onClick={() => toggle(r.key)} aria-label={r.folded ? "開く" : "閉じる"}>{r.folded ? "⊞" : "⊟"}<span className="yz-ico">📁</span>[{r.label}]</button>
                    ) : isAcct ? <><span className="yz-doc" />{r.label}</> : r.label}
                  </td>
                  {v ? (
                    <>
                      {cell(v, "carry")}
                      {r.kind === "profit" ? <td className="num" /> : cell(v, "debit")}
                      {r.kind === "profit" ? <td className="num" /> : cell(v, "credit")}
                      {cell(v, "balance")}
                      <td className="num">{pct(v.balance)}</td>
                      {opt.compare && <>{cell(v, "prev")}<td className={`num${v.balance - v.prev < 0 ? " neg" : ""}`}>{num(v.balance - v.prev)}</td></>}
                    </>
                  ) : <td colSpan={opt.compare ? 7 : 5} />}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="yz-bar yz-export">
        <span style={{ fontSize: 13, fontWeight: 700 }}>CSV出力</span>
        <button type="button" className="yz-btn" onClick={exportCsv}>Excel(CSV)</button>
      </div>

      {printing && (
        <AcctPrint
          title="残高試算表" landscape={opt.compare}
          period={`${fyLabel(data.fy, data.startMonth, firstFy)}　${fmtYm(data.monthYm)}${mode === "all" ? "（期首からの累計）" : "（当月）"}　${stmt === "bs" ? "貸借対照表" : "損益計算書"}`}
          note={unit === 1 ? "" : `単位：${UNITS.find(([, v]) => v === unit)?.[0] || ""}`}
          columns={[{ label: "勘定科目", w: "auto" }, ...L.map((l) => ({ label: l, num: true, w: "26mm" })), { label: "構成比(%)", w: "20mm", num: false }, ...(opt.compare ? [{ label: "前年同期残高", num: true, w: "26mm" }, { label: "増減", num: true, w: "24mm" }] : [])]}
          rows={printRows()} direct onClose={() => setPrinting(false)}
        />
      )}
    </div>
  );
}
