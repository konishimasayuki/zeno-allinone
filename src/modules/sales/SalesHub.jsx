import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../../core/auth/AuthContext.jsx";
import CsvTools from "../../shared/csv/CsvTools.jsx";
import DocList from "../quote/DocList.jsx";
import { CustomerForm } from "./CustomerLedger.jsx";
import { MeishiPanel } from "./Meishi.jsx";
import { ActivityForm } from "./Activities.jsx";
import DealDetail, { STAGES } from "./DealDetail.jsx";

const ACCENT = "#1657B0";
const yen = (n) => "¥" + (Number(n) || 0).toLocaleString();
const man = (n) => (n >= 10000 ? `${Math.round(n / 1000) / 10}万円` : yen(n));
const get = (u) => fetch(u, { credentials: "include" }).then((r) => r.json());
const mmdd = (d) => (d ? d.slice(5).replace("-", "/") : "—");

export default function SalesHub() {
  const { user } = useAuth();
  const [data, setData] = useState({ customers: [], deals: [], today: "" });
  const [loading, setLoading] = useState(true);
  const [sel, setSel] = useState(null);
  const [acts, setActs] = useState([]);
  const [tab, setTab] = useState("すべて");
  const [q, setQ] = useState("");
  const [custForm, setCustForm] = useState(null);
  const [deal, setDeal] = useState(null);
  const [actForm, setActForm] = useState(null);
  const [quote, setQuote] = useState(null);
  const [incoming, setIncoming] = useState(null);
  const meishiInput = useRef(null);

  async function load() {
    let o = (await get("/api/sales/overview")).data;
    if (user.company === "TEST" && !o.customers.length) {
      await fetch("/api/sales/customers/seed", { method: "POST", credentials: "include" });
      await fetch("/api/sales/deals/seed", { method: "POST", credentials: "include" });
      await fetch("/api/sales/activities/seed", { method: "POST", credentials: "include" });
      o = (await get("/api/sales/overview")).data;
    }
    setData(o); setLoading(false);
    if (!sel && o.customers[0]) setSel(o.customers[0].id);
  }
  useEffect(() => { load(); }, []);
  useEffect(() => { if (sel) get(`/api/sales/activities?customerId=${sel}`).then((j) => setActs(j.ok ? j.data : [])); }, [sel, actForm]);

  const { customers, deals } = data;
  const active = deals.filter((d) => d.phase !== "失注");
  const open = deals.filter((d) => !["受注", "失注"].includes(d.phase));
  const pipe = open.reduce((s, d) => s + d.amount, 0);
  const rows = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return customers.filter((c) => (tab === "すべて" || c.status === tab) && (!kw || [c.code, c.name, c.contactPerson, c.owner].some((v) => (v || "").toLowerCase().includes(kw))));
  }, [customers, tab, q]);
  const cust = customers.find((c) => c.id === sel);
  const top = (d) => d.amount >= 1000000 && !["受注", "失注"].includes(d.phase);

  if (loading) return <div className="page"><p className="muted">読み込み中…</p></div>;
  return (
    <div className="page ledger">
      <div className="ledger-top">
        <div><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>顧客台帳・商談</h2>
          <span className="muted">顧客 {customers.length} 社／進行中の商談 {open.length} 件</span></div>
        <input ref={meishiInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setIncoming({ file: f, n: Date.now() }); e.target.value = ""; }} />
        <button className="btn-primary sm" style={{ background: "#141414" }} onClick={() => meishiInput.current?.click()}>名刺を撮って登録</button>
        <CsvTools rows={customers} name="顧客台帳" endpoint="/api/sales/customers" onImported={load}
          columns={[{ key: "code", label: "顧客コード", importable: false }, { key: "name", label: "顧客名", required: true }, { key: "kana", label: "フリガナ" }, { key: "type", label: "区分（法人/個人）" }, { key: "contactPerson", label: "担当者" }, { key: "phone", label: "電話番号" }, { key: "email", label: "メール" }, { key: "address", label: "住所" }, { key: "rank", label: "ランク" }, { key: "status", label: "状況" }, { key: "owner", label: "担当営業" }, { key: "note", label: "備考" }]} />
        <button className="btn-primary sm" onClick={() => setCustForm({ isNew: true })}>＋ 顧客を追加</button>
      </div>

      <div className="sl-card">
        <div className="sl-card-h"><h4>商談の状況</h4><span className="muted">見込み合計 {man(pipe)}</span>
          <button className="btn-ghost sm" onClick={() => setDeal({ isNew: true })}>＋ 商談を追加</button></div>
        <div className="sl-board">
          {STAGES.map((s) => {
            const col = deals.filter((d) => d.phase === s);
            return (
              <div key={s} className="sl-col">
                <div className="sl-col-h"><b>{s}</b><span>{col.length}</span></div>
                {col.slice(0, 4).map((d) => (
                  <button key={d.id} className="sl-dcard" onClick={() => setDeal(d)}>
                    <b>{d.customerName}</b>
                    <span>{d.title}／{man(d.amount)}</span>
                    {top(d) && <i className="sl-badge">AI注目</i>}
                    {s === "受注" && <i className="sl-link-i" onClick={(e) => { e.stopPropagation(); setQuote(d); }}>見積・請求へ→</i>}
                  </button>
                ))}
                {col.length > 4 && <span className="muted sl-more">ほか {col.length - 4} 件</span>}
              </div>
            );
          })}
        </div>
      </div>

      <div className="sl-grid2">
        <div className="sl-card">
          <div className="sl-card-h"><h4>顧客台帳</h4>
            <input className="search" style={{ maxWidth: 200 }} placeholder="会社名・担当で検索" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="tabs">{["すべて", "取引中", "見込み", "休眠"].map((t) => <button key={t} className={"tab" + (tab === t ? " on" : "")} onClick={() => setTab(t)}>{t}</button>)}</div>
          <div className="sl-scroll"><table className="sl-tbl">
            <thead><tr><th>会社名</th><th>担当者</th><th>担当営業</th><th>最終接触</th><th className="num">取引額(年)</th><th>状態</th></tr></thead>
            <tbody>
              {rows.slice(0, 80).map((c) => (
                <tr key={c.id} className={sel === c.id ? "on" : ""} onClick={() => setSel(c.id)}>
                  <td><b>{c.name}</b></td><td>{c.contactPerson || "—"}</td><td>{c.owner || "—"}</td>
                  <td>{c.lastContact ? `${mmdd(c.lastContact.date)} ${c.lastContact.kind}` : "—"}</td>
                  <td className="num">{c.annual ? yen(c.annual) : "—"}</td><td><span className={"status st-" + ({ 取引中: "active", 見込み: "prospect", 休眠: "dormant" }[c.status] || "prospect")}>{c.status}</span></td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={6} className="muted">該当する顧客がいません。</td></tr>}
            </tbody>
          </table></div>
        </div>

        <div>
          <MeishiPanel customers={customers} incoming={incoming} onRegistered={(c) => { load(); setSel(c.id); }} />
          <div className="sl-card">
            <div className="sl-card-h"><h4>活動履歴{cust ? `（${cust.name}）` : ""}</h4>
              {cust && <><button className="btn-ghost sm" onClick={() => setCustForm({ c: cust })}>顧客情報</button>
                <button className="btn-primary sm" onClick={() => setActForm({})}>＋ 記録</button></>}</div>
            {acts.length === 0 && <p className="muted">記録がありません。</p>}
            {acts.slice(0, 8).map((a) => <p key={a.id} className="sl-li"><b>{mmdd(a.date)}</b> {a.kind}：{a.summary}{a.nextAction ? <span className="sl-next">（次：{a.nextAction}）</span> : ""}</p>)}
            {cust && deals.filter((d) => d.customerId === cust.id).length > 0 && <>
              <h4 style={{ marginTop: 12 }}>この顧客の商談</h4>
              {deals.filter((d) => d.customerId === cust.id).map((d) => <p key={d.id} className="sl-li"><button className="sl-link" onClick={() => setDeal(d)}>{d.title}</button> <span className="muted">{d.phase}／{man(d.amount)}</span></p>)}
            </>}
          </div>
        </div>
      </div>

      {custForm && <CustomerForm initial={custForm.c || {}} isNew={!!custForm.isNew} onClose={() => setCustForm(null)} onDone={() => { setCustForm(null); load(); }} />}
      {deal && <DealDetail deal={deal.isNew ? { customerId: cust?.id || "", customerName: cust?.name || "", owner: cust?.owner || user.name } : deal} isNew={!!deal.isNew} customers={customers} onClose={() => setDeal(null)} onChanged={load} onQuote={(d) => { setDeal(null); setQuote(d); }} />}
      {actForm && <ActivityForm customers={customers} customer={cust} initial={null} onClose={() => setActForm(null)} onDone={() => { setActForm(null); load(); }} />}
      {quote && (
        <div className="sl-overlay">
          <div className="sl-overlay-bar"><button className="btn-ghost sm" onClick={() => setQuote(null)}>← 閉じる</button><b>{quote.customerName}｜{quote.title}</b></div>
          <DocList type="quote" prefill={quote} onBack={() => {}} onSwitch={() => {}} />
        </div>
      )}
    </div>
  );
}
