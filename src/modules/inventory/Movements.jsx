import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../core/auth/AuthContext.jsx";

const ACCENT = "#9A5A0B";
const yen = (n) => "¥" + (Number(n) || 0).toLocaleString();
const num = (n) => (Number.isInteger(n) ? String(n) : (Math.round(n * 10) / 10).toFixed(1));
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const today = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
const KIND = { "入庫": ["purchase", "return_in", "adjust_in", "move_in", "count_in"], "出庫": ["sale", "consume", "transfer", "move_out", "count_out"], "返品": ["return_out", "return_in"], "廃棄": ["disposal"] };
const OUT_REASONS = [["consume", "消費"], ["transfer", "持出"], ["disposal", "廃棄"], ["return_out", "返品（仕入先へ）"]];
const BADGE = { sale: "st-partial", purchase: "st-active", disposal: "st-overdue", return_out: "st-overdue", return_in: "st-prospect", move_in: "st-prospect", move_out: "st-prospect" };

export default function Movements() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [locs, setLocs] = useState(["本店"]);
  const [suppliers, setSuppliers] = useState([]);
  const [hist, setHist] = useState([]);
  const [tab, setTab] = useState("入庫");
  const [scan, setScan] = useState("");
  const [head, setHead] = useState({ location: "", supplier: "", date: today(), slipNo: "" });
  const [lines, setLines] = useState([]);
  const [out, setOut] = useState({ itemId: "", qty: "", location: "", reason: "consume", destination: "", note: "" });
  const [msg, setMsg] = useState({ t: "", ok: true });

  async function load() {
    const [i, s, h, st] = await Promise.all([call("/api/inventory/items", "GET"), call("/api/ga/suppliers", "GET"), call("/api/inventory/movements", "GET"), call("/api/inventory/stock", "GET")]);
    if (i.ok) setItems(i.data.filter((x) => x.status !== "取扱終了" && !x.noStock));
    if (s.ok) setSuppliers(s.data.map((x) => x.name));
    if (h.ok) setHist(h.data);
    if (st.ok) { setLocs(st.data.locs); setHead((p) => ({ ...p, location: p.location || st.data.locs[0] })); setOut((p) => ({ ...p, location: p.location || st.data.locs[0] })); }
    return i.ok ? i.data : [];
  }
  useEffect(() => { (async () => { const d = await load(); if (d.length === 0 && user.company === "TEST") { await call("/api/inventory/items/seed", "POST"); await call("/api/ga/suppliers/seed", "POST"); load(); } })(); }, []);

  const byJan = useMemo(() => new Map(items.filter((i) => i.jan).map((i) => [i.jan, i])), [items]);
  function addItem(it) {
    setLines((ls) => ls.some((l) => l.itemId === it.id) ? ls.map((l) => (l.itemId === it.id ? { ...l, qty: Number(l.qty) + 1 } : l)) : [...ls, { itemId: it.id, name: it.name, qty: 1, unitCost: it.cost || 0 }]);
    setHead((h) => ({ ...h, supplier: h.supplier || it.supplier || "" }));
  }
  function onScan(v) {
    setScan(v);
    const hit = byJan.get(v.trim());
    if (hit) { addItem(hit); setScan(""); }
  }
  const total = lines.reduce((a, l) => a + Math.round((Number(l.qty) || 0) * (Number(l.unitCost) || 0)), 0);

  async function confirmIn() {
    const j = await call("/api/inventory/receive", "POST", { ...head, lines: lines.map((l) => ({ itemId: l.itemId, qty: Number(l.qty), unitCost: Number(l.unitCost) })) });
    if (j.ok) { setMsg({ t: `入庫を確定しました（${j.data.count}品目・${yen(j.data.amount)}）。在庫と買掛金に反映しました。`, ok: true }); setLines([]); setHead((h) => ({ ...h, slipNo: "" })); load(); }
    else setMsg({ t: "入庫を登録できませんでした。", ok: false });
  }
  async function submitOut() {
    const reason = tab === "廃棄" ? "disposal" : tab === "返品" ? "return_out" : out.reason;
    const j = await call("/api/inventory/movements", "POST", { itemId: out.itemId, qty: Number(out.qty), location: out.location, reason, destination: out.destination, note: out.note });
    if (j.ok) { setMsg({ t: "出庫を記録しました。", ok: true }); setOut((o) => ({ ...o, qty: "", note: "" })); load(); }
    else setMsg({ t: j.error === "insufficient_stock" ? `在庫が足りません（現在 ${num(j.stock)}）。` : "登録できませんでした。", ok: false });
  }
  function csv() {
    const head1 = ["日時", "種類", "商品", "数量", "拠点", "仕入先", "伝票番号", "単価", "金額", "担当"];
    const rows = hist.map((m) => [new Date(m.createdAt).toLocaleString("ja-JP"), m.reasonLabel, m.itemName, (m.direction === "out" ? -1 : 1) * m.qty, m.counterpart || m.location, m.supplier, m.slipNo, m.unitCost ?? "", m.amount ?? "", m.createdBy]);
    const text = [head1, ...rows].map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + text], { type: "text/csv" })); a.download = "入出庫履歴.csv"; a.click();
  }

  const shown = useMemo(() => hist.filter((m) => KIND[tab].includes(m.reason)).slice(0, 40), [hist, tab]);
  const selOut = items.find((i) => i.id === out.itemId);

  return (
    <div className="page ledger">
      <div className="ledger-top">
        <h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>入出庫の記録</h2>
        <button className="btn-ghost sm" onClick={csv}>CSV出力</button>
      </div>
      <div className="tabs">{Object.keys(KIND).map((t) => <button key={t} className={"tab" + (tab === t ? " on" : "")} style={tab === t ? { background: ACCENT, borderColor: ACCENT } : undefined} onClick={() => { setTab(t); setMsg({ t: "" }); }}>{t}</button>)}</div>
      {msg.t && <div className="sl-warn" style={msg.ok ? { background: "#E6F4F1", color: "#0F766E" } : undefined}>{msg.t}</div>}
      <div className="sl-grid2" style={{ gridTemplateColumns: "minmax(0,1.2fr) minmax(0,1.5fr)" }}>
        <div className="sl-card">
          {tab === "入庫" ? (
            <>
              <h4>入庫の登録</h4>
              <input className="search" placeholder="バーコードを読み取る（JANコード）／商品名で検索" value={scan} onChange={(e) => onScan(e.target.value)} list="mv-items" />
              <datalist id="mv-items">{items.map((i) => <option key={i.id} value={i.jan || i.name}>{i.name}</option>)}</datalist>
              <div className="tabs" style={{ margin: "6px 0" }}>{items.filter((i) => scan && i.name.includes(scan)).slice(0, 5).map((i) => <button key={i.id} className="tab" onClick={() => { addItem(i); setScan(""); }}>{i.name}</button>)}</div>
              <div className="form2">
                <label className="fld"><span>倉庫・店舗</span><select value={head.location} onChange={(e) => setHead({ ...head, location: e.target.value })}>{locs.map((l) => <option key={l}>{l}</option>)}</select></label>
                <label className="fld"><span>仕入先</span><input list="mv-sup" value={head.supplier} onChange={(e) => setHead({ ...head, supplier: e.target.value })} /><datalist id="mv-sup">{suppliers.map((s) => <option key={s} value={s} />)}</datalist></label>
                <label className="fld"><span>入庫日</span><input type="date" value={head.date} onChange={(e) => setHead({ ...head, date: e.target.value })} /></label>
                <label className="fld"><span>伝票番号</span><input value={head.slipNo} onChange={(e) => setHead({ ...head, slipNo: e.target.value })} /></label>
              </div>
              <table className="sl-tbl"><thead><tr><th>商品</th><th>数量</th><th>単価</th><th>金額</th><th></th></tr></thead>
                <tbody>{lines.map((l, i) => (
                  <tr key={l.itemId}><td>{l.name}</td>
                    <td><input style={{ width: 60 }} inputMode="decimal" value={l.qty} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, qty: e.target.value.replace(/[^0-9.]/g, "") } : x)))} /></td>
                    <td><input style={{ width: 70 }} inputMode="numeric" value={l.unitCost} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, unitCost: e.target.value.replace(/\D/g, "") } : x)))} /></td>
                    <td>{yen(Math.round((Number(l.qty) || 0) * (Number(l.unitCost) || 0)))}</td><td><button className="btn-ghost sm" onClick={() => setLines(lines.filter((_, j) => j !== i))}>×</button></td></tr>))}
                  {lines.length === 0 && <tr><td colSpan={5} className="muted">バーコードを読み取るか、商品名を検索して明細を追加します。</td></tr>}</tbody></table>
              <p style={{ textAlign: "right", fontWeight: 700 }}>合計 {yen(total)}</p>
              <button className="btn-primary" style={{ background: "#16202e", width: "100%" }} disabled={!lines.length || !head.location} onClick={confirmIn}>入庫を確定（在庫と買掛金に反映）</button>
            </>
          ) : (
            <>
              <h4>{tab}の登録</h4>
              <div className="form2" style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
                <label className="fld"><span>商品</span><select value={out.itemId} onChange={(e) => setOut({ ...out, itemId: e.target.value })}><option value="">選択してください</option>{items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
                <label className="fld"><span>倉庫・店舗</span><select value={out.location} onChange={(e) => setOut({ ...out, location: e.target.value })}>{locs.map((l) => <option key={l}>{l}</option>)}</select></label>
                {tab === "出庫" && <label className="fld"><span>理由</span><select value={out.reason} onChange={(e) => setOut({ ...out, reason: e.target.value })}>{OUT_REASONS.filter((r) => r[0] !== "disposal" && r[0] !== "return_out").map((r) => <option key={r[0]} value={r[0]}>{r[1]}</option>)}</select></label>}
                <label className="fld"><span>数量{selOut && `（現在庫 ${num(selOut.stocks?.[out.location] ?? selOut.theoreticalStock)}${selOut.unit}）`}</span><input inputMode="decimal" value={out.qty} onChange={(e) => setOut({ ...out, qty: e.target.value.replace(/[^0-9.]/g, "") })} /></label>
                <label className="fld"><span>メモ（持出先・廃棄の理由など）</span><input value={out.note} onChange={(e) => setOut({ ...out, note: e.target.value })} /></label>
              </div>
              <button className="btn-primary" style={{ background: "#16202e", width: "100%", marginTop: 8 }} disabled={!out.itemId || !(Number(out.qty) > 0)} onClick={submitOut}>{tab}を記録</button>
              <p className="muted" style={{ fontSize: 11.5 }}>レジで売れた分は、会計のたびに自動で出庫に記録されます。</p>
            </>
          )}
        </div>
        <div className="sl-card"><h4>入出庫の履歴</h4>
          <div className="sl-scroll" style={{ maxHeight: 560 }}><table className="sl-tbl">
            <thead><tr><th>日時</th><th>種類</th><th>商品</th><th>数量</th><th>拠点</th><th>担当</th></tr></thead>
            <tbody>{shown.map((m) => (
              <tr key={m.id}><td>{new Date(m.createdAt).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</td><td><span className={"status " + (BADGE[m.reason] || "st-prospect")}>{m.reasonLabel}</span></td>
                <td>{m.itemName}{m.slipNo && <><br /><span className="muted" style={{ fontSize: 11 }}>{m.slipNo}</span></>}</td><td>{m.direction === "out" ? "−" : "+"}{num(m.qty)}</td><td>{m.counterpart || m.location}</td><td>{m.createdBy}</td></tr>))}
              {shown.length === 0 && <tr><td colSpan={6} className="muted">履歴はありません。</td></tr>}</tbody></table></div></div>
      </div>
    </div>
  );
}
