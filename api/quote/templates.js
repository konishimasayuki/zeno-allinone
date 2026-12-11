// api/quote/templates.js ── 帳票テンプレート設定：GET → 設定 / PUT {quote, invoice, delivery, receipt (1〜5), showLogo, showSeal, notes:{...}}
import { redis } from "../_lib/redis.js";
import { requireQuote, quoteKey } from "./_guard.js";

const TYPES = ["quote", "invoice", "delivery", "receipt"];
const DEFAULTS = { quote: 1, invoice: 1, delivery: 1, receipt: 1, showLogo: true, showSeal: true, colors: { quote: "", invoice: "", delivery: "", receipt: "" }, notes: { quote: "", invoice: "", delivery: "", receipt: "" } };

export default async function handler(req, res) {
  const ctx = await requireQuote(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  const saved = (await redis.get(quoteKey.tpl(tenant))) || {};
  const cur = { ...DEFAULTS, ...saved, colors: { ...DEFAULTS.colors, ...(saved.colors || {}) }, notes: { ...DEFAULTS.notes, ...(saved.notes || {}) } };
  if (req.method === "GET") return res.status(200).json({ ok: true, data: cur });
  if (req.method === "PUT") {
    const b = req.body || {};
    const next = { ...cur, notes: { ...cur.notes }, colors: { ...cur.colors } };
    for (const t of TYPES) if (b[t] !== undefined) { const n = Number(b[t]); if (![1, 2, 3, 4, 5, 6, 7, 8, 9, 10].includes(n)) return res.status(400).json({ ok: false, error: "invalid" }); next[t] = n; }
    for (const k of ["showLogo", "showSeal"]) if (b[k] !== undefined) next[k] = !!b[k];
    if (b.colors && typeof b.colors === "object") for (const t of TYPES) if (b.colors[t] !== undefined) { const v = String(b.colors[t]); if (v !== "" && !/^#[0-9a-fA-F]{6}$/.test(v)) return res.status(400).json({ ok: false, error: "invalid" }); next.colors[t] = v; }
    if (b.notes && typeof b.notes === "object") for (const t of TYPES) if (b.notes[t] !== undefined) next.notes[t] = String(b.notes[t]).slice(0, 300);
    await redis.set(quoteKey.tpl(tenant), next);
    return res.status(200).json({ ok: true, data: next });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
