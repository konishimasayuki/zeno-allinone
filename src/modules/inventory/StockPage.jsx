import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../core/auth/AuthContext.jsx";

const ACCENT = "#9A5A0B";
const yen = (n) => "¥" + (Number(n) || 0).toLocaleString();
const num = (n) => (Number.isInteger(n) ? String(n) : (Math.round(n * 10) / 10).toFixed(1));
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const RISK = { "欠品の危険": "overdue", "発注点割れ": "partial", "十分": "active" };

export default function StockPage() {
  const { user } = useAuth();
  const [d, setD] = useState(null);
  const [tab, setTab] = useState("全拠点");
  const [q, setQ] = useState("");
  const [hist, setHist] = useState([]);
  const [mv, setMv] = useState({ itemId: "", from: "", to: "", qty: "" });
  const [msg, setMsg] = useState("");
  const [fc, setFc] = useState(null);

  async function load() {
    const j = await call("/api/inventory/stock", "GET");
    if (j.ok) { setD(j.data); setMv((m) => ({ ...m, from: m.from || j.data.locs[1] || j.data.locs[0], to: m.to || j.data.locs[0] })); return j.data; }
  }
  async function loadHist() { const j = await call("/api/inventory/movements", "GET"); if (j.ok) setHist(j.data.slice(0, 8)); }
  useEffect(() => {
    (async () => {
      let x = await load();
      if (x && x.rows.length === 0 && user.company === "TEST") { await call("/api/inventory/items/seed", "POST"); await call("/api/ga/suppliers/seed", "POST"); await load(); }
      loadHist();
      call("/api/inventory/forecast?ai=0", "GET").then((j) => j.ok && setFc(j.data));
    })();
  }, []);

  const rows = useMemo(() => {
    if (!d) return [];
    const kw = q.trim().toLowerCase();
    return d.rows.filter((r) => (tab === "全拠点" || (r.stocks[tab] || 0) > 0 || tab === "全拠点") && (!kw || [r.code, r.name, r.jan, r.category].join(" ").toLowerCase().includes(kw)));
  }, [d, q, tab]);
  const sel = d?.rows.find((r) => r.id === mv.itemId);

  async function move() {
    setMsg("");
    const j = await call("/api/inventory/transfer", "POST", { itemId: mv.itemId, from: mv.from, to: mv.to, qty: Number(mv.qty) });
    if (j.ok) { setMsg("移動を記録しました（出庫と入庫を同時に登録）。"); setMv((m) => ({ ...m, qty: "" })); load(); loadHist(); }
    else setMsg(j.error === "insufficient_stock" ? `移動元の在庫が足りません（現在 ${num(j.stock)}）。` : "移動できませんでした。商品・拠点・数量を確認してください。");
  }
  async function addLoc() {
    const name = prompt("追加する店舗・倉庫の名前"); if (!name) return;
    const j = await call("/api/inventory/stock", "POST", { name }); if (j.ok) load();
  }
  // バーコード/JAN検索：JANがちょうど一致したら商品を選択
  function onSearch(v) {
    setQ(v);
    const hit = d?.rows.find((r) => r.jan && r.jan === v.trim());
    if (hit) setMv((m) => ({ ...m, itemId: hit.id }));
  }

  if (!d) return <div className="page"><p className="muted">読み込み中…</p></div>;
  const tabs = ["全拠点", ...d.locs];
  const k = d.kpi;
  return (
    <div className="page ledger">
      <div className="ledger-top">
        <h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>在庫・店舗間移動</h2>
        <button className="btn-ghost sm" onClick={addLoc}>店舗・倉庫を追加</button>
      </div>
      <div className="sl-kpis">
        <div className="sl-kpi"><span>在庫金額（原価）</span><b>{yen(k.value)}</b><i>{d.locs.map((l) => `${l} ${yen(d.valueByLoc[l])}`).join("　")}</i></div>
        <div className="sl-kpi"><span>在庫管理の商品</span><b>{k.items}品目</b></div>
        <div className={"sl-kpi" + (k.danger ? " overdue" : "")}><span>欠品の危険</span><b>{k.danger}品目</b><i>発注点を割った商品</i></div>
        <div className="sl-kpi"><span>今月の移動</span><b>{k.moves}件</b></div>
      </div>
      <div className="tabs">{tabs.map((t) => <button key={t} className={"tab" + (tab === t ? " on" : "")} style={tab === t ? { background: ACCENT, borderColor: ACCENT } : undefined} onClick={() => setTab(t)}>{t}</button>)}</div>
      <div className="sl-grid2" style={{ gridTemplateColumns: "minmax(0,2.2fr) minmax(0,1fr)" }}>
        <div className="sl-card">
          <div className="sl-card-h"><h4>在庫の一覧</h4><input className="search" style={{ maxWidth: 240 }} placeholder="バーコード・JANまたは商品名で検索" value={q} onChange={(e) => onSearch(e.target.value)} /></div>
          <div className="sl-scroll" style={{ maxHeight: 460 }}><table className="sl-tbl">
            <thead><tr><th>商品</th><th>JAN</th>{(tab === "全拠点" ? d.locs : [tab]).map((l) => <th key={l}>{l}</th>)}{tab === "全拠点" && <th>合計</th>}<th>在庫金額</th><th>状態</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id} onClick={() => setMv((m) => ({ ...m, itemId: r.id }))} style={{ cursor: "pointer", background: mv.itemId === r.id ? "#FBF3E6" : undefined }}>
                <td><b>{r.name}</b></td><td style={{ fontSize: 12 }}>{r.jan || "—"}</td>
                {(tab === "全拠点" ? d.locs : [tab]).map((l) => <td key={l}>{num(r.stocks[l] || 0)}</td>)}
                {tab === "全拠点" && <td><b>{num(r.total)}</b></td>}
                <td>{yen(tab === "全拠点" ? r.value : Math.round((r.stocks[tab] || 0) * r.cost))}</td>
                <td><span className={"status st-" + RISK[r.risk]}>{r.risk}</span></td></tr>))}
              {rows.length === 0 && <tr><td colSpan={8} className="muted">該当する商品がありません。</td></tr>}</tbody></table></div>
        </div>
        <div>
          <div className="sl-card">
            <h4>店舗間の移動</h4>
            <div className="form2" style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
              <label className="fld"><span>商品（左の一覧で選択）</span><select value={mv.itemId} onChange={(e) => setMv({ ...mv, itemId: e.target.value })}><option value="">選択してください</option>{d.rows.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <select value={mv.from} onChange={(e) => setMv({ ...mv, from: e.target.value })}>{d.locs.map((l) => <option key={l}>{l}</option>)}</select><b>→</b>
                <select value={mv.to} onChange={(e) => setMv({ ...mv, to: e.target.value })}>{d.locs.map((l) => <option key={l}>{l}</option>)}</select>
              </div>
              {sel && <small className="muted">{mv.from}の在庫：{num(sel.stocks[mv.from] || 0)}{sel.unit}</small>}
              <label className="fld"><span>数量</span><input inputMode="decimal" value={mv.qty} onChange={(e) => setMv({ ...mv, qty: e.target.value.replace(/[^0-9.]/g, "") })} /></label>
            </div>
            <button className="btn-primary" style={{ background: "#16202e", width: "100%", marginTop: 8 }} disabled={!mv.itemId || !(Number(mv.qty) > 0) || mv.from === mv.to} onClick={move}>移動を登録（出庫と入庫を同時に記録）</button>
            {msg && <p className="muted" style={{ fontSize: 12 }}>{msg}</p>}
          </div>
          {fc && fc.rows.filter((r) => r.recommend > 0).length > 0 && (
            <div className="sl-card" style={{ background: "#16202e", color: "#fff", marginTop: 12 }}>
              <h4 style={{ color: "#fff" }}>AIの発注提案</h4>
              <p style={{ fontSize: 12, opacity: 0.8 }}>{fc.weekly?.basedOn ? "直近4週間のレジの販売実績から、" : "在庫と発注点から、"}早めの発注をおすすめする商品です。</p>
              {fc.rows.filter((r) => r.recommend > 0).slice(0, 3).map((r) => <p key={r.id} style={{ display: "flex", justifyContent: "space-between", margin: "6px 0", fontSize: 13 }}><span>{r.name}</span><b>発注 {r.recommend}</b></p>)}
              <p style={{ fontSize: 11.5, opacity: 0.7 }}>詳しくは「発注・AI需要予測」へ。</p>
            </div>
          )}
        </div>
      </div>
      <div className="sl-card"><h4>入出庫の履歴</h4>
        <div className="sl-scroll"><table className="sl-tbl"><thead><tr><th>日時</th><th>種類</th><th>商品</th><th>数量</th><th>拠点</th><th>担当</th></tr></thead>
          <tbody>{hist.map((m) => <tr key={m.id}><td>{new Date(m.createdAt).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</td><td><span className="status st-prospect">{m.reasonLabel}</span></td><td>{m.itemName}</td><td>{m.direction === "out" ? "−" : "+"}{num(m.qty)}</td><td>{m.counterpart || m.location}</td><td>{m.createdBy}</td></tr>)}</tbody></table></div></div>
    </div>
  );
}
