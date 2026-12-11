import { useEffect, useState } from "react";

const ACCENT = "#B23A48";
const COL = { 高: "#0B6E52", 中: "#9A5A0B", 低: "#7a8494" };

export default function Subsidy() {
  const [d, setD] = useState(null);
  useEffect(() => { fetch("/api/payroll/subsidy", { credentials: "include" }).then((r) => r.json()).then((j) => setD(j.ok ? j.data : null)); }, []);
  if (!d) return <div className="page"><p className="muted">読み込み中…</p></div>;
  return (
    <div className="page ledger">
      <div className="ledger-top"><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>助成金診断AI</h2></div>
      <div className="sl-kpis">
        <div className="sl-kpi"><span>在籍の社員数</span><b>{d.headcount}名</b></div>
        <div className="sl-kpi"><span>パート・契約など</span><b>{d.partTime}名</b></div>
        <div className="sl-kpi"><span>候補の助成金</span><b>{d.list.length}件</b></div>
      </div>
      <div className="sl-card">
        {d.list.map((x) => (
          <div key={x.name} className="sl-act" style={{ cursor: "default", display: "block" }}>
            <b>{x.name}</b> <span style={{ float: "right", color: COL[x.level], fontWeight: 700 }}>可能性 {x.level}</span>
            <p style={{ margin: "4px 0 2px", fontSize: 13, lineHeight: 1.6 }}>{x.why}</p><p className="muted" style={{ margin: 0, fontSize: 12 }}>{x.note}</p>
          </div>
        ))}
      </div>
      <p className="muted" style={{ fontSize: 12 }}>{d.disclaimer}</p>
    </div>
  );
}
