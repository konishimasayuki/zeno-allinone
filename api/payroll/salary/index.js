// api/payroll/salary/index.js
//  GET             → 実施済みの年月一覧
//  GET ?ym=YYYY-MM → その月の給与明細一覧（＋会社合計）
//  POST {ym}       → その月の給与を計算して保存（設定済みの社員が対象）
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requirePayroll, payKey, hrRoster } from "../_guard.js";
import { calcSalary, DEFAULT_RATES } from "../_engine.js";
import { otHoursByName, normName } from "../_ot.js";
import { requireAccountingPost } from "./_journal.js";

export default async function handler(req, res) {
  const ctx = await requirePayroll(req, res);
  if (!ctx) return;
  const { tenant } = ctx;

  if (req.method === "GET") {
    const ym = req.query.ym;
    if (!ym) {
      const runs = await redis.smembers(payKey.payRuns(tenant));
      runs.sort().reverse();
      return res.status(200).json({ ok: true, data: runs });
    }
    const ids = await redis.smembers(payKey.payMembers(tenant, ym));
    const slips = ids.length ? await mgetByIds(ids, (id) => payKey.payslip(tenant, ym, id)) : [];
    slips.sort((a, b) => (a.code || "").localeCompare(b.code || ""));
    const totals = slips.reduce((t, s) => ({
      gross: t.gross + s.calc.gross, social: t.social + s.calc.socialTotal,
      tax: t.tax + s.calc.incomeTax, resident: t.resident + s.calc.residentTax,
      net: t.net + s.calc.net,
    }), { gross: 0, social: 0, tax: 0, resident: 0, net: 0 });
    const status = (await redis.get(payKey.status(tenant, ym))) || {};
    for (const sl of slips) {
      sl.flags = [];
      if ((sl.calc.otHours || 0) >= 80) sl.flags.push("残業80h超");
      else if ((sl.calc.otHours || 0) >= 45) sl.flags.push("残業45h超");
      if (sl.calc.net <= 0) sl.flags.push("手取りが0以下");
    }
    return res.status(200).json({ ok: true, data: { ym, slips, totals: { ...totals, overtime: slips.reduce((t, s) => t + (s.calc.overtimePay || 0), 0) }, count: slips.length, status, flagged: slips.filter((s) => s.flags.length).length } });
  }

  if (req.method === "POST") {
    const { ym, action } = req.body || {};
    if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return res.status(400).json({ ok: false, error: "bad_ym" });
    const st = (await redis.get(payKey.status(tenant, ym))) || {};
    if (["close", "approve", "deliver", "transfer"].includes(action)) {
      const now = Date.now();
      if (action === "close") st.closedAt = now;
      else if (!st.calculatedAt) return res.status(409).json({ ok: false, error: "not_calculated" });
      else if (action === "approve") { st.approvedAt = now; st.approvedBy = ctx.me.name; }
      else if (action === "deliver") { if (!st.approvedAt) return res.status(409).json({ ok: false, error: "not_approved" }); st.deliveredAt = now; const ids = await redis.smembers(payKey.payMembers(tenant, ym)); for (const id of ids) { const sl = await redis.get(payKey.payslip(tenant, ym, id)); if (sl && !sl.deliveredAt) { sl.deliveredAt = now; await redis.set(payKey.payslip(tenant, ym, id), sl); } } }
      else if (action === "transfer") {
        if (!st.approvedAt) return res.status(409).json({ ok: false, error: "not_approved" });
        if (!st.journalId) st.journalId = await requireAccountingPost(tenant, ym, ctx.me.name);
        st.transferredAt = now;
      }
      await redis.set(payKey.status(tenant, ym), st);
      return res.status(200).json({ ok: true, data: st });
    }

    const rates = (await redis.get(payKey.rates(tenant))) || DEFAULT_RATES;
    const roster = await hrRoster(tenant);
    const setIds = await redis.smembers(payKey.settings(tenant));
    const settingList = setIds.length ? await mgetByIds(setIds, (id) => payKey.setting(tenant, id)) : [];
    const sMap = {};
    for (const s of settingList) sMap[s.empId] = s;

    const otMap = await otHoursByName(tenant, ym);
    let n = 0;
    for (const e of roster) {
      const setting = sMap[e.id];
      if (!setting) continue; // 設定のない社員はスキップ
      const calc = calcSalary(setting, rates, otMap.get(normName(e.name)) || 0);
      const slip = {
        ym, empId: e.id, code: e.code, name: e.name,
        department: e.department, position: e.position, employmentType: e.employmentType,
        calc, ratesUsed: rates, createdAt: Date.now(),
      };
      await redis.set(payKey.payslip(tenant, ym, e.id), slip);
      await redis.sadd(payKey.payMembers(tenant, ym), e.id);
      n++;
    }
    await redis.sadd(payKey.payRuns(tenant), ym);
    st.calculatedAt = Date.now(); delete st.approvedAt; delete st.deliveredAt; await redis.set(payKey.status(tenant, ym), st);
    return res.status(200).json({ ok: true, data: { ym, count: n } });
  }

  return res.status(405).json({ ok: false, error: "method" });
}
