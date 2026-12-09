// api/pos/products/seed.js ── サンプル商品（カフェ想定）を投入。既にあれば投入しない
import { redis } from "../../_lib/redis.js";
import { requirePos, posKey } from "../_guard.js";

const SAMPLE = [
  ["ブレンドコーヒー", 480, true, "ドリンク"], ["カフェラテ", 550, true, "ドリンク"], ["アイスティー", 450, true, "ドリンク"],
  ["チーズケーキ", 620, true, "フード"], ["サンドイッチ", 780, true, "フード"], ["焼き菓子", 350, true, "フード"],
  ["コーヒー豆 200g", 1480, true, "物販"], ["ドリップバッグ 5個", 980, true, "物販"],
  ["マグカップ", 1800, false, "物販"], ["ショッパー（有料）", 20, false, "物販"],
];

export default async function handler(req, res) {
  const ctx = await requirePos(req, res);
  if (!ctx) return;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const { tenant } = ctx;
  if ((await redis.scard(posKey.products(tenant))) > 0) return res.status(409).json({ ok: false, error: "already_seeded" });
  for (const [name, price, isFood, category] of SAMPLE) {
    const seq = await redis.incr(posKey.productSeq(tenant));
    const prod = { id: `p${seq}`, seq, name, price, isFood, category, active: true, createdAt: Date.now() };
    await redis.set(posKey.product(tenant, prod.id), prod);
    await redis.sadd(posKey.products(tenant), prod.id);
  }
  return res.status(200).json({ ok: true, count: SAMPLE.length });
}
