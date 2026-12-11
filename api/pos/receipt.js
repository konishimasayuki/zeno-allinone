// api/pos/receipt.js ── レシート設定：GET → 設定 / PUT {layout, showLogo, paper, font, headerNote, footerNote, showStaff, showTable, showNo, receiptNote}
import { redis } from "../_lib/redis.js";
import { requirePos, posKey } from "./_guard.js";

const DEFAULTS = { layout: 1, showLogo: true, paper: 80, font: "md", headerNote: "", footerNote: "ありがとうございました", showStaff: true, showTable: true, showNo: true, receiptNote: "お品代として", autoPrint: "off", copies: 1 };

function clean(b, cur) {
  const o = { ...cur };
  if (b.layout !== undefined) { const n = Number(b.layout); if (![1, 2, 3, 4, 5, 6, 7, 8, 9, 10].includes(n)) return null; o.layout = n; }
  if (b.paper !== undefined) { const n = Number(b.paper); if (![58, 80].includes(n)) return null; o.paper = n; }
  if (b.font !== undefined) { if (!["sm", "md", "lg"].includes(b.font)) return null; o.font = b.font; }
  if (b.autoPrint !== undefined) { if (!["off", "all", "cash"].includes(b.autoPrint)) return null; o.autoPrint = b.autoPrint; }
  if (b.copies !== undefined) { const n = Number(b.copies); if (![1, 2].includes(n)) return null; o.copies = n; }
  for (const k of ["showLogo", "showStaff", "showTable", "showNo"]) if (b[k] !== undefined) o[k] = !!b[k];
  for (const [k, max] of [["headerNote", 120], ["footerNote", 120], ["receiptNote", 40]]) if (b[k] !== undefined) o[k] = String(b[k]).slice(0, max);
  return o;
}

export default async function handler(req, res) {
  const ctx = await requirePos(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  const cur = { ...DEFAULTS, ...((await redis.get(posKey.receipt(tenant))) || {}) };
  if (req.method === "GET") return res.status(200).json({ ok: true, data: cur });
  if (req.method === "PUT") {
    const next = clean(req.body || {}, cur);
    if (!next) return res.status(400).json({ ok: false, error: "invalid" });
    await redis.set(posKey.receipt(tenant), next);
    return res.status(200).json({ ok: true, data: next });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
