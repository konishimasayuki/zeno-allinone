import { useEffect, useRef, useState } from "react";
import { loadProfile, clearProfileCache } from "../../shared/print/PrintDoc.jsx";
import Scaled from "../../shared/print/Scaled.jsx";
import { COLOR_PRESETS } from "../quote/DocView.jsx";
import { clearPayCfg, SLIP_DEFAULTS, SLIP_TEMPLATES, SLIP_COLORS, SLIP_PAPERS, SlipPaper, slipColor, clearSlipCfg, SAMPLE_SLIP } from "./SlipView.jsx";

const ACCENT = "#B23A48";
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());

export default function LaborSettings() {
  const [c, setC] = useState(null);
  const [p, setP] = useState({});
  const [msg, setMsg] = useState("");
  const timer = useRef(null);
  useEffect(() => { call("/api/payroll/slipcfg", "GET").then((j) => setC(j.ok ? j.data : SLIP_DEFAULTS)); clearProfileCache(); loadProfile().then(setP); }, []);
  if (!c) return <div className="page"><p className="muted">読み込み中…</p></div>;

  // 変えたらそのまま保存
  function set(patch) {
    const next = { ...c, ...patch };
    setC(next); setMsg("保存中…");
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const j = await call("/api/payroll/slipcfg", "PUT", next);
      if (j.ok) { clearSlipCfg(); setMsg("保存しました"); } else setMsg("保存できませんでした");
    }, 500);
  }
  const slip = SAMPLE_SLIP;
  const paper = (tpl, cfg) => <SlipPaper p={p} slip={slip} cfg={cfg} tpl={tpl} />;
  const cur = slipColor(c);

  return (
    <div className="page ps">
      <h2 className="page-h" style={{ color: ACCENT }}>労務管理設定</h2>
      <p className="muted" style={{ marginTop: 0 }}>変えるとそのまま保存されます。{msg && <b style={{ color: ACCENT, marginLeft: 8 }}>{msg}</b>}</p>

      <PayDateSettings />

      <div className="ps-sec" style={{ color: ACCENT }}>給与明細書のテンプレート（15種類から選ぶ）</div>
      <div className="ts-grid">
        {SLIP_TEMPLATES.map((t) => (
          <button key={t.id} type="button" className={`ts-card ${c.tpl === t.id ? "on" : ""}`} style={c.tpl === t.id ? { borderColor: ACCENT } : undefined} onClick={() => set({ tpl: t.id, color: "" })}>
            <div className="ts-thumb"><Scaled maxH={200}>{paper(t.id, { ...c, color: c.tpl === t.id ? c.color : "" })}</Scaled></div>
            <b>{t.id}. {t.name}</b>
            <span>{t.desc}</span>
          </button>
        ))}
      </div>

      <div className="ts-cols">
        <div>
          <div className="ps-sec" style={{ color: ACCENT }}>色・表示の設定</div>
          <div className="ps-row"><span>色</span>
            <div>
              <div className="ts-colors">
                {COLOR_PRESETS.map((x) => <button key={x} type="button" className={"ts-sw" + (cur.toLowerCase() === x.toLowerCase() ? " on" : "")} style={{ background: x }} title={x} onClick={() => set({ color: x })} />)}
                <input type="color" value={cur} onChange={(e) => set({ color: e.target.value })} title="好きな色" />
              </div>
              <button type="button" className="btn-ghost sm" onClick={() => set({ color: "" })}>このテンプレートの標準の色に戻す</button>
              <div className="muted" style={{ fontSize: 12 }}>テンプレートを変えると、色は標準に戻ります。</div>
            </div>
          </div>
          <div className="ps-row"><span>用紙</span>
            <div>
              <div className="ps-seg">{SLIP_PAPERS.map(([v, l]) => <button key={v} type="button" className={c.paper === v ? "on" : ""} style={c.paper === v ? { background: ACCENT } : undefined} onClick={() => set({ paper: v })}>{l}</button>)}</div>
              <div className="muted" style={{ fontSize: 12 }}>半分サイズは、A4の上半分に印刷します（切って渡せます）。A5横は、A5の用紙で印刷するとき用です。</div>
            </div>
          </div>
          <div className="ps-row"><span>並び</span>
            <div className="ps-seg">{[["side", "支給と控除を左右に並べる"], ["stack", "上下に並べる"]].map(([v, l]) => <button key={v} type="button" className={c.layout === v ? "on" : ""} style={c.layout === v ? { background: ACCENT } : undefined} onClick={() => set({ layout: v })}>{l}</button>)}</div>
          </div>
          <div className="ps-row"><span>表示</span>
            <div>
              <label className="ps-chk"><input type="checkbox" checked={!!c.showLogo} onChange={(e) => set({ showLogo: e.target.checked })} />ロゴを入れる</label>
              <label className="ps-chk"><input type="checkbox" checked={!!c.showSeal} onChange={(e) => set({ showSeal: e.target.checked })} />社印を入れる</label>
              <label className="ps-chk"><input type="checkbox" checked={!!c.showDept} onChange={(e) => set({ showDept: e.target.checked })} />所属・役職を入れる</label>
              {(!p.logo || (c.showSeal && !p.seal)) && <div className="muted" style={{ fontSize: 12 }}>ロゴ・社印が未登録です。設定 → 会社情報で登録すると入ります。</div>}
            </div>
          </div>
          <label className="ps-field"><span>明細の下にいつも入れる文章（例：ご不明な点は総務までご連絡ください）</span>
            <textarea rows={4} maxLength={300} value={c.note} onChange={(e) => set({ note: e.target.value })} />
          </label>
          <p className="muted" style={{ fontSize: 12 }}>※ 「給与計算」の明細を開いて「PDF出力」を押したときに、このテンプレートで出ます。社員向けのWeb配信の画面は、これまでの表示のままです。</p>
        </div>
        <div className="ts-prev">
          <div className="ps-sec" style={{ color: ACCENT, margin: "4px 0 8px" }}>プレビュー</div>
          <Scaled>{paper(c.tpl, c)}</Scaled>
        </div>
      </div>
    </div>
  );
}

