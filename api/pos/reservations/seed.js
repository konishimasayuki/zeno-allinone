import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requirePos, posKey, jstDate } from "../_guard.js";

const addDays = (iso, n) => new Date(new Date(iso + "T00:00:00Z").getTime() + n * 86400000).toISOString().slice(0, 10);

export default async function handler(req, res) {
  const ctx = await requirePos(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  if ((await redis.scard(posKey.resvs(tenant))) > 0) return res.status(409).json({ ok: false, error: "already_seeded" });
  const tids = await redis.smembers(posKey.tables(tenant));
  const tables = (tids.length ? await mgetByIds(tids, (id) => posKey.table(tenant, id)) : []).sort((a, b) => a.seq - b.seq);
  const today = jstDate();
  const T = (i) => tables[i % Math.max(1, tables.length)] || { id: "", name: "" };
  // [日の差, 時刻, 名前, 人数, 席, 経路, 支払, 金額, 状態, メモ]
  const rows = [
    [0, "12:00", "吉川 様", 4, 0, "Web", "事前決済", 6000, "予約", "誕生日プレート"],
    [0, "13:00", "藤田 様", 2, 1, "電話", "店頭払い", 0, "予約", "ケーキ受取"],
    [0, "15:30", "松田 様", 3, 2, "Instagram", "店頭払い", 0, "予約", ""],
    [0, "18:00", "宮崎 様", 8, 3, "Web", "オンライン決済", 24000, "予約", "貸切・コース"],
    [0, "19:00", "中川 様", 2, 4, "LINE", "店頭払い", 0, "予約", ""],
    [1, "12:30", "小野 様", 5, 0, "Web", "事前決済", 7500, "予約", ""],
    [1, "18:30", "石井 様", 6, 1, "電話", "店頭払い", 0, "予約", "アレルギー（そば）"],
    [2, "19:00", "清水 様", 4, 2, "Web", "オンライン決済", 12000, "予約", ""],
    [-1, "18:00", "村上 様", 3, 0, "Web", "店頭払い", 0, "無断キャンセル", ""],
    [-2, "12:00", "森田 様", 2, 1, "電話", "店頭払い", 0, "来店", ""],
    [-3, "19:00", "山口 様", 6, 2, "Instagram", "事前決済", 9000, "来店", ""],
    [-5, "13:00", "原 様", 2, 3, "LINE", "店頭払い", 0, "キャンセル", ""],
  ];
  let n = 0;
  for (const [d, time, name, party, ti, channel, payment, amount, status, memo] of rows) {
    n++;
    const paid = payment !== "店頭払い" && status !== "キャンセル";
    const rec = { id: `rv${n}`, date: addDays(today, d), time, name, party, tableId: T(ti).id, tableName: T(ti).name, channel, payment, amount, memo, durationMin: party >= 6 ? 120 : 90,
      status, paid: paid && (d <= 0 || n % 2 === 0), createdAt: Date.now() - n * 1000 };
    await redis.set(posKey.resv(tenant, rec.id), rec); await redis.sadd(posKey.resvs(tenant), rec.id);
  }
  await redis.set(posKey.resvSeq(tenant), n);
  return res.status(200).json({ ok: true, data: { created: n } });
}
