import { useState } from "react";
import Register from "./Register.jsx";
import Products from "./Products.jsx";
import Sales from "./Sales.jsx";
import OrderBoard from "./OrderBoard.jsx";
import Tables from "./Tables.jsx";

const ACCENT = "#0F766E";
const FEATURES = [
  { id: "register", no: "1", label: "レジ", desc: "会計・店内/持ち帰りで税率自動切替・レシート" },
  { id: "orders", no: "2", label: "オーダー受付", desc: "テーブルからの注文・調理状況・テーブル会計" },
  { id: "tables", no: "3", label: "テーブル・QR", desc: "テーブル番号の設定・QRコードの発行と印刷" },
  { id: "sales", no: "4", label: "売上・日計", desc: "売上一覧・税率別日計・レシート再印刷" },
  { id: "products", no: "5", label: "商品マスタ", desc: "商品・価格・飲食料品の設定" },
];

export default function PosModule() {
  const [view, setView] = useState("dashboard");
  const back = () => setView("dashboard");
  if (view === "register") return <Register onBack={back} />;
  if (view === "orders") return <OrderBoard onBack={back} />;
  if (view === "tables") return <Tables onBack={back} />;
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
