// api/attendance/overview.js ── 勤怠・打刻のダッシュボード（今日の打刻・打刻漏れ・承認待ち・残業平均）
import { redis } from "../_lib/redis.js";
import { mgetByIds } from "../_lib/core.js";
import { guard, jstDate } from "../_lib/mod.js";
import { attKey } from "./records.js";
import { otByUser } from "../payroll/_ot.js";

const requireAtt = guard("attendance");
const toMin = (hm) => (hm ? Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3)) : null);

export default async function handler(req, res) {
  const ctx = await requireAtt(req, res);
  if (!ctx) return;
  const { me, tenant } = ctx;
  if (!me.canManageUsers) return res.status(403).json({ ok: false, error: "forbidden" });
  const today = jstDate(), ym = today.slice(0, 7);
  const members = await redis.smembers(attKey.month(tenant, ym));
  const recs = members.length ? await mgetByIds(members, (m) => { const [u, d] = m.split("|"); return attKey.rec(tenant, u, d); }) : [];
  const todays = recs.filter((r) => r.date === today).sort((a, b) => (a.in || "99").localeCompare(b.in || "99"));
  const missing = recs.filter((r) => r.date < today && ((r.in && !r.out) || (!r.in && r.out)));
  const working = todays.filter((r) => r.in && !r.out).length;
  const ot = await otByUser(tenant, ym);
  const vals = [...ot.values()].map((v) => v.minutes);
  const avgOt = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length / 6) / 10 : 0;
  const reqIds = await redis.smembers(`zeno:${tenant}:hr:reqs`);
  const reqs = reqIds.length ? await mgetByIds(reqIds, (id) => `zeno:${tenant}:hr:req:${id}`) : [];
  const pending = reqs.filter((r) => r.status === "承認待ち").sort((a, b) => (b.filedAt || "").localeCompare(a.filedAt || ""));
  return res.status(200).json({ ok: true, data: {
    today, working, missing: missing.length, avgOt, pendingCount: pending.length,
    todays: todays.map((r) => ({ name: r.name, in: r.in, out: r.out, state: r.in && !r.out ? "勤務中" : r.in && r.out ? "退勤済" : "打刻漏れ", late: toMin(r.in) > 9 * 60 + 5 })),
    missingList: missing.slice(0, 8).map((r) => ({ name: r.name, date: r.date, in: r.in, out: r.out })),
    pending: pending.slice(0, 6),
  } });
}
