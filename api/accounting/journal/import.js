// api/accounting/journal/import.js ── 他の会計ソフトの仕訳を取り込む（POST {entries, createMissing}）
//  entries: [{date, description, dept?, lines:[{side, accountName, amount}]}]（解析は画面側で実施）
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requireAccounting, acctKey, pad4 } from "../_guard.js";
import { STANDARD_ACCOUNTS } from "../_coa.js";
import { blockPastTerm } from "../_period.js";

export default async function handler(req, res) {
  const ctx = await requireAccounting(req, res);
  if (!ctx) return;
  const { tenant, me } = ctx;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const { entries, createMissing } = req.body || {};
  if (!Array.isArray(entries) || !entries.length || entries.length > 3000) return res.status(400).json({ ok: false, error: "bad_entries" });

  if (await blockPastTerm(req, res, tenant, entries.map((e) => e.date))) return;
  if ((await redis.scard(acctKey.accounts(tenant))) === 0)
    for (const a of STANDARD_ACCOUNTS) { await redis.set(acctKey.account(tenant, a.code), a); await redis.sadd(acctKey.accounts(tenant), a.code); }
  const codes = await redis.smembers(acctKey.accounts(tenant));
  const accounts = await mgetByIds(codes, (c) => acctKey.account(tenant, c));
  const byName = new Map(accounts.map((a) => [a.name, a]));

  // 検証：日付・貸借一致・科目
  const bad = [], missing = new Map();
  entries.forEach((e, i) => {
    const lines = (e.lines || []).filter((l) => Number(l.amount) > 0);
    const d = lines.filter((l) => l.side === "debit").reduce((s, l) => s + Number(l.amount), 0);
    const c = lines.filter((l) => l.side === "credit").reduce((s, l) => s + Number(l.amount), 0);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date || "")) bad.push(`${i + 1}件目：日付が不正`);
    else if (lines.length < 2 || d !== c) bad.push(`${i + 1}件目（${e.date}）：貸借が一致しません`);
    for (const l of lines) if (!byName.has(l.accountName) && !missing.has(l.accountName)) missing.set(l.accountName, l.side);
  });
  if (bad.length) return res.status(400).json({ ok: false, error: "invalid", detail: bad.slice(0, 10) });
  if (missing.size && !createMissing) return res.status(409).json({ ok: false, error: "missing_accounts", missing: [...missing.keys()] });

  let next = Math.max(900, ...accounts.map((a) => Number(a.code) || 0)) + 1;
  for (const [name, side] of missing) {
    const a = side === "debit" ? { type: "expense", side: "debit", stmt: "pl", sub: "販管費" } : { type: "revenue", side: "credit", stmt: "pl", sub: "営業外収益" };
    const acc = { code: String(next++), name, ...a };
    await redis.set(acctKey.account(tenant, acc.code), acc); await redis.sadd(acctKey.accounts(tenant), acc.code);
    byName.set(name, acc);
  }
  let n = 0;
  for (const e of entries) {
    const lines = e.lines.filter((l) => Number(l.amount) > 0).map((l) => ({ side: l.side, accountCode: byName.get(l.accountName).code, accountName: l.accountName, amount: Math.round(Number(l.amount)) }));
    const seq = await redis.incr(acctKey.journalSeq(tenant)); const id = `jr${seq}`;
    const total = lines.filter((l) => l.side === "debit").reduce((s, l) => s + l.amount, 0);
    await redis.set(acctKey.journal(tenant, id), { id, code: `JR${pad4(seq)}`, date: e.date, description: String(e.description || "").slice(0, 120), dept: String(e.dept || "").slice(0, 30), lines, total, source: "import", createdBy: me.name, createdAt: Date.now() + n });
    await redis.sadd(acctKey.journals(tenant), id);
    n++;
  }
  return res.status(200).json({ ok: true, data: { created: n, newAccounts: [...missing.keys()] } });
}
