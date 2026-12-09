// api/attendance/records.js ── 勤怠
//  GET  ?month=YYYY-MM[&all=1]   自分の月次（all=1 は管理者のみ・全員）
//  POST {action:"in"|"out"}       打刻（日本時間）
//  PUT  {date, in, out, breakMin, note[, userId]}  修正（自分の分。他人の分は管理者のみ）
import { redis } from "../_lib/redis.js";
import { mgetByIds } from "../_lib/core.js";
import { guard, jstDate, jstTime } from "../_lib/mod.js";

const requireAtt = guard("attendance");
export const attKey = {
  rec: (t, uid, d) => `zeno:${t}:att:rec:${uid}:${d}`,
  month: (t, ym) => `zeno:${t}:att:month:${ym}`,
};
const hhmm = (v) => (/^\d{2}:\d{2}$/.test(v || "") ? v : "");

async function save(t, rec) {
  await redis.set(attKey.rec(t, rec.userId, rec.date), rec);
  await redis.sadd(attKey.month(t, rec.date.slice(0, 7)), `${rec.userId}|${rec.date}`);
}

export default async function handler(req, res) {
  const ctx = await requireAtt(req, res);
  if (!ctx) return;
  const { me, tenant } = ctx;

  if (req.method === "GET") {
    const ym = /^\d{4}-\d{2}$/.test(req.query.month || "") ? req.query.month : jstDate().slice(0, 7);
    const all = req.query.all === "1" && me.canManageUsers;
    const members = await redis.smembers(attKey.month(tenant, ym));
    const wanted = members.filter((m) => all || m.startsWith(me.id + "|"));
    const list = await mgetByIds(wanted, (m) => { const [u, d] = m.split("|"); return attKey.rec(tenant, u, d); });
    list.sort((a, b) => a.date.localeCompare(b.date) || a.userId.localeCompare(b.userId));
    return res.status(200).json({ ok: true, month: ym, data: list, me: { id: me.id, name: me.name, admin: !!me.canManageUsers } });
  }

  if (req.method === "POST") {
    const date = jstDate();
    const cur = (await redis.get(attKey.rec(tenant, me.id, date))) || { userId: me.id, name: me.name, date, in: "", out: "", breakMin: 60, note: "" };
    const act = (req.body || {}).action;
    if (act === "in") { if (cur.in) return res.status(409).json({ ok: false, error: "already_in" }); cur.in = jstTime(); }
    else if (act === "out") { if (!cur.in) return res.status(409).json({ ok: false, error: "not_in" }); cur.out = jstTime(); }
    else return res.status(400).json({ ok: false, error: "bad_action" });
    await save(tenant, cur);
    return res.status(200).json({ ok: true, data: cur });
  }

  if (req.method === "PUT") {
    const b = req.body || {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date || "")) return res.status(400).json({ ok: false, error: "bad_date" });
    const uid = b.userId && b.userId !== me.id ? b.userId : me.id;
    if (uid !== me.id && !me.canManageUsers) return res.status(403).json({ ok: false, error: "forbidden" });
    const cur = (await redis.get(attKey.rec(tenant, uid, b.date))) || { userId: uid, name: b.name || me.name, date: b.date };
    cur.in = hhmm(b.in); cur.out = hhmm(b.out);
    cur.breakMin = Math.max(0, Math.min(480, Math.round(Number(b.breakMin) || 0)));
    cur.note = String(b.note || "").slice(0, 200);
    await save(tenant, cur);
    return res.status(200).json({ ok: true, data: cur });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
