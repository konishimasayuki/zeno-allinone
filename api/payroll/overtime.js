// api/payroll/overtime.js ── 残業時間と36協定：集計(GET ?ym=) / 協定内容の保存(PUT)
import { redis } from "../_lib/redis.js";
import { requirePayroll, payKey } from "./_guard.js";
import { otByUser } from "./_ot.js";
import { jstDate } from "../_lib/mod.js";

export const DEF36 = { monthLimit: 45, yearLimit: 360, special: "月100時間未満・年720時間以内（年6回まで）", specialMonth: 100, specialYear: 720, validUntil: "" };
const weekdays = (ym, upto) => { const [y, m] = ym.split("-").map(Number); let n = 0; const last = new Date(Date.UTC(y, m, 0)).getUTCDate(); for (let d = 1; d <= Math.min(upto || last, last); d++) { const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); if (w && w !== 6) n++; } return n; };

export default async function handler(req, res) {
  const ctx = await requirePayroll(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method === "PUT") {
    const b = req.body || {}, cur = (await redis.get(payKey.ot36(tenant))) || { ...DEF36 };
    for (const k of ["monthLimit", "yearLimit", "specialMonth", "specialYear"]) if (b[k] !== undefined) cur[k] = Math.max(0, Math.round(Number(b[k]) || 0));
    if (b.special !== undefined) cur.special = String(b.special).slice(0, 80);
    if (b.validUntil !== undefined) cur.validUntil = /^\d{4}-\d{2}-\d{2}$/.test(b.validUntil) ? b.validUntil : "";
    await redis.set(payKey.ot36(tenant), cur);
    return res.status(200).json({ ok: true, data: cur });
  }
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "method" });

  const today = jstDate(), ym = /^\d{4}-\d{2}$/.test(req.query.ym || "") ? req.query.ym : today.slice(0, 7);
  const agr = (await redis.get(payKey.ot36(tenant))) || { ...DEF36 };
  // 年は4月起算で、記録のある月を合算
  const [y, m] = ym.split("-").map(Number); const sy = m >= 4 ? y : y - 1;
  const months = []; for (let i = 0; i < 12; i++) { const mm = ((3 + i) % 12) + 1, yy = sy + (3 + i >= 12 ? 1 : 0); const k = `${yy}-${String(mm).padStart(2, "0")}`; if (k <= ym) months.push(k); }
  const per = {}; let curMap = new Map();
  for (const k of months) { const mp = await otByUser(tenant, k); if (k === ym) curMap = mp; for (const o of mp.values()) { const r = per[o.userId] ||= { userId: o.userId, name: o.name, year: 0, monthsOver45: 0 }; r.year += o.minutes / 60; if (o.minutes / 60 > agr.monthLimit) r.monthsOver45++; } }
  const isNow = ym === today.slice(0, 7);
  const elapsed = isNow ? weekdays(ym, Number(today.slice(8))) : weekdays(ym), total = weekdays(ym);
  const rows = [...curMap.values()].map((o) => {
    const h = o.minutes / 60, proj = elapsed ? h / elapsed * total : h;
    const level = h > agr.monthLimit ? "超過" : proj > agr.monthLimit ? "見込み超過" : h > agr.monthLimit * 0.8 ? "注意" : "OK";
    return { userId: o.userId, name: o.name, month: Math.round(h * 10) / 10, projected: Math.round(proj * 10) / 10, year: Math.round((per[o.userId]?.year || 0) * 10) / 10, monthsOver: per[o.userId]?.monthsOver45 || 0, level };
  }).sort((a, b) => b.month - a.month);
  const avg = rows.length ? Math.round(rows.reduce((s, r) => s + r.month, 0) / rows.length * 10) / 10 : 0;
  const risky = rows.find((r) => r.level !== "OK");
  const tip = risky ? `${risky.name}さんは今月のペースだと月末に約${risky.projected}時間になります。業務の配分見直しをおすすめします。` : "今月は上限に近い社員はいません。";
  return res.status(200).json({ ok: true, data: { ym, agreement: agr, rows, kpi: { avg, over: rows.filter((r) => r.level === "超過" || r.level === "見込み超過").length, over80: rows.filter((r) => r.month >= 80).length, yearNear: rows.filter((r) => r.year >= agr.yearLimit * 0.8).length }, tip } });
}
