// api/quote/seed.js ── デモ用：見積書・請求書（10%/軽減8%混在を含む）を投入
import { redis } from "../_lib/redis.js";
import { jstDate } from "../_lib/mod.js";
import { requireQuote, quoteKey } from "./_guard.js";
import { build, TYPES } from "./docs/index.js";

const day = (n) => jstDate(Date.now() + n * 86400000);
const I = (name, qty, unit, price, rate) => ({ name, qty, unit, price, rate });
const COFFEE = [I("コーヒー豆 ブレンド 1kg", 10, "袋", 3600, 8), I("ドリップバッグ 5個入", 40, "箱", 900, 8), I("焼き菓子詰め合わせ", 20, "箱", 1200, 8),
  I("紙カップ 12oz（1,000個）", 2, "ケース", 3000, 10), I("マグカップ（ロゴ入り）", 30, "個", 1500, 10), I("配送料", 1, "式", 2000, 10)];

const DOCS = [
  ["invoice", "株式会社みらいカフェ", "福岡県福岡市博多区博多駅前2-1-1", "12月分 商品代", COFFEE, "入金済み", -20, 10],
  ["invoice", "九州エレクトロ株式会社", "福岡県北九州市小倉北区浅野3-2-1", "オフィス用品 11月分", [I("コピー用紙 A4（5冊）", 20, "箱", 2400, 10), I("ミネラルウォーター 2L", 30, "箱", 1200, 8), I("お茶 ペットボトル", 20, "箱", 1800, 8)], "未入金", -9, 14],
  ["invoice", "有明サプライ", "佐賀県佐賀市駅前中央1-4-8", "保守サービス料 12月分", [I("システム保守料", 1, "式", 60000, 10), I("出張費", 1, "式", 8000, 10)], "未入金", -3, 27],
  ["invoice", "博多不動産株式会社", "福岡県福岡市中央区天神2-5-1", "オフィス備品 10月分", [I("デスク", 8, "台", 28000, 10), I("チェア", 8, "脚", 18000, 10)], "一部入金", -35, 30],
  ["invoice", "佐賀デザイン工房", "佐賀県佐賀市高木瀬町1-2-3", "Webサイト制作 着手金", [I("着手金", 1, "式", 400000, 10)], "未入金", -50, 30],
  ["delivery", "株式会社みらいカフェ", "福岡県福岡市博多区博多駅前2-1-1", "12月分 納品", COFFEE, "納品済み", -22, 0],
  ["quote", "博多不動産株式会社", "福岡県福岡市中央区天神2-5-1", "オフィス内装 お見積", [I("内装工事一式", 1, "式", 480000, 10), I("備品（デスク）", 6, "台", 28000, 10), I("お祝い用 菓子折り", 10, "箱", 2500, 8)], "提出済み", -5, 25],
  ["quote", "佐賀デザイン工房", "佐賀県佐賀市高木瀬町1-2-3", "Webサイト制作 お見積", [I("デザイン費", 1, "式", 300000, 10), I("コーディング費", 1, "式", 400000, 10), I("撮影・素材費", 1, "式", 100000, 10)], "受注", -12, 18],
  ["quote", "日本総合電機", "福岡県福岡市博多区住吉1-1-1", "社内イベント 弁当手配 お見積", [I("幕の内弁当", 50, "個", 1000, 8), I("お茶（ペットボトル）", 50, "本", 150, 8), I("会場設営", 1, "式", 15000, 10)], "下書き", -1, 30],
];

export default async function handler(req, res) {
  const ctx = await requireQuote(req, res);
  if (!ctx) return;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const { tenant } = ctx;
  if ((await redis.scard(quoteKey.docs(tenant))) > 0) return res.status(409).json({ ok: false, error: "already_seeded" });
  for (const [type, customerName, customerAddress, subject, items, status, issueOffset, dueOffset] of DOCS) {
    const issueDate = day(issueOffset);
    const year = issueDate.slice(0, 4);
    const seq = await redis.incr(quoteKey.seq(tenant, type, year));
    const id = `${type[0]}${year}-${seq}`;
    const doc = build({ customerName, customerAddress, subject, items, status, issueDate, dueDate: day(issueOffset + dueOffset) }, {
      id, type, no: `${TYPES[type]}-${year}-${String(seq).padStart(4, "0")}`, createdAt: Date.now() - Math.abs(issueOffset) * 1000,
    });
    if (type === "invoice") {
      const paid = status === "入金済み" ? doc.total : status === "一部入金" ? Math.round(doc.total * 0.4) : 0;
      doc.paid = paid; doc.payments = paid ? [{ date: day(issueOffset + 12), amount: paid, method: "振込" }] : [];
      doc.status = paid >= doc.total ? "入金済み" : paid > 0 ? "一部入金" : "未入金";
    }
    await redis.set(quoteKey.doc(tenant, id), doc);
    await redis.sadd(quoteKey.docs(tenant), id);
  }
  return res.status(200).json({ ok: true, count: DOCS.length });
}
