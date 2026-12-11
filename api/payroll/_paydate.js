// api/payroll/_paydate.js ── 給料日の設定と、対象月→支給日の計算
export const PAYCFG_DEFAULTS = { closeDay: 0, payMonth: "next", payDay: 25 }; // 締日0=月末／支給月 same=当月・next=翌月／支給日0=月末

const lastDay = (y, m) => new Date(y, m, 0).getDate();
const p2 = (n) => String(n).padStart(2, "0");

// 対象月(YYYY-MM＝働いた月)の給与を支給する日付(YYYY-MM-DD)
export function payDateOf(ym, cfg = PAYCFG_DEFAULTS) {
  let [y, m] = ym.split("-").map(Number);
  if (cfg.payMonth === "next") { m += 1; if (m > 12) { m = 1; y += 1; } }
  const d = cfg.payDay === 0 ? lastDay(y, m) : Math.min(cfg.payDay, lastDay(y, m));
  return `${y}-${p2(m)}-${p2(d)}`;
}