// 締日・給料日（年間の賃金台帳は、ここで決めた支給日で「その年」に入る分を集める）
function PayDateSettings() {
  const [c, setC] = useState(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => { fetch("/api/payroll/paycfg", { credentials: "include" }).then((r) => r.json()).then((j) => j.ok && setC(j.data)); }, []);
  if (!c) return null;
  const set = (patch) => {
    const n = { ...c, ...patch }; setC(n);
    fetch("/api/payroll/paycfg", { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) }).then(() => { clearPayCfg(); setSaved(true); setTimeout(() => setSaved(false), 1200); });
  };
  const dayOpts = (max) => [[0, "月末"], ...Array.from({ length: max }, (_, i) => [i + 1, `${i + 1}日`])];
  const sample = (() => { let y = 2026, m = 1 + (c.payMonth === "next" ? 1 : 0); const last = new Date(y, m, 0).getDate(); return `${m}月${c.payDay === 0 ? last : Math.min(c.payDay, last)}日`; })();
  return (
    <>
      <div className="ps-sec" style={{ color: ACCENT }}>給料日の設定{saved && <b style={{ marginLeft: 8, fontSize: 12 }}>保存しました</b>}</div>
      <div className="ps-row"><span>締日</span>
        <select value={c.closeDay} onChange={(e) => set({ closeDay: Number(e.target.value) })}>{dayOpts(28).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      </div>
      <div className="ps-row"><span>支給日</span>
        <div>
          <select value={c.payMonth} onChange={(e) => set({ payMonth: e.target.value })}><option value="same">当月</option><option value="next">翌月</option></select>
          {" "}<select value={c.payDay} onChange={(e) => set({ payDay: Number(e.target.value) })}>{dayOpts(31).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>例）1月分の給与は {sample} に支給。年間の賃金台帳は、この支給日で「その年」に入る給与（1月支給分〜12月支給分）と、賞与を集めます。</div>
        </div>
      </div>
    </>
  );
}
