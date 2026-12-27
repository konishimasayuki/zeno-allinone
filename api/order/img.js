// api/order/img.js ── お客様向け：商品画像の取得 GET ?token=<QRトークン>&p=<商品ID>&v=<版>
import { redis } from "../_lib/redis.js";
import { posKey, tokenKey } from "../pos/_guard.js";
import { sendImage } from "../pos/_img.js";

export default async function handler(req, res) {
  const token = String(req.query.token || "");
  const link = token.length >= 8 && token.length <= 40 ? await redis.get(tokenKey(token)) : null;
  if (!link) return res.status(404).end();
  if (req.query.p === "_logo") return sendImage(res, await redis.get(posKey.shopLogo(link.tenant)));
  const prod = await redis.get(posKey.product(link.tenant, String(req.query.p || "")));
  if (!prod || prod.active === false) return res.status(404).end();
  return sendImage(res, await redis.get(posKey.img(link.tenant, prod.id)));
}
