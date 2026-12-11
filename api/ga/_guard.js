// api/ga/_guard.js ── 総務(ga)モジュール共通：アクセス制御とキー
import { getCurrentUser, canUse } from "../_lib/core.js";

export async function requireGa(req, res) {
  const me = await getCurrentUser(req);
  if (!canUse(me, "ga", req.method)) {
    res.status(403).json({ ok: false, error: "forbidden" });
    return null;
  }
  return { me, tenant: me.company };
}

export const gaKey = {
  // 仕入・取引条件
  supplier: (t, id) => `zeno:${t}:ga:supplier:${id}`,
  suppliers: (t) => `zeno:${t}:ga:suppliers`,
  supplierSeq: (t) => `zeno:${t}:ga:seq:supplier`,
  // 電子契約
  contract: (t, id) => `zeno:${t}:ga:contract:${id}`,
  contracts: (t) => `zeno:${t}:ga:contracts`,
  contractSeq: (t) => `zeno:${t}:ga:seq:contract`,
  // 資産・備品管理
  asset: (t, id) => `zeno:${t}:ga:asset:${id}`,
  assets: (t) => `zeno:${t}:ga:assets`,
  assetSeq: (t) => `zeno:${t}:ga:seq:asset`,
  // eラーニング：講座（course）にレッスン・クイズを内包
  course: (t, id) => `zeno:${t}:ga:course:${id}`,
  courses: (t) => `zeno:${t}:ga:courses`,
  courseSeq: (t) => `zeno:${t}:ga:seq:course`,
  // 受講進捗：ユーザー×講座（{完了レッスンid, クイズ得点, 完了}）
  progress: (t, userId, courseId) => `zeno:${t}:ga:progress:${userId}:${courseId}`,
  userProgress: (t, userId) => `zeno:${t}:ga:progress:${userId}`, // SET of courseId
};

export const gaKey2 = {
  circular: (t, id) => `zeno:${t}:ga:circular:${id}`,
  circulars: (t) => `zeno:${t}:ga:circulars`,
  circularSeq: (t) => `zeno:${t}:ga:seq:circular`,
  license: (t, id) => `zeno:${t}:ga:license:${id}`,
  licenses: (t) => `zeno:${t}:ga:licenses`,
  licenseSeq: (t) => `zeno:${t}:ga:seq:license`,
  templates: (t) => `zeno:${t}:ga:ct_templates`,
  reminders: (t, userId) => `zeno:${t}:ga:remind:${userId}`,
};
// 電子契約の署名リンク用トークン（ログイン不要の相手先ページ）→ { tenant, id }
export const signTokenKey = (token) => `zeno:ga:signtoken:${token}`;
export const todayJst = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
// 氏名の突き合わせ用（空白除去）
export const normName = (s) => String(s || "").replace(/[\s　]/g, "");

export function pad4(n) { return String(n).padStart(4, "0"); }
