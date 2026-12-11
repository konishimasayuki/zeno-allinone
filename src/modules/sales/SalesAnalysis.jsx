import { useEffect, useMemo, useState } from "react";
import AiChat from "./AiChat.jsx";

const ACCENT = "#1657B0";
const yen = (n) => "¥" + (Math.round(Number(n)) || 0).toLocaleString();
const get = (u) => fetch(u, { credentials: "include" }).then((r) => r.json());
const jst = (t = Date.now()) => new Date(t + 9 * 3600 * 1000).toISOString().slice(0, 10);
const addM = (ym, n) => { const [y, m] = ym.split("-").map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };

export default function SalesAnalysis() {
  const [tab, setTab] = useState("売上分析");
  const [docs, setDocs] = useState([]);
  const [deals, setDeals] = useState([]);
  const [by, setBy] = useState("customer");
  useEffect(() => {
    get("/api/quote/docs?type=invoice").then((j) => setDocs((j.ok ? j.data : []).filter((d) => d.status !== "下書き")));
    get("/api/sales/overview").then((j) => setDeals(j.data?.deals || []));
  }, []);

  const A = useMemo(() => {
    const now = jst().slice(0, 7), months = Array.from({ length: 12 }, (_, i) => addM(now, i - 11));
    const mm = Object.fromEntries(months.map((m) => [m, 0]));
    const y1 = addM(now, -11) + "-01", y0 = addM(now, -23) + "-01";
    const cust = {}, prod = {};
    for (const d of docs) {
      const ym = (d.issueDate || "").slice(0, 7);
      if (ym in mm) mm[ym] += d.total;
      const cur = d.issueDate >= y1, prev = d.issueDate >= y0 && d.issueDate < y1;
      if (cur || prev) { const c = cust[d.customerName] ||= { cur: 0, prev: 0 }; c[cur ? "cur" : "prev"] += d.total; }
      if (cur) for (const it of d.items || []) { const p = prod[it.name] ||= { amount: 0, qty: 0 }; p.amount += it.amount || 0; p.qty += Number(it.qty) || 0; }
    }
    const total = Object.values(mm).reduce((s, v) => s + v, 0);
    const open = deals.filter((d) => !["受注", "失注"].includes(d.phase));
    const fc = Array.from({ length: 3 }, (_, i) => { const m = addM(now, i); return [m, open.filter((d) => (d.expectedDate || "").startsWith(m)).reduce((s, d) => s + d.amount * d.probability / 100, 0)]; });
    const won = deals.filter((d) => d.phase === "受注").length, lost = deals.filter((d) => d.phase === "失注").length;
    return { months, mm, total, cust: Object.entries(cust).sort((a, b) => b[1].cur - a[1].cur), prod: Object.entries(prod).sort((a, b) => b[1].amount - a[1].amount), fc, rate: won + lost ? Math.round(won / (won + lost) * 100) : null, open };
  }, [docs, deals]);

  const max = Math.max(1, ...Object.values(A.mm));
  function csv() {
    const rows = [["月", "売上（税込）"], ...A.months.map((m) => [m, A.mm[m]]), [], ["顧客", "直近12か月", "前年同期間", "前年比"], ...A.cust.map(([n, c]) => [n, c.cur, c.prev, c.prev ? Math.round(c.cur / c.prev * 100) + "%" : ""])];
    const blob = new Blob(["﻿" + rows.map((r) => r.map((v) => `"${v ?? ""}"`).join(",")).join("\r\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `売上分析_${jst()}.csv`; a.click();
  }

  return (
    <div className="page ledger">
      <div className="ledger-top"><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>営業AI・売上分析</h2>
        {tab === "売上分析" && <><button className="btn-ghost sm" onClick={csv}>CSVで出力</button><button className="btn-ghost sm" onClick={() => window.print()}>印刷／PDF</button></>}</div>
      <div className="tabs">{["売上分析", "営業AIに相談"].map((t) => <button key={t} className={"tab" + (tab === t ? " on" : "")} onClick={() => setTab(t)}>{t}</button>)}</div>

      {tab === "営業AIに相談" ? <AiChat onBack={() => {}} /> : (
        <>
          <div className="sl-kpis">
            <div className="sl-kpi"><span>直近12か月の売上</span><b>{yen(A.total)}</b></div>
            <div className="sl-kpi"><span>進行中の商談</span><b>{A.open.length}件</b><i>{yen(A.open.reduce((s, d) => s + d.amount, 0))}</i></div>
            <div className="sl-kpi"><span>受注率</span><b>{A.rate === null ? "—" : A.rate + "%"}</b></div>
            <div className="sl-kpi"><span>AI受注見込み（今月）</span><b>{yen(A.fc[0][1])}</b></div>
          </div>
          <div className="sl-card"><h4>月別売上（請求書ベース・税込）</h4>
            <div className="sl-chart">{A.months.map((m) => <div key={m}><i style={{ height: `${Math.max(2, A.mm[m] / max * 100)}%` }} title={yen(A.mm[m])} /><span>{Number(m.slice(5))}月</span></div>)}</div>
          </div>
          <div className="sl-grid2">
            <div className="sl-card"><div className="sl-card-h"><h4>ランキング</h4>
              <div className="tabs" style={{ margin: 0 }}>{[["customer", "顧客別"], ["product", "品目別"]].map(([k, l]) => <button key={k} className={"tab" + (by === k ? " on" : "")} onClick={() => setBy(k)}>{l}</button>)}</div></div>
              <table className="sl-tbl"><thead>{by === "customer" ? <tr><th>#</th><th>顧客</th><th className="num">直近12か月</th><th className="num">前年比</th></tr> : <tr><th>#</th><th>品目</th><th className="num">数量</th><th className="num">売上（税抜）</th></tr>}</thead>
                <tbody>{by === "customer" ? A.cust.slice(0, 10).map(([n, c], i) => <tr key={n}><td>{i + 1}</td><td><b>{n}</b></td><td className="num">{yen(c.cur)}</td><td className="num">{c.prev ? Math.round(c.cur / c.prev * 100) + "%" : "新規"}</td></tr>)
                  : A.prod.slice(0, 10).map(([n, p], i) => <tr key={n}><td>{i + 1}</td><td><b>{n}</b></td><td className="num">{p.qty}</td><td className="num">{yen(p.amount)}</td></tr>)}</tbody></table>
            </div>
            <div className="sl-card"><h4>AI受注見込み（確度×金額）</h4>
              {A.fc.map(([m, v]) => <div key={m} className="sl-bar"><span>{Number(m.slice(5))}月</span><i style={{ width: `${Math.max(4, v / Math.max(1, ...A.fc.map((x) => x[1])) * 100)}%` }} /><b>{yen(v)}</b></div>)}
              <p className="muted" style={{ marginTop: 8 }}>進行中の商談を受注予定月ごとに、確度を掛けて合計しています。受注予定日が未入力の商談は含まれません。</p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
