import { useEffect, useState } from "react";
import { useAuth } from "../../core/auth/AuthContext.jsx";

const ACCENT = "#B23A48";
const yen = (n) => "¥" + (Number(n) || 0).toLocaleString();
const get = (u) => fetch(u, { credentials: "include" }).then((r) => r.json());
const ymNow = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 7);
const fmt = (t) => (t ? new Date(t + 9 * 3600000).toISOString().slice(5, 16).replace("T", " ").replace("-", "/") : "—");

// 配信状況（管理者）と、自分の給与明細（社員）
export default function SlipDelivery() {
  const { user } = useAuth();
  const [tab, setTab] = useState(user.canManageUsers ? "admin" : "mine");
  return (
    <div className="page ledger">
      <div className="ledger-top"><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>明細Web配信</h2></div>
      <div className="tabs">{[["admin", "配信状況"], ["mine", "自分の明細"]].map(([k, l]) => <button key={k} className={"tab" + (tab === k ? " on" : "")} onClick={() => setTab(k)}>{l}</button>)}</div>
      {tab === "admin" ? <Admin /> : <Mine />}
    </div>
  );
}

function Admin() {
  const [ym, setYm] = useState(ymNow());
  const [d, setD] = useState(null);
  const [err, setErr] = useState(false);
  async function load() { const j = await get(`/api/payroll/salary?ym=${ym}`); if (j.ok) setD(j.data); else setErr(true); }
  useEffect(() => { load(); }, [ym]);
  if (err) return <p className="muted">この画面を見る権限がありません。</p>;
  if (!d) return <p className="muted">読み込み中…</p>;
  const delivered = d.slips.filter((s) => s.deliveredAt).length, read = d.slips.filter((s) => s.readAt).length;
  async function deliver() {
    const j = await fetch("/api/payroll/salary", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ym, action: "deliver" }) }).then((r) => r.json());
    if (!j.ok) alert(j.error === "not_approved" ? "先に給与計算で承認してください。" : "配信できませんでした。");
    load();
  }
  return (
    <>
      <div className="sl-card-h"><input type="month" value={ym} onChange={(e) => setYm(e.target.value)} style={{ border: "1px solid #d9dfea", borderRadius: 8, padding: 6 }} />
        <span style={{ flex: 1 }} /><button className="btn-primary sm" style={{ background: ACCENT }} disabled={!d.count} onClick={deliver}>承認済みの明細を配信</button></div>
      <div className="sl-kpis">
        <div className="sl-kpi"><span>対象</span><b>{d.count}名</b></div>
        <div className="sl-kpi"><span>配信済み</span><b>{delivered}名</b></div>
        <div className="sl-kpi"><span>既読</span><b>{read}名</b></div>
        <div className={"sl-kpi" + (delivered - read > 0 ? " overdue" : "")}><span>未読</span><b>{delivered - read}名</b></div>
      </div>
      <div className="sl-card"><div className="sl-scroll"><table className="sl-tbl" style={{ cursor: "default" }}>
        <thead><tr><th>社員</th><th>部署</th><th className="num">差引支給</th><th>配信</th><th>既読</th></tr></thead>
        <tbody>{d.slips.map((s) => <tr key={s.empId}><td><b>{s.name}</b></td><td>{s.department}</td><td className="num">{yen(s.calc.net)}</td>
          <td>{s.deliveredAt ? <span className="status st-active">配信済み {fmt(s.deliveredAt)}</span> : <span className="status st-prospect">未配信</span>}</td>
          <td>{s.readAt ? fmt(s.readAt) : s.deliveredAt ? <span className="status st-overdue">未読</span> : "—"}</td></tr>)}
          {!d.count && <tr><td colSpan={5} className="muted">この月の給与はまだ計算されていません。</td></tr>}</tbody>
      </table></div>
      <p className="muted" style={{ fontSize: 11.5, marginTop: 8 }}>社員は、自分の氏名（人事台帳と同じ）でログインして「自分の明細」から確認できます。</p></div>
    </>
  );
}

function Mine() {
  const [d, setD] = useState(null);
  const [open, setOpen] = useState(null);
  useEffect(() => { get("/api/payroll/myslips").then((j) => setD(j.ok ? j : { data: [], linked: false })); }, []);
  if (!d) return <p className="muted">読み込み中…</p>;
  if (!d.linked) return <div className="sl-card"><p className="muted">ログイン中の氏名に一致する社員が人事台帳にありません。人事台帳の氏名とアカウントの表示名をそろえてください。</p></div>;
  if (!d.data.length) return <div className="sl-card"><p className="muted">配信された給与明細はまだありません。</p></div>;
  async function show(s) { setOpen(s); if (!s.readAt) { await fetch("/api/payroll/myslips", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ym: s.ym }) }); } }
  const c = open?.calc;
  return (
    <div className="sl-grid2">
      <div className="sl-card"><h4>配信された明細</h4>{d.data.map((s) => <button key={s.ym} className="sl-act" onClick={() => show(s)}><span className="sl-act-b"><b>{s.ym.replace("-", "年")}月分</b><br /><span className="muted">手取り {yen(s.calc.net)}</span></span>{!s.readAt && <span className="status st-partial">新着</span>}</button>)}</div>
      {open && <div className="payslip"><div className="ps-head"><div><b>{open.name}</b></div><div className="ps-ym">{open.ym}</div></div>
        {[["基本給", c.base], ...(c.overtimePay ? [[`時間外手当（${c.otHours}h）`, c.overtimePay]] : []), ["役職手当", c.posA], ["その他手当", c.otherA], ["通勤手当", c.commute], ["総支給額", c.gross, 1], ["健康保険", c.health], ["介護保険", c.nursing], ["厚生年金", c.pension], ["雇用保険", c.employment], ["源泉所得税", c.incomeTax], ["住民税", c.residentTax], ["控除合計", c.deductionTotal, 1]].filter(([, v]) => v).map(([l, v, st]) => <div key={l} className={"ps-row" + (st ? " strong" : "")}><span>{l}</span><span>{yen(v)}</span></div>)}
        <div className="ps-net"><span>差引支給額（手取り）</span><span>{yen(c.net)}</span></div></div>}
    </div>
  );
}
