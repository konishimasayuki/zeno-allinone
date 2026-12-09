// src/core/super/SuperBackup.jsx ── 運営：バックアップの状況・手動実行・復元
//  毎日深夜2時に全社を自動でバックアップし、会社ごとに7日分を保存（Cloudflare R2・暗号化）
import { useEffect, useState } from "react";

const post = async (url, body) => {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify(body) });
  return r.json();
};
const kb = (n) => (n >= 1024 * 1024 ? (n / 1024 / 1024).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");
const fmtAt = (iso) => { if (!iso) return ""; const d = new Date(iso); return d.toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" }); };
// backups/TEST/2026-10-12_020000_manual.zeno → 2026-10-12 02:00（手動）
function label(key) {
  const name = key.split("/").pop().replace(".zeno", "");
  const m = name.match(/^(\d{4}-\d{2}-\d{2})_(\d{2})(\d{2})(\d{2})?(?:_(.+))?$/);
  if (!m) return name;
  const kind = m[5] === "manual" ? "手動" : m[5] === "before-restore" ? "復元前の自動保存" : "自動";
  return { date: `${m[1]} ${m[2]}:${m[3]}`, kind };
}

export default function SuperBackup() {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState(null);
  const [restore, setRestore] = useState(null); // { code, name, key }

  async function load() {
    const r = await fetch("/api/core/super/backup", { credentials: "include" });
    const j = await r.json();
    setData(j.ok ? j.data : { configured: false, companies: [] });
  }
  useEffect(() => { load(); }, []);

  async function run(code) {
    setBusy(code || "all"); setMsg(null);
    const j = await post("/api/core/super/backup", code ? { action: "run", code } : { action: "runAll" });
    setBusy("");
    if (j.ok) setMsg({ ok: true, text: code ? `${code} をバックアップしました（${kb(j.data.size)}）` : `全社のバックアップが終わりました${j.data.ok ? "" : "（失敗した会社があります）"}` });
    else setMsg({ ok: false, text: "バックアップに失敗しました：" + (j.message || j.error) });
    load();
  }

  if (!data) return <p className="muted">読み込み中…</p>;
  return (
    <>
      <div className="users-head">
        <h2 className="page-h" style={{ margin: 0 }}>バックアップ</h2>
        {data.configured && <button className="btn-primary sm" disabled={!!busy} onClick={() => run("")}>{busy === "all" ? "実行中…" : "全社を今すぐバックアップ"}</button>}
      </div>
      <p className="muted" style={{ fontSize: 12.5, margin: "4px 0 12px" }}>
        毎日 深夜2時に全社を自動でバックアップし、会社ごとに直近{data.keepDays}日分を保存します（保存先：Cloudflare R2、暗号化して保存）。
      </p>

      {!data.configured && (
        <div className="bk-warn">
          <b>バックアップの保存先が設定されていません。</b>
          <p>Vercel の環境変数に、R2_ACCOUNT_ID・R2_ACCESS_KEY_ID・R2_SECRET_ACCESS_KEY・R2_BUCKET・BACKUP_ENC_KEY・CRON_SECRET を設定してください。</p>
        </div>
      )}

      {data.last && (
        <div className={"bk-last" + (data.last.ok ? "" : " ng")}>
          前回の自動バックアップ：{fmtAt(data.last.at)}　{data.last.ok ? "すべて成功" : "失敗した会社があります"}
          {!data.last.ok && <ul>{data.last.results.filter((r) => !r.ok).map((r) => <li key={r.code}>{r.code}：{r.error}</li>)}</ul>}
        </div>
      )}
      {msg && <p className={msg.ok ? "login-ok" : "login-err"}>{msg.text}</p>}

      {data.companies.map((co) => (
        <div key={co.code} className="bk-company">
          <div className="bk-co-head">
            <div><b>{co.name}</b> <span className="mono muted">{co.code}</span></div>
            {data.configured && <button className="btn-ghost sm" disabled={!!busy} onClick={() => run(co.code)}>{busy === co.code ? "実行中…" : "今すぐバックアップ"}</button>}
          </div>
          {co.error && <p className="login-err">{co.error}</p>}
          {data.configured && co.backups.length === 0 && !co.error && <p className="muted" style={{ fontSize: 12.5 }}>まだバックアップがありません。</p>}
          {co.backups.length > 0 && (
            <table className="utable bk-table">
              <thead><tr><th>日時（日本時間）</th><th>種類</th><th>大きさ</th><th></th></tr></thead>
              <tbody>
                {co.backups.map((b) => {
                  const l = label(b.key);
                  return (
                    <tr key={b.key}>
                      <td className="mono">{l.date || b.key}</td>
                      <td>{l.kind || ""}</td>
                      <td>{kb(b.size)}</td>
                      <td><button className="btn-ghost sm" onClick={() => setRestore({ code: co.code, name: co.name, key: b.key, when: l.date })}>復元…</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      ))}

      {restore && <RestoreDialog target={restore} onClose={() => setRestore(null)} onDone={(text) => { setRestore(null); setMsg({ ok: true, text }); load(); }} />}
    </>
  );
}

function RestoreDialog({ target, onClose, onDone }) {
  const [mode, setMode] = useState("diff");
  const [overwrite, setOverwrite] = useState(false);
  const [preview, setPreview] = useState(null);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    let stop = false;
    setPreview(null); setErr("");
    post("/api/core/super/backup/restore", { code: target.code, key: target.key, mode, overwriteChanged: overwrite, dryRun: true }).then((j) => {
      if (stop) return;
      if (j.ok) setPreview(j.data.summary); else setErr("確認に失敗しました：" + (j.message || j.error));
    });
    return () => { stop = true; };
  }, [mode, overwrite]);

  async function run() {
    setBusy(true); setErr("");
    const j = await post("/api/core/super/backup/restore", { code: target.code, key: target.key, mode, overwriteChanged: overwrite, confirm });
    setBusy(false);
    if (j.ok) onDone(`${target.code} を ${target.when} の状態に復元しました（${mode === "replace" ? "全部入れ替え" : "差分"}）。復元前の状態も自動で保存しています。`);
    else setErr("復元に失敗しました：" + (j.message || j.error));
  }

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>バックアップから復元</h3>
        <p className="muted" style={{ fontSize: 13 }}>{target.name}（{target.code}）　{target.when} のバックアップ</p>

        <div className="bk-modes">
          <label className={"bk-mode" + (mode === "diff" ? " on" : "")}>
            <input type="radio" checked={mode === "diff"} onChange={() => setMode("diff")} />
            <span><b>差分</b><br />バックアップにあって今ないデータ（消えたデータ）を戻します。今あるデータは残ります。</span>
          </label>
          <label className={"bk-mode" + (mode === "replace" ? " on" : "")}>
            <input type="radio" checked={mode === "replace"} onChange={() => setMode("replace")} />
            <span><b>全部入れ替え</b><br />この会社のデータをすべて、バックアップの時点の状態に戻します。バックアップ後に登録・変更したデータは消えます。</span>
          </label>
        </div>
        {mode === "diff" && (
          <label className="chk-row"><input type="checkbox" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} /> 内容が変わったデータも、バックアップの内容に戻す</label>
        )}

        <div className="bk-preview">
          {!preview && !err && <span className="muted">内容を確認しています…</span>}
          {preview && (
            <table className="utable">
              <tbody>
                <tr><td>戻す（今はないデータ）</td><td className="num">{preview.add} 件</td></tr>
                <tr><td>上書きする</td><td className="num">{preview.update} 件</td></tr>
                <tr><td>一覧に戻す（項目の追加）</td><td className="num">{preview.setMerge} 件</td></tr>
                {mode === "replace" && <tr className="bk-danger"><td>削除する（バックアップ後に増えたデータ）</td><td className="num">{preview.remove} 件</td></tr>}
                <tr><td>変更しない</td><td className="num">{preview.keep} 件</td></tr>
              </tbody>
            </table>
          )}
        </div>

        <label className="fld"><span>確認のため、会社コード「{target.code}」を入力</span><input value={confirm} onChange={(e) => setConfirm(e.target.value)} /></label>
        {err && <p className="login-err">{err}</p>}
        <div className="modal-actions">
          <button className="btn-ghost" onClick={onClose}>キャンセル</button>
          <button className={mode === "replace" ? "btn-danger" : "btn-primary"} disabled={busy || !preview || confirm !== target.code} onClick={run}>{busy ? "復元中…" : "復元する"}</button>
        </div>
      </div>
    </div>
  );
}
