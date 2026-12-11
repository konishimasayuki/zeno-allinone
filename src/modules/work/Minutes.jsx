import { useEffect, useRef, useState } from "react";

const ACCENT = "#BE185D";
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const today = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);

export default function Minutes() {
  const [list, setList] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [form, setForm] = useState({ title: "", date: today(), attendees: "", text: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [rec, setRec] = useState(false);
  const recRef = useRef(null);
  const SR = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

  async function load() { const j = await call("/api/work/minutes", "GET"); if (j.ok) setList(j.data); }
  useEffect(() => { load(); return () => recRef.current?.stop?.(); }, []);

  function toggleRec() {
    if (rec) { recRef.current?.stop(); setRec(false); return; }
    const r = new SR();
    r.lang = "ja-JP"; r.continuous = true; r.interimResults = false;
    r.onresult = (e) => { let t = ""; for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) t += e.results[i][0].transcript + "\n"; if (t) setForm((f) => ({ ...f, text: f.text + t })); };
    r.onend = () => setRec(false); r.onerror = () => setRec(false);
    r.start(); recRef.current = r; setRec(true);
  }
  async function create() {
    setBusy(true); setMsg("");
    const j = await call("/api/work/minutes", "POST", form);
    setBusy(false);
    if (!j.ok) return setMsg(j.error === "too_short" ? "文字起こし・メモを入力してください（10文字以上）。" : "作成できませんでした。");
    setForm({ title: "", date: today(), attendees: "", text: "" }); await load(); setOpenId(j.data.id);
  }
  if (openId && list) { const m = list.find((x) => x.id === openId); if (m) return <Detail m={m} onBack={() => { setOpenId(null); load(); }} />; }
  return (
    <div className="page ledger">
      <div className="ledger-top"><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>AI議事録</h2></div>
      <div className="sl-grid2" style={{ gridTemplateColumns: "minmax(0,1.3fr) minmax(0,1fr)" }}>
        <div className="sl-card">
          <h4>会議の文字起こし・メモから議事録を作る</h4>
          <div className="form2">
            <label className="fld"><span>会議名</span><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="例：月次の定例会議" /></label>
            <label className="fld"><span>日付</span><input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
            <label className="fld wide-col"><span>参加者（空白区切り）</span><input value={form.attendees} onChange={(e) => setForm({ ...form, attendees: e.target.value })} /></label>
            <label className="fld wide-col"><span>文字起こし・メモ</span><textarea rows={9} value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} placeholder="会議のやり取りや、とったメモをそのまま貼り付けます。" /></label>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {SR && <button className={"btn-ghost" + (rec ? " danger" : "")} onClick={toggleRec}>{rec ? "● 音声入力を止める" : "音声で入力する"}</button>}
            <button className="btn-primary" style={{ background: ACCENT }} disabled={busy || form.text.trim().length < 10} onClick={create}>{busy ? "AIが作成中…" : "議事録を作成"}</button>
          </div>
          {msg && <p style={{ color: "#B23A48" }}>{msg}</p>}
          <p className="muted" style={{ fontSize: 11.5 }}>音声は、お使いのブラウザの音声入力で文字にします（Chrome・Safariなど）。録音ファイルの取り込みには対応していません。</p>
        </div>
        <div className="sl-card"><h4>これまでの議事録</h4>
          {!list ? <p className="muted">読み込み中…</p> : list.length === 0 ? <p className="muted">まだありません。</p> : list.map((m) => (
            <p key={m.id} className="sl-li" style={{ cursor: "pointer" }} onClick={() => setOpenId(m.id)}><b>{m.title}</b>　<span className="muted" style={{ fontSize: 12 }}>{m.date}・決定{m.decisions.length}・ToDo{m.todos.length}{m.tasksCreated ? "（タスク化済み）" : ""}</span></p>))}
        </div>
      </div>
    </div>
  );
}

