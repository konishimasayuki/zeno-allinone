// api/work/minutes.js ── AI議事録：一覧(GET) / 文字起こしから議事録を作成(POST) / 決定事項のタスク化(PUT {id, action:"tasks"}) / 削除(DELETE ?id)
//  音声の文字起こしはブラウザ側（音声入力）で行い、ここでは文章から議事録・決定事項・ToDoを作る。
import { redis } from "../_lib/redis.js";
import { mgetByIds } from "../_lib/core.js";
import { guard, jstDate } from "../_lib/mod.js";
import { callClaude } from "../_lib/ai.js";
import { taskKey, clean as cleanTask } from "../tasks/index.js";
import { wk, isDate } from "./_lib.js";

export const config = { maxDuration: 60 };
const requireMin = guard("chat");

// AIが使えないとき：行頭の記号や言い回しから決定事項・ToDoを拾う簡易版
function ruleBased(text) {
  const lines = text.split(/\n+/).map((l) => l.replace(/^[\s・\-*●■□◆▶︎>]+/, "").trim()).filter(Boolean);
  const decisions = lines.filter((l) => /(決定|決まり|合意|承認|で進める|とする。?$)/.test(l)).slice(0, 8);
  const todos = lines.filter((l) => /(お願い|担当|までに|する予定|確認する|送る|作成する|手配|対応)/.test(l)).slice(0, 8).map((l) => {
    const m = l.match(/(\d{1,2})\/(\d{1,2})|(\d{1,2})月(\d{1,2})日/);
    const who = (l.match(/^([^\s、,:：さん]{1,6})(さん)?[、,:：]/) || [])[1] || "";
    return { title: l.slice(0, 80), assignee: who, due: m ? `${new Date().getFullYear()}-${String(m[1] || m[3]).padStart(2, "0")}-${String(m[2] || m[4]).padStart(2, "0")}` : "" };
  });
  return { summary: lines.slice(0, 3).join(" ").slice(0, 200) || "（本文がありません）", topics: lines.slice(0, 5), decisions, todos };
}

async function generate(title, text, attendees) {
  const r = await callClaude({
    system: "あなたは日本企業の会議の書記です。与えられた会議メモ・文字起こしから議事録を作ります。必ず次のJSONだけを返してください（説明文やコードフェンスは不要）：{\"summary\":\"3文以内の要約\",\"topics\":[\"議題や論点\"],\"decisions\":[\"決定事項\"],\"todos\":[{\"title\":\"やること\",\"assignee\":\"担当者名（不明なら空）\",\"due\":\"YYYY-MM-DD（不明なら空）\"}]}。文字起こしに無いことは書かないこと。",
    messages: [{ role: "user", content: `会議名：${title}\n参加者：${attendees.join("、") || "不明"}\n今日の日付：${jstDate()}\n\n【文字起こし・メモ】\n${text.slice(0, 12000)}` }],
    maxTokens: 1800,
  });
  if (r && r.text) {
    try {
      const j = JSON.parse(r.text.slice(r.text.indexOf("{"), r.text.lastIndexOf("}") + 1));
      const arr = (v) => (Array.isArray(v) ? v.map(String).slice(0, 12) : []);
      return { ai: true, summary: String(j.summary || "").slice(0, 400), topics: arr(j.topics), decisions: arr(j.decisions),
        todos: (Array.isArray(j.todos) ? j.todos : []).slice(0, 12).map((x) => ({ title: String(x.title || "").slice(0, 80), assignee: String(x.assignee || "").slice(0, 20), due: isDate(x.due) ? x.due : "" })).filter((x) => x.title) };
    } catch { /* フォールバックへ */ }
  }
  return { ai: false, ...ruleBased(text) };
}

export default async function handler(req, res) {
  const ctx = await requireMin(req, res);
  if (!ctx) return;
  const { me, tenant } = ctx;

  if (req.method === "GET") {
    const ids = await redis.smembers(wk.minutes(tenant));
    const list = ids.length ? await mgetByIds(ids, (id) => wk.minute(tenant, id)) : [];
    list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return res.status(200).json({ ok: true, data: list.slice(0, 100).map((m) => ({ ...m, transcript: undefined, hasText: !!m.transcript })) });
  }
  if (req.method === "POST") {
    const b = req.body || {};
    const text = String(b.text || "").trim();
    const title = String(b.title || "").trim().slice(0, 80) || "会議";
    if (text.length < 10) return res.status(400).json({ ok: false, error: "too_short" });
    const attendees = Array.isArray(b.attendees) ? b.attendees.map(String).slice(0, 20) : String(b.attendees || "").split(/[、,\s]+/).filter(Boolean).slice(0, 20);
    const g = await generate(title, text, attendees);
    const seq = await redis.incr(wk.minuteSeq(tenant));
    const m = { id: `mn${seq}`, title, date: isDate(b.date) ? b.date : jstDate(), attendees, transcript: text.slice(0, 20000), ...g, tasksCreated: false, createdBy: me.name, createdAt: Date.now() };
    await redis.set(wk.minute(tenant, m.id), m); await redis.sadd(wk.minutes(tenant), m.id);
    return res.status(200).json({ ok: true, data: { ...m, transcript: undefined } });
  }
  const id = String((req.method === "PUT" ? (req.body || {}).id : req.query.id) || "");
  const cur = id ? await redis.get(wk.minute(tenant, id)) : null;
  if (!cur) return res.status(404).json({ ok: false, error: "not_found" });
  if (req.method === "PUT") {
    const b = req.body || {};
    if (b.action === "tasks") {
      if (cur.tasksCreated) return res.status(409).json({ ok: false, error: "already_created" });
      let n = 0;
      for (const td of (Array.isArray(b.todos) ? b.todos : cur.todos).slice(0, 12)) {
        if (!td.title) continue;
        const seq = await redis.incr(taskKey.seq(tenant));
        const t = cleanTask({ title: td.title, desc: `議事録「${cur.title}」（${cur.date}）より`, assignee: td.assignee || me.name, due: td.due || "" }, { id: `t${seq}`, status: "todo", priority: "中", createdBy: me.name, createdAt: Date.now() });
        await redis.set(taskKey.task(tenant, t.id), t); await redis.sadd(taskKey.tasks(tenant), t.id); n++;
      }
      cur.tasksCreated = true; cur.tasksCount = n;
      await redis.set(wk.minute(tenant, id), cur);
      return res.status(200).json({ ok: true, data: { created: n } });
    }
    // 内容の手直し
    for (const k of ["summary"]) if (typeof b[k] === "string") cur[k] = b[k].slice(0, 400);
    for (const k of ["topics", "decisions"]) if (Array.isArray(b[k])) cur[k] = b[k].map(String).slice(0, 12);
    if (Array.isArray(b.todos)) cur.todos = b.todos.slice(0, 12).map((x) => ({ title: String(x.title || "").slice(0, 80), assignee: String(x.assignee || "").slice(0, 20), due: isDate(x.due) ? x.due : "" }));
    await redis.set(wk.minute(tenant, id), cur);
    return res.status(200).json({ ok: true, data: { ...cur, transcript: undefined } });
  }
  if (req.method === "DELETE") { await redis.del(wk.minute(tenant, id)); await redis.srem(wk.minutes(tenant), id); return res.status(200).json({ ok: true }); }
  return res.status(405).json({ ok: false, error: "method" });
}
