// api/sales/meishi.js ── 名刺の写真から会社名・氏名・連絡先を読み取る（POST {image: dataURL}）
//  Claude の画像読み取りを使う。APIキー未設定なら ai_not_configured を返す（画面側は手入力に切替）。
import { requireSales } from "./_guard.js";
import { callClaude } from "../_lib/ai.js";

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  const ctx = await requireSales(req, res);
  if (!ctx) return;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(String((req.body || {}).image || ""));
  if (!m || m[2].length > 1400000) return res.status(400).json({ ok: false, error: "bad_image" });

  const r = await callClaude({
    system: "あなたは名刺の読み取り係です。画像の名刺から情報を抜き出し、次のJSONだけを返してください（他の文字は不要）：{\"company\":\"会社名\",\"department\":\"部署\",\"title\":\"役職\",\"name\":\"氏名（姓と名の間に半角スペース）\",\"phone\":\"電話番号\",\"email\":\"メール\",\"address\":\"住所\"}。読み取れない項目は空文字にしてください。",
    messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: m[1], data: m[2] } }, { type: "text", text: "この名刺を読み取ってください。" }] }],
    maxTokens: 600,
  });
  if (!r) return res.status(200).json({ ok: false, error: "ai_not_configured" });
  if (r.error) return res.status(200).json({ ok: false, error: "ai_error", detail: r.error });
  try {
    const j = JSON.parse(r.text.replace(/^```(?:json)?|```$/gm, "").trim());
    const s = (v) => String(v || "").slice(0, 120);
    return res.status(200).json({ ok: true, data: { company: s(j.company), department: s(j.department), title: s(j.title), name: s(j.name), phone: s(j.phone), email: s(j.email), address: s(j.address) } });
  } catch {
    return res.status(200).json({ ok: false, error: "parse_failed" });
  }
}
