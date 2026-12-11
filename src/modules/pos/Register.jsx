import { useEffect, useMemo, useState } from "react";
import { yen, calcTax } from "../../shared/tax.js";
import Receipt from "./Receipt.jsx";
import { usePosSettings } from "./posSettings.js";

const ACCENT = "#0F766E";
// サーバーと同じ考え方の値引き計算（表示用。確定はサーバーで再計算）
function discountOf(lines, d, round = "round") {
  if (!d || !(Number(d.value) > 0)) return 0;
  const gross = lines.reduce((a, l) => a + l.qty * l.price, 0);
  const rf = round === "ceil" ? Math.ceil : round === "floor" ? Math.floor : Math.round;
  const v = d.type === "percent" ? rf(gross * Math.min(100, Number(d.value)) / 100) : Math.round(Number(d.value));
  return Math.max(0, Math.min(gross, v));
}
const call = (url) => fetch(url, { credentials: "include" }).then((r) => r.json());

export default function Register({ onBack }) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [st, stReady] = usePosSettings();
  const [mode, setMode] = useState("eatin");
  useEffect(() => { if (stReady) setMode(st.defaultMode === "takeout" ? "takeout" : "eatin"); }, [stReady]); // 設定の「いつもの会計」を最初に選んでおく
  const [cart, setCart] = useState({}); // productId -> qty
  const [cat, setCat] = useState("すべて");
  const [q, setQ] = useState("");
  const [paying, setPaying] = useState(false);
  const [done, setDone] = useState(null);
  const [code, setCode] = useState("");
  const [scanMsg, setScanMsg] = useState("");
  const [tables, setTables] = useState([]);
  const [resv, setResv] = useState([]);
  useEffect(() => {
    call("/api/pos/tables").then((j) => j.ok && setTables(j.data));
    call("/api/pos/reservations").then((j) => j.ok && setResv(j.data.list.filter((r) => r.status === "予約")));
  }, [done]);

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
  const calc = calcTax(lines, "inclusive", st.taxRound);

  const add = (p) => setCart((c) => ({ ...c, [p.id]: (c[p.id] || 0) + 1 }));
  const dec = (id) => setCart((c) => { const n = { ...c }; if (n[id] > 1) n[id]--; else delete n[id]; return n; });

  function scan(e) {
    e.preventDefault();
    const c = code.trim(); if (!c) return;
    const p = products.find((x) => x.barcode === c);
    if (p) { add(p); setScanMsg(`${p.name} を追加しました`); } else setScanMsg(`バーコード ${c} の商品が見つかりません`);
    setCode("");
  }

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
          <div style={{ display: "flex", gap: 8, margin: "0 0 10px" }}>
            <input className="search" style={{ flex: 1 }} placeholder="商品を検索" value={q} onChange={(e) => setQ(e.target.value)} />
            <form onSubmit={scan} style={{ flex: 1 }}><input className="search" style={{ width: "100%" }} placeholder="バーコードを読み取り（スキャナ／入力してEnter）" value={code} onChange={(e) => setCode(e.target.value)} /></form>
          </div>
          {scanMsg && <p className="muted" style={{ fontSize: 12, margin: "0 0 8px" }}>{scanMsg}</p>}
          <div className="prod-grid">
            {products.filter((p) => (cat === "すべて" || p.category === cat) && (!q.trim() || p.name.includes(q.trim()))).map((p) => (
              <button key={p.id} className="prod-btn" onClick={() => add(p)}>
                {p.imgV ? <img className="prod-img" src={`/api/pos/img?p=${p.id}&v=${p.imgV}`} alt="" loading="lazy" /> : null}
                <span className="prod-name">{p.name}</span>
                <span className="prod-price">{yen(p.price)}{rateOf(p) === 8 && <em className="r8">8%※</em>}</span>
              </button>
            ))}
          </div>
          <div className="sl-grid2" style={{ marginTop: 14 }}>
            <div className="sl-card"><h4>テーブルの状況</h4>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(90px,1fr))", gap: 8 }}>
                {tables.map((t) => { const open = (t.orders || []).some((o) => o.status !== "cancelled"); const rv = resv.find((r) => r.tableId === t.id);
                  return <div key={t.id} style={{ border: "1px solid #d9dfea", borderRadius: 10, padding: 8, background: open ? "#FDECEA" : rv ? "#EEF1FB" : "#F5F6F8", fontSize: 12 }}><b>{t.name}</b><br />{open ? `注文中 ${yen(t.bill?.total || 0)}` : rv ? `予約 ${rv.time}` : "空席"}</div>; })}
                {!tables.length && <span className="muted">テーブル未登録</span>}</div></div>
            <div className="sl-card"><h4>本日の予約</h4>{resv.slice(0, 5).map((r) => <p key={r.id} className="sl-li" style={{ fontSize: 12.5 }}><b>{r.time}</b>　{r.name}（{r.party}名）　<span className="muted">{r.tableName}{r.payment !== "店頭払い" ? `・${r.payment}` : ""}</span></p>)}{!resv.length && <p className="muted">本日の予約はありません。</p>}</div>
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
        <PayModal total={calc.total} lines={lines} mode={mode} methods={st.methods} round={st.discountRound} onClose={() => setPaying(false)}
          onDone={(sale) => { setPaying(false); setCart({}); setDone(sale); }} />
      )}
      {done && <Receipt auto sale={done} onClose={() => setDone(null)} />}
    </div>
  );
}

