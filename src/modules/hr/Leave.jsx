import { useEffect, useState } from "react";

const ACCENT = "#6A34A0";
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const TYPE_CLS = { 有給休暇: "active", 打刻修正: "partial", シフト交代: "prospect", 特別休暇: "overdue" };
const md = (d) => (d ? d.slice(5).replace("-", "/") : "—");

export default function Leave() {
  const [tab, setTab] = useState("pending");
  const [d, setD] = useState(null);
  const [lv, setLv] = useState(null);
  const [form, setForm] = useState(null);
  const [setting, setSetting] = useState(null);
  const [emps, setEmps] = useState([]);

  async function load() {
    let j = await call("/api/hr/requests?status=all", "GET");
    if (j.ok && !j.data.list.length) {
      await fetch("/api/hr/employees/seed", { method: "POST", credentials: "include" });
      await fetch("/api/hr/requests/seed", { method: "POST", credentials: "include" });
      j = await call("/api/hr/requests?status=all", "GET");
    }
    setD(j.ok ? j.data : null);
    const l = await call("/api/hr/leave", "GET"); setLv(l.ok ? l.data : null);
  }
  useEffect(() => { load(); call("/api/hr/employees", "GET").then((j) => j.ok && setEmps(j.data.filter((e) => e.status === "在籍"))); }, []);
  if (!d) return <div className="page"><p className="muted">読み込み中…</p></div>;

  const list = d.list.filter((r) => (tab === "pending" ? r.status === "承認待ち" : true));
  async function act(r, action) { const j = await call(`/api/hr/requests/${r.id}`, "PUT", { action }); if (!j.ok) alert("処理できませんでした。"); load(); }
  const set = (k, v) => setForm((p) => ({ ...p, [k]: v }));
  async function submit() {
    const e = emps.find((x) => x.id === form.empId);
    const j = await call("/api/hr/requests", "POST", { ...form, empName: e?.name || form.empName });
    if (j.ok) { setForm(null); load(); }
  }

  return (
    <div className="page ledger">
      <div className="ledger-top"><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>休暇・各種申請</h2>
        <button className="btn-ghost sm" onClick={async () => setSetting((await call("/api/hr/requests/settings", "GET")).data)}>申請フォームの設定</button>
        <button className="btn-primary sm" style={{ background: ACCENT }} onClick={() => setForm({ type: d.types.find((t) => t.enabled)?.name, empId: emps[0]?.id, from: "", to: "", detail: "" })}>申請を追加</button></div>
      <div className="sl-kpis">
        <div className="sl-kpi"><span>承認待ち</span><b>{lv?.kpi.pending ?? d.pending}件</b></div>
        <div className="sl-kpi"><span>今月の有給取得</span><b>{lv?.kpi.monthTaken ?? 0}日</b></div>
        <div className={"sl-kpi" + (lv?.kpi.shortage ? " overdue" : "")}><span>年5日の取得義務</span><b>未達 {lv?.kpi.shortage ?? 0}名</b><i>期限 {lv?.kpi.deadline?.slice(5).replace("-", "/")}</i></div>
        <div className="sl-kpi"><span>平均の取得日数</span><b>{lv?.kpi.avgTaken ?? 0}日</b><i>10日以上付与の社員</i></div>
      </div>
      <div className="tabs">{[["pending", "承認待ち"], ["all", "すべての申請"], ["ledger", "有給の取得状況"]].map(([k, l]) => <button key={k} className={"tab" + (tab === k ? " on" : "")} onClick={() => setTab(k)} style={tab === k ? { background: ACCENT, borderColor: ACCENT } : undefined}>{l}</button>)}</div>

      {tab !== "ledger" ? (
        <div className="sl-card"><div className="sl-scroll"><table className="sl-tbl" style={{ cursor: "default" }}>
          <thead><tr><th>申請日</th><th>申請者</th><th>種類</th><th>内容</th><th>承認の流れ</th><th /></tr></thead>
          <tbody>{list.map((r) => (
            <tr key={r.id}><td>{md(r.filedAt)}</td><td><b>{r.empName}</b></td><td><span className={"status st-" + TYPE_CLS[r.type]}>{r.type}</span></td>
              <td>{r.from ? `${md(r.from)}${r.to && r.to !== r.from ? "〜" + md(r.to) : ""}${r.days ? `（${r.days}日）` : ""}` : ""} {r.detail}</td>
              <td>{r.chain.map((c, i) => <span key={i} style={{ color: r.status === "承認済み" || i < r.step ? "#0B6E52" : i === r.step && r.status === "承認待ち" ? "#16202e" : "#9aa3b2", fontWeight: i === r.step && r.status === "承認待ち" ? 700 : 400 }}>{i ? " → " : ""}{c}{(r.status === "承認済み" || i < r.step) && "✓"}</span>)}{r.status === "却下" && <span className="status st-overdue" style={{ marginLeft: 6 }}>却下</span>}</td>
              <td style={{ whiteSpace: "nowrap" }}>{r.status === "承認待ち" ? <><button className="btn-primary sm" style={{ background: "#16202e" }} onClick={() => act(r, "approve")}>{r.chain[r.step]}として承認</button> <button className="btn-ghost sm" onClick={() => act(r, "reject")}>却下</button></> : r.status === "承認済み" ? <span className="status st-active">承認済み</span> : null}</td></tr>
          ))}{!list.length && <tr><td colSpan={6} className="muted">申請はありません。</td></tr>}</tbody>
        </table></div>
        <p className="muted" style={{ fontSize: 11.5, marginTop: 8 }}>有給休暇が最後まで承認されると、シフト表の該当日が「有」になります。承認者の順番は「申請フォームの設定」で変更できます。</p></div>
      ) : (
        <div className="sl-card"><div className="sl-card-h"><h4>有給の取得状況（{lv?.fyStart.slice(0, 4)}年度）</h4><span className="muted" style={{ fontSize: 12 }}>付与10日以上の社員は年5日の取得が義務です</span></div>
          {(lv?.rows || []).slice(0, 30).map((r) => (
            <div key={r.empId} style={{ margin: "8px 0" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}><span>{r.name} <span className="muted">{r.department}</span></span><b style={{ color: r.shortage ? "#B23A48" : "#16202e" }}>{r.taken}日 / {r.granted}日{r.shortage && "　未達"}</b></div>
              <div className="ot-bar"><i style={{ width: `${Math.min(100, r.rate)}%`, background: r.shortage ? "#B23A48" : ACCENT }} /></div>
            </div>
          ))}
          <p className="muted" style={{ fontSize: 11.5 }}>付与日数は勤続年数による法定の目安（パートは週3日勤務の目安）で計算しています。個別の契約に応じて確認してください。</p></div>
      )}

      {form && (
        <div className="modal-back" style={{ zIndex: 70 }} onClick={() => setForm(null)}><div className="modal" onClick={(e) => e.stopPropagation()}>
          <h3>申請を追加</h3>
          <div className="form2">
            <label className="fld"><span>種類</span><select value={form.type} onChange={(e) => set("type", e.target.value)}>{d.types.filter((t) => t.enabled).map((t) => <option key={t.name}>{t.name}</option>)}</select></label>
            <label className="fld"><span>申請者</span><select value={form.empId} onChange={(e) => set("empId", e.target.value)}>{emps.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
            <label className="fld"><span>開始日</span><input type="date" value={form.from} onChange={(e) => set("from", e.target.value)} /></label>
            <label className="fld"><span>終了日</span><input type="date" value={form.to} onChange={(e) => set("to", e.target.value)} /></label>
            <label className="fld wide-col"><span>内容</span><input value={form.detail} onChange={(e) => set("detail", e.target.value)} /></label>
          </div>
          <div className="modal-actions"><span style={{ flex: 1 }} /><button className="btn-ghost" onClick={() => setForm(null)}>キャンセル</button><button className="btn-primary" style={{ background: ACCENT }} disabled={!form.empId} onClick={submit}>申請する</button></div>
        </div></div>
      )}
      {setting && (
        <div className="modal-back" style={{ zIndex: 70 }} onClick={() => setSetting(null)}><div className="modal" onClick={(e) => e.stopPropagation()}>
          <h3>申請フォームの設定</h3>
          <p className="muted" style={{ fontSize: 12 }}>承認者は「→」でつなぐ順番どおりに承認されます。</p>
          {setting.map((t, i) => (
            <div key={i} className="sl-li" style={{ display: "grid", gridTemplateColumns: "100px 1fr 60px", gap: 6, alignItems: "center" }}>
              <input value={t.name} onChange={(e) => setSetting(setting.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))} />
              <input value={t.chain.join(" → ")} onChange={(e) => setSetting(setting.map((x, k) => (k === i ? { ...x, chain: e.target.value.split(/[→>,、]/).map((s) => s.trim()) } : x)))} />
              <label><input type="checkbox" checked={t.enabled} onChange={(e) => setSetting(setting.map((x, k) => (k === i ? { ...x, enabled: e.target.checked } : x)))} /> 使う</label>
            </div>
          ))}
          <button className="btn-ghost sm" onClick={() => setSetting([...setting, { name: "新しい申請", enabled: true, chain: ["店長"] }])}>種類を追加</button>
          <div className="modal-actions"><span style={{ flex: 1 }} /><button className="btn-ghost" onClick={() => setSetting(null)}>閉じる</button>
            <button className="btn-primary" style={{ background: ACCENT }} onClick={async () => { await call("/api/hr/requests/settings", "PUT", { types: setting }); setSetting(null); load(); }}>保存</button></div>
        </div></div>
      )}
    </div>
  );
}
