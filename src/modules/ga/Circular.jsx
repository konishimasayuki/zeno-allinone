import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../core/auth/AuthContext.jsx";

const ACCENT = "#2A6F8E";
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const md = (t) => (t ? new Date(t + 9 * 3600000).toISOString().slice(5, 10).replace("-", "/") : "—");
const DEPTS = ["営業部", "総務部", "経理部", "製造部", "店舗", "管理部"];

export default function Circular() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [tab, setTab] = useState("");
  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);

  async function load() { const j = await call("/api/ga/circulars", "GET"); if (j.ok) { setData(j.data); return j.data; } }
  useEffect(() => {
    (async () => {
      let d = await load();
      if (d && d.list.length === 0 && user.company === "TEST") {
        await call("/api/hr/employees/seed", "POST");
        await call("/api/ga/circulars/seed", "POST");
        await load();
      }
    })();
  }, []);

  const admin = !!data?.admin;
  const tabs = admin ? ["配信管理", "自分宛て"] : ["自分宛て"];
  const cur = tab || tabs[0];
  const list = data?.list || [];
  const shown = useMemo(() => (cur === "自分宛て" ? list.filter((c) => c.forMe) : list), [list, cur]);
  const k = useMemo(() => ({
    unreadMe: list.filter((c) => c.forMe && !c.meRead).length,
    open: list.filter((c) => c.unread > 0).length,
    overdue: list.filter((c) => c.overdue).length,
    rate: list.reduce((a, c) => a + c.total, 0) ? Math.round(list.reduce((a, c) => a + c.read, 0) / list.reduce((a, c) => a + c.total, 0) * 100) : 0,
  }), [list]);

  if (openId) return <Detail id={openId} onBack={() => { setOpenId(null); load(); }} admin={admin} />;
  if (creating) return <Editor onBack={() => setCreating(false)} onSaved={() => { setCreating(false); load(); }} />;

  return (
    <div className="page ledger">
      <div className="ledger-top">
        <h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>社内回覧</h2>
        {admin && <button className="btn-primary sm" style={{ background: ACCENT }} onClick={() => setCreating(true)}>回覧を作成</button>}
      </div>
      {!data ? <p className="muted">読み込み中…</p> : (
        <>
          <div className="sl-kpis">
            <div className={"sl-kpi" + (k.unreadMe ? " overdue" : "")}><span>自分の未読</span><b>{k.unreadMe}件</b></div>
            <div className="sl-kpi"><span>未読が残っている回覧</span><b>{k.open}件</b></div>
            <div className={"sl-kpi" + (k.overdue ? " overdue" : "")}><span>期限超過</span><b>{k.overdue}件</b></div>
            <div className="sl-kpi"><span>全体の既読率</span><b>{k.rate}%</b></div>
          </div>
          <div className="tabs">{tabs.map((t) => <button key={t} className={"tab" + (cur === t ? " on" : "")} style={cur === t ? { background: ACCENT, borderColor: ACCENT } : undefined} onClick={() => setTab(t)}>{t}</button>)}</div>
          <div className="sl-card"><div className="sl-scroll" style={{ maxHeight: 540 }}><table className="sl-tbl">
            <thead><tr><th>回覧</th><th>配信日</th><th>対象</th><th>既読</th><th>期限</th><th></th></tr></thead>
            <tbody>{shown.map((c) => (
              <tr key={c.id} onClick={() => setOpenId(c.id)} style={{ cursor: "pointer" }}>
                <td><b>{c.title}</b>{c.requireAck && <span className="status st-partial" style={{ marginLeft: 6 }}>確認必須</span>}<br /><span className="muted" style={{ fontSize: 11 }}>{c.author}</span></td>
                <td>{md(c.createdAt)}</td><td>{c.depts.length ? c.depts.join("・") : "全社"}</td>
                <td>{c.read}/{c.total}<div className="ot-bar" style={{ width: 70 }}><i style={{ width: (c.total ? c.read / c.total * 100 : 0) + "%", background: ACCENT }} /></div></td>
                <td>{c.deadline ? c.deadline.slice(5).replace("-", "/") : "—"}{c.overdue && <span className="status st-overdue" style={{ marginLeft: 4 }}>超過</span>}</td>
                <td>{c.forMe && (c.meRead ? <span className="status st-active">既読</span> : <span className="status st-overdue">未読</span>)}</td>
              </tr>))}
              {shown.length === 0 && <tr><td colSpan={6} className="muted">回覧はありません。</td></tr>}</tbody></table></div></div>
        </>
      )}
    </div>
  );
}

