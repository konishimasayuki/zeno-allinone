import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../core/auth/AuthContext.jsx";

const ACCENT = "#BE185D";
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const W = ["日", "月", "火", "水", "木", "金", "土"];
const COLORS = { blue: "#1657B0", green: "#0B6E52", amber: "#9A5A0B", red: "#B23A48", purple: "#6A34A0" };
const add = (d, n) => new Date(new Date(d + "T00:00:00Z").getTime() + n * 86400000).toISOString().slice(0, 10);
const dow = (d) => new Date(d + "T00:00:00Z").getUTCDay();
const jstToday = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
const monthStart = (d) => d.slice(0, 8) + "01";
const addMonth = (d, n) => { const [y, m] = d.split("-").map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10); };
const EMPTY = { title: "", date: "", start: "", end: "", place: "", note: "", color: "blue", shared: false };

export default function Calendar() {
  const { user } = useAuth();
  const [view, setView] = useState("month");
  const [cur, setCur] = useState(jstToday());
  const [data, setData] = useState({ events: [], tasks: [] });
  const [edit, setEdit] = useState(null);
  const today = jstToday();

  const range = useMemo(() => {
    if (view === "month") { const s = add(monthStart(cur), -dow(monthStart(cur))); return [s, add(s, 41)]; }
    if (view === "week") { const s = add(cur, -dow(cur)); return [s, add(s, 6)]; }
    return [cur, cur];
  }, [view, cur]);

  async function load() { const j = await call(`/api/work/events?from=${range[0]}&to=${range[1]}`, "GET"); if (j.ok) setData(j.data); return j.data; }
  useEffect(() => { load(); }, [range[0], range[1]]);
  useEffect(() => { (async () => { if (user.company === "TEST") { const j = await call("/api/work/events?from=2000-01-01&to=2100-01-01", "GET"); if (j.ok && j.data.events.length === 0) { await call("/api/work/events-seed", "POST"); load(); } } })(); }, []);

  const byDay = useMemo(() => {
    const m = {};
    for (const e of data.events) (m[e.date] = m[e.date] || []).push({ ...e, kind: "event" });
    for (const t of data.tasks) (m[t.date] = m[t.date] || []).push({ ...t, kind: "task" });
    return m;
  }, [data]);

  function move(n) { setCur(view === "month" ? addMonth(cur, n) : add(cur, view === "week" ? 7 * n : n)); }
  const title = view === "month" ? `${cur.slice(0, 4)}年${Number(cur.slice(5, 7))}月` : view === "week" ? `${range[0].slice(5).replace("-", "/")} 〜 ${range[1].slice(5).replace("-", "/")}` : `${Number(cur.slice(5, 7))}月${Number(cur.slice(8))}日（${W[dow(cur)]}）`;

  async function save() {
    const f = edit;
    const j = f.id ? await call("/api/work/events", "PUT", f) : await call("/api/work/events", "POST", f);
    if (j.ok) { setEdit(null); load(); }
  }
  async function del() { if (confirm("この予定を削除しますか？")) { await call(`/api/work/events?id=${edit.id}`, "DELETE"); setEdit(null); load(); } }
  const chip = (e, full) => e.kind === "task"
    ? <div key={"t" + e.id} className="cal-chip" style={{ borderLeft: "3px dashed #6b7385", background: "#F3F4F7", color: "#333" }} title="タスクの期限">☐ {e.title}</div>
    : <div key={e.id} className="cal-chip" onClick={(ev) => { ev.stopPropagation(); setEdit({ ...e }); }} style={{ background: COLORS[e.color] + "18", borderLeft: `3px solid ${COLORS[e.color]}`, color: "#1a1f2b" }}>{e.start && <b>{e.start} </b>}{e.title}{full && e.place ? `（${e.place}）` : ""}</div>;

  return (
    <div className="page ledger">
      <div className="ledger-top">
        <h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>カレンダー</h2>
        <button className="btn-primary sm" style={{ background: "#16202e" }} onClick={() => setEdit({ ...EMPTY, date: view === "day" ? cur : today })}>予定を追加</button>
      </div>
      <div className="tabs" style={{ alignItems: "center" }}>
        {[["month", "月"], ["week", "週"], ["day", "日"]].map(([k, l]) => <button key={k} className={"tab" + (view === k ? " on" : "")} style={view === k ? { background: ACCENT, borderColor: ACCENT } : undefined} onClick={() => setView(k)}>{l}</button>)}
        <span style={{ marginLeft: 12, display: "flex", gap: 6, alignItems: "center" }}>
          <button className="btn-ghost sm" onClick={() => move(-1)}>‹</button><b style={{ minWidth: 150, textAlign: "center" }}>{title}</b><button className="btn-ghost sm" onClick={() => move(1)}>›</button>
          <button className="btn-ghost sm" onClick={() => setCur(today)}>今日</button>
        </span>
      </div>
      <div className="sl-card">
        {view === "month" && (
          <div className="cal-grid">
            {W.map((w, i) => <div key={w} className="cal-h" style={{ color: i === 0 ? "#B23A48" : i === 6 ? "#1657B0" : undefined }}>{w}</div>)}
            {Array.from({ length: 42 }, (_, i) => add(range[0], i)).map((d) => {
              const items = byDay[d] || [];
              return (
                <div key={d} className={"cal-cell" + (d.slice(0, 7) !== cur.slice(0, 7) ? " dim" : "") + (d === today ? " today" : "")} onClick={() => { setCur(d); setView("day"); }}>
                  <div className="cal-d">{Number(d.slice(8))}</div>
                  {items.slice(0, 3).map((e) => chip(e))}
                  {items.length > 3 && <div className="muted" style={{ fontSize: 11 }}>他 {items.length - 3} 件</div>}
                </div>);
            })}
          </div>
        )}
        {view === "week" && (
          <div className="cal-week">
            {Array.from({ length: 7 }, (_, i) => add(range[0], i)).map((d) => (
              <div key={d} className={"cal-col" + (d === today ? " today" : "")}>
                <div className="cal-h" style={{ cursor: "pointer" }} onClick={() => { setCur(d); setView("day"); }}>{Number(d.slice(5, 7))}/{Number(d.slice(8))}（{W[dow(d)]}）</div>
                {(byDay[d] || []).map((e) => chip(e, true))}
                {!(byDay[d] || []).length && <span className="muted" style={{ fontSize: 11 }}>予定なし</span>}
              </div>))}
          </div>
        )}
        {view === "day" && (
          <div>
            {(byDay[cur] || []).map((e) => e.kind === "task"
              ? <p key={"t" + e.id} className="sl-li">☐ タスクの期限：<b>{e.title}</b>{e.assignee && `（${e.assignee}）`}</p>
              : <div key={e.id} className="sl-li" style={{ display: "flex", gap: 12, cursor: "pointer", borderLeft: `4px solid ${COLORS[e.color]}`, paddingLeft: 10 }} onClick={() => setEdit({ ...e })}>
                <b style={{ width: 90 }}>{e.start ? `${e.start}${e.end ? "–" + e.end : ""}` : "終日"}</b><span><b>{e.title}</b>{e.place && `　📍${e.place}`}{e.note && <><br /><span className="muted" style={{ fontSize: 12 }}>{e.note}</span></>}</span></div>)}
            {!(byDay[cur] || []).length && <p className="muted">この日の予定はありません。</p>}
          </div>
        )}
      </div>
      <p className="muted" style={{ fontSize: 12 }}>点線の項目は、タスクの期限です（タスク・日報で登録したもの）。今日の予定はホーム画面にも表示されます。</p>
      {edit && (
        <div className="modal-back" onClick={() => setEdit(null)}><div className="modal" onClick={(e) => e.stopPropagation()}>
          <h3>{edit.id ? "予定を編集" : "予定を追加"}</h3>
          <div className="form2">
            <label className="fld wide-col"><span>予定の名前</span><input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></label>
            <label className="fld"><span>日付</span><input type="date" value={edit.date} onChange={(e) => setEdit({ ...edit, date: e.target.value })} /></label>
            <label className="fld"><span>場所</span><input value={edit.place} onChange={(e) => setEdit({ ...edit, place: e.target.value })} /></label>
            <label className="fld"><span>開始</span><input type="time" value={edit.start} onChange={(e) => setEdit({ ...edit, start: e.target.value })} /></label>
            <label className="fld"><span>終了</span><input type="time" value={edit.end} onChange={(e) => setEdit({ ...edit, end: e.target.value })} /></label>
            <label className="fld wide-col"><span>メモ</span><input value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} /></label>
            <div className="fld"><span>色</span><span style={{ display: "flex", gap: 6 }}>{Object.entries(COLORS).map(([k, c]) => <button key={k} onClick={() => setEdit({ ...edit, color: k })} style={{ width: 26, height: 26, borderRadius: "50%", background: c, border: edit.color === k ? "3px solid #111" : "1px solid #ccc" }} aria-label={k} />)}</span></div>
            <label className="fld"><span>全員に表示する</span><input type="checkbox" checked={!!edit.shared} onChange={(e) => setEdit({ ...edit, shared: e.target.checked })} /></label>
          </div>
          <div className="modal-actions">{edit.id && <button className="btn-ghost danger" onClick={del}>削除</button>}<button className="btn-ghost" onClick={() => setEdit(null)}>キャンセル</button><button className="btn-primary" style={{ background: ACCENT }} disabled={!edit.title || !edit.date} onClick={save}>保存</button></div>
        </div></div>
      )}
    </div>
  );
}
