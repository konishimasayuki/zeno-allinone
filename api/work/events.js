// api/work/events.js ── カレンダー：予定とタスク期限(GET ?from=YYYY-MM-DD&to=)・予定の登録(POST)・更新(PUT {id})・削除(DELETE ?id)
import { redis } from "../_lib/redis.js";
import { mgetByIds } from "../_lib/core.js";
import { guard, jstDate } from "../_lib/mod.js";
import { taskKey } from "../tasks/index.js";
import { wk, isDate, isTime } from "./_lib.js";

const requireCal = guard("tasks");
const addDays = (d, n) => new Date(new Date(d + "T00:00:00Z").getTime() + n * 86400000).toISOString().slice(0, 10);

export default async function handler(req, res) {
  const ctx = await requireCal(req, res);
  if (!ctx) return;
  const { me, tenant } = ctx;

  if (req.method === "GET") {
    const today = jstDate();
    const from = isDate(req.query.from) ? req.query.from : addDays(today, -31);
    const to = isDate(req.query.to) ? req.query.to : addDays(today, 62);
    const ids = await redis.smembers(wk.events(tenant));
    const all = ids.length ? await mgetByIds(ids, (id) => wk.event(tenant, id)) : [];
    // 自分が作った・参加者に含まれる・全員向けの予定のみ
    const events = all.filter((e) => e.date >= from && e.date <= to && (e.shared || e.createdBy === me.name || (e.attendees || []).includes(me.name) || me.canManageUsers))
      .sort((a, b) => (a.date + (a.start || "")).localeCompare(b.date + (b.start || "")));
    const tids = await redis.smembers(taskKey.tasks(tenant));
    const tasks = (tids.length ? await mgetByIds(tids, (id) => taskKey.task(tenant, id)) : [])
      .filter((x) => x.due && x.due >= from && x.due <= to && x.status !== "done" && (!x.assignee || x.assignee === me.name || me.canManageUsers))
      .map((x) => ({ id: x.id, title: x.title, date: x.due, assignee: x.assignee, priority: x.priority }));
    return res.status(200).json({ ok: true, data: { events, tasks, today, me: me.name } });
  }

  const clean = (b, cur = {}) => ({
    ...cur,
    title: String(b.title ?? cur.title ?? "").trim().slice(0, 80),
    date: isDate(b.date) ? b.date : cur.date,
    start: b.start === "" ? "" : isTime(b.start) ? b.start : cur.start || "",
    end: b.end === "" ? "" : isTime(b.end) ? b.end : cur.end || "",
    place: String(b.place ?? cur.place ?? "").slice(0, 60),
    note: String(b.note ?? cur.note ?? "").slice(0, 300),
    color: ["blue", "green", "amber", "red", "purple"].includes(b.color) ? b.color : cur.color || "blue",
    shared: b.shared === undefined ? !!cur.shared : !!b.shared,
    attendees: Array.isArray(b.attendees) ? b.attendees.slice(0, 20).map(String) : cur.attendees || [],
  });

  if (req.method === "POST") {
    const e = clean(req.body || {}, { createdBy: me.name, createdAt: Date.now() });
    if (!e.title || !isDate(e.date)) return res.status(400).json({ ok: false, error: "missing" });
    const seq = await redis.incr(wk.eventSeq(tenant));
    e.id = `ev${seq}`;
    await redis.set(wk.event(tenant, e.id), e); await redis.sadd(wk.events(tenant), e.id);
    return res.status(200).json({ ok: true, data: e });
  }
  const id = String((req.method === "PUT" ? (req.body || {}).id : req.query.id) || "");
  const cur = id ? await redis.get(wk.event(tenant, id)) : null;
  if (!cur) return res.status(404).json({ ok: false, error: "not_found" });
  if (cur.createdBy !== me.name && !me.canManageUsers) return res.status(403).json({ ok: false, error: "forbidden" });
  if (req.method === "PUT") {
    const e = clean(req.body || {}, cur);
    if (!e.title) return res.status(400).json({ ok: false, error: "missing" });
    await redis.set(wk.event(tenant, id), e);
    return res.status(200).json({ ok: true, data: e });
  }
  if (req.method === "DELETE") { await redis.del(wk.event(tenant, id)); await redis.srem(wk.events(tenant), id); return res.status(200).json({ ok: true }); }
  return res.status(405).json({ ok: false, error: "method" });
}
