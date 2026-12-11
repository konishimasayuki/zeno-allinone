import { redis } from "../../_lib/redis.js";
import { requireGa, gaKey2, todayJst } from "../_guard.js";
import { roster } from "./_lib.js";

const addDays = (iso, n) => new Date(new Date(iso + "T00:00:00Z").getTime() + n * 86400000).toISOString().slice(0, 10);

export default async function handler(req, res) {
  const ctx = await requireGa(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  if ((await redis.scard(gaKey2.circulars(tenant))) > 0) return res.status(409).json({ ok: false, error: "already_seeded" });
  const emps = await roster(tenant);
  const today = todayJst();
  const DATA = [
    ["年末年始の休業のお知らせ", "12/29（月）〜1/4（日）は全社休業です。緊急の連絡は当番の携帯へお願いします。", [], true, addDays(today, 3), 0.7],
    ["情報セキュリティ研修の受講のお願い", "eラーニング「情報セキュリティ基礎」を今月末までに受講してください。", [], true, addDays(today, 18), 0.4],
    ["フォークリフト作業の安全ルール変更", "構内の速度制限と歩行者通路の見直しを行いました。添付ルールを確認してください。", ["製造部"], true, addDays(today, -2), 0.5],
    ["社員旅行アンケート", "来春の社員旅行の希望をお聞かせください。", [], false, "", 0.85],
  ];
  let n = 0;
  for (const [title, body, depts, requireAck, deadline, rate] of DATA) {
    n++;
    const reads = {};
    emps.filter((e) => !depts.length || depts.includes(e.department)).forEach((e, i) => { if ((i * 37 % 100) / 100 < rate) reads[e.id] = { at: Date.now() - i * 3600000, by: e.name, ack: requireAck }; });
    const c = { id: `cr${n}`, title, body, author: "デモ管理者", createdAt: Date.now() - (5 - n) * 86400000, depts, requireAck, deadline, reads };
    await redis.set(gaKey2.circular(tenant, c.id), c); await redis.sadd(gaKey2.circulars(tenant), c.id);
  }
  await redis.set(gaKey2.circularSeq(tenant), n);
  return res.status(200).json({ ok: true, data: { created: n } });
}
