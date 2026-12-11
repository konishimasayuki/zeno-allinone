// api/hr/shift/index.js
//  GET ?ym=YYYY-MM[&location=] → シフト表＋集計(KPI)・希望休・公開状態
//  POST {ym, empId, day, code}                → 1セル更新
//  POST {action:"auto", ym, location?, overwrite?} → AIで自動作成
//  POST {action:"hope", ym, empId, days:[..]} → 希望休の登録
//  POST {action:"publish", ym, published}      → 公開 / 公開取り消し
//  POST {action:"need", ym, need}              → 必要人数
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requireHr, hrKey } from "../_guard.js";
import { autoAssign, kpis, defaultNeed, dim, dowOf } from "./_calc.js";

const DEFAULT_CODES = [
  { code: "日", label: "日勤", time: "9:00-18:00", color: "#1657B0" },
  { code: "早", label: "早番", time: "7:00-16:00", color: "#0B6E52" },
  { code: "遅", label: "遅番", time: "13:00-22:00", color: "#9A5A0B" },
  { code: "休", label: "休み", time: "", color: "#8a94a5" },
  { code: "有", label: "有給", time: "", color: "#6A34A0" },
];

async function staff(tenant, location) {
  const ids = await redis.smembers(hrKey.employees(tenant));
  const all = ids.length ? await mgetByIds(ids, (id) => hrKey.employee(tenant, id)) : [];
  all.sort((a, b) => a.code.localeCompare(b.code));
  const emps = all.filter((e) => e.status === "在籍");
  const locations = [...new Set(emps.map((e) => e.location).filter(Boolean))];
  return { emps: location && location !== "all" ? emps.filter((e) => e.location === location) : emps, locations };
}
async function rateMap(tenant, emps) {
  const out = {};
  for (const e of emps) { const s = await redis.get(`zeno:${tenant}:payroll:setting:${e.id}`); if (s && s.base) out[e.id] = Math.round(s.base / 173.3); }
  return out;
}
const memo = (k, ym, emps, board) => {
  const lines = [];
  if (k.shortDays.length) {
    const worst = [...k.shortDays].sort((a, b) => b.short - a.short)[0];
    lines.push(`${worst.day}日（${"日月火水木金土"[dowOf(ym, worst.day)]}）が最も不足しています（あと${worst.short}人）。休みの人を日勤に振り替えるか、「AIで作成」で再作成してください。`);
  } else lines.push("全日、必要人数を満たしています。");
  if (k.noHope > 0) lines.push(`希望休が未提出の人が${k.noHope}名います。「希望を集める」から入力できます。`);
  if (k.hopeRate < 100) lines.push(`希望休の反映率は${k.hopeRate}%です。希望が重なった日は人数を優先しています。`);
  return lines;
};

export default async function handler(req, res) {
  const ctx = await requireHr(req, res);
  if (!ctx) return;
  const { tenant } = ctx;

  if (req.method === "GET") {
    const ym = req.query.ym;
    if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return res.status(400).json({ ok: false, error: "bad_ym" });
    const { emps, locations } = await staff(tenant, req.query.location);
    const codes = (await redis.get(hrKey.shiftCodes(tenant))) || DEFAULT_CODES;
    const board = (await redis.get(hrKey.shiftBoard(tenant, ym))) || { ym, assignments: {} };
    const need = (board.need && board.need[req.query.location || "all"]) || defaultNeed(emps.length);
    const k = kpis({ ym, emps, board, need, rates: await rateMap(tenant, emps) });
    return res.status(200).json({ ok: true, data: { ym, days: dim(ym), codes, assignments: board.assignments || {}, hopes: board.hopes || {}, published: !!board.published, locations, kpi: k, memo: memo(k, ym, emps, board) } });
  }

  if (req.method === "POST") {
    const b = req.body || {};
    const { ym } = b;
    if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return res.status(400).json({ ok: false, error: "bad_ym" });
    const board = (await redis.get(hrKey.shiftBoard(tenant, ym))) || { ym, assignments: {} };
    const save = async () => { board.updatedAt = Date.now(); await redis.set(hrKey.shiftBoard(tenant, ym), board); await redis.sadd(hrKey.shiftBoards(tenant), ym); };

    if (b.action === "auto") {
      const { emps } = await staff(tenant, b.location);
      const need = Number(b.need) > 0 ? Number(b.need) : (board.need && board.need[b.location || "all"]) || defaultNeed(emps.length);
      board.assignments = autoAssign({ ym, emps, board, need, overwrite: !!b.overwrite });
      board.published = false;
      await save();
      return res.status(200).json({ ok: true, data: { count: emps.length, need } });
    }
    if (b.action === "hope") {
      if (!b.empId) return res.status(400).json({ ok: false, error: "missing" });
      board.hopes = board.hopes || {}; board.hopeSubmitted = board.hopeSubmitted || {};
      board.hopes[b.empId] = [...new Set((Array.isArray(b.days) ? b.days : []).map(Number).filter((d) => d >= 1 && d <= 31))].sort((x, y) => x - y);
      board.hopeSubmitted[b.empId] = true;
      await save();
      return res.status(200).json({ ok: true, data: board.hopes[b.empId] });
    }
    if (b.action === "publish") { board.published = b.published !== false; await save(); return res.status(200).json({ ok: true, data: { published: board.published } }); }
    if (b.action === "need") {
      board.need = board.need || {}; board.need[b.location || "all"] = Math.max(1, Math.min(200, Number(b.need) || 1));
      await save();
      return res.status(200).json({ ok: true });
    }

    const { empId, day, code } = b;
    if (!empId || !day) return res.status(400).json({ ok: false, error: "missing" });
    board.assignments[empId] = board.assignments[empId] || {};
    if (code) board.assignments[empId][day] = code; else delete board.assignments[empId][day];
    board.published = false;
    await save();
    return res.status(200).json({ ok: true, data: board.assignments[empId] });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
