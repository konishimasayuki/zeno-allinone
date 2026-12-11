import { useEffect, useRef, useState } from "react";
import { loadProfile } from "../../shared/print/PrintDoc.jsx";
import ReceiptView, { RECEIPT_LAYOUTS, RECEIPT_DEFAULTS, SAMPLE_SALE } from "./ReceiptView.jsx";
import Receipt, { clearReceiptCfg } from "./Receipt.jsx";

const ACCENT = "#0F766E";
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());

export default function PosSettings() {
  const [s, setS] = useState(null);
  const [p, setP] = useState({});
  const [msg, setMsg] = useState("");
  const [asReceipt, setAsReceipt] = useState(false); // プレビューを領収書にする
  const [testing, setTesting] = useState(false);
  const timer = useRef(null);

  useEffect(() => {
    call("/api/pos/receipt", "GET").then((j) => setS(j.ok ? j.data : RECEIPT_DEFAULTS));
    loadProfile().then(setP);
  }, []);
  if (!s) return <div className="page"><p className="muted">読み込み中…</p></div>;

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

      <div className="ps-sec">レシートのレイアウト（5パターン）</div>
      <div className="ps-layouts">
        {RECEIPT_LAYOUTS.map((l) => (
          <button key={l.id} type="button" className={`ps-lay ${Number(s.layout) === l.id ? "on" : ""}`} onClick={() => set({ layout: l.id })}>
            <div className="ps-thumb"><div className="ps-thumb-in"><ReceiptView sale={sample} p={p} s={{ ...s, layout: l.id }} /></div></div>
            <b>{l.id}. {l.name}</b>
            <span>{l.desc}</span>
          </button>
        ))}
      </div>

      <div className="ps-cols">
        <div className="ps-form">
          <div className="ps-sec">表示の設定</div>
          <div className="ps-row"><span>紙の幅</span>{seg("paper", [[80, "80mm"], [58, "58mm"]])}</div>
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
