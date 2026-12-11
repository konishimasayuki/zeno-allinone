import { useEffect, useState } from "react";
import { useAuth } from "../../core/auth/AuthContext.jsx";

const ACCENT = "#B23A48";
const yen = (n) => "¥" + (Number(n) || 0).toLocaleString();
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const CLS = { 未着手: "prospect", 作成済み: "partial", 審査待ち: "prospect", 完了: "active", 期限超過: "overdue", "今日まで/期限間近": "partial" };
const NEXT = { 未着手: "作成済み", 作成済み: "提出済み", 提出済み: "完了" };

export default function Insurance() {
  const { user } = useAuth();
  const [d, setD] = useState(null);
  const [ins, setIns] = useState(undefined);
  const [form, setForm] = useState(null);
  const [filter, setFilter] = useState("すべて");

  async function load() {
    let j = await call("/api/payroll/procedures", "GET");
    if (user.company === "TEST" && j.ok && !j.data.list.length) { await fetch("/api/payroll/procedures/seed", { method: "POST", credentials: "include" }); j = await call("/api/payroll/procedures", "GET"); }
    setD(j.ok ? j.data : null);
    const i = await call("/api/payroll/insurance", "GET"); setIns(i.ok ? i.data : null);
  }
  useEffect(() => { load(); }, []);
  if (!d) return <div className="page"><p className="muted">読み込み中…</p></div>;

  const active = d.list.filter((p) => p.status !== "完了");
  const urgent = d.list.filter((p) => ["期限超過", "今日まで/期限間近"].includes(p.view));
  const shown = d.list.filter((p) => filter === "すべて" || (filter === "対応中" ? p.status !== "完了" : p.status === "完了"));
  async function advance(p) { await call(`/api/payroll/procedures/${p.id}`, "PUT", { status: NEXT[p.status] || "完了" }); load(); }
  function csv() {
    const rows = [["手続き", "社員", "発生日", "提出期限", "提出先", "状態"], ...active.map((p) => [p.type, p.empName, p.occurredAt, p.dueDate, p.to, p.status])];
    const blob = new Blob(["﻿" + rows.map((r) => r.map((v) => `"${v}"`).join(",")).join("\r\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "社保労保_手続き一覧.csv"; a.click();
  }
  const set = (k, v) => setForm((p) => ({ ...p, [k]: v }));
  async function save() { const j = await call("/api/payroll/procedures", "POST", form); if (j.ok) { setForm(null); load(); } }

  return (
    <div className="page ledger">
      <div className="ledger-top"><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>社会保険・労働保険の手続き</h2>
        <button className="btn-ghost sm" onClick={csv}>電子申請用データ（CSV）</button>
        <button className="btn-primary sm" style={{ background: ACCENT }} onClick={() => setForm({ type: d.types[0], occurredAt: d.today })}>手続きを追加</button></div>
      <div className="sl-kpis">
        <div className="sl-kpi"><span>手続き中</span><b>{active.length}件</b></div>
        <div className={"sl-kpi" + (urgent.length ? " overdue" : "")}><span>期限が近い・超過</span><b>{urgent.length}件</b></div>
        <div className="sl-kpi"><span>今月の社会保険料（会社負担）</span><b>{ins ? yen(ins.social) : "—"}</b><i>{ins ? `${ins.ym.replace("-", "年")}月分の概算` : "給与計算後に表示"}</i></div>
        <div className="sl-kpi"><span>労災・雇用保険料（概算）</span><b>{ins ? yen(ins.labor + ins.employ) : "—"}</b><i>会社負担</i></div>
      </div>
      <div className="tabs">{["すべて", "対応中", "完了"].map((t) => <button key={t} className={"tab" + (filter === t ? " on" : "")} onClick={() => setFilter(t)}>{t}</button>)}</div>
      <div className="sl-card"><div className="sl-scroll"><table className="sl-tbl" style={{ cursor: "default" }}>
        <thead><tr><th>手続き</th><th>社員</th><th>発生日</th><th>提出期限</th><th>提出先</th><th>状態</th><th /></tr></thead>
        <tbody>{shown.map((p) => (
          <tr key={p.id}><td><b>{p.type}</b></td><td>{p.empName}</td><td>{p.occurredAt.slice(5).replace("-", "/")}</td><td>{p.dueDate ? p.dueDate.slice(5).replace("-", "/") : "—"}</td><td>{p.to}</td>
            <td><span className={"status st-" + (CLS[p.view] || "prospect")}>{p.view}</span></td>
            <td>{p.status !== "完了" && <button className="btn-ghost sm" onClick={() => advance(p)}>{p.status === "未着手" ? "作成済みにする" : p.status === "作成済み" ? "提出済みにする" : "完了にする"}</button>}</td></tr>
        ))}{shown.length === 0 && <tr><td colSpan={7} className="muted">手続きはありません。</td></tr>}</tbody>
      </table></div></div>
      <div className="sl-grid2">
        <div className="sl-card"><h4>今後の予定</h4>
          <p className="sl-li"><b>7/1〜7/10</b>　算定基礎届</p><p className="sl-li"><b>6/1〜7/10</b>　労働保険の年度更新</p><p className="sl-li"><b>賞与支給後5日以内</b>　賞与支払届</p></div>
        <div className="sl-card"><h4>ご案内</h4><p style={{ fontSize: 12.5, lineHeight: 1.7, margin: 0 }}>提出期限は、届出ごとの法定の期限（取得・喪失は発生から5日以内、雇用保険の取得は翌月10日まで など）から自動で入ります。実際の申請は、e-Gov等の電子申請や社会保険労務士にお願いしてください。料率・期限は制度変更があるため、最新の情報で確認してください。</p></div>
      </div>
      {form && (
        <div className="modal-back" style={{ zIndex: 70 }} onClick={() => setForm(null)}><div className="modal" onClick={(e) => e.stopPropagation()}>
          <h3>手続きを追加</h3>
          <div className="form2">
            <label className="fld wide-col"><span>手続き</span><select value={form.type} onChange={(e) => set("type", e.target.value)}>{d.types.map((t) => <option key={t}>{t}</option>)}</select></label>
            <label className="fld"><span>社員（対象者）</span><input value={form.empName || ""} onChange={(e) => set("empName", e.target.value)} /></label>
            <label className="fld"><span>発生日（入社日・退職日など）</span><input type="date" value={form.occurredAt} onChange={(e) => set("occurredAt", e.target.value)} /></label>
          </div>
          <div className="modal-actions"><span style={{ flex: 1 }} /><button className="btn-ghost" onClick={() => setForm(null)}>キャンセル</button><button className="btn-primary" style={{ background: ACCENT }} disabled={!form.empName} onClick={save}>追加</button></div>
        </div></div>
      )}
    </div>
  );
}
