// api/pos/reservations/index.js ── 予約台帳：一覧＋集計(GET ?date=) / 追加(POST)
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requirePos, posKey, jstDate } from "../_guard.js";

export const CHANNELS = ["電話", "Web", "Instagram", "LINE", "来店"];
export const PAYMENTS = ["店頭払い", "事前決済", "オンライン決済"];
export const STATUSES = ["予約", "来店", "キャンセル", "無断キャンセル"];
const ONLINE = ["Web", "Instagram", "LINE"];

export function clean(b, cur = {}) {
  const t = /^\d{2}:\d{2}$/.test(b.time || "") ? b.time : cur.time || "18:00";
  return {
    date: /^\d{4}-\d{2}-\d{2}$/.test(b.date || "") ? b.date : cur.date || jstDate(),
    time: t,
    name: String(b.name ?? cur.name ?? "").slice(0, 40),
    party: Math.max(1, Math.min(99, Math.round(Number(b.party ?? cur.party ?? 2)))),
    tableId: String(b.tableId ?? cur.tableId ?? ""),
    tableName: String(b.tableName ?? cur.tableName ?? "").slice(0, 20),
    channel: CHANNELS.includes(b.channel) ? b.channel : cur.channel || "電話",
    payment: PAYMENTS.includes(b.payment) ? b.payment : cur.payment || "店頭払い",
    amount: Math.max(0, Math.round(Number(b.amount ?? cur.amount ?? 0))),
    memo: String(b.memo ?? cur.memo ?? "").slice(0, 100),
    durationMin: Math.max(30, Math.min(360, Math.round(Number(b.durationMin ?? cur.durationMin ?? 90)))),
  };
}

export default async function handler(req, res) {
  const ctx = await requirePos(req, res);
  if (!ctx) return;
  const { tenant } = ctx;

  if (req.method === "GET") {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || "") ? req.query.date : jstDate();
    const ids = await redis.smembers(posKey.resvs(tenant));
    const all = ids.length ? await mgetByIds(ids, (id) => posKey.resv(tenant, id)) : [];
    all.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    const ym = date.slice(0, 7);
    const month = all.filter((r) => r.date.slice(0, 7) === ym);
    const day = all.filter((r) => r.date === date);
    const live = day.filter((r) => !["キャンセル", "無断キャンセル"].includes(r.status));
    const mLive = month.filter((r) => !["キャンセル", "無断キャンセル"].includes(r.status));
    const pre = day.filter((r) => r.payment !== "店頭払い" && !["キャンセル", "無断キャンセル"].includes(r.status));
    return res.status(200).json({ ok: true, data: {
      date, list: day, upcoming: all.filter((r) => r.date > date && r.status === "予約").slice(0, 20),
      kpi: {
        count: live.length, seats: live.reduce((a, r) => a + r.party, 0),
        webRate: mLive.length ? Math.round(mLive.filter((r) => ONLINE.includes(r.channel)).length / mLive.length * 100) : 0,
        noShow: month.filter((r) => r.status === "無断キャンセル").length,
        prepaidCount: pre.length, prepaidAmount: pre.reduce((a, r) => a + r.amount, 0),
      },
    } });
  }

  if (req.method === "POST") {
    const b = req.body || {};
    const r = clean(b);
    if (!r.name) return res.status(400).json({ ok: false, error: "missing_name" });
    const seq = await redis.incr(posKey.resvSeq(tenant));
    const rec = { id: `rv${seq}`, ...r, status: "予約", paid: false, createdAt: Date.now() };
    await redis.set(posKey.resv(tenant, rec.id), rec);
    await redis.sadd(posKey.resvs(tenant), rec.id);
    return res.status(200).json({ ok: true, data: rec });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
