import { useEffect, useMemo, useState } from "react";
import { yen, calcTax } from "../../shared/tax.js";
import Receipt from "./Receipt.jsx";

const ACCENT = "#0F766E";
const METHODS = ["現金", "クレジット", "電子マネー", "QR決済"];

export default function Register({ onBack }) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState("eatin");
  const [cart, setCart] = useState({}); // productId -> qty
  const [cat, setCat] = useState("すべて");
  const [q, setQ] = useState("");
  const [paying, setPaying] = useState(false);
  const [done, setDone] = useState(null);

  useEffect(() => {
    (async () => {
      let r = await fetch("/api/pos/products", { credentials: "include" });
      let j = await r.json();
      let list = j.ok ? j.data : [];
      if (list.length === 0) {
        await fetch("/api/pos/products/seed", { method: "POST", credentials: "include" });
        r = await fetch("/api/pos/products", { credentials: "include" });
        j = await r.json();
        list = j.ok ? j.data : [];
      }
      setProducts(list.filter((p) => p.active !== false));
      setLoading(false);
    })();
  }, []);

  const rateOf = (p) => (p.isFood && mode === "takeout" ? 8 : 10);
  const cats = useMemo(() => ["すべて", ...Array.from(new Set(products.map((p) => p.category).filter(Boolean)))], [products]);
  const lines = useMemo(
    () => products.filter((p) => cart[p.id]).map((p) => ({ productId: p.id, name: p.name, qty: cart[p.id], price: p.price, rate: rateOf(p) })),
    [products, cart, mode]
  );
  const calc = calcTax(lines, "inclusive");

  const add = (p) => setCart((c) => ({ ...c, [p.id]: (c[p.id] || 0) + 1 }));
  const dec = (id) => setCart((c) => { const n = { ...c }; if (n[id] > 1) n[id]--; else delete n[id]; return n; });

  if (loading) return <div className="page"><p className="muted">読み込み中…</p></div>;

  return (
    <div className="page pos-page">
      <div className="ledger-top">
        <button className="back-btn" onClick={onBack}>← ポスレジ</button>
        <h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>レジ</h2>
      </div>
      <div className="pos-grid">
        <div className="pos-left">
          <div className="seg">
            <button className={mode === "eatin" ? "on" : ""} onClick={() => setMode("eatin")}>店内（10%）</button>
            <button className={mode === "takeout" ? "on" : ""} onClick={() => setMode("takeout")}>持ち帰り（飲食料品 8%）</button>
          </div>
          <div className="tabs">{cats.map((c) => <button key={c} className={"tab" + (cat === c ? " on" : "")} onClick={() => setCat(c)}>{c}</button>)}</div>
          <input className="search" style={{ width: "100%", margin: "0 0 10px" }} placeholder="商品を検索" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="prod-grid">
            {products.filter((p) => (cat === "すべて" || p.category === cat) && (!q.trim() || p.name.includes(q.trim()))).map((p) => (
              <button key={p.id} className="prod-btn" onClick={() => add(p)}>
                {p.imgV ? <img className="prod-img" src={`/api/pos/img?p=${p.id}&v=${p.imgV}`} alt="" loading="lazy" /> : null}
                <span className="prod-name">{p.name}</span>
                <span className="prod-price">{yen(p.price)}{rateOf(p) === 8 && <em className="r8">8%※</em>}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="pos-cart">
          <div className="cart-lines">
            {lines.length === 0 && <p className="muted" style={{ padding: 12 }}>商品をタップしてください</p>}
            {lines.map((l) => (
              <div className="cart-line" key={l.productId}>
                <span className="cl-name">{l.name}{l.rate === 8 ? " ※" : ""}</span>
                <span className="cl-qty">
                  <button onClick={() => dec(l.productId)}>−</button><b>{l.qty}</b><button onClick={() => add({ id: l.productId })}>＋</button>
                </span>
                <span className="cl-amt">{yen(l.qty * l.price)}</span>
              </div>
            ))}
          </div>
          <div className="cart-sum">
            {calc.groups.filter((g) => g.base > 0).map((g) => (
              <div className="rc-row" key={g.rate}><span>{g.rate}%対象 {yen(g.gross)}</span><span>内税 {yen(g.tax)}</span></div>
            ))}
            <div className="cart-total"><span>合計</span><span>{yen(calc.total)}</span></div>
            <button className="btn-primary" disabled={lines.length === 0} onClick={() => setPaying(true)}>会計へ</button>
            <button className="btn-ghost" disabled={lines.length === 0} onClick={() => setCart({})} style={{ width: "100%", marginTop: 8 }}>クリア</button>
          </div>
        </div>
      </div>

      {paying && (
        <PayModal total={calc.total} lines={lines} mode={mode} onClose={() => setPaying(false)}
          onDone={(sale) => { setPaying(false); setCart({}); setDone(sale); }} />
      )}
      {done && <Receipt sale={done} onClose={() => setDone(null)} />}
    </div>
  );
}

function PayModal({ total, lines, mode, onClose, onDone }) {
  const [method, setMethod] = useState("現金");
  const [tendered, setTendered] = useState(String(total));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const change = (Number(tendered) || 0) - total;

  async function pay() {
    setErr(""); setBusy(true);
    const r = await fetch("/api/pos/sales", {
      method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode, method, tendered: Number(tendered), lines: lines.map((l) => ({ productId: l.productId, qty: l.qty })) }),
    });
    const j = await r.json();
    setBusy(false);
    if (!j.ok) return setErr(j.error === "short_cash" ? "預かり金額が不足しています" : "会計に失敗しました");
    onDone(j.data);
  }

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal narrow" style={{ maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
        <h3>会計　{yen(total)}</h3>
        <div className="tabs">{METHODS.map((m) => <button key={m} className={"tab" + (method === m ? " on" : "")} onClick={() => setMethod(m)}>{m}</button>)}</div>
        {method === "現金" && (
          <>
            <label className="fld"><span>預かり金額</span><input type="number" inputMode="numeric" value={tendered} onChange={(e) => setTendered(e.target.value)} /></label>
            <div className="quick">{[total, 1000, 5000, 10000].map((v, i) => <button key={i} className="btn-ghost" onClick={() => setTendered(String(v))}>{i === 0 ? "ちょうど" : yen(v)}</button>)}</div>
            <p style={{ fontWeight: 800, fontSize: 18 }}>お釣り {change >= 0 ? yen(change) : "—"}</p>
          </>
        )}
        {err && <p className="login-err">{err}</p>}
        <div className="modal-actions">
          <button className="btn-ghost" onClick={onClose}>戻る</button>
          <button className="btn-primary" disabled={busy || (method === "現金" && change < 0)} onClick={pay}>{busy ? "処理中…" : "会計を確定"}</button>
        </div>
      </div>
    </div>
  );
}
