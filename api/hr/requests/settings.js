// 申請フォームの設定：種別ごとの有効/無効と承認者の順番
import { redis } from "../../_lib/redis.js";
import { requireHr, reqKey } from "../_guard.js";
import { getTypes } from "./_lib.js";

export default async function handler(req, res) {
  const ctx = await requireHr(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method === "GET") return res.status(200).json({ ok: true, data: await getTypes(tenant) });
  if (req.method === "PUT") {
    const arr = Array.isArray((req.body || {}).types) ? req.body.types : null;
    if (!arr) return res.status(400).json({ ok: false, error: "bad_body" });
    const clean = arr.slice(0, 12).map((t) => ({ name: String(t.name || "").slice(0, 20), enabled: t.enabled !== false,
      chain: (Array.isArray(t.chain) ? t.chain : String(t.chain || "").split(/[→,、>]/)).map((x) => String(x).trim()).filter(Boolean).slice(0, 4) })).filter((t) => t.name && t.chain.length);
    if (!clean.length) return res.status(400).json({ ok: false, error: "empty" });
    await redis.set(reqKey.settings(tenant), clean);
    return res.status(200).json({ ok: true, data: clean });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
