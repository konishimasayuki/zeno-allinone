// src/order/orderLook.js ── お客様画面（テーブルオーダー）のレイアウト4種と配色。POSレジ設定とお客様画面で共通
export const ORDER_LAYOUTS = [
  [1, "リスト", "写真小さめで一覧性重視。品数が多いお店向け"],
  [2, "写真グリッド", "2列のカード。写真で選んでもらうお店向け（エアレジ オーダー風）"],
  [3, "大きな写真", "写真を横いっぱいに。デリバリーアプリ風"],
  [4, "サイドメニュー", "左にカテゴリを縦に並べる。居酒屋・タブレット向け"],
];
// head=ヘッダーの色, tx=ヘッダーの文字色, ac=ボタン・選択中の色, bg=背景
export const ORDER_COLORS = [
  ["shu", "朱（標準）", { head: "#141414", tx: "#FFFFFF", ac: "#D4451F", bg: "#F4F3EF" }],
  ["black", "モノトーン", { head: "#111111", tx: "#FFFFFF", ac: "#111111", bg: "#F5F5F4" }],
  ["navy", "ネイビー", { head: "#1B2A4A", tx: "#FFFFFF", ac: "#2457C5", bg: "#F2F4F8" }],
  ["green", "グリーン", { head: "#14532D", tx: "#FFFFFF", ac: "#15803D", bg: "#F1F6F1" }],
  ["red", "中華レッド", { head: "#7F0A0A", tx: "#FBE3A6", ac: "#C8102E", bg: "#FFF8F0" }],
  ["brown", "和モダン", { head: "#3B2A20", tx: "#F3E7D3", ac: "#8C5A2B", bg: "#F6F1EA" }],
  ["pink", "カフェピンク", { head: "#FFFFFF", tx: "#3A2A30", ac: "#E0577D", bg: "#FFF5F7", light: true }],
  ["orange", "ビタミン", { head: "#FFFFFF", tx: "#2A2118", ac: "#F08300", bg: "#FFFAF2", light: true }],
];
export function lookVars(color) {
  const c = (ORDER_COLORS.find(([id]) => id === color) || ORDER_COLORS[0])[2];
  return { "--co-head": c.head, "--co-tx": c.tx, "--co-ac": c.ac, "--co-bg": c.bg, "--co-line": c.light ? "#E8E4E0" : "rgba(255,255,255,.28)" };
}
