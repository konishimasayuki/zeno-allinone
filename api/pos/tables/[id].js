// api/pos/tables/[id].js ── テーブル：名前変更(PUT) / 削除(DELETE) / QR再発行・会計(POST {action})
import { redis } from "../../_lib/redis.js";
import { requirePos, posKey, tokenKey } from "../_guard.js";
import { createSale } from "../_sale.js";
import { newToken, openOrders } from "./index.js";

export default async function handler(req, res) {
  const ctx = await requirePos(req, res);
  if (!ctx) return;
  const { tenant, me } = ctx;
  const { id } = req.query;
  const t = await redis.get(posKey.table(tenant, id));
  if (!t) return res.status(404).json({ ok: false, error: "not_found" });

  if (req.method === "PUT") {
    const b = req.body || {};
    const next = { ...t };
    if (b.name !== undefined) next.name = String(b.name).trim().slice(0, 20) || t.name;
    if (b.active !== undefined) next.active = !!b.active;
    await redis.set(posKey.table(tenant, id), next);
    return res.status(200).json({ ok: true, data: next });
  }

  if (req.method === "DELETE") {
    await redis.del(tokenKey(t.token));
    await redis.del(posKey.table(tenant, id));
    await redis.srem(posKey.tables(tenant), id);
    return res.status(200).json({ ok: true });
  }

  if (req.method === "POST") {
    const b = req.body || {};
    // QRの再発行：古いQRは使えなくなる（いたずら・持ち去り対策）
    if (b.action === "regen") {
      await redis.del(tokenKey(t.token));
      const next = { ...t, token: newToken() };
      await redis.set(posKey.table(tenant, id), next);
      await redis.set(tokenKey(next.token), { tenant, tableId: id });
      return res.status(200).json({ ok: true, data: next });
    }
    // テーブル会計：このテーブルの会計前オーダーをまとめて1件の売上にする（店内＝10%）
    if (b.action === "checkout") {
      const { orders } = await openOrders(tenant, id);
      const live = orders.filter((o) => o.status !== "cancelled");
      if (live.length === 0) return res.status(400).json({ ok: false, error: "no_orders" });
      const merged = new Map();
      for (const it of live.flatMap((o) => o.items)) {
        const k = `${it.productId}|${it.price}|${it.rate}`;
        const cur = merged.get(k);
        if (cur) cur.qty += it.qty; else merged.set(k, { name: it.name, qty: it.qty, price: it.price, rate: it.rate });
      }
      const r = await createSale(tenant, me.name, { mode: "eatin", method: b.method, tendered: b.tendered, items: [...merged.values()], tableName: t.name, extra: { tableId: id, orderIds: orders.map((o) => o.id) } });
      if (r.error) return res.status(400).json({ ok: false, error: r.error });
      for (const o of orders) await redis.set(posKey.order(tenant, o.id), { ...o, prevStatus: o.status, status: "paid", saleNo: r.sale.no });
      await redis.del(posKey.tableOrders(tenant, id));
      return res.status(200).json({ ok: true, data: r.sale });
    }
  }
  return res.status(405).json({ ok: false, error: "method" });
}
