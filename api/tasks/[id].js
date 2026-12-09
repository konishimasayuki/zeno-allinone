// api/tasks/[id].js ── タスク：更新(PUT・状態変更含む) / 削除(DELETE)
import { redis } from "../_lib/redis.js";
import { guard } from "../_lib/mod.js";
import { taskKey, clean } from "./index.js";

const requireTasks = guard("tasks");
export default async function handler(req, res) {
  const ctx = await requireTasks(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  const { id } = req.query;
  const cur = await redis.get(taskKey.task(tenant, id));
  if (!cur) return res.status(404).json({ ok: false, error: "not_found" });
  if (req.method === "PUT") {
    const next = clean(req.body || {}, cur);
    next.updatedAt = Date.now();
    await redis.set(taskKey.task(tenant, id), next);
    return res.status(200).json({ ok: true, data: next });
  }
  if (req.method === "DELETE") {
    await redis.del(taskKey.task(tenant, id));
    await redis.srem(taskKey.tasks(tenant), id);
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
