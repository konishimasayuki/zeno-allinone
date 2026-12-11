import { useEffect, useState } from "react";
import DocList from "../quote/DocList.jsx";
import DealDetail, { STAGES } from "./DealDetail.jsx";

const ACCENT = "#1657B0";
const yen = (n) => "¥" + (Number(n) || 0).toLocaleString();
const get = (u) => fetch(u, { credentials: "include" }).then((r) => r.json());

// 商談の一覧（段階で絞り込み）。行をタップすると商談詳細
export default function DealsPage() {
  const [deals, setDeals] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [phase, setPhase] = useState("すべて");
  const [deal, setDeal] = useState(null);
  const [quote, setQuote] = useState(null);
  async function load() { const o = (await get("/api/sales/overview")).data; setDeals(o.deals); setCustomers(o.customers); }
  useEffect(() => { load(); }, []);
  const list = deals.filter((d) => phase === "すべて" || d.phase === phase).sort((a, b) => (a.expectedDate || "9").localeCompare(b.expectedDate || "9"));
  return (
    <div className="page ledger">
      <div className="ledger-top"><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>商談詳細</h2>
        <button className="btn-primary sm" onClick={() => setDeal({ isNew: true })}>＋ 商談を追加</button></div>
      <div className="tabs">{["すべて", ...STAGES, "失注"].map((t) => <button key={t} className={"tab" + (phase === t ? " on" : "")} onClick={() => setPhase(t)}>{t}</button>)}</div>
      <div className="sl-card"><div className="sl-scroll"><table className="sl-tbl">
        <thead><tr><th>商談名</th><th>顧客</th><th>段階</th><th className="num">見込み金額</th><th className="num">確度</th><th>受注予定</th><th>担当</th></tr></thead>
        <tbody>{list.map((d) => (
          <tr key={d.id} onClick={() => setDeal(d)}><td><b>{d.title}</b></td><td>{d.customerName}</td><td>{d.phase}</td><td className="num">{yen(d.amount)}</td><td className="num">{d.probability}%</td><td>{d.expectedDate || "—"}</td><td>{d.owner || "—"}</td></tr>
        ))}{list.length === 0 && <tr><td colSpan={7} className="muted">該当する商談がありません。</td></tr>}</tbody>
      </table></div></div>
      {deal && <DealDetail deal={deal.isNew ? {} : deal} isNew={!!deal.isNew} customers={customers} onClose={() => setDeal(null)} onChanged={load} onQuote={(d) => { setDeal(null); setQuote(d); }} />}
      {quote && (
        <div className="sl-overlay"><div className="sl-overlay-bar"><button className="btn-ghost sm" onClick={() => setQuote(null)}>← 閉じる</button><b>{quote.customerName}｜{quote.title}</b></div>
          <DocList type="quote" prefill={quote} onBack={() => {}} onSwitch={() => {}} /></div>
      )}
    </div>
  );
}
