import { useEffect, useMemo, useState } from "react";
import PrintDoc, { yenP } from "../../shared/print/PrintDoc.jsx";

const ACCENT = "#9A5A0B";
const yen = (n) => "¥" + (Number(n) || 0).toLocaleString();
const STATUS_CLASS = { "発注準備": "draft", "発注済": "prospect", "入荷済": "active", "キャンセル": "dormant" };

const STATUS_LABEL = { "発注準備": "下書き", "発注済": "入荷待ち", "入荷済": "入荷済み", "キャンセル": "キャンセル" };
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());

export default function Orders() {
  const [list, setList] = useState([]);
  const [fc, setFc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("発注の提案");
  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function fetchAll() {
    const [o, f] = await Promise.all([call("/api/inventory/orders", "GET"), call("/api/inventory/forecast?ai=0", "GET")]);
    if (o.ok) setList(o.data);
    if (f.ok) setFc(f.data);
  }
  async function init() { setLoading(true); await fetchAll(); setLoading(false); }
  useEffect(() => { init(); }, []);

  const tabs = ["発注の提案", "発注書", "入荷待ち"];
  const proposals = useMemo(() => (fc ? fc.rows.filter((r) => r.recommend > 0) : []), [fc]);
  const shownOrders = useMemo(() => (tab === "入荷待ち" ? list.filter((o) => o.status === "発注済") : list), [list, tab]);
  const waiting = list.filter((o) => o.status === "発注済").length;

  async function createFromProposals() {
    setBusy(true);
    const by = {};
    for (const r of proposals) (by[r.supplier || "（仕入先未設定）"] = by[r.supplier || "（仕入先未設定）"] || []).push({ itemId: r.id, code: r.code, name: r.name, qty: r.recommend, cost: r.cost });
    for (const [supplier, lines] of Object.entries(by)) await call("/api/inventory/orders", "POST", { supplier, lines });
    setBusy(false); setMsg(`${Object.keys(by).length}社分の発注書を下書きで作成しました。内容を確認して仕入先に送ってください。`); setTab("発注書"); fetchAll();
  }

  if (creating) return <OrderEditor onBack={() => { setCreating(false); init(); }} />;
  if (openId) return <OrderDetail id={openId} onBack={() => { setOpenId(null); init(); }} />;

  const w = fc?.weekly;
  const max = w ? Math.max(1, ...w.values) : 1;
  const today = (new Date(Date.now() + 9 * 3600000).getUTCDay() + 6) % 7;
  return (
    <div className="page ledger">
      <div className="ledger-top">
        <h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>発注・AI需要予測</h2>
        <button className="btn-primary sm" style={{ background: "#16202e" }} onClick={() => setCreating(true)}>発注書を作成</button>
      </div>
      {msg && <div className="sl-warn" style={{ background: "#E6F4F1", color: "#0F766E" }}>{msg}</div>}
      <div className="tabs">{tabs.map((t) => <button key={t} className={"tab" + (tab === t ? " on" : "")} style={tab === t ? { background: ACCENT, borderColor: ACCENT } : undefined} onClick={() => setTab(t)}>{t}{t === "入荷待ち" && waiting > 0 ? `（${waiting}）` : ""}</button>)}</div>
      {loading ? <p className="muted">読み込み中…</p> : (
        <>
          <div className="sl-grid2" style={{ gridTemplateColumns: "minmax(0,1.7fr) minmax(0,1fr)" }}>
            <div className="sl-card"><div className="sl-card-h"><h4>曜日ごとの販売予測（全商品の点数）</h4><span className="muted" style={{ fontSize: 12 }}>{w?.basedOn ? "直近4週間の平均" : "販売実績がまだありません"}</span></div>
              <div style={{ display: "flex", alignItems: "flex-end", gap: 10, height: 150, padding: "8px 4px 0" }}>
                {(w?.labels || []).map((l, i) => (
                  <div key={l} style={{ flex: 1, textAlign: "center" }}>
                    <div style={{ fontSize: 11 }}>{w.values[i]}</div>
                    <div style={{ height: Math.max(4, (w.values[i] / max) * 110), background: i === today ? "#D4451F" : "#D8D3C8", borderRadius: 4 }} />
                    <div style={{ fontSize: 11, marginTop: 4 }}>{l}</div>
                  </div>))}
              </div></div>
            <div className="sl-card" style={{ background: "#16202e", color: "#fff" }}>
              <h4 style={{ color: "#fff" }}>AIの発注提案</h4>
              {proposals.length === 0 ? <p style={{ fontSize: 13, opacity: 0.8 }}>いま発注が必要な商品はありません。</p> : proposals.slice(0, 4).map((r) => (
                <p key={r.id} style={{ display: "flex", justifyContent: "space-between", margin: "6px 0", fontSize: 13 }}><span>{r.name}</span><b>{r.recommend}{r.unit || ""}／{yen(r.recommend * r.cost)}</b></p>))}
              <p style={{ fontSize: 11.5, opacity: 0.7 }}>{fc?.weekly?.basedOn ? "直近4週間のレジの販売実績と現在庫から計算しています。" : "販売実績がないため、現在庫と発注点から計算しています。"}</p>
              <button className="btn-primary" style={{ background: "#D4451F", width: "100%" }} disabled={busy || proposals.length === 0} onClick={createFromProposals}>この内容で発注書を作成（{proposals.length}品目）</button>
            </div>
          </div>
          {tab !== "発注の提案" && (
            <div className="sl-card"><h4>発注書の一覧</h4>
              <div className="sl-scroll"><table className="sl-tbl"><thead><tr><th>発注番号</th><th>仕入先</th><th>発注日</th><th>納品予定</th><th>金額</th><th>送信方法</th><th>状態</th></tr></thead>
                <tbody>{shownOrders.map((o) => (
                  <tr key={o.id} onClick={() => setOpenId(o.id)} style={{ cursor: "pointer" }}><td>{o.code}</td><td><b>{o.supplier}</b></td><td>{new Date(o.createdAt).toLocaleDateString("ja-JP", { month: "numeric", day: "numeric" })}</td><td>{o.expectedDate ? o.expectedDate.slice(5).replace("-", "/") : "—"}</td><td>{yen(o.total)}</td><td>{o.method || "—"}</td>
                    <td><span className={"status st-" + (STATUS_CLASS[o.status] || "prospect")}>{STATUS_LABEL[o.status] || o.status}</span></td></tr>))}
                  {shownOrders.length === 0 && <tr><td colSpan={7} className="muted">発注書はありません。</td></tr>}</tbody></table></div></div>
          )}
          {tab === "発注の提案" && (
            <div className="sl-card"><h4>発注が必要な商品</h4>
              <div className="sl-scroll"><table className="sl-tbl"><thead><tr><th>商品</th><th>仕入先</th><th>現在庫</th><th>発注点</th><th>残り日数</th><th>提案数量</th><th>状態</th></tr></thead>
                <tbody>{proposals.map((r) => (
                  <tr key={r.id}><td><b>{r.name}</b></td><td>{r.supplier || "—"}</td><td>{Math.round(r.stock * 10) / 10}</td><td>{r.reorderPoint}</td><td>{r.daysLeft >= 999 ? "—" : r.daysLeft + "日"}</td><td><b>{r.recommend}</b></td><td><span className={"status st-" + (r.risk === "欠品危険" ? "overdue" : r.risk === "要注意" ? "partial" : "active")}>{r.risk}</span></td></tr>))}
                  {proposals.length === 0 && <tr><td colSpan={7} className="muted">提案はありません。</td></tr>}</tbody></table></div></div>
          )}
        </>
      )}
    </div>
  );
}

function OrderEditor({ onBack }) {
  const [items, setItems] = useState([]);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState({}); // itemId -> {qty}
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const r = await fetch("/api/inventory/items", { credentials: "include" });
      const j = await r.json();
      setItems(j.ok ? j.data.filter((i) => i.status !== "取扱終了") : []);
    })();
  }, []);

  const filtered = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return items.filter((i) => !kw || [i.code, i.name, i.maker, i.supplier].join(" ").toLowerCase().includes(kw));
  }, [items, q]);

  function setQty(it, qty) {
    setPicked((p) => {
      const n = { ...p };
      if (!qty || qty <= 0) delete n[it.id];
      else n[it.id] = { itemId: it.id, code: it.code, name: it.name, qty, cost: it.cost, supplier: it.supplier };
      return n;
    });
  }

  async function save() {
    setBusy(true);
    const bySupplier = {};
    for (const l of Object.values(picked)) (bySupplier[l.supplier || "（仕入先未設定）"] = bySupplier[l.supplier || "（仕入先未設定）"] || []).push(l);
    for (const [supplier, lines] of Object.entries(bySupplier)) {
      await fetch("/api/inventory/orders", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ supplier, lines }) });
    }
    setBusy(false); onBack();
  }

  const count = Object.keys(picked).length;
  return (
    <div className="page ledger">
      <div className="ledger-top"><button className="back-btn" onClick={onBack}>← 一覧</button><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>発注を作成</h2></div>
      <p className="muted" style={{ fontSize: 12 }}>数量を入れた商品が発注対象。仕入先ごとに発注書が分かれます。</p>
      <div className="ledger-tools"><input className="search" placeholder="商品・メーカー・仕入先で検索" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="cust-list">
        {filtered.slice(0, 60).map((i) => (
          <div key={i.id} className="bonus-row">
            <div className="bonus-info"><span className="cust-code">{i.code}</span>{i.name}<small className="muted"> 在庫{i.theoreticalStock}／{i.supplier}</small></div>
            <input className="st-input" inputMode="numeric" placeholder="数量" value={picked[i.id]?.qty ?? ""} onChange={(e) => setQty(i, Number(e.target.value.replace(/[^0-9]/g, "")) || 0)} />
          </div>
        ))}
      </div>
      {count > 0 && (
        <div className="st-actions">
          <button className="btn-primary" style={{ background: ACCENT }} disabled={busy} onClick={save}>{busy ? "作成中…" : `${count}品目で発注を作成`}</button>
        </div>
      )}
    </div>
  );
}

