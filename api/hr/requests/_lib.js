// 休暇・各種申請の共通処理
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { hrKey, reqKey } from "../_guard.js";

export const DEFAULT_TYPES = [
  { name: "有給休暇", enabled: true, chain: ["店長", "総務"] },
  { name: "打刻修正", enabled: true, chain: ["店長"] },
  { name: "シフト交代", enabled: true, chain: ["店長"] },
  { name: "特別休暇", enabled: true, chain: ["部長"] },
];

export async function getTypes(tenant) {
  return (await redis.get(reqKey.settings(tenant))) || DEFAULT_TYPES;
}
export async function allRequests(tenant) {
  const ids = await redis.smembers(reqKey.all(tenant));
  const list = ids.length ? await mgetByIds(ids, (id) => reqKey.one(tenant, id)) : [];
  list.sort((a, b) => (b.filedAt || "").localeCompare(a.filedAt || "") || b.createdAt - a.createdAt);
  return list;
}
export function countDays(from, to) {
  if (!from) return 1;
  const a = new Date(from + "T00:00:00Z"), b = new Date((to || from) + "T00:00:00Z");
  return Math.max(1, Math.round((b - a) / 86400000) + 1);
}
// 有給が承認されたら、シフト表の該当日を「有」にする
export async function applyLeaveToShift(tenant, req) {
  if (req.type !== "有給休暇" || !req.from || !req.empId) return;
  const a = new Date(req.from + "T00:00:00Z"), b = new Date((req.to || req.from) + "T00:00:00Z");
  const boards = {};
  for (let d = new Date(a); d <= b; d = new Date(d.getTime() + 86400000)) {
    const iso = d.toISOString().slice(0, 10), ym = iso.slice(0, 7);
    boards[ym] = boards[ym] || (await redis.get(hrKey.shiftBoard(tenant, ym))) || { ym, assignments: {} };
    boards[ym].assignments[req.empId] = boards[ym].assignments[req.empId] || {};
    boards[ym].assignments[req.empId][Number(iso.slice(8))] = "有";
  }
  for (const ym in boards) { await redis.set(hrKey.shiftBoard(tenant, ym), boards[ym]); await redis.sadd(hrKey.shiftBoards(tenant), ym); }
}
