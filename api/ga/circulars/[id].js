// 回覧の詳細(GET：本文と社員ごとの既読)・確認(PUT {action:"ack"})・リマインド(PUT {action:"remind"})・既読の代行(PUT {action:"mark", empId})・削除
import { redis } from "../../_lib/redis.js";
import { requireGa, gaKey2 } from "../_guard.js";
import { roster, targetsOf, myEmpId } from "./_lib.js";

export default async function handler(req, res) {
  const ctx = await requireGa(req, res);
  if (!ctx) return;
  const { tenant, me } = ctx;
  const c = await redis.get(gaKey2.circular(tenant, req.query.id));
  if (!c) return res.status(404).json({ ok: false, error: "not_found" });
  const emps = await roster(tenant);
  const mine = myEmpId(me, emps);
  c.reads = c.reads || {};

  if (req.method === "GET") {
    const t = targetsOf(c, emps);
    // 自分が対象なら、開いた時点で既読にする（確認必須でない場合）
    if (mine && !c.requireAck && t.some((e) => e.id === mine) && !c.reads[mine]) { c.reads[mine] = { at: Date.now(), by: me.name }; await redis.set(gaKey2.circular(tenant, c.id), c); }
    const recipients = me.canManageUsers ? t.map((e) => ({ empId: e.id, name: e.name, department: e.department, readAt: c.reads[e.id]?.at || 0 })) : [];
    return res.status(200).json({ ok: true, data: { ...c, reads: undefined, recipients, myEmpId: mine, meRead: !!mine && !!c.reads[mine] } });
  }
  if (req.method === "PUT") {
    const act = (req.body || {}).action;
    if (act === "ack") {
      if (!mine) return res.status(409).json({ ok: false, error: "no_employee" });
      c.reads[mine] = { at: Date.now(), by: me.name, ack: true };
    } else if (act === "mark" && me.canManageUsers) {
      const id = String((req.body || {}).empId || "");
      if (!emps.some((e) => e.id === id)) return res.status(400).json({ ok: false, error: "bad_emp" });
      c.reads[id] = { at: Date.now(), by: me.name, proxy: true };
    } else if (act === "remind" && me.canManageUsers) {
      c.remindedAt = Date.now();
    } else return res.status(400).json({ ok: false, error: "bad_action" });
    await redis.set(gaKey2.circular(tenant, c.id), c);
    return res.status(200).json({ ok: true });
  }
  if (req.method === "DELETE" && me.canManageUsers) {
    await redis.del(gaKey2.circular(tenant, c.id)); await redis.srem(gaKey2.circulars(tenant), c.id);
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
