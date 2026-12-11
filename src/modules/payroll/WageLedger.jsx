import { useEffect, useMemo, useState } from "react";
import AcctPrint from "../accounting/AcctPrint.jsx";

const ACCENT = "#B23A48";
const call = (url) => fetch(url, { credentials: "include" }).then((r) => r.json());
const nf = (n) => (n === null || n === undefined || n === "" ? "" : Math.round(Number(n) || 0).toLocaleString());
const ymLabel = (ym) => { const [y, m] = ym.split("-"); return `${y}年${Number(m)}月分`; };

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

export default function WageLedger() {
  const [runs, setRuns] = useState(null);
  const [ym, setYm] = useState("");
  const [slips, setSlips] = useState(null);
  const [printing, setPrinting] = useState(false);

  useEffect(() => { call("/api/payroll/salary").then((j) => { const r = j.ok ? j.data : []; setRuns(r); if (r.length) setYm(r[0]); else setSlips([]); }); }, []);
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
        <label className="yz-sel"><span>対象月</span>
          <select value={ym} onChange={(e) => setYm(e.target.value)}>{runs.map((r) => <option key={r} value={r}>{ymLabel(r)}</option>)}</select>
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
          title="賃金台帳" landscape perPage={22}
          period={ymLabel(ym)}
          columns={COLS.map((c) => ({ label: c.label, num: !!c.num, w: c.w }))}
          rows={printRows()} onClose={() => setPrinting(false)}
        />
      )}
    </div>
  );
}
