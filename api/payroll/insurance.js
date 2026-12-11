// api/payroll/insurance.js ── 今月の社会保険料（会社負担）と労災・雇用保険料の概算（GET）：直近の給与計算から
import { redis } from "../_lib/redis.js";
import { mgetByIds } from "../_lib/core.js";
import { requirePayroll, payKey } from "./_guard.js";

export default async function handler(req, res) {
  const ctx = await requirePayroll(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "method" });
  const runs = (await redis.smembers(payKey.payRuns(tenant))).sort();
  const ym = runs[runs.length - 1];
  if (!ym) return res.status(200).json({ ok: true, data: null });
  const ids = await redis.smembers(payKey.payMembers(tenant, ym));
  const slips = ids.length ? await mgetByIds(ids, (id) => payKey.payslip(tenant, ym, id)) : [];
  const s = (f) => slips.reduce((t, x) => t + (x.calc[f] || 0), 0);
  const social = s("health") + s("nursing") + s("pension"); // 折半のため本人負担と同額
  const base = slips.reduce((t, x) => t + x.calc.base + x.calc.posA + x.calc.otherA + (x.calc.overtimePay || 0), 0);
  const child = Math.round(base * 0.0036); // 子ども・子育て拠出金（概算）
  const gross = s("gross");
  const labor = Math.round(gross * 0.003), employ = Math.round(gross * 0.0095); // 労災（業種により異なる・仮に0.3%）／雇用保険 事業主分（概算）
  return res.status(200).json({ ok: true, data: { ym, social: social + child, socialDetail: { health: s("health") + s("nursing"), pension: s("pension"), child }, labor, employ, note: "料率は概算です（労災は業種別、雇用保険は事業の種類別）。" } });
}
