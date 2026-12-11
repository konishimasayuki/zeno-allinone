// api/pos/sales/[id].js ── 会計の取消(POST {action:"void", reason, reopen})
// reopen=true：テーブル会計の場合、注文をテーブルに戻す（会計ミスのやり直し用）。
// 売上データは消さず「取消済」の印を付けて残す（監査・差し戻しのため）。
import { redis } from "../../_lib/redis.js";
import { restoreForSale } from "../../inventory/_lib.js";
import { requirePos, posKey } from "../_guard.js";
import { getPosSettings } from "../_settings.js";

export default async function handler(req, res) {
  const ctx = await requirePos(req, res);
  if (!ctx) return;
  const { tenant, me } = ctx;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const sale = await redis.get(posKey.sale(tenant, req.query.id));
  if (!sale) return res.status(404).json({ ok: false, error: "not_found" });
  const b = req.body || {};
  if (b.action !== "void") return res.status(400).json({ ok: false, error: "bad_action" });
  if (sale.voided) return res.status(400).json({ ok: false, error: "already_voided" });

  const st = await getPosSettings(tenant);
  if (st.voidAdmin && !me.canManageUsers) return res.status(403).json({ ok: false, error: "admin_only" });
  if (st.voidNote && !String(b.note || "").trim()) return res.status(400).json({ ok: false, error: "note_required" });

  let reopened = false;
  if (b.reopen && sale.tableId) {
    const table = await redis.get(posKey.table(tenant, sale.tableId));
    if (!table) return res.status(400).json({ ok: false, error: "table_gone" });
    for (const oid of sale.orderIds || []) {
      const o = await redis.get(posKey.order(tenant, oid));
      if (!o || o.status !== "paid" || o.saleNo !== sale.no) continue;
      const { saleNo, prevStatus, ...rest } = o;
      await redis.set(posKey.order(tenant, oid), { ...rest, status: prevStatus || "served", updatedAt: Date.now() });
      await redis.sadd(posKey.tableOrders(tenant, sale.tableId), oid);
    }
    reopened = true;
  }
  const next = { ...sale, voided: { at: Date.now(), by: me.name, reason: `${String(b.reason || "").trim()}${String(b.note || "").trim() ? `：${String(b.note).trim()}` : ""}`.slice(0, 80), reopened } };
  await redis.set(posKey.sale(tenant, sale.id), next);
  await redis.incrby(posKey.sum(tenant, sale.date.slice(0, 7)), -sale.total);
  try { await restoreForSale(tenant, sale); } catch (e) { console.error("restoreForSale", e); }
  return res.status(200).json({ ok: true, data: next });
}
