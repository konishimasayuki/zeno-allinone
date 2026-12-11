// api/core/dashboard.js ── ホーム（ダッシュボード）用の集計。ログイン中の人が使えるモジュールの分だけ返す。
//  GET：{ kpis[], trend{labels,values}|null, tips[], schedule[], tasks[], notices[] }
import { redis } from "../_lib/redis.js";
import { getCurrentUser, mgetByIds } from "../_lib/core.js";
import { jstDate } from "../_lib/mod.js";

const ymOf = (d) => d.slice(0, 7);
const addMonths = (ym, n) => { const [y, m] = ym.split("-").map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const list = async (setKey, keyFn) => { const ids = await redis.smembers(setKey); return ids.length ? mgetByIds(ids, keyFn) : []; };
const safe = async (fn, dflt) => { try { return await fn(); } catch { return dflt; } };
const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "method" });
  const me = await getCurrentUser(req);
  if (!me || me.scope !== "company") return res.status(403).json({ ok: false, error: "forbidden" });
  const t = me.company, has = (m) => me.effectiveModules.includes(m);
  const today = jstDate(), ym = ymOf(today);
  const months = Array.from({ length: 6 }, (_, i) => addMonths(ym, i - 5));
  const out = { kpis: [], trend: null, tips: [], schedule: [], tasks: [], notices: [] };

  // 使うデータは最初に全部いっせいに取りに行く（順番に待たない）。下の各ブロックは結果を受け取って集計するだけ
  const go = (fn) => { const p = fn(); p.catch(() => {}); return p; };
  const pre = {
    quote: has("quote") ? go(() => list(`zeno:${t}:quote:docs`, (id) => `zeno:${t}:quote:doc:${id}`)) : null,
    pos: has("pos") ? go(async () => {
      const [v, ids] = await Promise.all([Promise.all(months.map((m) => redis.get(`zeno:${t}:pos:sum:${m}`))), redis.smembers(`zeno:${t}:pos:sales:${today}`)]);
      const ss = ids.length ? await mgetByIds(ids, (id) => `zeno:${t}:pos:sale:${id}`) : [];
      return { v, ss };
    }) : null,
    inventory: has("inventory") ? go(() => list(`zeno:${t}:inventory:items`, (id) => `zeno:${t}:inventory:item:${id}`)) : null,
    expenses: has("accounting") ? go(() => list(`zeno:${t}:accounting:expenses`, (id) => `zeno:${t}:accounting:expense:${id}`)) : null,
    cf: has("accounting") ? go(() => list(`zeno:${t}:accounting:cfentries`, (id) => `zeno:${t}:accounting:cf:${id}`)) : null,
    payroll: has("payroll") ? go(async () => {
      const runs = (await redis.smembers(`zeno:${t}:payroll:runs`)).sort().reverse();
      const run = runs.includes(ym) ? ym : runs[0];
      const ids = run ? await redis.smembers(`zeno:${t}:payroll:pay:${run}:members`).catch(() => []) : [];
      return { run, ids };
    }) : null,
    ga: has("ga") ? go(() => list(`zeno:${t}:ga:contracts`, (id) => `zeno:${t}:ga:contract:${id}`)) : null,
    events: has("tasks") ? go(() => list(`zeno:${t}:work:events`, (id) => `zeno:${t}:work:event:${id}`)) : null,
    tasks: has("tasks") ? go(() => list(`zeno:${t}:tasks:ids`, (id) => `zeno:${t}:tasks:task:${id}`)) : null,
  };

  // ---- 売上（請求書＋ポスレジ）----
  const sales = Object.fromEntries(months.map((m) => [m, 0]));
  let salesOn = false, invoices = [], quotes = [];
  if (has("quote")) await safe(async () => {
    const docs = await pre.quote;
    invoices = docs.filter((d) => d.type === "invoice");
    quotes = docs.filter((d) => d.type === "quote");
    for (const d of invoices) if (d.status !== "下書き" && sales[ymOf(d.issueDate || "")] !== undefined) sales[ymOf(d.issueDate)] += d.total || 0;
    salesOn = true;
  });
  let posToday = 0;
  if (has("pos")) await safe(async () => {
    const { v, ss } = await pre.pos;
    months.forEach((m, i) => { sales[m] += Number(v[i]) || 0; });
    posToday = ss.filter((s) => !s.voided).reduce((a, s) => a + s.total, 0);
    salesOn = true;
  });
  if (salesOn) {
    const cur = sales[ym], prev = sales[months[4]];
    out.kpis.push({ id: "sales", label: "今月の売上", value: cur, fmt: "yen", delta: prev > 0 ? Math.round(((cur - prev) / prev) * 1000) / 10 : null, to: has("quote") ? "quote" : "pos" });
    out.trend = { labels: months.map((m) => `${Number(m.slice(5))}月`), values: months.map((m) => sales[m]) };
  }

  // ---- 在庫 ----
  let items = [];
  if (has("inventory")) await safe(async () => {
    items = (await pre.inventory).filter((i) => i.status !== "取扱停止");
    const value = items.reduce((a, i) => a + (i.theoreticalStock || 0) * (i.cost || 0), 0);
    const low = items.filter((i) => i.reorderPoint > 0 && i.theoreticalStock <= i.reorderPoint);
    out.kpis.push({ id: "inventory", label: "在庫金額", value, fmt: "yen", sub: low.length ? `欠品の危険 ${low.length}品目` : "欠品の危険なし", warn: low.length > 0, to: "inventory" });
    if (low.length) {
      const w = [...low].sort((a, b) => a.theoreticalStock / (a.reorderPoint || 1) - b.theoreticalStock / (b.reorderPoint || 1))[0];
      out.tips.push({ title: "発注のおすすめ", text: `${w.name}の在庫が${w.theoreticalStock}${w.unit || ""}（発注点${w.reorderPoint}）です。他${low.length - 1}品目と合わせて発注をおすすめします。`, to: "inventory" });
    }
  });

  // ---- 経費 ----
  let expenses = [];
  if (has("accounting")) await safe(async () => {
    expenses = await pre.expenses;
    const pend = expenses.filter((e) => e.status === "申請中");
    out.kpis.push({ id: "expense", label: "承認待ちの経費", value: pend.length, fmt: "count", sub: `合計 ¥${pend.reduce((a, e) => a + (e.total || 0), 0).toLocaleString("ja-JP")}`, to: "accounting" });
    if (pend.length) out.tips.push({ title: "承認待ちの経費", text: `承認待ちの経費精算が${pend.length}件（合計¥${pend.reduce((a, e) => a + (e.total || 0), 0).toLocaleString("ja-JP")}）あります。確認して承認してください。`, to: "accounting" });
    const back = expenses.filter((e) => e.status === "差戻").length;
    if (back) out.notices.push({ tag: "確認", tone: "amber", text: `差戻しの経費精算が${back}件あります` });
  });

  // ---- 給与 ----
  if (has("payroll")) await safe(async () => {
    const { run, ids } = await pre.payroll;
    if (run) {
      out.kpis.push({ id: "payroll", label: run === ym ? "今月の給与" : `給与（${Number(run.slice(5))}月分）`, value: "計算済み", fmt: "text", sub: ids.length ? `${ids.length}名` : "", good: true, to: "payroll" });
    } else out.kpis.push({ id: "payroll", label: "今月の給与", value: "未計算", fmt: "text", sub: "給与計算がまだです", to: "payroll" });
  });

  // ---- 見積・請求（提案・お知らせ・予定）----
  if (has("quote")) {
    const stale = quotes.filter((q) => (q.status || "").startsWith("提出済") && q.issueDate).map((q) => ({ q, d: daysBetween(q.issueDate, today) })).sort((a, b) => b.d - a.d)[0];
    if (stale && stale.d >= 3) out.tips.push({ title: "注力すべき案件", text: `${stale.q.customerName}の見積が提出から${stale.d}日経過しています。今週フォローすると受注率が上がります。`, to: "quote" });
    const od = invoices.filter((d) => d.status === "未入金" && d.dueDate && d.dueDate < today);
    if (od.length) {
      out.tips.push({ title: "入金の確認", text: `支払期限を過ぎた請求書が${od.length}件（合計¥${od.reduce((a, d) => a + d.total, 0).toLocaleString("ja-JP")}）あります。`, to: "quote" });
      out.notices.push({ tag: "期限", tone: "red", text: `支払期限を過ぎた請求書 ${od.length}件` });
    }
    for (const d of invoices.filter((d) => d.status === "未入金" && d.dueDate === today)) out.schedule.push({ time: "", text: `${d.customerName} 入金期限（¥${d.total.toLocaleString("ja-JP")}）` });
  }

  // ---- 資金繰り（今日の予定）----
  if (has("accounting")) await safe(async () => {
    const cf = await pre.cf;
    for (const e of cf.filter((e) => e.date === today)) out.schedule.push({ time: "", text: `${e.type === "in" ? "入金予定" : "支払予定"}　${e.partner || e.category}（¥${e.amount.toLocaleString("ja-JP")}）` });
  });

  // ---- 契約の期限 ----
  if (has("ga")) await safe(async () => {
    const cs = await pre.ga;
    const soon = cs.filter((c) => c.status === "締結済" && c.endDate && c.endDate >= today && daysBetween(today, c.endDate) <= 60);
    for (const c of soon.slice(0, 2)) out.notices.push({ tag: "期限", tone: "amber", text: `${c.title}の期間が${daysBetween(today, c.endDate)}日後に終了します` });
    const wait = cs.filter((c) => c.status === "送信済" || c.status === "先方署名済").length;
    if (wait) out.notices.push({ tag: "確認", tone: "blue", text: `先方の確認待ちの電子契約が${wait}件あります` });
  });

  // ---- 今日の予定（カレンダー）----
  if (has("tasks")) await safe(async () => {
    const evs = await pre.events;
    for (const e of evs.filter((x) => x.date === today && (x.shared || x.createdBy === me.name || (x.attendees || []).includes(me.name) || me.canManageUsers)).sort((a, b) => (a.start || "").localeCompare(b.start || "")))
      out.schedule.unshift({ time: e.start || "", text: e.title + (e.place ? `（${e.place}）` : "") });
    out.schedule.sort((a, b) => (a.time || "99").localeCompare(b.time || "99"));
  });

  // ---- タスク ----
  let openTasks = 0;
  if (has("tasks")) await safe(async () => {
    const all = await pre.tasks;
    const mine = all.filter((x) => !x.assignee || x.assignee === me.name || me.canManageUsers);
    const doneToday = mine.filter((x) => x.status === "done" && x.due === today);
    const todo = mine.filter((x) => x.status !== "done" && (!x.due || x.due <= today || daysBetween(today, x.due) <= 2))
      .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999")).slice(0, 5);
    openTasks = mine.filter((x) => x.status !== "done").length;
    out.tasks = [...todo, ...doneToday].slice(0, 6).map((x) => ({ id: x.id, title: x.title, due: x.due || "", done: x.status === "done", late: !!x.due && x.due < today && x.status !== "done" }));
    out.tasksOpen = openTasks;
    const late = todo.filter((x) => x.due && x.due < today).length;
    if (late) out.notices.push({ tag: "期限", tone: "red", text: `期限を過ぎたタスクが${late}件あります` });
  });

  if (has("pos") && !salesOn) out.kpis.push({ id: "pos", label: "本日の売上", value: posToday, fmt: "yen", to: "pos" });
  else if (has("pos")) out.kpis.push({ id: "pos", label: "本日のレジ売上", value: posToday, fmt: "yen", to: "pos" });
  if (has("tasks")) out.kpis.push({ id: "tasks", label: "未完了のタスク", value: openTasks, fmt: "count", to: "tasks" });

  // 表示は4枚まで（先頭から優先）
  out.kpis = out.kpis.slice(0, 4);
  out.tips = out.tips.slice(0, 3);
  out.notices = out.notices.slice(0, 4);
  out.schedule = out.schedule.slice(0, 5);
  out.today = today;
  return res.status(200).json({ ok: true, data: out });
}
