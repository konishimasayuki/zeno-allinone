// api/accounting/assets/depreciate.js ── 月次の減価償却を仕訳にする（POST {ym:"YYYY-MM"}）
//  借方：減価償却費(520) ／ 貸方：各資産の科目（直接法）。同じ月は二重計上しない。
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requireAccounting, acctKey, pad4 } from "../_guard.js";
import { schedule } from "./_calc.js";
import { CATS } from "./index.js";

export default async function handler(req, res) {
  const ctx = await requireAccounting(req, res);
  if (!ctx) return;
  const { tenant, me } = ctx;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const ym = String((req.body || {}).ym || "");
  if (!/^\d{4}-\d{2}$/.test(ym)) return res.status(400).json({ ok: false, error: "bad_ym" });

  const ids = await redis.smembers(acctKey.assets(tenant));
  const assets = ids.length ? await mgetByIds(ids, (id) => acctKey.asset(tenant, id)) : [];
  const credit = {}; let total = 0, count = 0;
  const done = [];
  for (const a of assets) {
    if ((a.acquiredAt || "").slice(0, 7) > ym || (a.postedMonths || []).includes(ym)) continue;
    const row = schedule(a, ym).find((r) => r.ym === ym);
    if (!row || row.dep <= 0) continue;
    const code = CATS[a.category] || "113";
    credit[code] = (credit[code] || 0) + row.dep; total += row.dep; count++;
    a.postedMonths = [...(a.postedMonths || []), ym];
    done.push(a);
  }
  if (!total) return res.status(200).json({ ok: true, data: { posted: 0, total: 0 } });

  const names = { "111": "建物", "112": "車両運搬具", "113": "工具器具備品" };
  const last = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5), 0)).toISOString().slice(0, 10);
  const seq = await redis.incr(acctKey.journalSeq(tenant));
  const id = `jr${seq}`;
  const lines = [{ side: "debit", accountCode: "520", accountName: "減価償却費", amount: total },
    ...Object.entries(credit).map(([c, v]) => ({ side: "credit", accountCode: c, accountName: names[c], amount: v }))];
  await redis.set(acctKey.journal(tenant, id), { id, code: `JR${pad4(seq)}`, date: last, description: `${ym.replace("-", "年")}月 減価償却費（${count}件）`, dept: "管理", lines, total, source: "asset", createdBy: me.name, createdAt: Date.now() });
  await redis.sadd(acctKey.journals(tenant), id);
  for (const a of done) await redis.set(acctKey.asset(tenant, a.id), a);
  return res.status(200).json({ ok: true, data: { posted: count, total, journalId: id } });
}
