// api/sales/deals/[id].js ── 商談：取得/更新/削除
import { redis } from "../../_lib/redis.js";
import { requireSales, salesKey, normPhase, PHASES, PHASE_PROB } from "../_guard.js";

const FIELDS = ["title","customerId","customerName","phase","amount","probability","owner","expectedDate","nextAction","note","lostReason"];
const NUM = ["amount","probability"];

export default async function handler(req, res) {
  const ctx = await requireSales(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  const { id } = req.query;
  const cur = await redis.get(salesKey.deal(tenant, id));
  if (!cur) return res.status(404).json({ ok: false, error: "not_found" });

  cur.phase = normPhase(cur.phase);
  if (req.method === "GET") return res.status(200).json({ ok: true, data: cur });
  if (req.method === "PUT") {
    const body = req.body || {};
    for (const f of FIELDS) if (body[f] !== undefined) cur[f] = NUM.includes(f) ? (Number(body[f]) || 0) : body[f];
    if (body.phase !== undefined) {
      if (!PHASES.includes(body.phase)) return res.status(400).json({ ok: false, error: "bad_phase" });
      if (body.probability === undefined) cur.probability = PHASE_PROB[body.phase];
    }
    // 関係者・次の予定・ファイル（配列）
    if (Array.isArray(body.contacts)) cur.contacts = body.contacts.slice(0, 20).map((c) => ({ name: String(c.name || "").slice(0, 40), role: String(c.role || "").slice(0, 20), title: String(c.title || "").slice(0, 30) }));
    if (Array.isArray(body.events)) cur.events = body.events.slice(0, 30).map((e) => ({ date: String(e.date || "").slice(0, 16), text: String(e.text || "").slice(0, 80), kind: String(e.kind || "").slice(0, 10) }));
    if (Array.isArray(body.files)) cur.files = body.files.slice(0, 5).filter((f) => f.name && String(f.data || "").length < 340000).map((f) => ({ name: String(f.name).slice(0, 80), type: String(f.type || "").slice(0, 60), size: Number(f.size) || 0, data: String(f.data || "") }));
    cur.updatedAt = Date.now();
    await redis.set(salesKey.deal(tenant, id), cur);
    return res.status(200).json({ ok: true, data: cur });
  }
  if (req.method === "DELETE") {
    await redis.del(salesKey.deal(tenant, id));
    await redis.srem(salesKey.deals(tenant), id);
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
