import { useEffect, useMemo, useRef, useState } from "react";
import { makeDbl } from "./fy.js";

// 残高試算表（月次・期間）── 弥生会計の「残高試算表」と同じ見せ方
//  期間(1〜12)・全期間／貸借対照表・損益計算書／科目のグループ開閉・計行／構成比／前期比較／単位切替／Excel(CSV)出力

const KEYS = ["carry", "debit", "credit", "balance", "prev"];
const zero = () => ({ carry: 0, debit: 0, credit: 0, balance: 0, prev: 0 });
const sumRows = (rows) => rows.reduce((t, r) => { for (const k of KEYS) t[k] += r[k] || 0; return t; }, zero());
const TYPES = [["asset", "資産の部"], ["liability", "負債の部"], ["equity", "純資産の部"]];
const PL_ORDER = ["売上高", "売上原価", "販管費", "営業外収益", "営業外費用"];
const UNITS = [["円", 1], ["千円", 1000], ["百万円", 1000000]];

function groupBy(rows, fn) {
  const m = new Map();
  for (const r of rows) { const k = fn(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
  return [...m.entries()];
}

// 科目ツリー → 表示行（フラット）。グループは開いている時は見出し行を空にして末尾に「計」行を出す（弥生と同じ）
function flatten(node, ctx, out) {
  const folded = ctx.collapsed.has(node.key) || (ctx.summary && node.accts);
  const total = sumRows(node.all);
  out.push({ kind: "head", key: node.key, label: node.label, level: node.level, vals: folded ? total : null, folded });
  if (folded) return;
  for (const k of node.kids || []) flatten(k, ctx, out);
  for (const r of node.accts || []) {
    out.push({ kind: "acct", key: r.code, label: r.name, level: node.level + 1, vals: r, code: r.code, virtual: r.virtual });
    if (ctx.dept && r.depts?.some((d) => d.name !== "指定なし")) {
      for (const d of r.depts) out.push({ kind: "dept", key: `${r.code}:${d.name}`, label: d.name, level: node.level + 2, vals: { ...d, prev: 0 } });
    }
  }
  out.push({ kind: "sum", key: `${node.key}:sum`, label: node.sumLabel || `[${node.label}] 計`, level: node.level, vals: total });
}

function buildBs(rows, ctx) {
  const out = [];
  const tot = {};
  for (const [type, tl] of TYPES) {
    const rs = rows.filter((r) => r.type === type && r.stmt === "bs");
    if (!rs.length) continue;
    const subs = groupBy(rs, (r) => r.sub || "その他").map(([sub, srs]) => {
      const groups = groupBy(srs, (r) => r.group);
      const flat = groups.length === 1 && groups[0][0] === sub;
      return {
        key: `${type}/${sub}`, label: sub, level: 1, all: srs,
        ...(flat ? { accts: srs } : { kids: groups.map(([g, grs]) => ({ key: `${type}/${sub}/${g}`, label: g, level: 2, all: grs, accts: grs })) }),
      };
    });
    flatten({ key: type, label: tl, sumLabel: `${tl.replace("の部", "")}合計`, level: 0, all: rs, kids: subs }, ctx, out);
    tot[type] = sumRows(rs);
  }
  if (tot.asset && (tot.liability || tot.equity)) {
    const l = tot.liability || zero(), e = tot.equity || zero();
    const v = {}; for (const k of KEYS) v[k] = l[k] + e[k];
    out.push({ kind: "profit", key: "le", label: "負債・純資産合計", level: 0, vals: v });
  }
  return { out, base: tot.asset?.balance || 0 };
}

function buildPl(rows, ctx) {
  const out = [];
  const rs = rows.filter((r) => r.stmt === "pl");
  const by = {}; for (const [sub, srs] of groupBy(rs, (r) => r.sub || "その他")) by[sub] = srs;
  const order = [...PL_ORDER, ...Object.keys(by).filter((s) => !PL_ORDER.includes(s))];
  const S = (s) => sumRows(by[s] || []);
  const lin = (terms) => { const v = {}; for (const k of ["carry", "balance", "prev"]) v[k] = terms.reduce((t, [sg, s]) => t + sg * S(s)[k], 0); return v; };
  const sign = (r) => (r.type === "revenue" ? 1 : -1);
  const extra = Object.keys(by).filter((s) => !PL_ORDER.includes(s));
  const net = () => { const v = {}; for (const k of ["carry", "balance", "prev"]) v[k] = rs.reduce((t, r) => t + sign(r) * r[k], 0); return v; };
  const profit = (key, label, v) => out.push({ kind: "profit", key, label, level: 0, vals: v });
  for (const s of order) {
    if (by[s]) flatten({ key: `pl/${s}`, label: s, level: 0, all: by[s], accts: by[s] }, ctx, out);
    if (s === "売上原価") profit("gp", "売上総利益", lin([[1, "売上高"], [-1, "売上原価"]]));
    if (s === "販管費") profit("op", "営業利益", lin([[1, "売上高"], [-1, "売上原価"], [-1, "販管費"]]));
    if (s === "営業外費用") profit("ord", "経常利益", lin([[1, "売上高"], [-1, "売上原価"], [-1, "販管費"], [1, "営業外収益"], [-1, "営業外費用"]]));
  }
  if (extra.length || rs.length) profit("ni", "当期純利益", net());
  return { out, base: S("売上高").balance };
}

const fmtYm = (ym) => (ym ? ym.replace("-", "/") : "");

export default function TrialBalance({ onOpen }) {
  const dbl = useRef(makeDbl()).current;
  const [fy, setFy] = useState(null);
  const [period, setPeriod] = useState(null);
  const [mode, setMode] = useState("month"); // month | all
  const [stmt, setStmt] = useState("bs");
  const [unit, setUnit] = useState(1);
  const [opt, setOpt] = useState({ dept: false, summary: false, compare: false, zero: true });
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [sel, setSel] = useState(null);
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
    const ctx = { collapsed, summary: opt.summary, dept: opt.dept };
    return stmt === "bs" ? buildBs(rows, ctx) : buildPl(rows, ctx);
  }, [data, stmt, opt, collapsed]);

  const selRow = data && sel ? data.rows.find((r) => r.code === sel) : null;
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

  if (err) return <p className="login-err">{err}</p>;
  if (!data) return <p className="muted">読み込み中…</p>;

  const fyOpts = Array.from({ length: 5 }, (_, i) => data.curFy - i);
  const startYm = (y) => `${y}-${String(data.startMonth).padStart(2, "0")}`;
  const endOf = (y) => { const m = data.startMonth; return m === 1 ? `${y}-12` : `${y + 1}-${String(m - 1).padStart(2, "0")}`; };
  const cell = (v, k, extra = "") => <td className={`num ${extra}${(Number(v?.[k]) || 0) < 0 ? " neg" : ""}`}>{num(v?.[k])}</td>;

  return (
    <div className="yz">
      <div className="yz-title">残高試算表（月次・期間）</div>

      <div className="yz-opts">
        <label><input type="checkbox" checked={opt.dept} onChange={() => setO("dept")} />部門内訳を表示</label>
        <label><input type="checkbox" checked={opt.summary} onChange={() => setO("summary")} />要約表示</label>
        <label><input type="checkbox" checked={opt.compare} onChange={() => setO("compare")} />前期比較表示</label>
        <label><input type="checkbox" checked={opt.zero} onChange={() => setO("zero")} />残高 0 を表示</label>
        <button type="button" className="yz-btn" onClick={exportCsv} style={{ marginLeft: "auto" }}>Excel(CSV)</button>
      </div>

      <div className="yz-bar">
        <label className="yz-sel">
          <span>期</span>
          <select value={fy} onChange={(e) => setFy(Number(e.target.value))}>
            {fyOpts.map((y) => <option key={y} value={y}>{fmtYm(startYm(y))}〜{fmtYm(endOf(y))}</option>)}
          </select>
        </label>
        <div className="yz-periods" role="group" aria-label="期間">
          <span className="yz-plabel">期間</span>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((p) => (
            <button type="button" key={p} className={p === period ? "on" : ""} onClick={() => setPeriod(p)}>{p}</button>
          ))}
        </div>
        <button type="button" className={`yz-btn${mode === "all" ? " on" : ""}`} onClick={() => setMode(mode === "all" ? "month" : "all")}>全期間</button>
        <label className="yz-sel">
          <span>単位</span>
          <select value={unit} onChange={(e) => setUnit(Number(e.target.value))}>{UNITS.map(([n, v]) => <option key={n} value={v}>{n}</option>)}</select>
        </label>
      </div>

      <div className="yz-head">{fmtYm(data.fyStartYm)}〜{fmtYm(data.fyEndYm)}期　<b>{fmtYm(data.monthYm)}</b>{mode === "all" ? "（期首からの累計）" : "（当月）"}</div>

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
                      {opt.compare && (r.kind === "dept" ? <><td className="num" /><td className="num" /></> : <>{cell(v, "prev")}<td className={`num${v.balance - v.prev < 0 ? " neg" : ""}`}>{num(v.balance - v.prev)}</td></>)}
                    </>
                  ) : <td colSpan={opt.compare ? 7 : 5} />}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="yz-detail">
        <div className="yz-dhead">{selRow ? <>{selRow.name} <span>[{selRow.depts.length}件]</span>　部門別内訳</> : "科目を選ぶと部門別の内訳を表示します（ダブルクリック／ダブルタップで勘定科目明細へ）"}</div>
        {selRow && (
          selRow.depts.length ? (
            <table className="yz-table">
              <thead><tr><th className="lbl">部門</th>{L.map((l) => <th key={l} className="num">{l}</th>)}<th className="num">構成比(%)</th></tr></thead>
              <tbody>
                {selRow.depts.map((d) => (
                  <tr key={d.name}>
                    <td className="lbl">{d.name}</td>
                    {cell(d, "carry")}{cell(d, "debit")}{cell(d, "credit")}{cell(d, "balance")}
                    <td className="num">{selRow.balance ? ((d.balance / selRow.balance) * 100).toFixed(2) : "0.00"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="muted" style={{ margin: 8 }}>この期間の動きはありません</p>
        )}
      </div>
    </div>
  );
}
