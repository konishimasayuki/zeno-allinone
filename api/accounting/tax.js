// api/accounting/tax.js ── 消費税設定（免税事業者／簡易課税／本則課税）と会計期間（決算月）の参照
//  GET：{ tax, fiscalMonth, invoiceNo } ／ PUT：{ taxMode, taxSimpleType, taxMethod }
import { ensureTaxAccounts } from "./_taxacct.js";
import { redis } from "../_lib/redis.js";
import { normalizeTax, profileKey } from "../_lib/acctSettings.js";
import { requireAccounting, acctKey } from "./_guard.js";

export default async function handler(req, res) {
  const ctx = await requireAccounting(req, res);
  if (!ctx) return;
  const { tenant } = ctx;

  if (req.method === "GET") {
    const profile = (await redis.get(profileKey(tenant))) || {};
    const tax = (await redis.get(acctKey.tax(tenant))) || null;
    return res.status(200).json({ ok: true, data: { tax, fiscalMonth: profile.fiscalMonth || "", invoiceNo: profile.invoiceNo || "" } });
  }
  if (req.method === "PUT") {
    const tax = normalizeTax(req.body || {});
    if (!tax) return res.status(400).json({ ok: false, error: "invalid_tax" });
    await redis.set(acctKey.tax(tenant), tax);
    await ensureTaxAccounts(tenant);
    return res.status(200).json({ ok: true, data: { tax } });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
