import { useEffect, useMemo, useState } from "react";
import { DocPrint, makeReceiptDoc } from "../quote/DocView.jsx";

const ACCENT = "#1657B0";
const yen = (n) => "¥" + (Number(n) || 0).toLocaleString();
const today = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());

// 状態：入金待ち／一部入金／入金済み／期限切れ
export function invState(d, t = today()) {
  const paid = d.paid || 0;
  if (paid >= d.total) return "入金済み";
  if (d.dueDate && d.dueDate < t) return "期限切れ";
  return paid > 0 ? "一部入金" : "入金待ち";
}
const CLS = { 入金待ち: "prospect", 一部入金: "partial", 入金済み: "active", 期限切れ: "overdue" };

export default function Receivables() {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("すべて");
  const [sel, setSel] = useState(null);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today());
  const [method, setMethod] = useState("振込");
  const [rcpt, setRcpt] = useState(null);

  async function load() {
    let j = await call("/api/quote/docs?type=invoice", "GET");
    setDocs(j.ok ? j.data : []); setLoading(false);
  }
  useEffect(() => { load(); }, []);

  const rows = useMemo(() => docs.map((d) => ({ ...d, st: invState(d) })), [docs]);
  const sum = (st) => { const l = rows.filter((d) => d.st === st); return [l.length, l.reduce((s, d) => s + d.total - (d.paid || 0), 0)]; };
  const shown = tab === "すべて" ? rows : rows.filter((d) => d.st === tab);
  const cur = rows.find((d) => d.id === sel);
  const overdue = rows.filter((d) => d.st === "期限切れ");
  const remain = cur ? cur.total - (cur.paid || 0) : 0;

  async function pay() {
    const j = await call(`/api/quote/docs/${cur.id}`, "POST", { action: "pay", amount: Number(amount) || remain, date, method });
    if (j.ok) { setAmount(""); load(); }
  }
  async function unpay(i) { if (confirm("この入金を取り消しますか？")) { await call(`/api/quote/docs/${cur.id}`, "POST", { action: "unpay", index: i }); load(); } }
  function dun(d) {
    const body = `${d.customerName} 御中\n\nいつもお世話になっております。\n請求書 ${d.no}（${d.subject || ""}）のお支払期限（${d.dueDate}）を過ぎておりますが、ご入金の確認が取れておりません。\n未入金額：${yen(d.total - (d.paid || 0))}\n行き違いの場合はご容赦ください。ご確認をお願いいたします。`;
    window.open(`mailto:?subject=${encodeURIComponent(`【お支払いのご確認】${d.no}`)}&body=${encodeURIComponent(body)}`);
  }

  return (
    <div className="page ledger">
      <div className="ledger-top"><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>請求・入金管理</h2></div>
      {loading ? <p className="muted">読み込み中…</p> : (
        <>
          <div className="sl-kpis">
            {["入金待ち", "一部入金", "期限切れ", "入金済み"].map((s) => { const [n, a] = sum(s); return (
              <button key={s} className={"sl-kpi " + CLS[s]} onClick={() => setTab(s)}><span>{s}</span><b>{n}件</b><i>{s === "入金済み" ? "" : "残 "}{yen(s === "入金済み" ? rows.filter((d) => d.st === s).reduce((x, d) => x + d.total, 0) : a)}</i></button>); })}
          </div>

          {overdue.length > 0 && (
            <div className="sl-card sl-dun"><h4>督促の候補（期限切れ {overdue.length}件）</h4>
              {overdue.map((d) => <p key={d.id} className="sl-li"><b>{d.customerName}</b> {d.no} ／ 期限 {d.dueDate} ／ 残 {yen(d.total - (d.paid || 0))} <button className="btn-ghost sm" onClick={() => dun(d)}>督促メール</button></p>)}
            </div>
          )}

          <div className="tabs">{["すべて", "入金待ち", "一部入金", "期限切れ", "入金済み"].map((t) => <button key={t} className={"tab" + (tab === t ? " on" : "")} onClick={() => setTab(t)}>{t}</button>)}</div>
          <div className="sl-grid2">
            <div className="sl-card"><div className="sl-scroll"><table className="sl-tbl">
              <thead><tr><th>請求書</th><th>顧客</th><th>期限</th><th className="num">請求額</th><th className="num">残高</th><th>状態</th></tr></thead>
              <tbody>{shown.map((d) => (
                <tr key={d.id} className={sel === d.id ? "on" : ""} onClick={() => { setSel(d.id); setAmount(""); }}>
                  <td>{d.no}</td><td><b>{d.customerName}</b></td><td>{d.dueDate || "—"}</td><td className="num">{yen(d.total)}</td><td className="num">{yen(d.total - (d.paid || 0))}</td><td><span className={"status st-" + CLS[d.st]}>{d.st}</span></td>
                </tr>))}{shown.length === 0 && <tr><td colSpan={6} className="muted">該当なし</td></tr>}</tbody>
            </table></div></div>

            <div className="sl-card">
              <h4>入金の記録</h4>
              {!cur ? <p className="muted">左の請求書を選んでください。</p> : (
                <>
                  <p className="sl-li"><b>{cur.customerName}</b>　{cur.no}<br />請求 {yen(cur.total)} ／ 入金 {yen(cur.paid || 0)} ／ 残 <b>{yen(remain)}</b></p>
                  {(cur.paid || 0) > 0 && <p style={{ margin: "4px 0" }}><button className="btn-ghost sm" onClick={() => setRcpt(makeReceiptDoc(cur))}>入金済み分の領収書を発行</button></p>}
                  {(cur.payments || []).map((p, i) => <p key={i} className="sl-li">{p.date} {p.method} {yen(p.amount)} <button className="i-del" onClick={() => unpay(i)}>×</button></p>)}
                  {remain > 0 && (
                    <div className="sl-mform">
                      <label><span>入金額（空欄で残高全額）</span><input type="number" inputMode="numeric" placeholder={String(remain)} value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
                      <label><span>入金日</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
                      <label><span>方法</span><select value={method} onChange={(e) => setMethod(e.target.value)}>{["振込", "現金", "口座振替", "その他"].map((m) => <option key={m}>{m}</option>)}</select></label>
                      <div className="sl-row-end"><button className="btn-primary sm" onClick={pay}>入金を記録（消込）</button></div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </>
      )}
      {rcpt && <DocPrint doc={rcpt} onClose={() => setRcpt(null)} />}
    </div>
  );
}
