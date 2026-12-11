import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../core/auth/AuthContext.jsx";

const ACCENT = "#9A5A0B";
const yen = (n) => (n < 0 ? "−" : "") + "¥" + Math.abs(Math.round(Number(n) || 0)).toLocaleString();
const num = (n) => (Number.isInteger(n) ? String(n) : (Math.round(n * 10) / 10).toFixed(1));
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());

export default function Stocktake() {
  const { user } = useAuth();
  const [sessions, setSessions] = useState(null);
  const [locs, setLocs] = useState(["本店"]);
  const [loc, setLoc] = useState("");
  const [openId, setOpenId] = useState(null);
  const [tab, setTab] = useState("実施中");

  async function load() {
    const [s, st] = await Promise.all([call("/api/inventory/stocktake", "GET"), call("/api/inventory/stock", "GET")]);
    if (s.ok) setSessions(s.data);
    if (st.ok) { setLocs(st.data.locs); setLoc((p) => p || st.data.locs[0]); if (st.data.rows.length === 0 && user.company === "TEST") { await call("/api/inventory/items/seed", "POST"); await call("/api/ga/suppliers/seed", "POST"); } }
  }
  useEffect(() => { load(); }, []);

  async function start() {
    const j = await call("/api/inventory/stocktake", "POST", { location: loc });
    if (j.ok) { await load(); setOpenId(j.data.id); }
  }
  if (openId) return <Session id={openId} onBack={() => { setOpenId(null); load(); }} />;
  if (!sessions) return <div className="page"><p className="muted">読み込み中…</p></div>;
  const running = sessions.filter((s) => s.status !== "確定"), past = sessions.filter((s) => s.status === "確定");
  const shown = tab === "実施中" ? running : past;
  return (
    <div className="page ledger">
      <div className="ledger-top">
        <h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>棚卸し</h2>
        <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <select value={loc} onChange={(e) => setLoc(e.target.value)}>{locs.map((l) => <option key={l}>{l}</option>)}</select>
          <button className="btn-primary sm" style={{ background: "#16202e" }} onClick={start}>棚卸しを開始</button>
        </span>
      </div>
      <div className="tabs">{["実施中", "過去の棚卸し"].map((t) => <button key={t} className={"tab" + (tab === t ? " on" : "")} style={tab === t ? { background: ACCENT, borderColor: ACCENT } : undefined} onClick={() => setTab(t)}>{t}</button>)}</div>
      <div className="sl-card"><div className="sl-scroll"><table className="sl-tbl"><thead><tr><th>棚卸し</th><th>拠点</th><th>日付</th><th>対象</th><th>状態</th></tr></thead>
        <tbody>{shown.map((s) => <tr key={s.id} onClick={() => setOpenId(s.id)} style={{ cursor: "pointer" }}><td><b>{s.name}</b><br /><span className="muted" style={{ fontSize: 11 }}>{s.code}</span></td><td>{s.loc || "—"}</td><td>{s.date}</td><td>{s.itemCount}品目</td><td><span className={"status " + (s.status === "確定" ? "st-active" : "st-prospect")}>{s.status}</span></td></tr>)}
          {shown.length === 0 && <tr><td colSpan={5} className="muted">{tab === "実施中" ? "実施中の棚卸しはありません。「棚卸しを開始」で、いまの帳簿在庫から棚卸表を作ります。" : "確定した棚卸しはありません。"}</td></tr>}</tbody></table></div></div>
    </div>
  );
}

