import { useEffect, useState } from "react";
import { yen } from "../../shared/tax.js";

const ACCENT = "#0F766E";
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const today = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
const LABEL = { 10000: "10,000円", 5000: "5,000円", 2000: "2,000円", 1000: "1,000円", 500: "500円", 100: "100円", 50: "50円", 10: "10円", 5: "5円", 1: "1円" };

export default function RegisterClose() {
  const [date, setDate] = useState(today());
  const [d, setD] = useState(null);
  const [counts, setCounts] = useState({});
  const [float, setFloat] = useState(20000);
  const [note, setNote] = useState("");
  const [tab, setTab] = useState("today");
  const [busy, setBusy] = useState(false);

  async function load() {
    const j = await call(`/api/pos/close?date=${date}`, "GET");
    if (!j.ok) return setD(null);
    setD(j.data); setFloat(j.data.float); setCounts(j.data.closed?.counts || {}); setNote(j.data.closed?.note || "");
  }
  useEffect(() => { load(); }, [date]);
  if (!d) return <div className="page"><p className="muted">読み込み中…</p></div>;

  const counted = d.denoms.reduce((a, v) => a + v * (Number(counts[v]) || 0), 0);
  const expected = d.cash + Number(float || 0);
  const diff = counted - expected;
  const entered = Object.values(counts).some((v) => Number(v) > 0);
  async function close() {
    if (!entered && !confirm("現金を数えていませんが、このまま締めますか？")) return;
    setBusy(true); await call("/api/pos/close", "POST", { date, counts, float: Number(float), note }); setBusy(false); load();
  }
  const pct = (v) => (d.total ? Math.round(v / d.total * 100) : 0);
  const methods = Object.entries(d.byMethod).sort((a, b) => b[1] - a[1]);
  const cl = d.closed;

  return (
    <div className="page ledger">
      <div className="ledger-top"><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>レジ締め・キャッシュドロア</h2>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ border: "1px solid #d9dfea", borderRadius: 8, padding: 6 }} />
        <button className="btn-ghost sm" onClick={() => window.print()}>日報を印刷</button>
        <button className="btn-primary sm" style={{ background: ACCENT }} disabled={busy} onClick={close}>{cl ? "締め直す" : "レジを締める"}</button></div>
      <div className="tabs">{[["today", "本日のレジ締め"], ["history", "過去の記録"]].map(([k, l]) => <button key={k} className={"tab" + (tab === k ? " on" : "")} onClick={() => setTab(k)} style={tab === k ? { background: ACCENT, borderColor: ACCENT } : undefined}>{l}</button>)}</div>

      {tab === "today" ? (
        <div className="print-area">
          {cl && <p className="sl-warn" style={{ background: "#E6F4F1", color: ACCENT }}>{new Date(cl.closedAt + 9 * 3600000).toISOString().slice(11, 16)} に {cl.closedBy} が締めました。過不足 {cl.diff === 0 ? "なし" : yen(cl.diff)}</p>}
          <div className="sl-kpis">
            <div className="sl-kpi"><span>本日の売上</span><b>{yen(d.total)}</b><i>{d.count}件{d.voided ? `（取消 ${d.voided}件）` : ""}</i></div>
            <div className="sl-kpi"><span>現金</span><b>{yen(d.cash)}</b><i>{pct(d.cash)}%</i></div>
            <div className="sl-kpi"><span>キャッシュレス</span><b>{yen(d.cashless)}</b><i>{pct(d.cashless)}%</i></div>
            <div className={"sl-kpi" + (entered && diff !== 0 ? " overdue" : "")}><span>過不足</span><b>{entered ? (diff === 0 ? "なし" : (diff > 0 ? "+" : "−") + yen(Math.abs(diff))) : "—"}</b><i>{entered ? (diff === 0 ? "帳簿と一致" : "確認してください") : "現金を数えると表示"}</i></div>
          </div>
          <div className="sl-grid2">
            <div className="sl-card"><div className="sl-card-h"><h4>現金の数え（金種別）</h4><span className="muted" style={{ fontSize: 12 }}>帳簿 {yen(expected)}</span></div>
              <table className="sl-tbl" style={{ cursor: "default" }}><thead><tr><th>金種</th><th>枚数</th><th className="num">金額</th></tr></thead>
                <tbody>{d.denoms.map((v) => <tr key={v}><td>{LABEL[v]}</td><td><input type="number" min="0" value={counts[v] ?? ""} onChange={(e) => setCounts({ ...counts, [v]: e.target.value })} style={{ width: 70, border: "1px solid #d9dfea", borderRadius: 6, padding: 4 }} /></td><td className="num">{yen(v * (Number(counts[v]) || 0))}</td></tr>)}
                  <tr><td colSpan={2}><b>合計（ドロアの現金）</b></td><td className="num"><b>{yen(counted)}</b></td></tr>
                  <tr><td colSpan={2}>釣銭準備金 <input type="number" value={float} onChange={(e) => setFloat(e.target.value)} style={{ width: 90, border: "1px solid #d9dfea", borderRadius: 6, padding: 4, marginLeft: 6 }} /></td><td className="num">−{yen(Number(float) || 0)}</td></tr>
                  <tr><td colSpan={2}><b>現金売上（実際）</b></td><td className="num"><b>{yen(counted - (Number(float) || 0))}</b></td></tr></tbody></table>
              <label className="fld"><span>メモ（過不足の理由など）</span><input value={note} onChange={(e) => setNote(e.target.value)} /></label></div>
            <div className="sl-card"><h4>支払方法の内訳</h4>
              {methods.map(([m, v]) => <div key={m} style={{ margin: "10px 0" }}><div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}><span>{m}</span><b>{yen(v)}</b></div><div className="ot-bar"><i style={{ width: `${pct(v)}%`, background: m === "現金" ? ACCENT : "#16202e" }} /></div></div>)}
              {!methods.length && <p className="muted">この日の売上はありません。</p>}
              <p className="muted" style={{ fontSize: 11.5 }}>分割会計は、支払方法ごとに分けて集計しています。取消した会計は含みません。</p></div>
          </div>
        </div>
      ) : (
        <div className="sl-card"><div className="sl-scroll"><table className="sl-tbl" style={{ cursor: "default" }}>
          <thead><tr><th>日付</th><th className="num">売上</th><th className="num">現金売上</th><th className="num">数えた現金</th><th className="num">過不足</th><th>担当</th></tr></thead>
          <tbody>{d.history.map((h) => <tr key={h.date} onClick={() => { setDate(h.date); setTab("today"); }}><td>{h.date}</td><td className="num">{yen(h.total)}</td><td className="num">{yen(h.cash)}</td><td className="num">{yen(h.counted)}</td>
            <td className="num" style={{ color: h.diff ? "#B23A48" : undefined }}>{h.diff === 0 ? "なし" : (h.diff > 0 ? "+" : "−") + yen(Math.abs(h.diff))}</td><td>{h.closedBy}</td></tr>)}
            {!d.history.length && <tr><td colSpan={6} className="muted">まだ締めの記録がありません。</td></tr>}</tbody></table></div></div>
      )}
    </div>
  );
}
