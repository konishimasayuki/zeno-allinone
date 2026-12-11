// api/_lib/acctSettings.js ── 会社ごとの「決算月」と「消費税設定」（会社作成時に必須）
//  決算月は会社情報（core:profile.fiscalMonth ＝ "3月" の形）、消費税設定は accounting:tax に保存する
import { redis } from "./redis.js";

export const TAX_MODES = { exempt: "免税事業者", simple: "簡易課税", standard: "本則課税" };
export const SIMPLE_TYPES = { 1: "第1種（卸売業）90%", 2: "第2種（小売業）80%", 3: "第3種（製造業等）70%", 4: "第4種（その他）60%", 5: "第5種（サービス業等）50%", 6: "第6種（不動産業）40%" };

export const profileKey = (code) => `zeno:${code}:core:profile`;
export const taxKey = (code) => `zeno:${code}:accounting:tax`;
export const periodKey = (code) => `zeno:${code}:accounting:period`; // { firstFy }：第1期の期首の年（第N期＝その年から数えて N 番目）

// 決算月（1〜12）から、今日が属する期の「期首の年」を返す（日本時間）
export function currentFy(closingMonth, now = Date.now()) {
  const closing = closingMonth >= 1 && closingMonth <= 12 ? closingMonth : 12;
  const start = (closing % 12) + 1;
  const d = new Date(now + 9 * 3600e3);
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1;
  return m >= start ? y : y - 1;
}

// 消費税設定の入力を整える。不正なら null
export function normalizeTax(b) {
  const mode = String(b?.taxMode ?? b?.mode ?? "");
  if (!TAX_MODES[mode]) return null;
  const method = (b?.taxMethod ?? b?.method) === "excluded" ? "excluded" : "included";
  const out = { mode, method };
  if (mode === "simple") {
    const t = Number(b?.taxSimpleType ?? b?.simpleType);
    if (!(t >= 1 && t <= 6)) return null;
    out.simpleType = t;
  }
  return out;
}

// 会社作成の入力（決算月・消費税設定）を検査する
export function parseCompanyAccounting(b) {
  const m = parseInt(String(b?.fiscalMonth ?? "").replace("月", ""), 10);
  if (!(m >= 1 && m <= 12)) return { ok: false, error: "missing_fiscal" };
  const term = parseInt(b?.currentTerm, 10);
  if (!(term >= 1 && term <= 200)) return { ok: false, error: "missing_term" };
  if (!b?.taxMode) return { ok: false, error: "missing_tax" };
  const tax = normalizeTax(b);
  if (!tax) return { ok: false, error: "invalid_tax" };
  return { ok: true, fiscalMonth: `${m}月`, tax, term };
}

export async function saveCompanyAccounting(code, name, parsed) {
  const cur = (await redis.get(profileKey(code))) || {};
  await redis.set(profileKey(code), { ...cur, companyName: cur.companyName || name, fiscalMonth: parsed.fiscalMonth });
  await redis.set(taxKey(code), parsed.tax);
  if (parsed.term) await redis.set(periodKey(code), { firstFy: currentFy(parseInt(parsed.fiscalMonth, 10)) - parsed.term + 1 });
}
