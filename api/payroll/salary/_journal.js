// 給与の振込確定時に仕訳を作成
//  借方：給料手当（総支給）・法定福利費（会社負担の社会保険）／ 貸方：普通預金（差引支給）・預り金（本人負担の社保・源泉・住民税）・未払費用（会社負担分）
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { payKey } from "../_guard.js";
import { acctKey, pad4 } from "../../accounting/_guard.js";
import { STANDARD_ACCOUNTS } from "../../accounting/_coa.js";

export async function requireAccountingPost(tenant, ym, who) {
  const ids = await redis.smembers(payKey.payMembers(tenant, ym));
  const slips = ids.length ? await mgetByIds(ids, (id) => payKey.payslip(tenant, ym, id)) : [];
  const sum = (f) => slips.reduce((t, s) => t + (s.calc[f] || 0), 0);
  const gross = sum("gross"), net = sum("net");
  const social = sum("health") + sum("nursing") + sum("pension"); // 会社負担＝本人負担と同額（折半）
  const withheld = gross - net; // 本人負担の社保・雇用保険・源泉・住民税
  if (!gross) return "";
  if ((await redis.scard(acctKey.accounts(tenant))) === 0)
    for (const a of STANDARD_ACCOUNTS) { await redis.set(acctKey.account(tenant, a.code), a); await redis.sadd(acctKey.accounts(tenant), a.code); }
  const lines = [
    { side: "debit", accountCode: "511", accountName: "給料手当", amount: gross },
    ...(social ? [{ side: "debit", accountCode: "512", accountName: "法定福利費", amount: social }] : []),
    { side: "credit", accountCode: "102", accountName: "普通預金", amount: net },
    ...(withheld ? [{ side: "credit", accountCode: "204", accountName: "預り金", amount: withheld }] : []),
    ...(social ? [{ side: "credit", accountCode: "203", accountName: "未払費用", amount: social }] : []),
  ];
  const seq = await redis.incr(acctKey.journalSeq(tenant)); const id = `jr${seq}`;
  const [y, m] = ym.split("-").map(Number);
  const date = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  await redis.set(acctKey.journal(tenant, id), { id, code: `JR${pad4(seq)}`, date, description: `${y}年${m}月分 給与（${slips.length}名）`, dept: "管理", lines, total: gross + social, source: "payroll", createdBy: who, createdAt: Date.now() });
  await redis.sadd(acctKey.journals(tenant), id);
  return id;
}
