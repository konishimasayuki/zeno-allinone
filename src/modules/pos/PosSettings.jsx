import { useEffect, useRef, useState } from "react";
import { loadProfile } from "../../shared/print/PrintDoc.jsx";
import ReceiptView, { RECEIPT_LAYOUTS, RECEIPT_DEFAULTS, SAMPLE_SALE } from "./ReceiptView.jsx";
import Receipt, { clearReceiptCfg } from "./Receipt.jsx";
import { clearPosSettings, POS_DEFAULTS } from "./posSettings.js";
import QRCode from "qrcode";
import { drawQrPoster, QR_LAYOUTS, POSTER_W, POSTER_H } from "./qrPoster.js";
import CustomerOrder from "../../order/CustomerOrder.jsx";
import { ORDER_LAYOUTS, ORDER_COLORS } from "../../order/orderLook.js";

const ACCENT = "#0F766E";
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());

export default function PosSettings() {
  const [s, setS] = useState(null);
  const [g, setG] = useState(null); // レシート以外のPOS設定
  const gTimer = useRef(null);
  const [p, setP] = useState({});
  const [msg, setMsg] = useState("");
  const [asReceipt, setAsReceipt] = useState(false); // プレビューを領収書にする
  const [testing, setTesting] = useState(false);
  const timer = useRef(null);

  useEffect(() => {
    call("/api/pos/receipt", "GET").then((j) => setS(j.ok ? j.data : RECEIPT_DEFAULTS));
    call("/api/pos/settings", "GET").then((j) => setG(j.ok ? j.data : POS_DEFAULTS));
    loadProfile().then(setP);
  }, []);
  if (!s || !g) return <div className="page"><p className="muted">読み込み中…</p></div>;

  // 変えたらそのまま保存（保存ボタンなし）
  function set(patch) {
    const next = { ...s, ...patch };
    setS(next); setMsg("保存中…");
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const j = await call("/api/pos/receipt", "PUT", next);
      if (j.ok) { clearReceiptCfg(); setMsg("保存しました"); } else setMsg("保存できませんでした");
    }, 500);
  }
  // レシート以外の設定（決済方法・端数処理・取消の制限など）。これも変えたらそのまま保存
  function setGen(patch) {
    const next = { ...g, ...patch };
    setG(next); setMsg("保存中…");
    clearTimeout(gTimer.current);
    gTimer.current = setTimeout(async () => {
      const j = await call("/api/pos/settings", "PUT", next);
      if (j.ok) { clearPosSettings(); setMsg("保存しました"); } else setMsg("保存できませんでした");
    }, 500);
  }
  const ALL = ["現金", "クレジット", "電子マネー", "QR決済"];
  const order = [...g.methods, ...ALL.filter((m) => !g.methods.includes(m))]; // 使う順に並べ、使わないものは後ろ
  const toggleMethod = (m) => { const on = g.methods.includes(m); if (on && g.methods.length === 1) return setMsg("決済方法は最低1つ必要です"); setGen({ methods: on ? g.methods.filter((x) => x !== m) : [...g.methods, m] }); };
  const moveMethod = (m, d) => { const a = [...g.methods]; const i = a.indexOf(m); const j = i + d; if (i < 0 || j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; setGen({ methods: a }); };
  const gseg = (k, opts) => <div className="ps-seg">{opts.map(([v, l]) => <button key={String(v)} type="button" className={g[k] === v ? "on" : ""} onClick={() => setGen({ [k]: v })}>{l}</button>)}</div>;
  const gchk = (k, label) => <label className="ps-chk"><input type="checkbox" checked={!!g[k]} onChange={(e) => setGen({ [k]: e.target.checked })} />{label}</label>;
  const hasLogo = !!p.logo;
  const sample = SAMPLE_SALE;

  const chk = (k, label) => <label className="ps-chk"><input type="checkbox" checked={!!s[k]} onChange={(e) => set({ [k]: e.target.checked })} />{label}</label>;
  const seg = (k, opts) => (
    <div className="ps-seg">{opts.map(([v, l]) => <button key={v} type="button" className={s[k] === v ? "on" : ""} onClick={() => set({ [k]: v })}>{l}</button>)}</div>
  );

  return (
    <div className="page ps">
      <h2 className="page-h" style={{ color: ACCENT }}>POSレジ設定</h2>
      <p className="muted" style={{ marginTop: 0 }}>変えるとそのまま保存されます。{msg && <b style={{ color: ACCENT, marginLeft: 8 }}>{msg}</b>}</p>

      <div className="ps-sec">レシートのレイアウト（10パターン）</div>
      <div className="ps-layouts">
        {RECEIPT_LAYOUTS.map((l) => (
          <button key={l.id} type="button" className={`ps-lay ${Number(s.layout) === l.id ? "on" : ""}`} onClick={() => set({ layout: l.id })}>
            <div className="ps-thumb"><div className="ps-thumb-in"><ReceiptView sale={sample} p={p} s={{ ...s, layout: l.id }} /></div></div>
            <b>{l.id}. {l.name}</b>
            <span>{l.desc}</span>
          </button>
        ))}
      </div>

      <OrderLook g={g} setGen={setGen} setG={setG} setMsg={setMsg} company={p.companyName || ""} />

      <div className="ps-sec">テーブルのQR画像のレイアウト（5種類）</div>
      <p className="muted" style={{ margin: "0 0 6px", fontSize: 12.5 }}>「テーブル・QR」の「QR画像を保存（ハガキ）」で作る画像に反映されます。店名は上の「店舗名」（空なら自社情報の会社名）が入ります。</p>
      <QrPicker value={Number(g.qrLayout) || 1} shop={g.shopName || p.companyName || ""} onPick={(n) => setGen({ qrLayout: n })} />

      <div className="ps-cols">
        <div>
        <div className="ps-form">
          <div className="ps-sec">表示の設定</div>
          <div className="ps-row"><span>紙の幅</span>{seg("paper", [[80, "80mm"], [58, "58mm"]])}</div>
          <div className="ps-row"><span>印刷</span>
            <div>
              {seg("autoPrint", [["off", "自動でしない"], ["all", "会計後に自動"], ["cash", "現金のときだけ自動"]])}
              <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>「現金のときだけ」は、レシートプリンターに繋いだドロアが印刷と一緒に開く設定（プリンター側）と組み合わせると、現金会計のときだけ引き出しが開きます。</div>
            </div>
          </div>
          <div className="ps-row"><span>枚数</span>{seg("copies", [[1, "お客様用のみ"], [2, "お客様用＋店舗控え"]])}</div>
          <div className="ps-row"><span>文字の大きさ</span>{seg("font", [["sm", "小"], ["md", "標準"], ["lg", "大"]])}</div>
          <div className="ps-row"><span>ロゴ</span>
            <div>
              {chk("showLogo", "ロゴを印刷する")}
              {!hasLogo && <div className="muted" style={{ fontSize: 12 }}>ロゴが未登録です。設定 → 会社情報で登録すると入ります。</div>}
            </div>
          </div>
          <div className="ps-row"><span>項目</span>
            <div>{chk("showNo", "伝票番号")}{chk("showStaff", "担当者名")}{chk("showTable", "テーブル名")}</div>
          </div>
          <label className="ps-field"><span>店名の下のひとこと（例：営業時間・URL）</span>
            <textarea rows={2} maxLength={120} value={s.headerNote} onChange={(e) => set({ headerNote: e.target.value })} />
          </label>
          <label className="ps-field"><span>レシート下部のメッセージ</span>
            <textarea rows={2} maxLength={120} value={s.footerNote} onChange={(e) => set({ footerNote: e.target.value })} />
          </label>
          <label className="ps-field"><span>領収書の但し書き（「但し ○○として」）</span>
            <input maxLength={40} value={s.receiptNote} onChange={(e) => set({ receiptNote: e.target.value })} />
          </label>
          <p className="muted" style={{ fontSize: 12 }}>※ 店名・住所・電話・登録番号・税率ごとの金額と消費税は、インボイスの記載事項なので常に印刷されます。</p>
        </div>

        <div className="ps-form">
          <div className="ps-sec">決済方法</div>
          <p className="muted" style={{ fontSize: 12, margin: "0 0 6px" }}>使うものにチェック。↑↓でレジに並ぶ順番を変えられます（チェックしたものだけ）。</p>
          {order.map((m) => {
            const on = g.methods.includes(m); const i = g.methods.indexOf(m);
            return (
              <div key={m} className="ps-meth">
                <label className="ps-chk" style={{ flex: 1 }}><input type="checkbox" checked={on} onChange={() => toggleMethod(m)} />{m}</label>
                {on && <><button type="button" className="btn-ghost sm" disabled={i === 0} onClick={() => moveMethod(m, -1)}>↑</button><button type="button" className="btn-ghost sm" disabled={i === g.methods.length - 1} onClick={() => moveMethod(m, 1)}>↓</button></>}
              </div>
            );
          })}

          <div className="ps-sec">端数処理</div>
          <div className="ps-row"><span>消費税</span>{gseg("taxRound", [["floor", "切り捨て"], ["round", "四捨五入"], ["ceil", "切り上げ"]])}</div>
          <div className="ps-row"><span>％値引き</span>{gseg("discountRound", [["floor", "切り捨て"], ["round", "四捨五入"], ["ceil", "切り上げ"]])}</div>
          <p className="muted" style={{ fontSize: 12 }}>消費税は、レシートの税率ごとの「内消費税」の端数です（合計金額は変わりません）。</p>

          <div className="ps-sec">レジの初期値</div>
          <div className="ps-row"><span>いつもの会計</span>{gseg("defaultMode", [["eatin", "店内（10%）"], ["takeout", "持ち帰り（8%）"]])}</div>
          <label className="ps-field"><span>釣銭準備金（レジ締めで使う金額）</span>
            <input type="number" inputMode="numeric" min="0" value={g.float} onChange={(e) => setGen({ float: e.target.value === "" ? 0 : Number(e.target.value) })} />
          </label>

          <div className="ps-sec">会計の取消</div>
          {gchk("voidAdmin", "管理者（ユーザー管理の権限がある人）だけ取り消せる")}
          {gchk("voidNote", "取消のときに、理由のメモを必ず入れる")}
        </div>

        </div>

        <div className="ps-prev">
          <div className="ps-sec">プレビュー</div>
          <div className="ps-seg" style={{ marginBottom: 8 }}>
            <button type="button" className={!asReceipt ? "on" : ""} onClick={() => setAsReceipt(false)}>レシート</button>
            <button type="button" className={asReceipt ? "on" : ""} onClick={() => setAsReceipt(true)}>領収書</button>
          </div>
          <div className="ps-paper"><ReceiptView sale={sample} p={p} s={s} rcp={asReceipt ? "○○商事" : undefined} /></div>
          <button className="btn-ghost" style={{ marginTop: 10 }} onClick={() => setTesting(true)}>テスト印刷</button>
        </div>
      </div>
      {testing && <Receipt sale={sample} recipient={asReceipt ? "○○商事" : undefined} onClose={() => setTesting(false)} />}
    </div>
  );
}