function Session({ id, onBack }) {
  const [ses, setSes] = useState(null);
  const [counts, setCounts] = useState({});
  const [saving, setSaving] = useState(false);
  const [q, setQ] = useState("");
  const [onlyDiff, setOnlyDiff] = useState(false);

  async function load() {
    const j = await call(`/api/inventory/stocktake/${id}`, "GET");
    if (j.ok) { setSes(j.data); const init = {}; for (const l of j.data.lines) init[l.itemId] = l.counted === null ? "" : String(l.counted); setCounts(init); }
  }
  useEffect(() => { load(); }, []);
  const fixed = ses?.status === "確定";
  const diffOf = (l) => { const c = counts[l.itemId]; return c === "" || c === undefined ? null : Number(c) - l.theoretical; };

  const rows = useMemo(() => {
    if (!ses) return [];
    const kw = q.trim().toLowerCase();
    return ses.lines.filter((l) => (!onlyDiff || (diffOf(l) ?? 0) !== 0) && (!kw || [l.code, l.name, l.jan, l.location].join(" ").toLowerCase().includes(kw)));
  }, [ses, counts, q, onlyDiff]);
  const sum = useMemo(() => {
    if (!ses) return null;
    let counted = 0, diffItems = 0, diffValue = 0;
    const cats = {};
    for (const l of ses.lines) {
      const c = cats[l.category || "その他"] || (cats[l.category || "その他"] = { n: 0, done: 0 });
      c.n++;
      const d = diffOf(l);
      if (d === null) continue;
      counted++; c.done++;
      if (d !== 0) { diffItems++; diffValue += d * (l.cost || 0); }
    }
    return { counted, diffItems, diffValue, cats };
  }, [ses, counts]);

  const payload = () => Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, v === "" ? null : Number(v)]));
  async function save() { setSaving(true); await call(`/api/inventory/stocktake/${id}`, "PUT", { counts: payload() }); setSaving(false); load(); }
  async function finalize() {
    if (!confirm("棚卸しを確定します。差異を在庫に反映し、以降は編集できません。よろしいですか？")) return;
    setSaving(true); await call(`/api/inventory/stocktake/${id}`, "PUT", { counts: payload(), finalize: true }); setSaving(false); load();
  }
  function report() {
    const head = ["商品コード", "商品名", "帳簿在庫", "実地数", "差", "差額（原価）"];
    const body = ses.lines.filter((l) => diffOf(l) !== null && diffOf(l) !== 0).map((l) => [l.code, l.name, l.theoretical, counts[l.itemId], diffOf(l), Math.round(diffOf(l) * (l.cost || 0))]);
    const text = [head, ...body].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + text], { type: "text/csv" })); a.download = `差異レポート_${ses.code}.csv`; a.click();
  }
  if (!ses) return <div className="page"><p className="muted">読み込み中…</p></div>;
  const worst = [...ses.lines].filter((l) => diffOf(l) < 0).sort((a, b) => diffOf(a) * (a.cost || 1) - diffOf(b) * (b.cost || 1))[0];
  return (
    <div className="page ledger">
      <div className="ledger-top">
        <button className="back-btn" onClick={onBack}>← 棚卸し</button>
        <h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>{ses.name}</h2>
        <span style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          <button className="btn-ghost sm" onClick={report}>差異レポート</button>
          {!fixed && <button className="btn-primary sm" style={{ background: "#16202e" }} disabled={saving} onClick={finalize}>棚卸しを確定</button>}
        </span>
      </div>
      <div className="sl-kpis">
        <div className="sl-kpi"><span>対象</span><b>{ses.lines.length}品目</b><i>{ses.loc}</i></div>
        <div className="sl-kpi"><span>カウント済み</span><b>{sum.counted}品目</b><i>{ses.lines.length ? Math.round((sum.counted / ses.lines.length) * 100) : 0}%</i></div>
        <div className={"sl-kpi" + (sum.diffItems ? " overdue" : "")}><span>差異あり</span><b>{sum.diffItems}品目</b></div>
        <div className={"sl-kpi" + (sum.diffValue < 0 ? " overdue" : "")}><span>差異金額</span><b>{yen(sum.diffValue)}</b></div>
      </div>
      <div className="sl-grid2" style={{ gridTemplateColumns: "minmax(0,2.2fr) minmax(0,1fr)" }}>
        <div className="sl-card">
          <div className="sl-card-h"><h4>カウント表</h4><span style={{ display: "flex", gap: 6 }}><input className="search" style={{ maxWidth: 200 }} placeholder="商品名・JANで検索" value={q} onChange={(e) => setQ(e.target.value)} /><button className={"tab" + (onlyDiff ? " on" : "")} style={onlyDiff ? { background: ACCENT, borderColor: ACCENT } : undefined} onClick={() => setOnlyDiff(!onlyDiff)}>差異のみ</button></span></div>
          <div className="sl-scroll" style={{ maxHeight: 520 }}><table className="sl-tbl"><thead><tr><th>商品</th><th>帳簿在庫</th><th>実地数</th><th>差</th><th>差額</th><th>状態</th></tr></thead>
            <tbody>{rows.map((l) => { const d = diffOf(l); return (
              <tr key={l.itemId}><td><b>{l.name}</b><br /><span className="muted" style={{ fontSize: 11 }}>{l.code}　棚 {l.location || "—"}</span></td><td>{num(l.theoretical)}</td>
                <td><input className="st-input" style={{ width: 70 }} inputMode="decimal" disabled={fixed} value={counts[l.itemId] ?? ""} onChange={(e) => setCounts((p) => ({ ...p, [l.itemId]: e.target.value.replace(/[^0-9.]/g, "") }))} /></td>
                <td>{d === null ? "—" : d > 0 ? "+" + num(d) : num(d)}</td><td>{d === null || d === 0 ? "—" : yen(d * (l.cost || 0))}</td>
                <td>{d === null ? <span className="status st-prospect">未カウント</span> : d === 0 ? <span className="status st-active">一致</span> : <span className="status st-overdue">差異</span>}</td></tr>); })}
              {rows.length === 0 && <tr><td colSpan={6} className="muted">該当なし。</td></tr>}</tbody></table></div>
          {!fixed && <div className="st-actions"><button className="btn-ghost" disabled={saving} onClick={save}>{saving ? "保存中…" : "途中保存"}</button></div>}
          {fixed && <p className="muted" style={{ fontSize: 12 }}>確定済みです。差異は在庫に反映され、入出庫の履歴に「棚卸差異」として残っています。</p>}
        </div>
        <div className="sl-card"><h4>進み具合</h4>
          {Object.entries(sum.cats).map(([c, v]) => (
            <div key={c} style={{ margin: "10px 0" }}><div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}><span>{c}</span><b>{Math.round((v.done / v.n) * 100)}%</b></div>
              <div className="ot-bar"><i style={{ width: (v.done / v.n) * 100 + "%", background: v.done === v.n ? "#0B6E52" : ACCENT }} /></div></div>))}
          <div style={{ background: "#F6F1E8", borderRadius: 8, padding: 10, fontSize: 12.5, marginTop: 12 }}>
            {worst ? <>差が大きいのは「{worst.name}」（{num(diffOf(worst))}）です。レジの打ち間違いや、廃棄の記録漏れがないか確認してください。</> : sum.counted ? "いまのところ大きな差異はありません。" : "カウントを入力すると、差異のある商品をここでお知らせします。"}
          </div>
        </div>
      </div>
    </div>
  );
}
