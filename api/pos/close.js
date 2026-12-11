// api/pos/close.js ── レジ締め：GET ?date= → 本日の売上内訳・過去の締め履歴 / POST {date, counts, float, note} → 現金を数えて締める
import { redis } from "../_lib/redis.js";
import { mgetByIds } from "../_lib/core.js";
import { requirePos, posKey, jstDate } from "./_guard.js";
import { payBreakdown } from "./_sale.js";

const DENOMS = [10000, 5000, 2000, 1000, 500, 100, 50, 10, 5, 1];

export async function daySummary(tenant, date) {
  const ids = await redis.smembers(posKey.salesDay(tenant, date));
  const all = ids.length ? await mgetByIds(ids, (id) => posKey.sale(tenant, id)) : [];
  const sales = all.filter((s) => !s.voided);
  const byMethod = {};
  for (const s of sales) for (const p of payBreakdown(s)) byMethod[p.method] = (byMethod[p.method] || 0) + p.amount;
  const total = sales.reduce((a, s) => a + s.total, 0);
  const cash = byMethod["現金"] || 0;
  return { date, count: sales.length, voided: all.length - sales.length, total, cash, cashless: total - cash, byMethod };
}

export default async function handler(req, res) {
  const ctx = await requirePos(req, res);
  if (!ctx) return;
  const { tenant, me } = ctx;
  const setting = (await redis.get(posKey.setting(tenant))) || { float: 20000 };

  if (req.method === "GET") {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || "") ? req.query.date : jstDate();
    const sum = await daySummary(tenant, date);
    const rec = await redis.get(posKey.close(tenant, date));
    const dates = (await redis.smembers(posKey.closes(tenant))).sort().reverse().slice(0, 14);
    const history = dates.length ? await mgetByIds(dates, (d) => posKey.close(tenant, d)) : [];
    history.sort((a, b) => b.date.localeCompare(a.date));
    return res.status(200).json({ ok: true, data: { ...sum, float: setting.float, closed: rec || null, history, denoms: DENOMS } });
  }

  if (req.method === "POST") {
    const b = req.body || {};
    const date = /^\d{4}-\d{2}-\d{2}$/.test(b.date || "") ? b.date : jstDate();
    const counts = {};
    let counted = 0;
    for (const d of DENOMS) { const n = Math.max(0, Math.min(99999, Math.round(Number((b.counts || {})[d]) || 0))); counts[d] = n; counted += n * d; }
    const float = Math.max(0, Math.round(Number(b.float ?? setting.float) || 0));
    await redis.set(posKey.setting(tenant), { ...setting, float });
    const sum = await daySummary(tenant, date);
    const expected = sum.cash + float;
    const rec = { ...sum, counts, counted, float, expected, diff: counted - expected, actualCash: counted - float, note: String(b.note || "").slice(0, 100), closedAt: Date.now(), closedBy: me.name };
    await redis.set(posKey.close(tenant, date), rec);
    await redis.sadd(posKey.closes(tenant), date);
    return res.status(200).json({ ok: true, data: rec });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
