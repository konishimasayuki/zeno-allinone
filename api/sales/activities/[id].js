// api/sales/activities/[id].js ── 営業活動：更新(PUT) / 削除(DELETE)
import { redis } from "../../_lib/redis.js";
import { requireSales, salesKey } from "../_guard.js";
import { cleanAct } from "./index.js";

export default async function handler(req, res) {
  const ctx = await requireSales(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  const cur = await redis.get(salesKey.act(tenant, req.query.id));
  if (!cur) return res.status(404).json({ ok: false, error: "not_found" });
  if (req.method === "PUT") {
    const next = cleanAct(req.body || {}, cur);
    await redis.set(salesKey.act(tenant, cur.id), next);
    return res.status(200).json({ ok: true, data: next });
  }
  if (req.method === "DELETE") {
    await redis.del(salesKey.act(tenant, cur.id));
    await redis.srem(salesKey.acts(tenant), cur.id);
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
