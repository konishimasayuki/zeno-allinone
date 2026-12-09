// api/pos/products/index.js ── 商品マスタ：一覧(GET) / 追加(POST)
// price は税込。isFood=true の商品は 店内飲食=10% / 持ち帰り=8%（軽減税率）。false は常に10%。
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requirePos, posKey } from "../_guard.js";

export function cleanProduct(b) {
  const price = Math.round(Number(b.price));
  return {
    name: String(b.name || "").slice(0, 60),
    price: Number.isFinite(price) && price >= 0 ? price : 0,
    isFood: !!b.isFood,
    category: String(b.category || "").slice(0, 30),
    active: b.active !== false,
  };
}

export default async function handler(req, res) {
  const ctx = await requirePos(req, res);
  if (!ctx) return;
  const { tenant } = ctx;

  if (req.method === "GET") {
    const ids = await redis.smembers(posKey.products(tenant));
    const list = await mgetByIds(ids, (id) => posKey.product(tenant, id));
    list.sort((a, b) => (a.category || "").localeCompare(b.category || "") || a.seq - b.seq);
    return res.status(200).json({ ok: true, data: list });
  }

  if (req.method === "POST") {
    const p = cleanProduct(req.body || {});
    if (!p.name) return res.status(400).json({ ok: false, error: "missing_name" });
    const seq = await redis.incr(posKey.productSeq(tenant));
    const prod = { id: `p${seq}`, seq, ...p, createdAt: Date.now() };
    await redis.set(posKey.product(tenant, prod.id), prod);
    await redis.sadd(posKey.products(tenant), prod.id);
    return res.status(200).json({ ok: true, data: prod });
  }

  return res.status(405).json({ ok: false, error: "method" });
}
