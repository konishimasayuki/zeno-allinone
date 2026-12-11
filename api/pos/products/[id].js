// api/pos/products/[id].js ── 商品：更新(PUT) / 削除(DELETE)
import { redis } from "../../_lib/redis.js";
import { requirePos, posKey } from "../_guard.js";
import { cleanProduct, applyExtras, dupBarcode } from "./index.js";

export default async function handler(req, res) {
  const ctx = await requirePos(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  const { id } = req.query;
  const cur = await redis.get(posKey.product(tenant, id));
  if (!cur) return res.status(404).json({ ok: false, error: "not_found" });

  if (req.method === "PUT") {
    const b = req.body || {};
    const next = { ...cur, ...cleanProduct({ ...cur, ...b }), updatedAt: Date.now() };
    if (await dupBarcode(tenant, next.barcode, id)) return res.status(409).json({ ok: false, error: "dup_barcode" });
    const x = await applyExtras(tenant, next, b, cur);
    await redis.set(posKey.product(tenant, id), x.prod);
    return res.status(200).json({ ok: true, data: x.prod, trError: x.trError });
  }
  if (req.method === "DELETE") {
    await redis.del(posKey.product(tenant, id));
    await redis.del(posKey.img(tenant, id));
    await redis.srem(posKey.products(tenant), id);
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
