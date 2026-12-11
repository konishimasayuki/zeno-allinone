import { useEffect, useState } from "react";
import Expenses from "./Expenses.jsx";
import Journal from "./Journal.jsx";
import Financial from "./Financial.jsx";
import CashFlow from "./CashFlow.jsx";

const FEATURES = [
  { id: "expenses", no: "1", label: "経費精算", desc: "申請・承認・立替精算（ガソリン自動計算）", ready: true },
  { id: "journal",  no: "2", label: "仕訳日記帳・試算表", desc: "仕訳入力・仕訳日記帳・勘定科目明細・試算表", ready: true },
  { id: "financial",no: "3", label: "財務三表", desc: "貸借対照表・損益計算書・資金", ready: true },
  { id: "cash",     no: "4", label: "資金繰り", desc: "入金/支払予定・将来の資金推移", ready: true },
];

const ACCENT = "#0B6E52";

export default function AccountingModule() {
  const [view, setView] = useState("dashboard");
  const [pending, setPending] = useState(null);

  async function loadPending() {
    try {
      const r = await fetch("/api/accounting/expenses", { credentials: "include" });
      const j = await r.json();
      setPending(j.ok ? j.data.filter((e) => e.status === "申請中").length : 0);
    } catch { setPending(0); }
  }
  useEffect(() => { loadPending(); }, []);

  if (view === "expenses") return <Expenses onBack={() => { setView("dashboard"); loadPending(); }} />;
  if (view === "journal") return <Journal onBack={() => setView("dashboard")} />;
  if (view === "financial") return <Financial onBack={() => setView("dashboard")} />;
  if (view === "cash") return <CashFlow onBack={() => setView("dashboard")} />;

  return (
    <div className="page mod-dash">
      <h2 className="page-h" style={{ color: ACCENT }}>③ 会計管理</h2>
      <p className="mod-dash-sub">使う機能を選んでください。</p>
      <div className="feat-grid">
        {FEATURES.map((f) => (
          <button key={f.id} className={"feat-card" + (f.ready ? "" : " soon")} style={{ "--fc": ACCENT }}
            disabled={!f.ready} onClick={() => f.ready && setView(f.id)}>
            <span className="feat-no">{f.no}</span>
            <span className="feat-body">
              <span className="feat-label">{f.label}</span>
              <span className="feat-desc">{f.desc}</span>
            </span>
            {f.id === "expenses" && pending !== null && pending > 0 && (
              <span className="feat-badge">未承認 {pending}</span>
            )}
            {!f.ready && <span className="feat-soon">近日</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
