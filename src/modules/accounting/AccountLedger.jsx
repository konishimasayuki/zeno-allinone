import AcctPrint from "./AcctPrint.jsx";
import PrintSlot from "./PrintSlot.jsx";
import { ERR_TEXT, putJournal, recalcTax } from "./journalEdit.js";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import AccountSelect from "./AccountSelect.jsx";
import { addYm, fmtYm, fyLabel, fyList, fyOfYm, fyStartYm, makeDbl, nf, nowYm, periodOfYm, sideSign, fyOpt } from "./fy.js";

// 1科目ぶんの明細行（前期/前月繰越・仕訳・月計・累計）を作る
function computeLedger(acc, journals, accounts, months, lo, hi, startYm) {
  const code = acc.code;
  const side = acc.side, isPl = acc.stmt === "pl";
  const ents = [];
  for (const j of journals) {
    for (const l of j.lines || []) {
      if (l.accountCode !== code) continue;
      const amt = Number(l.amount) || 0;
      const names = [...new Set(j.lines.filter((x) => x.side !== l.side).map((x) => accounts.find((a) => a.code === x.accountCode)?.name || x.accountName || x.accountCode))];
      ents.push({ j, line: l, ym: (j.date || "").slice(0, 7), debit: l.side === "debit" ? amt : 0, credit: l.side === "credit" ? amt : 0, counter: names.length > 1 ? "諸口" : names[0] || "" });
    }
  }
  const fromYm = months[lo - 1];
  // 前月（期）繰越：貸借科目は過去すべて、損益科目は期首からの累計
  let cd = 0, cc = 0;
  for (const e of ents) if (e.ym < fromYm && (!isPl || e.ym >= startYm)) { cd += e.debit; cc += e.credit; }
  let carry = sideSign(side, cd, cc);
  if (code === "302") { // 前期以前の損益は繰越利益剰余金に含める（試算表と同じ）
    for (const j of journals) if ((j.date || "").slice(0, 7) < startYm) for (const l of j.lines || []) if (accounts.find((a) => a.code === l.accountCode)?.stmt === "pl") carry += (Number(l.amount) || 0) * (l.side === "credit" ? 1 : -1);
  }
  const rows = [{ kind: "carry", label: lo === 1 ? "前期繰越" : "前月繰越", balance: carry }];
  let bal = carry;
  for (let p = lo; p <= hi; p++) {
    const m = months[p - 1];
    let md = 0, mc = 0;
    for (const e of ents.filter((x) => x.ym === m)) {
      md += e.debit; mc += e.credit; bal += sideSign(side, e.debit, e.credit);
      rows.push({ kind: "ent", e, balance: bal, p });
    }
    let yd = 0, yc = 0; // 累計：期首〜当月末
    for (const e of ents) if (e.ym >= startYm && e.ym <= m) { yd += e.debit; yc += e.credit; }
    rows.push({ kind: "month", label: `${Number(m.slice(5))}月　月計`, debit: md, credit: mc, balance: bal });
    rows.push({ kind: "cum", label: "累　計", debit: yd, credit: yc, balance: bal });
  }
  return rows;
}

