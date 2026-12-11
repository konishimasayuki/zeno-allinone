// api/ga/licenses/index.js ── 資格・免許の期限：一覧＋集計(GET) / 登録(POST)
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requireGa, gaKey2, todayJst } from "../_guard.js";

export const dayDiff = (a, b) => Math.round((new Date(a + "T00:00:00Z") - new Date(b + "T00:00:00Z")) / 86400000);
export const view = (l, today) => {
  if (!l.expiresAt) return { state: "期限なし", days: null };
  const d = dayDiff(l.expiresAt, today);
  return { state: d < 0 ? "期限切れ" : d <= 30 ? "30日以内" : d <= 90 ? "90日以内" : "有効", days: d };
};
export function clean(b, cur = {}) {
  const dt = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : "");
  return {
    empId: String(b.empId ?? cur.empId ?? ""), empName: String(b.empName ?? cur.empName ?? "").slice(0, 40),
    name: String(b.name ?? cur.name ?? "").slice(0, 60), number: String(b.number ?? cur.number ?? "").slice(0, 40),
    category: String(b.category ?? cur.category ?? "資格").slice(0, 20),
    acquiredAt: dt(b.acquiredAt ?? cur.acquiredAt), expiresAt: dt(b.expiresAt ?? cur.expiresAt),
    note: String(b.note ?? cur.note ?? "").slice(0, 100), required: !!(b.required ?? cur.required),
  };
}

export default async function handler(req, res) {
  const ctx = await requireGa(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method === "GET") {
    const ids = await redis.smembers(gaKey2.licenses(tenant));
    const today = todayJst();
    const list = (ids.length ? await mgetByIds(ids, (id) => gaKey2.license(tenant, id)) : []).map((l) => ({ ...l, ...view(l, today) }));
    list.sort((a, b) => (a.days ?? 99999) - (b.days ?? 99999));
    const cnt = (s) => list.filter((l) => l.state === s).length;
    return res.status(200).json({ ok: true, data: { list, today, kpi: { total: list.length, expired: cnt("期限切れ"), d30: cnt("30日以内"), d90: cnt("90日以内"), people: new Set(list.map((l) => l.empId || l.empName)).size } } });
  }
  if (req.method === "POST") {
    const l = clean(req.body || {});
    if (!l.name || !l.empName) return res.status(400).json({ ok: false, error: "missing" });
    const seq = await redis.incr(gaKey2.licenseSeq(tenant));
    const rec = { id: `lc${seq}`, ...l, createdAt: Date.now() };
    await redis.set(gaKey2.license(tenant, rec.id), rec); await redis.sadd(gaKey2.licenses(tenant), rec.id);
    return res.status(200).json({ ok: true, data: rec });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
