// api/inventory/receive.js ── 入庫の登録(POST)：仕入先・伝票番号・明細。確定すると在庫と買掛金に反映
import { requireInventory } from "./_guard.js";
import { receiveLines } from "./_lib.js";

export default async function handler(req, res) {
  const ctx = await requireInventory(req, res);
  if (!ctx) return;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const b = req.body || {};
  const lines = Array.isArray(b.lines) ? b.lines.filter((l) => l.itemId && Number(l.qty) > 0).slice(0, 100) : [];
  if (!lines.length) return res.status(400).json({ ok: false, error: "no_lines" });
  const r = await receiveLines(ctx.tenant, ctx.me, { supplier: String(b.supplier || "").slice(0, 60), slipNo: String(b.slipNo || "").slice(0, 30), loc: b.location, lines, date: b.date });
  return res.status(200).json({ ok: true, data: { count: r.movements.length, amount: r.amount } });
}
