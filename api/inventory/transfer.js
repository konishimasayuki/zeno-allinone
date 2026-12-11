// api/inventory/transfer.js ── 店舗間（拠点間）の移動(POST)：出庫と入庫を同時に記録
import { redis } from "../_lib/redis.js";
import { requireInventory, invKey } from "./_guard.js";
import { getLocs, moveStock, stocksOf } from "./_lib.js";

export default async function handler(req, res) {
  const ctx = await requireInventory(req, res);
  if (!ctx) return;
  const { tenant, me } = ctx;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const b = req.body || {};
  const q = Number(b.qty);
  const locs = await getLocs(tenant);
  if (!b.itemId || !(q > 0) || !locs.includes(b.from) || !locs.includes(b.to) || b.from === b.to) return res.status(400).json({ ok: false, error: "bad_request" });
  const item = await redis.get(invKey.item(tenant, b.itemId));
  if (!item) return res.status(404).json({ ok: false, error: "item_not_found" });
  const have = stocksOf(item, locs)[b.from] || 0;
  if (have < q) return res.status(409).json({ ok: false, error: "insufficient_stock", stock: have });
  const note = String(b.note || "").slice(0, 80);
  const out = await moveStock(tenant, item, locs, b.from, -q, "move_out", { by: me.name, counterpart: `${b.from}→${b.to}`, note });
  const inn = await moveStock(tenant, item, locs, b.to, q, "move_in", { by: me.name, counterpart: `${b.from}→${b.to}`, note });
  return res.status(200).json({ ok: true, data: { out, in: inn } });
}
