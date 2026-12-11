// api/accounting/cashflow/forecast.js ── 資金繰り表：月別の入金・支払・月末残高（GET ?months=6）
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requireAccounting, acctKey } from "../_guard.js";
import { quoteKey } from "../../quote/_guard.js";

const jst = (t = Date.now()) => new Date(t + 9 * 3600 * 1000).toISOString();
const addM = (ym, n) => { const [y, m] = ym.split("-").map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };
const bucket = (e) => /仕入/.test(e.category) ? "purchase" : /給与|賞与/.test(e.category) ? "payroll" : /納税|税|社保|保険|年金/.test(e.category) ? "tax" : "expense";

export default async function handler(req, res) {
  const ctx = await requireAccounting(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "method" });
  const N = Math.min(12, Math.max(3, Number(req.query.months) || 6));
  const now = jst().slice(0, 7), today = jst().slice(0, 10);

  // 現在の現金・預金（仕訳）
  const codes = await redis.smembers(acctKey.accounts(tenant));
  const accs = codes.length ? await mgetByIds(codes, (c) => acctKey.account(tenant, c)) : [];
  const jIds = await redis.smembers(acctKey.journals(tenant));
  const js = jIds.length ? await mgetByIds(jIds, (id) => acctKey.journal(tenant, id)) : [];
  let cash = 0;
  for (const j of js) for (const l of j.lines) if (["101", "102"].includes(l.accountCode)) cash += (l.side === "debit" ? 1 : -1) * (Number(l.amount) || 0);

  const cfIds = await redis.smembers(acctKey.cfEntries(tenant));
  const cf = (cfIds.length ? await mgetByIds(cfIds, (id) => acctKey.cfEntry(tenant, id)) : []).filter((e) => e.date >= today.slice(0, 7) + "-01" && e.status !== "完了");
  const dIds = await redis.smembers(quoteKey.docs(tenant));
  const invs = (dIds.length ? await mgetByIds(dIds, (id) => quoteKey.doc(tenant, id)) : []).filter((d) => d.type === "invoice" && (d.paid || 0) < d.total);

  const months = Array.from({ length: N }, (_, i) => addM(now, i));
  const rows = []; let open = cash;
  for (const ym of months) {
    const r = { ym, open, sales: 0, purchase: 0, payroll: 0, expense: 0, tax: 0 };
    for (const e of cf) if (e.date.startsWith(ym)) { if (e.type === "in") r.sales += e.amount; else r[bucket(e)] += e.amount; }
    for (const d of invs) { const due = (d.dueDate || today).slice(0, 7); const at = due < now ? now : due; if (at === ym) r.sales += d.total - (d.paid || 0); }
    r.close = open + r.sales - r.purchase - r.payroll - r.expense - r.tax;
    open = r.close; rows.push(r);
  }
  const low = rows.reduce((m, r) => (r.close < m.close ? r : m), rows[0]);
  // 提案（ルールベース）
  let tip = `向こう${N}か月は、月末残高が最も少ないのが${Number(low.ym.slice(5))}月（${low.close.toLocaleString()}円）です。`;
  const rec = invs.reduce((s, d) => s + d.total - (d.paid || 0), 0);
  if (low.close < 0) tip += `資金が不足する見込みです。未回収の請求書（合計${rec.toLocaleString()}円）の回収を前倒しするか、支払日の調整・借入の手配を検討してください。`;
  else if (rec > 0) tip += `未回収の請求書が合計${rec.toLocaleString()}円あります。入金サイトを短くすると、残高の谷を浅くできます。`;
  return res.status(200).json({ ok: true, data: { rows, lowest: { ym: low.ym, close: low.close }, tip, cash } });
}
