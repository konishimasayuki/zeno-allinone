// api/payroll/ledger.js ── 賃金台帳（年間・社員別）
//  GET ?year=YYYY → その年に「支給日」があった給与（毎月）と賞与を社員ごとにまとめる
import { redis } from "../_lib/redis.js";
import { mgetByIds } from "../_lib/core.js";
import { requirePayroll, payKey } from "./_guard.js";
import { PAYCFG_DEFAULTS, payDateOf } from "./_paydate.js";

export default async function handler(req, res) {
  const ctx = await requirePayroll(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "method" });
  const year = String(req.query.year || "");
  if (!/^\d{4}$/.test(year)) return res.status(400).json({ ok: false, error: "bad_year" });

  const cfg = { ...PAYCFG_DEFAULTS, ...((await redis.get(payKey.payCfg(tenant))) || {}) };
  const runs = await redis.smembers(payKey.payRuns(tenant));
  // 支給日がその年になる対象月のみ（翌月払いなら、前年12月分〜当年11月分）
  const targets = runs.filter((ym) => payDateOf(ym, cfg).startsWith(`${year}-`)).sort();

  const per = {};
  const ensure = (s) => (per[s.empId] = per[s.empId] || { empId: s.empId, code: s.code, name: s.name, department: s.department, items: [] });

  const slipLists = await Promise.all(targets.map(async (ym) => {
    const ids = await redis.smembers(payKey.payMembers(tenant, ym));
    return ids.length ? mgetByIds(ids, (id) => payKey.payslip(tenant, ym, id)) : [];
  }));
  slipLists.forEach((list, i) => {
    for (const s of list) ensure(s).items.push({ kind: "salary", ym: targets[i], payDate: payDateOf(targets[i], cfg), label: "給与", calc: s.calc });
  });

  const bids = await redis.smembers(payKey.bonusRuns(tenant));
  const bruns = bids.length ? await mgetByIds(bids, (id) => payKey.bonusRun(tenant, id)) : [];
  const yearBonus = bruns.filter((b) => ((b.payDate || b.ym || "").slice(0, 4)) === year);
  for (const b of yearBonus) {
    const ids = await redis.smembers(payKey.bonusMembers(tenant, b.bid));
    const rows = ids.length ? await mgetByIds(ids, (id) => payKey.bonus(tenant, b.bid, id)) : [];
    for (const r of rows) ensure(r).items.push({ kind: "bonus", ym: b.ym || "", payDate: b.payDate || (b.ym ? `${b.ym}-01` : ""), undatedDay: !b.payDate, label: b.label || "賞与", calc: r.calc });
  }

  // 1月〜12月支給の枠（その月の明細が無くても、いつ支給かを決めて空の枠を作る）
  for (const e of Object.values(per)) {
    for (let m = 1; m <= 12; m++) {
      const ym = cfg.payMonth === "next" ? (m === 1 ? `${Number(year) - 1}-12` : `${year}-${String(m - 1).padStart(2, "0")}`) : `${year}-${String(m).padStart(2, "0")}`;
      if (!e.items.some((i) => i.kind === "salary" && i.ym === ym)) e.items.push({ kind: "salary", ym, payDate: payDateOf(ym, cfg), label: "給与", calc: null, empty: true });
    }
  }
  const emps = Object.values(per).sort((a, b) => (a.code || "").localeCompare(b.code || ""));
  for (const e of emps) e.items.sort((a, b) => (a.payDate || "").localeCompare(b.payDate || "") || (a.kind === "bonus" ? 1 : -1));

  // 賞与のある年をプルダウンに出すための年候補
  const years = new Set();
  runs.forEach((ym) => years.add(payDateOf(ym, cfg).slice(0, 4)));
  bruns.forEach((b) => years.add((b.payDate || b.ym || "").slice(0, 4)));
  years.delete("");
  return res.status(200).json({ ok: true, data: { year, cfg, employees: emps, years: [...years].sort().reverse() } });
}
