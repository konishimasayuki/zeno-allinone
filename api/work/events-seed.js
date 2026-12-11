// デモ：今月の予定を数件入れる(POST)
import { redis } from "../_lib/redis.js";
import { guard, jstDate } from "../_lib/mod.js";
import { wk } from "./_lib.js";

const requireCal = guard("tasks");
const addDays = (d, n) => new Date(new Date(d + "T00:00:00Z").getTime() + n * 86400000).toISOString().slice(0, 10);
export default async function handler(req, res) {
  const ctx = await requireCal(req, res);
  if (!ctx) return;
  const { tenant, me } = ctx;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  if ((await redis.scard(wk.events(tenant))) > 0) return res.status(409).json({ ok: false, error: "already_seeded" });
  const t = jstDate();
  const rows = [
    [0, "09:30", "10:00", "朝礼・今日の共有", "", "全体", "blue", true], [0, "14:00", "15:00", "九州珈琲商会 打ち合わせ", "来客用ブース", "来月の仕入条件の確認", "amber", false],
    [1, "10:00", "11:00", "月次の経営会議", "会議室A", "", "purple", true], [2, "13:00", "14:30", "新メニュー試食会", "店舗", "", "green", true],
    [3, "15:00", "16:00", "税理士さん 定例", "オンライン", "", "blue", false], [5, "11:00", "12:00", "採用面接", "会議室B", "", "red", false],
    [7, "09:00", "10:00", "棚卸し（本店）", "本店", "", "green", true], [-2, "16:00", "17:00", "シフト調整の打ち合わせ", "", "", "blue", false],
  ];
  let n = 0;
  for (const [d, s, e, title, place, note, color, shared] of rows) {
    const seq = await redis.incr(wk.eventSeq(tenant));
    const ev = { id: `ev${seq}`, title, date: addDays(t, d), start: s, end: e, place, note, color, shared, attendees: [], createdBy: me.name, createdAt: Date.now() };
    await redis.set(wk.event(tenant, ev.id), ev); await redis.sadd(wk.events(tenant), ev.id); n++;
  }
  return res.status(200).json({ ok: true, data: { created: n } });
}
