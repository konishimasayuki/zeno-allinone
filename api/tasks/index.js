// api/tasks/index.js ── タスク：一覧(GET) / 追加(POST)
import { redis } from "../_lib/redis.js";
import { mgetByIds } from "../_lib/core.js";
import { guard } from "../_lib/mod.js";

const requireTasks = guard("tasks");
export const taskKey = {
  task: (t, id) => `zeno:${t}:tasks:task:${id}`,
  tasks: (t) => `zeno:${t}:tasks:ids`,
  seq: (t) => `zeno:${t}:tasks:seq`,
};
export const STATUS = ["todo", "doing", "done"];
export function clean(b, cur = {}) {
  const o = { ...cur };
  if (b.title !== undefined) o.title = String(b.title).slice(0, 120);
  if (b.desc !== undefined) o.desc = String(b.desc).slice(0, 1000);
  if (b.assignee !== undefined) o.assignee = String(b.assignee).slice(0, 40);
  if (b.due !== undefined) o.due = /^\d{4}-\d{2}-\d{2}$/.test(b.due) ? b.due : "";
  if (b.priority !== undefined) o.priority = ["高", "中", "低"].includes(b.priority) ? b.priority : "中";
  if (b.status !== undefined && STATUS.includes(b.status)) o.status = b.status;
  return o;
}

export default async function handler(req, res) {
  const ctx = await requireTasks(req, res);
  if (!ctx) return;
  const { tenant, me } = ctx;
  if (req.method === "GET") {
    const ids = await redis.smembers(taskKey.tasks(tenant));
    const list = await mgetByIds(ids, (id) => taskKey.task(tenant, id));
    list.sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
    return res.status(200).json({ ok: true, data: list });
  }
  if (req.method === "POST") {
    const b = req.body || {};
    if (!b.title) return res.status(400).json({ ok: false, error: "missing_title" });
    const seq = await redis.incr(taskKey.seq(tenant));
    const t = clean(b, { id: `t${seq}`, status: "todo", priority: "中", assignee: me.name, createdBy: me.name, createdAt: Date.now() });
    await redis.set(taskKey.task(tenant, t.id), t);
    await redis.sadd(taskKey.tasks(tenant), t.id);
    return res.status(200).json({ ok: true, data: t });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
