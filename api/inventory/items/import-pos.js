// api/inventory/items/import-pos.js ── POSの商品を商品マスタに取り込む(POST)。名前またはバーコード(JAN)が同じ商品は1つにまとめ、売価・JANをそろえる
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requireInventory, invKey, pad4 } from "../_guard.js";
import { posKey } from "../../pos/_guard.js";
import { allItems, getLocs } from "../_lib.js";

export default async function handler(req, res) {
  const ctx = await requireInventory(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const pids = await redis.smembers(posKey.products(tenant));
  const prods = pids.length ? await mgetByIds(pids, (id) => posKey.product(tenant, id)) : [];
  const items = await allItems(tenant);
  const locs = await getLocs(tenant);
  let created = 0, linked = 0;
  for (const p of prods) {
    if (!p.active) continue;
    const hit = items.find((i) => i.name === p.name || (p.barcode && i.jan === p.barcode));
    if (hit) {
      let ch = false;
      if (!hit.jan && p.barcode) { hit.jan = p.barcode; ch = true; }
      if (hit.price !== p.price) { hit.price = p.price; ch = true; }
      if (ch) { hit.updatedAt = Date.now(); await redis.set(invKey.item(tenant, hit.id), hit); linked++; }
      continue;
    }
    const seq = await redis.incr(invKey.itemSeq(tenant));
    const it = { id: `i${seq}`, code: `SKU${pad4(seq)}`, name: p.name, maker: "", category: p.category || "物販", jan: p.barcode || "", supplier: "", location: "", unit: "個", cost: 0, price: p.price, taxRate: p.isFood ? 8 : 10,
      reorderPoint: 0, theoreticalStock: 0, stocks: { [locs[0]]: 0 }, defaultLoc: locs[0], noStock: p.category === "ドリンク", status: "取扱中", createdAt: Date.now() };
    await redis.set(invKey.item(tenant, it.id), it); await redis.sadd(invKey.items(tenant), it.id);
    created++;
  }
  return res.status(200).json({ ok: true, data: { created, linked } });
}
