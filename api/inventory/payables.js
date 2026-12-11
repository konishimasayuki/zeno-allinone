// api/inventory/payables.js ── 仕入先ごとの今月の仕入と買掛金残高(GET) / 支払の記録(POST {supplier, amount})
import { redis } from "../_lib/redis.js";
import { requireInventory, invKey } from "./_guard.js";
import { todayJst } from "./_lib.js";

export default async function handler(req, res) {
  const ctx = await requireInventory(req, res);
  if (!ctx) return;
  const { tenant, me } = ctx;
  const ap = (await redis.get(invKey.ap(tenant))) || {};
  if (req.method === "GET") {
    const ym = todayJst().slice(0, 7);
    const data = Object.entries(ap).map(([name, s]) => ({ name, balance: s.balance, monthPurchase: s.months?.[ym] || 0, lastPaid: s.paid?.length ? s.paid[s.paid.length - 1] : null }));
    return res.status(200).json({ ok: true, data });
  }
  if (req.method === "POST") {
    const b = req.body || {};
    const amt = Math.round(Number(b.amount));
    if (!ap[b.supplier] || !(amt > 0) || amt > ap[b.supplier].balance) return res.status(400).json({ ok: false, error: "bad_amount" });
    ap[b.supplier].balance -= amt;
    ap[b.supplier].paid = [...(ap[b.supplier].paid || []), { at: Date.now(), by: me.name, amount: amt }].slice(-12);
    await redis.set(invKey.ap(tenant), ap);
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
