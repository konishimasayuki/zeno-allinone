import { useEffect, useState } from "react";
import { yen } from "../../shared/tax.js";
import SaleDetail from "./SaleDetail.jsx";

const ACCENT = "#0F766E";
const today = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);

function DayLedger() {
  const [date, setDate] = useState(today());
  const [list, setList] = useState([]);
  const [show, setShow] = useState(null);

  async function load() {
    const r = await fetch(`/api/pos/sales?date=${date}`, { credentials: "include" });
    const j = await r.json();
    setList(j.ok ? j.data : []);
  }
  useEffect(() => { load(); }, [date]);

  // 日計：税率ごと・支払方法ごと
  const rates = { 10: { gross: 0, tax: 0 }, 8: { gross: 0, tax: 0 } };
  const methods = {};
  let total = 0;
  const voided = list.filter((s) => s.voided);
  for (const s of list) {
    if (s.voided) continue; // 取消済は売上に含めない
    total += s.total;
    for (const x of (s.payments || [{ method: s.method, amount: s.total }])) methods[x.method] = (methods[x.method] || 0) + x.amount;
    for (const g of s.groups) { rates[g.rate].gross += g.gross; rates[g.rate].tax += g.tax; }
  }

  return (
    <div>
      <div className="ledger-top">
        <h4 style={{ margin: 0 }}>日計・明細</h4>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="search" style={{ maxWidth: 170, marginLeft: "auto" }} />
      </div>
      <div className="stat-pills">
        <span className="pill total">売上 {yen(total)}</span>
        <span className="pill">{list.length - voided.length}件</span>{voided.length > 0 && <span className="pill">取消 {voided.length}件</span>}
        <span className="pill">10%対象 {yen(rates[10].gross)}（内税 {yen(rates[10].tax)}）</span>
        <span className="pill">8%対象 {yen(rates[8].gross)}（内税 {yen(rates[8].tax)}）</span>
        {Object.entries(methods).map(([m, v]) => <span className="pill" key={m}>{m} {yen(v)}</span>)}
      </div>
      <div className="cust-list">
        {list.map((s) => (
          <button key={s.id} className={"cust-row" + (s.voided ? " is-void" : "")} onClick={() => setShow(s)}>
            <div className="cust-main">
              <span className="cust-code">{s.no}</span>
              <span className="cust-name">{new Date(s.createdAt).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })}　{s.mode === "takeout" ? "持ち帰り" : "店内"}</span>
              <span className="status st-prospect">{s.voided ? "取消済" : s.method}</span>
              <span style={{ marginLeft: "auto", fontWeight: 800 }}>{yen(s.total)}</span>
            </div>
            <div className="cust-sub">{s.items.map((i) => `${i.name}×${i.qty}`).join("、")}</div>
          </button>
        ))}
        {list.length === 0 && <p className="muted">この日の売上はありません。</p>}
      </div>
      {show && <SaleDetail sale={show} onClose={() => setShow(null)} onChanged={() => { setShow(null); load(); }} />}
    </div>
  );
}

const call = (url) => fetch(url, { credentials: "include" }).then((r) => r.json());
const RC = { A: "#0F766E", B: "#9A5A0B", C: "#B23A48" };

