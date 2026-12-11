import { useState } from "react";
import { yen } from "../../shared/tax.js";
import Receipt from "./Receipt.jsx";
import { usePosSettings } from "./posSettings.js";

const REASONS = ["会計ミス（金額・支払方法）", "注文の取り消し", "二重会計", "その他"];
const stamp = (ms) => new Date(ms).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

// 会計済みの1件：内容確認・レシート再表示・会計取消（テーブル会計は注文を戻してやり直しも可）
export default function SaleDetail({ sale, onClose, onChanged }) {
  const [receipt, setReceipt] = useState(false);
  const [mode, setMode] = useState(null); // null | "void" | "reopen"
  const [reason, setReason] = useState(REASONS[0]);
  const [st] = usePosSettings();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function run() {
    setBusy(true); setErr("");
    const r = await fetch(`/api/pos/sales/${sale.id}`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "void", reason, note, reopen: mode === "reopen" }) });
    const j = await r.json();
    setBusy(false);
    if (!j.ok) return setErr(j.error === "table_gone" ? "テーブルが削除されているため注文を戻せません" : j.error === "already_voided" ? "すでに取り消されています" : j.error === "admin_only" ? "取消は管理者だけができる設定です" : j.error === "note_required" ? "理由のメモを入れてください" : "取り消せませんでした");
    onChanged(j.data);
  }

  if (receipt) return <Receipt sale={sale} onClose={() => setReceipt(false)} />;
  const v = sale.voided;
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
        <h3>No.{sale.no}　{sale.tableName || (sale.mode === "takeout" ? "持ち帰り" : "店内")}　{yen(sale.total)}</h3>
        <p className="muted" style={{ margin: "0 0 8px" }}>{stamp(sale.createdAt)}　{sale.method}　担当 {sale.staff}</p>
        {v && <div className="sd-void">取消済　{stamp(v.at)}　{v.by}{v.reason ? `　理由：${v.reason}` : ""}{v.reopened ? "　（注文をテーブルに戻しました）" : ""}</div>}
        <div className="sd-items">{sale.items.map((i, n) => <div key={n}><span>{i.name} × {i.qty}</span><b>{yen(i.amount)}</b></div>)}</div>
        {!v && mode && (<>
          <p style={{ fontWeight: 800, margin: "12px 0 6px" }}>{mode === "reopen" ? "会計を取り消して、注文をテーブルに戻します" : "この会計を取り消します（売上から除外）"}</p>
          <div className="tabs" style={{ flexWrap: "wrap" }}>{REASONS.map((r) => <button key={r} className={"tab" + (reason === r ? " on" : "")} onClick={() => setReason(r)}>{r}</button>)}</div>
          <input className="search" style={{ width: "100%", marginTop: 8 }} maxLength={40} placeholder={st.voidNote ? "理由のメモ（必須）" : "理由のメモ（任意）"} value={note} onChange={(e) => setNote(e.target.value)} />
          {mode === "reopen" && <p className="muted">戻したあと、オーダー受付の「注文中」から正しい内容・支払方法で会計し直してください。</p>}
          {err && <p className="login-err">{err}</p>}
          <div className="modal-actions">
            <button className="btn-ghost" onClick={() => setMode(null)}>やめる</button>
            <button className="btn-primary" disabled={busy || (st.voidNote && !note.trim())} onClick={run}>{busy ? "処理中…" : "取り消す"}</button>
          </div>
        </>)}
        {!mode && (
          <div className="modal-actions" style={{ flexWrap: "wrap" }}>
            <button className="btn-ghost" onClick={onClose}>閉じる</button>
            <button className="btn-ghost" onClick={() => setReceipt(true)}>レシート</button>
            {!v && <button className="btn-ghost" onClick={() => setMode("void")}>会計を取り消す</button>}
            {!v && sale.tableId && <button className="btn-primary" onClick={() => setMode("reopen")}>取り消して注文を戻す</button>}
          </div>
        )}
      </div>
    </div>
  );
}
