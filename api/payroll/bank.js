// api/payroll/bank.js ── 給与振込の振込元（会社側）の設定：取得(GET) / 保存(PUT)
import { redis } from "../_lib/redis.js";
import { requirePayroll, payKey } from "./_guard.js";

const F = ["clientCode", "clientName", "bankCode", "bankName", "branchCode", "branchName", "accountType", "accountNumber"];
export default async function handler(req, res) {
  const ctx = await requirePayroll(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method === "GET") return res.status(200).json({ ok: true, data: (await redis.get(payKey.companyBank(tenant))) || { accountType: "1" } });
  if (req.method === "PUT") {
    const cur = (await redis.get(payKey.companyBank(tenant))) || {};
    for (const f of F) if (req.body?.[f] !== undefined) cur[f] = String(req.body[f]).slice(0, 40);
    await redis.set(payKey.companyBank(tenant), cur);
    return res.status(200).json({ ok: true, data: cur });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
