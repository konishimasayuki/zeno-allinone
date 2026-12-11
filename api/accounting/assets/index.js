// api/accounting/assets/index.js ── 固定資産台帳：一覧(GET ?asOf=YYYY-MM) / 登録(POST)
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requireAccounting, acctKey, pad4 } from "../_guard.js";
import { summarize, fyStart } from "./_calc.js";

export const CATS = { "建物": "111", "車両運搬具": "112", "工具器具備品": "113", "機械装置": "113", "ソフトウェア": "113" };
const jstYm = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 7);

export function clean(b, cur = {}) {
  const o = { ...cur };
  if (b.name !== undefined) o.name = String(b.name).slice(0, 60);
  if (b.category !== undefined) o.category = CATS[b.category] ? b.category : "工具器具備品";
  if (b.acquiredAt !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(b.acquiredAt)) o.acquiredAt = b.acquiredAt;
  if (b.cost !== undefined) o.cost = Math.max(0, Math.round(Number(b.cost) || 0));
  if (b.method !== undefined) o.method = b.method === "定率法" ? "定率法" : "定額法";
  if (b.life !== undefined) o.life = Math.min(60, Math.max(1, Math.round(Number(b.life) || 1)));
  if (b.location !== undefined) o.location = String(b.location).slice(0, 40);
  return o;
}

export default async function handler(req, res) {
  const ctx = await requireAccounting(req, res);
  if (!ctx) return;
  const { tenant } = ctx;

  if (req.method === "GET") {
    const asOf = /^\d{4}-\d{2}$/.test(req.query.asOf || "") ? req.query.asOf : jstYm();
    const fy = fyStart(asOf);
    const ids = await redis.smembers(acctKey.assets(tenant));
    const list = ids.length ? await mgetByIds(ids, (id) => acctKey.asset(tenant, id)) : [];
    list.sort((a, b) => (a.acquiredAt || "").localeCompare(b.acquiredAt || ""));
    const rows = list.filter((a) => (a.acquiredAt || "").slice(0, 7) <= asOf).map((a) => ({ ...a, ...summarize(a, asOf, fy) }));
    const total = rows.reduce((t, r) => ({ cost: t.cost + r.cost, thisTerm: t.thisTerm + r.thisTerm, accumulated: t.accumulated + r.accumulated, bookValue: t.bookValue + r.bookValue }), { cost: 0, thisTerm: 0, accumulated: 0, bookValue: 0 });
    return res.status(200).json({ ok: true, data: { asOf, fyStart: fy, rows, total } });
  }

  if (req.method === "POST") {
    const b = req.body || {};
    if (!b.name || !b.cost || !/^\d{4}-\d{2}-\d{2}$/.test(b.acquiredAt || "")) return res.status(400).json({ ok: false, error: "missing" });
    const seq = await redis.incr(acctKey.assetSeq(tenant));
    const a = clean(b, { id: `fa${seq}`, code: `FA${pad4(seq)}`, category: "工具器具備品", method: "定額法", life: 5, location: "", postedMonths: [], createdAt: Date.now() });
    await redis.set(acctKey.asset(tenant, a.id), a);
    await redis.sadd(acctKey.assets(tenant), a.id);
    return res.status(200).json({ ok: true, data: a });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
