// api/accounting/assets/[id].js ── 固定資産：更新(PUT) / 削除(DELETE)
import { redis } from "../../_lib/redis.js";
import { requireAccounting, acctKey } from "../_guard.js";
import { clean } from "./index.js";

export default async function handler(req, res) {
  const ctx = await requireAccounting(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  const cur = await redis.get(acctKey.asset(tenant, req.query.id));
  if (!cur) return res.status(404).json({ ok: false, error: "not_found" });
  if (req.method === "PUT") {
    const next = clean(req.body || {}, cur);
    await redis.set(acctKey.asset(tenant, cur.id), next);
    return res.status(200).json({ ok: true, data: next });
  }
  if (req.method === "DELETE") {
    await redis.del(acctKey.asset(tenant, cur.id));
    await redis.srem(acctKey.assets(tenant), cur.id);
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
