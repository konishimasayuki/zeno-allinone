// シフトの自動作成と集計（ルールベース）
export const TIMES = { 日: [9, 18], 早: [7, 16], 遅: [13, 22] };
const WORK = (c) => !!TIMES[c];
export const HOURS = { 日: 8, 早: 8, 遅: 8 };

export function dowOf(ym, d) { return new Date(`${ym}-${String(d).padStart(2, "0")}T00:00:00Z`).getUTCDay(); }
export function dim(ym) { const [y, m] = ym.split("-").map(Number); return new Date(y, m, 0).getDate(); }

export function defaultNeed(count) { return Math.max(2, Math.round(count * 0.55)); }

// 勤務者数（日別）
export function headcount(assignments, empIds, days) {
  const out = {};
  for (let d = 1; d <= days; d++) out[d] = empIds.filter((id) => WORK((assignments[id] || {})[d])).length;
  return out;
}

// 自動作成：2日/週の休みを基本に、希望休と有給を守り、必要人数に足りない日は休みを出勤へ振り替える
export function autoAssign({ ym, emps, board, need, overwrite }) {
  const days = dim(ym);
  const assignments = { ...board.assignments };
  const hopes = board.hopes || {};
  const ids = emps.map((e) => e.id);
  const keep = (id, d) => !overwrite && (assignments[id] || {})[d];
  emps.forEach((e, idx) => {
    const row = { ...(assignments[e.id] || {}) };
    const off = [idx % 7, (idx + 3) % 7];
    for (let d = 1; d <= days; d++) {
      if (keep(e.id, d)) continue;
      if (row[d] === "有") continue;
      if ((hopes[e.id] || []).includes(d)) { row[d] = "休"; continue; }
      const dow = dowOf(ym, d);
      if (off.includes(dow)) { row[d] = "休"; continue; }
      const wk = Math.floor((d + dowOf(ym, 1)) / 7);
      row[d] = ["日", "日", "早", "遅"][(idx + wk + d) % 4];
    }
    assignments[e.id] = row;
  });
  // 不足日の補充
  for (let d = 1; d <= days; d++) {
    let cnt = ids.filter((id) => WORK(assignments[id][d])).length;
    if (cnt >= need) continue;
    const cand = emps.filter((e) => assignments[e.id][d] === "休" && !(hopes[e.id] || []).includes(d))
      .map((e) => ({ id: e.id, w: Array.from({ length: 7 }, (_, k) => d - 3 + k).filter((x) => x >= 1 && x <= days && WORK(assignments[e.id][x])).length }))
      .sort((a, b) => a.w - b.w);
    for (const c of cand) { if (cnt >= need) break; assignments[c.id][d] = "日"; cnt++; }
  }
  return assignments;
}

export function hourly(e, rates) {
  if (rates && rates[e.id]) return rates[e.id];
  return e.employmentType === "パート" ? 1100 : e.employmentType === "契約社員" ? 1400 : 1700;
}

export function kpis({ ym, emps, board, need, rates }) {
  const days = dim(ym), ids = emps.map((e) => e.id), a = board.assignments || {};
  const hc = headcount(a, ids, days);
  const filled = Object.values(hc).filter((v) => v >= need).length;
  const shortDays = Object.entries(hc).filter(([, v]) => v < need).map(([d, v]) => ({ day: Number(d), short: need - v }));
  let cost = 0, hours = 0;
  for (const e of emps) for (let d = 1; d <= days; d++) { const h = HOURS[(a[e.id] || {})[d]] || 0; hours += h; cost += h * hourly(e, rates); }
  const hopes = board.hopes || {};
  let hopeTotal = 0, hopeHit = 0;
  for (const e of emps) for (const d of hopes[e.id] || []) { hopeTotal++; const c = (a[e.id] || {})[d]; if (c === "休" || c === "有") hopeHit++; }
  const submitted = board.hopeSubmitted || {};
  return { need, coverage: days ? Math.round(filled / days * 100) : 0, shortDays, laborCost: Math.round(cost), hours, hopeRate: hopeTotal ? Math.round(hopeHit / hopeTotal * 100) : 100, noHope: emps.filter((e) => !submitted[e.id]).length, headcount: hc };
}
