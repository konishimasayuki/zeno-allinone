import { useEffect, useState } from "react";
import CashFlow from "./CashFlow.jsx";
import { useAuth } from "../../core/auth/AuthContext.jsx";

const ACCENT = "#0B6E52";
const yenM = (n) => (Math.round(n / 1000)).toLocaleString();
const yen = (n) => "¥" + (Math.round(Number(n)) || 0).toLocaleString();
const get = (u) => fetch(u, { credentials: "include" }).then((r) => r.json());

function Forecast() {
  const { user } = useAuth();
  const [d, setD] = useState(null);
  useEffect(() => {
    (async () => {
      let j = await get("/api/accounting/cashflow/forecast");
      if (user.company === "TEST" && j.ok && j.data.rows.every((r) => !r.sales && !r.payroll)) {
        await fetch("/api/accounting/journal/seed", { method: "POST", credentials: "include" });
        await fetch("/api/accounting/cashflow/seed", { method: "POST", credentials: "include" });
        j = await get("/api/accounting/cashflow/forecast");
      }
      setD(j.ok ? j.data : null);
    })();
  }, []);
  if (!d) return <div className="page"><p className="muted">読み込み中…</p></div>;
  const L = [["月初残高", "open"], ["売上の入金", "sales", 1], ["仕入の支払", "purchase", -1], ["給与・賞与", "payroll", -1], ["経費・家賃", "expense", -1], ["納税・社保", "tax", -1], ["月末残高", "close"]];
  const max = Math.max(1, ...d.rows.map((r) => Math.max(0, r.close)));
  function csv() {
    const rows = [["（単位：円）", ...d.rows.map((r) => r.ym)], ...L.map(([n, k, s]) => [n, ...d.rows.map((r) => (s === -1 ? -r[k] : r[k]))])];
    const blob = new Blob(["﻿" + rows.map((r) => r.map((v) => `"${v}"`).join(",")).join("\r\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "資金繰り表.csv"; a.click();
  }
  return (
    <div className="page ledger">
      <div className="ledger-top"><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>資金繰り表</h2><button className="btn-ghost sm" onClick={csv}>Excel出力</button></div>
      <div className="sl-kpis">
        <div className="sl-kpi"><span>現在の現金・預金残高</span><b>{yen(d.cash)}</b></div>
        <div className="sl-kpi"><span>今月の入金予定</span><b>{yen(d.rows[0].sales)}</b></div>
        <div className={"sl-kpi" + (d.lowest.close < 0 ? " overdue" : "")}><span>最も残高が少ない月</span><b>{Number(d.lowest.ym.slice(5))}月</b><i>{yen(d.lowest.close)}</i></div>
        <div className="sl-kpi"><span>期間</span><b>{d.rows.length}か月</b></div>
      </div>
      <div className="sl-card"><h4>資金繰り表（単位：千円）</h4>
        <div className="sl-scroll"><table className="sl-tbl" style={{ cursor: "default" }}>
          <thead><tr><th />{d.rows.map((r) => <th key={r.ym} className="num">{r.ym.slice(0, 4)}/{Number(r.ym.slice(5))}月</th>)}</tr></thead>
          <tbody>{L.map(([n, k, s]) => (
            <tr key={k} style={k === "open" || k === "close" ? { fontWeight: 800 } : undefined}><td>{n}</td>
              {d.rows.map((r) => { const v = s === -1 ? -r[k] : r[k]; return <td key={r.ym} className="num" style={{ color: v < 0 && (k === "close" || k === "open") ? "#B23A48" : r.ym === d.lowest.ym && k === "close" ? "#B23A48" : undefined }}>{yenM(v)}</td>; })}</tr>
          ))}</tbody>
        </table></div>
      </div>
      <div className="sl-grid2">
        <div className="sl-card"><h4>残高の推移</h4>
          {d.rows.map((r) => <div key={r.ym} className="sl-bar"><span>{Number(r.ym.slice(5))}月</span><i style={{ width: `${Math.max(3, Math.max(0, r.close) / max * 100)}%`, background: r.ym === d.lowest.ym ? "#B23A48" : ACCENT }} /><b>{yenM(r.close)}千円</b></div>)}</div>
        <div className="sl-card"><h4>AIの提案</h4><p style={{ fontSize: 13, lineHeight: 1.7, margin: 0 }}>{d.tip}</p>
          <p className="muted" style={{ fontSize: 11.5, marginTop: 8 }}>現金残高は仕訳から、入金・支払は「入出金予定」と未回収の請求書（支払期限月）から集計しています。</p></div>
      </div>
    </div>
  );
}

export default function CashPage() {
  const [tab, setTab] = useState("table");
  return (
    <div>
      <div className="tabs" style={{ margin: "14px 20px 0" }}>
        {[["table", "資金繰り表"], ["plan", "入出金予定"]].map(([k, l]) => <button key={k} className={"tab" + (tab === k ? " on" : "")} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {tab === "table" ? <Forecast /> : <CashFlow onBack={() => {}} />}
    </div>
  );
}
