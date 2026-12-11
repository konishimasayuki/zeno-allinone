import { useEffect, useState } from "react";

const ACCENT = "#0B6E52";
const yen = (n) => "¥" + (Number(n) || 0).toLocaleString();
const CATS = ["建物", "車両運搬具", "工具器具備品", "機械装置", "ソフトウェア"];
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const ym0 = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 7);

// 固定資産台帳：減価償却を毎月計上
export default function FixedAssets() {
  const [d, setD] = useState(null);
  const [form, setForm] = useState(null);
  const [ym, setYm] = useState(ym0());
  const [msg, setMsg] = useState("");

  async function load() {
    let j = await call(`/api/accounting/assets?asOf=${ym}`, "GET");
    if (j.ok && !j.data.rows.length) { await call("/api/accounting/assets/seed", "POST"); j = await call(`/api/accounting/assets?asOf=${ym}`, "GET"); }
    setD(j.ok ? j.data : null);
  }
  useEffect(() => { load(); }, [ym]);

  async function post() {
    if (!confirm(`${ym} 分の減価償却費を仕訳に計上しますか？（同じ月は二重に計上されません）`)) return;
    const j = await call("/api/accounting/assets/depreciate", "POST", { ym });
    setMsg(j.ok ? (j.data.posted ? `${j.data.posted}件・${yen(j.data.total)} を仕訳に計上しました。` : "計上済み、または対象がありません。") : "計上に失敗しました。");
  }
  async function save() {
    const j = form.id ? await call(`/api/accounting/assets/${form.id}`, "PUT", form) : await call("/api/accounting/assets", "POST", form);
    if (j.ok) { setForm(null); load(); }
  }
  const set = (k, v) => setForm((p) => ({ ...p, [k]: v }));

  return (
    <div className="sl-card">
      <div className="sl-card-h"><h4>固定資産台帳</h4>
        <input type="month" value={ym} onChange={(e) => setYm(e.target.value)} style={{ border: "1px solid #d9dfea", borderRadius: 8, padding: 6 }} />
        <button className="btn-ghost sm" onClick={post}>この月の減価償却を計上</button>
        <button className="btn-primary sm" style={{ background: ACCENT }} onClick={() => setForm({ category: "工具器具備品", method: "定額法", life: 5, acquiredAt: ym + "-01" })}>資産を登録</button>
      </div>
      {msg && <p className="sl-msg">{msg}</p>}
      {!d ? <p className="muted">読み込み中…</p> : (
        <div className="sl-scroll"><table className="sl-tbl">
          <thead><tr><th>資産名</th><th>区分</th><th>取得日</th><th className="num">取得価額</th><th>償却</th><th>耐用年数</th><th className="num">今期償却額</th><th className="num">期末簿価</th><th>設置場所</th></tr></thead>
          <tbody>{d.rows.map((a) => (
            <tr key={a.id} onClick={() => setForm(a)}><td><b>{a.name}</b></td><td>{a.category}</td><td>{a.acquiredAt}</td><td className="num">{yen(a.cost)}</td><td>{a.method}</td><td>{a.life}年</td><td className="num">{yen(a.thisTerm)}</td><td className="num">{yen(a.bookValue)}</td><td>{a.location || "—"}</td></tr>
          ))}</tbody>
          <tfoot><tr><td colSpan={3}><b>合計</b></td><td className="num"><b>{yen(d.total.cost)}</b></td><td colSpan={2} /><td className="num"><b>{yen(d.total.thisTerm)}</b></td><td className="num"><b>{yen(d.total.bookValue)}</b></td><td /></tr></tfoot>
        </table></div>
      )}
      <p className="muted" style={{ fontSize: 11.5, marginTop: 8 }}>当期は{d?.fyStart}から。償却は取得月からの月割り（定額法／定率法の簡易計算）で、備忘価額1円を残します。</p>

      {form && (
        <div className="modal-back" style={{ zIndex: 70 }} onClick={() => setForm(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>{form.id ? "資産を編集" : "資産を登録"}</h3>
            <div className="form2">
              <label className="fld wide-col"><span>資産名</span><input value={form.name || ""} onChange={(e) => set("name", e.target.value)} /></label>
              <label className="fld"><span>区分</span><select value={form.category} onChange={(e) => set("category", e.target.value)}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
              <label className="fld"><span>取得日</span><input type="date" value={form.acquiredAt || ""} onChange={(e) => set("acquiredAt", e.target.value)} /></label>
              <label className="fld"><span>取得価額（円）</span><input type="number" inputMode="numeric" value={form.cost || ""} onChange={(e) => set("cost", e.target.value)} /></label>
              <label className="fld"><span>耐用年数</span><input type="number" inputMode="numeric" value={form.life} onChange={(e) => set("life", e.target.value)} /></label>
              <label className="fld"><span>償却方法</span><select value={form.method} onChange={(e) => set("method", e.target.value)}><option>定額法</option><option>定率法</option></select></label>
              <label className="fld"><span>設置場所</span><input value={form.location || ""} onChange={(e) => set("location", e.target.value)} /></label>
            </div>
            <div className="modal-actions">
              {form.id && <button className="btn-ghost danger" onClick={async () => { if (confirm("削除しますか？")) { await call(`/api/accounting/assets/${form.id}`, "DELETE"); setForm(null); load(); } }}>削除</button>}
              <span style={{ flex: 1 }} />
              <button className="btn-ghost" onClick={() => setForm(null)}>キャンセル</button>
              <button className="btn-primary" disabled={!form.name || !form.cost || !form.acquiredAt} onClick={save}>保存</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
