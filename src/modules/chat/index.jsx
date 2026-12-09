import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../core/auth/AuthContext.jsx";

const ACCENT = "#0369A1";
const hm = (ms) => { const d = new Date(ms); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`; };

export default function ChatModule() {
  const { user } = useAuth();
  const [channels, setChannels] = useState([]);
  const [ch, setCh] = useState("general");
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState("");
  const [meId, setMeId] = useState(null);
  const endRef = useRef(null);
  const lastAt = useRef(0);

  useEffect(() => {
    (async () => {
      const r = await fetch("/api/chat/messages?channels=1", { credentials: "include" });
      const j = await r.json();
      if (j.ok) setChannels(j.data);
      const m = await fetch("/api/chat/messages?ch=general", { credentials: "include" }).then((x) => x.json());
      if (m.ok && m.data.length === 0 && user.company === "TEST") await fetch("/api/chat/seed", { method: "POST", credentials: "include" });
    })();
  }, []);

  // チャンネル切替時に読み直し、以降は5秒ごとに新着だけ取得
  useEffect(() => {
    let stop = false;
    setMsgs([]); lastAt.current = 0;
    async function pull() {
      const r = await fetch(`/api/chat/messages?ch=${ch}&after=${lastAt.current}`, { credentials: "include" });
      const j = await r.json();
      if (stop || !j.ok) return;
      setMeId(j.me.id);
      if (j.data.length) {
        lastAt.current = j.data[j.data.length - 1].at;
        setMsgs((p) => [...p, ...j.data.filter((m) => !p.some((x) => x.id === m.id))]);
      }
    }
    pull();
    const t = setInterval(pull, 5000);
    return () => { stop = true; clearInterval(t); };
  }, [ch]);

  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [msgs]);

  async function send(e) {
    e.preventDefault();
    const v = text.trim();
    if (!v) return;
    setText("");
    const r = await fetch("/api/chat/messages", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ch, text: v }) });
    const j = await r.json();
    if (j.ok) { lastAt.current = Math.max(lastAt.current, j.data.at); setMsgs((p) => (p.some((x) => x.id === j.data.id) ? p : [...p, j.data])); }
  }

  return (
    <div className="page chat-page">
      <h2 className="page-h" style={{ color: ACCENT }}>⑫ 社内チャット</h2>
      <div className="tabs">{channels.map((c) => <button key={c.id} className={"tab" + (ch === c.id ? " on" : "")} onClick={() => setCh(c.id)}># {c.name}</button>)}</div>
      <div className="chat-box">
        <div className="chat-list">
          {msgs.length === 0 && <p className="muted" style={{ padding: 12 }}>まだメッセージがありません。</p>}
          {msgs.map((m) => (
            <div key={m.id} className={"msg" + (m.userId === meId ? " mine" : "")}>
              {m.userId !== meId && <span className="msg-name">{m.name}</span>}
              <div className="bubble">{m.text}</div>
              <span className="msg-time">{hm(m.at)}</span>
            </div>
          ))}
          <div ref={endRef} />
        </div>
        <form className="chat-form" onSubmit={send}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="メッセージを入力" maxLength={1000} />
          <button className="btn-primary sm" type="submit" disabled={!text.trim()}>送信</button>
        </form>
      </div>
    </div>
  );
}
