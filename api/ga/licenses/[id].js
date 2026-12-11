// 更新(PUT)：{renew:{expiresAt}} で更新済みにする。削除(DELETE)
import { redis } from "../../_lib/redis.js";
import { requireGa, gaKey2, todayJst } from "../_guard.js";
import { clean } from "./index.js";

export default async function handler(req, res) {
  const ctx = await requireGa(req, res);
  if (!ctx) return;
  const { tenant, me } = ctx;
  const cur = await redis.get(gaKey2.license(tenant, req.query.id));
  if (!cur) return res.status(404).json({ ok: false, error: "not_found" });
  if (req.method === "PUT") {
    const b = req.body || {};
    const next = { ...cur, ...clean(b, cur), updatedAt: Date.now() };
    if (b.renew && /^\d{4}-\d{2}-\d{2}$/.test(b.renew.expiresAt || "")) {
      next.history = [...(cur.history || []), { at: todayJst(), by: me.name, prev: cur.expiresAt, next: b.renew.expiresAt }].slice(-20);
      next.expiresAt = b.renew.expiresAt;
    }
    await redis.set(gaKey2.license(tenant, cur.id), next);
    return res.status(200).json({ ok: true, data: next });
  }
  if (req.method === "DELETE") { await redis.del(gaKey2.license(tenant, cur.id)); await redis.srem(gaKey2.licenses(tenant), cur.id); return res.status(200).json({ ok: true }); }
  return res.status(405).json({ ok: false, error: "method" });
}
