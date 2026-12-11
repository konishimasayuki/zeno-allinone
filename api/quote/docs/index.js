// api/quote/docs/index.js ── 見積書・請求書：一覧(GET ?type=quote|invoice) / 作成(POST)
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { calcTax } from "../../_lib/tax.js";
import { requireQuote, quoteKey } from "../_guard.js";

export const TYPES = { quote: "Q", invoice: "INV", delivery: "DEL" };
const TEXT = ["customerId", "customerName", "customerAddress", "subject", "issueDate", "dueDate", "note", "status"];

export function build(body, cur = {}) {
  const calc = calcTax(body.items || cur.items || [], "exclusive", "floor");
  const doc = { ...cur };
  for (const f of TEXT) if (body[f] !== undefined) doc[f] = String(body[f]).slice(0, 1000);
  doc.items = calc.lines;
  doc.groups = calc.groups;
  doc.subtotal = calc.subtotal;
  doc.tax = calc.tax;
  doc.total = calc.total;
  return doc;
}

export default async function handler(req, res) {
  const ctx = await requireQuote(req, res);
  if (!ctx) return;
  const { tenant } = ctx;

  if (req.method === "GET") {
    const type = req.query.type;
    const ids = await redis.smembers(quoteKey.docs(tenant));
    let list = await mgetByIds(ids, (id) => quoteKey.doc(tenant, id));
    if (type) list = list.filter((d) => d.type === type);
    list.sort((a, b) => b.createdAt - a.createdAt);
    return res.status(200).json({ ok: true, data: list });
  }

  if (req.method === "POST") {
    const body = req.body || {};
    const type = body.type;
    if (!TYPES[type]) return res.status(400).json({ ok: false, error: "bad_type" });
    if (!body.customerName) return res.status(400).json({ ok: false, error: "missing_customer" });
    if (!Array.isArray(body.items) || body.items.length === 0) return res.status(400).json({ ok: false, error: "missing_items" });

    const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
    const year = (body.issueDate || today).slice(0, 4);
    const seq = await redis.incr(quoteKey.seq(tenant, type, year));
    const id = `${type[0]}${year}-${seq}`;
    const doc = build({ status: type === "invoice" ? "未入金" : type === "quote" ? "下書き" : "納品済み", issueDate: today, ...body }, {
      id,
      type,
      no: `${TYPES[type]}-${year}-${String(seq).padStart(4, "0")}`,
      createdAt: Date.now(),
    });
    await redis.set(quoteKey.doc(tenant, id), doc);
    await redis.sadd(quoteKey.docs(tenant), id);
    return res.status(200).json({ ok: true, data: doc });
  }

  return res.status(405).json({ ok: false, error: "method" });
}
