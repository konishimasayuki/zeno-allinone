import { withPastAck } from "./fy.js";

// 仕訳の修正（PUT）。前期以前の仕訳なら、警告を出して確認が取れたときだけ保存する
export const putJournal = (id, body) =>
  withPastAck((ack) => fetch(`/api/accounting/journal/${id}${ack ? "?ackPast=1" : ""}`, { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()));

// 金額を直したとき、消費税の記録（税額）も合わせる
export const recalcTax = (l) => {
  if (!l.taxCat || !l.taxRate) return l;
  const a = Number(l.amount) || 0;
  return { ...l, taxAmount: l.taxSplit ? Math.floor((a * l.taxRate) / 100) : Math.floor((a * l.taxRate) / (100 + l.taxRate)) };
};

export const ERR_TEXT = {
  unbalanced: "借方と貸方の合計が一致していません",
  need_lines: "借方・貸方の明細が足りません",
  invalid_date: "日付が正しくありません",
  unknown_account: "勘定科目が見つかりません",
};
