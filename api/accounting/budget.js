// api/accounting/budget.js ── 月あたりの予算（売上高・売上原価・販管費）：取得(GET) / 設定(PUT)
import { redis } from "../_lib/redis.js";
import { requireAccounting, acctKey } from "./_guard.js";

export default async function handler(req, res) {
  const ctx = await requireAccounting(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method === "GET") return res.status(200).json({ ok: true, data: (await redis.get(acctKey.budget(tenant))) || { sales: 0, cogs: 0, sga: 0 } });
  if (req.method === "PUT") {
    const b = req.body || {};
    const n = (v) => Math.max(0, Math.round(Number(v) || 0));
    const data = { sales: n(b.sales), cogs: n(b.cogs), sga: n(b.sga) };
    await redis.set(acctKey.budget(tenant), data);
    return res.status(200).json({ ok: true, data });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
