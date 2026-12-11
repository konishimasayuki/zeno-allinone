// api/hr/leave.js ── 有給の取得状況と年5日の取得義務（付与日数が10日以上の社員が対象）
import { redis } from "../_lib/redis.js";
import { mgetByIds } from "../_lib/core.js";
import { requireHr, hrKey, todayJst } from "./_guard.js";
import { allRequests } from "./requests/_lib.js";

// 勤続年数に応じた法定付与日数（通常の労働者／週3日勤務の目安）
const FULL = [[0.5, 10], [1.5, 11], [2.5, 12], [3.5, 14], [4.5, 16], [5.5, 18], [6.5, 20]];
const PART = [[0.5, 5], [1.5, 6], [2.5, 6], [3.5, 8], [4.5, 9], [5.5, 10], [6.5, 11]];
export function granted(joinDate, type, today) {
  if (!joinDate) return 0;
  const yrs = (new Date(today) - new Date(joinDate)) / (365.25 * 86400000);
  const tbl = type === "パート" ? PART : FULL;
  let g = 0; for (const [y, d] of tbl) if (yrs >= y) g = d;
  return g;
}

export default async function handler(req, res) {
  const ctx = await requireHr(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "method" });
  const today = todayJst();
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
  const fyStart = `${m >= 4 ? y : y - 1}-04-01`, fyEnd = `${m >= 4 ? y + 1 : y}-03-31`;
  const ids = await redis.smembers(hrKey.employees(tenant));
  const emps = (ids.length ? await mgetByIds(ids, (id) => hrKey.employee(tenant, id)) : []).filter((e) => e.status === "在籍");
  const reqs = await allRequests(tenant);
  const approved = reqs.filter((r) => r.type === "有給休暇" && r.status === "承認済み" && r.from >= fyStart && r.from <= fyEnd);
  const rows = emps.map((e) => {
    const g = granted(e.joinDate, e.employmentType, today);
    const t = approved.filter((r) => r.empId === e.id).reduce((a, r) => a + (r.days || 1), 0);
    const must = g >= 10;
    return { empId: e.id, name: e.name, department: e.department, employmentType: e.employmentType, granted: g, taken: t, remaining: Math.max(0, g - t), must, shortage: must && t < 5, rate: g ? Math.round(t / g * 100) : 0 };
  }).filter((r) => r.granted > 0);
  rows.sort((a, b) => a.taken - b.taken);
  const monthTaken = approved.filter((r) => r.from.slice(0, 7) === today.slice(0, 7)).reduce((a, r) => a + (r.days || 1), 0);
  const must = rows.filter((r) => r.must);
  return res.status(200).json({ ok: true, data: {
    fyStart, fyEnd, rows,
    kpi: { pending: reqs.filter((r) => r.status === "承認待ち").length, monthTaken, shortage: must.filter((r) => r.shortage).length, deadline: fyEnd,
      avgTaken: must.length ? Math.round(must.reduce((a, r) => a + r.taken, 0) / must.length * 10) / 10 : 0 },
  } });
}
