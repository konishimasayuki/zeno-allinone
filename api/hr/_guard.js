// api/hr/_guard.js ── 人事(hr)モジュール共通：アクセス制御とキー
import { getCurrentUser, canUse } from "../_lib/core.js";

export async function requireHr(req, res) {
  const me = await getCurrentUser(req);
  if (!canUse(me, "hr", req.method)) {
    res.status(403).json({ ok: false, error: "forbidden" });
    return null;
  }
  return { me, tenant: me.company };
}

export const hrKey = {
  // シフト管理（月単位の割当ボード）
  shiftBoard: (t, ym) => `zeno:${t}:hr:shiftboard:${ym}`,
  shiftBoards: (t) => `zeno:${t}:hr:shiftboards`,
  shiftCodes: (t) => `zeno:${t}:hr:shiftcodes`,
  // 組織図（編集可能な独立ツリー）
  orgNode: (t, id) => `zeno:${t}:hr:orgnode:${id}`,
  orgNodes: (t) => `zeno:${t}:hr:orgnodes`,
  orgSeq: (t) => `zeno:${t}:hr:seq:orgnode`,
  employee: (t, id) => `zeno:${t}:hr:employee:${id}`,
  employees: (t) => `zeno:${t}:hr:employees`,
  seq: (t) => `zeno:${t}:hr:seq:employee`,
  // ストレスチェック：1回答＝1社員×1実施回
  scResult: (t, round, empId) => `zeno:${t}:hr:sc:${round}:${empId}`,
  scResults: (t, round) => `zeno:${t}:hr:sc:${round}:members`,
  scRounds: (t) => `zeno:${t}:hr:sc:rounds`,
};

export const reqKey = {
  one: (t, id) => `zeno:${t}:hr:req:${id}`,
  all: (t) => `zeno:${t}:hr:reqs`,
  seq: (t) => `zeno:${t}:hr:seq:req`,
  settings: (t) => `zeno:${t}:hr:reqsettings`,
};

export const todayJst = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);

export function pad4(n) {
  return String(n).padStart(4, "0");
}
