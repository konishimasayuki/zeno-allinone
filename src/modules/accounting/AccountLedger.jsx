import AcctPrint from "./AcctPrint.jsx";
import { useMemo, useRef, useState } from "react";
import AccountSelect from "./AccountSelect.jsx";
import { addYm, fmtYm, fyLabel, fyList, fyOfYm, fyStartYm, makeDbl, nf, nowYm, periodOfYm, sideSign } from "./fy.js";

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
      ents.push({ j, ym: (j.date || "").slice(0, 7), debit: l.side === "debit" ? amt : 0, credit: l.side === "credit" ? amt : 0, counter: names.length > 1 ? "諸口" : names[0] || "" });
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
export default function AccountLedger({ firstFy, journals, accounts, startMonth, init = {}, go }) {
  const fys = useMemo(() => fyList(journals, startMonth), [journals, startMonth]);
  const curFy = fyOfYm(nowYm(), startMonth);
  const [code, setCode] = useState(init.code || accounts[0]?.code || "");
  const [fy, setFy] = useState(init.fy ?? (fys.includes(curFy) ? curFy : fys[0]));
  const [from, setFrom] = useState(init.from ?? 1);
  const [to, setTo] = useState(init.to ?? 12);
  const [printing, setPrinting] = useState(false);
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
            {fys.map((y) => <option key={y} value={y}>{fyLabel(y, startMonth, firstFy)}</option>)}
          </select>
        </label>
        <label className="yz-sel"><span>期間</span>
          <select value={from} onChange={(e) => setFrom(Number(e.target.value))}>{months.map((m, i) => <option key={m} value={i + 1}>{fmtYm(m)}</option>)}</select>
          <span>〜</span>
          <select value={to} onChange={(e) => setTo(Number(e.target.value))}>{months.map((m, i) => <option key={m} value={i + 1}>{fmtYm(m)}</option>)}</select>
        </label>
        <button type="button" className="yz-btn" onClick={() => { setFrom(1); setTo(12); }}>全期間</button>
      </div>
      <div className="yz-bar yz-export">
        <span style={{ fontSize: 13, fontWeight: 700 }}>CSV出力</span>
        <label className="yz-sel"><span>範囲</span>
          <select value={scope} onChange={(e) => setScope(e.target.value)}><option value="one">この科目</option><option value="all">全科目</option></select>
        </label>
        <button type="button" className="yz-btn" onClick={() => setPrinting(true)}>印刷</button>
        <button type="button" className="yz-btn" onClick={exportCsv}>Excel(CSV)</button>
      </div>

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
                  return (
                    <tr key={i} className="yz-dbl" onClick={() => dbl(`${e.j.id}:${i}`, () => open(e, r.p))}>
                      <td className="lbl">{(e.j.date || "").slice(5).replace("-", "/")}</td><td className="lbl2">{e.counter}</td>
                      <td className="num">{money(e.debit || "")}</td><td className="num">{money(e.credit || "")}</td><td className={`num strong${r.balance < 0 ? " neg" : ""}`}>{nf(r.balance)}</td><td className="lbl2">{e.j.description}</td><td className="mono">{e.j.code}</td>
                    </tr>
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
