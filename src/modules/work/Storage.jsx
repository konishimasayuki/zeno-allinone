import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../../core/auth/AuthContext.jsx";

const ACCENT = "#BE185D";
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const size = (n) => (!n ? "—" : n < 1024 ? n + "B" : n < 1048576 ? Math.round(n / 1024) + "KB" : (n / 1048576).toFixed(1) + "MB");
const toB64 = (f) => new Promise((ok, ng) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] || ""); r.onerror = ng; r.readAsDataURL(f); });

export default function Storage() {
  const { user } = useAuth();
  const [d, setD] = useState(null);
  const [folder, setFolder] = useState("すべて");
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState("");
  const [upFolder, setUpFolder] = useState("社内文書");
  const input = useRef(null);

  async function load() { const j = await call("/api/work/files", "GET"); if (j.ok) setD(j.data); }
  useEffect(() => { load(); }, []);

  const list = useMemo(() => {
    if (!d) return [];
    const kw = q.trim().toLowerCase();
    return d.files.filter((f) => (folder === "すべて" || f.folder === folder) && (!kw || [f.name, f.folder, f.note, f.by].join(" ").toLowerCase().includes(kw)));
  }, [d, folder, q]);

  async function upload(files) {
    setMsg("");
    for (const f of files) {
      if (f.size > d.limit) { setMsg(`「${f.name}」は大きすぎます（上限 ${size(d.limit)}）。`); continue; }
      const j = await call("/api/work/files", "POST", { name: f.name, type: f.type, folder: upFolder, data: await toB64(f) });
      setMsg(j.ok ? `「${f.name}」を保管しました。` : j.error === "too_large" ? `「${f.name}」は大きすぎます。` : "保管できませんでした。");
    }
    load();
  }
  async function del(f) { if (confirm(`「${f.name}」を削除しますか？`)) { await call(`/api/work/files?id=${f.id}`, "DELETE"); load(); } }
  function open(f) {
    if (f.kind === "contract") window.dispatchEvent(new CustomEvent("zeno:goto", { detail: { group: "ga", sub: "contract" } }));
    else window.location.href = `/api/work/files?id=${f.id}&download=1`;
  }

  if (!d) return <div className="page"><p className="muted">読み込み中…</p></div>;
  return (
    <div className="page ledger">
      <div className="ledger-top">
        <h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>ストレージ</h2>
        <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <select value={upFolder} onChange={(e) => setUpFolder(e.target.value)}>{d.folders.map((f) => <option key={f}>{f}</option>)}</select>
          <button className="btn-primary sm" style={{ background: "#16202e" }} onClick={() => input.current?.click()}>ファイルを保管</button>
          <input ref={input} type="file" multiple hidden onChange={(e) => { upload([...e.target.files]); e.target.value = ""; }} />
        </span>
      </div>
      {msg && <div className="sl-warn" style={{ background: "#E6F4F1", color: "#0F766E" }}>{msg}</div>}
      <div className="tabs">{["すべて", ...d.folders].map((f) => <button key={f} className={"tab" + (folder === f ? " on" : "")} style={folder === f ? { background: ACCENT, borderColor: ACCENT } : undefined} onClick={() => setFolder(f)}>{f}</button>)}
        <input className="search" style={{ marginLeft: "auto", maxWidth: 260 }} placeholder="ファイル名・メモで検索" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="sl-card"><div className="sl-scroll" style={{ maxHeight: 560 }}><table className="sl-tbl">
        <thead><tr><th>名前</th><th>フォルダ</th><th>日付</th><th>サイズ</th><th>登録者</th><th></th></tr></thead>
        <tbody>{list.map((f) => (
          <tr key={f.id}><td><b>{f.kind === "contract" ? "📄 " : ""}{f.name}</b>{f.note && <><br /><span className="muted" style={{ fontSize: 11 }}>{f.note}</span></>}</td><td>{f.folder}</td><td>{f.date}</td><td>{f.kind === "contract" ? "自動保管" : size(f.size)}</td><td>{f.by}</td>
            <td style={{ whiteSpace: "nowrap" }}><button className="btn-ghost sm" onClick={() => open(f)}>{f.kind === "contract" ? "契約を開く" : "ダウンロード"}</button>{f.kind === "file" && (f.by === user.name || user.canManageUsers) && <> <button className="btn-ghost sm danger" onClick={() => del(f)}>削除</button></>}</td></tr>))}
          {list.length === 0 && <tr><td colSpan={6} className="muted">該当するファイルはありません。</td></tr>}</tbody></table></div></div>
      <p className="muted" style={{ fontSize: 12 }}>電子契約で締結した書類は、ここに自動で並びます。1ファイルの上限は {size(d.limit)} です{d.r2 ? "" : "（大きなファイルを保管するには、クラウドの保管先の設定が必要です）"}。</p>
    </div>
  );
}
