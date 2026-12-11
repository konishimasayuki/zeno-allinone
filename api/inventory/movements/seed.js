// 入出庫の履歴は、商品マスタのデモ投入（入庫）とレジの販売から自動で作られるため、ここでは何もしない
import { requireInventory } from "../_guard.js";
export default async function handler(req, res) {
  const ctx = await requireInventory(req, res);
  if (!ctx) return;
  return res.status(200).json({ ok: true, data: { created: 0 } });
}
