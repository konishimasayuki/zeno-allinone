// api/pos/products/seed.js ── サンプル商品（カフェ想定）を画像・多言語名つきで投入。
// 既にある場合は、サンプル名と一致する商品のうち画像・翻訳が無いものだけ補う（重複投入しない）
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requirePos, posKey } from "../_guard.js";
import { SAMPLE_IMG, SAMPLE_TR, CAT_TR } from "../_samples.js";

const SAMPLE = [
  ["ブレンドコーヒー", 480, true, "ドリンク"], ["カフェラテ", 550, true, "ドリンク"], ["アイスティー", 450, true, "ドリンク"],
  ["チーズケーキ", 620, true, "フード"], ["サンドイッチ", 780, true, "フード"], ["焼き菓子", 350, true, "フード"],
  ["コーヒー豆 200g", 1480, true, "物販"], ["ドリップバッグ 5個", 980, true, "物販"],
  ["マグカップ", 1800, false, "物販"], ["ショッパー（有料）", 20, false, "物販"],
];
const ALLERGY = { チーズケーキ: "乳・卵・小麦", サンドイッチ: "卵・小麦・乳", 焼き菓子: "乳・卵・小麦", カフェラテ: "乳" };
const dataUrl = (svg) => "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64");
const trFor = (name, category) => {
  const t = SAMPLE_TR[name] || {};
  const c = CAT_TR[category] || {};
  return Object.fromEntries(["en", "ko", "zh"].map((l) => [l, { name: t[l]?.name || "", category: c[l] || "" }]));
};

export default async function handler(req, res) {
  const ctx = await requirePos(req, res);
  if (!ctx) return;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const { tenant } = ctx;

  if ((await redis.scard(posKey.products(tenant))) > 0) {
    const list = await mgetByIds(await redis.smembers(posKey.products(tenant)), (id) => posKey.product(tenant, id));
    let patched = 0;
    for (const p of list) {
      if (!SAMPLE_IMG[p.name]) continue;
      let changed = false;
      const si = SAMPLE.findIndex((x) => x[0] === p.name);
      if (!p.barcode && si >= 0) { p.barcode = `49000000${String(si + 1).padStart(4, "0")}`; p.allergens = ALLERGY[p.name] || ""; changed = true; }
      if (!p.imgV) { await redis.set(posKey.img(tenant, p.id), dataUrl(SAMPLE_IMG[p.name])); p.imgV = Date.now(); changed = true; }
      if (!p.tr?.en?.name) { p.tr = trFor(p.name, p.category); p.trLocked = p.trLocked || []; changed = true; }
      if (changed) { await redis.set(posKey.product(tenant, p.id), p); patched++; }
    }
    return res.status(200).json({ ok: true, patched });
  }

  for (const [name, price, isFood, category] of SAMPLE) {
    const si = SAMPLE.findIndex((x) => x[0] === name);
    const seq = await redis.incr(posKey.productSeq(tenant));
    const prod = { id: `p${seq}`, seq, name, price, isFood, category, active: true, onMenu: true, barcode: `49000000${String(si + 1).padStart(4, "0")}`, allergens: ALLERGY[name] || "", imgV: Date.now(), tr: trFor(name, category), trLocked: [], createdAt: Date.now() };
    await redis.set(posKey.img(tenant, prod.id), dataUrl(SAMPLE_IMG[name]));
    await redis.set(posKey.product(tenant, prod.id), prod);
    await redis.sadd(posKey.products(tenant), prod.id);
  }
  return res.status(200).json({ ok: true, count: SAMPLE.length });
}
