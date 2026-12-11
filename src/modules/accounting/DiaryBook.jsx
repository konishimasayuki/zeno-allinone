import AcctPrint from "./AcctPrint.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import AccountSelect from "./AccountSelect.jsx";
import { addYm, fmtYm, fyLabel, withPastAck, fyList, fyOfYm, fyStartYm, makeDbl, nf, nowYm, periodOfYm } from "./fy.js";

// 仕訳日記帳（弥生会計の「仕訳日記帳」の見せ方）
//  日付／伝票No／借方勘定科目／借方金額／貸方勘定科目／貸方金額／摘要。上のプルダウンで期・月・勘定科目を絞り込む。
//  科目や金額をダブルクリック（スマホはダブルタップ）→ その科目の勘定科目明細へ。
export default function DiaryBook({ firstFy, journals, accounts, startMonth, init = {}, onChanged, go }) {
  const fys = useMemo(() => fyList(journals, startMonth), [journals, startMonth]);
  const curFy = fyOfYm(nowYm(), startMonth);
  const [fy, setFy] = useState(init.fy ?? (fys.includes(curFy) && journals.some((j) => fyOfYm((j.date || "").slice(0, 7), startMonth) === curFy) ? curFy : fys[0]));
  const [from, setFrom] = useState(init.from ?? 1);
  const [to, setTo] = useState(init.to ?? 12);
  const [code, setCode] = useState(init.code ?? "");
  const [q, setQ] = useState("");
  const [printing, setPrinting] = useState(false);
  const dbl = useRef(makeDbl()).current;
  const focusRef = useRef(null);
  const name = useMemo(() => Object.fromEntries(accounts.map((a) => [a.code, a.name])), [accounts]);

  const startYm = fyStartYm(fy === "all" ? fys[0] : fy, startMonth);
  const months = Array.from({ length: 12 }, (_, i) => addYm(startYm, i));
  const lo = Math.min(from, to), hi = Math.max(from, to);

  const list = useMemo(() => journals.filter((j) => {
    const ym = (j.date || "").slice(0, 7);
    if (fy !== "all" && (ym < months[lo - 1] || ym > months[hi - 1])) return false;
    if (code && !j.lines.some((l) => l.accountCode === code)) return false;
    const s = q.trim();
    if (s && !`${j.description || ""} ${j.code || ""} ${j.lines.map((l) => `${name[l.accountCode] || l.accountName || ""} ${l.subAccount || ""}`).join(" ")}`.includes(s)) return false;
    return true;
  }), [journals, fy, lo, hi, code, q]); // eslint-disable-line

  useEffect(() => { if (init.focus && focusRef.current) focusRef.current.scrollIntoView({ block: "center" }); }, []); // eslint-disable-line

  let totalD = 0, totalC = 0;
  const rows = [];
  list.forEach((j, ji) => {
    const D = j.lines.filter((l) => l.side === "debit"), C = j.lines.filter((l) => l.side === "credit");
    const n = Math.max(D.length, C.length);
    for (let i = 0; i < n; i++) {
      if (D[i]) totalD += Number(D[i].amount) || 0;
      if (C[i]) totalC += Number(C[i].amount) || 0;
      rows.push({ j, ji, i, first: i === 0, d: D[i], c: C[i] });
    }
  });

  function open(l, j) {
    if (!l?.accountCode) return;
    const ym = (j.date || "").slice(0, 7), f = fyOfYm(ym, startMonth), p = periodOfYm(ym, startMonth);
    go("ledger", { code: l.accountCode, fy: f, from: p, to: p });
  }
  async function del(j) {
    if (!confirm(`${j.date} ${j.description || ""} の仕訳を削除しますか？`)) return;
    const r = await withPastAck((ack) => fetch(`/api/accounting/journal/${j.id}${ack ? "?ackPast=1" : ""}`, { method: "DELETE", credentials: "include" }).then((x) => x.json()));
    if (r.cancelled) return;
    onChanged();
  }
  const acctCell = (l, j) => (l ? (
    <td className={`lbl yz-dbl${code && l.accountCode === code ? " hl" : ""}`} onClick={() => dbl(`${j.id}:${l.accountCode}:${l.side}`, () => open(l, j))}>{name[l.accountCode] || l.accountName || l.accountCode}{l.subAccount && <small className="yz-subn">{l.subAccount}</small>}</td>
  ) : <td className="lbl" />);
  const amtCell = (l, j) => (l ? (
    <td className={`num yz-dbl${code && l.accountCode === code ? " hl" : ""}`} onClick={() => dbl(`${j.id}:${l.accountCode}:${l.side}`, () => open(l, j))}>{nf(l.amount)}</td>
  ) : <td className="num" />);

  return (
    <div className="yz">
      <div className="yz-title">仕訳日記帳</div>

      <div className="yz-bar">
        <label className="yz-sel"><span>期</span>
          <select value={fy} onChange={(e) => setFy(e.target.value === "all" ? "all" : Number(e.target.value))}>
            {fys.map((y) => <option key={y} value={y}>{fyLabel(y, startMonth, firstFy)}</option>)}
            <option value="all">すべての期間</option>
          </select>
        </label>
        {fy !== "all" && (
          <label className="yz-sel"><span>期間</span>
            <select value={from} onChange={(e) => setFrom(Number(e.target.value))}>{months.map((m, i) => <option key={m} value={i + 1}>{fmtYm(m)}</option>)}</select>
            <span>〜</span>
            <select value={to} onChange={(e) => setTo(Number(e.target.value))}>{months.map((m, i) => <option key={m} value={i + 1}>{fmtYm(m)}</option>)}</select>
          </label>
        )}
      </div>
      <div className="yz-bar">
        <label className="yz-sel"><span>勘定科目</span><AccountSelect accounts={accounts} value={code} onChange={setCode} all="すべての科目" /></label>
        <button type="button" className="yz-btn" onClick={() => setPrinting(true)}>印刷</button>
        <label className="yz-sel yz-grow"><span>検索</span><input className="yz-input" placeholder="摘要・科目名" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      </div>

      <div className="yz-scroll">
        <table className="yz-table yz-diary">
          <thead>
            <tr><th className="lbl">日付</th><th className="hide-m">伝票No</th><th className="lbl2">借方勘定科目</th><th className="num">借方金額</th><th className="lbl2">貸方勘定科目</th><th className="num">貸方金額</th><th className="lbl2">摘要</th><th /></tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={8} className="muted" style={{ padding: 18 }}>該当する仕訳がありません</td></tr>}
            {rows.map((r) => {
              const { j } = r;
              const foc = init.focus === j.id;
              return (
                <tr key={`${j.id}:${r.i}`} ref={foc && r.first ? focusRef : null} className={`${r.first ? "k-jfirst" : ""}${r.ji % 2 ? " k-jalt" : ""}${foc ? " focus" : ""}`}>
                  <td className="lbl">{r.first ? <><span className="yr">{(j.date || "").slice(0, 4)}/</span>{(j.date || "").slice(5).replace("-", "/")}</> : ""}</td>
                  <td className="mono hide-m">{r.first ? j.code : ""}</td>
                  {acctCell(r.d, j)}{amtCell(r.d, j)}{acctCell(r.c, j)}{amtCell(r.c, j)}
                  <td className="lbl2">{r.first ? j.description : ""}</td>
                  <td>{r.first && <button type="button" className="jr-del" onClick={() => del(j)} aria-label="削除">×</button>}</td>
                </tr>
              );
            })}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr><td className="lbl" colSpan={3}>合計（{list.length}件）</td><td className="num">{nf(totalD)}</td><td /><td className="num">{nf(totalC)}</td><td colSpan={2}>{totalD === totalC ? "✓ 貸借一致" : "貸借不一致"}</td></tr>
            </tfoot>
          )}
        </table>
      </div>
      <p className="muted" style={{ fontSize: 11.5, margin: 0 }}>科目や金額をダブルクリック（スマホはダブルタップ）すると、その科目の勘定科目明細を開きます。</p>
      {printing && (
        <AcctPrint
          title="仕訳日記帳" landscape
          period={fy === "all" ? "すべての期間" : `${fyLabel(fy, startMonth, firstFy).split("　")[0].startsWith("第") ? fyLabel(fy, startMonth, firstFy).split("　")[0] + "　" : ""}${fmtYm(months[lo - 1])}〜${fmtYm(months[hi - 1])}${code ? `　科目：${name[code] || code}` : ""}`}
          columns={[{ label: "日付", w: "24mm" }, { label: "伝票No", w: "20mm" }, { label: "借方勘定科目", w: "46mm" }, { label: "借方金額", num: true, w: "28mm" }, { label: "貸方勘定科目", w: "46mm" }, { label: "貸方金額", num: true, w: "28mm" }, { label: "摘要", w: "auto" }]}
          rows={[
            ...rows.map((r) => {
              const nm = (l) => (l ? `${name[l.accountCode] || l.accountName || l.accountCode}${l.subAccount ? `（${l.subAccount}）` : ""}` : "");
              return { kind: "row", c: [r.first ? (r.j.date || "").replace(/-/g, "/") : "", r.first ? r.j.code : "", nm(r.d), r.d ? Number(r.d.amount) : "", nm(r.c), r.c ? Number(r.c.amount) : "", r.first ? r.j.description || "" : ""] };
            }),
            { kind: "total", c: [`合計（${list.length}件）`, "", "", totalD, "", totalC, totalD === totalC ? "貸借一致" : "貸借不一致"] },
          ]}
          onClose={() => setPrinting(false)}
        />
      )}
    </div>
  );
}
