// api/attendance/seed.js ── デモ用：今月の平日分の勤怠（社員5名＋ログイン中の本人）を投入
import { redis } from "../_lib/redis.js";
import { guard, jstDate, rnd, DEMO_STAFF } from "../_lib/mod.js";
import { attKey } from "./records.js";
import { hrRoster } from "../payroll/_guard.js";

const requireAtt = guard("attendance");
const pad = (n) => String(n).padStart(2, "0");
const toHM = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

export default async function handler(req, res) {
  const ctx = await requireAtt(req, res);
  if (!ctx) return;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const { me, tenant } = ctx;
  const today = jstDate();
  const ym = today.slice(0, 7);
  if ((await redis.scard(attKey.month(tenant, ym))) > 0) return res.status(409).json({ ok: false, error: "already_seeded" });

  // 人事台帳の社員（先頭6名）も入れる。給与計算の残業代・残業管理のデモ用
  const roster = (await hrRoster(tenant)).slice(0, 6).map((e) => ({ id: e.id, name: e.name }));
  const staff = [...DEMO_STAFF, { id: me.id, name: me.name }, ...roster];
  const heavy = DEMO_STAFF.length + 1; // 人事台帳の先頭の人は残業を多めに
  let n = 0;
  for (let d = 1; d <= Number(today.slice(8)); d++) {
    const date = `${ym}-${pad(d)}`;
    const dow = new Date(date + "T00:00:00Z").getUTCDay();
    if (dow === 0 || dow === 6) continue;
    for (let i = 0; i < staff.length; i++) {
      const r = rnd(d * 31 + i * 7);
      if (r < 0.04 && date !== today) continue; // たまに休み
      const inM = 8 * 60 + 40 + Math.floor(rnd(d + i) * 35);
      let outM = 17 * 60 + 30 + Math.floor(rnd(d * 3 + i) * 150);
      if (i === 2 && d % 4 === 0) outM += 90; // 残業多めの人
      if (i === heavy) outM = 19 * 60 + 40 + Math.floor(rnd(d + 5) * 90); // 残業がかなり多い人
      if (i === heavy + 1 && d % 2 === 0) outM += 60;
      const rec = { userId: staff[i].id, name: staff[i].name, date, in: toHM(inM), out: date === today ? "" : toHM(outM), breakMin: 60, note: "" };
      if (date === today && staff[i].id === me.id) rec.in = ""; // 本人の今日は未打刻（デモで打刻できるように）
      if (date === today && !rec.in) continue;
      await redis.set(attKey.rec(tenant, rec.userId, date), rec);
      await redis.sadd(attKey.month(tenant, ym), `${rec.userId}|${date}`);
      n++;
    }
  }
  return res.status(200).json({ ok: true, count: n });
}