// 勘定科目明細（弥生会計の「勘定科目明細」＝総勘定元帳）
//  その科目の 借方・貸方・残高 を日付順に表示。月ごとに「月計」「累計」を出す。
//  行をダブルクリック（スマホはダブルタップ）→ その仕訳を仕訳日記帳で開く。CSVは「この科目」「全科目」を選べる。
export default function AccountLedger({ firstFy, journals, accounts, startMonth, init = {}, go, onChanged }) {
  const fys = useMemo(() => fyList(journals, startMonth), [journals, startMonth]);
  const curFy = fyOfYm(nowYm(), startMonth);
  const [code, setCode] = useState(init.code || accounts[0]?.code || "");
  const [fy, setFy] = useState(init.fy ?? (fys.includes(curFy) ? curFy : fys[0]));
  const [from, setFrom] = useState(init.from ?? 1);
  const [to, setTo] = useState(init.to ?? 12);
  const [printing, setPrinting] = useState(false);
  const [ed, setEd] = useState(null); // 編集中の明細行 { key, jid, date, description, amt, side, focus, err, busy }
  const edRef = useRef(null); edRef.current = ed;
  const [scope, setScope] = useState("one"); // CSV出力：one=この科目 / all=全科目
  const dbl = useRef(makeDbl()).current;

  const acc = accounts.find((a) => a.code === code);
  const startYm = fyStartYm(fy, startMonth);
  const months = Array.from({ length: 12 }, (_, i) => addYm(startYm, i));
  const lo = Math.min(from, to), hi = Math.max(from, to);
  const idx = accounts.findIndex((a) => a.code === code);
  const step = (d) => { const n = accounts[idx + d]; if (n) setCode(n.code); };

  const data = useMemo(() => (acc ? { rows: computeLedger(acc, journals, accounts, months, lo, hi, startYm) } : null), [journals, accounts, code, fy, lo, hi, startMonth]); // eslint-disable-line

  function exportCsv() {
    const targets = scope === "all" ? accounts : acc ? [acc] : [];
    const lines = [["勘定科目", "月日", "伝票No", "相手勘定科目", "摘要", "借方", "貸方", "残高"]];
    for (const a of targets) {
      const rs = computeLedger(a, journals, accounts, months, lo, hi, startYm);
      if (scope === "all" && !rs.some((r) => r.kind === "ent") && !rs[0].balance) continue; // 動きも残高もない科目は省く
      for (const r of rs) {
        if (r.kind === "ent") lines.push([`${a.code} ${a.name}`, r.e.j.date, r.e.j.code, r.e.counter, r.e.j.description || "", r.e.debit || "", r.e.credit || "", r.balance]);
        else lines.push([`${a.code} ${a.name}`, "", "", "", r.label, r.kind === "carry" ? "" : r.debit, r.kind === "carry" ? "" : r.credit, r.balance]);
      }
    }
    const csv = lines.map((l) => l.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const el = document.createElement("a");
    el.href = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv" }));
    el.download = `勘定科目明細_${fmtYm(months[lo - 1])}-${fmtYm(months[hi - 1])}_${scope === "all" ? "全科目" : acc?.name}.csv`;
    el.click(); setTimeout(() => URL.revokeObjectURL(el.href), 5000);
  }

  const printRows = () => {
    const targets = scope === "all" ? accounts : acc ? [acc] : [];
    const out = [];
    for (const a of targets) {
      const rs = computeLedger(a, journals, accounts, months, lo, hi, startYm);
      if (scope === "all" && !rs.some((r) => r.kind === "ent") && !rs[0].balance) continue;
      out.push({ kind: "head", c: [`[${a.code} ${a.name}]`] });
      for (const r of rs) {
        if (r.kind === "ent") out.push({ kind: "row", level: 1, c: [(r.e.j.date || "").slice(5).replace("-", "/"), r.e.j.code, r.e.counter, r.e.j.description || "", r.e.debit || "", r.e.credit || "", r.balance] });
        else out.push({ kind: r.kind === "month" ? "sum" : "row", level: 1, c: [r.label, "", "", "", r.kind === "carry" ? "" : r.debit, r.kind === "carry" ? "" : r.credit, r.balance] });
      }
    }
    return out;
  };
  // ---- その場で修正：日付・摘要・金額。2行だけの仕訳は相手側も同じ金額に直す（複合仕訳は仕訳日記帳で） ----
  async function startEdit(e, key, focus) {
    if (edRef.current?.key === key) return;
    if (edRef.current && !(await commit())) return;
    setEd({ key, jid: e.j.id, date: e.j.date, description: e.j.description || "", amt: String(e.debit || e.credit), side: e.line.side, orig: e.line, focus, err: "", busy: false });
  }
  const commitP = useRef(null);
  const commit = () => { if (!commitP.current) commitP.current = doCommit().finally(() => { commitP.current = null; }); return commitP.current; };
  const leave = (key) => setTimeout(() => { const a = document.activeElement; if (edRef.current?.key === key && !(a && a.closest && a.closest(`tr[data-ed="${key}"]`))) commit(); }, 0);
  async function doCommit() {
    const x = edRef.current; if (!x) return true;
    const j = journals.find((v) => v.id === x.jid);
    const amount = Number(String(x.amt).replace(/,/g, "")) || 0;
    if (!(amount > 0)) { setEd((p) => ({ ...p, err: "金額を入れてください" })); return false; }
    if (x.date === j.date && x.description === (j.description || "") && amount === Number(x.orig.amount)) { setEd(null); return true; }
    let lines = j.lines.map((l) => (l === undefined ? l : { ...l }));
    const idx = j.lines.findIndex((l) => l.side === x.orig.side && l.accountCode === x.orig.accountCode && l.amount === x.orig.amount);
    if (amount !== Number(x.orig.amount)) {
      if (j.lines.length !== 2) { setEd((p) => ({ ...p, err: "複合仕訳の金額は、仕訳日記帳でほかの行といっしょに直してください" })); return false; }
      lines = lines.map((l) => recalcTax({ ...l, amount }));
    }
    setEd((p) => ({ ...p, busy: true }));
    const r = await putJournal(j.id, { date: x.date, description: x.description, lines });
    if (r.cancelled) { setEd((p) => ({ ...p, busy: false })); return false; }
    if (!r.ok) { setEd((p) => ({ ...p, busy: false, err: ERR_TEXT[r.error] || "保存できませんでした" })); return false; }
    setEd(null); onChanged?.(); return true;
  }
  useEffect(() => { const h = (e) => { if (e.key === "Escape" && edRef.current) setEd(null); }; document.addEventListener("keydown", h); return () => document.removeEventListener("keydown", h); }, []); // eslint-disable-line
  const onKey = (ev) => { if (ev.nativeEvent.isComposing) return; if (ev.key === "Enter") { ev.preventDefault(); commit(); } else if (ev.key === "Escape") setEd(null); };

  const money = (v) => (v === "" ? "" : nf(v));
  const open = (e, p) => go("diary", { fy, from: p, to: p, focus: e.j.id });

  return (
    <div className="yz">
      <div className="yz-title">勘定科目明細</div>

      <div className="yz-bar">
        <div className="yz-stepper">
          <button type="button" className="yz-btn" onClick={() => step(-1)} disabled={idx <= 0} aria-label="前の科目">◀</button>
          <label className="yz-sel"><span>勘定科目</span><AccountSelect accounts={accounts} value={code} onChange={setCode} /></label>
          <button type="button" className="yz-btn" onClick={() => step(1)} disabled={idx < 0 || idx >= accounts.length - 1} aria-label="次の科目">▶</button>
        </div>
      </div>
      <div className="yz-bar">
        <label className="yz-sel"><span>期</span>
          <select value={fy} onChange={(e) => setFy(Number(e.target.value))}>
            {fys.map((y) => <option key={y} value={y}>{fyOpt(y, startMonth, firstFy)}</option>)}
          </select>
        </label>
        <label className="yz-sel"><span>期間</span>
          <select value={from} onChange={(e) => setFrom(Number(e.target.value))}>{months.map((m, i) => <option key={m} value={i + 1}>{fmtYm(m)}</option>)}</select>
          <span>〜</span>
          <select value={to} onChange={(e) => setTo(Number(e.target.value))}>{months.map((m, i) => <option key={m} value={i + 1}>{fmtYm(m)}</option>)}</select>
        </label>
        <button type="button" className="yz-btn" onClick={() => { setFrom(1); setTo(12); }}>全期間</button>
      </div>
      <PrintSlot><button type="button" className="yz-btn" onClick={() => setPrinting(true)}>印刷</button></PrintSlot>

      {!acc ? <p className="muted">勘定科目がありません</p> : (
        <div className="yz-scroll">
          <table className="yz-table yz-diary" style={{ minWidth: 560 }}>
            <thead>
              <tr><th className="lbl" style={{ minWidth: 56 }}>月日</th><th className="lbl2">相手勘定科目</th><th className="num">借方</th><th className="num">貸方</th><th className="num">残高</th><th className="lbl2">摘要</th><th>伝票No</th></tr>
            </thead>
            <tbody>
              {data.rows.map((r, i) => {
                if (r.kind === "ent") {
                  const { e } = r;
                  const key = `${e.j.id}:${i}`, on = ed?.key === key;
                  const cellCls = on ? " ye-cell" : " yz-edt";
                  return (
                    <Fragment key={i}>
                    <tr data-ed={on ? key : undefined} className={on ? "focus" : ""}>
                      <td className={"lbl" + cellCls} onClick={() => startEdit(e, key, "date")}>{on ? <input className="ye-in" type="date" autoFocus={ed.focus === "date"} value={ed.date} onChange={(v) => setEd((p) => ({ ...p, date: v.target.value, err: "" }))} onKeyDown={onKey} onBlur={() => leave(key)} /> : (e.j.date || "").slice(5).replace("-", "/")}</td>
                      <td className="lbl2">{e.counter}</td>
                      {["debit", "credit"].map((sd) => (
                        <td key={sd} className={"num" + (e.line.side === sd ? cellCls : "")} onClick={() => e.line.side === sd && startEdit(e, key, "amt")}>
                          {on && e.line.side === sd
                            ? <input className="ye-in num" inputMode="numeric" autoFocus={ed.focus === "amt"} value={ed.amt ? nf(String(ed.amt).replace(/,/g, "")) : ""} onChange={(v) => setEd((p) => ({ ...p, amt: v.target.value.replace(/[^0-9]/g, ""), err: "" }))} onKeyDown={onKey} onFocus={(v) => v.target.select()} onBlur={() => leave(key)} />
                            : money(sd === "debit" ? e.debit || "" : e.credit || "")}
                        </td>
                      ))}
                      <td className={`num strong${r.balance < 0 ? " neg" : ""}`}>{nf(r.balance)}</td>
                      <td className={"lbl2" + cellCls} onClick={() => startEdit(e, key, "desc")}>{on ? <input className="ye-in" autoFocus={ed.focus === "desc"} value={ed.description} onChange={(v) => setEd((p) => ({ ...p, description: v.target.value, err: "" }))} onKeyDown={onKey} onBlur={() => leave(key)} /> : e.j.description}</td>
                      <td style={{ whiteSpace: "nowrap" }}>{on ? null : <button type="button" className="yz-jump mono" title="この仕訳を仕訳日記帳で開く" onClick={() => open(e, r.p)}>{e.j.code} ↗</button>}</td>
                    </tr>
                    {on && ed.err && <tr><td colSpan={7} className="login-err" style={{ padding: "6px 10px" }}>{ed.err}</td></tr>}
                    </Fragment>
                  );
                }
                const cls = r.kind === "carry" ? "k-head" : r.kind === "month" ? "k-sum" : "k-profit";
                return (
                  <tr key={i} className={cls}>
                    <td className="lbl" colSpan={2}>{r.label}</td>
                    <td className="num">{r.kind === "carry" ? "" : nf(r.debit)}</td><td className="num">{r.kind === "carry" ? "" : nf(r.credit)}</td><td className={`num${r.balance < 0 ? " neg" : ""}`}>{nf(r.balance)}</td><td colSpan={2} />
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted" style={{ fontSize: 11.5, margin: 0 }}>行をダブルクリック（スマホはダブルタップ）すると、その仕訳を仕訳日記帳で開きます。残高は{acc?.side === "debit" ? "借方" : "貸方"}残高（マイナスは赤）。</p>
      <div className="yz-bar yz-export">
        <span style={{ fontSize: 13, fontWeight: 700 }}>CSV出力</span>
        <label className="yz-sel"><span>範囲</span>
          <select value={scope} onChange={(e) => setScope(e.target.value)}><option value="one">この科目</option><option value="all">全科目</option></select>
        </label>
        <button type="button" className="yz-btn" onClick={exportCsv}>Excel(CSV)</button>
      </div>
      {printing && (
        <AcctPrint
          title="勘定科目明細" landscape
          period={`${fyLabel(fy, startMonth, firstFy).startsWith("第") ? fyLabel(fy, startMonth, firstFy).split("　")[0] + "　" : ""}${fmtYm(months[lo - 1])}〜${fmtYm(months[hi - 1])}${scope === "all" ? "　全科目" : acc ? `　${acc.code} ${acc.name}` : ""}`}
          columns={[{ label: "月日", w: "26mm" }, { label: "伝票No", w: "20mm" }, { label: "相手勘定科目", w: "40mm" }, { label: "摘要", w: "auto" }, { label: "借方", num: true, w: "28mm" }, { label: "貸方", num: true, w: "28mm" }, { label: "残高", num: true, w: "30mm" }]}
          rows={printRows()} onClose={() => setPrinting(false)}
        />
      )}
    </div>
  );
}
