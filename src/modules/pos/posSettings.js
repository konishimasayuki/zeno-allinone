import { useEffect, useState } from "react";

// POSレジ設定（決済方法・端数処理など）。画面をまたいで使い回し、設定画面で変えたら捨てる
export const POS_DEFAULTS = { float: 20000, methods: ["現金", "クレジット", "電子マネー", "QR決済"], taxRound: "floor", discountRound: "round", defaultMode: "eatin", voidAdmin: false, voidNote: false, qrLayout: 1, shopName: "", orderLayout: 1, orderColor: "shu", shopLogoV: 0 };
let CACHE = null;
export const clearPosSettings = () => { CACHE = null; };

export function usePosSettings() {
  const [s, setS] = useState(CACHE || POS_DEFAULTS);
  const [ready, setReady] = useState(!!CACHE);
  useEffect(() => {
    let live = true;
    fetch("/api/pos/settings", { credentials: "include" }).then((r) => r.json()).then((j) => {
      if (!live) return;
      if (j.ok) { CACHE = j.data; setS(j.data); }
      setReady(true);
    }).catch(() => live && setReady(true));
    return () => { live = false; };
  }, []);
  return [s, ready];
}
