import { useEffect, useMemo, useState } from "react";
import { yen } from "../../shared/tax.js";

const ACCENT = "#0F766E";
const CHANNELS = ["電話", "Web", "Instagram", "LINE", "来店"];
const PAYMENTS = ["店頭払い", "事前決済", "オンライン決済"];
const STATUSES = ["予約", "来店", "キャンセル", "無断キャンセル"];
const ST_CLS = { 予約: "partial", 来店: "active", キャンセル: "prospect", 無断キャンセル: "overdue" };
const HOURS = Array.from({ length: 10 }, (_, i) => 11 + i);
const today = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
const addDays = (iso, n) => new Date(new Date(iso + "T00:00:00Z").getTime() + n * 86400000).toISOString().slice(0, 10);
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

export default function Reservations() {
  const [date, setDate] = useState(today());
  const [d, setD] = useState(null);
  const [tables, setTables] = useState([]);
  const [tab, setTab] = useState("day");
  const [form, setForm] = useState(null);

  async function load(dt = date) {
    let j = await call(`/api/pos/reservations?date=${dt}`, "GET");
    if (j.ok && dt === today() && !j.data.list.length && !j.data.upcoming.length) {
      await fetch("/api/pos/tables/seed", { method: "POST", credentials: "include" });
      await fetch("/api/pos/reservations/seed", { method: "POST", credentials: "include" });
      j = await call(`/api/pos/reservations?date=${dt}`, "GET");
    }
    setD(j.ok ? j.data : null);
  }
  useEffect(() => { load(date); }, [date]);
  useEffect(() => { call("/api/pos/tables", "GET").then((j) => j.ok && setTables(j.data)); }, []);
  const rows = useMemo(() => {
    const list = d?.list || [];
    const names = [...new Set([...tables.map((t) => t.name), ...list.map((r) => r.tableName).filter(Boolean)])];
    return names;
  }, [d, tables]);
  if (!d) return <div className="page"><p className="muted">読み込み中…</p></div>;

  const set = (k, v) => setForm((p) => ({ ...p, [k]: v }));
  async function save() {
    const t = tables.find((x) => x.id === form.tableId);
    const body = { ...form, tableName: t?.name || "" };
    const j = form.id ? await call(`/api/pos/reservations/${form.id}`, "PUT", body) : await call("/api/pos/reservations", "POST", body);
    if (j.ok) { setForm(null); load(); }
  }
  async function status(r, st) { await call(`/api/pos/reservations/${r.id}`, "PUT", { status: st }); load(); }
  const k = d.kpi;
  const dayList = d.list;

  return (
    <div className="page ledger">
      <div className="ledger-top"><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>予約管理</h2>
        <button className="btn-ghost sm" onClick={() => setDate(addDays(date, -1))}>＜</button>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ border: "1px solid #d9dfea", borderRadius: 8, padding: 6 }} />
        <button className="btn-ghost sm" onClick={() => setDate(addDays(date, 1))}>＞</button>
        <button className="btn-primary sm" style={{ background: ACCENT }} onClick={() => setForm({ date, time: "18:00", name: "", party: 2, tableId: "", channel: "電話", payment: "店頭払い", amount: 0, memo: "" })}>予約を追加</button></div>
      <div className="sl-kpis">
        <div className="sl-kpi"><span>この日の予約</span><b>{k.count}組</b><i>{k.seats}席</i></div>
        <div className="sl-kpi"><span>Web予約（今月）</span><b>{k.webRate}%</b><i>Web・Instagram・LINE</i></div>
        <div className={"sl-kpi" + (k.noShow ? " overdue" : "")}><span>無断キャンセル（今月）</span><b>{k.noShow}件</b></div>
        <div className="sl-kpi"><span>事前決済</span><b>{k.prepaidCount}件</b><i>{yen(k.prepaidAmount)}</i></div>
      </div>
      <div className="tabs">{[["day", "日"], ["list", "予約一覧"], ["next", "今後の予約"]].map(([t, l]) => <button key={t} className={"tab" + (tab === t ? " on" : "")} onClick={() => setTab(t)} style={tab === t ? { background: ACCENT, borderColor: ACCENT } : undefined}>{l}</button>)}</div>

      {tab === "day" && (
        <div className="sl-card"><h4>{date.slice(5).replace("-", "月")}日の予約表（席 × 時間帯）</h4>
          <div className="sl-scroll"><table className="sl-tbl" style={{ cursor: "default", tableLayout: "fixed", minWidth: 640 }}>
            <thead><tr><th style={{ width: 90 }}>席</th>{HOURS.map((h) => <th key={h}>{h}:00</th>)}</tr></thead>
            <tbody>{rows.map((name) => (
              <tr key={name}><td><b>{name}</b></td>
                {HOURS.map((h) => {
                  const r = dayList.find((x) => x.tableName === name && !["キャンセル", "無断キャンセル"].includes(x.status) && toMin(x.time) < (h + 1) * 60 && toMin(x.time) + x.durationMin > h * 60);
                  return <td key={h} onClick={() => r && setForm(r)} style={{ padding: 2, cursor: r ? "pointer" : "default" }}>{r ? <div style={{ background: ACCENT, color: "#fff", borderRadius: 6, fontSize: 11, padding: "4px 4px", whiteSpace: "nowrap", overflow: "hidden" }}>{toMin(r.time) >= h * 60 ? `${r.name}${r.party}名` : "〃"}</div> : <div style={{ background: "#f1f2f5", borderRadius: 6, height: 24 }} />}</td>;
                })}</tr>
            ))}{!rows.length && <tr><td colSpan={11} className="muted">テーブルが未登録です（「テーブル・QR」で追加）。</td></tr>}</tbody>
          </table></div>
          <p className="muted" style={{ fontSize: 11.5 }}>席を指定していない予約は、下の「予約一覧」に表示されます。</p></div>
      )}
      {(tab === "day" || tab === "list" || tab === "next") && (
        <div className="sl-card"><h4>{tab === "next" ? "今後の予約" : "予約一覧"}</h4><div className="sl-scroll"><table className="sl-tbl" style={{ cursor: "default" }}>
          <thead><tr>{tab === "next" && <th>日付</th>}<th>時間</th><th>お名前</th><th>人数</th><th>席</th><th>経路</th><th>支払い</th><th>メモ</th><th>状態</th></tr></thead>
          <tbody>{(tab === "next" ? d.upcoming : dayList).map((r) => (
            <tr key={r.id}>{tab === "next" && <td>{r.date.slice(5).replace("-", "/")}</td>}<td>{r.time}</td><td><b onClick={() => setForm(r)} style={{ cursor: "pointer", textDecoration: "underline" }}>{r.name}</b></td><td>{r.party}名</td><td>{r.tableName || "—"}</td><td>{r.channel}</td>
              <td>{r.payment === "店頭払い" ? "店頭払い" : <span className={"status st-" + (r.paid ? "active" : "partial")}>{r.payment}{r.paid ? "・入金済" : "・未入金"}</span>}</td><td>{r.memo}</td>
              <td><select value={r.status} onChange={(e) => status(r, e.target.value)} className={"status st-" + ST_CLS[r.status]} style={{ border: "none" }}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></td></tr>
          ))}{!(tab === "next" ? d.upcoming : dayList).length && <tr><td colSpan={9} className="muted">予約はありません。</td></tr>}</tbody></table></div></div>
      )}

      {form && (
        <div className="modal-back" style={{ zIndex: 70 }} onClick={() => setForm(null)}><div className="modal" onClick={(e) => e.stopPropagation()}>
          <h3>{form.id ? "予約を編集" : "予約を追加"}</h3>
          <div className="form2">
            <label className="fld"><span>日付</span><input type="date" value={form.date} onChange={(e) => set("date", e.target.value)} /></label>
            <label className="fld"><span>時間</span><input type="time" value={form.time} onChange={(e) => set("time", e.target.value)} /></label>
            <label className="fld"><span>お名前</span><input value={form.name} onChange={(e) => set("name", e.target.value)} /></label>
            <label className="fld"><span>人数</span><input type="number" value={form.party} onChange={(e) => set("party", e.target.value)} /></label>
            <label className="fld"><span>席</span><select value={form.tableId} onChange={(e) => set("tableId", e.target.value)}><option value="">指定なし</option>{tables.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
            <label className="fld"><span>経路</span><select value={form.channel} onChange={(e) => set("channel", e.target.value)}>{CHANNELS.map((c) => <option key={c}>{c}</option>)}</select></label>
            <label className="fld"><span>支払い</span><select value={form.payment} onChange={(e) => set("payment", e.target.value)}>{PAYMENTS.map((c) => <option key={c}>{c}</option>)}</select></label>
            <label className="fld"><span>事前決済の金額</span><input type="number" value={form.amount} onChange={(e) => set("amount", e.target.value)} /></label>
            <label className="fld wide-col"><span>メモ</span><input value={form.memo} onChange={(e) => set("memo", e.target.value)} /></label>
          </div>
          <div className="modal-actions">{form.id && <button className="btn-ghost danger" onClick={async () => { if (confirm("この予約を削除しますか？")) { await call(`/api/pos/reservations/${form.id}`, "DELETE"); setForm(null); load(); } }}>削除</button>}<span style={{ flex: 1 }} />
            <button className="btn-ghost" onClick={() => setForm(null)}>キャンセル</button><button className="btn-primary" style={{ background: ACCENT }} disabled={!form.name} onClick={save}>保存</button></div>
        </div></div>
      )}
    </div>
  );
}
