// api/ga/circulars/index.js ── 社内回覧：一覧(GET) / 作成して配信(POST)
import { redis } from "../../_lib/redis.js";
import { requireGa, gaKey2, todayJst } from "../_guard.js";
import { roster, targetsOf, allCirculars, myEmpId } from "./_lib.js";

export default async function handler(req, res) {
  const ctx = await requireGa(req, res);
  if (!ctx) return;
  const { tenant, me } = ctx;

  if (req.method === "GET") {
    const emps = await roster(tenant);
    const mine = myEmpId(me, emps);
    const today = todayJst();
    const list = (await allCirculars(tenant)).map((c) => {
      const t = targetsOf(c, emps), reads = c.reads || {};
      const read = t.filter((e) => reads[e.id]).length;
      return { id: c.id, title: c.title, author: c.author, createdAt: c.createdAt, depts: c.depts || [], requireAck: !!c.requireAck, deadline: c.deadline || "",
        total: t.length, read, unread: t.length - read, overdue: !!c.deadline && c.deadline < today && read < t.length,
        forMe: !!mine && t.some((e) => e.id === mine), meRead: !!mine && !!reads[mine], remindedAt: c.remindedAt || 0 };
    });
    return res.status(200).json({ ok: true, data: { list, myEmpId: mine, admin: !!me.canManageUsers } });
  }

  if (req.method === "POST") {
    const b = req.body || {};
    if (!b.title || !b.body) return res.status(400).json({ ok: false, error: "missing" });
    const seq = await redis.incr(gaKey2.circularSeq(tenant));
    const c = { id: `cr${seq}`, title: String(b.title).slice(0, 80), body: String(b.body).slice(0, 5000), author: me.name, createdAt: Date.now(),
      depts: Array.isArray(b.depts) ? b.depts.slice(0, 20) : [], requireAck: !!b.requireAck, deadline: /^\d{4}-\d{2}-\d{2}$/.test(b.deadline || "") ? b.deadline : "", reads: {} };
    await redis.set(gaKey2.circular(tenant, c.id), c);
    await redis.sadd(gaKey2.circulars(tenant), c.id);
    return res.status(200).json({ ok: true, data: c });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
