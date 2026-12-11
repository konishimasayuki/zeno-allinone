import { useEffect, useState } from "react";
import { useAuth } from "../../core/auth/AuthContext.jsx";

const ACCENT = "#B23A48";
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const COL = { 超過: "#B23A48", 見込み超過: "#D9822B", 注意: "#D9B42B", OK: "#16202e" };

export default function Overtime() {
  const { user } = useAuth();
  const [ym, setYm] = useState(new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 7));
  const [d, setD] = useState(null);
  const [edit, setEdit] = useState(null);
  async function load() {
    let j = await call(`/api/payroll/overtime?ym=${ym}`, "GET");
    if (user.company === "TEST" && j.ok && !j.data.rows.length) { await fetch("/api/attendance/seed", { method: "POST", credentials: "include" }); j = await call(`/api/payroll/overtime?ym=${ym}`, "GET"); }
    setD(j.ok ? j.data : null);
  }
  useEffect(() => { load(); }, [ym]);
  if (!d) return <div className="page"><p className="muted">読み込み中…</p></div>;
  const a = d.agreement, max = Math.max(a.monthLimit, ...d.rows.map((r) => r.month));
  function csv() {
    const rows = [["社員", "今月の残業(h)", "月末見込み(h)", "年累計(h)", "45h超の月数", "判定"], ...d.rows.map((r) => [r.name, r.month, r.projected, r.year, r.monthsOver, r.level])];
    const blob = new Blob(["﻿" + rows.map((r) => r.map((v) => `"${v}"`).join(",")).join("\r\n")], { type: "text/csv" });
    const x = document.createElement("a"); x.href = URL.createObjectURL(blob); x.download = `残業時間_${ym}.csv`; x.click();
  }
  return (
    <div className="page ledger">
      <div className="ledger-top"><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>残業・36協定の管理</h2>
        <input type="month" value={ym} onChange={(e) => setYm(e.target.value)} style={{ border: "1px solid #d9dfea", borderRadius: 8, padding: 6 }} />
        <button className="btn-primary sm" style={{ background: ACCENT }} onClick={csv}>レポート出力</button></div>
      <div className="sl-kpis">
        <div className="sl-kpi"><span>平均残業</span><b>{d.kpi.avg}時間</b></div>
        <div className={"sl-kpi" + (d.kpi.over ? " overdue" : "")}><span>月{a.monthLimit}時間を超える（見込み）</span><b>{d.kpi.over}名</b></div>
        <div className="sl-kpi"><span>80時間超</span><b>{d.kpi.over80}名</b></div>
        <div className="sl-kpi"><span>年{a.yearLimit}時間に近い</span><b>{d.kpi.yearNear}名</b></div>
      </div>
      <div className="sl-grid2">
        <div className="sl-card"><div className="sl-card-h"><h4>社員別の残業時間</h4><span className="muted" style={{ fontSize: 12 }}>上限 {a.monthLimit}h</span></div>
          {d.rows.length === 0 && <p className="muted">この月の勤怠がありません。</p>}
          {d.rows.map((r) => (
            <div key={r.userId} style={{ margin: "8px 0" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}><span>{r.name}</span><b style={{ color: COL[r.level] }}>{r.month}h <small className="muted">（見込み {r.projected}h・年 {r.year}h）</small></b></div>
              <div className="ot-bar" style={{ position: "relative" }}><i style={{ width: `${Math.min(100, r.month / max * 100)}%`, background: COL[r.level] }} /><span style={{ position: "absolute", left: `${a.monthLimit / max * 100}%`, top: -2, bottom: -2, width: 2, background: "#B23A48" }} /></div>
            </div>
          ))}
        </div>
        <div>
          <div className="sl-card"><div className="sl-card-h"><h4>36協定</h4><button className="btn-ghost sm" onClick={() => setEdit({ ...a })}>編集</button></div>
            {[["月の上限", `${a.monthLimit}時間`], ["年の上限", `${a.yearLimit}時間`], ["特別条項", a.special], ["特別条項の上限", `月${a.specialMonth}時間未満・年${a.specialYear}時間`], ["協定の有効期限", a.validUntil || "未登録"]].map(([k, v]) => <p key={k} className="sl-li" style={{ display: "flex", justifyContent: "space-between" }}><span className="muted">{k}</span><span>{v}</span></p>)}</div>
          <div className="sl-card"><h4>AIのひとこと</h4><p style={{ fontSize: 13, lineHeight: 1.7, margin: 0 }}>{d.tip}</p>
            <p className="muted" style={{ fontSize: 11.5, marginTop: 6 }}>残業は勤怠の「所定8時間を超えた分」で集計しています。年は4月起算の累計です。月末見込みは平日の経過日数から出した推計です。</p></div>
        </div>
      </div>
      {edit && (
        <div className="modal-back" style={{ zIndex: 70 }} onClick={() => setEdit(null)}><div className="modal" onClick={(e) => e.stopPropagation()}>
          <h3>36協定の登録</h3>
          <div className="form2">
            {[["monthLimit", "月の上限（時間）"], ["yearLimit", "年の上限（時間）"], ["specialMonth", "特別条項 月（時間未満）"], ["specialYear", "特別条項 年（時間）"]].map(([k, l]) => <label key={k} className="fld"><span>{l}</span><input type="number" value={edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} /></label>)}
            <label className="fld wide-col"><span>特別条項（内容）</span><input value={edit.special} onChange={(e) => setEdit({ ...edit, special: e.target.value })} /></label>
            <label className="fld"><span>協定の有効期限</span><input type="date" value={edit.validUntil || ""} onChange={(e) => setEdit({ ...edit, validUntil: e.target.value })} /></label>
          </div>
          <div className="modal-actions"><span style={{ flex: 1 }} /><button className="btn-ghost" onClick={() => setEdit(null)}>キャンセル</button><button className="btn-primary" style={{ background: ACCENT }} onClick={async () => { await call("/api/payroll/overtime", "PUT", edit); setEdit(null); load(); }}>保存</button></div>
        </div></div>
      )}
    </div>
  );
}
