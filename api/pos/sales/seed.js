// デモ用：過去35日分の売上を投入（既に売上があれば投入しない）
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { rnd } from "../../_lib/mod.js";
import { requirePos, posKey, jstDate } from "../_guard.js";
import { calcTax } from "../../_lib/tax.js";

const addDays = (iso, n) => new Date(new Date(iso + "T00:00:00Z").getTime() + n * 86400000).toISOString().slice(0, 10);
const HOURW = [[8, 3], [9, 8], [10, 14], [11, 12], [12, 20], [13, 14], [14, 10], [15, 12], [16, 8], [17, 6], [18, 4]];

export default async function handler(req, res) {
  const ctx = await requirePos(req, res);
  if (!ctx) return;
  const { tenant, me } = ctx;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const today = jstDate();
  if ((await redis.scard(posKey.salesDay(tenant, today))) + (await redis.scard(posKey.salesDay(tenant, addDays(today, -1)))) > 0) return res.status(409).json({ ok: false, error: "already_seeded" });
  const pids = await redis.smembers(posKey.products(tenant));
  const prods = (pids.length ? await mgetByIds(pids, (id) => posKey.product(tenant, id)) : []).sort((a, b) => a.seq - b.seq);
  if (!prods.length) return res.status(409).json({ ok: false, error: "no_products" });
  const tids = await redis.smembers(posKey.tables(tenant));
  const tables = tids.length ? await mgetByIds(tids, (id) => posKey.table(tenant, id)) : [];
  const nowHour = new Date(Date.now() + 9 * 3600000).getUTCHours();
  const totalW = HOURW.reduce((a, [, w]) => a + w, 0);
  let seed = 1, made = 0;
  const sums = {}, writes = [];
  for (let back = 34; back >= 0; back--) {
    let dseq = 0;
    const date = addDays(today, -back);
    const dow = new Date(date + "T00:00:00Z").getUTCDay();
    const n = Math.round((dow === 0 || dow === 6 ? 22 : 14) + rnd(seed++) * 6);
    for (let i = 0; i < n; i++) {
      let r = rnd(seed++) * totalW, hour = 12;
      for (const [h, w] of HOURW) { r -= w; if (r <= 0) { hour = h; break; } }
      if (back === 0 && hour > nowHour - 1) continue;
      const at = new Date(`${date}T${String(hour).padStart(2, "0")}:${String(Math.floor(rnd(seed++) * 60)).padStart(2, "0")}:00+09:00`).getTime();
      const mode = rnd(seed++) < 0.25 ? "takeout" : "eatin";
      const k = 1 + Math.floor(rnd(seed++) * 3);
      const items = [];
      for (let j = 0; j < k; j++) {
        const idx = Math.min(prods.length - 1, Math.floor(Math.pow(rnd(seed++), 1.8) * prods.length));
        const p = prods[idx];
        items.push({ name: p.name, qty: 1 + (rnd(seed++) < 0.15 ? 1 : 0), price: p.price, rate: p.isFood && mode === "takeout" ? 8 : 10 });
      }
      const m = rnd(seed++);
      const method = m < 0.4 ? "現金" : m < 0.65 ? "クレジット" : m < 0.8 ? "電子マネー" : "QR決済";
      const total = items.reduce((a, x) => a + x.qty * x.price, 0);
      const t = mode === "eatin" && tables.length && rnd(seed++) < 0.35 ? tables[Math.floor(rnd(seed++) * tables.length)] : null;
      const calc = calcTax(items, "inclusive", "floor");
      const id = `${date.replace(/-/g, "")}-${String(++dseq).padStart(4, "0")}`;
      const sale = { id, no: id, date, createdAt: at, mode, method, tendered: method === "現金" ? Math.ceil(total / 1000) * 1000 : null, change: method === "現金" ? Math.ceil(total / 1000) * 1000 - calc.total : 0,
        items: calc.lines, groups: calc.groups, tax: calc.tax, total: calc.total, staff: me.name, guests: 1 + Math.floor(rnd(seed++) * 3), ...(t ? { tableName: t.name } : {}) };
      writes.push(redis.set(posKey.sale(tenant, id), sale), redis.sadd(posKey.salesDay(tenant, date), id));
      sums[date.slice(0, 7)] = (sums[date.slice(0, 7)] || 0) + calc.total; made++;
      if (writes.length >= 80) await Promise.all(writes.splice(0));
    }
  }
  await Promise.all(writes);
  for (const [ym, v] of Object.entries(sums)) await redis.incrby(posKey.sum(tenant, ym), v);
  return res.status(200).json({ ok: true, data: { created: made } });
}
