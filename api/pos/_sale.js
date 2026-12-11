// api/pos/_sale.js ── 会計（売上）を確定する共通処理。レジと、テーブル会計（モバイルオーダー）の両方で使う。
import { deductForSale } from "../inventory/_lib.js";
import { redis } from "../_lib/redis.js";
import { calcTax } from "../_lib/tax.js";
import { posKey, jstDate } from "./_guard.js";
import { ALL_METHODS, getPosSettings } from "./_settings.js";

export const METHODS = ALL_METHODS;

// 支払いの内訳（分割会計に対応）。古い売上は method / total から作る
export const payBreakdown = (sale) => (sale.payments && sale.payments.length ? sale.payments : [{ method: sale.method, amount: sale.total }]);

// 値引き：{type:"percent"|"yen", value}。税率ごとの対象額に按分して、マイナスの明細として入れる（税の計算が崩れない）
const roundBy = (mode, v) => (mode === "ceil" ? Math.ceil(v) : mode === "floor" ? Math.floor(v) : Math.round(v));
export function discountLines(items, discount, round = "round") {
  if (!discount || !(Number(discount.value) > 0)) return [];
  const by = { 10: 0, 8: 0 };
  for (const it of items) by[it.rate === 8 ? 8 : 10] += Math.round(it.qty * it.price);
  const gross = by[10] + by[8];
  if (!gross) return [];
  let total = discount.type === "percent" ? roundBy(round, gross * Math.min(100, Number(discount.value)) / 100) : Math.round(Number(discount.value));
  total = Math.max(0, Math.min(gross, total));
  if (!total) return [];
  const a10 = Math.round(total * by[10] / gross), a8 = total - a10;
  const label = discount.type === "percent" ? `値引き（${discount.value}%）` : "値引き";
  return [[10, a10], [8, a8]].filter(([, a]) => a > 0).map(([rate, a]) => ({ name: label, qty: 1, price: -a, rate }));
}

// items: [{ name, qty, price(税込), rate }]  → { error } | { sale }
// payments: [{method, amount, tendered?}]（分割会計）。無ければ method / tendered の単独払い
export async function createSale(tenant, staff, { mode, method, tendered, items, tableName, extra, discount, payments, guests, dateOverride, atOverride }) {
  const st = await getPosSettings(tenant);
  const all = [...items, ...discountLines(items, discount, st.discountRound)];
  const calc = calcTax(all, "inclusive", st.taxRound);
  let pays = null, given = null, change = 0;
  if (Array.isArray(payments) && payments.length > 1) {
    pays = payments.map((p) => ({ method: METHODS.includes(p.method) ? p.method : "現金", amount: Math.round(Number(p.amount)), tendered: p.tendered != null ? Math.round(Number(p.tendered)) : undefined }));
    if (pays.some((p) => !(p.amount > 0)) || pays.reduce((a, p) => a + p.amount, 0) !== calc.total) return { error: "split_mismatch" };
    for (const p of pays) if (p.method === "現金") { const g = p.tendered ?? p.amount; if (g < p.amount) return { error: "short_cash" }; change += g - p.amount; given = (given || 0) + g; }
    method = "分割";
    if (pays.some((p) => !st.methods.includes(p.method))) return { error: "method_disabled" };
  } else {
    if (!METHODS.includes(method)) method = st.methods.includes("現金") ? "現金" : st.methods[0];
    if (!st.methods.includes(method)) return { error: "method_disabled" };
    if (method === "現金") {
      given = Math.round(Number(tendered));
      if (!Number.isFinite(given) || given < calc.total) return { error: "short_cash" };
      change = given - calc.total;
    }
  }
  const now = atOverride || Date.now();
  const date = dateOverride || jstDate(now);
  const seq = await redis.incr(posKey.saleSeq(tenant, date));
  const id = `${date.replace(/-/g, "")}-${String(seq).padStart(4, "0")}`;
  const sale = {
    id, no: id, date, createdAt: now, mode, method, tendered: given, change,
    items: calc.lines, groups: calc.groups, tax: calc.tax, total: calc.total, staff,
    ...(pays ? { payments: pays } : {}),
    ...(discount && calc.lines.some((l) => l.price < 0) ? { discount: { type: discount.type, value: Number(discount.value) } } : {}),
    ...(Number(guests) > 0 ? { guests: Math.min(99, Math.round(Number(guests))) } : {}),
    ...(tableName ? { tableName } : {}),
    ...(extra || {}),
  };
  await redis.set(posKey.sale(tenant, id), sale);
  await redis.sadd(posKey.salesDay(tenant, date), id);
  await redis.incrby(posKey.sum(tenant, date.slice(0, 7)), calc.total);
  // 在庫マスタがあれば、販売した商品を在庫から自動で引く（失敗しても会計は止めない）
  try { const used = await deductForSale(tenant, sale); if (used.length) { sale.invUsed = used; await redis.set(posKey.sale(tenant, id), sale); } } catch (e) { console.error("deductForSale", e); }
  return { sale };
}
