import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { PrintPaper, loadProfile, yenP } from "../../shared/print/PrintDoc.jsx";
import { TPL_COLORS, DOC_TEMPLATES } from "../quote/DocView.jsx";
import SlipGrid from "./SlipGrid.jsx";

// 明細書のテンプレート（1〜10は帳票と共通、11〜15は紙の給与明細に近い枠表タイプ）
export const SLIP_TEMPLATES = [
  ...DOC_TEMPLATES,
  { id: 11, name: "四分割ブルー枠", desc: "勤怠・支給・控除・差引を4つの枠で。紙の明細の定番" },
  { id: 12, name: "グリッド（ブルー）", desc: "項目名と金額のマス目。横長でA4半分にも向く" },
  { id: 13, name: "グリッド（グリーン）", desc: "グリーンのマス目。検印欄つき" },
  { id: 14, name: "モノクロ四分割", desc: "白黒印刷向け。灰色の項目欄で、受領印つき" },
  { id: 15, name: "ライト・コンパクト", desc: "淡い青の小さな明細。A5横・A4半分向き" },
];
export const SLIP_COLORS = { ...TPL_COLORS, 11: "#3B5BA5", 12: "#2F7DC4", 13: "#7A8B2E", 14: "#666666", 15: "#4A90C2" };

export const SLIP_DEFAULTS = { tpl: 1, color: "", layout: "side", paper: "a4", showLogo: true, showSeal: false, showDept: true, note: "" };
export const slipColor = (cfg) => (/^#[0-9a-fA-F]{6}$/.test(cfg.color || "") ? cfg.color : SLIP_COLORS[cfg.tpl] || SLIP_COLORS[1]);

let CFG = null;
export const clearSlipCfg = () => { CFG = null; };
export function useSlipCfg() {
  const [c, setC] = useState(CFG);
  useEffect(() => {
    if (CFG) return;
    fetch("/api/payroll/slipcfg", { credentials: "include" }).then((r) => r.json()).then((j) => { CFG = j.ok ? j.data : SLIP_DEFAULTS; setC(CFG); }).catch(() => { CFG = SLIP_DEFAULTS; setC(CFG); });
  }, []);
  return c;
}

// 給料日の設定（労務管理設定）から、対象月の支給日を出す
let PCFG = null;
export const clearPayCfg = () => { PCFG = null; window.dispatchEvent(new Event("paycfg-changed")); };
export function usePayCfg() {
  const [c, setC] = useState(PCFG);
  useEffect(() => {
    const load = () => fetch("/api/payroll/paycfg", { credentials: "include" }).then((r) => r.json()).then((j) => { PCFG = j.ok ? j.data : { payMonth: "next", payDay: 25 }; setC(PCFG); }).catch(() => { PCFG = { payMonth: "next", payDay: 25 }; setC(PCFG); });
    if (!PCFG) load();
    window.addEventListener("paycfg-changed", load);
    return () => window.removeEventListener("paycfg-changed", load);
  }, []);
  return c;
}
export function payDateOf(ym, cfg) {
  if (!ym || !cfg) return "";
  let [y, m] = ym.split("-").map(Number);
  if (cfg.payMonth === "next") { m += 1; if (m > 12) { m = 1; y += 1; } }
  const last = new Date(y, m, 0).getDate();
  return `${y}年${m}月${cfg.payDay === 0 ? last : Math.min(cfg.payDay, last)}日`;
}

export const slipMeta = (slip, cfg) => [...(slip.isBonus ? [["名称", slip.label || "賞与"]] : [["対象年月", slip.ym]]), ...(slip.payDate ? [["支給日", slip.payDate]] : []), ["社員番号", slip.code], ...(cfg.showDept ? [["所属", [slip.department, slip.position].filter(Boolean).join("・")]] : [])];

// 給与明細書の中身（印刷にも設定のプレビューにも使う）
export function SlipBody({ slip, cfg }) {
  const c = slip.calc;
  const pay = (
    <table className="pd-table">
      <thead><tr><th colSpan={2}>支給</th></tr></thead>
      <tbody>
        {slip.isBonus ? <tr><td>{slip.label || "賞与"}</td><td className="num">{yenP(c.gross)}</td></tr> : <tr><td>基本給</td><td className="num">{yenP(c.base)}</td></tr>}
        {!slip.isBonus && c.overtimePay > 0 && <tr><td>時間外手当（{c.otHours}h）</td><td className="num">{yenP(c.overtimePay)}</td></tr>}
        {c.posA > 0 && <tr><td>役職手当</td><td className="num">{yenP(c.posA)}</td></tr>}
        {c.otherA > 0 && <tr><td>その他手当</td><td className="num">{yenP(c.otherA)}</td></tr>}
        {c.commute > 0 && <tr><td>通勤手当（非課税）</td><td className="num">{yenP(c.commute)}</td></tr>}
        <tr className="sum"><td>総支給額</td><td className="num">{yenP(c.gross)}</td></tr>
      </tbody>
    </table>
  );
  const ded = (
    <table className="pd-table">
      <thead><tr><th colSpan={2}>控除</th></tr></thead>
      <tbody>
        <tr><td>健康保険</td><td className="num">{yenP(c.health)}</td></tr>
        {c.nursing > 0 && <tr><td>介護保険</td><td className="num">{yenP(c.nursing)}</td></tr>}
        <tr><td>厚生年金</td><td className="num">{yenP(c.pension)}</td></tr>
        <tr><td>雇用保険</td><td className="num">{yenP(c.employment)}</td></tr>
        <tr><td>源泉所得税</td><td className="num">{yenP(c.incomeTax)}</td></tr>
        {!slip.isBonus && <tr><td>住民税</td><td className="num">{yenP(c.residentTax)}</td></tr>}
        <tr className="sum"><td>控除合計</td><td className="num">{yenP(c.deductionTotal)}</td></tr>
      </tbody>
    </table>
  );
  return (
    <>
      {cfg.layout === "stack" ? <>{pay}<div style={{ height: 12 }} />{ded}</> : <div className="pd-2col">{pay}{ded}</div>}
      <div className="pd-grand"><span>差引支給額</span><span>{yenP(c.net)}</span></div>
      {cfg.note && <p className="pd-note">{cfg.note}</p>}
    </>
  );
}

// 用紙：A4（全面）／A4の半分（上半分に印刷。切って渡す）／A5横
export const SLIP_PAPERS = [["a4", "A4（全面）"], ["half", "A4の半分（上半分に印刷）"], ["a5", "A5横"]];
const PAGE_CSS = { a4: "A4 portrait;margin:12mm", half: "A4 portrait;margin:10mm", a5: "A5 landscape;margin:8mm" };

// 用紙に載せる中身（印刷にも設定のプレビューにも使う）。tpl 11〜15 は枠表タイプ
export function SlipPaper({ p, slip: slip0, cfg, tpl = cfg.tpl, color }) {
  const pc = usePayCfg();
  const iso = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || "") ? `${+d.slice(0, 4)}年${+d.slice(5, 7)}月${+d.slice(8)}日` : d);
  const slip = { ...slip0, payDate: iso(slip0.payDate) || (slip0.isBonus ? "" : payDateOf(slip0.ym, pc)) };
  const col = color ?? slipColor({ ...cfg, tpl });
  return (
    <div className={`sp-wrap sp-${cfg.paper || "a4"}`}>
      {tpl >= 11
        ? <SlipGrid slip={slip} cfg={cfg} p={p} tpl={tpl} color={col} />
        : <PrintPaper p={p} title={slip.isBonus ? "賞与明細書" : "給与明細書"} to={`${slip.name} 様`} meta={slipMeta(slip, cfg)} tpl={tpl} color={col} showLogo={cfg.showLogo} seal={cfg.showSeal}><SlipBody slip={slip} cfg={cfg} /></PrintPaper>}
    </div>
  );
}

