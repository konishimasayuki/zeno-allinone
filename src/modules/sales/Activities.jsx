import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../core/auth/AuthContext.jsx";

const ACCENT = "#1657B0";
export const KINDS = ["訪問", "電話", "メール", "会議"];
const today = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() + 9 * 3600 * 1000 - n * 86400000).toISOString().slice(0, 10);
const ICON = { 訪問: "🚶", 電話: "📞", メール: "✉️", 会議: "👥" };
const post = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());

// 活動の記録フォーム（顧客画面・商談画面・活動履歴画面の共通）
export function ActivityForm({ customers, customer, deal, initial, onClose, onDone }) {
  const { user } = useAuth();
  const [f, setF] = useState({
    customerId: initial?.customerId || customer?.id || deal?.customerId || "", kind: initial?.kind || "訪問", date: initial?.date || today(),
    summary: initial?.summary || "", nextAction: initial?.nextAction || "", nextDate: initial?.nextDate || "", staff: initial?.staff || user.name,
  });
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const cust = (customers || []).find((c) => c.id === f.customerId) || customer;
  async function save() {
    setBusy(true);
    const body = { ...f, customerName: cust?.name || deal?.customerName || "", dealId: initial?.dealId || deal?.id || "" };
    const j = initial?.id ? await post(`/api/sales/activities/${initial.id}`, "PUT", body) : await post("/api/sales/activities", "POST", body);
    setBusy(false);
    if (j.ok) onDone(j.data);
  }
  async function del() { if (!confirm("この記録を削除しますか？")) return; await fetch(`/api/sales/activities/${initial.id}`, { method: "DELETE", credentials: "include" }); onDone(null); }
  return (
    <div className="modal-back" style={{ zIndex: 70 }} onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>{initial?.id ? "活動を編集" : "活動を記録"}</h3>
        <div className="form2">
          {!customer && !deal && (
            <label className="fld wide-col"><span>顧客</span>
              <select value={f.customerId} onChange={(e) => set("customerId", e.target.value)}><option value="">選択してください</option>{(customers || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          )}
          <label className="fld"><span>種類</span><select value={f.kind} onChange={(e) => set("kind", e.target.value)}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select></label>
          <label className="fld"><span>日付</span><input type="date" value={f.date} onChange={(e) => set("date", e.target.value)} /></label>
          <label className="fld wide-col"><span>内容</span><textarea rows={2} value={f.summary} onChange={(e) => set("summary", e.target.value)} /></label>
          <label className="fld"><span>次のアクション</span><input value={f.nextAction} onChange={(e) => set("nextAction", e.target.value)} /></label>
          <label className="fld"><span>実施予定日</span><input type="date" value={f.nextDate} onChange={(e) => set("nextDate", e.target.value)} /></label>
          <label className="fld"><span>担当者</span><input value={f.staff} onChange={(e) => set("staff", e.target.value)} /></label>
        </div>
        <div className="modal-actions">
          {initial?.id && <button className="btn-ghost danger" onClick={del}>削除</button>}
          <span style={{ flex: 1 }} />
          <button className="btn-ghost" onClick={onClose}>キャンセル</button>
          <button className="btn-primary" disabled={busy || !f.customerId || !f.summary} onClick={save}>{busy ? "保存中…" : "保存"}</button>
        </div>
      </div>
    </div>
  );
}

function csvOut(rows) {
  const head = ["日付", "種類", "顧客", "内容", "次のアクション", "予定日", "担当"];
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const body = rows.map((a) => [a.date, a.kind, a.customerName, a.summary, a.nextAction, a.nextDate, a.staff].map(esc).join(","));
  const blob = new Blob(["﻿" + [head.join(","), ...body].join("\r\n")], { type: "text/csv" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `営業活動_${today()}.csv`; a.click();
}

export default function Activities() {
  const { user } = useAuth();
  const [acts, setActs] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [last, setLast] = useState({});
  const [kind, setKind] = useState("すべて");
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    const [a, o] = await Promise.all([fetch("/api/sales/activities", { credentials: "include" }).then((r) => r.json()), fetch("/api/sales/overview", { credentials: "include" }).then((r) => r.json())]);
    let list = a.ok ? a.data : [];
    if (!list.length && user.company === "TEST") {
      if (!(o.data?.customers || []).length) { await fetch("/api/sales/customers/seed", { method: "POST", credentials: "include" }); }
      await fetch("/api/sales/activities/seed", { method: "POST", credentials: "include" });
      list = (await fetch("/api/sales/activities", { credentials: "include" }).then((r) => r.json())).data || [];
    }
    const o2 = (await fetch("/api/sales/overview", { credentials: "include" }).then((r) => r.json())).data || { customers: [] };
    setActs(list); setCustomers(o2.customers); setLoading(false);
  }
  useEffect(() => { load(); }, []);

  const month = today().slice(0, 7);
  const thisMonth = useMemo(() => acts.filter((a) => a.date.startsWith(month)), [acts, month]);
  const byKind = useMemo(() => KINDS.map((k) => [k, thisMonth.filter((a) => a.kind === k).length]), [thisMonth]);
  const byStaff = useMemo(() => { const m = {}; for (const a of thisMonth) m[a.staff || "—"] = (m[a.staff || "—"] || 0) + 1; return Object.entries(m).sort((a, b) => b[1] - a[1]); }, [thisMonth]);
  const stale = useMemo(() => {
    const lastBy = {}; for (const a of acts) if (!lastBy[a.customerId] || a.date > lastBy[a.customerId]) lastBy[a.customerId] = a.date;
    const lim = daysAgo(14);
    return customers.filter((c) => c.status === "取引中" || c.status === "見込み").map((c) => ({ c, d: lastBy[c.id] || "" })).filter((x) => x.d < lim).sort((a, b) => a.d.localeCompare(b.d)).slice(0, 8);
  }, [acts, customers]);
  const shown = kind === "すべて" ? acts : acts.filter((a) => a.kind === kind);
  const todo = acts.filter((a) => a.nextAction && a.nextDate >= today()).sort((a, b) => a.nextDate.localeCompare(b.nextDate)).slice(0, 5);

  return (
    <div className="page ledger">
      <div className="ledger-top">
        <h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>活動履歴</h2>
        <button className="btn-ghost sm" onClick={() => csvOut(shown)}>CSVで出力</button>
        <button className="btn-primary sm" onClick={() => setForm({})}>＋ 活動を記録</button>
      </div>
      {loading ? <p className="muted">読み込み中…</p> : (
        <div className="sl-grid2">
          <div>
            <div className="tabs">{["すべて", ...KINDS].map((k) => <button key={k} className={"tab" + (kind === k ? " on" : "")} onClick={() => setKind(k)}>{k}</button>)}</div>
            <div className="sl-card">
              {shown.length === 0 && <p className="muted">記録がありません。</p>}
              {shown.slice(0, 60).map((a) => (
                <button key={a.id} className="sl-act" onClick={() => setForm(a)}>
                  <span className="sl-act-ic">{ICON[a.kind]}</span>
                  <span className="sl-act-b"><b>{a.customerName}</b><span className="muted"> ／ {a.kind} ／ {a.staff}</span><br />{a.summary}
                    {a.nextAction && <><br /><span className="sl-next">▶ 次：{a.nextAction}{a.nextDate ? `（${a.nextDate}）` : ""}</span></>}</span>
                  <span className="sl-act-d">{a.date.slice(5).replace("-", "/")}</span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="sl-card"><h4>今月の活動件数（{thisMonth.length}件）</h4>
              <div className="sl-kinds">{byKind.map(([k, n]) => <div key={k}><b>{n}</b><span>{ICON[k]} {k}</span></div>)}</div>
              {byStaff.map(([s, n]) => <div key={s} className="sl-bar"><span>{s}</span><i style={{ width: `${Math.max(8, (n / byStaff[0][1]) * 100)}%` }} /><b>{n}</b></div>)}
            </div>
            <div className="sl-card"><h4>予定されている次のアクション</h4>
              {todo.length === 0 && <p className="muted">なし</p>}
              {todo.map((a) => <p key={a.id} className="sl-li"><b>{a.nextDate.slice(5).replace("-", "/")}</b> {a.customerName}：{a.nextAction}</p>)}
            </div>
            <div className="sl-card"><h4>2週間以上連絡していない顧客</h4>
              {stale.length === 0 && <p className="muted">該当なし</p>}
              {stale.map(({ c, d }) => <p key={c.id} className="sl-li"><button className="sl-link" onClick={() => setForm({ customerId: c.id, kind: "電話" })}>{c.name}</button><span className="muted"> 最終 {d ? d.slice(5).replace("-", "/") : "記録なし"}</span></p>)}
            </div>
          </div>
        </div>
      )}
      {form && <ActivityForm customers={customers} initial={form.id || form.customerId ? form : null} onClose={() => setForm(null)} onDone={() => { setForm(null); load(); }} />}
    </div>
  );
}
