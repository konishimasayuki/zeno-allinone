// api/payroll/_guard.js ── 労務(payroll)モジュール共通：アクセス制御・キー・人事台帳参照
import { getCurrentUser, canUse, mgetByIds } from "../_lib/core.js";
import { redis } from "../_lib/redis.js";

export async function requirePayroll(req, res) {
  const me = await getCurrentUser(req);
  if (!canUse(me, "payroll", req.method)) {
    res.status(403).json({ ok: false, error: "forbidden" });
    return null;
  }
  return { me, tenant: me.company };
}

export const payKey = {
  // 各人の給与設定（労務が保持）
  setting: (t, empId) => `zeno:${t}:payroll:setting:${empId}`,
  settings: (t) => `zeno:${t}:payroll:settings`,
  // 会社の料率設定
  rates: (t) => `zeno:${t}:payroll:rates`,
  // 月次給与明細
  payslip: (t, ym, empId) => `zeno:${t}:payroll:pay:${ym}:${empId}`,
  payMembers: (t, ym) => `zeno:${t}:payroll:pay:${ym}:members`,
  payRuns: (t) => `zeno:${t}:payroll:runs`, // 実施済みの年月SET
  // 給与の進行状況（締め→計算→承認→配信→振込）
  status: (t, ym) => `zeno:${t}:payroll:status:${ym}`,
  companyBank: (t) => `zeno:${t}:payroll:companybank`,
  proc: (t, id) => `zeno:${t}:payroll:proc:${id}`,
  procs: (t) => `zeno:${t}:payroll:procs`,
  payCfg: (t) => `zeno:${t}:payroll:paycfg`, // 締日・給料日の設定
  slipCfg: (t) => `zeno:${t}:payroll:slipcfg`, // 給与明細書のテンプレート設定
  procSeq: (t) => `zeno:${t}:payroll:seq:proc`,
  ot36: (t) => `zeno:${t}:payroll:ot36`,
  // 賞与
  bonus: (t, bid, empId) => `zeno:${t}:payroll:bonus:${bid}:${empId}`,
  bonusMembers: (t, bid) => `zeno:${t}:payroll:bonus:${bid}:members`,
  bonusRun: (t, bid) => `zeno:${t}:payroll:bonusrun:${bid}`,
  bonusRuns: (t) => `zeno:${t}:payroll:bonusruns`,
};

// 人事台帳（人のマスタ）を参照して社員名簿を取得（read-only）
export async function hrRoster(tenant) {
  const ids = await redis.smembers(`zeno:${tenant}:hr:employees`);
  const list = await mgetByIds(ids, (id) => `zeno:${tenant}:hr:employee:${id}`);
  list.sort((a, b) => (a.code || "").localeCompare(b.code || ""));
  return list;
}
