// api/sales/ai/advice.js ── 商談の進め方の提案（POST {dealId}）。キー未設定時はルールベースの文章
import { redis } from "../../_lib/redis.js";
import { requireSales, salesKey, normPhase } from "../_guard.js";
import { callClaude } from "../../_lib/ai.js";

export const config = { maxDuration: 60 };
const yen = (n) => "¥" + (Number(n) || 0).toLocaleString("ja-JP");

export default async function handler(req, res) {
  const ctx = await requireSales(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const d = await redis.get(salesKey.deal(tenant, String((req.body || {}).dealId || "")));
  if (!d) return res.status(404).json({ ok: false, error: "not_found" });
  const phase = normPhase(d.phase);
  const info = `案件：${d.title}／顧客：${d.customerName}／段階：${phase}／見込み金額：${yen(d.amount)}／確度：${d.probability}%／受注予定日：${d.expectedDate || "未定"}／次のアクション：${d.nextAction || "なし"}／関係者：${(d.contacts || []).map((c) => `${c.name}(${c.role})`).join("、") || "未登録"}`;
  const r = await callClaude({
    system: "あなたは日本の中小企業向け営業支援AIです。商談の情報だけを根拠に、受注に近づけるための進め方を、日本語で3〜4文、具体的に提案してください。見出しや箇条書きは使わず、推測は推測と分かるように書いてください。",
    messages: [{ role: "user", content: info }], maxTokens: 500,
  });
  if (r?.text) return res.status(200).json({ ok: true, data: { text: r.text, demo: false } });
  const tip = { "初回接触": "まず担当者以外の決裁者を特定し、課題のヒアリング日程を早めに押さえましょう。", "ヒアリング": "聞き取った課題を1枚にまとめ、次回に提案の骨子を持参すると進みやすくなります。", "提案": "導入範囲を2段階（先行導入→全体展開）に分けて提案すると、決裁が通りやすくなります。", "見積提出": "見積提出から1週間以内に決裁者へ確認の連絡を入れ、不明点と導入時期の希望を聞き出しましょう。", "受注": "受注後は導入スケジュールと請求条件を早めに文書化しましょう。", "失注": "失注の理由を記録し、半年後のフォロー日を登録しましょう。" }[phase];
  return res.status(200).json({ ok: true, data: { text: `${d.customerName}の「${d.title}」は${phase}（確度${d.probability}%・${yen(d.amount)}）です。${tip}${d.nextAction ? `次のアクション「${d.nextAction}」の期日を決めておきましょう。` : ""}`, demo: true } });
}
