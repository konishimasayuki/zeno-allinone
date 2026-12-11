// api/accounting/journal/[id].js ── 仕訳：取得(GET)/修正(PUT)/削除(DELETE)
//  PUT：{ date, description, lines:[{side, accountCode, amount, subAccount?, taxCat…}] }。貸借が合わないと保存しない。前期以前の仕訳は ackPast が必要
import { redis } from "../../_lib/redis.js";
import { requireAccounting, acctKey } from "../_guard.js";
import { blockPastTerm } from "../_period.js";
import { mgetByIds } from "../../_lib/core.js";

export default async function handler(req, res) {
  const ctx = await requireAccounting(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  const { id } = req.query;
  const cur = await redis.get(acctKey.journal(tenant, id));
  if (!cur) return res.status(404).json({ ok: false, error: "not_found" });

  if (req.method === "GET") return res.status(200).json({ ok: true, data: cur });
  if (req.method === "PUT") {
    const b = req.body || {};
    const date = b.date === undefined ? cur.date : String(b.date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ ok: false, error: "invalid_date" });
    const lines = (Array.isArray(b.lines) ? b.lines : cur.lines).filter((l) => (Number(l.amount) || 0) > 0 && l.accountCode);
    if (lines.length < 2) return res.status(400).json({ ok: false, error: "need_lines" });
    const sum = (side) => lines.filter((l) => l.side === side).reduce((t, l) => t + Number(l.amount), 0);
    if (sum("debit") !== sum("credit")) return res.status(400).json({ ok: false, error: "unbalanced", debit: sum("debit"), credit: sum("credit") });
    if (await blockPastTerm(req, res, tenant, [cur.date, date])) return;
    const codes = await redis.smembers(acctKey.accounts(tenant));
    const accs = codes.length ? await mgetByIds(codes, (c) => acctKey.account(tenant, c)) : [];
    const name = Object.fromEntries(accs.map((a) => [a.code, a.name]));
    if (lines.some((l) => !name[l.accountCode])) return res.status(400).json({ ok: false, error: "unknown_account" });
    const next = {
      ...cur, date, description: b.description === undefined ? cur.description : String(b.description).slice(0, 200),
      lines: lines.map((l) => ({
        side: l.side === "credit" ? "credit" : "debit", accountCode: l.accountCode, accountName: name[l.accountCode], amount: Math.round(Number(l.amount)),
        ...(l.subAccount ? { subAccount: String(l.subAccount).slice(0, 30) } : {}),
        ...(l.taxCat ? { taxCat: String(l.taxCat).slice(0, 8), taxRate: Number(l.taxRate) || 0, taxAmount: Math.max(0, Math.round(Number(l.taxAmount) || 0)) } : {}),
        ...(l.taxLine ? { taxLine: true } : {}), ...(l.taxSplit ? { taxSplit: true } : {}),
      })),
      total: sum("debit"), updatedAt: Date.now(), updatedBy: ctx.me?.name || "",
    };
    await redis.set(acctKey.journal(tenant, id), next);
    return res.status(200).json({ ok: true, data: next });
  }
  if (req.method === "DELETE") {
    if (await blockPastTerm(req, res, tenant, [cur.date])) return;
    await redis.del(acctKey.journal(tenant, id));
    await redis.srem(acctKey.journals(tenant), id);
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
