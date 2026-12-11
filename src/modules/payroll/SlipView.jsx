import { useEffect, useState } from "react";
import PrintDoc, { yenP } from "../../shared/print/PrintDoc.jsx";
import { TPL_COLORS } from "../quote/DocView.jsx";

export const SLIP_DEFAULTS = { tpl: 1, color: "", layout: "side", showLogo: true, showSeal: false, showDept: true, note: "" };
export const slipColor = (cfg) => (/^#[0-9a-fA-F]{6}$/.test(cfg.color || "") ? cfg.color : TPL_COLORS[cfg.tpl] || TPL_COLORS[1]);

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

export const slipMeta = (slip, cfg) => [["対象年月", slip.ym], ["社員番号", slip.code], ...(cfg.showDept ? [["所属", `${slip.department}・${slip.position}`]] : [])];

// 給与明細書の中身（印刷にも設定のプレビューにも使う）
export function SlipBody({ slip, cfg }) {
  const c = slip.calc;
  const pay = (
    <table className="pd-table">
      <thead><tr><th colSpan={2}>支給</th></tr></thead>
      <tbody>
        <tr><td>基本給</td><td className="num">{yenP(c.base)}</td></tr>
        {c.overtimePay > 0 && <tr><td>時間外手当（{c.otHours}h）</td><td className="num">{yenP(c.overtimePay)}</td></tr>}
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
        <tr><td>住民税</td><td className="num">{yenP(c.residentTax)}</td></tr>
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

// 印刷画面（設定したテンプレートで出す）
export function SlipPrint({ slip, onClose }) {
  const cfg = useSlipCfg();
  if (!cfg) return null;
  return (
    <PrintDoc title="給与明細書" to={`${slip.name} 様`} seal={cfg.showSeal} tpl={cfg.tpl} color={slipColor(cfg)} showLogo={cfg.showLogo}
      meta={slipMeta(slip, cfg)} fileName={`給与明細_${slip.ym}_${slip.name}`} onClose={onClose}>
      <SlipBody slip={slip} cfg={cfg} />
    </PrintDoc>
  );
}

export const SAMPLE_SLIP = {
  name: "山田 太郎", code: "E0012", department: "営業部", position: "主任", ym: "2026-12",
  calc: { base: 280000, overtimePay: 36500, otHours: 18, posA: 15000, otherA: 10000, commute: 12000, gross: 353500, health: 16800, nursing: 0, pension: 30500, employment: 2120, incomeTax: 8420, residentTax: 14500, deductionTotal: 72340, net: 281160 },
};
