// api/work/assistant.js ── AIアシスタント(POST {question, history?})：会社のデータをもとに文章で回答し、関連する画面へのリンクを返す
//  使えるデータは、ログイン中の人が権限を持つモジュールの分だけ。AI未設定のときは、ホームの集計から簡易に答える。
import { guard, jstDate } from "../_lib/mod.js";
import { callClaude } from "../_lib/ai.js";
import { canUse } from "../_lib/core.js";
import dashboard from "../core/dashboard.js";
import stockHandler from "../inventory/stock.js";

export const config = { maxDuration: 60 };
const requireAi = guard("chat");

// キーワード → 開く画面（グループID/画面ID）。権限のない画面は画面側で除外する
const LINKS = [
  [/売上|レジ|POS|客単価|分析/i, "売上分析（POS）", "pos", "sales", "pos"], [/請求|入金|未入金|売掛/, "請求・入金管理", "sales", "invoice", "quote"],
  [/見積|商談|顧客|営業/, "顧客台帳・商談", "sales", "customers", "sales"], [/在庫|発注|欠品|棚卸/, "在庫・店舗間移動", "inventory", "stock", "inventory"],
  [/発注|需要予測/, "発注・AI需要予測", "inventory", "order", "inventory"], [/契約|署名/, "電子契約", "ga", "contract", "ga"],
  [/回覧|既読/, "社内回覧", "ga", "circular", "ga"], [/資格|免許/, "資格・免許の期限", "ga", "license", "ga"],
  [/タスク|期限|ToDo|やること/i, "タスク・日報", "work", "tasks", "tasks"], [/予定|会議|スケジュール|カレンダー/, "カレンダー", "work", "calendar", "tasks"],
  [/経費|精算|領収/, "経費精算", "accounting", "expenses", "accounting"], [/資金|キャッシュ|入出金/, "資金繰り", "accounting", "cash", "accounting"],
  [/給与|給料|賞与|残業|36協定/, "給与計算", "payroll", "salary", "payroll"], [/勤怠|打刻|出勤/, "勤怠・打刻", "hr", "attendance", "attendance"],
  [/シフト/, "シフト作成", "hr", "shift", "hr"], [/休暇|有給|申請/, "休暇・各種申請", "hr", "leave", "hr"], [/予約/, "予約管理", "pos", "reserve", "pos"],
];

const sub = (req) => Object.assign(Object.create(req), { method: "GET", query: {}, body: undefined });
async function dash(req, me) {
  let out = null;
  const fake = { status() { return this; }, json(o) { out = o?.data; }, setHeader() {}, send() {}, end() {} };
  try { await dashboard(sub(req), fake); } catch { /* 集計できなくても続行 */ }
  return out;
}

export default async function handler(req, res) {
  const ctx = await requireAi(req, res);
  if (!ctx) return;
  const { me } = ctx;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const q = String((req.body || {}).question || "").trim().slice(0, 500);
  if (!q) return res.status(400).json({ ok: false, error: "empty" });
  const history = Array.isArray((req.body || {}).history) ? req.body.history.slice(-6).filter((m) => m && typeof m.text === "string").map((m) => ({ role: m.role === "ai" ? "assistant" : "user", content: m.text.slice(0, 800) })) : [];

  // 画面の数字：ホームの集計＋質問に関わる詳細
  const d = await dash(req, me);
  const lines = [`今日：${jstDate()}　質問者：${me.name}`];
  if (d) {
    for (const k of d.kpis || []) lines.push(`指標 ${k.label}：${k.fmt === "yen" ? "¥" + Number(k.value).toLocaleString() : k.value}`);
    for (const t of d.tips || []) lines.push(`提案 ${t.title}：${t.text}`);
    for (const n of d.notices || []) lines.push(`お知らせ(${n.tag})：${n.text}`);
    for (const s of d.schedule || []) lines.push(`今日の予定：${s.time} ${s.text}`);
    for (const t of d.tasks || []) lines.push(`タスク：${t.title}${t.due ? "（期限 " + t.due + "）" : ""}${t.late ? " 期限超過" : ""}`);
    if (d.trend) lines.push(`売上の推移（月）：${d.trend.labels.map((l, i) => `${l}=¥${Math.round(d.trend.values[i]).toLocaleString()}`).join(" / ")}`);
  }
  if (/在庫|発注|欠品/.test(q) && canUse(me, "inventory", "GET")) {
    let st = null;
    try { await stockHandler(sub(req), { status() { return this; }, json(o) { st = o?.data; }, setHeader() {}, send() {}, end() {} }); } catch { /* 省略 */ }
    if (st) for (const r of st.rows.filter((x) => x.risk !== "十分").slice(0, 10)) lines.push(`在庫 ${r.name}：${r.total}${r.unit}（発注点${r.reorderPoint}）${r.risk}`);
  }
  const context = lines.join("\n");

  const links = LINKS.filter(([re, , , , mod]) => re.test(q) && canUse(me, mod, "GET")).slice(0, 3).map(([, label, group, sub]) => ({ label, group, sub }));

  const ai = await callClaude({
    system: ["あなたはZENO（業務管理システム）に組み込まれた、会社の業務アシスタントです。", "回答は、下の【会社のデータ】に書いてあることだけを根拠にして、日本語で簡潔に（300字程度まで）書いてください。", "データに無いこと・分からないことは推測せず、「画面で確認してください」と伝え、見る画面を案内してください。数字は¥とカンマ付きで。Markdownの見出しや表は使わず、必要なら「・」の箇条書きを使うこと。"].join("\n"),
    messages: [...history, { role: "user", content: `【会社のデータ】\n${context}\n\n【質問】\n${q}` }],
    maxTokens: 700,
  });
  if (ai && ai.text) return res.status(200).json({ ok: true, data: { answer: ai.text.trim(), links, demo: false } });

  // AI未設定：質問の言葉に近い集計を並べて返す
  const words = q.replace(/[？?。、\s]/g, "");
  const pick = lines.slice(1).filter((l) => [...new Set(words.match(/[一-龥ァ-ヶー]{2,}/g) || [])].some((w) => l.includes(w)));
  const body = (pick.length ? pick : lines.slice(1, 7)).slice(0, 8).map((l) => "・" + l).join("\n");
  return res.status(200).json({ ok: true, data: { answer: (body ? `いまの画面の集計から、関係しそうな情報です。\n${body}` : "いま答えられる集計がありません。") + "\n\n（AIが未設定のため簡易表示です。スーパー管理者の設定でAIキーを登録すると、文章で回答できます。）", links, demo: true } });
}
