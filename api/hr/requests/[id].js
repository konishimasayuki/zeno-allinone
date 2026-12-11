// api/hr/requests/[id].js ── 承認(PUT {action:"approve"|"reject"})。承認者の順番(chain)に沿って1段ずつ進む
import { redis } from "../../_lib/redis.js";
import { requireHr, reqKey, todayJst } from "../_guard.js";
import { applyLeaveToShift } from "./_lib.js";

export default async function handler(req, res) {
  const ctx = await requireHr(req, res);
  if (!ctx) return;
  const { tenant, me } = ctx;
  const cur = await redis.get(reqKey.one(tenant, req.query.id));
  if (!cur) return res.status(404).json({ ok: false, error: "not_found" });
  if (req.method === "GET") return res.status(200).json({ ok: true, data: cur });
  if (req.method !== "PUT") return res.status(405).json({ ok: false, error: "method" });
  if (cur.status !== "承認待ち") return res.status(409).json({ ok: false, error: "already_done" });

  const act = (req.body || {}).action;
  const at = todayJst();
  if (act === "approve") {
    cur.history.push({ by: cur.chain[cur.step], user: me.name, action: "承認", at });
    cur.step += 1;
    if (cur.step >= cur.chain.length) { cur.status = "承認済み"; await applyLeaveToShift(tenant, cur); }
  } else if (act === "reject") {
    cur.history.push({ by: cur.chain[cur.step], user: me.name, action: "却下", at, comment: String((req.body || {}).comment || "").slice(0, 100) });
    cur.status = "却下";
  } else return res.status(400).json({ ok: false, error: "bad_action" });
  await redis.set(reqKey.one(tenant, cur.id), cur);
  return res.status(200).json({ ok: true, data: cur });
}
