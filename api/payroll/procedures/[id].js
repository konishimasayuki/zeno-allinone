// api/payroll/procedures/[id].js ── 手続きの更新(PUT)・削除(DELETE)
import { redis } from "../../_lib/redis.js";
import { requirePayroll, payKey } from "../_guard.js";
import { clean } from "./index.js";

export default async function handler(req, res) {
  const ctx = await requirePayroll(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  const cur = await redis.get(payKey.proc(tenant, req.query.id));
  if (!cur) return res.status(404).json({ ok: false, error: "not_found" });
  if (req.method === "PUT") { const n = clean(req.body || {}, cur); await redis.set(payKey.proc(tenant, cur.id), n); return res.status(200).json({ ok: true, data: n }); }
  if (req.method === "DELETE") { await redis.del(payKey.proc(tenant, cur.id)); await redis.srem(payKey.procs(tenant), cur.id); return res.status(200).json({ ok: true }); }
  return res.status(405).json({ ok: false, error: "method" });
}
