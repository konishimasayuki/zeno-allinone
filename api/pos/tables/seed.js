// api/pos/tables/seed.js ── デモ用：テーブル6卓と、注文中のサンプルオーダーを投入
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requirePos, posKey, tokenKey } from "../_guard.js";
import { newToken } from "./index.js";

export default async function handler(req, res) {
  const ctx = await requirePos(req, res);
  if (!ctx) return;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const { tenant } = ctx;
  if ((await redis.scard(posKey.tables(tenant))) > 0) return res.status(409).json({ ok: false, error: "already_seeded" });

  const tables = [];
  for (let i = 1; i <= 6; i++) {
    const seq = await redis.incr(posKey.tableSeq(tenant));
    const t = { id: `tb${seq}`, seq, name: `テーブル${i}`, token: newToken(), active: true, createdAt: Date.now() };
    await redis.set(posKey.table(tenant, t.id), t);
    await redis.sadd(posKey.tables(tenant), t.id);
    await redis.set(tokenKey(t.token), { tenant, tableId: t.id });
    tables.push(t);
  }
  // 注文中のサンプル（商品が入っていれば）
  const prods = await mgetByIds(await redis.smembers(posKey.products(tenant)), (id) => posKey.product(tenant, id));
  const byName = new Map(prods.map((p) => [p.name, p]));
  const plan = [
    [0, "served", 28, [["ブレンドコーヒー", 2], ["チーズケーキ", 1]]],
    [0, "new", 3, [["カフェラテ", 1]]],
    [2, "cooking", 8, [["サンドイッチ", 2], ["アイスティー", 2]]],
    [4, "new", 1, [["焼き菓子", 3], ["ブレンドコーヒー", 1]]],
  ];
  for (const [ti, status, minAgo, list] of plan) {
    const items = list.filter(([n]) => byName.has(n)).map(([n, qty]) => { const p = byName.get(n); return { productId: p.id, name: p.name, qty, price: p.price, rate: 10 }; });
    if (!items.length) continue;
    const seq = await redis.incr(posKey.orderSeq(tenant));
    const o = { id: `o${seq}`, no: seq, tableId: tables[ti].id, tableName: tables[ti].name, items, status, createdAt: Date.now() - minAgo * 60000 };
    await redis.set(posKey.order(tenant, o.id), o);
    await redis.sadd(posKey.tableOrders(tenant, tables[ti].id), o.id);
  }
  return res.status(200).json({ ok: true, count: tables.length });
}
