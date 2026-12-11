// api/sales/overview.js ── 顧客台帳・商談の状況（1画面分をまとめて返す）
//  customers：最終接触（活動記録から）と年間取引額（請求書から）を付けて返す
import { redis } from "../_lib/redis.js";
import { mgetByIds } from "../_lib/core.js";
import { requireSales, salesKey, normPhase } from "./_guard.js";
import { jstDate } from "../_lib/mod.js";

export default async function handler(req, res) {
  const ctx = await requireSales(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "method" });
  const L = async (setKey, keyFn) => { const ids = await redis.smembers(setKey); return ids.length ? mgetByIds(ids, keyFn) : []; };
  const [customers, deals, acts, docs] = await Promise.all([
    L(salesKey.customers(tenant), (id) => salesKey.customer(tenant, id)),
    L(salesKey.deals(tenant), (id) => salesKey.deal(tenant, id)),
    L(salesKey.acts(tenant), (id) => salesKey.act(tenant, id)),
    L(`zeno:${tenant}:quote:docs`, (id) => `zeno:${tenant}:quote:doc:${id}`).catch(() => []),
  ]);
  const since = jstDate(Date.now() - 365 * 86400000);
  const annual = new Map(), last = new Map();
  for (const d of docs) if (d.type === "invoice" && d.status !== "下書き" && (d.issueDate || "") >= since) annual.set(d.customerName, (annual.get(d.customerName) || 0) + (d.total || 0));
  for (const a of acts) { const cur = last.get(a.customerId); if (!cur || a.date > cur.date) last.set(a.customerId, { date: a.date, kind: a.kind }); }
  customers.sort((a, b) => a.code.localeCompare(b.code));
  const out = customers.map((c) => ({ ...c, lastContact: last.get(c.id) || null, annual: annual.get(c.name) || 0 }));
  const dl = deals.map(({ files, ...d }) => ({ ...d, phase: normPhase(d.phase) }));
  return res.status(200).json({ ok: true, data: { customers: out, deals: dl, today: jstDate() } });
}
