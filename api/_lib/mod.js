// api/_lib/mod.js ── 各モジュール共通：モジュール別アクセス制御と日本時間ユーティリティ
import { getCurrentUser } from "./core.js";

export function guard(moduleId) {
  return async (req, res) => {
    const me = await getCurrentUser(req);
    if (!me || me.scope !== "company" || !me.effectiveModules.includes(moduleId)) {
      res.status(403).json({ ok: false, error: "forbidden" });
      return null;
    }
    return { me, tenant: me.company };
  };
}
export const jst = (ms = Date.now()) => new Date(ms + 9 * 3600 * 1000);
export const jstDate = (ms) => jst(ms).toISOString().slice(0, 10);
export const jstTime = (ms) => jst(ms).toISOString().slice(11, 16);
// 疑似乱数（デモデータを毎回同じ内容にするため）
export const rnd = (seed) => { const x = Math.sin(seed * 9301 + 49297) * 233280; return x - Math.floor(x); };
export const DEMO_STAFF = [
  { id: "e1", name: "佐藤 健" }, { id: "e2", name: "鈴木 美咲" }, { id: "e3", name: "高橋 翔太" },
  { id: "e4", name: "田中 彩" }, { id: "e5", name: "伊藤 大輔" },
];