// テーブルQR画像のレイアウト選び（見本はその場で描く）
function QrPicker({ value, shop, onPick }) {
  const [th, setTh] = useState({});
  useEffect(() => {
    let live = true;
    (async () => {
      try { await document.fonts.load("700 64px 'Noto Sans JP'", "スマホで注文"); } catch {}
      const qr = await QRCode.toDataURL("https://example.com/o/sample", { width: 1120, margin: 1, errorCorrectionLevel: "M" });
      const img = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = qr; });
      const out = {};
      for (const [id] of QR_LAYOUTS) {
        const c = document.createElement("canvas"); c.width = POSTER_W; c.height = POSTER_H;
        drawQrPoster(c.getContext("2d"), { qr: img, table: "テーブル 7", shop: shop || "お店の名前", layout: id });
        const t = document.createElement("canvas"); t.width = 240; t.height = Math.round(240 * POSTER_H / POSTER_W);
        t.getContext("2d").drawImage(c, 0, 0, t.width, t.height);
        out[id] = t.toDataURL("image/png");
      }
      if (live) setTh(out);
    })();
    return () => { live = false; };
  }, [shop]);
  return (
    <div className="ps-layouts">
      {QR_LAYOUTS.map(([id, name]) => (
        <button key={id} type="button" className={`ps-lay ${value === id ? "on" : ""}`} onClick={() => onPick(id)}>
          <div className="ps-thumb" style={{ height: "auto", minHeight: 120 }}>{th[id] ? <img src={th[id]} alt={name} style={{ width: "100%", display: "block" }} /> : <span className="muted" style={{ fontSize: 12 }}>作成中…</span>}</div>
          <b>{id}. {name}</b>
        </button>
      ))}
    </div>
  );
}

