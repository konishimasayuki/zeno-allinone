import { useEffect, useState } from "react";
import { yen } from "../../shared/tax.js";

const ACCENT = "#0F766E";
const EMPTY = { name: "", price: 0, category: "", isFood: true, active: true };

export default function Products({ onBack }) {
  const [list, setList] = useState([]);
  const [edit, setEdit] = useState(null);

  async function load() {
    const r = await fetch("/api/pos/products", { credentials: "include" });
    const j = await r.json();
    setList(j.ok ? j.data : []);
  }
  useEffect(() => { load(); }, []);

  async function save() {
    const isNew = !edit.id;
    await fetch(isNew ? "/api/pos/products" : `/api/pos/products/${edit.id}`, {
      method: isNew ? "POST" : "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(edit),
    });
    setEdit(null); load();
  }
  async function remove() {
    if (!confirm(`${edit.name} を削除しますか？`)) return;
    await fetch(`/api/pos/products/${edit.id}`, { method: "DELETE", credentials: "include" });
    setEdit(null); load();
  }

  return (
    <div className="page ledger">
      <div className="ledger-top">
        <button className="back-btn" onClick={onBack}>← ポスレジ</button>
        <h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>商品マスタ</h2>
        <button className="btn-primary sm" onClick={() => setEdit({ ...EMPTY })}>＋ 商品を追加</button>
      </div>
      <p className="muted">価格は税込です。「飲食料品」にすると、持ち帰りの会計で自動的に8%（軽減税率）になります。</p>
      <div className="cust-list">
        {list.map((p) => (
          <button key={p.id} className="cust-row" onClick={() => setEdit(p)}>
            <div className="cust-main">
              <span className="cust-code">{p.category || "—"}</span>
              <span className="cust-name">{p.name}</span>
              <span className={"status " + (p.isFood ? "st-active" : "st-dormant")}>{p.isFood ? "飲食料品" : "その他10%"}</span>
              {p.active === false && <span className="status st-dormant">非表示</span>}
              <span style={{ marginLeft: "auto", fontWeight: 800 }}>{yen(p.price)}</span>
            </div>
          </button>
        ))}
        {list.length === 0 && <p className="muted">商品がありません。</p>}
      </div>
      {edit && (
        <div className="modal-back" onClick={() => setEdit(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>{edit.id ? "商品を編集" : "商品を追加"}</h3>
            <label className="fld"><span>商品名</span><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
            <label className="fld"><span>価格（税込）</span><input type="number" inputMode="numeric" value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} /></label>
            <label className="fld"><span>カテゴリ</span><input value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })} /></label>
            <label className="chk"><input type="checkbox" checked={edit.isFood} onChange={(e) => setEdit({ ...edit, isFood: e.target.checked })} /> 飲食料品（持ち帰りは8%）</label>
            <label className="chk"><input type="checkbox" checked={edit.active !== false} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> レジに表示する</label>
            <div className="modal-actions">
              {edit.id && <button className="btn-ghost" onClick={remove} style={{ marginRight: "auto", color: "#B23A48" }}>削除</button>}
              <button className="btn-ghost" onClick={() => setEdit(null)}>閉じる</button>
              <button className="btn-primary" disabled={!edit.name.trim()} onClick={save}>保存</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
