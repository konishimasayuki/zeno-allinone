// api/hr/requests/index.js ── 休暇・各種申請：一覧(GET ?status=) / 申請(POST)
import { redis } from "../../_lib/redis.js";
import { requireHr, reqKey, todayJst } from "../_guard.js";
import { allRequests, getTypes, countDays } from "./_lib.js";

export default async function handler(req, res) {
  const ctx = await requireHr(req, res);
  if (!ctx) return;
  const { tenant } = ctx;

  if (req.method === "GET") {
    const types = await getTypes(tenant);
    let list = await allRequests(tenant);
    const st = req.query.status;
    if (st && st !== "all") list = list.filter((r) => r.status === st);
    if (req.query.type) list = list.filter((r) => r.type === req.query.type);
    return res.status(200).json({ ok: true, data: { list, types, pending: (await allRequests(tenant)).filter((r) => r.status === "承認待ち").length } });
  }

  if (req.method === "POST") {
    const b = req.body || {};
    const types = await getTypes(tenant);
    const t = types.find((x) => x.name === b.type && x.enabled);
    if (!t) return res.status(400).json({ ok: false, error: "bad_type" });
    if (!b.empName) return res.status(400).json({ ok: false, error: "missing_emp" });
    const seq = await redis.incr(reqKey.seq(tenant));
    const id = `rq${seq}`;
    const days = t.name === "有給休暇" || t.name === "特別休暇" ? (Number(b.days) > 0 ? Number(b.days) : countDays(b.from, b.to)) : 0;
    const r = { id, type: t.name, empId: b.empId || "", empName: String(b.empName).slice(0, 40), filedAt: todayJst(), from: b.from || "", to: b.to || b.from || "",
      days, detail: String(b.detail || "").slice(0, 200), chain: t.chain, step: 0, status: "承認待ち", history: [], createdAt: Date.now() };
    await redis.set(reqKey.one(tenant, id), r);
    await redis.sadd(reqKey.all(tenant), id);
    return res.status(200).json({ ok: true, data: r });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
