// api/payroll/paycfg.js ── 給料日設定：GET / PUT {closeDay(0=月末,1〜28), payMonth(same|next), payDay(0=月末,1〜31)}
import { redis } from "../_lib/redis.js";
import { requirePayroll, payKey } from "./_guard.js";
import { PAYCFG_DEFAULTS } from "./_paydate.js";

export default async function handler(req, res) {
  const ctx = await requirePayroll(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  const cur = { ...PAYCFG_DEFAULTS, ...((await redis.get(payKey.payCfg(tenant))) || {}) };
  if (req.method === "GET") return res.status(200).json({ ok: true, data: cur });
  if (req.method === "PUT") {
    const b = req.body || {};
    const next = { ...cur };
    const bad = () => res.status(400).json({ ok: false, error: "invalid" });
    if (b.closeDay !== undefined) { const n = Number(b.closeDay); if (!Number.isInteger(n) || n < 0 || n > 28) return bad(); next.closeDay = n; }
    if (b.payMonth !== undefined) { if (!["same", "next"].includes(b.payMonth)) return bad(); next.payMonth = b.payMonth; }
    if (b.payDay !== undefined) { const n = Number(b.payDay); if (!Number.isInteger(n) || n < 0 || n > 31) return bad(); next.payDay = n; }
    await redis.set(payKey.payCfg(tenant), next);
    return res.status(200).json({ ok: true, data: next });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
