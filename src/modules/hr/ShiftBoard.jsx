import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../core/auth/AuthContext.jsx";

const ACCENT = "#6A34A0";
const yen = (n) => "¥" + (Number(n) || 0).toLocaleString();
function thisYm() { const d = new Date(Date.now() + 9 * 3600000); return d.toISOString().slice(0, 7); }
const DOW = ["日", "月", "火", "水", "木", "金", "土"];
const TIMES = { 日: [9, 18], 早: [7, 16], 遅: [13, 22] };
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());

export default function ShiftBoard() {
  const { user } = useAuth();
  const [ym, setYm] = useState(thisYm());
  const [loc, setLoc] = useState("all");
  const [board, setBoard] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [picker, setPicker] = useState(null);
  const [span, setSpan] = useState("week");
  const [start, setStart] = useState(() => Number(new Date(Date.now() + 9 * 3600000).toISOString().slice(8, 10)));
  const [selDay, setSelDay] = useState(start);
  const [busy, setBusy] = useState(false);
  const [hopeOpen, setHopeOpen] = useState(false);

  const fetchBoard = async (m, l) => { const j = await call(`/api/hr/shift?ym=${m}&location=${encodeURIComponent(l)}`, "GET"); return j.ok ? j.data : null; };
  async function reload(m = ym, l = loc) { setBoard(await fetchBoard(m, l)); }

  useEffect(() => {
    (async () => {
      setLoading(true);
      let emps = (await call("/api/hr/employees", "GET")).data || [];
      if (!emps.length && user.company === "TEST") { await fetch("/api/hr/employees/seed", { method: "POST", credentials: "include" }); emps = (await call("/api/hr/employees", "GET")).data || []; }
      setEmployees(emps.filter((e) => e.status === "在籍"));
      let b = await fetchBoard(ym, loc);
      if (user.company === "TEST" && b && Object.keys(b.assignments).length === 0 && emps.length) {
        await call("/api/hr/shift/seed", "POST", { ym }); b = await fetchBoard(ym, loc);
      }
      setBoard(b); setLoading(false);
    })();
  }, []);

  async function changeMonth(m) { setLoading(true); setYm(m); setStart(1); setSelDay(1); setBoard(await fetchBoard(m, loc)); setLoading(false); }
  async function changeLoc(l) { setLoc(l); setBoard(await fetchBoard(ym, l)); }
  async function setCell(empId, day, code) {
    setBoard((b) => ({ ...b, published: false, assignments: { ...b.assignments, [empId]: { ...(b.assignments[empId] || {}), ...(code ? { [day]: code } : {}) } } }));
    await call("/api/hr/shift", "POST", { ym, empId, day, code }); setPicker(null); reload();
  }
  async function auto() {
    if (!confirm("入力済みのシフトも含めて、AIが作り直します。よろしいですか？（有給と希望休は守ります）")) return;
    setBusy(true); await call("/api/hr/shift", "POST", { ym, action: "auto", location: loc, overwrite: true }); setBusy(false); reload();
  }
  async function publish() { await call("/api/hr/shift", "POST", { ym, action: "publish", published: !board.published }); reload(); }

  const days = board?.days || 30;
  const codes = board?.codes || [];
  const codeMap = useMemo(() => Object.fromEntries(codes.map((c) => [c.code, c])), [codes]);
  const shownEmps = employees.filter((e) => loc === "all" || e.location === loc);
  const dayList = useMemo(() => {
    const all = Array.from({ length: days }, (_, i) => i + 1);
    return span === "month" ? all : all.filter((d) => d >= start && d < start + 7);
  }, [days, span, start]);
  const dow = (d) => new Date(`${ym}-${String(d).padStart(2, "0")}T00:00:00Z`).getUTCDay();
  const k = board?.kpi;

  // 選んだ日の時間帯別の人数
  const hourly = useMemo(() => {
    if (!board) return [];
    const out = [];
    for (let h = 8; h <= 21; h++) out.push({ h, n: shownEmps.filter((e) => { const t = TIMES[board.assignments[e.id]?.[selDay]]; return t && h >= t[0] && h < t[1]; }).length });
    return out;
  }, [board, selDay, shownEmps]);
  const maxH = Math.max(1, ...hourly.map((x) => x.n));

  return (
    <div className="page ledger">
      <div className="ledger-top">
        <h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>シフト作成（AI自動作成）</h2>
        <input type="month" value={ym} onChange={(e) => changeMonth(e.target.value)} style={{ border: "1px solid #d9dfea", borderRadius: 8, padding: 6 }} />
        <button className="btn-ghost sm" onClick={() => setHopeOpen(true)}>希望を集める</button>
        <button className="btn-ghost sm" disabled={busy} onClick={auto}>{busy ? "作成中…" : "AIで作成"}</button>
        <button className="btn-primary sm" style={{ background: board?.published ? "#0B6E52" : ACCENT }} onClick={publish}>{board?.published ? "公開中（取り消す）" : "公開する"}</button>
      </div>
      {board && (
        <div className="tabs">{["all", ...board.locations].map((l) => <button key={l} className={"tab" + (loc === l ? " on" : "")} onClick={() => changeLoc(l)} style={loc === l ? { background: ACCENT, borderColor: ACCENT } : undefined}>{l === "all" ? "全拠点" : l}</button>)}</div>
      )}
      {k && (
        <div className="sl-kpis">
          <div className={"sl-kpi" + (k.coverage < 100 ? " overdue" : "")}><span>必要人数の充足</span><b>{k.coverage}%</b><i>必要 {k.need}人 / 日</i></div>
          <div className="sl-kpi"><span>人件費の見込み</span><b>{yen(k.laborCost)}</b><i>{k.hours}時間分（時給換算）</i></div>
          <div className="sl-kpi"><span>希望の反映率</span><b>{k.hopeRate}%</b></div>
          <div className={"sl-kpi" + (k.noHope ? " overdue" : "")}><span>未提出の希望</span><b>{k.noHope}名</b></div>
        </div>
      )}
      <div className="shift-legend">{codes.map((c) => <span key={c.code} className="shift-chip" style={{ background: c.color }}>{c.code} {c.label}{c.time && `（${c.time}）`}</span>)}</div>
      <div className="tabs">
        <button className={"tab" + (span === "week" ? " on" : "")} onClick={() => setSpan("week")} style={span === "week" ? { background: ACCENT, borderColor: ACCENT } : undefined}>週表示</button>
        <button className={"tab" + (span === "month" ? " on" : "")} onClick={() => setSpan("month")} style={span === "month" ? { background: ACCENT, borderColor: ACCENT } : undefined}>月表示</button>
        {span === "week" && <><button className="tab" onClick={() => setStart(Math.max(1, start - 7))}>＜ 前の週</button><button className="tab" onClick={() => setStart(Math.min(days - 6, start + 7))}>次の週 ＞</button></>}
      </div>

      {loading || !board ? <p className="muted">読み込み中…</p> : shownEmps.length === 0 ? <p className="muted">対象の社員がいません。</p> : (
        <div className="shift-scroll"><table className="shift-table">
          <thead><tr><th className="shift-name-col">スタッフ</th>{dayList.map((d) => <th key={d} className={dow(d) === 0 ? "sun" : dow(d) === 6 ? "sat" : ""} style={selDay === d ? { background: "#F5EEFB" } : undefined} onClick={() => setSelDay(d)}>{d}<small>{DOW[dow(d)]}</small></th>)}</tr></thead>
          <tbody>{shownEmps.map((e) => (
            <tr key={e.id}><td className="shift-name-col">{e.name}</td>
              {dayList.map((d) => { const code = board.assignments[e.id]?.[d]; const c = codeMap[code]; const hope = (board.hopes?.[e.id] || []).includes(d);
                return <td key={d} className="shift-cell" onClick={() => setPicker({ empId: e.id, day: d })} style={{ ...(c ? { background: c.color + "22", color: c.color, fontWeight: 700 } : {}), ...(hope ? { outline: "2px solid #D9B42B", outlineOffset: -2 } : {}) }}>{code || ""}</td>; })}</tr>
          ))}</tbody>
        </table></div>
      )}
      <p className="muted" style={{ fontSize: 11.5 }}>黄色の枠は希望休です。セルをタップして手で直せます（直すと「公開」は取り消されます）。</p>

      {k && (
        <div className="sl-grid2">
          <div className="sl-card"><div className="sl-card-h"><h4>時間帯別の人数（{ym.slice(5)}月{selDay}日・{DOW[dow(selDay)]}）</h4></div>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 120 }}>
              {hourly.map((x) => <div key={x.h} style={{ flex: 1, textAlign: "center", fontSize: 11 }}><div style={{ height: x.n / maxH * 90, background: x.n < k.need / 3 ? "#D9822B" : ACCENT, borderRadius: 3, opacity: 0.85 }} />{x.n}<br /><span className="muted">{x.h}</span></div>)}
            </div></div>
          <div className="sl-card"><h4>AIのメモ</h4>{board.memo.map((m, i) => <p key={i} style={{ fontSize: 13, lineHeight: 1.7, margin: "0 0 6px" }}>{m}</p>)}
            {k.shortDays.length > 0 && <p className="muted" style={{ fontSize: 12 }}>不足している日：{k.shortDays.slice(0, 8).map((x) => `${x.day}日`).join("、")}</p>}</div>
        </div>
      )}

      {picker && (
        <div className="modal-back" onClick={() => setPicker(null)}><div className="modal narrow" onClick={(e) => e.stopPropagation()}>
          <h3>{employees.find((e) => e.id === picker.empId)?.name}　{picker.day}日</h3>
          <div className="shift-pick-grid">
            {codes.map((c) => <button key={c.code} className="shift-pick-btn" style={{ borderColor: c.color, color: c.color }} onClick={() => setCell(picker.empId, picker.day, c.code)}>{c.code}　{c.label}{c.time ? <small>（{c.time}）</small> : null}</button>)}
            <button className="shift-pick-btn clear" onClick={() => setCell(picker.empId, picker.day, "")}>クリア</button>
          </div></div></div>
      )}
      {hopeOpen && board && <HopeModal ym={ym} days={days} emps={shownEmps} hopes={board.hopes || {}} dow={dow} onClose={() => { setHopeOpen(false); reload(); }} />}
    </div>
  );
}

