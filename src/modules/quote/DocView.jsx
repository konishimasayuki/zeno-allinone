import { useEffect, useState } from "react";
import { yen } from "../../shared/tax.js";
import PrintDoc, { fmtDate, loadProfile } from "../../shared/print/PrintDoc.jsx";

export const DOC_LABEL = { quote: "見積書", invoice: "請求書", delivery: "納品書", receipt: "領収書" };
export const DOC_TEMPLATES = [
  { id: 1, name: "標準", desc: "いちばん一般的な、黒い罫線の帳票" },
  { id: 2, name: "シンプル", desc: "罫線を減らした、すっきりした見た目" },
  { id: 3, name: "カラー帯", desc: "色の帯の見出し。きりっとした印象" },
  { id: 4, name: "格調（明朝）", desc: "明朝体と二重線。かしこまった取引先向け" },
  { id: 5, name: "モダン", desc: "大きな見出しと縞の明細。やわらかい印象" },
  { id: 6, name: "トップライン", desc: "上に細い色の線。罫線は薄く、上品に" },
  { id: 7, name: "サイドバー", desc: "左に太い色の帯。ひと目で目立つ" },
  { id: 8, name: "丸枠見出し", desc: "見出しを丸い枠で囲む。やさしい印象" },
  { id: 9, name: "淡色ヘッダー", desc: "上部をうすい色で。明るく読みやすい" },
  { id: 10, name: "コンパクト", desc: "文字小さめ・行間つめ。明細が多いとき向け" },
];
// テンプレートごとの標準の色（色を選んでいないときに使う）
export const TPL_COLORS = { 1: "#111111", 2: "#333333", 3: "#1E3A8A", 4: "#111111", 5: "#0F766E", 6: "#B45309", 7: "#7C3AED", 8: "#BE185D", 9: "#0369A1", 10: "#374151" };
export const COLOR_PRESETS = ["#111111", "#1E3A8A", "#0369A1", "#0F766E", "#15803D", "#B45309", "#B91C1C", "#BE185D", "#7C3AED", "#374151"];
export const docColor = (cfg, type) => (cfg.colors && /^#[0-9a-fA-F]{6}$/.test(cfg.colors[type] || "") ? cfg.colors[type] : TPL_COLORS[cfg[type]] || TPL_COLORS[1]);
export const TPL_DEFAULTS = { quote: 1, invoice: 1, delivery: 1, receipt: 1, showLogo: true, showSeal: true, colors: { quote: "", invoice: "", delivery: "", receipt: "" }, notes: { quote: "", invoice: "", delivery: "", receipt: "" } };

let CFG = null;
export const clearDocCfg = () => { CFG = null; };
export function useDocCfg() {
  const [c, setC] = useState(CFG);
  useEffect(() => {
    if (CFG) return;
    fetch("/api/quote/templates", { credentials: "include" }).then((r) => r.json()).then((j) => { CFG = j.ok ? j.data : TPL_DEFAULTS; setC(CFG); }).catch(() => { CFG = TPL_DEFAULTS; setC(CFG); });
  }, []);
  return c;
}

// 請求書から領収書を作る（入金のあった分）
export function makeReceiptDoc(inv) {
  const pays = inv.payments || [];
  const last = pays[pays.length - 1];
  const amount = inv.paid > 0 ? inv.paid : inv.total;
  return {
    type: "receipt", no: `R-${inv.no}`, issueDate: last?.date || inv.issueDate, customerName: inv.customerName, total: amount,
    proviso: `${inv.subject || "お品代"}として`, method: last?.method || "", ref: inv.no,
    groups: amount === inv.total ? inv.groups : null,
  };
}

// 帳票の中身（見積書・請求書・納品書・領収書）。印刷にも設定のプレビューにも使う
export function DocBody({ doc, bank = "", note = "" }) {
  const isInv = doc.type === "invoice";
  if (doc.type === "receipt") {
    const stamp = doc.total >= 50000;
    return (
      <>
        <div className="pd-grand top"><span>領収金額（税込）</span><span>{yen(doc.total)}</span></div>
        <p className="pd-subject" style={{ fontSize: 14 }}>但し　{doc.proviso || "お品代として"}</p>
        <p className="pd-subject" style={{ fontSize: 14 }}>上記正に領収いたしました。</p>
        {doc.groups && (
          <table className="pd-sum" style={{ marginLeft: 0 }}>
            <tbody>
              {doc.groups.filter((g) => g.base > 0).map((g) => <tr key={g.rate}><td>{g.rate}%対象（税抜）</td><td className="num">{yen(g.net)}</td><td>消費税</td><td className="num">{yen(g.tax)}</td></tr>)}
            </tbody>
          </table>
        )}
        {doc.method && <p className="pd-note">お支払方法：{doc.method}{doc.ref ? `　／　請求書 ${doc.ref} のご入金分` : ""}</p>}
        {stamp && <div className="pd-stampbox">収入印紙<small>（5万円以上は貼付が必要な場合があります）</small></div>}
        {note && <p className="pd-note">{note}</p>}
      </>
    );
  }
  const hasReduced = (doc.items || []).some((x) => x.rate === 8);
  return (
    <>
      {doc.subject && <p className="pd-subject">件名：{doc.subject}</p>}
      <div className="pd-grand top"><span>{isInv ? "ご請求金額（税込）" : doc.type === "delivery" ? "納品金額（税込）" : "お見積金額（税込）"}</span><span>{yen(doc.total)}</span></div>
      <table className="pd-table">
        <thead><tr><th>品名</th><th className="num">数量</th><th className="num">単価</th><th className="num">税率</th><th className="num">金額（税抜）</th></tr></thead>
        <tbody>
          {doc.items.map((it, i) => (
            <tr key={i}>
              <td>{it.name}{it.rate === 8 ? " ※" : ""}</td>
              <td className="num">{it.qty}{it.unit}</td>
              <td className="num">{yen(it.price)}</td>
              <td className="num">{it.rate}%</td>
              <td className="num">{yen(it.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table className="pd-sum">
        <tbody>
          {doc.groups.filter((g) => g.base > 0).map((g) => (
            <tr key={g.rate}><td>{g.rate}%対象（税抜）</td><td className="num">{yen(g.net)}</td><td>消費税</td><td className="num">{yen(g.tax)}</td></tr>
          ))}
          <tr className="sum"><td colSpan={2}>合計（税込）</td><td colSpan={2} className="num">{yen(doc.total)}</td></tr>
        </tbody>
      </table>
      {hasReduced && <p className="pd-note" style={{ marginTop: 8 }}>※ は軽減税率（8%）対象品目です。</p>}
      {isInv && bank && <p className="pd-note">【お振込先】{"\n"}{bank}</p>}
      {note && <p className="pd-note">{note}</p>}
      {doc.note && <p className="pd-note">{doc.note}</p>}
    </>
  );
}

export function docTitle(doc) { return doc.type === "receipt" ? "領　収　書" : DOC_LABEL[doc.type]; }
export function docTo(doc) { return doc.customerName ? `${doc.customerName} ${doc.type === "receipt" ? "様" : "御中"}` : ""; }
export function docMeta(doc) { return doc.dueDate ? [[doc.type === "invoice" ? "支払期限" : "有効期限", fmtDate(doc.dueDate)]] : []; }

// 印刷画面（設定したテンプレートで出す）
export function DocPrint({ doc, onClose }) {
  const cfg = useDocCfg();
  const [bank, setBank] = useState("");
  useEffect(() => { loadProfile().then((p) => setBank(p.bankInfo || "")); }, []);
  if (!cfg) return null;
  return (
    <PrintDoc title={docTitle(doc)} docNo={doc.no} date={doc.issueDate} to={docTo(doc)} meta={docMeta(doc)} tpl={cfg[doc.type] || 1} color={docColor(cfg, doc.type)} showLogo={cfg.showLogo} seal={cfg.showSeal}
      fileName={`${doc.no}_${doc.customerName}`} onClose={onClose}>
      <DocBody doc={doc} bank={bank} note={cfg.notes?.[doc.type] || ""} />
    </PrintDoc>
  );
}

// 設定画面用のサンプル
const mk = (type, extra = {}) => {
  const items = [
    { name: "ホームページ制作", qty: 1, unit: "式", price: 300000, rate: 10 },
    { name: "月額保守（12か月）", qty: 12, unit: "月", price: 5000, rate: 10 },
    { name: "お弁当（納品分）", qty: 20, unit: "個", price: 500, rate: 8 },
  ].map((x) => ({ ...x, amount: Math.round(x.qty * x.price) }));
  const by = { 10: 0, 8: 0 };
  items.forEach((x) => { by[x.rate] += x.amount; });
  const groups = [10, 8].map((rate) => { const tax = Math.floor(by[rate] * rate / 100); return { rate, base: by[rate], net: by[rate], tax, gross: by[rate] + tax }; });
  const total = groups.reduce((s, g) => s + g.gross, 0);
  return { type, no: { quote: "Q-2026-0012", invoice: "INV-2026-0034", delivery: "DEL-2026-0008" }[type] || "R-INV-2026-0034", issueDate: new Date().toISOString().slice(0, 10), customerName: "株式会社サンプル商事", subject: "ウェブサイト制作および保守", items, groups, total, dueDate: type === "quote" || type === "invoice" ? new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10) : "", note: "", ...extra };
};
export const sampleDoc = (type) => {
  if (type !== "receipt") return mk(type);
  const d = mk("invoice");
  return { type: "receipt", no: "R-INV-2026-0034", issueDate: d.issueDate, customerName: d.customerName, total: d.total, proviso: "ウェブサイト制作および保守として", method: "振込", ref: d.no, groups: d.groups };
};
