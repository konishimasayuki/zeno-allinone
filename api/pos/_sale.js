// api/pos/_sale.js ── 会計（売上）を確定する共通処理。レジと、テーブル会計（モバイルオーダー）の両方で使う。
import { redis } from "../_lib/redis.js";
import { calcTax } from "../_lib/tax.js";
import { posKey, jstDate } from "./_guard.js";

export const METHODS = ["現金", "クレジット", "電子マネー", "QR決済"];

// items: [{ name, qty, price(税込), rate }]  → { error } | { sale }
export async function createSale(tenant, staff, { mode, method, tendered, items, tableName, extra }) {
  const calc = calcTax(items, "inclusive", "floor");
  if (!METHODS.includes(method)) method = "現金";
  let given = null, change = 0;
  if (method === "現金") {
    given = Math.round(Number(tendered));
    if (!Number.isFinite(given) || given < calc.total) return { error: "short_cash" };
    change = given - calc.total;
  }
  const now = Date.now();
  const date = jstDate(now);
  const seq = await redis.incr(posKey.saleSeq(tenant, date));
  const id = `${date.replace(/-/g, "")}-${String(seq).padStart(4, "0")}`;
  const sale = {
    id, no: id, date, createdAt: now, mode, method, tendered: given, change,
    items: calc.lines, groups: calc.groups, tax: calc.tax, total: calc.total, staff,
    ...(tableName ? { tableName } : {}),
    ...(extra || {}),
  };
  await redis.set(posKey.sale(tenant, id), sale);
  await redis.sadd(posKey.salesDay(tenant, date), id);
  await redis.incrby(posKey.sum(tenant, date.slice(0, 7)), calc.total);
  return { sale };
}
