import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

// 「印刷」ボタンを、画面上部の「＋仕訳を入力」の左（Journal.jsx の #acct-print-slot）に出す。
// その場所が無い画面では、置いた場所にそのまま出す
export default function PrintSlot({ children }) {
  const [el, setEl] = useState(undefined);
  useEffect(() => { setEl(document.getElementById("acct-print-slot")); }, []);
  if (el === undefined) return null;
  return el ? createPortal(children, el) : children;
}