function OrderDetail({ id, onBack }) {
  const [o, setO] = useState(null);
  const [busy, setBusy] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [method, setMethod] = useState("メール");
  const [expected, setExpected] = useState(() => new Date(Date.now() + 9 * 3600000 + 3 * 86400000).toISOString().slice(0, 10));
  async function load() {
    const r = await fetch(`/api/inventory/orders/${id}`, { credentials: "include" });
    const j = await r.json();
    if (j.ok) setO(j.data);
  }
  useEffect(() => { load(); }, []);
  if (!o) return <div className="page"><p className="muted">読み込み中…</p></div>;

  async function transition(status, msg, extra = {}) {
    if (msg && !confirm(msg)) return;
    setBusy(true);
    await fetch(`/api/inventory/orders/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ status, ...extra }) });
    setBusy(false); load();
  }
  async function remove() {
    if (!confirm("この発注を削除しますか？")) return;
    setBusy(true);
    await fetch(`/api/inventory/orders/${id}`, { method: "DELETE", credentials: "include" });
    setBusy(false); onBack();
  }

  return (
    <div className="page ledger">
      <div className="ledger-top">
        <button className="back-btn" onClick={onBack}>← 一覧</button>
        <h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>{o.code}</h2>
        <span className={"status st-" + (STATUS_CLASS[o.status] || "prospect")} style={{ marginLeft: "auto" }}>{STATUS_LABEL[o.status] || o.status}</span>
        <button className="btn-primary sm" style={{ background: ACCENT }} onClick={() => setPrinting(true)}>PDF出力</button>
      </div>
      {printing && (() => {
        const sub = o.lines.reduce((t, l) => t + (Number(l.amount) || 0), 0);
        const tax = Math.floor(sub * 0.1);
        return (
          <PrintDoc title="発 注 書" docNo={o.code} date={o.createdAt} to={`${o.supplier} 御中`}
            fileName={`発注書_${o.code}_${o.supplier}`} onClose={() => setPrinting(false)}>
            <div className="pd-subject">下記の通り発注いたします。</div>
            <div className="pd-grand top"><span>ご発注金額（税込）</span><span>{yenP(sub + tax)}</span></div>
            <table className="pd-table full">
              <thead><tr><th>品番</th><th>品名</th><th className="num">数量</th><th className="num">単価</th><th className="num">金額</th></tr></thead>
              <tbody>
                {o.lines.map((l, i) => (
                  <tr key={i}>
                    <td>{l.code}</td><td>{l.name}</td>
                    <td className="num">{l.qty}</td><td className="num">{yenP(l.cost)}</td><td className="num">{yenP(l.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <table className="pd-sum">
              <tbody>
                <tr><td>小計（税抜）</td><td className="num">{yenP(sub)}</td></tr>
                <tr><td>消費税（10%）</td><td className="num">{yenP(tax)}</td></tr>
                <tr className="sum"><td>合計</td><td className="num">{yenP(sub + tax)}</td></tr>
              </tbody>
            </table>
            {o.note && <div className="pd-note">備考：{o.note}</div>}
          </PrintDoc>
        );
      })()}
      <div className="cust-sub" style={{ marginBottom: 12 }}>{o.status === "発注準備" && <a className="btn-ghost sm" style={{ textDecoration: "none", float: "right" }} href={`mailto:?subject=${encodeURIComponent(`【発注】${o.code}`)}&body=${encodeURIComponent(`${o.supplier} 御中\n\n下記のとおり発注いたします。\n\n${o.lines.map((l) => `${l.name} ×${l.qty}`).join("\n")}\n\n合計 ${yen(o.total)}（税別）`)}`}>メール文を作る</a>}仕入先: <b>{o.supplier}</b>{o.method && <>　送信：{o.method}</>}{o.expectedDate && <>　納品予定：{o.expectedDate}</>}　合計 <b>{yen(o.total)}</b></div>

      <div className="exp-detail-list">
        {o.lines.map((l, i) => (
          <div key={i} className="exp-detail-row">
            <div className="edr-main"><span className="cust-code">{l.code}</span><span className="edr-desc">{l.name}</span></div>
            <div className="edr-right"><span className="edr-amount">{l.qty} × {yen(l.cost)} = {yen(l.amount)}</span></div>
          </div>
        ))}
      </div>

      {o.history?.length > 0 && (
        <div className="exp-history">
          <div className="pb-label">履歴</div>
          {o.history.map((h, i) => <div key={i} className="hist-row">{new Date(h.at).toLocaleDateString("ja-JP")} — {h.by} が{h.action}</div>)}
        </div>
      )}

      <div className="st-actions">
        {o.status === "発注準備" && <button className="btn-ghost danger" disabled={busy} onClick={remove}>削除</button>}
        <span style={{ flex: 1 }} />
        {o.status === "発注準備" && <>
          <select value={method} onChange={(e) => setMethod(e.target.value)}>{["メール", "FAX", "電話", "その他"].map((m) => <option key={m}>{m}</option>)}</select>
          <label style={{ fontSize: 12 }}>納品予定 <input type="date" value={expected} onChange={(e) => setExpected(e.target.value)} /></label>
          <button className="btn-ghost" disabled={busy} onClick={() => transition("キャンセル", "この発注をキャンセルしますか？")}>キャンセル</button>
          <button className="btn-primary" style={{ background: ACCENT }} disabled={busy} onClick={() => transition("発注済", `仕入先へ発注を確定します（送信方法：${method}）。よろしいですか？`, { method, expectedDate: expected })}>仕入先に送る（発注確定）</button>
        </>}
        {o.status === "発注済" && <button className="btn-primary" style={{ background: "#0B6E52" }} disabled={busy} onClick={() => transition("入荷済", "入荷を登録します。数量が在庫に加算されます。よろしいですか？")}>入荷（在庫反映）</button>}
      </div>
      {o.status === "入荷済" && <p className="muted" style={{ fontSize: 11.5, marginTop: 10 }}>入荷済み。数量は在庫・入出庫の履歴・買掛金に反映されました。</p>}
    </div>
  );
}
