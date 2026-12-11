// api/accounting/bank/[id].js ── 明細の照合：POST {action:"confirm"} 確定 / {action:"unmatch"} 解除 / DELETE
import { redis } from "../../_lib/redis.js";
import { requireAccounting, acctKey } from "../_guard.js";
import { applyMatch } from "./_match.js";

export default async function handler(req, res) {
  const ctx = await requireAccounting(req, res);
  if (!ctx) return;
  const { tenant, me } = ctx;
  const tx = await redis.get(acctKey.btx(tenant, req.query.id));
  if (!tx) return res.status(404).json({ ok: false, error: "not_found" });

  if (req.method === "POST") {
    const a = (req.body || {}).action;
    if (a === "confirm") {
      if (!tx.ref) return res.status(400).json({ ok: false, error: "no_candidate" });
      if (!tx.applied) { await applyMatch(tenant, tx, tx.ref, me.name); tx.applied = true; }
      tx.status = "照合済み";
    } else if (a === "unmatch") {
      tx.status = "未照合"; tx.ref = null; tx.applied = false;
    } else return res.status(400).json({ ok: false, error: "bad_action" });
    await redis.set(acctKey.btx(tenant, tx.id), tx);
    return res.status(200).json({ ok: true, data: tx });
  }
  if (req.method === "DELETE") {
    await redis.del(acctKey.btx(tenant, tx.id));
    await redis.srem(acctKey.btxs(tenant), tx.id);
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
