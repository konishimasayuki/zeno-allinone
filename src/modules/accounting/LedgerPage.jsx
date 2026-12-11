import { useState } from "react";
import Journal from "./Journal.jsx";
import FixedAssets from "./FixedAssets.jsx";

// 仕訳日記帳・固定資産台帳（説明資料 共P-04）
export default function LedgerPage() {
  const [tab, setTab] = useState("journal");
  return (
    <div>
      <div className="tabs" style={{ margin: "14px 20px 0" }}>
        {[["journal", "仕訳日記帳・試算表"], ["assets", "固定資産台帳"]].map(([k, l]) => <button key={k} className={"tab" + (tab === k ? " on" : "")} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {tab === "journal" ? <Journal onBack={() => {}} /> : <div className="page ledger"><FixedAssets /></div>}
    </div>
  );
}
