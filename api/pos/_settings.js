// api/pos/_settings.js ── POSレジの設定（決済方法・端数処理・取消の制限など）。レジ締めの釣銭準備金（float）と同じキーに入れる
import { redis } from "../_lib/redis.js";
import { posKey } from "./_guard.js";

export const ALL_METHODS = ["現金", "クレジット", "電子マネー", "QR決済"];
export const POS_DEFAULTS = { float: 20000, methods: ALL_METHODS, taxRound: "floor", discountRound: "round", defaultMode: "eatin", voidAdmin: false, voidNote: false, qrLayout: 1 };
const ROUNDS = ["floor", "round", "ceil"];

export async function getPosSettings(tenant) {
  const s = (await redis.get(posKey.setting(tenant))) || {};
  const methods = Array.isArray(s.methods) ? s.methods.filter((m) => ALL_METHODS.includes(m)) : [];
  return { ...POS_DEFAULTS, ...s, methods: methods.length ? methods : ALL_METHODS };
}

// 入力を検査して、変更のあった項目だけ反映する。不正なら null
export function cleanPosSettings(b, cur) {
  const o = { ...cur };
  if (b.methods !== undefined) {
    if (!Array.isArray(b.methods)) return null;
    const m = [...new Set(b.methods)].filter((x) => ALL_METHODS.includes(x));
    if (!m.length) return null; // 決済方法が0個にはできない
    o.methods = m;
  }
  for (const k of ["taxRound", "discountRound"]) if (b[k] !== undefined) { if (!ROUNDS.includes(b[k])) return null; o[k] = b[k]; }
  if (b.defaultMode !== undefined) { if (!["eatin", "takeout"].includes(b.defaultMode)) return null; o.defaultMode = b.defaultMode; }
  if (b.float !== undefined) { const n = Math.round(Number(b.float)); if (!Number.isFinite(n) || n < 0 || n > 10000000) return null; o.float = n; }
  if (b.qrLayout !== undefined) { const n = Number(b.qrLayout); if (!Number.isInteger(n) || n < 1 || n > 5) return null; o.qrLayout = n; }
  for (const k of ["voidAdmin", "voidNote"]) if (b[k] !== undefined) o[k] = !!b[k];
  return o;
}
