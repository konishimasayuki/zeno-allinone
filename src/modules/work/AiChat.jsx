import { useEffect, useRef, useState } from "react";

const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const SAMPLES = ["今日やることを教えて", "今月の売上はどう？", "在庫が少ない商品は？", "期限が近い契約や未入金は？"];

// 会社のデータをもとに答えるチャット。回答に関係する画面を開くボタンを出す。
export default function AiChat({ compact, onNavigate }) {
  const [msgs, setMsgs] = useState([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, busy]);

  async function ask(text) {
    const question = (text ?? q).trim();
    if (!question || busy) return;
    setQ(""); setBusy(true);
    const history = msgs.map((m) => ({ role: m.role, text: m.text }));
    setMsgs((m) => [...m, { role: "user", text: question }]);
    const j = await call("/api/work/assistant", "POST", { question, history }).catch(() => null);
    setBusy(false);
    setMsgs((m) => [...m, j?.ok ? { role: "ai", text: j.data.answer, links: j.data.links, demo: j.data.demo } : { role: "ai", text: "回答を取得できませんでした。しばらくしてからもう一度お試しください。" }]);
  }
  function go(l) { if (onNavigate) onNavigate(); window.dispatchEvent(new CustomEvent("zeno:goto", { detail: { group: l.group, sub: l.sub } })); }

  return (
    <div className={"ai-chat" + (compact ? " compact" : "")}>
      <div className="ai-msgs">
        {msgs.length === 0 && (
          <div className="ai-hello">
            <p>会社のデータをもとに答えます。たとえば：</p>
            {SAMPLES.map((s) => <button key={s} className="tab" onClick={() => ask(s)}>{s}</button>)}
            <p className="muted" style={{ fontSize: 11.5 }}>あなたが使える機能のデータだけを参照します。回答は、画面で確認してからご利用ください。</p>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={"ai-msg " + m.role}>
            <div className="ai-bubble" style={{ whiteSpace: "pre-wrap" }}>{m.text}</div>
            {m.links?.length > 0 && <div className="ai-links">{m.links.map((l) => <button key={l.sub} className="btn-ghost sm" onClick={() => go(l)}>{l.label}を開く →</button>)}</div>}
          </div>
        ))}
        {busy && <div className="ai-msg ai"><div className="ai-bubble muted">考えています…</div></div>}
        <div ref={end} />
      </div>
      <form className="ai-input" onSubmit={(e) => { e.preventDefault(); ask(); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="質問を入力（例：今月の売上は？）" maxLength={500} />
        <button className="btn-primary sm" style={{ background: "#BE185D" }} disabled={busy || !q.trim()}>送信</button>
      </form>
    </div>
  );
}
