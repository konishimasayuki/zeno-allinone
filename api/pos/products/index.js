// api/pos/products/index.js ── 商品マスタ：一覧(GET) / 追加(POST)
// price は税込。isFood=true の商品は 店内飲食=10% / 持ち帰り=8%（軽減税率）。false は常に10%。
// 画像は別キー(pos:img)に保存し、一覧には imgV（版）だけ載せる。多言語名は tr = { en:{name,category}, ko:…, zh:… }。
// trLocked に入っている言語は「手動で上書きした言語」で、自動翻訳では書き換えない。
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requirePos, posKey } from "../_guard.js";
import { translateItems, mergeTr, LANGS } from "../_translate.js";

const MAX_IMG = 450 * 1024; // data URL の最大サイズ（クライアントで縮小してから送る）

export function cleanProduct(b) {
  const price = Math.round(Number(b.price));
  return {
    name: String(b.name || "").slice(0, 60),
    price: Number.isFinite(price) && price >= 0 ? price : 0,
    isFood: !!b.isFood,
    category: String(b.category || "").slice(0, 30),
    active: b.active !== false,
    barcode: String(b.barcode || "").replace(/[^0-9A-Za-z-]/g, "").slice(0, 20),
    allergens: String(b.allergens || "").slice(0, 60),
    onMenu: b.onMenu !== false,
  };
}

function cleanTr(tr) {
  const out = {};
  for (const l of LANGS) {
    const v = tr?.[l];
    if (v && (v.name || v.category)) out[l] = { name: String(v.name || "").slice(0, 120), category: String(v.category || "").slice(0, 60) };
  }
  return out;
}

// 画像・多言語を反映して保存する。create/update 共通。戻り値: { prod, trError? }
export async function applyExtras(tenant, prod, body, prevCur) {
  // 画像（data URL）。null なら削除
  if (typeof body.image === "string" && body.image.startsWith("data:image/") && body.image.length <= MAX_IMG) {
    await redis.set(posKey.img(tenant, prod.id), body.image);
    prod.imgV = Date.now();
  } else if (body.image === null) {
    await redis.del(posKey.img(tenant, prod.id));
    prod.imgV = 0;
  }
  // 多言語：画面で編集した値（tr）と固定言語（trLocked）を受け取る
  prod.trLocked = Array.isArray(body.trLocked) ? body.trLocked.filter((l) => LANGS.includes(l)) : prevCur?.trLocked || [];
  const sent = cleanTr(body.tr);
  prod.tr = { ...(prevCur?.tr || {}), ...sent };
  let trError;
  const changed = !prevCur || prevCur.name !== prod.name || prevCur.category !== prod.category;
  const missing = LANGS.some((l) => !prod.trLocked.includes(l) && !prod.tr[l]);
  if (body.autoTranslate !== false && (changed || missing || body.retranslate)) {
    const locked = body.retranslate === "all" ? [] : prod.trLocked;
    if (body.retranslate === "all") prod.trLocked = [];
    const r = await translateItems([{ id: prod.id, name: prod.name, category: prod.category }]);
    if (r.error) trError = r.error;
    else prod.tr = mergeTr(prod.tr, locked, r.map[prod.id]);
  }
  return { prod, trError };
}

export async function dupBarcode(tenant, barcode, selfId) {
  if (!barcode) return false;
  const ids = await redis.smembers(posKey.products(tenant));
  const list = ids.length ? await mgetByIds(ids, (id) => posKey.product(tenant, id)) : [];
  return list.some((x) => x.barcode === barcode && x.id !== selfId);
}

export default async function handler(req, res) {
  const ctx = await requirePos(req, res);
  if (!ctx) return;
  const { tenant } = ctx;

  if (req.method === "GET") {
    const ids = await redis.smembers(posKey.products(tenant));
    const list = await mgetByIds(ids, (id) => posKey.product(tenant, id));
    list.sort((a, b) => (a.order ?? a.seq) - (b.order ?? b.seq));
    return res.status(200).json({ ok: true, data: list });
  }

  if (req.method === "POST") {
    const b = req.body || {};
    const p = cleanProduct(b);
    if (!p.name) return res.status(400).json({ ok: false, error: "missing_name" });
    if (await dupBarcode(tenant, p.barcode, "")) return res.status(409).json({ ok: false, error: "dup_barcode" });
    const seq = await redis.incr(posKey.productSeq(tenant));
    let prod = { id: `p${seq}`, seq, ...p, imgV: 0, tr: {}, trLocked: [], createdAt: Date.now() };
    const x = await applyExtras(tenant, prod, b, null);
    await redis.set(posKey.product(tenant, prod.id), x.prod);
    await redis.sadd(posKey.products(tenant), prod.id);
    return res.status(200).json({ ok: true, data: x.prod, trError: x.trError });
  }

  return res.status(405).json({ ok: false, error: "method" });
}
