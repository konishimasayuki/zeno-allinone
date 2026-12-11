// api/pos/sales/index.js ── 売上：一覧(GET ?date=YYYY-MM-DD) / 会計(POST)
// 会計時にサーバー側で単価・税率を確定して再計算する（クライアントの金額は信用しない）。
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requirePos, posKey, jstDate } from "../_guard.js";
import { createSale, METHODS } from "../_sale.js";


export default async function handler(req, res) {
  const ctx = await requirePos(req, res);
  if (!ctx) return;
  const { tenant, me } = ctx;

  if (req.method === "GET") {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || "") ? req.query.date : jstDate();
    const ids = await redis.smembers(posKey.salesDay(tenant, date));
    const list = await mgetByIds(ids, (id) => posKey.sale(tenant, id));
    list.sort((a, b) => b.createdAt - a.createdAt);
    return res.status(200).json({ ok: true, date, data: list });
  }

  if (req.method === "POST") {
    const b = req.body || {};
    const mode = b.mode === "takeout" ? "takeout" : "eatin";
    const method = METHODS.includes(b.method) ? b.method : "現金";
    const lines = Array.isArray(b.lines) ? b.lines : [];
    if (lines.length === 0) return res.status(400).json({ ok: false, error: "empty_cart" });

    const prods = await mgetByIds(lines.map((l) => l.productId), (id) => posKey.product(tenant, id));
    const map = new Map(prods.map((p) => [p.id, p]));
    const items = [];
    for (const l of lines) {
      const p = map.get(l.productId);
      const qty = Math.round(Number(l.qty));
      if (!p || !(qty >= 1 && qty <= 999)) return res.status(400).json({ ok: false, error: "bad_line" });
      // 軽減税率：飲食料品は持ち帰り=8%、店内飲食=10%。飲食料品以外は常に10%
      const rate = p.isFood && mode === "takeout" ? 8 : 10;
      items.push({ name: p.name, qty, price: p.price, rate });
    }

    const r = await createSale(tenant, me.name, { mode, method, tendered: b.tendered, items, discount: b.discount, payments: b.payments, guests: b.guests });
    if (r.error) return res.status(400).json({ ok: false, error: r.error });
    const sale = r.sale;
    return res.status(200).json({ ok: true, data: sale });
  }

  return res.status(405).json({ ok: false, error: "method" });
}
