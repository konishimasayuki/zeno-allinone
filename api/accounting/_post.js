// 経費の承認・精算を仕訳帳に自動反映する
//  承認：借方＝各費用科目 ／ 貸方＝未払金(202)　　精算：借方＝未払金(202) ／ 貸方＝普通預金(102)
import { redis } from "../_lib/redis.js";
import { mgetByIds } from "../_lib/core.js";
import { acctKey, pad4 } from "./_guard.js";
import { STANDARD_ACCOUNTS } from "./_coa.js";

async function accountByName(tenant) {
  if ((await redis.scard(acctKey.accounts(tenant))) === 0)
    for (const a of STANDARD_ACCOUNTS) { await redis.set(acctKey.account(tenant, a.code), a); await redis.sadd(acctKey.accounts(tenant), a.code); }
  const codes = await redis.smembers(acctKey.accounts(tenant));
  const list = await mgetByIds(codes, (c) => acctKey.account(tenant, c));
  return new Map(list.map((a) => [a.name, a]));
}
const CAT_ALIAS = { "ガソリン代": "旅費交通費" };

async function save(tenant, who, date, description, lines, ref) {
  const seq = await redis.incr(acctKey.journalSeq(tenant));
  const id = `jr${seq}`;
  const total = lines.filter((l) => l.side === "debit").reduce((s, l) => s + l.amount, 0);
  await redis.set(acctKey.journal(tenant, id), { id, code: `JR${pad4(seq)}`, date, description, dept: "", lines, total, source: "expense", ref, createdBy: who, createdAt: Date.now() });
  await redis.sadd(acctKey.journals(tenant), id);
}

export async function postExpense(tenant, expense, kind, who) {
  const flag = kind === "approve" ? "journalApproved" : "journalSettled";
  if (expense[flag] || !expense.total) return false;
  const byName = await accountByName(tenant);
  const date = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const acc = (n) => byName.get(CAT_ALIAS[n] || n) || byName.get("雑費");
  if (kind === "approve") {
    const sums = new Map();
    for (const l of expense.lines || []) { const a = acc(l.category); sums.set(a.code, { a, v: (sums.get(a.code)?.v || 0) + l.amount }); }
    const lines = [...sums.values()].map(({ a, v }) => ({ side: "debit", accountCode: a.code, accountName: a.name, amount: v }));
    lines.push({ side: "credit", accountCode: "202", accountName: "未払金", amount: expense.total });
    await save(tenant, who, date, `経費精算 ${expense.code} ${expense.applicantName}（承認）`, lines, expense.id);
  } else {
    await save(tenant, who, date, `経費精算 ${expense.code} ${expense.applicantName}（支払）`, [
      { side: "debit", accountCode: "202", accountName: "未払金", amount: expense.total }, { side: "credit", accountCode: "102", accountName: "普通預金", amount: expense.total }], expense.id);
  }
  expense[flag] = true;
  return true;
}
