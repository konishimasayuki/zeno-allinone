// api/ga/elearning/status.js ── 受講状況：GET（管理者：講座別の受講率＋社員別の進み具合・点数 / 全員：自分へのリマインド）
//   POST {action:"remind", userIds?:[…], courseId?} 未受講の社員へリマインド（本人の画面に表示）
import { redis } from "../../_lib/redis.js";
import { mgetByIds, k } from "../../_lib/core.js";
import { requireGa, gaKey, gaKey2 } from "../_guard.js";

export default async function handler(req, res) {
  const ctx = await requireGa(req, res);
  if (!ctx) return;
  const { tenant, me } = ctx;
  const myReminders = (await redis.get(gaKey2.reminders(tenant, me.id))) || [];

  if (req.method === "GET") {
    if (!me.canManageUsers) return res.status(200).json({ ok: true, data: { admin: false, reminders: myReminders } });
    const cids = await redis.smembers(gaKey.courses(tenant));
    const courses = (cids.length ? await mgetByIds(cids, (id) => gaKey.course(tenant, id)) : []).map((c) => ({ id: c.id, code: c.code, title: c.title, category: c.category, lessonCount: (c.lessons || []).length, required: !!c.required }));
    courses.sort((a, b) => a.code.localeCompare(b.code));
    const uids = await redis.smembers(k.users(tenant));
    const users = (uids.length ? await mgetByIds(uids, (id) => k.user(tenant, id)) : []).filter((u) => u.isActive !== false).map((u) => ({ id: u.id, name: u.name }));
    users.sort((a, b) => a.id.localeCompare(b.id));
    const rows = [];
    const fetched = await Promise.all(users.map(async (u) => ({
      prog: await Promise.all(courses.map((c) => redis.get(gaKey.progress(tenant, u.id, c.id)))),
      rem: (await redis.get(gaKey2.reminders(tenant, u.id))) || [],
    })));
    for (const [ui, u] of users.entries()) {
      const per = {};
      for (const [ci, c] of courses.entries()) {
        const p = fetched[ui].prog[ci];
        per[c.id] = p ? { pct: c.lessonCount ? Math.round(Math.min(c.lessonCount, (p.doneLessons || []).length) / c.lessonCount * 100) : 0, score: p.quizScore ?? null, completed: !!p.completed } : { pct: 0, score: null, completed: false };
      }
      const rem = fetched[ui].rem;
      rows.push({ ...u, per, remindedAt: rem.length ? rem[rem.length - 1].at : 0 });
    }
    const byCourse = courses.map((c) => ({ ...c, completed: rows.filter((r) => r.per[c.id].completed).length, started: rows.filter((r) => r.per[c.id].pct > 0).length, rate: rows.length ? Math.round(rows.filter((r) => r.per[c.id].completed).length / rows.length * 100) : 0 }));
    return res.status(200).json({ ok: true, data: { admin: true, reminders: myReminders, courses: byCourse, users: rows } });
  }

  if (req.method === "POST") {
    if (!me.canManageUsers) return res.status(403).json({ ok: false, error: "forbidden" });
    const b = req.body || {};
    if (b.action !== "remind") return res.status(400).json({ ok: false, error: "bad_action" });
    const course = b.courseId ? await redis.get(gaKey.course(tenant, b.courseId)) : null;
    const ids = Array.isArray(b.userIds) ? b.userIds.slice(0, 200) : [];
    for (const id of ids) {
      const cur = (await redis.get(gaKey2.reminders(tenant, id))) || [];
      cur.push({ at: Date.now(), by: me.name, courseId: course?.id || "", title: course?.title || "未受講の講座" });
      await redis.set(gaKey2.reminders(tenant, id), cur.slice(-10));
    }
    return res.status(200).json({ ok: true, data: { sent: ids.length } });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
