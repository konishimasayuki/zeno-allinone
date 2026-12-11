import AcctPrint from "./AcctPrint.jsx";
import PrintSlot from "./PrintSlot.jsx";
import { useMemo, useRef, useState } from "react";
import AccountSelect from "./AccountSelect.jsx";
import { addYm, fmtYm, fyLabel, fyList, fyOfYm, fyStartYm, makeDbl, nowYm, periodOfYm, fyOpt } from "./fy.js";
import { GROUP, makeTree } from "./tree.js";

// 月次推移表（弥生会計の「月次推移表」）── 月ごとの残高の推移を、貸借対照表・損益計算書の両方で見る
//  貸借対照表：期首繰越と各月末の残高　／　損益計算書：各月の発生額（「累計」に切替可）と合計
//  科目名や月の数字をダブルクリック（スマホはダブルタップ）→ 勘定科目明細へ
const MK = Array.from({ length: 12 }, (_, i) => `m${i + 1}`);
const KEYS = ["open", ...MK, "total"];
const { buildBs, buildPl } = makeTree(KEYS, KEYS);
const UNITS = [["円", 1], ["千円", 1000], ["百万円", 1000000]];

export default function MonthlyTrend({ firstFy, journals, accounts, startMonth, go }) {
  const fys = useMemo(() => fyList(journals, startMonth), [journals, startMonth]);
  const [fy, setFy] = useState(fyOfYm(nowYm(), startMonth));
  const [stmt, setStmt] = useState("bs");
  const [plMode, setPlMode] = useState("month"); // month=月別発生額 / cum=累計
  const [unit, setUnit] = useState(1);
  const [opt, setOpt] = useState({ summary: false, zero: false });
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [scope, setScope] = useState("all");
  const [exCode, setExCode] = useState("");
  const dbl = useRef(makeDbl()).current;

  const startYm = fyStartYm(fy, startMonth);
  const months = Array.from({ length: 12 }, (_, i) => addYm(startYm, i));

  // 科目ごとの 期首繰越・月別の動き を仕訳から集計
  const rows = useMemo(() => {
    const acc = Object.fromEntries(accounts.map((a) => [a.code, a]));
    const open = {}, mv = {};
    let prior = 0; // 期首より前の損益累計（繰越利益剰余金へ）
    for (const j of journals) {
      const ym = (j.date || "").slice(0, 7);
      if (ym > months[11]) continue;
      for (const l of j.lines || []) {
        const a = acc[l.accountCode]; if (!a) continue;
        const amt = Number(l.amount) || 0, s = (l.side === a.side ? 1 : -1) * amt;
        if (ym < startYm) { if (a.stmt === "bs") open[a.code] = (open[a.code] || 0) + s; else prior += (l.side === "credit" ? 1 : -1) * amt; continue; }
        (mv[a.code] ||= Array(12).fill(0))[periodOfYm(ym, startMonth) - 1] += s;
      }
    }
    const out = [];
    for (const a of accounts) {
      const m = mv[a.code] || Array(12).fill(0);
      const o = (open[a.code] || 0) + (a.code === "302" ? prior : 0);
      const v = { open: o, total: 0 };
      let cum = 0;
      m.forEach((x, i) => {
        cum += x;
        if (a.stmt === "bs") v[MK[i]] = o + cum; // 月末残高
        else v[MK[i]] = plMode === "cum" ? cum : x; // 損益：月別 or 累計
      });
      if (a.stmt === "pl") { v.open = 0; v.total = cum; }
      out.push({ code: a.code, name: a.name, type: a.type, stmt: a.stmt, sub: a.sub || "", group: GROUP[a.code] || a.sub || "その他", ...v });
    }
    if (prior && !acc["302"]) out.push({ code: "302", name: "繰越利益剰余金", type: "equity", stmt: "bs", sub: "純資産", group: "利益剰余金", open: prior, total: 0, ...Object.fromEntries(MK.map((k) => [k, prior])) });
    // 当期純利益（純資産の部に組み入れ。貸借を一致させる）
    const ni = { open: 0, total: 0 }; let c = 0;
    for (let i = 0; i < 12; i++) {
      for (const a of accounts) if (a.stmt === "pl") c += (a.type === "revenue" ? 1 : -1) * (mv[a.code]?.[i] || 0);
      ni[MK[i]] = c;
    }
    out.push({ code: "NI", name: "当期純利益", type: "equity", stmt: "bs", sub: "純資産", group: "利益剰余金", virtual: true, ...ni });
    return out;
  }, [journals, accounts, fy, startMonth, plMode]); // eslint-disable-line

  const cols = stmt === "bs" ? ["open", ...MK] : [...MK, "total"];
  const colLabel = (k) => (k === "open" ? "期首繰越" : k === "total" ? "合計" : `${Number(months[Number(k.slice(1)) - 1].slice(5))}月`);
  const { out } = useMemo(() => {
    const rs = rows.filter((r) => r.stmt === stmt && (opt.zero || cols.some((k) => r[k])));
    const ctx = { collapsed, summary: opt.summary, dept: false };
    return stmt === "bs" ? buildBs(rs, ctx) : buildPl(rs, ctx);
  }, [rows, stmt, opt, collapsed]); // eslint-disable-line

  const num = (v) => Math.round((Number(v) || 0) / unit).toLocaleString();
  const toggle = (key) => setCollapsed((p) => { const n = new Set(p); n.has(key) ? n.delete(key) : n.add(key); return n; });
  const open = (code, from, to) => go("ledger", { code, fy, from, to });
  const stAccts = accounts.filter((a) => a.stmt === stmt);
  const exAcct = stAccts.find((a) => a.code === exCode) || stAccts[0];

  const [printing, setPrinting] = useState(false);
  function exportCsv() {
    const lines = [["勘定科目", ...cols.map(colLabel)]];
    for (const r of out) {
      if (scope === "one" ? !(r.kind === "acct" && r.code === exAcct?.code) : false) continue;
      lines.push([r.label, ...cols.map((k) => (r.vals ? r.vals[k] : ""))]);
    }
    const csv = lines.map((l) => l.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿", csv], { type: "text/csv" }));
    a.download = `月次推移表_${fmtYm(startYm)}_${stmt === "bs" ? "貸借対照表" : "損益計算書"}${scope === "one" ? `_${exAcct?.name}` : ""}.csv`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  return (
    <div className="yz">
      <div className="yz-title">月次推移表（月ごとの残高推移）</div>

      <div className="yz-bar">
        <label className="yz-sel"><span>期</span>
          <select value={fy} onChange={(e) => setFy(Number(e.target.value))}>
            {fys.map((y) => <option key={y} value={y}>{fyOpt(y, startMonth, firstFy)}</option>)}
          </select>
        </label>
        <label className="yz-sel"><span>単位</span>
          <select value={unit} onChange={(e) => setUnit(Number(e.target.value))}>{UNITS.map(([n, v]) => <option key={n} value={v}>{n}</option>)}</select>
        </label>
        {stmt === "pl" && (
          <label className="yz-sel"><span>表示</span>
            <select value={plMode} onChange={(e) => setPlMode(e.target.value)}><option value="month">月ごとの発生額</option><option value="cum">累計（積上げ）</option></select>
          </label>
        )}
      </div>
      <div className="yz-opts">
        <label><input type="checkbox" checked={opt.summary} onChange={() => setOpt((p) => ({ ...p, summary: !p.summary }))} />要約表示</label>
        <label><input type="checkbox" checked={opt.zero} onChange={() => setOpt((p) => ({ ...p, zero: !p.zero }))} />残高 0 を表示</label>
      </div>

      <div className="yz-tabs">
        <button type="button" className={stmt === "bs" ? "on" : ""} onClick={() => setStmt("bs")}>貸借対照表</button>
        <button type="button" className={stmt === "pl" ? "on" : ""} onClick={() => setStmt("pl")}>損益計算書</button>
      </div>

      <div className="yz-scroll">
        <table className="yz-table" style={{ minWidth: 150 + cols.length * 96 }}>
          <thead><tr><th className="lbl">勘定科目</th>{cols.map((k) => <th key={k} className="num">{colLabel(k)}</th>)}</tr></thead>
          <tbody>
            {out.length === 0 && <tr><td colSpan={cols.length + 1} className="muted" style={{ padding: 18 }}>表示する科目がありません</td></tr>}
            {out.map((r) => {
              const v = r.vals, isAcct = r.kind === "acct" && !r.virtual;
              return (
                <tr key={r.key} className={`k-${r.kind}${isAcct ? " yz-dbl" : ""}`}>
                  <td className="lbl" style={{ "--lv": r.level }} onClick={isAcct ? () => dbl(`${r.code}:L`, () => open(r.code, 1, 12)) : undefined}>
                    {r.kind === "head" ? <button type="button" className="yz-fold" onClick={() => toggle(r.key)}>{r.folded ? "⊞" : "⊟"}<span className="yz-ico">📁</span>[{r.label}]</button>
                      : r.kind === "acct" ? <><span className="yz-doc" />{r.label}</> : r.label}
                  </td>
                  {v ? cols.map((k) => (
                    <td key={k} className={`num${(v[k] || 0) < 0 ? " neg" : ""}`} onClick={isAcct ? () => dbl(`${r.code}:${k}`, () => (k.startsWith("m") ? open(r.code, Number(k.slice(1)), Number(k.slice(1))) : open(r.code, 1, 12))) : undefined}>{num(v[k])}</td>
                  )) : <td colSpan={cols.length} />}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted" style={{ fontSize: 11.5, margin: 0 }}>
        {stmt === "bs" ? "貸借対照表は、期首繰越と各月末時点の残高です。" : plMode === "month" ? "損益計算書は、各月の発生額と期の合計です。" : "損益計算書は、期首からの累計です。"}
        科目名や月の数字をダブルクリック（スマホはダブルタップ）すると勘定科目明細を開きます。
      </p>

      <PrintSlot><button type="button" className="yz-btn" onClick={() => setPrinting(true)}>印刷</button></PrintSlot>
      <div className="yz-bar yz-export">
        <span style={{ fontSize: 13, fontWeight: 700 }}>CSV出力</span>
        <label className="yz-sel"><span>範囲</span>
          <select value={scope} onChange={(e) => setScope(e.target.value)}><option value="all">全科目</option><option value="one">指定科目</option></select>
        </label>
        {scope === "one" && <AccountSelect accounts={stAccts} value={exAcct?.code || ""} onChange={setExCode} />}
        <button type="button" className="yz-btn" onClick={exportCsv}>Excel(CSV)</button>
      </div>
      {printing && (
        <AcctPrint
          title="月次残高推移表" landscape perPage={30}
          period={`${fyLabel(fy, startMonth, firstFy)}期　${stmt === "bs" ? "貸借対照表" : "損益計算書"}`}
          note={unit === 1 ? "" : `単位：${UNITS.find(([, v]) => v === unit)?.[0] || ""}`}
          columns={[{ label: "勘定科目", w: "36mm" }, ...cols.map((k) => ({ label: colLabel(k), num: true }))]}
          rows={out.map((r) => ({
            kind: r.kind === "head" ? "head" : r.kind === "sum" ? "sum" : r.kind === "profit" ? "total" : "acct", level: r.level,
            c: [r.kind === "head" ? `[${r.label}]` : r.label, ...cols.map((k) => (r.vals ? Math.round((Number(r.vals[k]) || 0) / unit) : ""))],
          }))}
          onClose={() => setPrinting(false)}
        />
      )}
    </div>
  );
}
