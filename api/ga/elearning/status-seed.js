// デモ：ログインできる社員の受講進捗を入れる（受講状況画面の見本）
import { redis } from "../../_lib/redis.js";
import { mgetByIds, k } from "../../_lib/core.js";
import { requireGa, gaKey, gaKey2 } from "../_guard.js";

export default async function handler(req, res) {
  const ctx = await requireGa(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const uids = await redis.smembers(k.users(tenant));
  const users = uids.length ? await mgetByIds(uids, (id) => k.user(tenant, id)) : [];
  const cids = (await redis.smembers(gaKey.courses(tenant))).sort();
  const courses = cids.length ? await mgetByIds(cids, (id) => gaKey.course(tenant, id)) : [];
  let n = 0;
  for (let i = 0; i < users.length; i++) for (let j = 0; j < courses.length; j++) {
    const key = gaKey.progress(tenant, users[i].id, courses[j].id);
    if (await redis.get(key)) continue;
    const lv = (i * 3 + j * 5) % 7; // 0:未着手 1-2:途中 3以上:完了
    if (lv === 0) continue;
    const ls = courses[j].lessons || [];
    const done = lv >= 3 ? ls : ls.slice(0, Math.max(1, Math.floor(ls.length / 2)));
    await redis.set(key, { courseId: courses[j].id, doneLessons: done.map((l) => l.id), quizScore: lv >= 3 ? 70 + (i * 7 + j * 3) % 30 : null, completed: lv >= 3, updatedAt: Date.now() });
    await redis.sadd(gaKey.userProgress(tenant, users[i].id), courses[j].id); n++;
  }
  return res.status(200).json({ ok: true, data: { created: n } });
}
