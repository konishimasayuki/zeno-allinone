// api/pos/orders/[id].js ── オーダーの状態変更(PUT {status})：new受付 / cooking調理中 / served提供済 / cancelled取消
import { redis } from "../../_lib/redis.js";
import { requirePos, posKey } from "../_guard.js";

const STATUS = ["new", "cooking", "served", "cancelled"];

export default async function handler(req, res) {
  const ctx = await requirePos(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "PUT") return res.status(405).json({ ok: false, error: "method" });
  const cur = await redis.get(posKey.order(tenant, req.query.id));
  if (!cur || cur.status === "paid") return res.status(404).json({ ok: false, error: "not_found" });
  const status = (req.body || {}).status;
  if (!STATUS.includes(status)) return res.status(400).json({ ok: false, error: "bad_status" });
  const next = { ...cur, status, updatedAt: Date.now() };
  await redis.set(posKey.order(tenant, cur.id), next);
  return res.status(200).json({ ok: true, data: next });
}
