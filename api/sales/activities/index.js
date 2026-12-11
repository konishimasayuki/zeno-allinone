// api/sales/activities/index.js ── 営業活動の記録：一覧(GET ?customerId=&month=YYYY-MM) / 追加(POST)
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requireSales, salesKey, pad4 } from "../_guard.js";
import { jstDate } from "../../_lib/mod.js";

export const KINDS = ["訪問", "電話", "メール", "会議"];

export function cleanAct(b, cur = {}) {
  const o = { ...cur };
  if (b.customerId !== undefined) o.customerId = String(b.customerId).slice(0, 20);
  if (b.customerName !== undefined) o.customerName = String(b.customerName).slice(0, 80);
  if (b.dealId !== undefined) o.dealId = String(b.dealId).slice(0, 20);
  if (b.kind !== undefined) o.kind = KINDS.includes(b.kind) ? b.kind : "訪問";
  if (b.date !== undefined) o.date = /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : jstDate();
  if (b.summary !== undefined) o.summary = String(b.summary).slice(0, 300);
  if (b.nextAction !== undefined) o.nextAction = String(b.nextAction).slice(0, 120);
  if (b.nextDate !== undefined) o.nextDate = /^\d{4}-\d{2}-\d{2}$/.test(b.nextDate) ? b.nextDate : "";
  if (b.staff !== undefined) o.staff = String(b.staff).slice(0, 40);
  return o;
}

export default async function handler(req, res) {
  const ctx = await requireSales(req, res);
  if (!ctx) return;
  const { tenant, me } = ctx;

  if (req.method === "GET") {
    const ids = await redis.smembers(salesKey.acts(tenant));
    let list = await mgetByIds(ids, (id) => salesKey.act(tenant, id));
    if (req.query.customerId) list = list.filter((a) => a.customerId === req.query.customerId);
    if (/^\d{4}-\d{2}$/.test(req.query.month || "")) list = list.filter((a) => (a.date || "").startsWith(req.query.month));
    list.sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || 0) - (a.createdAt || 0));
    return res.status(200).json({ ok: true, data: list.slice(0, 1000) });
  }

  if (req.method === "POST") {
    const b = req.body || {};
    if (!b.summary && !b.kind) return res.status(400).json({ ok: false, error: "missing" });
    const seq = await redis.incr(salesKey.actSeq(tenant));
    const a = cleanAct(b, { id: `a${seq}`, code: `A${pad4(seq)}`, kind: "訪問", date: jstDate(), staff: me.name, createdAt: Date.now() });
    await redis.set(salesKey.act(tenant, a.id), a);
    await redis.sadd(salesKey.acts(tenant), a.id);
    return res.status(200).json({ ok: true, data: a });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
