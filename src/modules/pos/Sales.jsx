import { useEffect, useState } from "react";
import { yen } from "../../shared/tax.js";
import SaleDetail from "./SaleDetail.jsx";

const ACCENT = "#0F766E";
const today = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);

export default function Sales({ onBack }) {
  const [date, setDate] = useState(today());
  const [list, setList] = useState([]);
  const [show, setShow] = useState(null);

  async function load() {
    const r = await fetch(`/api/pos/sales?date=${date}`, { credentials: "include" });
    const j = await r.json();
    setList(j.ok ? j.data : []);
  }
  useEffect(() => { load(); }, [date]);

  // 日計：税率ごと・支払方法ごと
  const rates = { 10: { gross: 0, tax: 0 }, 8: { gross: 0, tax: 0 } };
  const methods = {};
  let total = 0;
  const voided = list.filter((s) => s.voided);
  for (const s of list) {
    if (s.voided) continue; // 取消済は売上に含めない
    total += s.total;
    methods[s.method] = (methods[s.method] || 0) + s.total;
    for (const g of s.groups) { rates[g.rate].gross += g.gross; rates[g.rate].tax += g.tax; }
  }

  return (
    <div className="page ledger">
      <div className="ledger-top">
        <button className="back-btn" onClick={onBack}>← ポスレジ</button>
        <h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>売上・日計</h2>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="search" style={{ maxWidth: 170, marginLeft: "auto" }} />
      </div>
      <div className="stat-pills">
        <span className="pill total">売上 {yen(total)}</span>
        <span className="pill">{list.length - voided.length}件</span>{voided.length > 0 && <span className="pill">取消 {voided.length}件</span>}
        <span className="pill">10%対象 {yen(rates[10].gross)}（内税 {yen(rates[10].tax)}）</span>
        <span className="pill">8%対象 {yen(rates[8].gross)}（内税 {yen(rates[8].tax)}）</span>
        {Object.entries(methods).map(([m, v]) => <span className="pill" key={m}>{m} {yen(v)}</span>)}
      </div>
      <div className="cust-list">
        {list.map((s) => (
          <button key={s.id} className={"cust-row" + (s.voided ? " is-void" : "")} onClick={() => setShow(s)}>
            <div className="cust-main">
              <span className="cust-code">{s.no}</span>
              <span className="cust-name">{new Date(s.createdAt).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })}　{s.mode === "takeout" ? "持ち帰り" : "店内"}</span>
              <span className="status st-prospect">{s.voided ? "取消済" : s.method}</span>
              <span style={{ marginLeft: "auto", fontWeight: 800 }}>{yen(s.total)}</span>
            </div>
            <div className="cust-sub">{s.items.map((i) => `${i.name}×${i.qty}`).join("、")}</div>
          </button>
        ))}
        {list.length === 0 && <p className="muted">この日の売上はありません。</p>}
      </div>
      {show && <SaleDetail sale={show} onClose={() => setShow(null)} onChanged={() => { setShow(null); load(); }} />}
    </div>
  );
}
