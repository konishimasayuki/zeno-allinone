import AiChat from "./AiChat.jsx";

export default function Assistant() {
  return (
    <div className="page ledger">
      <div className="ledger-top"><h2 className="page-h" style={{ color: "#BE185D", margin: 0 }}>AIアシスタント</h2></div>
      <p className="muted" style={{ fontSize: 12.5 }}>画面右上の「AIに質問」からも、どの画面でも呼び出せます。</p>
      <div className="sl-card" style={{ padding: 0 }}><AiChat /></div>
    </div>
  );
}
