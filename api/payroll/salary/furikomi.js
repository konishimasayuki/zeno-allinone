// api/payroll/salary/furikomi.js ── 給与振込データ（全銀フォーマット）：GET ?ym=YYYY-MM[&check=1]
//  check=1 のときは出力せず、足りない口座情報の社員を返す
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requirePayroll, payKey, hrRoster } from "../_guard.js";
import { buildZengin, toZenginKana } from "../_zengin.js";

export default async function handler(req, res) {
  const ctx = await requirePayroll(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "method" });
  const ym = req.query.ym;
  if (!/^\d{4}-\d{2}$/.test(ym || "")) return res.status(400).json({ ok: false, error: "bad_ym" });
  const co = await redis.get(payKey.companyBank(tenant));
  const ids = await redis.smembers(payKey.payMembers(tenant, ym));
  const slips = ids.length ? await mgetByIds(ids, (id) => payKey.payslip(tenant, ym, id)) : [];
  const roster = await hrRoster(tenant); const kana = new Map(roster.map((e) => [e.id, e.kana || ""]));
  const rows = [], missing = [];
  const settings = await Promise.all(slips.map((s) => redis.get(payKey.setting(tenant, s.empId))));
  for (const [si, s] of slips.entries()) {
    const st = settings[si] || {};
    const r = { bankCode: st.bankCode, bankName: st.bankName, branchCode: st.branchCode, branchName: st.branchName, accountType: st.accountType || "1", accountNumber: st.accountNumber, nameKana: kana.get(s.empId) || "", amount: s.calc.net };
    if (!r.bankCode || !r.branchCode || !r.accountNumber) missing.push({ name: s.name, reason: "口座情報が未登録" });
    else if (!toZenginKana(r.nameKana)) missing.push({ name: s.name, reason: "フリガナが未登録（人事台帳）" });
    else if (r.amount > 0) rows.push(r);
  }
  const coMissing = !co || !co.clientName || !co.bankCode || !co.branchCode || !co.accountNumber;
  if (req.query.check === "1") return res.status(200).json({ ok: true, data: { missing, companyMissing: coMissing, count: rows.length } });
  if (coMissing) return res.status(409).json({ ok: false, error: "company_bank_missing" });
  if (missing.length) return res.status(409).json({ ok: false, error: "employee_bank_missing", missing });
  const [y, m] = ym.split("-").map(Number);
  const pay = new Date(Date.UTC(y, m, 25)); // 翌月25日（土日は前営業日に寄せる）
  while ([0, 6].includes(pay.getUTCDay())) pay.setUTCDate(pay.getUTCDate() - 1);
  const mmdd = String(pay.getUTCMonth() + 1).padStart(2, "0") + String(pay.getUTCDate()).padStart(2, "0");
  const buf = buildZengin(co, rows, mmdd);
  res.setHeader("Content-Type", "application/octet-stream");
  res.setHeader("Content-Disposition", `attachment; filename="furikomi_${ym}.txt"`);
  res.status(200).send ? res.status(200).send(buf) : res.end(buf);
}
