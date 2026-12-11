// api/accounting/expenses/receipt.js ── レシート画像から 店名・日付・金額・科目・税率 を読み取る（POST {image: dataURL}）
import { requireAccounting, acctKey } from "../_guard.js";
import { callClaude } from "../../_lib/ai.js";
import { redis } from "../../_lib/redis.js";

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  const ctx = await requireAccounting(req, res);
  if (!ctx) return;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(String((req.body || {}).image || ""));
  if (!m || m[2].length > 1400000) return res.status(400).json({ ok: false, error: "bad_image" });
  const st = (await redis.get(acctKey.settings(ctx.tenant))) || {};
  const cats = (st.categories && st.categories.length ? st.categories : ["旅費交通費", "会議費", "接待交際費", "消耗品費", "通信費", "新聞図書費", "支払手数料", "雑費"]).join("、");
  const r = await callClaude({
    system: `あなたはレシート・領収書の読み取り係です。画像から情報を抜き出し、次のJSONだけを返してください（他の文字は不要）：{"store":"店名","date":"YYYY-MM-DD","amount":税込合計の数字,"category":"勘定科目","rate":10か8,"invoiceNo":"T+13桁（なければ空）"}。勘定科目は次から最も近いものを選ぶ：${cats}。読み取れない項目は空文字または0。`,
    messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: m[1], data: m[2] } }, { type: "text", text: "このレシートを読み取ってください。" }] }],
    maxTokens: 400,
  });
  if (!r) return res.status(200).json({ ok: false, error: "ai_not_configured" });
  if (r.error) return res.status(200).json({ ok: false, error: "ai_error" });
  try {
    const j = JSON.parse(r.text.replace(/^```(?:json)?|```$/gm, "").trim());
    return res.status(200).json({ ok: true, data: { store: String(j.store || "").slice(0, 60), date: /^\d{4}-\d{2}-\d{2}$/.test(j.date) ? j.date : "", amount: Math.round(Number(j.amount) || 0), category: String(j.category || "").slice(0, 20), rate: Number(j.rate) === 8 ? 8 : 10, invoiceNo: String(j.invoiceNo || "").slice(0, 14) } });
  } catch { return res.status(200).json({ ok: false, error: "parse_failed" }); }
}
