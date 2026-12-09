import { useState } from "react";
import DocList from "./DocList.jsx";

const ACCENT = "#C2410C";
const FEATURES = [
  { id: "quote", no: "1", label: "見積書", desc: "作成・請求書への変換・PDF出力" },
  { id: "invoice", no: "2", label: "請求書", desc: "適格請求書（税率ごとの合計・登録番号）" },
];

export default function QuoteModule() {
  const [view, setView] = useState("dashboard");
  if (view === "quote" || view === "invoice") {
    return <DocList type={view} onBack={() => setView("dashboard")} onSwitch={setView} />;
  }
  return (
    <div className="page mod-dash">
      <h2 className="page-h" style={{ color: ACCENT }}>⑧ 見積・請求</h2>
      <p className="mod-dash-sub">使う機能を選んでください。税率10%と軽減8%が混ざっていても、税率ごとに1回だけ消費税を計算します。</p>
      <div className="feat-grid">
        {FEATURES.map((f) => (
          <button key={f.id} className="feat-card" style={{ "--fc": ACCENT }} onClick={() => setView(f.id)}>
            <span className="feat-no">{f.no}</span>
            <span className="feat-body">
              <span className="feat-label">{f.label}</span>
              <span className="feat-desc">{f.desc}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