function HopeModal({ ym, days, emps, hopes, dow, onClose }) {
  const [id, setId] = useState(emps[0]?.id);
  const [sel, setSel] = useState(hopes[emps[0]?.id] || []);
  const [saved, setSaved] = useState({ ...hopes });
  const pick = (v) => { setId(v); setSel(saved[v] || []); };
  async function save() { await call("/api/hr/shift", "POST", { ym, action: "hope", empId: id, days: sel }); setSaved((p) => ({ ...p, [id]: sel })); }
  return (
    <div className="modal-back" style={{ zIndex: 70 }} onClick={onClose}><div className="modal" onClick={(e) => e.stopPropagation()}>
      <h3>希望休の入力</h3>
      <label className="fld"><span>スタッフ</span><select value={id} onChange={(e) => pick(e.target.value)}>{emps.map((e) => <option key={e.id} value={e.id}>{e.name}{saved[e.id] ? `（${saved[e.id].length}日）` : ""}</option>)}</select></label>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 4, margin: "8px 0" }}>
        {Array.from({ length: days }, (_, i) => i + 1).map((d) => <button key={d} className="shift-pick-btn" style={sel.includes(d) ? { background: "#D9B42B", borderColor: "#D9B42B", color: "#fff" } : { color: dow(d) === 0 ? "#B23A48" : undefined }} onClick={() => setSel(sel.includes(d) ? sel.filter((x) => x !== d) : [...sel, d])}>{d}</button>)}
      </div>
      <div className="modal-actions"><span style={{ flex: 1 }} /><button className="btn-ghost" onClick={onClose}>閉じる</button><button className="btn-primary" style={{ background: ACCENT }} onClick={save}>この人の希望を保存</button></div>
      <p className="muted" style={{ fontSize: 11.5 }}>保存後に「AIで作成」を押すと、希望休を守ってシフトを作ります。</p>
    </div></div>
  );
}
