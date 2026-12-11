// api/inventory/_lib.js ── 在庫の共通処理：拠点別在庫・入出庫の記録・買掛金・POS販売の在庫引き落とし
import { redis } from "../_lib/redis.js";
import { mgetByIds } from "../_lib/core.js";
import { invKey, pad4 } from "./_guard.js";

export const DEFAULT_LOCS = ["本店", "倉庫"];
export const REASONS = {
  purchase: ["入庫", "in"], return_in: ["返品（入庫）", "in"], adjust_in: ["入庫調整", "in"], move_in: ["店舗間移動（入）", "in"], count_in: ["棚卸差異（増）", "in"],
  sale: ["レジ販売", "out"], consume: ["消費", "out"], transfer: ["持出", "out"], disposal: ["廃棄", "out"], return_out: ["返品（仕入先へ）", "out"], move_out: ["店舗間移動（出）", "out"], count_out: ["棚卸差異（減）", "out"],
};
export const todayJst = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
export const r2 = (n) => Math.round(n * 100) / 100;

export async function getLocs(t) {
  const l = await redis.get(invKey.locations(t));
  return Array.isArray(l) && l.length ? l : DEFAULT_LOCS;
}
export async function allItems(t) {
  const ids = await redis.smembers(invKey.items(t));
  return ids.length ? await mgetByIds(ids, (id) => invKey.item(t, id)) : [];
}
// 拠点別在庫（旧データは theoreticalStock を最初の拠点に置く）
export function stocksOf(item, locs) {
  if (item.stocks) return item.stocks;
  return { [locs[0]]: item.theoreticalStock || 0 };
}
export function totalOf(stocks) { return r2(Object.values(stocks).reduce((a, b) => a + (Number(b) || 0), 0)); }
export function putStock(item, locs, loc, qty) {
  const st = { ...stocksOf(item, locs), [loc]: r2(qty) };
  item.stocks = st; item.theoreticalStock = totalOf(st); item.updatedAt = Date.now();
}

// 在庫を動かして履歴を残す（delta は +入庫 / -出庫）。足りなくても止めず 0 まで（allowNegative で負も可）
export async function moveStock(t, item, locs, loc, delta, reason, meta = {}) {
  const cur = stocksOf(item, locs)[loc] || 0;
  let next = r2(cur + delta);
  if (next < 0 && !meta.allowNegative) next = 0;
  putStock(item, locs, loc, next);
  await redis.set(invKey.item(t, item.id), item);
  const seq = await redis.incr(invKey.movementSeq(t));
  const id = `mv${seq}`;
  const [label, direction] = REASONS[reason] || [reason, delta < 0 ? "out" : "in"];
  const mv = { id, code: `MV${pad4(seq)}`, itemId: item.id, itemCode: item.code, itemName: item.name, direction, reason, reasonLabel: label,
    qty: Math.abs(r2(next - cur)), requested: Math.abs(delta), location: loc, stockAfter: next, destination: meta.counterpart || "", counterpart: meta.counterpart || "",
    slipNo: meta.slipNo || "", supplier: meta.supplier || "", unitCost: meta.unitCost ?? null, amount: meta.unitCost != null ? Math.round(Math.abs(delta) * meta.unitCost) : null,
    note: meta.note || "", ref: meta.ref || "", createdBy: meta.by || "", createdAt: meta.at || Date.now() };
  await redis.set(invKey.movement(t, id), mv);
  await redis.sadd(invKey.movements(t), id);
  return mv;
}

// 買掛金：仕入（入庫）で増え、支払で減る。{supplier:{balance, months:{YYYY-MM:仕入額}}}
export async function addPayable(t, supplier, amount, ym = todayJst().slice(0, 7)) {
  if (!supplier || !(amount > 0)) return;
  const ap = (await redis.get(invKey.ap(t))) || {};
  const s = ap[supplier] || { balance: 0, months: {}, paid: [] };
  s.balance += Math.round(amount); s.months[ym] = (s.months[ym] || 0) + Math.round(amount);
  ap[supplier] = s;
  await redis.set(invKey.ap(t), ap);
}

// POS の販売を在庫から引く。商品名が一致する在庫品は1:1、posUse（{POS商品名:使用量}）を持つ原材料はその量だけ引く。
export async function deductForSale(t, sale) {
  const items = await allItems(t);
  if (!items.length) return 0;
  const locs = await getLocs(t);
  const used = [];
  const lines = (sale.items || []).filter((l) => l.qty > 0 && !(l.price < 0));
  for (const it of items) {
    if (it.status === "取扱終了") continue;
    let use = 0;
    for (const l of lines) {
      if (l.name === it.name) use += l.qty;
      else if (it.posUse && it.posUse[l.name] > 0) use += l.qty * it.posUse[l.name];
    }
    if (use <= 0) continue;
    const loc = it.defaultLoc && locs.includes(it.defaultLoc) ? it.defaultLoc : locs[0];
    const mv = await moveStock(t, it, locs, loc, -use, "sale", { by: "POS自動", ref: sale.no, note: `レジ ${sale.no}`, at: sale.createdAt });
    used.push({ itemId: it.id, loc, qty: mv.qty });
  }
  return used;
}

// 会計の取消：引いた分を戻す
export async function restoreForSale(t, sale) {
  if (!sale.invUsed?.length) return 0;
  const locs = await getLocs(t);
  let n = 0;
  for (const u of sale.invUsed) {
    const it = await redis.get(invKey.item(t, u.itemId));
    if (!it || !(u.qty > 0)) continue;
    await moveStock(t, it, locs, locs.includes(u.loc) ? u.loc : locs[0], u.qty, "adjust_in", { by: "POS自動", ref: sale.no, note: `取消 ${sale.no}` });
    n++;
  }
  return n;
}

// 入庫（仕入）をまとめて登録：在庫に加算し、履歴と買掛金に反映
export async function receiveLines(t, me, { supplier, slipNo, loc, lines, ref, date }) {
  const locs = await getLocs(t);
  const place = locs.includes(loc) ? loc : locs[0];
  const at = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(date + "T03:00:00Z").getTime() : Date.now();
  const out = [];
  let amount = 0;
  for (const l of lines) {
    const qty = Number(l.qty);
    if (!(qty > 0)) continue;
    const it = await redis.get(invKey.item(t, l.itemId));
    if (!it) continue;
    const unitCost = l.unitCost !== undefined && l.unitCost !== "" ? Number(l.unitCost) || 0 : it.cost || 0;
    out.push(await moveStock(t, it, locs, place, qty, "purchase", { by: me.name, supplier, slipNo, unitCost, ref, at }));
    amount += Math.round(qty * unitCost);
    if (unitCost > 0 && unitCost !== it.cost && l.updateCost) { it.cost = unitCost; await redis.set(invKey.item(t, it.id), it); }
  }
  await addPayable(t, supplier, amount, (date || todayJst()).slice(0, 7));
  return { movements: out, amount };
}
