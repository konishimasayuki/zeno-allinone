import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requireHr, hrKey, reqKey, todayJst } from "../_guard.js";
import { DEFAULT_TYPES, countDays } from "./_lib.js";

const addDays = (iso, n) => new Date(new Date(iso + "T00:00:00Z").getTime() + n * 86400000).toISOString().slice(0, 10);

export default async function handler(req, res) {
  const ctx = await requireHr(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  if ((await redis.scard(reqKey.all(tenant))) > 0) return res.status(409).json({ ok: false, error: "already_seeded" });
  const ids = await redis.smembers(hrKey.employees(tenant));
  const emps = (ids.length ? await mgetByIds(ids, (id) => hrKey.employee(tenant, id)) : []).filter((e) => e.status === "在籍").sort((a, b) => a.code.localeCompare(b.code));
  if (!emps.length) return res.status(409).json({ ok: false, error: "no_employees" });
  const today = todayJst();
  const fy = Number(today.slice(5, 7)) >= 4 ? today.slice(0, 4) : String(Number(today.slice(0, 4)) - 1);
  const chainOf = (t) => DEFAULT_TYPES.find((x) => x.name === t).chain;
  let seq = 0;
  const put = async (r) => { seq++; r.id = `rq${seq}`; r.createdAt = Date.now() - (100 - seq) * 1000; r.history = r.history || []; await redis.set(reqKey.one(tenant, r.id), r); await redis.sadd(reqKey.all(tenant), r.id); };

  // 承認待ち
  const pend = [["有給休暇", 1, "私用のため", 14, 1], ["打刻修正", 2, "退勤の打刻忘れ（21:30）", -1, 0], ["シフト交代", 3, "12/11 田中と交代", 5, 0], ["特別休暇", 4, "慶弔休暇（1日）", 9, 1]];
  for (const [type, i, detail, off, d] of pend) {
    const e = emps[i % emps.length]; const from = addDays(today, off);
    await put({ type, empId: e.id, empName: e.name, filedAt: addDays(today, -i), from, to: from, days: d, detail, chain: chainOf(type), step: 0, status: "承認待ち" });
  }
  // 承認済みの有給（取得日数の偏りを作る）
  const taken = [7, 6, 5, 8, 3, 6, 5, 9, 2, 7, 6, 4, 5, 6, 1];
  for (let k = 0; k < emps.length; k++) {
    for (let j = 0; j < taken[k % taken.length]; j++) {
      const from = `${fy}-${String(4 + ((k + j * 2) % 9)).padStart(2, "0")}-${String(3 + ((k * 3 + j * 5) % 24)).padStart(2, "0")}`;
      if (from > today) continue;
      await put({ type: "有給休暇", empId: emps[k].id, empName: emps[k].name, filedAt: addDays(from, -7), from, to: from, days: 1, detail: "", chain: chainOf("有給休暇"), step: 2, status: "承認済み",
        history: [{ by: "店長", user: "店長", action: "承認", at: from }, { by: "総務", user: "総務", action: "承認", at: from }] });
    }
  }
  await redis.set(reqKey.seq(tenant), seq);
  return res.status(200).json({ ok: true, data: { created: seq } });
}
