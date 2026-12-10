// src/core/settings/UsersPage.jsx ── 社員アカウント・権限（アカウント一覧／権限のテンプレート／ログイン履歴）
import { useEffect, useState } from "react";
import { MODULES } from "../modules.js";
import { ROLES } from "../roles.js";
import { useAuth } from "../auth/AuthContext.jsx";

const SCREENS = MODULES.filter((m) => m.id !== "settings");
const dt = (ms) => (ms ? new Date(ms).toLocaleString("ja-JP", { month: "2-digit", day: "numeric", hour: "2-digit", minute: "2-digit" }).replace(/\//g, "/") : "—");
const roleLabel = (u) => u.role || (u.canManageUsers ? "管理者" : "個別設定");

// 権限の一覧表（画面ごとの 見る / 編集）
function Matrix({ title, view = [], edit = [] }) {
  return (
    <section className="st-card">
      <h3>権限：{title}</h3>
      <table className="st-table mx">
        <thead><tr><th>画面</th><th>見る</th><th>編集</th></tr></thead>
        <tbody>
          {SCREENS.map((m) => {
            const e = edit.includes(m.id), v = e || view.includes(m.id);
            return <tr key={m.id}><td>{m.label}</td><td>{v ? "✓" : "—"}</td><td>{e ? "✓" : "—"}</td></tr>;
          })}
        </tbody>
      </table>
    </section>
  );
}

export default function UsersPage({ enabledModules = [] }) {
  const [tab, setTab] = useState("accounts");
  const [users, setUsers] = useState([]);
  const [log, setLog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState(null);
  const [sel, setSel] = useState(null);
  const [roleSel, setRoleSel] = useState("manager");
  const { user: me } = useAuth();

  async function load() {
    setLoading(true);
    const r = await fetch("/api/core/users", { credentials: "include" });
    const j = await r.json();
    setUsers(j.ok ? j.data : []);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (tab !== "log") return;
    (async () => { const r = await fetch("/api/core/users/loginlog", { credentials: "include" }); const j = await r.json(); setLog(j.ok ? j.data : []); })();
  }, [tab]);

  const cur = users.find((u) => u.id === sel) || users[0];
  const nameOf = (id) => users.find((u) => u.id === id)?.name || id;

  return (
    <div className="st-users">
      <div className="st-bar">
        <div className="st-pills">
          {[["accounts", "アカウント"], ["roles", "権限のテンプレート"], ["log", "ログイン履歴"]].map(([k, l]) => (
            <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>
          ))}
        </div>
        <button className="btn-primary sm" onClick={() => setShowAdd(true)}>アカウントを追加</button>
      </div>

      {tab === "accounts" && (
        <div className="st-two users">
          <section className="st-card">
            <h3>アカウント一覧</h3>
            {loading ? <p className="muted">読み込み中…</p> : (
              <div className="utable-wrap">
                <table className="st-table">
                  <thead><tr><th>社員</th><th>ログインID</th><th>権限</th><th>最終ログイン</th><th>状態</th></tr></thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id} className={"sx-row" + (cur?.id === u.id ? " sel" : "") + (u.isActive ? "" : " u-off")} onClick={() => setSel(u.id)} onDoubleClick={() => setEditing(u)}>
                        <td><b>{u.name}</b>{u.id === me.id ? <small className="st-me">自分</small> : null}</td>
                        <td className="mono">{u.id}</td>
                        <td>{roleLabel(u)}</td>
                        <td>{dt(u.lastLogin)}</td>
                        <td><span className={"st-badge " + (u.isActive ? "ok" : "off")}>{u.isActive ? "有効" : "停止中"}</span></td>
                      </tr>
                    ))}
                    {users.length === 0 && <tr><td colSpan={5} className="muted">アカウントがありません</td></tr>}
                  </tbody>
                </table>
              </div>
            )}
            <p className="muted" style={{ fontSize: 12, margin: "10px 0 0" }}>行を選ぶと右に権限を表示します。{cur && <>　<button className="st-link" onClick={() => setEditing(cur)}>{cur.name}さんを編集</button></>}</p>
          </section>
          {cur && <Matrix title={roleLabel(cur)} view={cur.allowedModules} edit={cur.editModules} />}
        </div>
      )}

      {tab === "roles" && (
        <div className="st-two users">
          <section className="st-card">
            <h3>権限のテンプレート</h3>
            <table className="st-table">
              <thead><tr><th>権限</th><th>編集できる画面</th><th>見るだけの画面</th></tr></thead>
              <tbody>
                {Object.entries(ROLES).map(([k, r]) => (
                  <tr key={k} className={"sx-row" + (roleSel === k ? " sel" : "")} onClick={() => setRoleSel(k)}>
                    <td><b>{r.label}</b></td>
                    <td>{r.edit.filter((id) => id !== "settings").length}画面</td>
                    <td>{r.view.length}画面</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="muted" style={{ fontSize: 12, margin: "10px 0 0" }}>アカウントの追加・編集で権限を選ぶと、このテンプレートの内容が入ります（あとで画面ごとに調整できます）。</p>
          </section>
          <Matrix title={ROLES[roleSel].label} view={ROLES[roleSel].view} edit={ROLES[roleSel].edit} />
        </div>
      )}

      {tab === "log" && (
        <section className="st-card">
          <h3>ログイン履歴（新しい順・直近100件）</h3>
          <div className="utable-wrap">
            <table className="st-table">
              <thead><tr><th>日時</th><th>ログインID</th><th>社員</th><th>結果</th><th>端末</th></tr></thead>
              <tbody>
                {log.map((l, i) => (
                  <tr key={i}>
                    <td>{dt(l.at)}</td><td className="mono">{l.id}</td><td>{nameOf(l.id)}</td>
                    <td><span className={"st-badge " + (l.ok ? "ok" : "warn")}>{l.ok ? "成功" : "失敗"}</span></td>
                    <td className="muted" style={{ fontSize: 11.5 }}>{/iPhone|Android/.test(l.ua) ? "スマートフォン" : /iPad/.test(l.ua) ? "タブレット" : l.ua ? "PC" : ""}</td>
                  </tr>
                ))}
                {log.length === 0 && <tr><td colSpan={5} className="muted">履歴がありません</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {editing && <EditUser target={editing} isSelf={editing.id === me.id} enabledModules={enabledModules} onClose={() => setEditing(null)} onDone={() => { setEditing(null); load(); }} />}
      {showAdd && <AddUser enabledModules={enabledModules} onClose={() => setShowAdd(false)} onDone={() => { setShowAdd(false); load(); }} />}
    </div>
  );
}

// 権限の選択（テンプレート＋画面ごとの 見る/編集）
function PermEditor({ enabledModules, role, setRole, view, setView, edit, setEdit, canMng, setCanMng, isSelf }) {
  const screens = SCREENS.filter((m) => enabledModules.includes(m.id));
  function applyRole(k) {
    setRole(k ? ROLES[k].label : "");
    if (!k) return;
    const r = ROLES[k];
    const e = r.edit.filter((id) => enabledModules.includes(id));
    setEdit(e);
    setView([...new Set([...e, ...r.view.filter((id) => enabledModules.includes(id))])]);
    if (!isSelf) setCanMng(r.canManageUsers);
  }
  const current = Object.entries(ROLES).find(([, r]) => r.label === role)?.[0] || "";
  return (
    <>
      <label className="fld"><span>権限（テンプレート）</span>
        <select value={current} onChange={(e) => applyRole(e.target.value)}>
          <option value="">個別に設定</option>
          {Object.entries(ROLES).map(([k, r]) => <option key={k} value={k}>{r.label}</option>)}
        </select>
      </label>
      <table className="st-table mx" style={{ marginBottom: 8 }}>
        <thead><tr><th>画面</th><th>見る</th><th>編集</th></tr></thead>
        <tbody>
          {screens.map((m) => (
            <tr key={m.id}>
              <td>{m.label}</td>
              <td><input type="checkbox" checked={view.includes(m.id)} onChange={(e) => { setRole(""); setView(e.target.checked ? [...view, m.id] : view.filter((x) => x !== m.id)); if (!e.target.checked) setEdit(edit.filter((x) => x !== m.id)); }} /></td>
              <td><input type="checkbox" checked={edit.includes(m.id)} onChange={(e) => { setRole(""); setEdit(e.target.checked ? [...edit, m.id] : edit.filter((x) => x !== m.id)); if (e.target.checked && !view.includes(m.id)) setView([...view, m.id]); }} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <label className="chk-row">
        <input type="checkbox" checked={canMng} disabled={isSelf} onChange={(e) => { setRole(""); setCanMng(e.target.checked); }} />
        <span>アカウント・会社情報の管理を許可する{isSelf ? "（自分自身は変更不可）" : ""}</span>
      </label>
    </>
  );
}

function AddUser({ enabledModules, onClose, onDone }) {
  const [loginId, setLoginId] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("");
  const [view, setView] = useState([]);
  const [edit, setEdit] = useState([]);
  const [canMng, setCanMng] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    setErr(""); setBusy(true);
    const r = await fetch("/api/core/users", {
      method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
      body: JSON.stringify({ loginId: loginId.trim(), name, password, role, allowedModules: view, editModules: edit, canManageUsers: canMng }),
    });
    const j = await r.json(); setBusy(false);
    if (!j.ok) return setErr(j.error === "exists" ? "そのIDは既に使われています" : "登録に失敗しました");
    onDone();
  }
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>アカウントを追加</h3>
        <label className="fld"><span>ログインID</span><input value={loginId} onChange={(e) => setLoginId(e.target.value)} /></label>
        <label className="fld"><span>社員名</span><input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="fld"><span>初期パスワード</span><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <PermEditor enabledModules={enabledModules} role={role} setRole={setRole} view={view} setView={setView} edit={edit} setEdit={setEdit} canMng={canMng} setCanMng={setCanMng} />
        {err && <p className="login-err">{err}</p>}
        <div className="modal-actions">
          <button className="btn-ghost" onClick={onClose}>キャンセル</button>
          <button className="btn-primary" disabled={busy || !loginId || !password} onClick={save}>{busy ? "登録中…" : "登録"}</button>
        </div>
      </div>
    </div>
  );
}

const USER_ERR = {
  self_admin: "自分自身の管理権限は外せません",
  self_stop: "自分自身は停止できません",
  self_delete: "自分自身は削除できません",
  last_admin: "有効な管理者が1人もいなくなるため変更できません",
  weak_password: "パスワードは6文字以上にしてください",
  not_found: "アカウントが見つかりません",
};

function EditUser({ target, isSelf, enabledModules, onClose, onDone }) {
  const [name, setName] = useState(target.name);
  const [role, setRole] = useState(target.role || "");
  const [view, setView] = useState(target.allowedModules);
  const [edit, setEdit] = useState(target.editModules || target.allowedModules);
  const [canMng, setCanMng] = useState(target.canManageUsers);
  const [isActive, setIsActive] = useState(target.isActive);
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    setErr(""); setBusy(true);
    const body = { name, role, allowedModules: view, editModules: edit, canManageUsers: canMng, isActive };
    if (password) body.password = password;
    const r = await fetch(`/api/core/users/${encodeURIComponent(target.id)}`, { method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify(body) });
    const j = await r.json(); setBusy(false);
    if (!j.ok) return setErr(USER_ERR[j.error] || "保存に失敗しました");
    onDone();
  }
  async function remove() {
    if (!confirm(`アカウント「${target.name}（${target.id}）」を削除しますか？\nこの操作は元に戻せません。`)) return;
    setErr(""); setBusy(true);
    const r = await fetch(`/api/core/users/${encodeURIComponent(target.id)}`, { method: "DELETE", credentials: "include" });
    const j = await r.json(); setBusy(false);
    if (!j.ok) return setErr(USER_ERR[j.error] || "削除に失敗しました");
    onDone();
  }
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>アカウントの編集　<span className="mono" style={{ fontSize: 14 }}>{target.id}</span></h3>
        <label className="fld"><span>社員名</span><input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <PermEditor enabledModules={enabledModules} role={role} setRole={setRole} view={view} setView={setView} edit={edit} setEdit={setEdit} canMng={canMng} setCanMng={setCanMng} isSelf={isSelf} />
        <label className="chk-row">
          <input type="checkbox" checked={isActive} disabled={isSelf} onChange={(e) => setIsActive(e.target.checked)} />
          <span>有効（外すと停止：ログインできなくなります）{isSelf ? "（自分自身は変更不可）" : ""}</span>
        </label>
        <label className="fld"><span>パスワード再設定（変更する場合のみ・6文字以上）</span>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" /></label>
        {err && <p className="login-err">{err}</p>}
        <div className="modal-actions">
          {!isSelf && <button className="btn-ghost danger" disabled={busy} onClick={remove}>削除</button>}
          <span style={{ flex: 1 }} />
          <button className="btn-ghost" onClick={onClose}>キャンセル</button>
          <button className="btn-primary" disabled={busy || !name} onClick={save}>{busy ? "保存中…" : "保存"}</button>
        </div>
      </div>
    </div>
  );
}
