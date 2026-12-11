// api/payroll/gensen/forms.js ── 源泉徴収票・源泉徴収簿の出力用データ
//  GET ?year=YYYY → 社員ごとの、支給日基準の年間明細（12か月の枠＋賞与）と年末調整の結果
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requirePayroll, payKey, hrRoster } from "../_guard.js";
import { collectYear, calcYearEnd } from "../_annual.js";
import { buildYear } from "../_ledger.js";
import { nenchoInputKey } from "../nencho/input.js";

export default async function handler(req, res) {
  const ctx = await requirePayroll(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "method" });
  const year = String(req.query.year || "");
  if (!/^\d{4}$/.test(year)) return res.status(400).json({ ok: false, error: "bad_year" });

  const [roster, { per }, { cfg, employees }] = await Promise.all([hrRoster(tenant), collectYear(tenant, year), buildYear(tenant, year)]);
  const setIds = await redis.smembers(payKey.settings(tenant));
  const settingList = setIds.length ? await mgetByIds(setIds, (id) => payKey.setting(tenant, id)) : [];
  const sMap = {};
  for (const s of settingList) sMap[s.empId] = s;
  const rMap = {};
  for (const e of roster) rMap[e.id] = e;

  const out = [];
  for (const e of employees) {
    const agg = per[e.empId];
    if (!agg) continue;
    const input = (await redis.get(nenchoInputKey(tenant, year, e.empId))) || {};
    const st = sMap[e.empId] || {};
    const ye = calcYearEnd(agg, st, input, year);
    const r = rMap[e.empId] || {};
    out.push({
      empId: e.empId, code: e.code, name: e.name, department: e.department,
      kana: r.kana || "", position: r.position || "", birthDate: r.birthDate || "",
      address: input.address || "", dependents: Number(st.dependents) || 0, hasSpouse: !!input.hasSpouse,
      items: e.items, ye,
      totalDeductions: ye.socialPaid + ye.basic + ye.dependentDeduction + ye.lifeInsurance + ye.earthquake + ye.spouse,
      salaryGross: agg.gross, bonusGross: agg.bonusGross,
    });
  }
  return res.status(200).json({ ok: true, data: { year, cfg, employees: out } });
}
