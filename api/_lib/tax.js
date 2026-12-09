// api/_lib/tax.js ── 消費税の計算（標準10%／軽減8%）。インボイス制度の「税率ごとに1回の端数処理」に対応。
// 端数処理は切り捨て（既定）。サーバー側で必ず再計算し、クライアントの合計値は信用しない。
export const RATES = [10, 8];

function roundBy(mode, v) {
  if (mode === "ceil") return Math.ceil(v);
  if (mode === "round") return Math.round(v);
  return Math.floor(v);
}

// items: [{ name, qty, price, rate }]（rate は 10 か 8）
// mode: "exclusive"（税抜単価・請求書/見積書）| "inclusive"（税込単価・レシート）
export function calcTax(items, mode = "exclusive", rounding = "floor") {
  const by = { 10: 0, 8: 0 };
  const lines = (items || []).map((it) => {
    const rate = Number(it.rate) === 8 ? 8 : 10;
    const qty = Number(it.qty) || 0;
    const price = Number(it.price) || 0;
    const amount = Math.round(qty * price);
    by[rate] += amount;
    return { name: String(it.name || ""), qty, unit: it.unit || "", price, rate, amount };
  });
  const groups = RATES.map((rate) => {
    const base = by[rate];
    const tax = mode === "inclusive"
      ? roundBy(rounding, (base * rate) / (100 + rate))
      : roundBy(rounding, (base * rate) / 100);
    return {
      rate,
      base, // exclusive: 税抜対象額 / inclusive: 税込対象額
      tax,
      net: mode === "inclusive" ? base - tax : base,
      gross: mode === "inclusive" ? base : base + tax,
    };
  });
  const subtotal = groups.reduce((s, g) => s + g.net, 0);
  const tax = groups.reduce((s, g) => s + g.tax, 0);
  return { lines, groups, subtotal, tax, total: subtotal + tax };
}
