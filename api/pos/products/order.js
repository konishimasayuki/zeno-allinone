// 並び順の保存：POST {ids:[商品ID…]}（先頭から順に表示）
import { redis } from "../../_lib/redis.js";
import { requirePos, posKey } from "../_guard.js";

export default async function handler(req, res) {
  const ctx = await requirePos(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const ids = Array.isArray((req.body || {}).ids) ? req.body.ids.slice(0, 2000) : [];
  let n = 0;
  for (let i = 0; i < ids.length; i++) {
    const p = await redis.get(posKey.product(tenant, ids[i]));
    if (!p) continue;
    p.order = i + 1; await redis.set(posKey.product(tenant, p.id), p); n++;
  }
  return res.status(200).json({ ok: true, data: { updated: n } });
}
