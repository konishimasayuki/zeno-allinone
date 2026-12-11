import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../core/auth/AuthContext.jsx";

const ACCENT = "#2A6F8E";
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const ST = { "期限切れ": "overdue", "30日以内": "overdue", "90日以内": "partial", "有効": "active", "期限なし": "prospect" };
const CATS = ["免許", "資格", "講習", "許可", "その他"];
const EMPTY = { empName: "", name: "", number: "", category: "資格", acquiredAt: "", expiresAt: "", note: "", required: false };

export default function Licenses() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState("すべて");
  const [edit, setEdit] = useState(null);
  const [renew, setRenew] = useState(null);
  const [err, setErr] = useState("");

  async function load() { const j = await call("/api/ga/licenses", "GET"); if (j.ok) { setData(j.data); return j.data; } }
  useEffect(() => {
    (async () => {
      const d = await load();
      if (d && d.list.length === 0 && user.company === "TEST") {
        await call("/api/hr/employees/seed", "POST");
        await call("/api/ga/licenses/seed", "POST");
        await load();
      }
    })();
  }, []);
  const list = data?.list || [];
  const shown = useMemo(() => (filter === "すべて" ? list : list.filter((l) => l.state === filter)), [list, filter]);

  async function save() {
    setErr("");
    const j = edit.id ? await call(`/api/ga/licenses/${edit.id}`, "PUT", edit) : await call("/api/ga/licenses", "POST", edit);
    if (!j.ok) return setErr("氏名と資格名を入力してください。");
    setEdit(null); load();
  }
  async function doRenew() {
    if (!renew.date) return;
    await call(`/api/ga/licenses/${renew.id}`, "PUT", { renew: { expiresAt: renew.date } });
    setRenew(null); load();
  }
  const kp = data?.kpi;
  return (
    <div className="page ledger">
      <div className="ledger-top">
        <h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>資格・免許の期限</h2>
        <button className="btn-primary sm" style={{ background: ACCENT }} onClick={() => setEdit({ ...EMPTY })}>資格を登録</button>
      </div>
      {!data ? <p className="muted">読み込み中…</p> : (
        <>
          <div className="sl-kpis">
            <div className={"sl-kpi" + (kp.expired ? " overdue" : "")}><span>期限切れ</span><b>{kp.expired}件</b><i>すぐ更新が必要</i></div>
            <div className={"sl-kpi" + (kp.d30 ? " overdue" : "")}><span>30日以内</span><b>{kp.d30}件</b></div>
            <div className="sl-kpi"><span>90日以内</span><b>{kp.d90}件</b></div>
            <div className="sl-kpi"><span>登録数</span><b>{kp.total}件</b><i>{kp.people}名分</i></div>
          </div>
          {(kp.expired > 0 || kp.d30 > 0) && <div className="sl-warn">期限切れ・30日以内の資格が {kp.expired + kp.d30} 件あります。更新の手続きを進めてください。</div>}
          <div className="tabs">{["すべて", "期限切れ", "30日以内", "90日以内", "有効", "期限なし"].map((t) => <button key={t} className={"tab" + (filter === t ? " on" : "")} style={filter === t ? { background: ACCENT, borderColor: ACCENT } : undefined} onClick={() => setFilter(t)}>{t}</button>)}</div>
          <div className="sl-card"><div className="sl-scroll" style={{ maxHeight: 560 }}><table className="sl-tbl">
            <thead><tr><th>氏名</th><th>資格・免許</th><th>区分</th><th>有効期限</th><th>状態</th><th></th></tr></thead>
            <tbody>{shown.map((l) => (
              <tr key={l.id}><td>{l.empName}</td><td><b>{l.name}</b>{l.required && <span className="status st-partial" style={{ marginLeft: 6 }}>業務必須</span>}<br /><span className="muted" style={{ fontSize: 11 }}>{l.number}</span></td><td>{l.category}</td>
                <td>{l.expiresAt || "—"}</td>
                <td><span className={"status st-" + ST[l.state]}>{l.state}{l.days !== null && l.days >= 0 && l.days <= 90 ? `（あと${l.days}日）` : l.days < 0 ? `（${-l.days}日超過）` : ""}</span></td>
                <td style={{ whiteSpace: "nowrap" }}>{l.expiresAt && <button className="btn-ghost sm" onClick={() => setRenew({ id: l.id, name: `${l.empName}　${l.name}`, date: "" })}>更新した</button>}{" "}
                  <button className="btn-ghost sm" onClick={() => setEdit({ ...l })}>編集</button></td></tr>))}
              {shown.length === 0 && <tr><td colSpan={6} className="muted">該当する資格はありません。</td></tr>}</tbody></table></div></div>
        </>
      )}
      {edit && (
        <div className="modal-back" onClick={() => setEdit(null)}><div className="modal" onClick={(e) => e.stopPropagation()}>
          <h3>{edit.id ? "資格を編集" : "資格を登録"}</h3>
          <div className="form2">
            <label className="fld"><span>氏名</span><input value={edit.empName} onChange={(e) => setEdit({ ...edit, empName: e.target.value })} /></label>
            <label className="fld"><span>資格・免許名</span><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
            <label className="fld"><span>区分</span><select value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
            <label className="fld"><span>番号</span><input value={edit.number} onChange={(e) => setEdit({ ...edit, number: e.target.value })} /></label>
            <label className="fld"><span>取得日</span><input type="date" value={edit.acquiredAt} onChange={(e) => setEdit({ ...edit, acquiredAt: e.target.value })} /></label>
            <label className="fld"><span>有効期限</span><input type="date" value={edit.expiresAt} onChange={(e) => setEdit({ ...edit, expiresAt: e.target.value })} /></label>
            <label className="fld"><span>業務に必須</span><input type="checkbox" checked={!!edit.required} onChange={(e) => setEdit({ ...edit, required: e.target.checked })} /></label>
          </div>
          {err && <p style={{ color: "#B23A48" }}>{err}</p>}
          <div className="modal-actions">
            {edit.id && <button className="btn-ghost danger" onClick={async () => { if (confirm("削除します。よろしいですか？")) { await call(`/api/ga/licenses/${edit.id}`, "DELETE"); setEdit(null); load(); } }}>削除</button>}
            <button className="btn-ghost" onClick={() => setEdit(null)}>キャンセル</button><button className="btn-primary" style={{ background: ACCENT }} onClick={save}>保存</button>
          </div></div></div>
      )}
      {renew && (
        <div className="modal-back" onClick={() => setRenew(null)}><div className="modal" onClick={(e) => e.stopPropagation()}>
          <h3>更新の記録</h3><p>{renew.name}</p>
          <label className="fld"><span>新しい有効期限</span><input type="date" value={renew.date} onChange={(e) => setRenew({ ...renew, date: e.target.value })} /></label>
          <div className="modal-actions"><button className="btn-ghost" onClick={() => setRenew(null)}>キャンセル</button><button className="btn-primary" style={{ background: ACCENT }} disabled={!renew.date} onClick={doRenew}>更新を記録</button></div>
        </div></div>
      )}
    </div>
  );
}
