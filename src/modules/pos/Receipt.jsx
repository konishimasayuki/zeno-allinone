import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { loadProfile } from "../../shared/print/PrintDoc.jsx";
import ReceiptView from "./ReceiptView.jsx";

let CFG = null;
export const clearReceiptCfg = () => { CFG = null; };

// 80mm幅のレシート。適格簡易請求書の記載事項（発行者名・登録番号・取引年月日・内容・税率ごとの対価と税額）を満たす。
export default function Receipt({ sale, onClose, recipient }) {
  const [p, setP] = useState({});
  const [rcp, setRcp] = useState(recipient);
  const [cfg, setCfg] = useState(CFG || {});
  useEffect(() => {
    loadProfile().then(setP);
    fetch("/api/pos/receipt", { credentials: "include" }).then((r) => r.json()).then((j) => { if (j.ok) { CFG = j.data; setCfg(j.data); } }).catch(() => {});
    document.body.classList.add("printing");
    return () => document.body.classList.remove("printing");
  }, []);
  return createPortal(
    <div className="print-root">
      <div className="print-bar">
        <span className="print-hint">レシートプリンタ・通常プリンタどちらでも印刷できます</span>
        <button className="btn-ghost" onClick={() => { const n = window.prompt("領収書の宛名（空欄でも可）", rcp || ""); if (n !== null) setRcp(n); }}>{rcp === undefined ? "領収書にする" : "宛名を変更"}</button>
        {rcp !== undefined && <button className="btn-ghost" onClick={() => setRcp(undefined)}>レシートに戻す</button>}
        <button className="btn-ghost" onClick={onClose}>閉じる</button>
        <button className="btn-primary" onClick={() => window.print()}>印刷</button>
      </div>
      <ReceiptView sale={sale} p={p} s={cfg} rcp={rcp} />
    </div>,
    document.body
  );
}
