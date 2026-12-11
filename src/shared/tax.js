// src/shared/tax.js ── 画面表示用の税計算（API の api/_lib/tax.js と同じ式。確定値は必ずサーバーが再計算する）
export const yen = (n) => "¥" + (Math.round(Number(n) || 0)).toLocaleString();

export function calcTax(items, mode = "exclusive", rounding = "floor") {
  const by = { 10: 0, 8: 0 };
  for (const it of items) {
    const rate = Number(it.rate) === 8 ? 8 : 10;
    by[rate] += Math.round((Number(it.qty) || 0) * (Number(it.price) || 0));
  }
  const groups = [10, 8].map((rate) => {
    const base = by[rate];
    const rf = rounding === "ceil" ? Math.ceil : rounding === "round" ? Math.round : Math.floor;
    const tax = rf(mode === "inclusive" ? (base * rate) / (100 + rate) : (base * rate) / 100);
    return { rate, base, tax, net: mode === "inclusive" ? base - tax : base, gross: mode === "inclusive" ? base : base + tax };
  });
  const subtotal = groups.reduce((s, g) => s + g.net, 0);
  const tax = groups.reduce((s, g) => s + g.tax, 0);
  return { groups, subtotal, tax, total: subtotal + tax };
}