// 印刷画面（設定したテンプレートで出す）
export function SlipPrint({ slip, onClose }) {
  const cfg = useSlipCfg();
  const [p, setP] = useState(null);
  useEffect(() => {
    loadProfile().then(setP);
    document.body.classList.add("printing");
    const prev = document.title; document.title = `${slip.isBonus ? "賞与明細" : "給与明細"}_${slip.isBonus ? (slip.label || "") : slip.ym}_${slip.name}`;
    return () => { document.body.classList.remove("printing"); document.title = prev; };
  }, []);
  // 用紙サイズは印刷時の @page に反映
  useEffect(() => {
    if (!cfg) return;
    const st = document.createElement("style");
    st.textContent = `@media print{@page{size:${PAGE_CSS[cfg.paper] || PAGE_CSS.a4}}}`;
    document.head.appendChild(st);
    return () => st.remove();
  }, [cfg?.paper]);
  if (!cfg || !p) return null;
  return createPortal(
    <div className="print-root">
      <div className="print-bar">
        <span className="print-hint">「印刷 / PDF保存」→ 印刷画面で「PDFとして保存」を選択</span>
        <button className="btn-ghost" onClick={onClose}>閉じる</button>
        <button className="btn-primary" onClick={() => window.print()}>印刷 / PDF保存</button>
      </div>
      <SlipPaper p={p} slip={slip} cfg={cfg} />
    </div>,
    document.body
  );
}

export const SAMPLE_SLIP = {
  name: "山田 太郎", code: "E0012", department: "営業部", position: "主任", ym: "2026-12",
  calc: { base: 280000, overtimePay: 36500, otHours: 18, posA: 15000, otherA: 10000, commute: 12000, gross: 353500, health: 16800, nursing: 0, pension: 30500, employment: 2120, incomeTax: 8420, residentTax: 14500, deductionTotal: 72340, net: 281160 },
};
