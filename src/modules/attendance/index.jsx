import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../core/auth/AuthContext.jsx";

const ACCENT = "#4338CA";
const pad = (n) => String(n).padStart(2, "0");
const nowJst = () => new Date(Date.now() + 9 * 3600 * 1000);
const ymOf = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
const toMin = (hm) => (hm ? Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3)) : null);
const fmt = (m) => `${Math.floor(m / 60)}:${pad(m % 60)}`;
const WD = ["日", "月", "火", "水", "木", "金", "土"];

// 実働・残業（分）。所定8時間を超えた分を残業とする
function work(r) {
  const a = toMin(r.in), b = toMin(r.out);
  if (a == null || b == null || b < a) return { w: 0, ot: 0 };
  const w = Math.max(0, b - a - (r.breakMin || 0));
  return { w, ot: Math.max(0, w - 480) };
}

export default function AttendanceModule() {
  const { user } = useAuth();
  const [ym, setYm] = useState(ymOf(nowJst()));
  const [rows, setRows] = useState([]);
  const [me, setMe] = useState(null);
  const [tab, setTab] = useState("me");
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState(null);

  async function load(m = ym, all = tab === "all") {
    const r = await fetch(`/api/attendance/records?month=${m}${all ? "&all=1" : ""}`, { credentials: "include" });
    const j = await r.json();
    if (j.ok) { setRows(j.data); setMe(j.me); }
    return j;
  }
  useEffect(() => {
    (async () => {
      const j = await load();
      if (j.ok && j.data.length === 0 && user.company === "TEST" && ym === ymOf(nowJst())) {
        await fetch("/api/attendance/seed", { method: "POST", credentials: "include" });
        load();
      }
    })();
  }, []);
  useEffect(() => { load(ym, tab === "all"); }, [ym, tab]);

  const todayStr = nowJst().toISOString().slice(0, 10);
  const mine = rows.filter((r) => me && r.userId === me.id);
  const today = mine.find((r) => r.date === todayStr);

  async function punch(action) {
    setBusy(true);
    await fetch("/api/attendance/records", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
    setBusy(false);
    load();
  }

  const shiftMonth = (n) => { const [y, m] = ym.split("-").map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); setYm(ymOf(d)); };

  const sum = (list) => list.reduce((a, r) => { const x = work(r); return { days: a.days + (r.in ? 1 : 0), w: a.w + x.w, ot: a.ot + x.ot }; }, { days: 0, w: 0, ot: 0 });
  const mineSum = sum(mine);
  const byUser = useMemo(() => {
    const m = new Map();
    for (const r of rows) { if (!m.has(r.userId)) m.set(r.userId, { name: r.name, list: [] }); m.get(r.userId).list.push(r); }
    return [...m.entries()].map(([id, v]) => ({ id, name: v.name, ...sum(v.list) }));
  }, [rows]);

  const nowTime = nowJst().toISOString().slice(11, 16);
  const [ov, setOv] = useState(null);
  async function loadOv() {
    const j = await fetch("/api/attendance/overview", { credentials: "include" }).then((r) => r.json());
    setOv(j.ok ? j.data : null);
  }
  useEffect(() => { loadOv(); }, [rows.length]);
  async function decide(r, action) {
    await fetch(`/api/hr/requests/${r.id}`, { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
    loadOv();
  }
  async function closeMonth() {
    if (!confirm(`${ym.replace("-", "年")}月の勤怠を締めます。給与計算に進めます。よろしいですか？`)) return;
    const j = await fetch("/api/payroll/salary", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ym, action: "close" }) }).then((r) => r.json());
    alert(j.ok ? "勤怠を締めました。給与計算で続きを進めてください。" : "締められませんでした。");
  }

  return (
    <div className="page ledger">
      <h2 className="page-h" style={{ color: ACCENT }}>勤怠・打刻</h2>

      {ov && (
        <>
          <div className="sl-kpis">
            <div className="sl-kpi"><span>出勤中</span><b>{ov.working}名</b></div>
            <div className={"sl-kpi" + (ov.missing ? " overdue" : "")}><span>打刻漏れ</span><b>{ov.missing}件</b><i>今月・過去日の出退勤の片方なし</i></div>
            <div className="sl-kpi"><span>承認待ちの申請</span><b>{ov.pendingCount}件</b></div>
            <div className="sl-kpi"><span>今月の残業（平均）</span><b>{ov.avgOt}時間</b><i><button className="btn-ghost sm" onClick={closeMonth}>月の締めを実行</button></i></div>
          </div>
          <div className="sl-grid2">
            <div className="sl-card"><div className="sl-card-h"><h4>今日の打刻</h4></div>
              <table className="sl-tbl" style={{ cursor: "default" }}><thead><tr><th>社員</th><th>出勤</th><th>退勤</th><th>状態</th></tr></thead>
                <tbody>{ov.todays.map((r, i) => <tr key={i}><td><b>{r.name}</b></td><td>{r.in || "—"}</td><td>{r.out || "—"}</td><td><span className={"status st-" + (r.state === "勤務中" ? "active" : r.state === "退勤済" ? "prospect" : "overdue")}>{r.state}</span></td></tr>)}
                  {!ov.todays.length && <tr><td colSpan={4} className="muted">今日の打刻はまだありません。</td></tr>}</tbody></table></div>
            <div className="sl-card"><div className="sl-card-h"><h4>承認待ちの申請</h4></div>
              {ov.pending.map((r) => <div key={r.id} className="sl-li" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}><span><b>{r.type}</b>　{r.empName}<br /><span className="muted" style={{ fontSize: 12 }}>{r.detail || r.from}</span></span><button className="btn-primary sm" style={{ background: "#16202e" }} onClick={() => decide(r, "approve")}>承認</button></div>)}
              {!ov.pending.length && <p className="muted">承認待ちはありません。</p>}
              {ov.missingList.length > 0 && <><h4 style={{ marginTop: 10 }}>打刻漏れ</h4>{ov.missingList.map((r, i) => <p key={i} className="sl-li" style={{ fontSize: 12.5 }}>{r.date.slice(5).replace("-", "/")}　{r.name}（{r.in || "—"} 〜 {r.out || "—"}）</p>)}</>}</div>
          </div>
        </>
      )}
      <div className="punch-card">
        <div>
          <div className="punch-date">{todayStr}（{WD[nowJst().getUTCDay()]}）</div>
          <div className="punch-state">
            {!today?.in ? "未出勤" : !today.out ? `出勤中（${today.in} 〜）` : `退勤済み（${today.in} 〜 ${today.out}）`}
          </div>
        </div>
        <div className="punch-btns">
          <button className="btn-primary" disabled={busy || !!today?.in} onClick={() => punch("in")}>出勤</button>
          <button className="btn-primary" style={{ background: "#B23A48" }} disabled={busy || !today?.in || !!today?.out} onClick={() => punch("out")}>退勤</button>
        </div>
      </div>

      <div className="ledger-top">
        <div className="tabs" style={{ margin: 0 }}>
          <button className={"tab" + (tab === "me" ? " on" : "")} onClick={() => setTab("me")}>自分の勤怠</button>
          {me?.admin && <button className={"tab" + (tab === "all" ? " on" : "")} onClick={() => setTab("all")}>全員の集計</button>}
        </div>
        <div className="month-nav">
          <button className="back-btn" onClick={() => shiftMonth(-1)}>＜</button><b>{ym.replace("-", "年")}月</b><button className="back-btn" onClick={() => shiftMonth(1)}>＞</button>
        </div>
      </div>

      {tab === "me" ? (
        <>
          <div className="stat-pills">
            <span className="pill total">出勤 {mineSum.days}日</span>
            <span className="pill">実働 {fmt(mineSum.w)}</span>
            <span className={"pill" + (mineSum.ot > 45 * 60 ? " on-warn" : "")}>残業 {fmt(mineSum.ot)}</span>
          </div>
          <div className="tbl-wrap">
            <table className="data-tbl">
              <thead><tr><th>日付</th><th>出勤</th><th>退勤</th><th>休憩</th><th>実働</th><th>残業</th><th></th></tr></thead>
              <tbody>
                {mine.map((r) => { const x = work(r); const d = new Date(r.date + "T00:00:00Z");
                  return (
                    <tr key={r.date}>
                      <td>{r.date.slice(5).replace("-", "/")}（{WD[d.getUTCDay()]}）</td><td>{r.in || "—"}</td><td>{r.out || "—"}</td><td>{r.breakMin}分</td>
                      <td>{x.w ? fmt(x.w) : "—"}</td><td className={x.ot ? "ot" : ""}>{x.ot ? fmt(x.ot) : "—"}</td>
                      <td><button className="btn-ghost" style={{ padding: "3px 10px" }} onClick={() => setEdit(r)}>修正</button></td>
                    </tr>
                  ); })}
                {mine.length === 0 && <tr><td colSpan={7} className="muted">この月の記録はありません。</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="tbl-wrap">
          <table className="data-tbl">
            <thead><tr><th>氏名</th><th>出勤日数</th><th>実働合計</th><th>残業合計</th></tr></thead>
            <tbody>
              {byUser.map((u) => (
                <tr key={u.id}><td>{u.name}</td><td>{u.days}日</td><td>{fmt(u.w)}</td>
                  <td className={u.ot > 45 * 60 ? "ot" : ""}>{fmt(u.ot)}{u.ot > 45 * 60 ? "　※45時間超" : ""}</td></tr>
              ))}
              {byUser.length === 0 && <tr><td colSpan={4} className="muted">記録がありません。</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted" style={{ fontSize: 12 }}>所定労働時間は1日8時間で計算し、超えた分を残業としています（現在時刻 {nowTime}）。</p>
      {edit && <EditModal rec={edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); load(); }} />}
    </div>
  );
}

function EditModal({ rec, onClose, onDone }) {
  const [f, setF] = useState({ in: rec.in || "", out: rec.out || "", breakMin: rec.breakMin ?? 60, note: rec.note || "" });
  async function save() {
    await fetch("/api/attendance/records", { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...f, date: rec.date, userId: rec.userId, name: rec.name }) });
    onDone();
  }
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal narrow" style={{ maxWidth: 360 }} onClick={(e) => e.stopPropagation()}>
        <h3>{rec.date} の修正</h3>
        <label className="fld"><span>出勤</span><input type="time" value={f.in} onChange={(e) => setF({ ...f, in: e.target.value })} /></label>
        <label className="fld"><span>退勤</span><input type="time" value={f.out} onChange={(e) => setF({ ...f, out: e.target.value })} /></label>
        <label className="fld"><span>休憩（分）</span><input type="number" value={f.breakMin} onChange={(e) => setF({ ...f, breakMin: e.target.value })} /></label>
        <label className="fld"><span>備考</span><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
        <div className="modal-actions"><button className="btn-ghost" onClick={onClose}>閉じる</button><button className="btn-primary" onClick={save}>保存</button></div>
      </div>
    </div>
  );
}
