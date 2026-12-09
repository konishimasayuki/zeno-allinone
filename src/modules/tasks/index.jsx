import { useEffect, useState } from "react";
import { useAuth } from "../../core/auth/AuthContext.jsx";

const ACCENT = "#BE185D";
const COLS = [{ id: "todo", label: "未着手" }, { id: "doing", label: "進行中" }, { id: "done", label: "完了" }];
const todayStr = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const EMPTY = { title: "", desc: "", assignee: "", due: "", priority: "中", status: "todo" };

export default function TasksModule() {
  const { user } = useAuth();
  const [list, setList] = useState([]);
  const [who, setWho] = useState("全員");
  const [edit, setEdit] = useState(null);

  async function load() {
    const r = await fetch("/api/tasks", { credentials: "include" });
    const j = await r.json();
    return j.ok ? j.data : [];
  }
  useEffect(() => {
    (async () => {
      let d = await load();
      if (d.length === 0 && user.company === "TEST") {
        await fetch("/api/tasks/seed", { method: "POST", credentials: "include" });
        d = await load();
      }
      setList(d);
    })();
  }, []);

  async function move(t, status) {
    setList((l) => l.map((x) => (x.id === t.id ? { ...x, status } : x)));
    await fetch(`/api/tasks/${t.id}`, { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
  }

  const people = ["全員", ...Array.from(new Set(list.map((t) => t.assignee).filter(Boolean)))];
  const shown = list.filter((t) => who === "全員" || t.assignee === who);
  const overdue = (t) => t.status !== "done" && t.due && t.due < todayStr();

  return (
    <div className="page ledger">
      <div className="ledger-top">
        <h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>⑪ タスク管理</h2>
        <button className="btn-primary sm" onClick={() => setEdit({ ...EMPTY, assignee: user.name })}>＋ タスクを追加</button>
      </div>
      <div className="tabs">{people.map((p) => <button key={p} className={"tab" + (who === p ? " on" : "")} onClick={() => setWho(p)}>{p}</button>)}</div>
      <div className="kanban">
        {COLS.map((c, ci) => (
          <div className="kcol" key={c.id}>
            <div className="kcol-h">{c.label}<span>{shown.filter((t) => t.status === c.id).length}</span></div>
            {shown.filter((t) => t.status === c.id).map((t) => (
              <div className={"kcard pr-" + t.priority} key={t.id}>
                <button className="kcard-main" onClick={() => setEdit(t)}>
                  <b>{t.title}</b>
                  <span className="muted">{t.assignee}</span>
                  <span className={"kdue" + (overdue(t) ? " late" : "")}>{t.due ? `期限 ${t.due.slice(5).replace("-", "/")}` : ""}{overdue(t) ? "（遅延）" : ""} ・ 優先度{t.priority}</span>
                </button>
                <div className="kmove">
                  {ci > 0 && <button onClick={() => move(t, COLS[ci - 1].id)}>← {COLS[ci - 1].label}</button>}
                  {ci < 2 && <button onClick={() => move(t, COLS[ci + 1].id)}>{COLS[ci + 1].label} →</button>}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
      {edit && <TaskForm initial={edit} people={people.filter((p) => p !== "全員")} onClose={() => setEdit(null)} onDone={async () => { setEdit(null); setList(await load()); }} />}
    </div>
  );
}

function TaskForm({ initial, people, onClose, onDone }) {
  const [f, setF] = useState({ ...EMPTY, ...initial });
  const isNew = !initial.id;
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  async function save() {
    await fetch(isNew ? "/api/tasks" : `/api/tasks/${initial.id}`, { method: isNew ? "POST" : "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
    onDone();
  }
  async function remove() {
    if (!confirm("このタスクを削除しますか？")) return;
    await fetch(`/api/tasks/${initial.id}`, { method: "DELETE", credentials: "include" });
    onDone();
  }
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>{isNew ? "タスクを追加" : "タスクを編集"}</h3>
        <label className="fld"><span>タイトル</span><input value={f.title} onChange={(e) => set("title", e.target.value)} /></label>
        <label className="fld"><span>内容</span><textarea rows={3} value={f.desc} onChange={(e) => set("desc", e.target.value)} style={{ border: "1px solid var(--line-2)", borderRadius: 10, padding: 10, fontFamily: "inherit", fontSize: 15 }} /></label>
        <div className="form2">
          <label className="fld"><span>担当</span><input list="tk-people" value={f.assignee} onChange={(e) => set("assignee", e.target.value)} /><datalist id="tk-people">{people.map((p) => <option key={p} value={p} />)}</datalist></label>
          <label className="fld"><span>期限</span><input type="date" value={f.due} onChange={(e) => set("due", e.target.value)} /></label>
          <label className="fld"><span>優先度</span><select value={f.priority} onChange={(e) => set("priority", e.target.value)}>{["高", "中", "低"].map((p) => <option key={p}>{p}</option>)}</select></label>
          <label className="fld"><span>状態</span><select value={f.status} onChange={(e) => set("status", e.target.value)}>{COLS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
        </div>
        <div className="modal-actions">
          {!isNew && <button className="btn-ghost" onClick={remove} style={{ marginRight: "auto", color: "#B23A48" }}>削除</button>}
          <button className="btn-ghost" onClick={onClose}>閉じる</button>
          <button className="btn-primary" disabled={!f.title.trim()} onClick={save}>保存</button>
        </div>
      </div>
    </div>
  );
}
