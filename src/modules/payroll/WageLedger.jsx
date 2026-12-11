import { useEffect, useMemo, useState } from "react";
import AcctPrint from "../accounting/AcctPrint.jsx";

const TABS = [["month", "月別（全員）"], ["year", "年間（社員別）"]];
export default function WageLedger() {
  const [tab, setTab] = useState("month");
  return (
    <div>
      <div className="page" style={{ paddingBottom: 0 }}>
        <div className="ps-seg" style={{ marginBottom: 4 }}>{TABS.map(([v, l]) => <button key={v} type="button" className={tab === v ? "on" : ""} style={tab === v ? { background: ACCENT } : undefined} onClick={() => setTab(v)}>{l}</button>)}</div>
      </div>
      {tab === "month" ? <MonthLedger /> : <YearLedger />}
    </div>
  );
}

const ACCENT = "#B23A48";
const call = (url) => fetch(url, { credentials: "include" }).then((r) => r.json());
const nf = (n) => (n === null || n === undefined || n === "" ? "" : Math.round(Number(n) || 0).toLocaleString());
const ymLabel = (ym) => { const [y, m] = ym.split("-"); return `${y}年${Number(m)}月分`; };
// 対象月→支給日（給料日の設定から）
const payOf = (ym, cfg) => {
  let [y, m] = ym.split("-").map(Number);
  if (cfg?.payMonth === "next") { m += 1; if (m > 12) { m = 1; y += 1; } }
  const last = new Date(y, m, 0).getDate(), d = !cfg || cfg.payDay === 0 ? last : Math.min(cfg.payDay, last);
  return { y, m, d, key: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` };
};
const runLabel = (ym, cfg) => { const p = payOf(ym, cfg); return `${p.y}年${p.m}月${p.d}日支給（${ymLabel(ym)}）`; };

// 賃金台帳（月別）：その月に支給した全員の、支給・控除・差引支給額を1枚にまとめて表示・印刷・CSVにする
const COLS = [
  { k: "code", label: "社員番号", w: "17mm" }, { k: "name", label: "氏名", w: "26mm" }, { k: "dept", label: "所属", w: "22mm" },
  { k: "ot", label: "時間外(h)", num: true, w: "14mm" },
  { k: "base", label: "基本給", num: true }, { k: "overtimePay", label: "時間外手当", num: true }, { k: "posA", label: "役職手当", num: true }, { k: "otherA", label: "その他手当", num: true }, { k: "commute", label: "通勤手当", num: true },
  { k: "gross", label: "総支給額", num: true, strong: true },
  { k: "health", label: "健康保険", num: true }, { k: "nursing", label: "介護保険", num: true }, { k: "pension", label: "厚生年金", num: true }, { k: "employment", label: "雇用保険", num: true },
  { k: "incomeTax", label: "所得税", num: true }, { k: "residentTax", label: "住民税", num: true },
  { k: "deductionTotal", label: "控除合計", num: true, strong: true }, { k: "net", label: "差引支給額", num: true, strong: true },
];
const cellOf = (s, k) => (k === "code" ? s.code : k === "name" ? s.name : k === "dept" ? s.department : k === "ot" ? s.calc.otHours : s.calc[k]);

function MonthLedger() {
  const [runs, setRuns] = useState(null);
  const [ym, setYm] = useState("");
  const [slips, setSlips] = useState(null);
  const [printing, setPrinting] = useState(false);
  const [pcfg, setPcfg] = useState(null);
  useEffect(() => { call("/api/payroll/paycfg").then((j) => setPcfg(j.ok ? j.data : { payMonth: "next", payDay: 25 })); }, []);

  useEffect(() => { call("/api/payroll/salary").then((j) => { const r = j.ok ? j.data : []; setRuns(r); if (r.length) setYm([...r].sort().reverse()[0]); else setSlips([]); }); }, []);
  useEffect(() => { if (!ym) return; setSlips(null); call(`/api/payroll/salary?ym=${ym}`).then((j) => setSlips(j.ok ? j.data.slips : [])); }, [ym]);

  const totals = useMemo(() => {
    const t = {};
    for (const c of COLS) if (c.num) t[c.k] = (slips || []).reduce((a, s) => a + (Number(cellOf(s, c.k)) || 0), 0);
    return t;
  }, [slips]);

  function exportCsv() {
    const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [COLS.map((c) => q(c.label)).join(",")];
    for (const s of slips) lines.push(COLS.map((c) => (c.num ? Number(cellOf(s, c.k)) || 0 : q(cellOf(s, c.k)))).join(","));
    lines.push(COLS.map((c, i) => (i === 1 ? q("合計") : c.num ? totals[c.k] : q(""))).join(","));
    const url = URL.createObjectURL(new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = `賃金台帳_${ym}.csv`; a.click(); URL.revokeObjectURL(url);
  }

  if (runs === null) return <div className="page"><p className="muted">読み込み中…</p></div>;
  if (!runs.length) return <div className="page"><h2 className="page-h" style={{ color: ACCENT }}>賃金台帳</h2><p className="muted">給与計算を実施した月がまだありません。「給与計算」で月の給与を計算すると、ここから賃金台帳を出せます。</p></div>;

  const printRows = () => [
    ...(slips || []).map((s) => ({ kind: "row", c: COLS.map((c) => cellOf(s, c.k)) })),
    { kind: "total", c: COLS.map((c, i) => (i === 1 ? "合　計" : c.num ? totals[c.k] : "")) },
  ];

  return (
    <div className="page">
      <div className="ledger-top">
        <h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>賃金台帳</h2>
      </div>
      <div className="yz-bar" style={{ marginBottom: 10 }}>
        <label className="yz-sel"><span>支給日</span>
          <select value={ym} onChange={(e) => setYm(e.target.value)}>{[...runs].sort((a, b) => payOf(b, pcfg).key.localeCompare(payOf(a, pcfg).key)).map((r) => <option key={r} value={r}>{runLabel(r, pcfg)}</option>)}</select>
        </label>
        <span className="muted" style={{ fontSize: 12.5 }}>{slips ? `${slips.length}名` : ""}</span>
        <button type="button" className="yz-btn" style={{ marginLeft: "auto" }} onClick={() => setPrinting(true)} disabled={!slips?.length}>印刷 / PDF</button>
        <button type="button" className="yz-btn" onClick={exportCsv} disabled={!slips?.length}>Excel(CSV)</button>
      </div>

      {slips === null ? <p className="muted">読み込み中…</p> : !slips.length ? <p className="muted">この月の給与データがありません。</p> : (
        <div className="yz-scroll">
          <table className="yz-table" style={{ minWidth: 1100 }}>
            <thead><tr>{COLS.map((c) => <th key={c.k} className={c.num ? "num" : "lbl"}>{c.label}</th>)}</tr></thead>
            <tbody>
              {slips.map((s) => (
                <tr key={s.empId}>{COLS.map((c) => <td key={c.k} className={(c.num ? "num" : "lbl") + (c.strong ? " strong" : "")}>{c.num ? nf(cellOf(s, c.k)) : cellOf(s, c.k)}</td>)}</tr>
              ))}
              <tr className="k-sum">{COLS.map((c, i) => <td key={c.k} className={(c.num ? "num" : "lbl") + " strong"}>{i === 1 ? "合　計" : c.num ? nf(totals[c.k]) : ""}</td>)}</tr>
            </tbody>
          </table>
        </div>
      )}
      <p className="muted" style={{ fontSize: 12, marginTop: 10 }}>賃金台帳は、労働基準法で事業所ごとに作成が必要な書類です（保存は5年。当分の間は3年）。この画面は給与計算の結果から月別にまとめています。</p>

      {printing && (
        <AcctPrint
          title="賃金台帳" landscape perPage={22} rules
          period={runLabel(ym, pcfg)}
          columns={COLS.map((c) => ({ label: c.label, num: !!c.num, w: c.w }))}
          rows={printRows()} onClose={() => setPrinting(false)}
        />
      )}
    </div>
  );
}

// ============ 年間（社員別）：その年に支給日があった給与12か月分＋賞与 ============
const YCOLS = [
  { k: "payDate", label: "支給日", w: "20mm" }, { k: "label", label: "区分", w: "20mm" }, { k: "ym", label: "対象月", w: "16mm" },
  { k: "ot", label: "時間外(h)", num: true, w: "13mm" },
  { k: "base", label: "基本給", num: true }, { k: "overtimePay", label: "時間外手当", num: true }, { k: "posA", label: "役職手当", num: true }, { k: "otherA", label: "その他手当", num: true }, { k: "commute", label: "通勤手当", num: true },
  { k: "gross", label: "総支給額", num: true, strong: true },
  { k: "health", label: "健康保険", num: true }, { k: "nursing", label: "介護保険", num: true }, { k: "pension", label: "厚生年金", num: true }, { k: "employment", label: "雇用保険", num: true },
  { k: "incomeTax", label: "所得税", num: true }, { k: "residentTax", label: "住民税", num: true },
  { k: "deductionTotal", label: "控除合計", num: true, strong: true }, { k: "net", label: "差引支給額", num: true, strong: true },
];
const NUMK = YCOLS.filter((c) => c.num).map((c) => c.k);
const yv = (it, k) => (k === "payDate" ? it.payDate : k === "label" ? it.label : k === "ym" ? it.ym : !it.calc ? "" : k === "ot" ? it.calc.otHours : it.calc[k]);
const sumOf = (items) => Object.fromEntries(NUMK.map((k) => [k, items.reduce((a, it) => a + (Number(yv(it, k)) || 0), 0)]));
const cyc = (cfg) => `${cfg.closeDay === 0 ? "月末" : cfg.closeDay + "日"}締め・${cfg.payMonth === "next" ? "翌月" : "当月"}${cfg.payDay === 0 ? "末日" : cfg.payDay + "日"}払い`;

function YearLedger() {
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [data, setData] = useState(null);
  const [empId, setEmpId] = useState("");
  const [printing, setPrinting] = useState(false);

  useEffect(() => { setData(null); call(`/api/payroll/ledger?year=${year}`).then((j) => { const d = j.ok ? j.data : { employees: [], years: [], cfg: {} }; setData(d); setEmpId((cur) => (d.employees.some((e) => e.empId === cur) ? cur : d.employees[0]?.empId || "")); }); }, [year]);
  const years = useMemo(() => { const y = new Set([...(data?.years || []), year]); return [...y].sort().reverse(); }, [data, year]);
  const emp = data?.employees.find((e) => e.empId === empId);
  const sal = emp ? emp.items.filter((i) => i.kind === "salary") : [];
  const bon = emp ? emp.items.filter((i) => i.kind === "bonus") : [];

  const lines = (e) => {
    const s = e.items.filter((i) => i.kind === "salary"), b = e.items.filter((i) => i.kind === "bonus");
    return { s, b, ts: sumOf(s), tb: sumOf(b), ta: sumOf(e.items) };
  };
  function exportCsv() {
    const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const out = [["社員番号", "氏名", ...YCOLS.map((c) => c.label)].map(q).join(",")];
    for (const e of data.employees) {
      for (const it of e.items) out.push([q(e.code), q(e.name), ...YCOLS.map((c) => (c.num ? Number(yv(it, c.k)) || 0 : q(yv(it, c.k))))].join(","));
      const t = sumOf(e.items);
      out.push([q(e.code), q(e.name), q("年間合計"), q(""), q(""), ...NUMK.map((k) => t[k])].join(","));
    }
    const url = URL.createObjectURL(new Blob(["\uFEFF" + out.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = `賃金台帳_${year}年_全員.csv`; a.click(); URL.revokeObjectURL(url);
  }
  const printRows = () => {
    const { s, b, ts, tb, ta } = lines(emp);
    const row = (it) => ({ kind: "row", c: YCOLS.map((c) => yv(it, c.k)) });
    const tot = (label, t, kind) => ({ kind, c: YCOLS.map((c, i) => (i === 1 ? label : c.num ? t[c.k] : "")) });
    return [...s.map(row), ...(b.length ? [tot("給与計", ts, "sum"), ...b.map(row), tot("賞与計", tb, "sum")] : []), tot("年間合計", ta, "total")];
  };

  return (
    <div className="page">
      <div className="ledger-top"><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>賃金台帳（年間）</h2></div>
      <div className="yz-bar" style={{ marginBottom: 6 }}>
        <label className="yz-sel"><span>年</span><select value={year} onChange={(e) => setYear(e.target.value)}>{years.map((y) => <option key={y} value={y}>{y}年</option>)}</select></label>
        <label className="yz-sel"><span>社員</span><select value={empId} onChange={(e) => setEmpId(e.target.value)}>{(data?.employees || []).map((e) => <option key={e.empId} value={e.empId}>{e.code} {e.name}</option>)}</select></label>
        <button type="button" className="yz-btn" style={{ marginLeft: "auto" }} onClick={() => setPrinting(true)} disabled={!emp}>印刷 / PDF</button>
        <button type="button" className="yz-btn" onClick={exportCsv} disabled={!data?.employees.length}>全員をCSV</button>
      </div>
      {data?.cfg?.payDay !== undefined && <p className="muted" style={{ fontSize: 12.5, margin: "0 0 8px" }}>{year}年に支給日がある分（{cyc(data.cfg)}）と賞与です。給料日は「労務管理設定」で変えられます。</p>}

      {data === null ? <p className="muted">読み込み中…</p> : !emp ? <p className="muted">{year}年に支給日がある給与・賞与がありません。</p> : (
        <>
          <div style={{ fontWeight: 700, margin: "6px 0" }}>{emp.name}　<span className="muted" style={{ fontWeight: 400 }}>{emp.code}　{emp.department}</span></div>
          <div className="yz-scroll">
            <table className="yz-table" style={{ minWidth: 1100 }}>
              <thead><tr>{YCOLS.map((c) => <th key={c.k} className={c.num ? "num" : "lbl"}>{c.label}</th>)}</tr></thead>
              <tbody>
                {sal.map((it, i) => <tr key={"s" + i}>{YCOLS.map((c) => <td key={c.k} className={(c.num ? "num" : "lbl") + (c.strong ? " strong" : "")}>{c.num ? nf(yv(it, c.k)) : yv(it, c.k)}</td>)}</tr>)}
                {bon.length > 0 && <tr className="k-sum">{YCOLS.map((c, i) => <td key={c.k} className={(c.num ? "num" : "lbl") + " strong"}>{i === 1 ? "給与計" : c.num ? nf(sumOf(sal)[c.k]) : ""}</td>)}</tr>}
                {bon.map((it, i) => <tr key={"b" + i}>{YCOLS.map((c) => <td key={c.k} className={(c.num ? "num" : "lbl") + (c.strong ? " strong" : "")}>{c.num ? nf(yv(it, c.k)) : yv(it, c.k)}</td>)}</tr>)}
                <tr className="k-sum">{YCOLS.map((c, i) => <td key={c.k} className={(c.num ? "num" : "lbl") + " strong"}>{i === 1 ? "年間合計" : c.num ? nf(sumOf(emp.items)[c.k]) : ""}</td>)}</tr>
              </tbody>
            </table>
          </div>
          <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>給与は {sal.filter((i) => !i.empty).length} か月分（{sal.length}か月の枠のうち。明細が無い月は空欄）、賞与は {bon.length} 回です。</p>
        </>
      )}
      {printing && emp && (
        <AcctPrint title={`賃金台帳　${emp.name}（${emp.code}）`} landscape perPage={26} rules period={`${year}年 ${emp.department || ""}`.trim()}
          columns={YCOLS.map((c) => ({ label: c.label, num: !!c.num, w: c.w }))} rows={printRows()} onClose={() => setPrinting(false)} />
      )}
    </div>
  );
}
