import { useEffect, useState } from "react";
import { yen } from "../../shared/tax.js";

const ACCENT = "#0F766E";
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const today = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);

// 事前決済・オンライン決済の予約の入金管理（決済代行サービスとの自動連携は含まれません。入金を確認して「入金済み」にします）
export default function OnlinePay() {
  const [list, setList] = useState(null);
  const [tab, setTab] = useState("unpaid");

  async function load() {
    const j = await call(`/api/pos/reservations?date=${today()}`, "GET");
    if (!j.ok) return setList([]);
    const all = [...j.data.list, ...j.data.upcoming].filter((r) => r.payment !== "店頭払い");
    const seen = new Set(); setList(all.filter((r) => !seen.has(r.id) && seen.add(r.id)));
  }
  useEffect(() => { load(); }, []);
  if (!list) return <div className="page"><p className="muted">読み込み中…</p></div>;

  const live = list.filter((r) => !["キャンセル", "無断キャンセル"].includes(r.status));
  const unpaid = live.filter((r) => !r.paid), paid = live.filter((r) => r.paid && !r.refunded), refund = list.filter((r) => r.refunded);
  const cancelPaid = list.filter((r) => ["キャンセル", "無断キャンセル"].includes(r.status) && r.paid && !r.refunded);
  const shown = tab === "unpaid" ? unpaid : tab === "paid" ? paid : tab === "cancel" ? cancelPaid : refund;
  async function act(r, body) { await call(`/api/pos/reservations/${r.id}`, "PUT", body); load(); }
  const sum = (a) => a.reduce((x, r) => x + r.amount, 0);
  const copy = (r) => { const t = `${r.name}\n${r.date.slice(5).replace("-", "/")} ${r.time} ご予約（${r.party}名様）\nお支払い金額：${yen(r.amount)}\nご予約の確定にはお支払いが必要です。お支払いのご案内をお送りします。`; navigator.clipboard?.writeText(t); alert("案内文をコピーしました。"); };

  return (
    <div className="page ledger">
      <div className="ledger-top"><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>オンライン決済</h2></div>
      <div className="sl-kpis">
        <div className={"sl-kpi" + (unpaid.length ? " overdue" : "")}><span>入金待ち</span><b>{unpaid.length}件</b><i>{yen(sum(unpaid))}</i></div>
        <div className="sl-kpi"><span>入金済み</span><b>{paid.length}件</b><i>{yen(sum(paid))}</i></div>
        <div className={"sl-kpi" + (cancelPaid.length ? " overdue" : "")}><span>キャンセル済み・要返金</span><b>{cancelPaid.length}件</b><i>{yen(sum(cancelPaid))}</i></div>
        <div className="sl-kpi"><span>返金済み</span><b>{refund.length}件</b><i>{yen(sum(refund))}</i></div>
      </div>
      <div className="tabs">{[["unpaid", "入金待ち"], ["paid", "入金済み"], ["cancel", "要返金"], ["refund", "返金済み"]].map(([k, l]) => <button key={k} className={"tab" + (tab === k ? " on" : "")} onClick={() => setTab(k)} style={tab === k ? { background: ACCENT, borderColor: ACCENT } : undefined}>{l}</button>)}</div>
      <div className="sl-card"><div className="sl-scroll"><table className="sl-tbl" style={{ cursor: "default" }}>
        <thead><tr><th>予約日</th><th>お名前</th><th>人数</th><th>種別</th><th className="num">金額</th><th>状態</th><th /></tr></thead>
        <tbody>{shown.map((r) => (
          <tr key={r.id}><td>{r.date.slice(5).replace("-", "/")} {r.time}</td><td><b>{r.name}</b></td><td>{r.party}名</td><td>{r.payment}</td><td className="num">{yen(r.amount)}</td>
            <td>{r.refunded ? <span className="status st-prospect">返金済み</span> : r.paid ? <span className="status st-active">入金済み</span> : <span className="status st-partial">入金待ち</span>}</td>
            <td style={{ whiteSpace: "nowrap" }}>{!r.paid && !["キャンセル", "無断キャンセル"].includes(r.status) && <><button className="btn-primary sm" style={{ background: ACCENT }} onClick={() => act(r, { paid: true })}>入金済みにする</button> <button className="btn-ghost sm" onClick={() => copy(r)}>案内文</button></>}
              {r.paid && !r.refunded && ["キャンセル", "無断キャンセル"].includes(r.status) && <button className="btn-ghost sm" onClick={() => confirm("返金済みにしますか？（実際の返金手続きは決済サービス側で行ってください）") && act(r, { refunded: true })}>返金済みにする</button>}</td></tr>
        ))}{!shown.length && <tr><td colSpan={7} className="muted">該当する予約はありません。</td></tr>}</tbody></table></div>
        <p className="muted" style={{ fontSize: 11.5, marginTop: 8 }}>事前決済・オンライン決済の予約をここで入金管理します。カード決済サービスとの自動連携はありません。入金を確認したら「入金済み」にしてください。</p></div>
    </div>
  );
}
