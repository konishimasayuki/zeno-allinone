import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../core/auth/AuthContext.jsx";
import CsvTools from "../../shared/csv/CsvTools.jsx";
import { eanSvg, isValidJan } from "../../shared/barcode.js";

const ACCENT = "#9A5A0B";
const yen = (n) => "¥" + (Number(n) || 0).toLocaleString();
const EMPTY = { name: "", maker: "", category: "", jan: "", supplier: "", location: "", unit: "個", cost: 0, price: 0, taxRate: 10, theoreticalStock: 0, reorderPoint: 0, status: "取扱中" };
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
// 売価は税込。原価率 = 原価 ÷ 税抜売価
const exTax = (price, rate) => price / (1 + (Number(rate) || 10) / 100);
const costRate = (i) => (i.price > 0 && i.cost > 0 ? Math.round((i.cost / exTax(i.price, i.taxRate)) * 100) : null);

export default function ItemMaster() {
  const { user } = useAuth();
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("すべて");
  const [edit, setEdit] = useState(null);
  const [suppliers, setSuppliers] = useState([]);
  const [msg, setMsg] = useState("");

  async function fetchList() { const j = await call("/api/inventory/items", "GET"); return j.ok ? j.data : []; }
  async function init() {
    setLoading(true);
    let data = await fetchList();
    if (data.length === 0 && user.company === "TEST") { await call("/api/inventory/items/seed", "POST"); await call("/api/ga/suppliers/seed", "POST"); data = await fetchList(); }
    setList(data); setLoading(false);
    const s = await call("/api/ga/suppliers", "GET"); if (s.ok) setSuppliers(s.data.map((x) => x.name));
  }
  useEffect(() => { init(); }, []);
  const reload = async () => setList(await fetchList());

  const cats = useMemo(() => ["すべて", ...Array.from(new Set(list.map((i) => i.category).filter(Boolean)))], [list]);
  const filtered = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return list.filter((i) => (cat === "すべて" || i.category === cat) && (!kw || [i.code, i.name, i.jan, i.supplier, i.category].join(" ").toLowerCase().includes(kw)));
  }, [list, q, cat]);

  async function importPos() {
    const j = await call("/api/inventory/items/import-pos", "POST");
    setMsg(j.ok ? `レジの商品を取り込みました（新規 ${j.data.created}件・売価/JANを同期 ${j.data.linked}件）。` : "取り込めませんでした。");
    reload();
  }
  function printLabels() {
    const targets = filtered.filter((i) => isValidJan(i.jan) || i.jan);
    const w = window.open("", "_blank");
    if (!w) return;
    const esc = (t) => String(t || "").replace(/[&<>]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[m]));
    w.document.write(`<html><head><meta charset="utf-8"><title>ラベル印刷</title><style>body{font-family:sans-serif;margin:12px}.g{display:flex;flex-wrap:wrap;gap:8px}.l{border:1px solid #bbb;padding:6px 8px;width:200px;page-break-inside:avoid}.n{font-size:12px;font-weight:bold}.p{font-size:12px}</style></head><body><div class="g">${targets.map((i) => `<div class="l"><div class="n">${esc(i.name)}</div><div class="p">¥${Number(i.price).toLocaleString()}（税込）</div>${eanSvg(i.jan, { h: 40, w: 1.3 })}</div>`).join("")}</div></body></html>`);
    w.document.close(); w.focus(); w.print();
  }

  return (
    <div className="page ledger">
      <div className="ledger-top">
        <h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>商品マスタ</h2>
        <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <CsvTools rows={list} name="商品マスタ" endpoint="/api/inventory/items" onImported={reload} accent={ACCENT}
            columns={[{ key: "code", label: "商品コード", importable: false }, { key: "name", label: "商品名", required: true }, { key: "category", label: "カテゴリ" }, { key: "jan", label: "JANコード" }, { key: "supplier", label: "仕入先" },
              { key: "location", label: "棚番" }, { key: "unit", label: "単位" }, { key: "cost", label: "原価", type: "number" }, { key: "price", label: "売価（税込）", type: "number" }, { key: "taxRate", label: "税率", type: "number" },
              { key: "theoreticalStock", label: "在庫数", type: "number" }, { key: "reorderPoint", label: "発注点", type: "number" }, { key: "status", label: "状態" }]} />
          <button className="btn-ghost sm" onClick={printLabels}>ラベル印刷</button>
          <button className="btn-ghost sm" onClick={importPos}>レジの商品を取り込む</button>
          <button className="btn-primary sm" style={{ background: "#16202e" }} onClick={() => setEdit({ ...EMPTY })}>商品を追加</button>
        </span>
      </div>
      {msg && <div className="sl-warn" style={{ background: "#E6F4F1", color: "#0F766E" }}>{msg}</div>}
      {loading ? <p className="muted">読み込み中…</p> : (
        <>
          <div className="tabs">
            {cats.map((c) => <button key={c} className={"tab" + (cat === c ? " on" : "")} onClick={() => setCat(c)} style={cat === c ? { background: ACCENT, borderColor: ACCENT } : undefined}>{c}</button>)}
            <input className="search" style={{ marginLeft: "auto", maxWidth: 260 }} placeholder="商品名・JAN・仕入先で検索" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="sl-grid2" style={{ gridTemplateColumns: edit ? "minmax(0,2fr) minmax(0,1fr)" : "1fr" }}>
            <div className="sl-card">
              <div className="sl-card-h"><h4>商品の一覧</h4><span className="muted" style={{ fontSize: 12 }}>{filtered.length}品目</span></div>
              <div className="sl-scroll" style={{ maxHeight: 600 }}><table className="sl-tbl">
                <thead><tr><th>商品</th><th>JAN</th><th>分類</th><th>売価（税込）</th><th>原価</th><th>原価率</th><th>税</th><th>在庫管理</th></tr></thead>
                <tbody>{filtered.map((i) => {
                  const cr = costRate(i);
                  return (
                    <tr key={i.id} onClick={() => setEdit({ ...i })} style={{ cursor: "pointer", background: edit?.id === i.id ? "#FBF3E6" : undefined }}>
                      <td><b>{i.name}</b>{i.status !== "取扱中" && <span className="status st-dormant" style={{ marginLeft: 6 }}>{i.status}</span>}</td>
                      <td style={{ fontSize: 12 }}>{i.jan || "—"}</td><td>{i.category || "—"}</td><td>{yen(i.price)}</td><td>{i.cost ? yen(i.cost) : "—"}</td>
                      <td>{cr === null ? "—" : cr + "%"}</td><td>{i.taxRate || 10}%{i.taxRate === 8 ? "（軽減）" : ""}</td><td>{i.noStock ? "—" : "する"}</td>
                    </tr>);
                })}
                  {filtered.length === 0 && <tr><td colSpan={8} className="muted">該当する商品がありません。</td></tr>}</tbody></table></div>
            </div>
            {edit && <Editor key={edit.id || "new"} initial={edit} suppliers={suppliers} onClose={() => setEdit(null)} onDone={() => { setEdit(null); reload(); }} />}
          </div>
        </>
      )}
    </div>
  );
}

