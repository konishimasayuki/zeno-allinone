// 勤怠から時間外労働を集計（所定8時間/日を超えた分）
import { mgetByIds } from "../_lib/core.js";
import { redis } from "../_lib/redis.js";
import { attKey } from "../attendance/records.js";

const mins = (hm) => { const m = /^(\d{2}):(\d{2})$/.exec(hm || ""); return m ? +m[1] * 60 + +m[2] : null; };
export const normName = (s) => String(s || "").replace(/[\s　]/g, "");

export function otMinutes(r) {
  const a = mins(r.in), b = mins(r.out);
  if (a === null || b === null || b <= a) return 0;
  return Math.max(0, b - a - (Number(r.breakMin) || 0) - 480);
}

// → Map(userId) { name, minutes, days }
export async function otByUser(tenant, ym) {
  const members = await redis.smembers(attKey.month(tenant, ym));
  const recs = members.length ? await mgetByIds(members, (m) => { const [u, d] = m.split("|"); return attKey.rec(tenant, u, d); }) : [];
  const out = new Map();
  for (const r of recs) {
    const o = out.get(r.userId) || { userId: r.userId, name: r.name, minutes: 0, days: 0 };
    o.minutes += otMinutes(r); o.days += r.in && r.out ? 1 : 0; out.set(r.userId, o);
  }
  return out;
}
export async function otHoursByName(tenant, ym) {
  const m = new Map();
  for (const o of (await otByUser(tenant, ym)).values()) m.set(normName(o.name), Math.round(o.minutes / 6) / 10);
  return m;
}
