// api/pos/_guard.js ── ポスレジ(pos)モジュール共通：アクセス制御とキー
import { getCurrentUser, canUse } from "../_lib/core.js";

export async function requirePos(req, res) {
  const me = await getCurrentUser(req);
  if (!canUse(me, "pos", req.method)) {
    res.status(403).json({ ok: false, error: "forbidden" });
    return null;
  }
  return { me, tenant: me.company };
}

export const posKey = {
  product: (t, id) => `zeno:${t}:pos:product:${id}`,
  img: (t, id) => `zeno:${t}:pos:img:${id}`, // 商品画像（data URL）。一覧とは別キーにして一覧を軽く保つ
  products: (t) => `zeno:${t}:pos:products`,
  productSeq: (t) => `zeno:${t}:pos:seq:product`,
  receipt: (t) => `zeno:${t}:pos:receiptcfg`, // レシートの見た目の設定
  sale: (t, id) => `zeno:${t}:pos:sale:${id}`,
  // 日別の売上ID一覧（SET）。日付は日本時間 YYYY-MM-DD
  salesDay: (t, d) => `zeno:${t}:pos:sales:${d}`,
  // モバイルオーダー
  table: (t, id) => `zeno:${t}:pos:table:${id}`,
  tables: (t) => `zeno:${t}:pos:tables`,
  tableSeq: (t) => `zeno:${t}:pos:seq:table`,
  order: (t, id) => `zeno:${t}:pos:order:${id}`,
  orderSeq: (t) => `zeno:${t}:pos:seq:order`,
  tableOrders: (t, tableId) => `zeno:${t}:pos:tblorders:${tableId}`, // 会計前のオーダーID（SET）
  sum: (t, ym) => `zeno:${t}:pos:sum:${ym}`, // 月次売上合計（ダッシュボード用。取消で減算）
  // 予約・レジ締め
  resv: (t, id) => `zeno:${t}:pos:resv:${id}`,
  resvs: (t) => `zeno:${t}:pos:resvs`,
  resvSeq: (t) => `zeno:${t}:pos:seq:resv`,
  close: (t, d) => `zeno:${t}:pos:close:${d}`,
  closes: (t) => `zeno:${t}:pos:closes`,
  setting: (t) => `zeno:${t}:pos:setting`,
  shopLogo: (t) => `zeno:${t}:pos:shoplogo`, // お客様画面のロゴ（data URL）
  saleSeq: (t, d) => `zeno:${t}:pos:seq:sale:${d}`,
};

// 客向けURL用のトークン → { tenant, tableId }（テナント共通のキー）
export const tokenKey = (token) => `zeno:order:token:${token}`;

export const jstDate = (ms = Date.now()) => new Date(ms + 9 * 3600 * 1000).toISOString().slice(0, 10);
