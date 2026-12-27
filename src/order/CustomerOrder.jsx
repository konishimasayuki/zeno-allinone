// src/order/CustomerOrder.jsx ── お客様向けモバイルオーダー（ログイン不要）。QRのURL /o/<トークン> で表示。
import { useEffect, useMemo, useRef, useState } from "react";
import Logo from "../shared/Logo.jsx";
import { yen } from "../shared/tax.js";
import { LANGS, T, initialLang } from "./i18n.js";
import { lookVars } from "./orderLook.js";

const hm = (ms) => { const d = new Date(ms); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`; };

// demo を渡すと通信せずにその内容で表示する（POSレジ設定のプレビュー用）
export default function CustomerOrder({ token, demo }) {
  const [live, setData] = useState(null);
  const data = demo || live;
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("menu");
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const [lang, setLangState] = useState(initialLang());
  const [langOpen, setLangOpen] = useState(false);
  const t = T[lang];
  const setLang = (l) => { setLangState(l); setLangOpen(false); try { localStorage.setItem("zeno_order_lang", l); } catch {} document.documentElement.lang = l; };
  // 商品名・カテゴリは選択言語の訳があればそれを、なければ日本語を表示（手動で直した訳がそのまま出る）
  const pname = (p) => (lang !== "ja" && p.tr?.[lang]?.name) || p.name;
  const pcat = (p) => (lang !== "ja" && p.tr?.[lang]?.category) || p.category;
  const hname = (i) => (lang !== "ja" && data.names?.[i.productId]?.[lang]?.name) || i.name;
  const [cart, setCart] = useState({});
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const timer = useRef(null);
  const fullAt = useRef(0);

  async function load() {
    if (demo) return;
    try {
      // 2回目からは軽い更新（注文履歴・お会計だけ）。メニューは最初と、1分ごとに取り直す
      const full = !fullAt.current || Date.now() - fullAt.current > 60000;
      const r = await fetch(`/api/order/${token}${full ? "" : "?lite=1"}`);
      const j = await r.json();
      if (!j.ok) { setErr(j.error === "invalid_qr" ? "invalid" : "loadFail"); return; }
      if (full) { fullAt.current = Date.now(); setData(j); } else setData((d) => (d ? { ...d, ...j } : d));
      setErr("");
    } catch { /* 通信エラー時は直前の表示を維持 */ }
  }
  useEffect(() => {
    if (demo) return;
    load(); const t = setInterval(load, 8000);
    // スマホを開き直したとき（ロック解除・アプリ切替から戻ったとき）もすぐ最新にする
    const vis = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", vis);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", vis); };
  }, []);
  // このスマホから送った注文（同じテーブルの他の人の注文と見分ける印に使う）
  const mineKey = `zeno_order_mine_${token}`;
  const [mine, setMine] = useState(() => { try { return JSON.parse(localStorage.getItem(mineKey) || "[]"); } catch { return []; } });
  const addMine = (id) => setMine((m) => { const n = [...m, id].slice(-60); try { localStorage.setItem(mineKey, JSON.stringify(n)); } catch {} return n; });
  const openHistory = () => { setTab("history"); load(); };

  // カテゴリは日本語名をキーにし、表示は選択言語の訳（その言語の訳が付いた最初の商品から取る）
  const cats = useMemo(() => {
    if (!data) return [];
    const m = new Map();
    for (const p of data.products) if (p.category && !m.has(p.category)) m.set(p.category, p);
    return [...m.entries()];
  }, [data]);
  const visible = useMemo(() => {
    if (!data) return [];
    const k = q.normalize("NFKC").trim().toLowerCase();
    return data.products.filter((p) => (cat === "all" || p.category === cat) && (!k || [p.name, p.tr?.en?.name, p.tr?.ko?.name, p.tr?.zh?.name].some((s) => (s || "").normalize("NFKC").toLowerCase().includes(k))));
  }, [data, cat, q]);
  const lines = useMemo(() => (data ? data.products.filter((p) => cart[p.id]).map((p) => ({ ...p, qty: cart[p.id] })) : []), [data, cart]);
  const count = lines.reduce((a, l) => a + l.qty, 0);
  const sum = lines.reduce((a, l) => a + l.qty * l.price, 0);

  const add = (id) => setCart((c) => ({ ...c, [id]: Math.min(20, (c[id] || 0) + 1) }));
  const dec = (id) => setCart((c) => { const n = { ...c }; if (n[id] > 1) n[id]--; else delete n[id]; return n; });
  const say = (m) => { setToast(m); clearTimeout(timer.current); timer.current = setTimeout(() => setToast(""), 2600); };

  async function send() {
    if (demo) { setCart({}); setSheet(false); say(t.okOrder); return; }
    setBusy(true);
    try {
      const r = await fetch(`/api/order/${token}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lines: lines.map((l) => ({ productId: l.id, qty: l.qty })) }) });
      const j = await r.json();
      if (!j.ok) { say(j.error === "too_many" ? t.tooMany : t.failOrder); }
      else { addMine(j.data.id); setCart({}); setSheet(false); setTab("history"); say(t.okOrder); await load(); }
    } catch { say(t.netFail); }
    setBusy(false);
  }

  if (err) return <div className="co co-center"><Logo size={40} /><p>{T[lang][err]}</p></div>;
  if (!data) return <div className="co co-center"><Logo size={40} /><p className="co-muted">{t.loading}</p></div>;

  const look = data.look || { layout: 1, color: "shu" };
  const imgSrc = (p) => p.imgSrc || `/api/order/img?token=${token}&p=${p.id}&v=${p.img}`;
  const logoSrc = demo ? demo.logoSrc : data.logo ? `/api/order/img?token=${token}&p=_logo&v=${data.logo}` : "";
  const catBtns = (
    <>
      <button className={cat === "all" ? "on" : ""} onClick={() => setCat("all")}>{t.all}</button>
      {cats.map(([c, p]) => <button key={c} className={cat === c ? "on" : ""} onClick={() => setCat(c)}>{pcat(p)}</button>)}
    </>
  );
  return (
    <div className={`co lay-${look.layout}${demo ? " co-demo" : ""}`} style={lookVars(look.color)}>
      <header className="co-head">
        {logoSrc && <img className="co-logo" src={logoSrc} alt="" />}
        <div><b>{data.shop}</b><span>{data.table.name}</span></div>
        <div className="co-lang">
          <button className="co-lang-btn" onClick={() => setLangOpen((v) => !v)} aria-label="Language">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg>
            {LANGS.find(([l]) => l === lang)[1]} ▾
          </button>
          {langOpen && <div className="co-lang-menu">{LANGS.map(([l, n]) => <button key={l} className={l === lang ? "on" : ""} onClick={() => setLang(l)}>{n}</button>)}</div>}
        </div>
      </header>
      <nav className="co-tabs">
        <button className={tab === "menu" ? "on" : ""} onClick={() => setTab("menu")}>{t.menu}</button>
        <button className={tab === "history" ? "on" : ""} onClick={openHistory}>{t.history}{data.orders.length > 0 && <i>{data.orders.length}</i>}</button>
      </nav>

      {tab === "menu" ? (
        <main className="co-main">
          <input className="co-search" placeholder={t.search} value={q} onChange={(e) => setQ(e.target.value)} />
          {look.layout !== 4 && <div className="co-cats">{catBtns}</div>}
          <div className="co-body">
            {look.layout === 4 && <div className="co-side">{catBtns}</div>}
            <div className="co-list">
              {visible.map((p) => (
                <div className="co-item" key={p.id} onClick={look.layout === 2 || look.layout === 3 ? () => !cart[p.id] && add(p.id) : undefined}>
                  {p.img || p.imgSrc ? <img className="co-thumb" src={imgSrc(p)} alt={pname(p)} loading="lazy" decoding="async" width="480" height="360" /> : <span className="co-thumb co-nothumb">{pname(p).slice(0, 1)}</span>}
                  <div className="co-item-body"><b>{pname(p)}</b><span>{yen(p.price)}{t.incl}</span></div>
                  {cart[p.id] ? (
                    <div className="co-qty" onClick={(e) => e.stopPropagation()}><button onClick={() => dec(p.id)} aria-label={t.dec}>−</button><b>{cart[p.id]}</b><button onClick={() => add(p.id)} aria-label={t.inc}>＋</button></div>
                  ) : (
                    <button className="co-add" onClick={(e) => { e.stopPropagation(); add(p.id); }}>{t.add}</button>
                  )}
                </div>
              ))}
            </div>
          </div>
          {visible.length === 0 && <p className="co-muted">{t.noMatch}</p>}
          <div style={{ height: 96 }} />
        </main>
      ) : (
        <main className="co-main">
          <div className="co-bill">
            <span>{t.bill}</span>
            <b>{yen(data.bill.total)}</b>
            {data.bill.groups.filter((g) => g.base > 0).map((g) => <small key={g.rate}>{t.taxOf(g.rate, yen(g.gross), yen(g.tax))}</small>)}
            <em>{t.payAtReg}</em>
          </div>
          <h3 className="co-h">{t.orders}</h3>
          <p className="co-muted" style={{ margin: "-4px 0 10px", fontSize: 12.5 }}>{t.shared}</p>
          {data.orders.length === 0 && <p className="co-muted">{t.none}</p>}
          {data.orders.map((o) => (
            <div className={"co-order st-" + o.status} key={o.id}>
              <div className="co-ohead"><span>{hm(o.createdAt)}　{t.orderNo(o.no)}{mine.includes(o.id) && <em className="co-mine">{t.mine}</em>}</span><span className="co-st">{t.st[o.status] || o.status}</span></div>
              {o.items.map((i, n) => <div className="co-line" key={n}><span>{hname(i)} × {i.qty}</span><span>{yen(i.price * i.qty)}</span></div>)}
            </div>
          ))}
          <div style={{ height: 40 }} />
        </main>
      )}

      {tab === "menu" && count > 0 && (
        <button className="co-cartbar" onClick={() => setSheet(true)}>
          <span>{t.cart(count)}</span><b>{yen(sum)}</b>
        </button>
      )}

      {sheet && (
        <div className="co-sheet-back" onClick={() => setSheet(false)}>
          <div className="co-sheet" onClick={(e) => e.stopPropagation()}>
            <h3>{t.orderTitle}</h3>
            {lines.map((l) => (
              <div className="co-line big" key={l.id}>
                <span>{pname(l)}</span>
                <span className="co-qty"><button onClick={() => dec(l.id)}>−</button><b>{l.qty}</b><button onClick={() => add(l.id)}>＋</button></span>
                <span>{yen(l.qty * l.price)}</span>
              </div>
            ))}
            <div className="co-sum"><span>{t.thisTotal}</span><b>{yen(sum)}</b></div>
            <button className="co-send" disabled={busy || lines.length === 0} onClick={send}>{busy ? t.sending : t.send}</button>
            <button className="co-close" onClick={() => setSheet(false)}>{t.back}</button>
          </div>
        </div>
      )}
      {toast && <div className="co-toast">{toast}</div>}
    </div>
  );
}
