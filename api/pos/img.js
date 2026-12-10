// api/pos/img.js ── スタッフ用：商品画像の取得 GET ?p=<商品ID>&v=<版>
import { redis } from "../_lib/redis.js";
import { requirePos, posKey } from "./_guard.js";
import { sendImage } from "./_img.js";

export default async function handler(req, res) {
  const ctx = await requirePos(req, res);
  if (!ctx) return;
  return sendImage(res, await redis.get(posKey.img(ctx.tenant, String(req.query.p || ""))));
}
