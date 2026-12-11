// api/quote/docs/[id].js ── 取得(GET) / 更新(PUT) / 削除(DELETE) / 見積→請求書へ変換(POST {action:"toInvoice"})
import { redis } from "../../_lib/redis.js";
import { requireQuote, quoteKey } from "../_guard.js";
import { build, TYPES } from "./index.js";

export default async function handler(req, res) {
  const ctx = await requireQuote(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  const { id } = req.query;

  const cur = await redis.get(quoteKey.doc(tenant, id));
  if (!cur) return res.status(404).json({ ok: false, error: "not_found" });

  if (req.method === "GET") return res.status(200).json({ ok: true, data: cur });

  if (req.method === "PUT") {
    const next = build(req.body || {}, cur);
    next.updatedAt = Date.now();
    await redis.set(quoteKey.doc(tenant, id), next);
    return res.status(200).json({ ok: true, data: next });
  }

  if (req.method === "POST" && (req.body || {}).action === "toInvoice") {
    if (cur.type !== "quote") return res.status(400).json({ ok: false, error: "not_quote" });
    const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
    const year = today.slice(0, 4);
    const seq = await redis.incr(quoteKey.seq(tenant, "invoice", year));
    const nid = `invoice${year}-${seq}`;
    const inv = {
      ...cur,
      id: nid,
      type: "invoice",
      no: `${TYPES.invoice}-${year}-${String(seq).padStart(4, "0")}`,
      status: "未入金",
      payments: [], paid: 0,
      issueDate: today,
      dueDate: new Date(Date.now() + (9 + 24 * 30) * 3600 * 1000).toISOString().slice(0, 10),
      fromQuote: cur.no,
      createdAt: Date.now(),
      updatedAt: undefined,
    };
    await redis.set(quoteKey.doc(tenant, nid), inv);
    await redis.sadd(quoteKey.docs(tenant), nid);
    await redis.set(quoteKey.doc(tenant, id), { ...cur, status: "請求済み", invoiceNo: inv.no });
    return res.status(200).json({ ok: true, data: inv });
  }

  // 入金の記録（一部入金も可）：POST {action:"pay", amount, date, method} ／ 取消：{action:"unpay", index}
  if (req.method === "POST" && ["pay", "unpay"].includes((req.body || {}).action)) {
    if (cur.type !== "invoice") return res.status(400).json({ ok: false, error: "not_invoice" });
    const b = req.body;
    cur.payments = Array.isArray(cur.payments) ? cur.payments : [];
    if (b.action === "pay") {
      const amt = Math.round(Number(b.amount) || 0);
      if (amt <= 0) return res.status(400).json({ ok: false, error: "bad_amount" });
      const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
      cur.payments.push({ date: /^\d{4}-\d{2}-\d{2}$/.test(b.date || "") ? b.date : today, amount: amt, method: String(b.method || "振込").slice(0, 10) });
    } else {
      cur.payments.splice(Number(b.index), 1);
    }
    const paid = cur.payments.reduce((s, p) => s + p.amount, 0);
    cur.paid = paid;
    cur.status = paid >= cur.total ? "入金済み" : paid > 0 ? "一部入金" : "未入金";
    cur.updatedAt = Date.now();
    await redis.set(quoteKey.doc(tenant, id), cur);
    return res.status(200).json({ ok: true, data: cur });
  }

  if (req.method === "DELETE") {
    await redis.del(quoteKey.doc(tenant, id));
    await redis.srem(quoteKey.docs(tenant), id);
    return res.status(200).json({ ok: true });
  }

  return res.status(405).json({ ok: false, error: "method" });
}
