// api/accounting/bank/seed.js ── デモ：銀行・カード明細（請求書・経費と突き合わせて照合状態をつける）
import { redis } from "../../_lib/redis.js";
import { jstDate } from "../../_lib/mod.js";
import { requireAccounting, acctKey } from "../_guard.js";
import { loadTargets } from "./_match.js";
import { DEFAULT_ACCOUNTS } from "./index.js";
import handler0 from "./index.js";

const day = (n) => jstDate(Date.now() + n * 86400000);

export default async function handler(req, res) {
  const ctx = await requireAccounting(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  if ((await redis.scard(acctKey.btxs(tenant))) > 0) return res.status(409).json({ ok: false, error: "already_seeded" });
  const T = await loadTargets(tenant);
  const kana = (s) => ({ "株式会社みらいカフェ": "ミライカフエ", "九州エレクトロ株式会社": "キュウシュウエレクトロ", "有明サプライ": "アリアケサプライ", "博多不動産株式会社": "ハカタフドウサン", "佐賀デザイン工房": "サガデザインコウボウ" }[s] || s);
  const rows = [
    ["b1", -1, "フクオカフーズ（カ", 98000, 0], ["b1", -1, "カ）キュウシュウコーヒー", 0, 166400], ["b2", -2, "ヒカリホイクエン", 200000, 0], ["b3", -2, "AMAZON.CO.JP", 0, 12800],
    ["b1", -3, "ヤマモトケンセツ", 54000, 0], ["b1", -5, "家賃 天神ビル", 0, 320000], ["b3", -6, "ガソリンスタンド", 0, 8400],
  ];
  for (const inv of T.invoices.slice(0, 3)) rows.push(["b1", -4 - rows.length % 3, `振込 ${kana(inv.customerName)}`, inv.total - (inv.paid || 0), 0]);
  for (const e of T.expenses.slice(0, 2)) rows.push(["b1", -3, `ケイヒセイサン ${e.applicantName}`, 0, e.total]);
  rows.push(["b2", -7, "ニホンソウゴウデンキ", 150000, 0]);
  const fakeRes = { status() { return this; }, json(o) { this.o = o; } };
  const r2 = { status() { return this; }, json(o) { out = o; } }; let out;
  await handler0({ method: "POST", body: { account: "b1", rows: rows.filter((r) => r[0] === "b1").map(([, d, desc, i, o]) => ({ date: day(d), desc, in: i, out: o })) }, headers: req.headers, cookies: req.cookies }, r2);
  for (const acct of ["b2", "b3"]) await handler0({ method: "POST", body: { account: acct, rows: rows.filter((r) => r[0] === acct).map(([, d, desc, i, o]) => ({ date: day(d), desc, in: i, out: o })) }, headers: req.headers, cookies: req.cookies }, r2);
  return res.status(200).json({ ok: true, count: rows.length });
}
