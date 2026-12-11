// api/inventory/items/[id].js ── 商品：取得(GET)/更新(PUT)/削除(DELETE)
import { redis } from "../../_lib/redis.js";
import { getLocs, stocksOf, totalOf, putStock } from "../_lib.js";
import { requireInventory, invKey } from "../_guard.js";

const FIELDS = ["name","maker","category","jan","supplier","location","unit","cost","price","theoreticalStock","reorderPoint","status","taxRate","defaultLoc","note"];
const NUM = ["cost","price","theoreticalStock","reorderPoint","taxRate"];

export default async function handler(req, res) {
  const ctx = await requireInventory(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  const { id } = req.query;

  const cur = await redis.get(invKey.item(tenant, id));
  if (!cur) return res.status(404).json({ ok: false, error: "not_found" });

  if (req.method === "GET") return res.status(200).json({ ok: true, data: cur });

  if (req.method === "PUT") {
    const body = req.body || {};
    const locs = await getLocs(tenant);
    for (const f of FIELDS) {
      if (body[f] === undefined) continue;
      if (f === "theoreticalStock") { // 合計を直接変えた場合は、最初の拠点で差分を調整
        const want = Number(body[f]) || 0, diff = want - totalOf(stocksOf(cur, locs));
        if (diff) putStock(cur, locs, locs[0], Math.max(0, (stocksOf(cur, locs)[locs[0]] || 0) + diff));
        continue;
      }
      cur[f] = NUM.includes(f) ? Number(body[f]) || 0 : body[f];
    }
    if (body.posUse && typeof body.posUse === "object") cur.posUse = body.posUse;
    cur.updatedAt = Date.now();
    await redis.set(invKey.item(tenant, id), cur);
    return res.status(200).json({ ok: true, data: cur });
  }

  if (req.method === "DELETE") {
    await redis.del(invKey.item(tenant, id));
    await redis.srem(invKey.items(tenant), id);
    return res.status(200).json({ ok: true });
  }

  return res.status(405).json({ ok: false, error: "method" });
}
