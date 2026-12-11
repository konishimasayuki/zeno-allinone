import { useEffect, useState } from "react";
import { useAuth } from "../../core/auth/AuthContext.jsx";
import { ActivityForm } from "./Activities.jsx";

export const STAGES = ["初回接触", "ヒアリング", "提案", "見積提出", "受注"];
export const PROB = { 初回接触: 10, ヒアリング: 30, 提案: 50, 見積提出: 80, 受注: 100, 失注: 0 };
const yen = (n) => "¥" + (Number(n) || 0).toLocaleString();
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());

// 商談の詳細（概要／見積／活動履歴／ファイル）
export default function DealDetail({ deal: init, customers, isNew, onClose, onChanged, onQuote }) {
  const { user } = useAuth();
  const [d, setD] = useState({ title: "", customerId: "", customerName: "", phase: "初回接触", amount: 0, probability: 10, owner: user.name, expectedDate: "", nextAction: "", note: "", contacts: [], events: [], ...init });
  const [id, setId] = useState(isNew ? "" : init.id);
  const [tab, setTab] = useState("概要");
  const [acts, setActs] = useState([]);
  const [docs, setDocs] = useState([]);
  const [advice, setAdvice] = useState("");
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [lost, setLost] = useState(false);
  const set = (k, v) => setD((p) => ({ ...p, [k]: v }));

  async function loadFull() {
    if (!id) return;
    const j = await call(`/api/sales/deals/${id}`, "GET");
    if (j.ok) setD((p) => ({ ...p, ...j.data }));
    const a = await call(`/api/sales/activities?customerId=${d.customerId}`, "GET");
    setActs((a.ok ? a.data : []).filter((x) => !x.dealId || x.dealId === id));
    const q = await call("/api/quote/docs", "GET");
    setDocs((q.ok ? q.data : []).filter((x) => x.customerName === d.customerName && x.type !== "delivery"));
  }
  useEffect(() => { loadFull(); }, [id]);

  async function save(extra = {}) {
    setBusy(true);
    const body = { ...d, ...extra };
    delete body.fileCount;
    const j = id ? await call(`/api/sales/deals/${id}`, "PUT", body) : await call("/api/sales/deals", "POST", body);
    if (j.ok && !id && (d.contacts?.length || d.events?.length)) await call(`/api/sales/deals/${j.data.id}`, "PUT", { contacts: d.contacts, events: d.events });
    setBusy(false);
    if (j.ok) { setD((p) => ({ ...p, ...j.data })); setId(j.data.id); onChanged && onChanged(); return j.data; }
  }
  async function stage(p) { const prob = PROB[p]; set("phase", p); set("probability", prob); if (id) await save({ phase: p, probability: prob }); }
  async function askAi() {
    if (!id) await save();
    setAdvice("考え中…");
    const j = await call("/api/sales/ai/advice", "POST", { dealId: id || (await save())?.id });
    setAdvice(j.ok ? j.data.text : "提案を取得できませんでした。");
  }
  function onCust(cid) { const c = customers.find((x) => x.id === cid); setD((p) => ({ ...p, customerId: cid, customerName: c?.name || "", owner: p.owner || c?.owner || "" })); }
  async function addFile(file) {
    if (!file || file.size > 200000) return alert("200KBまでのファイルを添付できます。大きなファイルは別途保管してください。");
    const data = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(file); });
    const cur = (await call(`/api/sales/deals/${id}`, "GET")).data;
    const j = await call(`/api/sales/deals/${id}`, "PUT", { files: [...(cur.files || []), { name: file.name, type: file.type, size: file.size, data }] });
    if (j.ok) setD((p) => ({ ...p, files: j.data.files }));
  }
  async function rmFile(i) { const files = d.files.filter((_, n) => n !== i); const j = await call(`/api/sales/deals/${id}`, "PUT", { files }); if (j.ok) setD((p) => ({ ...p, files: j.data.files })); }
  async function markLost() { const reason = prompt("失注の理由（任意）") ?? null; if (reason === null) return; await save({ phase: "失注", probability: 0, lostReason: reason }); onClose(); }

  const contacts = d.contacts || [], events = d.events || [];
  const done = STAGES.indexOf(d.phase);
  const TABS = id ? ["概要", "見積", "活動履歴", "ファイル"] : ["概要"];

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal wide sl-deal" onClick={(e) => e.stopPropagation()}>
        <div className="sl-deal-h">
          <div><h3 style={{ margin: 0 }}>{id ? d.title : "商談を追加"}</h3><span className="muted">{d.customerName} {d.code ? `／ ${d.code}` : ""}</span></div>
          <div className="sl-deal-btns">
            {id && d.phase !== "失注" && d.phase !== "受注" && <button className="btn-ghost sm danger" onClick={markLost}>失注にする</button>}
            {id && <button className="btn-ghost sm" onClick={() => onQuote && onQuote(d)}>見積書を作る</button>}
            {id && d.phase !== "受注" && <button className="btn-primary sm" onClick={async () => { await stage("受注"); }}>受注にする</button>}
          </div>
        </div>
        <div className="tabs">{TABS.map((t) => <button key={t} className={"tab" + (tab === t ? " on" : "")} onClick={() => setTab(t)}>{t}</button>)}</div>

        {tab === "概要" && (
          <>
            {d.phase === "失注" && <p className="sl-warn">失注{d.lostReason ? `：${d.lostReason}` : ""}</p>}
            <div className="sl-steps">
              {STAGES.map((s, i) => (
                <button key={s} className={"sl-step" + (i < done ? " done" : i === done ? " now" : "")} onClick={() => stage(s)}><i>{i < done ? "✓" : i + 1}</i>{s}</button>
              ))}
            </div>
            <div className="form2">
              <label className="fld wide-col"><span>商談名</span><input value={d.title} onChange={(e) => set("title", e.target.value)} /></label>
              <label className="fld"><span>顧客</span>
                <select value={d.customerId} onChange={(e) => onCust(e.target.value)}><option value="">選択</option>{customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
              <label className="fld"><span>担当営業</span><input value={d.owner || ""} onChange={(e) => set("owner", e.target.value)} /></label>
              <label className="fld"><span>見込み金額（円）</span><input type="number" inputMode="numeric" value={d.amount} onChange={(e) => set("amount", e.target.value)} /></label>
              <label className="fld"><span>確度（％）</span><input type="number" inputMode="numeric" value={d.probability} onChange={(e) => set("probability", e.target.value)} /></label>
              <label className="fld"><span>受注予定日</span><input type="date" value={d.expectedDate || ""} onChange={(e) => set("expectedDate", e.target.value)} /></label>
              <label className="fld"><span>次のアクション</span><input value={d.nextAction || ""} onChange={(e) => set("nextAction", e.target.value)} /></label>
            </div>

            <div className="sl-cols">
              <div className="sl-card"><h4>次の予定</h4>
                {events.map((e, i) => (
                  <div key={i} className="sl-ev"><input value={e.date} onChange={(x) => set("events", events.map((v, n) => n === i ? { ...v, date: x.target.value } : v))} style={{ width: 120 }} />
                    <input value={e.text} onChange={(x) => set("events", events.map((v, n) => n === i ? { ...v, text: x.target.value } : v))} />
                    <button className="i-del" onClick={() => set("events", events.filter((_, n) => n !== i))}>×</button></div>
                ))}
                <button className="btn-ghost sm" onClick={() => set("events", [...events, { date: new Date(Date.now() + 9 * 3600000 + 86400000 * 3).toISOString().slice(0, 10), text: "", kind: "" }])}>＋ 予定を追加</button>
              </div>
              <div className="sl-card"><h4>関係者</h4>
                {contacts.map((c, i) => (
                  <div key={i} className="sl-ev"><input value={c.name} placeholder="氏名" onChange={(x) => set("contacts", contacts.map((v, n) => n === i ? { ...v, name: x.target.value } : v))} />
                    <select value={c.role} onChange={(x) => set("contacts", contacts.map((v, n) => n === i ? { ...v, role: x.target.value } : v))}>{["決裁者", "担当窓口", "担当営業", "その他"].map((r) => <option key={r}>{r}</option>)}</select>
                    <button className="i-del" onClick={() => set("contacts", contacts.filter((_, n) => n !== i))}>×</button></div>
                ))}
                <button className="btn-ghost sm" onClick={() => set("contacts", [...contacts, { name: "", role: "担当窓口", title: "" }])}>＋ 関係者を追加</button>
              </div>
            </div>
            <label className="fld"><span>メモ</span><textarea rows={2} value={d.note || ""} onChange={(e) => set("note", e.target.value)} /></label>

            <div className="sl-ai">
              <b>営業AIのアドバイス</b>
              <p>{advice || "この商談の進め方をAIに相談できます。"}</p>
              <button className="btn-ghost sm" onClick={askAi}>提案をもらう</button>
            </div>
          </>
        )}

        {tab === "見積" && (
          <div className="sl-card">
            {docs.length === 0 && <p className="muted">この顧客宛の見積書・請求書はまだありません。</p>}
            {docs.map((q) => <p key={q.id} className="sl-li"><b>{q.no}</b> {q.type === "quote" ? "見積書" : "請求書"} ／ {q.status} ／ {yen(q.total)}</p>)}
            <button className="btn-primary sm" onClick={() => onQuote && onQuote(d)}>見積書を作る</button>
          </div>
        )}

        {tab === "活動履歴" && (
          <div className="sl-card">
            <button className="btn-primary sm" onClick={() => setForm({})}>＋ 活動を記録</button>
            {acts.length === 0 && <p className="muted">記録がありません。</p>}
            {acts.slice(0, 30).map((a) => <p key={a.id} className="sl-li"><b>{a.date.slice(5).replace("-", "/")}</b> {a.kind}：{a.summary}{a.nextAction ? `（次：${a.nextAction}）` : ""}</p>)}
          </div>
        )}

        {tab === "ファイル" && (
          <div className="sl-card">
            {(d.files || []).length === 0 && <p className="muted">添付ファイルはありません（1件200KBまで・5件まで）。</p>}
            {(d.files || []).map((f, i) => <p key={i} className="sl-li"><a href={f.data} download={f.name}>{f.name}</a><span className="muted"> {Math.round(f.size / 1024)}KB</span> <button className="i-del" onClick={() => rmFile(i)}>×</button></p>)}
            <input type="file" onChange={(e) => { addFile(e.target.files?.[0]); e.target.value = ""; }} />
          </div>
        )}

        {tab === "概要" && (
          <div className="modal-actions">
            {id && <button className="btn-ghost danger" onClick={async () => { if (confirm("この商談を削除しますか？")) { await call(`/api/sales/deals/${id}`, "DELETE"); onChanged && onChanged(); onClose(); } }}>削除</button>}
            <span style={{ flex: 1 }} />
            <button className="btn-ghost" onClick={onClose}>閉じる</button>
            <button className="btn-primary" disabled={busy || !d.title || !d.customerId} onClick={async () => { const r = await save(); if (r && !id) setTab("概要"); }}>{busy ? "保存中…" : "保存"}</button>
          </div>
        )}
        {tab !== "概要" && <div className="modal-actions"><span style={{ flex: 1 }} /><button className="btn-ghost" onClick={onClose}>閉じる</button></div>}
      </div>
      {form && <ActivityForm customers={customers} deal={d} initial={null} onClose={() => setForm(null)} onDone={() => { setForm(null); loadFull(); }} />}
    </div>
  );
}
