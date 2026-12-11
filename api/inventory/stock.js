// api/inventory/stock.js ── 在庫・店舗間移動の一覧：拠点別の在庫数と在庫金額(GET) / 拠点の追加(POST {name})
import { redis } from "../_lib/redis.js";
import { requireInventory, invKey } from "./_guard.js";
import { allItems, getLocs, stocksOf, totalOf, todayJst } from "./_lib.js";
import { mgetByIds } from "../_lib/core.js";

export default async function handler(req, res) {
  const ctx = await requireInventory(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  const locs = await getLocs(tenant);

  if (req.method === "GET") {
    const items = (await allItems(tenant)).filter((i) => i.status !== "取扱終了" && !i.noStock);
    items.sort((a, b) => a.code.localeCompare(b.code));
    const rows = items.map((i) => {
      const st = stocksOf(i, locs), total = totalOf(st);
      const risk = i.reorderPoint > 0 && total <= i.reorderPoint ? (total <= i.reorderPoint * 0.5 ? "欠品の危険" : "発注点割れ") : "十分";
      return { id: i.id, code: i.code, name: i.name, jan: i.jan || "", category: i.category, unit: i.unit, cost: i.cost || 0, price: i.price || 0, reorderPoint: i.reorderPoint || 0, stocks: st, total, risk, value: Math.round(total * (i.cost || 0)) };
    });
    const valueByLoc = Object.fromEntries(locs.map((l) => [l, rows.reduce((a, r) => a + Math.round((r.stocks[l] || 0) * r.cost), 0)]));
    const ym = todayJst().slice(0, 7);
    const ids = await redis.smembers(invKey.movements(tenant));
    const mvs = ids.length ? await mgetByIds(ids, (id) => invKey.movement(tenant, id)) : [];
    const moves = mvs.filter((m) => m.reason === "move_out" && new Date(m.createdAt + 9 * 3600000).toISOString().slice(0, 7) === ym).length;
    return res.status(200).json({ ok: true, data: { locs, rows, kpi: { value: rows.reduce((a, r) => a + r.value, 0), items: rows.length, danger: rows.filter((r) => r.risk !== "十分").length, dangerStrict: rows.filter((r) => r.risk === "欠品の危険").length, moves }, valueByLoc } });
  }
  if (req.method === "POST") {
    const name = String((req.body || {}).name || "").trim().slice(0, 20);
    if (!name || locs.includes(name) || locs.length >= 8) return res.status(400).json({ ok: false, error: "bad_name" });
    await redis.set(invKey.locations(tenant), [...locs, name]);
    return res.status(200).json({ ok: true, data: [...locs, name] });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
