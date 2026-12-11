import { useEffect, useMemo, useState } from "react";
import AcctPrint from "./AcctPrint.jsx";
import PrintSlot from "./PrintSlot.jsx";
import { addYm, fmtYm, fyLabel, fyList, fyOfYm, fyStartYm, nf, nowYm, fyOpt } from "./fy.js";

// 消費税集計表（弥生会計の「消費税集計表」にあたる）
//  仕訳入力で付けた税区分から、期間内の 課税売上・課税仕入・消費税額 を集計し、納付税額の目安を出す。
//   本則課税：売上の消費税 − 仕入の消費税
//   簡易課税：売上の消費税 −（売上の消費税 × みなし仕入率）　※事業区分はこの画面で選ぶ
//   国税(7.8%)と地方消費税(2.2%)は 78:22 に分ける
const SIMPLE = { 1: ["第1種（卸売業）", 90], 2: ["第2種（小売業）", 80], 3: ["第3種（製造業等）", 70], 4: ["第4種（その他）", 60], 5: ["第5種（サービス業等）", 50], 6: ["第6種（不動産業）", 40] };
const GROUPS = [
  ["S10", "課税売上 10%"], ["S8", "課税売上 8%（軽減）"], ["SN", "非課税売上"],
  ["P10", "課対仕入 10%"], ["P8", "課対仕入 8%（軽減）"], ["PN", "非課税仕入"],
];

