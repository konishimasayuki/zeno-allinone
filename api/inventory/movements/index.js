// api/inventory/movements/index.js ── 入出庫の履歴：一覧(GET) / 出庫・返品・廃棄などの登録(POST・在庫に即反映)
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requireInventory, invKey } from "../_guard.js";
import { getLocs, moveStock, REASONS, stocksOf } from "../_lib.js";

export default async function handler(req, res) {
  const ctx = await requireInventory(req, res);
  if (!ctx) return;
  const { tenant, me } = ctx;

  if (req.method === "GET") {
    const ids = await redis.smembers(invKey.movements(tenant));
    const list = ids.length ? await mgetByIds(ids, (id) => invKey.movement(tenant, id)) : [];
    list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return res.status(200).json({ ok: true, data: list.slice(0, 500) });
  }

  if (req.method === "POST") {
    const body = req.body || {};
    const { itemId, reason, qty } = body;
    const q = Number(qty);
    if (!itemId || !reason || !(q > 0) || !REASONS[reason] || ["purchase", "move_in", "move_out", "count_in", "count_out", "sale"].includes(reason)) return res.status(400).json({ ok: false, error: "bad_request" });
    const item = await redis.get(invKey.item(tenant, itemId));
    if (!item) return res.status(404).json({ ok: false, error: "item_not_found" });
    const locs = await getLocs(tenant);
    const loc = locs.includes(body.location) ? body.location : locs[0];
    const isOut = REASONS[reason][1] === "out";
    const have = stocksOf(item, locs)[loc] || 0;
    if (isOut && have < q) return res.status(409).json({ ok: false, error: "insufficient_stock", stock: have });
    const mv = await moveStock(tenant, item, locs, loc, isOut ? -q : q, reason, { by: me.name, counterpart: body.destination || "", note: body.note || "" });
    return res.status(200).json({ ok: true, data: mv });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