// ロゴ画像を縦横比そのまま、最大 600×240 のPNG（透過そのまま）にする
function fileToLogo(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file); const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 600 / img.width, 240 / img.height);
      const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      let d = c.toDataURL("image/png"); if (d.length > 440000) d = c.toDataURL("image/webp", 0.9);
      resolve(d);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("bad_image")); };
    img.src = url;
  });
}

const SAMPLE_MENU = [["当店自慢", "麻婆豆腐", 1078], ["当店自慢", "エビチリ", 1408], ["麺", "担々麺", 1078], ["麺", "五目焼きそば", 1188], ["点心", "焼き餃子", 418], ["点心", "小籠包", 638], ["ドリンク", "生ビール", 550], ["ドリンク", "烏龍茶", 330]];

// お客様画面（テーブルオーダー）の店舗名・ロゴ・レイアウト・配色。右に実物のプレビュー
function OrderLook({ g, setGen, setG, setMsg, company }) {
  const [prods, setProds] = useState(null);
  const [logoSrc, setLogoSrc] = useState("");
  useEffect(() => {
    call("/api/pos/products", "GET").then((j) => {
      const l = (j.ok ? j.data : []).filter((p) => p.active !== false && p.onMenu !== false);
      l.sort((a, b) => (b.imgV ? 1 : 0) - (a.imgV ? 1 : 0));
      setProds(l.length ? l.slice(0, 40).map((p) => ({ id: p.id, name: p.name, price: p.price, category: p.category || "", tr: p.tr || {}, img: p.imgV || 0, imgSrc: p.imgV ? `/api/pos/img?p=${p.id}&v=${p.imgV}` : "" }))
        : SAMPLE_MENU.map(([category, name, price], i) => ({ id: "s" + i, name, price, category, tr: {}, img: 0 })));
    }).catch(() => setProds([]));
  }, []);
  useEffect(() => { setLogoSrc(g.shopLogoV ? `/api/pos/settings?logo=1&v=${g.shopLogoV}` : ""); }, [g.shopLogoV]);
  async function pickLogo(file) {
    if (!file) return;
    setMsg("ロゴを保存中…");
    try {
      const d = await fileToLogo(file);
      const j = await call("/api/pos/settings", "PUT", { shopLogo: d });
      if (j.ok) { setG((x) => ({ ...x, shopLogoV: j.data.shopLogoV })); clearPosSettings(); setMsg("ロゴを保存しました"); } else setMsg("ロゴを保存できませんでした（450KBまで）");
    } catch { setMsg("この画像は読み込めませんでした"); }
  }
  async function removeLogo() {
    const j = await call("/api/pos/settings", "PUT", { shopLogo: null });
    if (j.ok) { setG((x) => ({ ...x, shopLogoV: 0 })); clearPosSettings(); setMsg("ロゴを外しました"); }
  }
  const demo = prods && {
    shop: g.shopName || company || "お店", table: { name: "テーブル 7" }, logoSrc,
    look: { layout: Number(g.orderLayout) || 1, color: g.orderColor || "shu" },
    products: prods, names: {}, orders: [], bill: { total: 0, groups: [] },
  };
  return (
    <>
      <div className="ps-sec">お客様画面（テーブルオーダー）</div>
      <div className="ps-look">
        <div className="ps-look-opts">
          <label className="ps-field"><span>店舗名（お客様画面の左上とQR画像に出ます。空なら会社名）</span>
            <input maxLength={40} placeholder={company || "例：中華料理 逸品香"} value={g.shopName || ""} onChange={(e) => setGen({ shopName: e.target.value })} />
          </label>
          <div className="ps-field"><span>ロゴ（お客様画面の左上に出ます。横長・透過PNGがきれいです）</span>
            <div className="ps-logo">
              {logoSrc ? <img src={logoSrc} alt="ロゴ" /> : <span className="muted" style={{ fontSize: 12.5 }}>未登録</span>}
              <label className="btn-ghost sm" style={{ cursor: "pointer" }}>{logoSrc ? "変更" : "ロゴを選ぶ"}<input type="file" accept="image/*" hidden onChange={(e) => { pickLogo(e.target.files[0]); e.target.value = ""; }} /></label>
              {logoSrc && <button type="button" className="btn-ghost sm" onClick={removeLogo}>外す</button>}
            </div>
          </div>
          <div className="ps-field"><span>レイアウト</span></div>
          <div className="ps-laybtns">
            {ORDER_LAYOUTS.map(([id, name, desc]) => (
              <button key={id} type="button" className={`ps-laybtn ${Number(g.orderLayout || 1) === id ? "on" : ""}`} onClick={() => setGen({ orderLayout: id })}><b>{id}. {name}</b><span>{desc}</span></button>
            ))}
          </div>
          <div className="ps-field"><span>色</span></div>
          <div className="ps-colors">
            {ORDER_COLORS.map(([id, name, c]) => (
              <button key={id} type="button" className={`ps-color ${(g.orderColor || "shu") === id ? "on" : ""}`} onClick={() => setGen({ orderColor: id })}>
                <i><s style={{ background: c.head }} /><s style={{ background: c.ac }} /><s style={{ background: c.bg }} /></i>{name}
              </button>
            ))}
          </div>
          <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>右のプレビューはさわって試せます（注文は送られません）。お客様のスマホには、次に開いたとき・数秒後に反映されます。</p>
        </div>
        <div className="co-frame"><div className="co-scroll">{demo ? <CustomerOrder key={`${demo.look.layout}`} token="demo" demo={demo} /> : <p className="muted" style={{ padding: 20 }}>読み込み中…</p>}</div></div>
      </div>
    </>
  );
}
