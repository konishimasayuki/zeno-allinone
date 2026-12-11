import AcctInput, { label as acLabel, makeResolve } from "./AcctInput.jsx";
import AcctPrint from "./AcctPrint.jsx";
import PrintSlot from "./PrintSlot.jsx";
import { ERR_TEXT, putJournal, recalcTax } from "./journalEdit.js";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import AccountSelect from "./AccountSelect.jsx";
import { addYm, fmtYm, fyLabel, withPastAck, fyList, fyOfYm, fyStartYm, makeDbl, nf, nowYm, periodOfYm, fyOpt } from "./fy.js";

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
  const edRef = useRef(null);
  const [ed, setEdState] = useState(null); // 編集中の仕訳 { id, date, description, D:[], C:[], focus, err, busy }
  const setEd = (v) => { edRef.current = typeof v === "function" ? v(edRef.current) : v; setEdState(edRef.current); };
  const resolve = useMemo(() => makeResolve(accounts), [accounts]);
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
      rows.push({ j, ji, i, first: i === 0, last: i === n - 1, d: D[i], c: C[i] });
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
  // ---- その場で修正（弥生会計のように、セルをクリックするとその仕訳が入力欄になる） ----
  const toDraft = (l) => ({ ...l, txt: `${l.accountCode} ${name[l.accountCode] || l.accountName || ""}`, amt: String(l.amount) });
  async function startEdit(j, focus) {
    if (edRef.current?.id === j.id) return;
    if (edRef.current && !(await commit())) return; // 別の仕訳を直していたら、先にそれを保存
    setEd({ id: j.id, date: j.date, description: j.description || "", D: j.lines.filter((l) => l.side === "debit").map(toDraft), C: j.lines.filter((l) => l.side === "credit").map(toDraft), focus, err: "", busy: false });
  }
  const setLine = (side, i, patch) => setEd((e) => ({ ...e, err: "", [side]: e[side].map((l, k) => (k === i ? { ...l, ...patch } : l)) }));
  const commitP = useRef(null);
  const commit = () => { if (!commitP.current) commitP.current = doCommit().finally(() => { commitP.current = null; }); return commitP.current; };
  async function doCommit() {
    const e = edRef.current; if (!e) return true;
    const j = journals.find((x) => x.id === e.id);
    const build = (side, arr) => arr.map((l) => {
      const a = resolve(l.txt); if (!a) throw new Error(`${side === "debit" ? "借方" : "貸方"}の勘定科目を確認してください`);
      const amount = Number(String(l.amt).replace(/,/g, "")) || 0; if (!(amount > 0)) throw new Error("金額を入れてください");
      const same = a.code === l.accountCode;
      const { txt, amt, ...rest } = l;
      const base = same ? rest : { side, taxLine: undefined, ...Object.fromEntries(["taxCat", "taxRate", "taxAmount", "taxSplit", "subAccount"].map((k) => [k, undefined])), accountCode: a.code, accountName: a.name, amount, side };
      return recalcTax({ ...base, side, accountCode: a.code, accountName: a.name, amount });
    });
    let lines;
    try { lines = [...build("debit", e.D), ...build("credit", e.C)]; } catch (x) { setEd((p) => ({ ...p, err: x.message })); return false; }
    const same = e.date === j.date && e.description === (j.description || "") && lines.length === j.lines.length && lines.every((l) => j.lines.some((o) => o.side === l.side && o.accountCode === l.accountCode && o.amount === l.amount));
    if (same) { setEd(null); return true; }
    setEd((p) => ({ ...p, busy: true }));
    const r = await putJournal(e.id, { date: e.date, description: e.description, lines });
    if (r.cancelled) { setEd((p) => ({ ...p, busy: false })); return false; }
    if (!r.ok) { setEd((p) => ({ ...p, busy: false, err: ERR_TEXT[r.error] || "保存できませんでした" + (r.debit !== undefined ? `（借方 ${nf(r.debit)} ／ 貸方 ${nf(r.credit)}）` : "") })); return false; }
    setEd(null); onChanged(); return true;
  }
  useEffect(() => { const h = (e) => { if (e.key === "Escape" && edRef.current) setEd(null); }; document.addEventListener("keydown", h); return () => document.removeEventListener("keydown", h); }, []); // eslint-disable-line
  const cancel = () => setEd(null);
  // 入力欄から離れたら（別の行・別の場所をクリックしたら）そのまま保存する
  const leave = (id) => setTimeout(() => { const a = document.activeElement; if (edRef.current?.id === id && !(a && a.closest && a.closest(`tr[data-ed="${id}"]`))) commit(); }, 0);
  const onKey = (e) => { if (e.nativeEvent.isComposing) return; if (e.key === "Enter") { e.preventDefault(); commit(); } else if (e.key === "Escape") cancel(); };

  const jump = (l, j) => <button type="button" className="yz-jump" title="この科目の勘定科目明細へ" onClick={(ev) => { ev.stopPropagation(); open(l, j); }}>↗</button>;
  const acctCell = (l, j) => {
    if (!l) return <td className="lbl" />;
    const side = l.side === "debit" ? "D" : "C";
    if (ed?.id === j.id) {
      const arr = side === "D" ? ed.D : ed.C, i = (side === "D" ? j.lines.filter((x) => x.side === "debit") : j.lines.filter((x) => x.side === "credit")).indexOf(l);
      const dl = arr[i]; if (!dl) return <td className="lbl" />;
      return <td className="lbl ye-cell" onBlur={() => leave(j.id)}><AcctInput accounts={accounts} value={dl.txt} autoFocus={ed.focus === `${side}${i}a`} placeholder="科目" bad={!!dl.txt.trim() && !resolve(dl.txt)} onChange={(v) => setLine(side === "D" ? "D" : "C", i, { txt: v })} onPick={(a) => setLine(side === "D" ? "D" : "C", i, { txt: acLabel(a) })} /></td>;
    }
    return <td className={`lbl yz-edt${code && l.accountCode === code ? " hl" : ""}`} onClick={() => startEdit(j, `${side}${(side === "D" ? j.lines.filter((x) => x.side === "debit") : j.lines.filter((x) => x.side === "credit")).indexOf(l)}a`)}>{name[l.accountCode] || l.accountName || l.accountCode}{l.subAccount && <small className="yz-subn">{l.subAccount}</small>}{jump(l, j)}</td>;
  };
  const amtCell = (l, j) => {
    if (!l) return <td className="num" />;
    const side = l.side === "debit" ? "D" : "C";
    const idx = (side === "D" ? j.lines.filter((x) => x.side === "debit") : j.lines.filter((x) => x.side === "credit")).indexOf(l);
    if (ed?.id === j.id) {
      const dl = (side === "D" ? ed.D : ed.C)[idx]; if (!dl) return <td className="num" />;
      return <td className="num ye-cell"><input className="ye-in num" inputMode="numeric" autoFocus={ed.focus === `${side}${idx}m`} value={dl.amt ? nf(String(dl.amt).replace(/,/g, "")) : ""} onChange={(e) => setLine(side, idx, { amt: e.target.value.replace(/[^0-9]/g, "") })} onKeyDown={onKey} onFocus={(e) => e.target.select()} onBlur={() => leave(j.id)} /></td>;
    }
    return <td className={`num yz-edt${code && l.accountCode === code ? " hl" : ""}`} onClick={() => startEdit(j, `${side}${idx}m`)}>{nf(l.amount)}</td>;
  };

  return (
    <div className="yz">
      <div className="yz-title">仕訳日記帳</div>

      <PrintSlot><button type="button" className="yz-btn" onClick={() => setPrinting(true)}>印刷</button></PrintSlot>
      <div className="yz-bar">
        <label className="yz-sel"><span>期</span>
          <select value={fy} onChange={(e) => setFy(e.target.value === "all" ? "all" : Number(e.target.value))}>
            {fys.map((y) => <option key={y} value={y}>{fyOpt(y, startMonth, firstFy)}</option>)}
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
                <Fragment key={`${j.id}:${r.i}`}>
                <tr data-ed={ed?.id === j.id ? j.id : undefined} ref={foc && r.first ? focusRef : null} className={`${r.first ? "k-jfirst" : ""}${r.ji % 2 ? " k-jalt" : ""}${foc ? " focus" : ""}`}>
                  <td className={"lbl" + (ed?.id === j.id ? " ye-cell" : " yz-edt")} onClick={() => r.first && startEdit(j, "date")}>{r.first ? (ed?.id === j.id ? <input className="ye-in" type="date" autoFocus={ed.focus === "date"} value={ed.date} onChange={(e) => setEd((p) => ({ ...p, date: e.target.value, err: "" }))} onKeyDown={onKey} onBlur={() => leave(j.id)} /> : <><span className="yr">{(j.date || "").slice(0, 4)}/</span>{(j.date || "").slice(5).replace("-", "/")}</>) : ""}</td>
                  <td className="mono hide-m">{r.first ? j.code : ""}</td>
                  {acctCell(r.d, j)}{amtCell(r.d, j)}{acctCell(r.c, j)}{amtCell(r.c, j)}
                  <td className={"lbl2" + (ed?.id === j.id ? " ye-cell" : " yz-edt")} onClick={() => r.first && startEdit(j, "desc")}>{r.first ? (ed?.id === j.id ? <input className="ye-in" autoFocus={ed.focus === "desc"} value={ed.description} onChange={(e) => setEd((p) => ({ ...p, description: e.target.value, err: "" }))} onKeyDown={onKey} onBlur={() => leave(j.id)} /> : j.description) : ""}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{r.first && (ed?.id === j.id ? null : <button type="button" className="jr-del" onClick={() => del(j)} aria-label="削除">×</button>)}</td>
                </tr>
                {r.last && ed?.id === j.id && ed.err && <tr className="ye-errrow"><td colSpan={8} className="login-err" style={{ padding: "6px 10px" }}>{ed.err}</td></tr>}
                </Fragment>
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
