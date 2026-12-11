// api/payroll/procedures/index.js ── 社会保険・労働保険の手続き：一覧(GET) / 追加(POST)
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requirePayroll, payKey } from "../_guard.js";
import { jstDate } from "../../_lib/mod.js";

// 種類ごとの提出先と期限ルール（発生日からの日数／翌月○日）
export const TYPES = {
  "健康保険・厚生年金 資格取得届": { to: "年金事務所", days: 5 },
  "健康保険・厚生年金 資格喪失届": { to: "年金事務所", days: 5 },
  "被扶養者（異動）届": { to: "年金事務所", days: 5 },
  "雇用保険 資格取得届": { to: "ハローワーク", nextMonthDay: 10 },
  "雇用保険 資格喪失届": { to: "ハローワーク", days: 10 },
  "月額変更届": { to: "年金事務所", days: 10 },
  "賞与支払届": { to: "年金事務所", days: 5 },
  "算定基礎届": { to: "年金事務所", fixed: "07-10" },
  "労働保険 年度更新": { to: "労働基準監督署", fixed: "07-10" },
};
export function dueOf(type, occurredAt) {
  const r = TYPES[type]; if (!r || !/^\d{4}-\d{2}-\d{2}$/.test(occurredAt || "")) return "";
  const d = new Date(occurredAt + "T00:00:00Z");
  if (r.days) { d.setUTCDate(d.getUTCDate() + r.days); return d.toISOString().slice(0, 10); }
  if (r.nextMonthDay) return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, r.nextMonthDay)).toISOString().slice(0, 10);
  return `${d.getUTCFullYear()}-${r.fixed}`;
}
export function clean(b, cur = {}) {
  const o = { ...cur };
  if (b.type !== undefined && TYPES[b.type]) { o.type = b.type; o.to = TYPES[b.type].to; }
  if (b.empName !== undefined) o.empName = String(b.empName).slice(0, 40);
  if (b.occurredAt !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(b.occurredAt)) o.occurredAt = b.occurredAt;
  if ((b.type !== undefined || b.occurredAt !== undefined) && o.type && o.occurredAt) o.dueDate = dueOf(o.type, o.occurredAt);
  if (b.dueDate !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(b.dueDate)) o.dueDate = b.dueDate;
  if (b.status !== undefined && ["未着手", "作成済み", "提出済み", "完了"].includes(b.status)) o.status = b.status;
  if (b.note !== undefined) o.note = String(b.note).slice(0, 200);
  return o;
}
// 画面用の表示状態
export function view(p, today) {
  if (p.status === "完了") return "完了";
  if (p.status === "提出済み") return "審査待ち";
  if (p.dueDate && p.dueDate < today) return "期限超過";
  const d = (new Date(p.dueDate) - new Date(today)) / 86400000;
  if (p.dueDate && d <= 3) return "今日まで/期限間近";
  return p.status;
}

export default async function handler(req, res) {
  const ctx = await requirePayroll(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method === "GET") {
    const ids = await redis.smembers(payKey.procs(tenant));
    const list = ids.length ? await mgetByIds(ids, (id) => payKey.proc(tenant, id)) : [];
    const today = jstDate();
    list.sort((a, b) => (a.dueDate || "9").localeCompare(b.dueDate || "9"));
    return res.status(200).json({ ok: true, data: { today, types: Object.keys(TYPES), list: list.map((p) => ({ ...p, view: view(p, today) })) } });
  }
  if (req.method === "POST") {
    const b = req.body || {};
    if (!TYPES[b.type] || !b.empName || !b.occurredAt) return res.status(400).json({ ok: false, error: "missing" });
    const seq = await redis.incr(payKey.procSeq(tenant));
    const p = clean(b, { id: `pr${seq}`, status: "未着手", createdAt: Date.now() });
    await redis.set(payKey.proc(tenant, p.id), p); await redis.sadd(payKey.procs(tenant), p.id);
    return res.status(200).json({ ok: true, data: p });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
