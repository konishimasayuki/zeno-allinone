// api/sales/_guard.js ── 営業(sales)モジュール共通：アクセス制御とキー
import { getCurrentUser, canUse } from "../_lib/core.js";

// sales を使える会社ユーザーだけ許可。tenant(会社コード)を返す。
export async function requireSales(req, res) {
  const me = await getCurrentUser(req);
  if (!canUse(me, "sales", req.method)) {
    res.status(403).json({ ok: false, error: "forbidden" });
    return null;
  }
  return { me, tenant: me.company };
}

export const salesKey = {
  // 商談（案件）
  deal: (t, id) => `zeno:${t}:sales:deal:${id}`,
  deals: (t) => `zeno:${t}:sales:deals`,
  dealSeq: (t) => `zeno:${t}:sales:seq:deal`,
  // 販促メール（キャンペーン）
  campaign: (t, id) => `zeno:${t}:sales:campaign:${id}`,
  campaigns: (t) => `zeno:${t}:sales:campaigns`,
  campaignSeq: (t) => `zeno:${t}:sales:seq:campaign`,
  // 営業活動の記録
  act: (t, id) => `zeno:${t}:sales:act:${id}`,
  acts: (t) => `zeno:${t}:sales:acts`,
  actSeq: (t) => `zeno:${t}:sales:seq:act`,
  customer: (t, id) => `zeno:${t}:sales:customer:${id}`,
  customers: (t) => `zeno:${t}:sales:customers`,
  seq: (t) => `zeno:${t}:sales:seq:customer`,
};

export function pad4(n) {
  return String(n).padStart(4, "0");
}

// 商談の段階（説明資料どおり）。旧データの「見込み」「商談中」は読むときに置き換える
export const PHASES = ["初回接触", "ヒアリング", "提案", "見積提出", "受注", "失注"];
export const PHASE_PROB = { "初回接触": 10, "ヒアリング": 30, "提案": 50, "見積提出": 80, "受注": 100, "失注": 0 };
export const normPhase = (p) => ({ "見込み": "初回接触", "商談中": "ヒアリング" }[p] || p);
