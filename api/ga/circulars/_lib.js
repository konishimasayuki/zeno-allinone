import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { gaKey2, normName } from "../_guard.js";

export async function roster(tenant) {
  const ids = await redis.smembers(`zeno:${tenant}:hr:employees`);
  const list = ids.length ? await mgetByIds(ids, (id) => `zeno:${tenant}:hr:employee:${id}`) : [];
  return list.filter((e) => e.status === "在籍").sort((a, b) => a.code.localeCompare(b.code));
}
export const targetsOf = (c, emps) => emps.filter((e) => !c.depts || !c.depts.length || c.depts.includes(e.department));
export async function allCirculars(tenant) {
  const ids = await redis.smembers(gaKey2.circulars(tenant));
  const list = ids.length ? await mgetByIds(ids, (id) => gaKey2.circular(tenant, id)) : [];
  return list.sort((a, b) => b.createdAt - a.createdAt);
}
export const myEmpId = (me, emps) => emps.find((e) => normName(e.name) === normName(me.name))?.id || "";
