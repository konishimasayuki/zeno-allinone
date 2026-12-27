// api/order/[token].js ── お客様向け（ログイン不要）モバイルオーダー
//  GET  メニュー・このテーブルの注文履歴・現在のお会計
//  POST {lines:[{productId, qty}]} 注文する
// URL内のトークンはテーブルごとのランダム値。QRの再発行で無効化できる。
import { redis } from "../_lib/redis.js";
import { mgetByIds } from "../_lib/core.js";
import { calcTax } from "../_lib/tax.js";
import { posKey, tokenKey } from "../pos/_guard.js";
import { openOrders } from "../pos/tables/index.js";
import { getPosSettings } from "../pos/_settings.js";

const MAX_LINES = 30, MAX_QTY = 20, MAX_ORDERS_PER_TABLE = 60;

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const token = String(req.query.token || "");
  const link = token.length >= 8 && token.length <= 40 ? await redis.get(tokenKey(token)) : null;
  const table = link ? await redis.get(posKey.table(link.tenant, link.tableId)) : null;
  if (!table || table.token !== token || !table.active) return res.status(404).json({ ok: false, error: "invalid_qr" });
  const tenant = link.tenant;

  if (req.method === "GET") {
    // lite=1：8秒ごとの更新用。メニュー（商品一覧）は送らず、注文履歴・お会計・見た目の設定だけ返す
    if (req.query.lite) {
      const { orders, bill } = await openOrders(tenant, table.id);
      const ps = await getPosSettings(tenant);
      return res.status(200).json({ ok: true, lite: true, logo: ps.shopLogoV || 0, look: { layout: ps.orderLayout || 1, color: ps.orderColor || "shu" },
        orders: orders.reverse().map((o) => ({ id: o.id, no: o.no, createdAt: o.createdAt, status: o.status, items: o.items.map((i) => ({ productId: i.productId, name: i.name, qty: i.qty, price: i.price })) })), bill });
    }
    const ids = await redis.smembers(posKey.products(tenant));
    const prods = (await mgetByIds(ids, (id) => posKey.product(tenant, id))).filter((p) => p.active !== false && p.onMenu !== false);
    prods.sort((a, b) => (a.category || "").localeCompare(b.category || "") || a.seq - b.seq);
    const profile = (await redis.get(`zeno:${tenant}:core:profile`)) || {};
    const { orders, bill } = await openOrders(tenant, table.id);
    const ps = await getPosSettings(tenant);
    return res.status(200).json({
      ok: true,
      shop: ps.shopName || profile.companyName || "お店",
      logo: ps.shopLogoV || 0,
      look: { layout: ps.orderLayout || 1, color: ps.orderColor || "shu" },
      table: { name: table.name },
      products: prods.map((p) => ({ id: p.id, name: p.name, price: p.price, category: p.category || "", img: p.imgV || 0, tr: p.tr || {} })),
      // 注文履歴の品名を多言語表示するための辞書（商品ID→各言語名）
      names: Object.fromEntries(prods.map((p) => [p.id, p.tr || {}])),
      orders: orders.reverse().map((o) => ({ id: o.id, no: o.no, createdAt: o.createdAt, status: o.status, items: o.items.map((i) => ({ productId: i.productId, name: i.name, qty: i.qty, price: i.price })) })),
      bill,
    });
  }

  if (req.method === "POST") {
    const lines = Array.isArray((req.body || {}).lines) ? req.body.lines : [];
    if (lines.length === 0 || lines.length > MAX_LINES) return res.status(400).json({ ok: false, error: "bad_lines" });
    // 連打・いたずら対策：1テーブル1分あたり20件まで（6人ほどで同時に頼んでも止まらない数）
    const rl = await redis.incr(`zeno:order:rl:${token}`);
    if (rl === 1) await redis.expire(`zeno:order:rl:${token}`, 60);
    if (rl > 20) return res.status(429).json({ ok: false, error: "too_many" });
    if ((await redis.scard(posKey.tableOrders(tenant, table.id))) >= MAX_ORDERS_PER_TABLE) return res.status(429).json({ ok: false, error: "too_many" });

    const prods = await mgetByIds(lines.map((l) => l.productId), (id) => posKey.product(tenant, id));
    const map = new Map(prods.map((p) => [p.id, p]));
    const items = [];
    for (const l of lines) {
      const p = map.get(l.productId);
      const qty = Math.round(Number(l.qty));
      if (!p || p.active === false || !(qty >= 1 && qty <= MAX_QTY)) return res.status(400).json({ ok: false, error: "bad_line" });
      items.push({ productId: p.id, name: p.name, qty, price: p.price, rate: 10 }); // テーブル注文は店内飲食＝10%
    }
    const seq = await redis.incr(posKey.orderSeq(tenant));
    const order = { id: `o${seq}`, no: seq, tableId: table.id, tableName: table.name, items, status: "new", createdAt: Date.now() };
    await redis.set(posKey.order(tenant, order.id), order);
    await redis.sadd(posKey.tableOrders(tenant, table.id), order.id);
    const { bill } = await openOrders(tenant, table.id);
    return res.status(200).json({ ok: true, data: { id: order.id, no: order.no }, bill });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
