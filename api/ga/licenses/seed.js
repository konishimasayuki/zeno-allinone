import { redis } from "../../_lib/redis.js";
import { requireGa, gaKey2, todayJst } from "../_guard.js";
import { roster } from "../circulars/_lib.js";

const addDays = (iso, n) => new Date(new Date(iso + "T00:00:00Z").getTime() + n * 86400000).toISOString().slice(0, 10);

export default async function handler(req, res) {
  const ctx = await requireGa(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  if ((await redis.scard(gaKey2.licenses(tenant))) > 0) return res.status(409).json({ ok: false, error: "already_seeded" });
  const emps = await roster(tenant);
  if (!emps.length) return res.status(409).json({ ok: false, error: "no_employees" });
  const today = todayJst();
  // [資格名, 区分, 期限までの日数(nullは期限なし), 必須]
  const DATA = [["普通自動車運転免許", "免許", 12, true], ["普通自動車運転免許", "免許", 70, true], ["大型自動車運転免許", "免許", 240, true], ["フォークリフト運転技能講習", "資格", null, true],
    ["第一種衛生管理者", "資格", null, true], ["危険物取扱者（乙4）", "資格", null, false], ["防火管理者（講習）", "資格", -9, true], ["玉掛け技能講習", "資格", null, true],
    ["普通自動車運転免許", "免許", 400, true], ["第二種電気工事士", "資格", null, false], ["タクシー乗務員（二種免許）", "免許", 28, true], ["食品衛生責任者", "資格", 150, true]];
  let n = 0;
  for (const [name, category, d, required] of DATA) {
    const e = emps[n % emps.length]; n++;
    const l = { id: `lc${n}`, empId: e.id, empName: e.name, name, number: `${String(1000 + n * 137)}`, category, acquiredAt: addDays(today, -900 - n * 40), expiresAt: d === null ? "" : addDays(today, d), note: "", required, createdAt: Date.now() };
    await redis.set(gaKey2.license(tenant, l.id), l); await redis.sadd(gaKey2.licenses(tenant), l.id);
  }
  await redis.set(gaKey2.licenseSeq(tenant), n);
  return res.status(200).json({ ok: true, data: { created: n } });
}
