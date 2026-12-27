// api/pos/settings.js ── POSレジ設定：GET → 設定 / PUT {shopName, shopLogo, orderLayout, orderColor, methods, taxRound, discountRound, defaultMode, float, voidAdmin, voidNote}
import { redis } from "../_lib/redis.js";
import { requirePos, posKey } from "./_guard.js";
import { getPosSettings, cleanPosSettings } from "./_settings.js";

export default async function handler(req, res) {
  const ctx = await requirePos(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  const cur = await getPosSettings(tenant);
  if (req.method === "GET" && req.query.logo) { const { sendImage } = await import("./_img.js"); return sendImage(res, await redis.get(posKey.shopLogo(tenant))); }
  if (req.method === "GET") return res.status(200).json({ ok: true, data: cur });
  if (req.method === "PUT") {
    const b = req.body || {};
    const next = cleanPosSettings(b, cur);
    if (!next) return res.status(400).json({ ok: false, error: "invalid" });
    // お客様画面のロゴ：data URL（450KBまで）で登録、null で削除。本体は別キー、設定には版だけ持つ
    if (typeof b.shopLogo === "string") {
      if (!/^data:image\/(png|jpeg|webp);base64,/.test(b.shopLogo) || b.shopLogo.length > 450000) return res.status(400).json({ ok: false, error: "bad_logo" });
      await redis.set(posKey.shopLogo(tenant), b.shopLogo); next.shopLogoV = Date.now();
    } else if (b.shopLogo === null) { await redis.del(posKey.shopLogo(tenant)); next.shopLogoV = 0; }
    const raw = (await redis.get(posKey.setting(tenant))) || {};
    await redis.set(posKey.setting(tenant), { ...raw, ...next }); // 他の項目（レジ締めの記録など）は消さない
    return res.status(200).json({ ok: true, data: next });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