function Editor({ initial, suppliers, onClose, onDone }) {
  const isNew = !initial.id;
  const [f, setF] = useState({ ...EMPTY, ...initial });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const setN = (k, v) => setF((p) => ({ ...p, [k]: v === "" ? "" : Number(v) }));
  const rate = costRate({ price: Number(f.price), cost: Number(f.cost), taxRate: f.taxRate });
  const janOk = !f.jan || isValidJan(f.jan);

  async function save() {
    setErr(""); setBusy(true);
    const j = isNew ? await call("/api/inventory/items", "POST", f) : await call(`/api/inventory/items/${initial.id}`, "PUT", f);
    setBusy(false);
    j.ok ? onDone() : setErr("保存に失敗しました。");
  }
  async function remove() {
    if (!confirm(`${initial.name} を削除しますか？`)) return;
    await call(`/api/inventory/items/${initial.id}`, "DELETE"); onDone();
  }
  return (
    <div className="sl-card">
      <div className="sl-card-h"><h4>商品の編集</h4><button className="btn-ghost sm" onClick={onClose}>閉じる</button></div>
      <div className="form2" style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
        <label className="fld"><span>商品名</span><input value={f.name} onChange={(e) => set("name", e.target.value)} /></label>
        <label className="fld"><span>JANコード</span><input value={f.jan} inputMode="numeric" onChange={(e) => set("jan", e.target.value.replace(/\D/g, "").slice(0, 13))} />{!janOk && <small style={{ color: "#B23A48" }}>チェックデジットが一致しません（13桁のJAN）</small>}</label>
        <label className="fld"><span>売価（税込）</span><input inputMode="numeric" value={f.price} onChange={(e) => setN("price", e.target.value)} /></label>
        <label className="fld"><span>原価</span><input inputMode="numeric" value={f.cost} onChange={(e) => setN("cost", e.target.value)} />{rate !== null && <small className="muted">原価率 {rate}%（税抜売価に対して）</small>}</label>
        <label className="fld"><span>税区分</span><select value={f.taxRate} onChange={(e) => setN("taxRate", e.target.value)}><option value={10}>10%（標準）</option><option value={8}>8%（軽減税率）</option></select></label>
        <label className="fld"><span>カテゴリ</span><input value={f.category} onChange={(e) => set("category", e.target.value)} /></label>
        <label className="fld"><span>発注点</span><input inputMode="numeric" value={f.reorderPoint} onChange={(e) => setN("reorderPoint", e.target.value)} /></label>
        <label className="fld"><span>仕入先</span><input list="inv-suppliers" value={f.supplier} onChange={(e) => set("supplier", e.target.value)} /><datalist id="inv-suppliers">{suppliers.map((s) => <option key={s} value={s} />)}</datalist></label>
        <label className="fld"><span>棚番・単位</span><span style={{ display: "flex", gap: 6 }}><input value={f.location} onChange={(e) => set("location", e.target.value)} /><input style={{ width: 70 }} value={f.unit} onChange={(e) => set("unit", e.target.value)} /></span></label>
        <label className="fld"><span>状態</span><select value={f.status} onChange={(e) => set("status", e.target.value)}><option>取扱中</option><option>取扱終了</option></select></label>
        {isNew && <label className="fld"><span>現在庫（最初の拠点）</span><input inputMode="numeric" value={f.theoreticalStock} onChange={(e) => setN("theoreticalStock", e.target.value)} /></label>}
      </div>
      {isValidJan(f.jan) && <div style={{ margin: "8px 0" }} dangerouslySetInnerHTML={{ __html: eanSvg(f.jan, { h: 46, w: 1.4 }) }} />}
      {err && <p style={{ color: "#B23A48" }}>{err}</p>}
      <p className="muted" style={{ fontSize: 11.5 }}>同じ商品マスタを、レジ（名前またはJANが同じ商品）と在庫で共通に使います。</p>
      <div className="modal-actions">
        {!isNew && <button className="btn-ghost danger" onClick={remove}>削除</button>}
        <button className="btn-primary" style={{ background: "#16202e" }} disabled={busy || !f.name} onClick={save}>保存</button>
      </div>
    </div>
  );
}