export default function Sales() {
  const [ym, setYm] = useState(today().slice(0, 7));
  const [d, setD] = useState(null);
  const [tab, setTab] = useState("daily");
  useEffect(() => {
    (async () => {
      let j = await call(`/api/pos/analysis?ym=${ym}`);
      if (j.ok && !j.data.count && ym === today().slice(0, 7)) {
        await fetch("/api/pos/products/seed", { method: "POST", credentials: "include" });
        await fetch("/api/pos/tables/seed", { method: "POST", credentials: "include" });
        await fetch("/api/pos/sales/seed", { method: "POST", credentials: "include" });
        j = await call(`/api/pos/analysis?ym=${ym}`);
      }
      setD(j.ok ? j.data : null);
    })();
  }, [ym]);
  if (!d) return <div className="page"><p className="muted">読み込み中…</p></div>;

  function csv() {
    const rows = tab === "item" ? [["ランク", "商品", "数量", "売上", "構成比%"], ...d.items.map((x) => [x.rank, x.name, x.qty, x.amount, x.share])]
      : tab === "hour" ? [["時間帯", "売上", "件数"], ...d.hourly.map((h) => [`${h.hour}時`, h.total, h.count])]
      : [["日", "売上", "件数"], ...d.daily.map((x) => [x.day, x.total, x.count])];
    const blob = new Blob(["\ufeff" + rows.map((r) => r.map((v) => `"${v}"`).join(",")).join("\r\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `売上分析_${ym}_${tab}.csv`; a.click();
  }
  const series = tab === "hour" ? d.hourly.map((h) => ({ l: `${h.hour}`, v: h.total })) : d.daily.map((x) => ({ l: String(x.day), v: x.total }));
  const max = Math.max(1, ...series.map((x) => x.v));
  const topI = series.findIndex((x) => x.v === max);

  return (
    <div className="page ledger">
      <div className="ledger-top"><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>売上分析</h2>
        <input type="month" value={ym} onChange={(e) => setYm(e.target.value)} style={{ border: "1px solid #d9dfea", borderRadius: 8, padding: 6 }} />
        {tab !== "ledger" && <button className="btn-primary sm" style={{ background: ACCENT }} onClick={csv}>CSV出力</button>}</div>
      <div className="tabs">{[["daily", "日別"], ["hour", "時間帯別"], ["item", "商品別"], ["kind", "区分別"], ["ledger", "日計・明細"]].map(([k, l]) => <button key={k} className={"tab" + (tab === k ? " on" : "")} onClick={() => setTab(k)} style={tab === k ? { background: ACCENT, borderColor: ACCENT } : undefined}>{l}</button>)}</div>
      {tab === "ledger" ? <DayLedger /> : (
        <>
          <div className="sl-kpis">
            <div className="sl-kpi"><span>今月の売上</span><b>{yen(d.total)}</b><i style={{ color: d.momPct >= 0 ? "#0B6E52" : "#B23A48" }}>{d.momPct == null ? "前月データなし" : `前月同期比 ${d.momPct >= 0 ? "+" : ""}${d.momPct}%`}</i></div>
            <div className="sl-kpi"><span>客数</span><b>{d.guests.toLocaleString()}人</b><i>{d.count}会計</i></div>
            <div className="sl-kpi"><span>客単価</span><b>{yen(d.avgSpend)}</b></div>
            <div className="sl-kpi"><span>テーブルオーダー比率</span><b>{d.tableRatio}%</b></div>
          </div>
          {(tab === "daily" || tab === "hour") && (
            <div className="sl-grid2" style={{ gridTemplateColumns: "minmax(0,2fr) minmax(0,1fr)" }}>
              <div className="sl-card"><div className="sl-card-h"><h4>{tab === "hour" ? "時間帯別の売上（月合計）" : "日別の売上"}</h4><span className="muted" style={{ fontSize: 12 }}>単位：円</span></div>
                <div style={{ display: "flex", alignItems: "flex-end", gap: tab === "hour" ? 8 : 3, height: 190 }}>
                  {series.map((x, i) => <div key={i} style={{ flex: 1, textAlign: "center", fontSize: tab === "hour" ? 11 : 9 }} title={yen(x.v)}><div style={{ height: x.v / max * 150, background: i === topI ? ACCENT : "#d9d4c8", borderRadius: 3 }} /><span className="muted">{x.l}</span></div>)}
                </div></div>
              <AbcCard d={d} />
            </div>
          )}
          {tab === "item" && (
            <div className="sl-grid2" style={{ gridTemplateColumns: "minmax(0,2fr) minmax(0,1fr)" }}>
              <div className="sl-card"><h4>商品別の売上（ABC分析）</h4><div className="sl-scroll"><table className="sl-tbl" style={{ cursor: "default" }}>
                <thead><tr><th>ランク</th><th>商品</th><th className="num">数量</th><th className="num">売上</th><th className="num">構成比</th></tr></thead>
                <tbody>{d.items.map((x) => <tr key={x.name}><td><b style={{ color: RC[x.rank] }}>{x.rank}</b></td><td>{x.name}</td><td className="num">{x.qty}</td><td className="num">{yen(x.amount)}</td><td className="num">{x.share}%</td></tr>)}</tbody></table></div></div>
              <AbcCard d={d} />
            </div>
          )}
          {tab === "kind" && (
            <div className="sl-grid2">
              <div className="sl-card"><h4>カテゴリ別</h4>{d.byCat.map(([c, v]) => <Bar key={c} l={c} v={v} t={d.total} />)}</div>
              <div className="sl-card"><h4>支払方法別</h4>{Object.entries(d.method).map(([c, v]) => <Bar key={c} l={c} v={v} t={d.total} />)}<h4 style={{ marginTop: 14 }}>店内・持ち帰り</h4>{Object.entries(d.mode).map(([c, v]) => <Bar key={c} l={c} v={v} t={d.total} />)}</div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
function Bar({ l, v, t }) { const p = t ? Math.round(v / t * 100) : 0; return <div style={{ margin: "9px 0" }}><div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}><span>{l}</span><b>{yen(v)}（{p}%）</b></div><div className="ot-bar"><i style={{ width: `${p}%`, background: ACCENT }} /></div></div>; }
function AbcCard({ d }) {
  return (
    <div className="sl-card"><h4>ABC分析</h4>
      {["A", "B", "C"].map((r) => <p key={r} className="sl-li" style={{ fontSize: 13 }}><b style={{ color: RC[r] }}>{r}</b>　{d.items.filter((x) => x.rank === r).slice(0, 4).map((x) => x.name).join("・") || "—"}　<span className="muted">{d.items.filter((x) => x.rank === r).reduce((a, x) => a + x.share, 0).toFixed(0)}%</span></p>)}
      <h4 style={{ marginTop: 10 }}>AIのメモ</h4>{d.tips.map((t, i) => <p key={i} style={{ fontSize: 12.5, lineHeight: 1.7, margin: "0 0 6px" }}>{t}</p>)}</div>
  );
}
