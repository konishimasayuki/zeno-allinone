// api/payroll/slipcfg.js ── 給与明細書のテンプレート設定：GET / PUT {tpl(1〜15), color, layout, showLogo, showSeal, showDept, note}
import { redis } from "../_lib/redis.js";
import { requirePayroll, payKey } from "./_guard.js";

const DEFAULTS = { tpl: 1, color: "", layout: "side", paper: "a4", showLogo: true, showSeal: false, showDept: true, note: "" };

export default async function handler(req, res) {
  const ctx = await requirePayroll(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  const cur = { ...DEFAULTS, ...((await redis.get(payKey.slipCfg(tenant))) || {}) };
  if (req.method === "GET") return res.status(200).json({ ok: true, data: cur });
  if (req.method === "PUT") {
    const b = req.body || {};
    const next = { ...cur };
    const bad = () => res.status(400).json({ ok: false, error: "invalid" });
    if (b.tpl !== undefined) { const n = Number(b.tpl); if (!Number.isInteger(n) || n < 1 || n > 15) return bad(); next.tpl = n; }
    if (b.color !== undefined) { const v = String(b.color); if (v !== "" && !/^#[0-9a-fA-F]{6}$/.test(v)) return bad(); next.color = v; }
    if (b.layout !== undefined) { if (!["side", "stack"].includes(b.layout)) return bad(); next.layout = b.layout; }
    if (b.paper !== undefined) { if (!["a4", "half", "a5"].includes(b.paper)) return bad(); next.paper = b.paper; }
    for (const k of ["showLogo", "showSeal", "showDept"]) if (b[k] !== undefined) next[k] = !!b[k];
    if (b.note !== undefined) next.note = String(b.note).slice(0, 300);
    await redis.set(payKey.slipCfg(tenant), next);
    return res.status(200).json({ ok: true, data: next });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
