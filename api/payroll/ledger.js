// api/payroll/ledger.js ── 賃金台帳（年間・社員別）
//  GET ?year=YYYY → その年に「支給日」があった給与（毎月の12枠）と賞与を社員ごとにまとめる
import { requirePayroll } from "./_guard.js";
import { buildYear } from "./_ledger.js";

export default async function handler(req, res) {
  const ctx = await requirePayroll(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "method" });
  const year = String(req.query.year || "");
  if (!/^\d{4}$/.test(year)) return res.status(400).json({ ok: false, error: "bad_year" });
  const { cfg, employees, years } = await buildYear(tenant, year);
  return res.status(200).json({ ok: true, data: { year, cfg, employees, years } });
}
