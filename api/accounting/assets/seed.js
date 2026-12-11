// api/accounting/assets/seed.js ── デモ：固定資産台帳
import { redis } from "../../_lib/redis.js";
import { requireAccounting, acctKey, pad4 } from "../_guard.js";

const ROWS = [
  ["POSレジ機器 2台", "工具器具備品", "2024-04-01", 760000, "定額法", 5, "天神店"],
  ["業務用エスプレッソマシン", "機械装置", "2025-10-15", 1980000, "定額法", 9, "博多店"],
  ["配送用バン", "車両運搬具", "2024-06-20", 2400000, "定額法", 4, "鳥栖倉庫"],
  ["ノートPC 6台", "工具器具備品", "2025-09-01", 1080000, "定額法", 4, "本社"],
  ["店舗内装", "建物", "2025-04-01", 3600000, "定額法", 15, "博多店"],
];
export default async function handler(req, res) {
  const ctx = await requireAccounting(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  if ((await redis.scard(acctKey.assets(tenant))) > 0) return res.status(409).json({ ok: false, error: "already_seeded" });
  for (const [name, category, acquiredAt, cost, method, life, location] of ROWS) {
    const seq = await redis.incr(acctKey.assetSeq(tenant));
    const a = { id: `fa${seq}`, code: `FA${pad4(seq)}`, name, category, acquiredAt, cost, method, life, location, postedMonths: [], createdAt: Date.now() };
    await redis.set(acctKey.asset(tenant, a.id), a);
    await redis.sadd(acctKey.assets(tenant), a.id);
  }
  return res.status(200).json({ ok: true, count: ROWS.length });
}