function PayModal({ total: gross, lines, mode, methods, round, onClose, onDone }) {
  const METHODS = methods;
  const [method, setMethod] = useState(methods[0]);
  const [dtype, setDtype] = useState("percent");
  const [dval, setDval] = useState("");
  const [guests, setGuests] = useState(1);
  const [split, setSplit] = useState([]);
  const [tendered, setTendered] = useState(String(gross));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const disc = { type: dtype, value: Number(dval) || 0 };
  const sub = lines.reduce((a, l) => a + l.qty * l.price, 0);
  const off = discountOf(lines, disc, round);
  const total = gross - off;
  const change = (Number(tendered) || 0) - total;
  const isSplit = method === "分割";
  const splitSum = split.reduce((a, r) => a + (Number(r.amount) || 0), 0);

  function divide(n) {
    n = Math.max(2, Math.min(12, n)); const base = Math.floor(total / n);
    setSplit(Array.from({ length: n }, (_, i) => ({ method: METHODS[0], amount: i === n - 1 ? total - base * (n - 1) : base })));
  }
  const setRow = (i, k, v) => setSplit(split.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  async function pay() {
    setErr(""); setBusy(true);
    const body = { mode, guests, lines: lines.map((l) => ({ productId: l.productId, qty: l.qty })), ...(off > 0 ? { discount: disc } : {}) };
    if (isSplit) body.payments = split.map((r) => ({ method: r.method, amount: Number(r.amount), ...(r.method === "現金" ? { tendered: Number(r.tendered) || Number(r.amount) } : {}) }));
    else { body.method = method; body.tendered = Number(tendered); }
    const r = await fetch("/api/pos/sales", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json();
    setBusy(false);
    if (!j.ok) return setErr(j.error === "short_cash" ? "預かり金額が不足しています" : j.error === "split_mismatch" ? "分割の合計が会計金額と一致していません" : j.error === "method_disabled" ? "この支払方法は設定で使えなくなっています" : "会計に失敗しました");
    onDone(j.data);
  }

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal narrow" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
        <h3>会計　{yen(total)}{off > 0 && <small className="muted">（値引き −{yen(off)}）</small>}</h3>
        <div className="tabs">{[...METHODS, "分割"].map((m) => <button key={m} className={"tab" + (method === m ? " on" : "")} onClick={() => { setMethod(m); if (m === "分割" && !split.length) divide(2); }}>{m === "分割" ? "分割会計" : m}</button>)}</div>
        <div style={{ display: "flex", gap: 8, alignItems: "end", marginBottom: 8 }}>
          <label className="fld" style={{ margin: 0, flex: 1 }}><span>割引</span><div style={{ display: "flex", gap: 6 }}>
            <select value={dtype} onChange={(e) => setDtype(e.target.value)}><option value="percent">％</option><option value="yen">円</option></select>
            <input type="number" inputMode="numeric" value={dval} placeholder="なし" onChange={(e) => { setDval(e.target.value); if (isSplit) setSplit([]); }} /></div></label>
          <label className="fld" style={{ margin: 0, width: 80 }}><span>客数</span><input type="number" min="1" value={guests} onChange={(e) => setGuests(e.target.value)} /></label>
        </div>
        {method === "現金" && (
          <>
            <label className="fld"><span>預かり金額</span><input type="number" inputMode="numeric" value={tendered} onChange={(e) => setTendered(e.target.value)} /></label>
            <div className="quick">{[total, 1000, 5000, 10000].map((v, i) => <button key={i} className="btn-ghost" onClick={() => setTendered(String(v))}>{i === 0 ? "ちょうど" : yen(v)}</button>)}</div>
            <p style={{ fontWeight: 800, fontSize: 18 }}>お釣り {change >= 0 ? yen(change) : "—"}</p>
          </>
        )}
        {isSplit && (
          <>
            <div style={{ display: "flex", gap: 6, alignItems: "center", margin: "6px 0" }}>{[2, 3, 4, 5].map((n) => <button key={n} className="btn-ghost sm" onClick={() => divide(n)}>{n}人で割る</button>)}
              <button className="btn-ghost sm" onClick={() => setSplit([...split, { method: METHODS[0], amount: Math.max(0, total - splitSum) }])}>＋行を追加</button></div>
            {split.map((r, i) => (
              <div key={i} style={{ display: "grid", gridTemplateColumns: "110px 1fr 28px", gap: 6, margin: "4px 0" }}>
                <select value={r.method} onChange={(e) => setRow(i, "method", e.target.value)}>{METHODS.map((m) => <option key={m}>{m}</option>)}</select>
                <input type="number" value={r.amount} onChange={(e) => setRow(i, "amount", e.target.value)} />
                <button className="btn-ghost sm" onClick={() => setSplit(split.filter((_, j) => j !== i))}>×</button>
              </div>))}
            <p style={{ fontWeight: 700, color: splitSum === total ? "#0B6E52" : "#B23A48" }}>合計 {yen(splitSum)} / 会計 {yen(total)}{splitSum !== total && `（差 ${yen(total - splitSum)}）`}</p>
            <p className="muted" style={{ fontSize: 11.5 }}>現金の行は、ちょうどの金額として受け取る前提です（お釣りが出る場合は、金額を調整してください）。</p>
          </>
        )}
        {err && <p className="login-err">{err}</p>}
        <div className="modal-actions">
          <button className="btn-ghost" onClick={onClose}>戻る</button>
          <button className="btn-primary" disabled={busy || (method === "現金" && change < 0) || (isSplit && (splitSum !== total || split.length < 2))} onClick={pay}>{busy ? "処理中…" : "会計を確定"}</button>
        </div>
      </div>
    </div>
  );
}
