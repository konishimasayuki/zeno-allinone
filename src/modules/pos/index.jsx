import { useState } from "react";
import Register from "./Register.jsx";
import Products from "./Products.jsx";
import Sales from "./Sales.jsx";

const ACCENT = "#0F766E";
const FEATURES = [
  { id: "register", no: "1", label: "レジ", desc: "会計・店内/持ち帰りで税率自動切替・レシート" },
  { id: "sales", no: "2", label: "売上・日計", desc: "売上一覧・税率別日計・レシート再印刷" },
  { id: "products", no: "3", label: "商品マスタ", desc: "商品・価格・飲食料品の設定" },
];

export default function PosModule() {
  const [view, setView] = useState("dashboard");
  const back = () => setView("dashboard");
  if (view === "register") return <Register onBack={back} />;
  if (view === "sales") return <Sales onBack={back} />;
  if (view === "products") return <Products onBack={back} />;
  return (
    <div className="page mod-dash">
      <h2 className="page-h" style={{ color: ACCENT }}>⑨ ポスレジ</h2>
      <p className="mod-dash-sub">使う機能を選んでください。</p>
      <div className="feat-grid">
        {FEATURES.map((f) => (
          <button key={f.id} className="feat-card" style={{ "--fc": ACCENT }} onClick={() => setView(f.id)}>
            <span className="feat-no">{f.no}</span>
            <span className="feat-body"><span className="feat-label">{f.label}</span><span className="feat-desc">{f.desc}</span></span>
          </button>
        ))}
      </div>
    </div>
  );
}
