// api/pos/tables/index.js ── テーブル：一覧（会計前オーダー込み）(GET) / 追加(POST)
import { randomBytes } from "node:crypto";
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { calcTax } from "../../_lib/tax.js";
import { requirePos, posKey, tokenKey } from "../_guard.js";

export const newToken = () => randomBytes(12).toString("base64url");

// 会計前（キャンセル以外）のオーダーと、そのお会計（税込・税率別）
export async function openOrders(tenant, tableId) {
  const ids = await redis.smembers(posKey.tableOrders(tenant, tableId));
  const orders = await mgetByIds(ids, (id) => posKey.order(tenant, id));
  orders.sort((a, b) => a.createdAt - b.createdAt);
  const live = orders.filter((o) => o.status !== "cancelled");
  const calc = calcTax(live.flatMap((o) => o.items), "inclusive", "floor");
  return { orders, bill: { groups: calc.groups, tax: calc.tax, total: calc.total } };
}

export default async function handler(req, res) {
  const ctx = await requirePos(req, res);
  if (!ctx) return;
  const { tenant } = ctx;

  if (req.method === "GET") {
    const ids = await redis.smembers(posKey.tables(tenant));
    const tables = await mgetByIds(ids, (id) => posKey.table(tenant, id));
    tables.sort((a, b) => a.seq - b.seq);
    const out = [];
    for (const t of tables) out.push({ ...t, ...(await openOrders(tenant, t.id)) });
    return res.status(200).json({ ok: true, data: out });
  }

  if (req.method === "POST") {
    const name = String((req.body || {}).name || "").trim().slice(0, 20);
    if (!name) return res.status(400).json({ ok: false, error: "missing_name" });
    const seq = await redis.incr(posKey.tableSeq(tenant));
    const t = { id: `tb${seq}`, seq, name, token: newToken(), active: true, createdAt: Date.now() };
    await redis.set(posKey.table(tenant, t.id), t);
    await redis.sadd(posKey.tables(tenant), t.id);
    await redis.set(tokenKey(t.token), { tenant, tableId: t.id });
    return res.status(200).json({ ok: true, data: t });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
