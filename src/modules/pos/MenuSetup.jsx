import { useEffect, useState } from "react";
import { yen } from "../../shared/tax.js";
import Products from "./Products.jsx";

const ACCENT = "#0F766E";
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());

// バーコード・メニュー登録：商品一覧 / レジのボタン配置 / テーブルオーダーのメニュー / バーコード設定
export default function MenuSetup() {
  const [tab, setTab] = useState("btn");
  const [list, setList] = useState([]);
  const [drag, setDrag] = useState(null);
  const [msg, setMsg] = useState("");
  async function load() { const j = await call("/api/pos/products", "GET"); setList(j.ok ? j.data : []); }
  useEffect(() => { load(); }, [tab]);

  function move(from, to) {
    if (from === to || from == null || to == null) return;
    const a = [...list]; const [x] = a.splice(from, 1); a.splice(to, 0, x); setList(a);
  }
  async function saveOrder() { const j = await call("/api/pos/products/order", "POST", { ids: list.map((p) => p.id) }); setMsg(j.ok ? "並び順を保存しました。レジに反映されます。" : "保存できませんでした"); }
  async function patch(p, body) { setList((l) => l.map((x) => (x.id === p.id ? { ...x, ...body } : x))); const j = await call(`/api/pos/products/${p.id}`, "PUT", { ...body, autoTranslate: false }); if (!j.ok) { alert(j.error === "dup_barcode" ? "同じバーコードの商品がすでにあります" : "保存できませんでした"); load(); } }

  return (
    <div className="page ledger">
      <div className="ledger-top"><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>バーコード・メニュー登録</h2>
        {tab === "btn" && <button className="btn-primary sm" style={{ background: ACCENT }} onClick={saveOrder}>保存</button>}</div>
      <div className="tabs">{[["btn", "レジのボタン"], ["order", "テーブルオーダーのメニュー"], ["bar", "バーコード設定"], ["all", "商品の登録・翻訳"]].map(([k, l]) => <button key={k} className={"tab" + (tab === k ? " on" : "")} onClick={() => { setTab(k); setMsg(""); }} style={tab === k ? { background: ACCENT, borderColor: ACCENT } : undefined}>{l}</button>)}</div>
      {msg && <p className="sl-warn" style={{ background: "#E6F4F1", color: ACCENT }}>{msg}</p>}

      {tab === "btn" && (
        <div className="sl-card"><h4>レジのボタン配置（ドラッグで並べ替え）</h4>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(150px,1fr))", gap: 8 }}>
            {list.filter((p) => p.active !== false).map((p) => { const i = list.indexOf(p); return (
              <div key={p.id} draggable onDragStart={() => setDrag(i)} onDragOver={(e) => e.preventDefault()} onDrop={() => { move(drag, i); setDrag(null); }}
                style={{ border: "1px solid #d9dfea", borderRadius: 10, padding: 10, background: drag === i ? "#E6F4F1" : "#fff", cursor: "grab" }}>
                <b style={{ fontSize: 13 }}>{p.name}</b><br /><span className="muted" style={{ fontSize: 12 }}>{yen(p.price)}</span>
                <div style={{ marginTop: 4 }}><button className="btn-ghost sm" onClick={() => move(i, Math.max(0, i - 1))}>◀</button> <button className="btn-ghost sm" onClick={() => move(i, Math.min(list.length - 1, i + 1))}>▶</button></div>
              </div>); })}
          </div>
          <p className="muted" style={{ fontSize: 11.5, marginTop: 8 }}>スマホなど、ドラッグしにくい場合は ◀ ▶ で動かせます。非表示の商品は出ません（「商品の登録・翻訳」で切り替え）。</p></div>
      )}
      {tab === "order" && (
        <div className="sl-card"><h4>テーブルオーダーのメニュー</h4><p className="muted" style={{ fontSize: 12 }}>チェックした商品が、お客様のスマホのメニューに出ます。</p>
          {list.map((p) => <label key={p.id} className="chk-row" style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid #eef0f4" }}><span><input type="checkbox" checked={p.onMenu !== false} disabled={p.active === false} onChange={(e) => patch(p, { onMenu: e.target.checked })} /> {p.name} <span className="muted">{p.allergens ? `（${p.allergens}）` : ""}</span></span><span>{yen(p.price)}</span></label>)}</div>
      )}
      {tab === "bar" && (
        <div className="sl-card"><h4>バーコード設定</h4><p className="muted" style={{ fontSize: 12 }}>商品にバーコード（JANコードなど）を登録すると、レジでスキャナを使って商品を追加できます。入力したあとに枠の外をタップすると保存されます。</p>
          <div className="sl-scroll" style={{ maxHeight: 560 }}><table className="sl-tbl" style={{ cursor: "default" }}>
            <thead><tr><th>商品</th><th className="num">価格</th><th>バーコード</th><th>アレルギー</th></tr></thead>
            <tbody>{list.map((p) => <tr key={p.id}><td><b>{p.name}</b></td><td className="num">{yen(p.price)}</td>
              <td><input defaultValue={p.barcode || ""} inputMode="numeric" onBlur={(e) => e.target.value !== (p.barcode || "") && patch(p, { barcode: e.target.value })} style={{ border: "1px solid #d9dfea", borderRadius: 6, padding: 5, width: 160 }} /></td>
              <td><input defaultValue={p.allergens || ""} onBlur={(e) => e.target.value !== (p.allergens || "") && patch(p, { allergens: e.target.value })} style={{ border: "1px solid #d9dfea", borderRadius: 6, padding: 5, width: 150 }} /></td></tr>)}</tbody></table></div></div>
      )}
      {tab === "all" && <Products embedded />}
    </div>
  );
}
