// 予約の更新(PUT)・削除(DELETE)。入金は {paid:true}、返金は {refunded:true}
import { redis } from "../../_lib/redis.js";
import { requirePos, posKey } from "../_guard.js";
import { clean, STATUSES } from "./index.js";

export default async function handler(req, res) {
  const ctx = await requirePos(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  const cur = await redis.get(posKey.resv(tenant, req.query.id));
  if (!cur) return res.status(404).json({ ok: false, error: "not_found" });
  if (req.method === "PUT") {
    const b = req.body || {};
    const next = { ...cur, ...clean(b, cur), updatedAt: Date.now() };
    if (STATUSES.includes(b.status)) next.status = b.status;
    if (b.paid === true && !cur.paid) { next.paid = true; next.paidAt = Date.now(); }
    if (b.paid === false) { next.paid = false; delete next.paidAt; }
    if (b.refunded === true && cur.paid) { next.refunded = true; next.refundedAt = Date.now(); }
    await redis.set(posKey.resv(tenant, cur.id), next);
    return res.status(200).json({ ok: true, data: next });
  }
  if (req.method === "DELETE") {
    await redis.del(posKey.resv(tenant, cur.id)); await redis.srem(posKey.resvs(tenant), cur.id);
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
