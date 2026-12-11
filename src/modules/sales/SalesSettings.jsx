import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { loadProfile, PrintPaper } from "../../shared/print/PrintDoc.jsx";
import { DOC_LABEL, DOC_TEMPLATES, TPL_DEFAULTS, TPL_COLORS, COLOR_PRESETS, docColor, DocBody, sampleDoc, docTitle, docTo, docMeta, clearDocCfg } from "../quote/DocView.jsx";

const ACCENT = "#1657B0";
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());

// A4（幅794px）の帳票を、入れ物の幅に合わせて縮小して見せる
function Scaled({ children, maxH }) {
  const box = useRef(null), inner = useRef(null);
  const [k, setK] = useState({ s: 0.3, h: 300 });
  useLayoutEffect(() => {
    const fit = () => { if (!box.current || !inner.current) return; const s = box.current.clientWidth / 794; setK({ s, h: inner.current.offsetHeight * s }); };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(box.current); ro.observe(inner.current);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} className="ts-scaled" style={{ height: maxH ? Math.min(k.h, maxH) : k.h, overflow: "hidden", position: "relative" }}>
      <div ref={inner} style={{ width: 794, transform: `scale(${k.s})`, transformOrigin: "0 0", position: "absolute", left: 0, top: 0 }}>{children}</div>
    </div>
  );
}

export default function SalesSettings() {
  const [c, setC] = useState(null);
  const [p, setP] = useState({});
  const [type, setType] = useState("quote");
  const [msg, setMsg] = useState("");
  const timer = useRef(null);
  useEffect(() => { call("/api/quote/templates", "GET").then((j) => setC(j.ok ? j.data : TPL_DEFAULTS)); loadProfile().then(setP); }, []);
  if (!c) return <div className="page"><p className="muted">読み込み中…</p></div>;

  // 変えたらそのまま保存
  function set(patch) {
    const next = { ...c, ...patch };
    setC(next); setMsg("保存中…");
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const j = await call("/api/quote/templates", "PUT", next);
      if (j.ok) { clearDocCfg(); setMsg("保存しました"); } else setMsg("保存できませんでした");
    }, 500);
  }
  const doc = sampleDoc(type);
  const paper = (tpl, color) => (
    <PrintPaper p={p} title={docTitle(doc)} docNo={doc.no} date={doc.issueDate} to={docTo(doc)} meta={docMeta(doc)} tpl={tpl} color={color ?? docColor(c, type)} showLogo={c.showLogo} seal={c.showSeal}>
      <DocBody doc={doc} bank={p.bankInfo || "○○銀行 △△支店 普通 1234567\nカ）サンプル"} note={c.notes?.[type] || ""} />
    </PrintPaper>
  );

  return (
    <div className="page ps">
      <h2 className="page-h" style={{ color: ACCENT }}>営業管理設定</h2>
      <p className="muted" style={{ marginTop: 0 }}>変えるとそのまま保存されます。{msg && <b style={{ color: ACCENT, marginLeft: 8 }}>{msg}</b>}</p>

      <div className="ps-sec" style={{ color: ACCENT }}>帳票のテンプレート（10種類から選ぶ）</div>
      <div className="ts-types">{Object.keys(DOC_LABEL).map((t) => <button key={t} className={"tab" + (type === t ? " on" : "")} onClick={() => setType(t)}>{DOC_LABEL[t]}</button>)}</div>
      <div className="ts-grid">
        {DOC_TEMPLATES.map((t) => (
          <button key={t.id} type="button" className={`ts-card ${c[type] === t.id ? "on" : ""}`} onClick={() => set({ [type]: t.id, colors: { ...c.colors, [type]: "" } })}>
            <div className="ts-thumb"><Scaled maxH={200}>{paper(t.id, c.colors?.[type] || TPL_COLORS[t.id])}</Scaled></div>
            <b>{t.id}. {t.name}</b>
            <span>{t.desc}</span>
          </button>
        ))}
      </div>

      <div className="ts-cols">
        <div>
          <div className="ps-sec" style={{ color: ACCENT }}>{DOC_LABEL[type]}の設定</div>
          <div className="ps-row"><span>色</span>
            <div>
              <div className="ts-colors">
                {COLOR_PRESETS.map((x) => <button key={x} type="button" className={"ts-sw" + (docColor(c, type).toLowerCase() === x.toLowerCase() ? " on" : "")} style={{ background: x }} title={x} onClick={() => set({ colors: { ...c.colors, [type]: x } })} />)}
                <input type="color" value={docColor(c, type)} onChange={(e) => set({ colors: { ...c.colors, [type]: e.target.value } })} title="好きな色" />
              </div>
              <button type="button" className="btn-ghost sm" onClick={() => set({ colors: { ...c.colors, [type]: "" } })}>このテンプレートの標準の色に戻す</button>
              <div className="muted" style={{ fontSize: 12 }}>{DOC_LABEL[type]}の色です。テンプレートを変えると、色は標準に戻ります。</div>
            </div>
          </div>
          <div className="ps-row"><span>表示</span>
            <div>
              <label className="ps-chk"><input type="checkbox" checked={!!c.showLogo} onChange={(e) => set({ showLogo: e.target.checked })} />ロゴを入れる（4帳票共通）</label>
              <label className="ps-chk"><input type="checkbox" checked={!!c.showSeal} onChange={(e) => set({ showSeal: e.target.checked })} />社印を入れる（4帳票共通）</label>
              {(!p.logo || !p.seal) && <div className="muted" style={{ fontSize: 12 }}>{!p.logo ? "ロゴ" : ""}{!p.logo && !p.seal ? "・" : ""}{!p.seal ? "社印" : ""}が未登録です。設定 → 会社情報で登録すると入ります。</div>}
            </div>
          </div>
          <label className="ps-field"><span>{DOC_LABEL[type]}にいつも入れる文章（例：{type === "quote" ? "有効期限や納期の注意" : type === "invoice" ? "振込手数料のご負担など" : type === "delivery" ? "検収のお願い" : "但し書きの注意"}）</span>
            <textarea rows={4} maxLength={300} value={c.notes?.[type] || ""} onChange={(e) => set({ notes: { ...c.notes, [type]: e.target.value } })} />
          </label>
          <p className="muted" style={{ fontSize: 12 }}>
            ※ 領収書は、「請求・入金管理」の入金済みの請求書、または請求書の編集画面にある「領収書を発行」から出せます。5万円以上のときは収入印紙の枠が付きます。
          </p>
        </div>
        <div className="ts-prev">
          <div className="ps-sec" style={{ color: ACCENT, margin: "4px 0 8px" }}>プレビュー（{DOC_LABEL[type]}）</div>
          <Scaled>{paper(c[type])}</Scaled>
        </div>
      </div>
    </div>
  );
}