function Detail({ id, onBack, admin }) {
  const [c, setC] = useState(null);
  const [msg, setMsg] = useState("");
  const load = async () => { const j = await call(`/api/ga/circulars/${id}`, "GET"); if (j.ok) setC(j.data); };
  useEffect(() => { load(); }, []);
  if (!c) return <div className="page"><p className="muted">読み込み中…</p></div>;
  const un = c.recipients.filter((r) => !r.readAt);
  const act = async (body, m) => { const j = await call(`/api/ga/circulars/${id}`, "PUT", body); if (j.ok) { setMsg(m || ""); load(); } else setMsg("実行できませんでした。"); };
  return (
    <div className="page ledger">
      <div className="ledger-top"><button className="back-btn" onClick={onBack}>← 社内回覧</button><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>{c.title}</h2></div>
      <div className="sl-card">
        <p className="muted" style={{ fontSize: 12 }}>{c.author}　{new Date(c.createdAt).toLocaleDateString("ja-JP")}　対象：{c.depts?.length ? c.depts.join("・") : "全社"}{c.deadline && `　確認期限：${c.deadline}`}</p>
        <pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", lineHeight: 1.8, margin: "8px 0" }}>{c.body}</pre>
        {c.myEmpId && !c.meRead && <button className="btn-primary" style={{ background: ACCENT }} onClick={() => act({ action: "ack" }, "確認しました。")}>確認しました</button>}
        {c.myEmpId && c.meRead && <span className="status st-active">あなたは確認済みです</span>}
        {msg && <p className="muted" style={{ fontSize: 12 }}>{msg}</p>}
      </div>
      {admin && (
        <div className="sl-card"><div className="sl-card-h"><h4>既読の状況（{c.recipients.length - un.length}/{c.recipients.length}）</h4>
          <span>{un.length > 0 && <button className="btn-ghost sm" onClick={() => act({ action: "remind" }, `未読の${un.length}名にリマインドを送りました。`)}>未読の{un.length}名にリマインド</button>}
            {" "}<button className="btn-ghost sm danger" onClick={async () => { if (confirm("この回覧を削除します。よろしいですか？")) { await call(`/api/ga/circulars/${id}`, "DELETE"); onBack(); } }}>削除</button></span></div>
          <div className="sl-scroll" style={{ maxHeight: 380 }}><table className="sl-tbl"><thead><tr><th>氏名</th><th>部署</th><th>状態</th><th></th></tr></thead>
            <tbody>{c.recipients.map((r) => (<tr key={r.empId}><td>{r.name}</td><td>{r.department}</td>
              <td>{r.readAt ? <span className="status st-active">既読 {new Date(r.readAt).toLocaleDateString("ja-JP")}</span> : <span className="status st-overdue">未読</span>}</td>
              <td>{!r.readAt && <button className="btn-ghost sm" onClick={() => act({ action: "mark", empId: r.empId }, `${r.name}さんを既読にしました。`)}>既読にする</button>}</td></tr>))}</tbody></table></div></div>
      )}
    </div>
  );
}

function Editor({ onBack, onSaved }) {
  const [f, setF] = useState({ title: "", body: "", depts: [], requireAck: true, deadline: "" });
  const [err, setErr] = useState("");
  const tog = (d) => setF((p) => ({ ...p, depts: p.depts.includes(d) ? p.depts.filter((x) => x !== d) : [...p.depts, d] }));
  async function save() {
    if (!f.title.trim() || !f.body.trim()) return setErr("タイトルと本文を入力してください。");
    const j = await call("/api/ga/circulars", "POST", f);
    j.ok ? onSaved() : setErr("配信できませんでした。");
  }
  return (
    <div className="page ledger">
      <div className="ledger-top"><button className="back-btn" onClick={onBack}>← 社内回覧</button><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>回覧を作成</h2></div>
      <div className="form2">
        <label className="fld wide-col"><span>タイトル</span><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
        <label className="fld wide-col"><span>本文</span><textarea rows={8} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></label>
        <div className="fld wide-col"><span>配信先（選ばなければ全社）</span><div className="tabs">{DEPTS.map((d) => <button key={d} className={"tab" + (f.depts.includes(d) ? " on" : "")} style={f.depts.includes(d) ? { background: ACCENT, borderColor: ACCENT } : undefined} onClick={() => tog(d)}>{d}</button>)}</div></div>
        <label className="fld"><span>確認期限</span><input type="date" value={f.deadline} onChange={(e) => setF({ ...f, deadline: e.target.value })} /></label>
        <label className="fld"><span>「確認しました」を必須にする</span><input type="checkbox" checked={f.requireAck} onChange={(e) => setF({ ...f, requireAck: e.target.checked })} /></label>
      </div>
      {err && <p style={{ color: "#B23A48" }}>{err}</p>}
      <div className="modal-actions"><button className="btn-ghost" onClick={onBack}>キャンセル</button><button className="btn-primary" style={{ background: ACCENT }} onClick={save}>配信する</button></div>
    </div>
  );
}
