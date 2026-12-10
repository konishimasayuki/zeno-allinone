// api/pos/products/translate.js ── 未翻訳の商品をまとめて自動翻訳（1回25件。画面側が残りがなくなるまで繰り返し呼ぶ）
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requirePos, posKey } from "../_guard.js";
import { translateItems, mergeTr, LANGS } from "../_translate.js";

const BATCH = 25;

export default async function handler(req, res) {
  const ctx = await requirePos(req, res);
  if (!ctx) return;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const { tenant } = ctx;
  const ids = await redis.smembers(posKey.products(tenant));
  const all = await mgetByIds(ids, (id) => posKey.product(tenant, id));
  const todo = all.filter((p) => LANGS.some((l) => !(p.trLocked || []).includes(l) && !p.tr?.[l]?.name));
  const batch = todo.slice(0, BATCH);
  if (batch.length === 0) return res.status(200).json({ ok: true, done: 0, remaining: 0 });
  const r = await translateItems(batch.map((p) => ({ id: p.id, name: p.name, category: p.category })));
  if (r.error) return res.status(200).json({ ok: false, error: r.error, remaining: todo.length });
  for (const p of batch) await redis.set(posKey.product(tenant, p.id), { ...p, tr: mergeTr(p.tr, p.trLocked, r.map[p.id]) });
  return res.status(200).json({ ok: true, done: batch.length, remaining: Math.max(0, todo.length - batch.length) });
}