function Detail({ m, onBack }) {
  const [todos, setTodos] = useState(m.todos);
  const [msg, setMsg] = useState("");
  const upd = (i, k, v) => setTodos(todos.map((t, j) => (j === i ? { ...t, [k]: v } : t)));
  async function toTasks() {
    const j = await call("/api/work/minutes", "PUT", { id: m.id, action: "tasks", todos: todos.filter((t) => t.title.trim()) });
    setMsg(j.ok ? `${j.data.created}件のタスクを作成しました（タスク・日報で確認できます）。` : "すでにタスクにしています。");
    if (j.ok) m.tasksCreated = true;
  }
  async function remove() { if (confirm("この議事録を削除しますか？")) { await call(`/api/work/minutes?id=${m.id}`, "DELETE"); onBack(); } }
  function copy() {
    const t = `議事録：${m.title}（${m.date}）\n参加者：${m.attendees.join("、")}\n\n【要約】\n${m.summary}\n\n【議題】\n${m.topics.map((x) => "・" + x).join("\n")}\n\n【決定事項】\n${m.decisions.map((x) => "・" + x).join("\n")}\n\n【ToDo】\n${todos.map((x) => `・${x.title}${x.assignee ? "（" + x.assignee + "）" : ""}${x.due ? " 期限 " + x.due : ""}`).join("\n")}`;
    navigator.clipboard?.writeText(t); setMsg("議事録をコピーしました。");
  }
  return (
    <div className="page ledger">
      <div className="ledger-top"><button className="back-btn" onClick={onBack}>← AI議事録</button><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>{m.title}</h2>
        <span style={{ marginLeft: "auto", display: "flex", gap: 8 }}><button className="btn-ghost sm" onClick={copy}>コピー</button><button className="btn-ghost sm danger" onClick={remove}>削除</button></span></div>
      <p className="muted" style={{ fontSize: 12 }}>{m.date}　参加者：{m.attendees.join("、") || "—"}　{m.ai ? "AIが作成" : "簡易に自動作成（AI未設定）"}。内容は目で確認してください。</p>
      <div className="sl-card"><h4>要約</h4><p>{m.summary}</p></div>
      <div className="sl-grid2">
        <div className="sl-card"><h4>議題・論点</h4>{m.topics.map((t, i) => <p key={i} className="sl-li">・{t}</p>)}{!m.topics.length && <p className="muted">—</p>}</div>
        <div className="sl-card"><h4>決定事項</h4>{m.decisions.map((t, i) => <p key={i} className="sl-li">✔ {t}</p>)}{!m.decisions.length && <p className="muted">決定事項は見つかりませんでした。</p>}</div>
      </div>
      <div className="sl-card"><div className="sl-card-h"><h4>ToDo（担当・期限は直せます）</h4>
        <button className="btn-primary sm" style={{ background: ACCENT }} disabled={m.tasksCreated || !todos.length} onClick={toTasks}>{m.tasksCreated ? "タスク作成済み" : "決定事項からタスクを作成"}</button></div>
        <table className="sl-tbl"><thead><tr><th>やること</th><th>担当</th><th>期限</th></tr></thead>
          <tbody>{todos.map((t, i) => <tr key={i}><td><input style={{ width: "100%" }} disabled={m.tasksCreated} value={t.title} onChange={(e) => upd(i, "title", e.target.value)} /></td><td><input style={{ width: 90 }} disabled={m.tasksCreated} value={t.assignee} onChange={(e) => upd(i, "assignee", e.target.value)} /></td><td><input type="date" disabled={m.tasksCreated} value={t.due} onChange={(e) => upd(i, "due", e.target.value)} /></td></tr>)}
            {!todos.length && <tr><td colSpan={3} className="muted">ToDoは見つかりませんでした。</td></tr>}</tbody></table>
        {msg && <p className="muted" style={{ fontSize: 12 }}>{msg}</p>}</div>
    </div>
  );
}
