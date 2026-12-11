import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { loadProfile } from "../../shared/print/PrintDoc.jsx";
import ReceiptView from "./ReceiptView.jsx";

let CFG = null;
export const clearReceiptCfg = () => { CFG = null; };

// 80mm幅のレシート。適格簡易請求書の記載事項（発行者名・登録番号・取引年月日・内容・税率ごとの対価と税額）を満たす。
export default function Receipt({ sale, onClose, recipient, auto }) {
  const [p, setP] = useState({});
  const [rcp, setRcp] = useState(recipient);
  const [cfg, setCfg] = useState(CFG || {});
  const [ready, setReady] = useState({ p: false, c: !!CFG });
  const printed = useRef(false);
  useEffect(() => {
    loadProfile().then((x) => { setP(x); setReady((r) => ({ ...r, p: true })); });
    fetch("/api/pos/receipt", { credentials: "include" }).then((r) => r.json()).then((j) => { if (j.ok) { CFG = j.data; setCfg(j.data); } setReady((r) => ({ ...r, c: true })); }).catch(() => setReady((r) => ({ ...r, c: true })));
    document.body.classList.add("printing");
    return () => document.body.classList.remove("printing");
  }, []);
  // 会計直後の自動印刷（設定：しない／すべて／現金のときだけ）。現金のときだけにすると、プリンターのドロア連動で現金会計のときだけ引き出しが開く
  const hasCash = sale.method === "現金" || (sale.payments || []).some((x) => x.method === "現金");
  useEffect(() => {
    if (!auto || printed.current || !ready.p || !ready.c || sale.voided) return;
    if (cfg.autoPrint === "all" || (cfg.autoPrint === "cash" && hasCash)) { printed.current = true; setTimeout(() => window.print(), 350); }
  }, [ready, cfg]);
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
      {cfg.copies === 2 && <ReceiptView sale={sale} p={p} s={cfg} rcp={rcp} tag="【店舗控え】" />}
    </div>,
    document.body
  );
}
