// src/order/CustomerOrder.jsx ── お客様向けモバイルオーダー（ログイン不要）。QRのURL /o/<トークン> で表示。
import { useEffect, useMemo, useRef, useState } from "react";
import Logo from "../shared/Logo.jsx";
import { yen } from "../shared/tax.js";

const ST = { new: "受付済み", cooking: "調理中", served: "提供済み", cancelled: "取消" };
const hm = (ms) => { const d = new Date(ms); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`; };

export default function CustomerOrder({ token }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("menu");
  const [cat, setCat] = useState("すべて");
  const [cart, setCart] = useState({});
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const timer = useRef(null);

  async function load() {
    try {
      const r = await fetch(`/api/order/${token}`);
      const j = await r.json();
      if (!j.ok) { setErr(j.error === "invalid_qr" ? "このQRコードは無効です。お店の方にお声がけください。" : "読み込めませんでした。"); return; }
      setData(j); setErr("");
    } catch { /* 通信エラー時は直前の表示を維持 */ }
  }
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, []);

  const cats = useMemo(() => (data ? ["すべて", ...Array.from(new Set(data.products.map((p) => p.category).filter(Boolean)))] : []), [data]);
  const lines = useMemo(() => (data ? data.products.filter((p) => cart[p.id]).map((p) => ({ ...p, qty: cart[p.id] })) : []), [data, cart]);
  const count = lines.reduce((a, l) => a + l.qty, 0);
  const sum = lines.reduce((a, l) => a + l.qty * l.price, 0);

  const add = (id) => setCart((c) => ({ ...c, [id]: Math.min(20, (c[id] || 0) + 1) }));
  const dec = (id) => setCart((c) => { const n = { ...c }; if (n[id] > 1) n[id]--; else delete n[id]; return n; });
  const say = (m) => { setToast(m); clearTimeout(timer.current); timer.current = setTimeout(() => setToast(""), 2600); };

  async function send() {
    setBusy(true);
    try {
      const r = await fetch(`/api/order/${token}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lines: lines.map((l) => ({ productId: l.id, qty: l.qty })) }) });
      const j = await r.json();
      if (!j.ok) { say(j.error === "too_many" ? "注文が多すぎます。少し待ってからお試しください" : "注文できませんでした。もう一度お試しください"); }
      else { setCart({}); setSheet(false); setTab("history"); say("ご注文を受け付けました"); await load(); }
    } catch { say("通信に失敗しました。もう一度お試しください"); }
    setBusy(false);
  }

  if (err) return <div className="co co-center"><Logo size={40} /><p>{err}</p></div>;
  if (!data) return <div className="co co-center"><Logo size={40} /><p className="co-muted">読み込み中…</p></div>;

  return (
    <div className="co">
      <header className="co-head">
        <Logo size={26} text={false} inverse />
        <div><b>{data.shop}</b><span>{data.table.name}</span></div>
      </header>
      <nav className="co-tabs">
        <button className={tab === "menu" ? "on" : ""} onClick={() => setTab("menu")}>メニュー</button>
        <button className={tab === "history" ? "on" : ""} onClick={() => setTab("history")}>注文履歴・お会計{data.orders.length > 0 && <i>{data.orders.length}</i>}</button>
      </nav>

      {tab === "menu" ? (
        <main className="co-main">
          <div className="co-cats">{cats.map((c) => <button key={c} className={cat === c ? "on" : ""} onClick={() => setCat(c)}>{c}</button>)}</div>
          {data.products.filter((p) => cat === "すべて" || p.category === cat).map((p) => (
            <div className="co-item" key={p.id}>
              <div><b>{p.name}</b><span>{yen(p.price)}（税込）</span></div>
              {cart[p.id] ? (
                <div className="co-qty"><button onClick={() => dec(p.id)} aria-label="減らす">−</button><b>{cart[p.id]}</b><button onClick={() => add(p.id)} aria-label="増やす">＋</button></div>
              ) : (
                <button className="co-add" onClick={() => add(p.id)}>追加</button>
              )}
            </div>
          ))}
          <div style={{ height: 96 }} />
        </main>
      ) : (
        <main className="co-main">
          <div className="co-bill">
            <span>現在のお会計（税込）</span>
            <b>{yen(data.bill.total)}</b>
            {data.bill.groups.filter((g) => g.base > 0).map((g) => <small key={g.rate}>{g.rate}%対象 {yen(g.gross)}（内消費税 {yen(g.tax)}）</small>)}
            <em>お支払いはレジでお願いします。</em>
          </div>
          <h3 className="co-h">注文履歴</h3>
          {data.orders.length === 0 && <p className="co-muted">まだ注文がありません。</p>}
          {data.orders.map((o) => (
            <div className={"co-order st-" + o.status} key={o.id}>
              <div className="co-ohead"><span>{hm(o.createdAt)}　注文 #{o.no}</span><span className="co-st">{ST[o.status] || o.status}</span></div>
              {o.items.map((i, n) => <div className="co-line" key={n}><span>{i.name} × {i.qty}</span><span>{yen(i.price * i.qty)}</span></div>)}
            </div>
          ))}
          <div style={{ height: 40 }} />
        </main>
      )}

      {tab === "menu" && count > 0 && (
        <button className="co-cartbar" onClick={() => setSheet(true)}>
          <span>カートを見る（{count}点）</span><b>{yen(sum)}</b>
        </button>
      )}

      {sheet && (
        <div className="co-sheet-back" onClick={() => setSheet(false)}>
          <div className="co-sheet" onClick={(e) => e.stopPropagation()}>
            <h3>ご注文内容</h3>
            {lines.map((l) => (
              <div className="co-line big" key={l.id}>
                <span>{l.name}</span>
                <span className="co-qty"><button onClick={() => dec(l.id)}>−</button><b>{l.qty}</b><button onClick={() => add(l.id)}>＋</button></span>
                <span>{yen(l.qty * l.price)}</span>
              </div>
            ))}
            <div className="co-sum"><span>今回の合計（税込）</span><b>{yen(sum)}</b></div>
            <button className="co-send" disabled={busy || lines.length === 0} onClick={send}>{busy ? "送信中…" : "この内容で注文する"}</button>
            <button className="co-close" onClick={() => setSheet(false)}>メニューに戻る</button>
          </div>
        </div>
      )}
      {toast && <div className="co-toast">{toast}</div>}
    </div>
  );
}
