// api/accounting/_period.js ── 会計期間：決算月・現在の期・「前期以前の仕訳」の警告
import { redis } from "../_lib/redis.js";
import { profileKey, periodKey, currentFy } from "../_lib/acctSettings.js";

export async function periodInfo(tenant) {
  const profile = (await redis.get(profileKey(tenant))) || {};
  const closing = parseInt(profile.fiscalMonth, 10) || 12;
  const startMonth = (closing % 12) + 1;
  const curFy = currentFy(closing);
  const p = await redis.get(periodKey(tenant));
  const firstFy = p && Number.isInteger(p.firstFy) ? p.firstFy : null;
  return { closing, startMonth, curFy, firstFy, fiscalSet: !!parseInt(profile.fiscalMonth, 10) };
}
export const fyOfDate = (date, startMonth) => { const y = Number(date.slice(0, 4)), m = Number(date.slice(5, 7)); return m >= startMonth ? y : y - 1; };
export const termLabel = (fy, firstFy) => (firstFy === null || fy < firstFy ? `${fy}年度` : `第${fy - firstFy + 1}期`);

// 前期以前（今の期より前）の日付の仕訳を触るときは、確認(ackPast)がないと止める。止めたら true を返す
export async function blockPastTerm(req, res, tenant, dates) {
  const ack = req.query?.ackPast === "1" || req.body?.ackPast === true || req.body?.ackPast === "1";
  if (ack) return false;
  const info = await periodInfo(tenant);
  const past = [...new Set(dates.filter((d) => /^\d{4}-\d{2}/.test(d || "")).map((d) => fyOfDate(d, info.startMonth)).filter((fy) => fy < info.curFy))].sort();
  if (!past.length) return false;
  const names = past.map((fy) => termLabel(fy, info.firstFy)).join("・");
  res.status(409).json({ ok: false, error: "past_period", message: `${names}（前期以前）の仕訳です。\n変更すると、試算表などの繰越残高が変わります。\n本当に変更しますか？` });
  return true;
}
