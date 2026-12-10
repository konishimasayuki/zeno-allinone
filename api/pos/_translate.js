// api/pos/_translate.js ── 商品名・カテゴリの自動翻訳（英語・韓国語・中国語（簡体字））。Claude を使う。
// APIキー未設定などで失敗した場合は { error } を返し、呼び出し側は日本語表示にフォールバックする。
import { callClaude } from "../_lib/ai.js";

export const LANGS = ["en", "ko", "zh"];

// items: [{ id, name, category }] → { map: { id: { en:{name,category}, ko:{...}, zh:{...} } } } | { error }
export async function translateItems(items) {
  if (items.length === 0) return { map: {} };
  const system =
    "You translate Japanese restaurant/cafe/shop menu item names and menu category names. " +
    "Return natural, appetizing menu wording used in each language (English; Korean; Simplified Chinese). " +
    "Keep numbers, sizes and units (g, ml, pieces). Do not add explanations. " +
    "Reply with ONLY a JSON array, same order and length as the input: " +
    '[{"id":"...","en":{"name":"...","category":"..."},"ko":{"name":"...","category":"..."},"zh":{"name":"...","category":"..."}}]. ' +
    "If category is empty, use an empty string.";
  const payload = items.map((i) => ({ id: i.id, name: i.name, category: i.category || "" }));
  const r = await callClaude({ system, messages: [{ role: "user", content: JSON.stringify(payload) }], maxTokens: 4000 });
  if (!r) return { error: "ai_not_configured" };
  if (r.error) return { error: r.error };
  try {
    const a = r.text.indexOf("["), b = r.text.lastIndexOf("]");
    const arr = JSON.parse(r.text.slice(a, b + 1));
    const map = {};
    for (const x of arr) {
      if (!x || !x.id) continue;
      map[x.id] = {};
      for (const l of LANGS) if (x[l]) map[x.id][l] = { name: String(x[l].name || "").slice(0, 120), category: String(x[l].category || "").slice(0, 60) };
    }
    return { map };
  } catch {
    return { error: "bad_ai_response" };
  }
}

// 既存の翻訳（tr）と手動固定（locked）を踏まえて、翻訳結果を合成する。固定した言語は上書きしない
export function mergeTr(cur, locked, fresh) {
  const out = { ...(cur || {}) };
  for (const l of LANGS) if (!(locked || []).includes(l) && fresh?.[l]) out[l] = fresh[l];
  return out;
}
