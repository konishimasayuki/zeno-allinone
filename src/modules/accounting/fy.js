// 会計の共通ヘルパー：期（決算月から期首を決定）・年月計算・ダブルクリック/ダブルタップ判定
export const pad = (n) => String(n).padStart(2, "0");
export const addYm = (ym, n) => { const [y, m] = ym.split("-").map(Number); const t = y * 12 + (m - 1) + n; return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`; };
export const startMonthOf = (profile) => ((parseInt(profile?.fiscalMonth, 10) || 12) % 12) + 1; // 決算月の翌月＝期首月
export const fyOfYm = (ym, sm) => { const [y, m] = ym.split("-").map(Number); return m >= sm ? y : y - 1; };
export const fyStartYm = (fy, sm) => `${fy}-${pad(sm)}`;
export const periodOfYm = (ym, sm) => ((Number(ym.slice(5, 7)) - sm + 12) % 12) + 1;
export const nowYm = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 7);
export const fmtYm = (ym) => (ym ? ym.replace("-", "/") : "");
export const sideSign = (side, dr, cr) => (side === "debit" ? dr - cr : cr - dr);
export const nf = (n) => (Number(n) || 0).toLocaleString();

// 期の選択肢：仕訳のある期＋今期（新しい順）
export function fyList(journals, sm) {
  const s = new Set([fyOfYm(nowYm(), sm)]);
  for (const j of journals) if (j.date) s.add(fyOfYm(j.date.slice(0, 7), sm));
  return [...s].sort((a, b) => b - a);
}

// ダブルクリック／ダブルタップ判定（スマホでは dblclick が来ないので click の間隔で見る）
export function makeDbl(ms = 450) {
  let k = null, t = 0;
  return (key, fn) => { const n = Date.now(); if (k === key && n - t < ms) { k = null; fn(); } else { k = key; t = n; } };
}

// 期の表示：第N期（会計設定で決めた「今の期」から数える）。未設定なら期間だけ
export const termNo = (fy, firstFy) => (firstFy === null || firstFy === undefined || fy < firstFy ? null : fy - firstFy + 1);
export const fyRange = (fy, sm) => `${fmtYm(fyStartYm(fy, sm))}〜${fmtYm(addYm(fyStartYm(fy, sm), 11))}`;
export const fyLabel = (fy, sm, firstFy) => { const n = termNo(fy, firstFy); return `${n ? `第${n}期　` : ""}${fyRange(fy, sm)}`; };
// 期の選択肢の表示。スマホ（狭い画面）では「第2期」だけにして、期間の選択と同じ行に収める
export const fyOpt = (fy, sm, firstFy) => {
  const n = termNo(fy, firstFy);
  const narrow = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(max-width:640px)").matches;
  return narrow && n ? `第${n}期` : fyLabel(fy, sm, firstFy);
};
// 前期以前の仕訳を触るときの確認（サーバーが past_period を返したら、確認して ackPast 付きでやり直す）
export async function withPastAck(send) {
  let j = await send(false);
  if (j && j.error === "past_period") { if (!confirm(`⚠ 警告\n${j.message}`)) return { ok: false, cancelled: true }; j = await send(true); }
  return j;
}
