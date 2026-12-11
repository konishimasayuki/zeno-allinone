// api/quote/_guard.js ── 見積・請求(quote)モジュール共通：アクセス制御とキー
import { getCurrentUser, canUse } from "../_lib/core.js";

export async function requireQuote(req, res) {
  const me = await getCurrentUser(req);
  if (!canUse(me, "quote", req.method)) {
    res.status(403).json({ ok: false, error: "forbidden" });
    return null;
  }
  return { me, tenant: me.company };
}

export const quoteKey = {
  doc: (t, id) => `zeno:${t}:quote:doc:${id}`,
  docs: (t) => `zeno:${t}:quote:docs`,
  tpl: (t) => `zeno:${t}:quote:tplcfg`, // 帳票テンプレートの設定
  seq: (t, type, year) => `zeno:${t}:quote:seq:${type}:${year}`,
};
