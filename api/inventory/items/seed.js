// api/inventory/items/seed.js ── デモ用の商品マスタ（カフェ想定。POSのサンプル商品と名前をそろえ、売れると在庫が減る）
import { redis } from "../../_lib/redis.js";
import { requireInventory, invKey, pad4 } from "../_guard.js";
import { getLocs, moveStock, addPayable, todayJst } from "../_lib.js";

// [商品名, JAN, カテゴリ, 仕入先, 原価, 売価, 税率, 発注点, 本店在庫, 倉庫在庫, 単位, 棚番, posUse]
const chk = (d) => { let t = 0; for (let i = 0; i < 12; i++) t += Number(d[i]) * (i % 2 ? 3 : 1); return d.slice(0, 12) + ((10 - (t % 10)) % 10); };
const ROWS = [
  ["ブレンド豆 1kg", "4901234567890", "ドリンク材料", "九州珈琲商会", 1800, 3980, 8, 12, 14, 30, "袋", "A-01", { "ブレンドコーヒー": 0.02, "カフェラテ": 0.02 }],
  ["ドリップバッグ 5個", "4901234567906", "物販", "九州珈琲商会", 420, 980, 8, 20, 24, 60, "箱", "A-02", null, "ドリップバッグ 5個"],
  ["コーヒー豆 200g", "4901234567913", "物販", "九州珈琲商会", 640, 1480, 8, 15, 18, 40, "袋", "A-02", null, "コーヒー豆 200g"],
  ["アイスティー茶葉", "4901234567920", "ドリンク材料", "九州珈琲商会", 900, 2200, 8, 6, 8, 12, "袋", "A-03", { "アイスティー": 0.03 }],
  ["牛乳 1L", "4901234567937", "ドリンク材料", "西日本食材", 190, 238, 8, 24, 30, 36, "本", "R-01", { "カフェラテ": 0.2 }],
  ["紙カップ 12oz", "4901234567944", "消耗品", "西日本包材", 14, 20, 10, 300, 410, 1800, "個", "B-01", { "ブレンドコーヒー": 1, "カフェラテ": 1, "アイスティー": 1 }],
  ["蓋・スリーブ", "4901234567951", "消耗品", "西日本包材", 8, 12, 10, 300, 380, 1500, "個", "B-01", { "ブレンドコーヒー": 1, "カフェラテ": 1, "アイスティー": 1 }],
  ["砂糖スティック", "4901234567968", "消耗品", "西日本包材", 3, 5, 10, 500, 480, 2000, "本", "B-02"],
  ["ショッパー（有料）", "4901234567975", "消耗品", "西日本包材", 5, 10, 10, 100, 120, 400, "枚", "B-03", null, "ショッパー（有料）"],
  ["チーズケーキ", "4901234567982", "フード", "博多製菓", 210, 620, 8, 12, 14, 0, "個", "F-01", null, "チーズケーキ"],
  ["焼き菓子", "4901234567999", "フード", "博多製菓", 150, 400, 8, 20, 26, 0, "個", "F-01", null, "焼き菓子"],
  ["サンドイッチ", "4901234568002", "フード", "西日本食材", 260, 680, 8, 10, 9, 0, "個", "F-02", null, "サンドイッチ"],
  ["マグカップ", "4901234567957", "物販", "有明サプライ", 650, 1800, 10, 8, 12, 24, "個", "C-01", null, "マグカップ"],
  ["初期設定・データ移行代", "", "サービス", "", 0, 400000, 10, 0, 0, 0, "式", "", null],
];

export default async function handler(req, res) {
  const ctx = await requireInventory(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  if ((await redis.scard(invKey.items(tenant))) > 0) return res.status(409).json({ ok: false, error: "already_seeded" });

  const locs = await getLocs(tenant);
  const now = Date.now();
  let n = 0;
  for (let [name, jan, category, supplier, cost, price, taxRate, reorderPoint, s0, s1, unit, location, posUse] of ROWS) {
    n++;
    jan = jan ? chk(jan) : "";
    const id = `i${n}`;
    const noStock = category === "サービス";
    const item = { id, code: `SKU${pad4(n)}`, name, maker: "", category, jan, supplier, location, unit, cost, price, taxRate, reorderPoint, status: "取扱中",
      stocks: { [locs[0]]: 0, [locs[1] || locs[0]]: 0 }, theoreticalStock: 0, defaultLoc: locs[0], noStock, createdAt: now - n * 3600000, ...(posUse ? { posUse } : {}) };
    await redis.set(invKey.item(tenant, id), item);
    await redis.sadd(invKey.items(tenant), id);
    // 初期在庫は入庫として記録（履歴・買掛金が最初から整う）。数日前に分散
    if (!noStock) {
      const at = now - (2 + (n % 5)) * 86400000;
      if (s0 > 0) await moveStock(tenant, item, locs, locs[0], s0, "purchase", { by: "デモ管理者", supplier, unitCost: cost, slipNo: `P-2026-${pad4(1200 + n)}`, at });
      if (s1 > 0 && locs[1]) await moveStock(tenant, item, locs, locs[1], s1, "purchase", { by: "デモ管理者", supplier, unitCost: cost, slipNo: `P-2026-${pad4(1200 + n)}`, at });
      await addPayable(tenant, supplier, (s0 + s1) * cost * 0.35, todayJst().slice(0, 7));
    }
  }
  await redis.set(invKey.itemSeq(tenant), n);
  return res.status(200).json({ ok: true, data: { created: n } });
}
