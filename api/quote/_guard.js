// api/quote/_guard.js ── 見積・請求(quote)モジュール共通：アクセス制御とキー
import { getCurrentUser } from "../_lib/core.js";

export async function requireQuote(req, res) {
  const me = await getCurrentUser(req);
  if (!me || me.scope !== "company" || !me.effectiveModules.includes("quote")) {
    res.status(403).json({ ok: false, error: "forbidden" });
    return null;
  }
  return { me, tenant: me.company };
}

export const quoteKey = {
  doc: (t, id) => `zeno:${t}:quote:doc:${id}`,
  docs: (t) => `zeno:${t}:quote:docs`,
  seq: (t, type, year) => `zeno:${t}:quote:seq:${type}:${year}`,
};
