// api/pos/analysis.js ── 売上分析：GET ?ym=YYYY-MM → 日別・時間帯別・商品別(ABC)・支払/区分別
import { redis } from "../_lib/redis.js";
import { mgetByIds } from "../_lib/core.js";
import { requirePos, posKey, jstDate } from "./_guard.js";
import { payBreakdown } from "./_sale.js";

const dim = (ym) => { const [y, m] = ym.split("-").map(Number); return new Date(y, m, 0).getDate(); };
const prevYm = (ym) => { const [y, m] = ym.split("-").map(Number); const d = new Date(Date.UTC(y, m - 2, 1)); return d.toISOString().slice(0, 7); };

export default async function handler(req, res) {
  const ctx = await requirePos(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "method" });
  const ym = /^\d{4}-\d{2}$/.test(req.query.ym || "") ? req.query.ym : jstDate().slice(0, 7);
  const days = dim(ym);
  const daily = Array.from({ length: days }, (_, i) => ({ day: i + 1, total: 0, count: 0 }));
  const hourly = Array.from({ length: 24 }, (_, h) => ({ hour: h, total: 0, count: 0 }));
  const prod = new Map(), method = {}, mode = { 店内: 0, 持ち帰り: 0 };
  let total = 0, count = 0, guests = 0, tableTotal = 0;
  for (let d = 1; d <= days; d++) {
    const date = `${ym}-${String(d).padStart(2, "0")}`;
    const ids = await redis.smembers(posKey.salesDay(tenant, date));
    if (!ids.length) continue;
    const list = (await mgetByIds(ids, (id) => posKey.sale(tenant, id))).filter((s) => !s.voided);
    for (const s of list) {
      daily[d - 1].total += s.total; daily[d - 1].count++;
      const h = new Date(s.createdAt + 9 * 3600000).getUTCHours();
      hourly[h].total += s.total; hourly[h].count++;
      total += s.total; count++; guests += s.guests || 1;
      if (s.tableName) tableTotal += s.total;
      mode[s.mode === "takeout" ? "持ち帰り" : "店内"] += s.total;
      for (const p of payBreakdown(s)) method[p.method] = (method[p.method] || 0) + p.amount;
      for (const it of s.items) { if (it.price < 0) continue; const o = prod.get(it.name) || { name: it.name, qty: 0, amount: 0 }; o.qty += it.qty; o.amount += it.amount; prod.set(it.name, o); }
    }
  }
  // カテゴリは商品マスタから引く（商品名で突き合わせ）
  const pids = await redis.smembers(posKey.products(tenant));
  const plist = pids.length ? await mgetByIds(pids, (id) => posKey.product(tenant, id)) : [];
  const catOf = Object.fromEntries(plist.map((p) => [p.name, p.category || "未分類"]));
  const byCat = {};
  const items = [...prod.values()].sort((a, b) => b.amount - a.amount);
  const sum = items.reduce((a, x) => a + x.amount, 0) || 1;
  let cum = 0;
  for (const x of items) {
    cum += x.amount; x.share = Math.round(x.amount / sum * 1000) / 10; x.cum = Math.round(cum / sum * 1000) / 10;
    x.rank = x.cum - x.share < 70 ? "A" : x.cum - x.share < 90 ? "B" : "C";
    const c = catOf[x.name] || "未分類"; byCat[c] = (byCat[c] || 0) + x.amount;
  }
  // 前月の同じ日数ぶんと比べる（当月が途中でも比べられるように）
  const cut = ym === jstDate().slice(0, 7) ? Number(jstDate().slice(8)) : 31;
  const py = prevYm(ym);
  let prev = 0;
  for (let d = 1; d <= Math.min(cut, dim(py)); d++) {
    const ids = await redis.smembers(posKey.salesDay(tenant, `${py}-${String(d).padStart(2, "0")}`));
    if (!ids.length) continue;
    prev += (await mgetByIds(ids, (id) => posKey.sale(tenant, id))).filter((s) => !s.voided).reduce((a, s) => a + s.total, 0);
  }
  const peak = [...hourly].sort((a, b) => b.total - a.total)[0];
  const A = items.filter((x) => x.rank === "A"), C = items.filter((x) => x.rank === "C");
  const tips = [];
  if (A.length) tips.push(`売れ筋は ${A.slice(0, 3).map((x) => x.name).join("・")} で、売上の約70%を占めています。欠品しないよう在庫を厚めに。`);
  if (C.length >= 2) tips.push(`${C.slice(-2).map((x) => x.name).join("・")} は売れ行きが弱めです。売れ筋とのセット商品に入れると伸びる可能性があります。`);
  if (peak && peak.total > 0) tips.push(`${peak.hour}時台が売上のピークです。この時間帯に人員を厚くすると取りこぼしを防げます。`);
  return res.status(200).json({ ok: true, data: {
    ym, total, count, guests, avgSpend: guests ? Math.round(total / guests) : 0, prevTotal: prev, momPct: prev ? Math.round((total - prev) / prev * 1000) / 10 : null,
    tableRatio: total ? Math.round(tableTotal / total * 100) : 0,
    daily, hourly: hourly.filter((h) => h.hour >= 6 && h.hour <= 23), items, byCat: Object.entries(byCat).sort((a, b) => b[1] - a[1]), method, mode, tips,
  } });
}
