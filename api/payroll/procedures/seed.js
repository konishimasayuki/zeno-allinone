// api/payroll/procedures/seed.js ── デモ：手続きのサンプル
import { redis } from "../../_lib/redis.js";
import { jstDate } from "../../_lib/mod.js";
import { requirePayroll, payKey } from "../_guard.js";
import { clean } from "./index.js";

const day = (n) => jstDate(Date.now() + n * 86400000);
export default async function handler(req, res) {
  const ctx = await requirePayroll(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  if ((await redis.scard(payKey.procs(tenant))) > 0) return res.status(409).json({ ok: false, error: "already_seeded" });
  const rows = [["健康保険・厚生年金 資格取得届", "原田 健", -4, "作成済み"], ["雇用保険 資格取得届", "原田 健", -10, "未着手"], ["被扶養者（異動）届", "田中 翔太", -9, "未着手"], ["雇用保険 資格喪失届", "山下 智", -3, "提出済み"], ["健康保険・厚生年金 資格喪失届", "山下 智", -8, "完了"], ["月額変更届", "吉田 真理", -1, "未着手"]];
  for (const [type, empName, off, status] of rows) {
    const seq = await redis.incr(payKey.procSeq(tenant));
    const p = clean({ type, empName, occurredAt: day(off), status }, { id: `pr${seq}`, status, createdAt: Date.now() });
    await redis.set(payKey.proc(tenant, p.id), p); await redis.sadd(payKey.procs(tenant), p.id);
  }
  return res.status(200).json({ ok: true, count: rows.length });
}