export default function TaxSummary({ firstFy, journals, startMonth, tax, onTaxSaved }) {
  const fys = useMemo(() => fyList(journals, startMonth), [journals, startMonth]);
  const [fy, setFy] = useState(fyOfYm(nowYm(), startMonth));
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(12);
  const [type, setType] = useState(tax?.simpleType || "");
  const [msg, setMsg] = useState("");
  const [printing, setPrinting] = useState(false);
  useEffect(() => { setType(tax?.simpleType || ""); }, [tax?.simpleType]);

  const startYm = fyStartYm(fy, startMonth);
  const months = Array.from({ length: 12 }, (_, i) => addYm(startYm, i));
  const lo = Math.min(from, to), hi = Math.max(from, to);
  const mode = tax?.mode;

  const sum = useMemo(() => {
    const g = Object.fromEntries(GROUPS.map(([k]) => [k, { net: 0, tax: 0 }]));
    for (const j of journals) {
      const ym = (j.date || "").slice(0, 7);
      if (ym < months[lo - 1] || ym > months[hi - 1]) continue;
      for (const l of j.lines || []) {
        if (!l.taxCat || l.taxLine || !g[l.taxCat]) continue;
        const amt = Number(l.amount) || 0, t = Number(l.taxAmount) || 0;
        g[l.taxCat].net += l.taxSplit ? amt : amt - t; // 税抜経理で分けた行は税抜、税込のままの行は税込から税額を引く
        g[l.taxCat].tax += t;
      }
    }
    const saleTax = g.S10.tax + g.S8.tax, buyTax = g.P10.tax + g.P8.tax;
    const rate = SIMPLE[type]?.[1] ?? null;
    const deduct = mode === "simple" ? (rate === null ? null : Math.floor((saleTax * rate) / 100)) : buyTax;
    const pay = deduct === null ? null : saleTax - deduct;
    return { g, saleTax, buyTax, rate, deduct, pay, nat: pay === null ? null : Math.floor((pay * 78) / 100) };
  }, [journals, fy, lo, hi, type, mode]); // eslint-disable-line

  async function saveType() {
    const r = await fetch("/api/accounting/tax", { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ taxMode: "simple", taxSimpleType: Number(type), taxMethod: tax?.method || "included" }) });
    const j = await r.json();
    setMsg(j.ok ? "事業区分を保存しました" : "保存できませんでした"); if (j.ok) onTaxSaved?.();
  }

  const period = `${fmtYm(months[lo - 1])}〜${fmtYm(months[hi - 1])}`;
  const MODE_LABEL = { exempt: "免税事業者", simple: "簡易課税", standard: "本則課税" };
  const printRows = () => {
    const rs = [];
    for (const [k, l] of GROUPS) rs.push({ kind: "row", c: [l, sum.g[k].net, sum.g[k].tax] });
    rs.push({ kind: "sum", c: ["売上に係る消費税額", "", sum.saleTax] });
    if (mode === "simple") rs.push({ kind: "row", c: [`みなし仕入率 ${sum.rate ?? "—"}%（${SIMPLE[type]?.[0] || "事業区分未選択"}）による控除税額`, "", sum.deduct ?? ""] });
    else rs.push({ kind: "row", c: ["仕入に係る消費税額（控除）", "", sum.buyTax] });
    rs.push({ kind: "total", c: ["納付税額（消費税＋地方消費税）の目安", "", sum.pay ?? ""] });
    if (sum.pay !== null) { rs.push({ kind: "row", level: 1, c: ["うち 消費税（国税 78/100）", "", sum.nat] }); rs.push({ kind: "row", level: 1, c: ["うち 地方消費税（22/100）", "", sum.pay - sum.nat] }); }
    return rs;
  };

  if (!mode || mode === "exempt") {
    return <div className="yz"><div className="yz-title">消費税集計表</div><p className="muted" style={{ margin: 12 }}>{mode === "exempt" ? "免税事業者のため、消費税の集計はありません。" : "消費税設定が未設定です。会計設定 → 消費税設定 で選んでください。"}</p></div>;
  }
  return (
    <div className="yz">
      <div className="yz-title">消費税集計表（{MODE_LABEL[mode]}・{tax.method === "excluded" ? "税抜経理" : "税込経理"}）</div>
      <PrintSlot><button type="button" className="yz-btn" onClick={() => setPrinting(true)}>印刷</button></PrintSlot>
      <div className="yz-bar">
        <label className="yz-sel"><span>期</span>
          <select value={fy} onChange={(e) => setFy(Number(e.target.value))}>{fys.map((y) => <option key={y} value={y}>{fyOpt(y, startMonth, firstFy)}</option>)}</select>
        </label>
        <label className="yz-sel"><span>期間</span>
          <select value={from} onChange={(e) => setFrom(Number(e.target.value))}>{months.map((m, i) => <option key={m} value={i + 1}>{fmtYm(m)}</option>)}</select><span>〜</span>
          <select value={to} onChange={(e) => setTo(Number(e.target.value))}>{months.map((m, i) => <option key={m} value={i + 1}>{fmtYm(m)}</option>)}</select>
        </label>
        <button type="button" className="yz-btn" onClick={() => { setFrom(1); setTo(12); }}>全期間</button>
      </div>

      {mode === "simple" && (
        <div className="yz-bar">
          <label className="yz-sel"><span>事業区分（みなし仕入率）</span>
            <select value={type} onChange={(e) => { setType(e.target.value); setMsg(""); }}>
              <option value="">選んでください</option>
              {Object.entries(SIMPLE).map(([k, [l, r]]) => <option key={k} value={k}>{l}　{r}%</option>)}
            </select>
          </label>
          <button type="button" className="yz-btn on" disabled={!type || String(tax.simpleType) === String(type)} onClick={saveType}>この区分で保存</button>
          {msg && <span className="muted" style={{ fontSize: 12 }}>{msg}</span>}
        </div>
      )}

      <div className="yz-scroll">
        <table className="yz-table" style={{ minWidth: 420 }}>
          <thead><tr><th className="lbl">区分</th><th className="num">課税標準額（税抜）</th><th className="num">消費税額</th></tr></thead>
          <tbody>
            {GROUPS.filter(([k]) => mode === "standard" || k[0] === "S").map(([k, l]) => <tr key={k}><td className="lbl">{l}</td><td className="num">{nf(sum.g[k].net)}</td><td className="num">{nf(sum.g[k].tax)}</td></tr>)}
            <tr className="k-sum"><td className="lbl">売上に係る消費税額</td><td className="num" /><td className="num">{nf(sum.saleTax)}</td></tr>
            {mode === "simple"
              ? <tr><td className="lbl">控除税額（みなし仕入率 {sum.rate ?? "—"}%）</td><td className="num" /><td className="num">{sum.deduct === null ? "事業区分を選択" : nf(sum.deduct)}</td></tr>
              : <tr><td className="lbl">仕入に係る消費税額（控除）</td><td className="num" /><td className="num">{nf(sum.buyTax)}</td></tr>}
            <tr className="k-profit"><td className="lbl">納付税額の目安（消費税＋地方消費税）</td><td className="num" /><td className="num">{sum.pay === null ? "—" : nf(sum.pay)}</td></tr>
            {sum.pay !== null && <>
              <tr><td className="lbl" style={{ paddingLeft: 24 }}>うち 消費税（国税）</td><td className="num" /><td className="num">{nf(sum.nat)}</td></tr>
              <tr><td className="lbl" style={{ paddingLeft: 24 }}>うち 地方消費税</td><td className="num" /><td className="num">{nf(sum.pay - sum.nat)}</td></tr>
            </>}
          </tbody>
        </table>
      </div>
      <p className="muted" style={{ fontSize: 11.5, margin: "6px 2px" }}>仕訳入力で税区分を付けた取引だけの集計です（税区分を付ける前の仕訳は含みません）。納付税額は目安です。実際の申告は税理士・申告書でご確認ください。{mode === "simple" ? " 売上を複数の事業区分に分ける場合は、区分ごとの売上でみなし仕入率を加重平均する必要があります（この画面は1つの区分のみ）。" : ""}</p>

      {printing && (
        <AcctPrint title="消費税集計表" period={`${fyLabel(fy, startMonth, firstFy).split("　")[0].startsWith("第") ? fyLabel(fy, startMonth, firstFy).split("　")[0] + "　" : ""}${period}　${MODE_LABEL[mode]}（${tax.method === "excluded" ? "税抜経理" : "税込経理"}）`}
          columns={[{ label: "区分", w: "auto" }, { label: "課税標準額（税抜）", num: true, w: "40mm" }, { label: "消費税額", num: true, w: "36mm" }]}
          rows={printRows()} note="※納付税額は目安です。実際の申告は申告書でご確認ください。" onClose={() => setPrinting(false)} />
      )}
    </div>
  );
}
