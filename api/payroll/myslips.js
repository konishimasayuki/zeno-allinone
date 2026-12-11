// api/payroll/myslips.js ── 自分の給与明細（配信済みのみ）：一覧(GET) / 既読にする(POST {ym})
//  社員は労務モジュールの権限がなくても、自分の名前（人事台帳の氏名）の明細だけ見られる。
import { getCurrentUser } from "../_lib/core.js";
import { redis } from "../_lib/redis.js";
import { payKey, hrRoster } from "./_guard.js";
import { normName } from "./_ot.js";

export default async function handler(req, res) {
  const me = await getCurrentUser(req);
  if (!me || !me.company) return res.status(401).json({ ok: false, error: "unauthorized" });
  const tenant = me.company;
  const roster = await hrRoster(tenant);
  const emp = roster.find((e) => normName(e.name) === normName(me.name));
  if (!emp) return res.status(200).json({ ok: true, data: [], linked: false });

  if (req.method === "GET") {
    const runs = (await redis.smembers(payKey.payRuns(tenant))).sort().reverse();
    const out = [];
    for (const ym of runs) {
      const s = await redis.get(payKey.payslip(tenant, ym, emp.id));
      if (s && s.deliveredAt) out.push(s);
    }
    return res.status(200).json({ ok: true, data: out, linked: true });
  }
  if (req.method === "POST") {
    const ym = String((req.body || {}).ym || "");
    const s = await redis.get(payKey.payslip(tenant, ym, emp.id));
    if (!s || !s.deliveredAt) return res.status(404).json({ ok: false, error: "not_found" });
    if (!s.readAt) { s.readAt = Date.now(); await redis.set(payKey.payslip(tenant, ym, emp.id), s); }
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
