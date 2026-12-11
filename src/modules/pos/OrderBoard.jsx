import { useEffect, useRef, useState } from "react";
import { yen } from "../../shared/tax.js";
import Receipt from "./Receipt.jsx";
import { usePosSettings } from "./posSettings.js";
import SaleDetail from "./SaleDetail.jsx";

const ST = { new: ["受付", "#D4451F"], cooking: ["調理中", "#B7791F"], served: ["提供済み", "#0B6E52"], cancelled: ["取消", "#8A8A86"] };
const NEXT = { new: ["cooking", "調理中にする"], cooking: ["served", "提供済みにする"] };
const hm = (ms) => { const d = new Date(ms); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`; };

function beep() {
  try {
    const c = new (window.AudioContext || window.webkitAudioContext)();
    const o = c.createOscillator(); const g = c.createGain();
    o.frequency.value = 880; g.gain.value = 0.08; o.connect(g); g.connect(c.destination);
    o.start(); o.stop(c.currentTime + 0.18);
  } catch {}
}

export default function OrderBoard({ onBack }) {
  const [tables, setTables] = useState([]);
  const [paying, setPaying] = useState(null);
  const [done, setDone] = useState(null);
  const [sound, setSound] = useState(true);
  const [tab, setTab] = useState("open"); // open=注文中 / paid=会計済み
  const [date, setDate] = useState(() => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10));
  const [paid, setPaid] = useState([]);
  const [show, setShow] = useState(null);
  const lastNew = useRef(null);

  async function load() {
    const r = await fetch("/api/pos/tables", { credentials: "include" });
    const j = await r.json();
    if (!j.ok) return;
    setTables(j.data);
    const n = j.data.reduce((a, t) => a + t.orders.filter((o) => o.status === "new").length, 0);
    if (lastNew.current !== null && n > lastNew.current && sound) beep();
    lastNew.current = n;
  }
  useEffect(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, [sound]);

  // 会計済み（テーブル会計の売上）。取消・会計ミスの確認用
  async function loadPaid() {
    const r = await fetch(`/api/pos/sales?date=${date}`, { credentials: "include" });
    const j = await r.json();
    setPaid(j.ok ? j.data.filter((s) => s.tableId) : []);
  }
  useEffect(() => { if (tab === "paid") loadPaid(); }, [tab, date]);

  async function setStatus(o, status) {
    await fetch(`/api/pos/orders/${o.id}`, { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
    load();
  }

  const active = tables.filter((t) => t.orders.length > 0);
  const idle = tables.filter((t) => t.orders.length === 0 && t.active);

  return (
    <div className="page ledger">
      <div className="ledger-top">
        <button className="back-btn" onClick={onBack}>← ポスレジ</button>
        <h2 className="page-h" style={{ margin: 0 }}>オーダー受付</h2>
        <label className="chk" style={{ margin: "0 0 0 auto" }}><input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} /> 新着音</label>
      </div>
      <div className="tabs" style={{ margin: "10px 0" }}>
        <button className={"tab" + (tab === "open" ? " on" : "")} onClick={() => setTab("open")}>注文中（{active.length}）</button>
        <button className={"tab" + (tab === "paid" ? " on" : "")} onClick={() => setTab("paid")}>会計済み</button>
      </div>
      {tab === "paid" ? (
        <>
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="search" style={{ maxWidth: 170 }} />
            <span className="muted">会計ミス・取消はタップして処理できます（取り消すと売上から除外されます）</span>
          </div>
          <div className="cust-list" style={{ marginTop: 10 }}>
            {paid.map((s) => (
              <button key={s.id} className={"cust-row" + (s.voided ? " is-void" : "")} onClick={() => setShow(s)}>
                <div className="cust-main">
                  <span className="cust-code">{s.tableName}</span>
                  <span className="cust-name">{hm(s.createdAt)}　No.{s.no}</span>
                  <span className="status st-prospect">{s.voided ? "取消済" : s.method}</span>
                  <span style={{ marginLeft: "auto", fontWeight: 800 }}>{yen(s.total)}</span>
                </div>
                <div className="cust-sub">{s.items.map((i) => `${i.name}×${i.qty}`).join("、")}</div>
              </button>
            ))}
            {paid.length === 0 && <p className="muted">この日のテーブル会計はありません。</p>}
          </div>
        </>
      ) : (<>
      <p className="muted">お客様がQRから注文すると、ここに5秒ごとに表示されます。注文中：{active.length}卓 ／ 空席：{idle.length}卓</p>

      <div className="ob-grid">
        {active.map((t) => (
          <section className="ob-card" key={t.id}>
            <header><b>{t.name}</b><span className="ob-total">{yen(t.bill.total)}</span></header>
            {t.orders.map((o) => (
              <div className={"ob-order" + (o.status === "new" ? " is-new" : "")} key={o.id}>
                <div className="ob-ohead">
                  <span>{hm(o.createdAt)}　#{o.no}</span>
                  <span className="ob-st" style={{ background: ST[o.status][1] }}>{ST[o.status][0]}</span>
                </div>
                <div className="ob-items">{o.items.map((i, n) => <div key={n}><span>{i.name}</span><b>× {i.qty}</b></div>)}</div>
                {o.status !== "cancelled" && (
                  <div className="ob-act">
                    {NEXT[o.status] && <button className="btn-primary sm" onClick={() => setStatus(o, NEXT[o.status][0])}>{NEXT[o.status][1]}</button>}
                    {o.status !== "served" && <button className="btn-ghost" style={{ padding: "4px 10px" }} onClick={() => confirm("この注文を取り消しますか？") && setStatus(o, "cancelled")}>取消</button>}
                  </div>
                )}
              </div>
            ))}
            <button className="btn-primary" disabled={t.bill.total === 0} onClick={() => setPaying(t)}>会計する（{yen(t.bill.total)}）</button>
          </section>
        ))}
        {active.length === 0 && <p className="muted">いま注文中のテーブルはありません。</p>}
      </div>
      {idle.length > 0 && <p className="muted" style={{ marginTop: 14 }}>空席：{idle.map((t) => t.name).join("、")}</p>}
      </>)}
      {show && <SaleDetail sale={show} onClose={() => setShow(null)} onChanged={() => { setShow(null); loadPaid(); load(); }} />}

      {paying && <PayTable table={paying} onClose={() => setPaying(null)} onDone={(s) => { setPaying(null); setDone(s); load(); }} />}
      {done && <Receipt auto sale={done} onClose={() => setDone(null)} />}
    </div>
  );
}

function PayTable({ table, onClose, onDone }) {
  const total = table.bill.total;
  const [st] = usePosSettings();
  const [method, setMethod] = useState(st.methods[0]);
  const [tendered, setTendered] = useState(String(total));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const change = (Number(tendered) || 0) - total;
  async function pay() {
    setBusy(true); setErr("");
    const r = await fetch(`/api/pos/tables/${table.id}`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "checkout", method, tendered: Number(tendered) }) });
    const j = await r.json();
    setBusy(false);
    if (!j.ok) return setErr(j.error === "short_cash" ? "預かり金額が不足しています" : j.error === "method_disabled" ? "この支払方法は設定で使えなくなっています" : "会計に失敗しました");
    onDone(j.data);
  }
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" style={{ maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
        <h3>{table.name} の会計　{yen(total)}</h3>
        {table.bill.groups.filter((g) => g.base > 0).map((g) => <div className="rc-row" key={g.rate}><span>{g.rate}%対象 {yen(g.gross)}</span><span>内消費税 {yen(g.tax)}</span></div>)}
        <div className="tabs" style={{ marginTop: 12 }}>{st.methods.map((m) => <button key={m} className={"tab" + (method === m ? " on" : "")} onClick={() => setMethod(m)}>{m}</button>)}</div>
        {method === "現金" && (<>
          <label className="fld"><span>預かり金額</span><input type="number" inputMode="numeric" value={tendered} onChange={(e) => setTendered(e.target.value)} /></label>
          <p style={{ fontWeight: 800, fontSize: 18 }}>お釣り {change >= 0 ? yen(change) : "—"}</p>
        </>)}
        {err && <p className="login-err">{err}</p>}
        <div className="modal-actions">
          <button className="btn-ghost" onClick={onClose}>戻る</button>
          <button className="btn-primary" disabled={busy || (method === "現金" && change < 0)} onClick={pay}>{busy ? "処理中…" : "会計を確定"}</button>
        </div>
      </div>
    </div>
  );
}
