import { useMemo, useRef, useState } from "react";
import { nf } from "./fy.js";

// 仕訳入力（弥生会計の「仕訳日記帳」入力の見せ方）
//  日付・摘要を入れ、借方／貸方に「勘定科目」と「金額」を並べる。科目は コード・名前の一部を打つと候補が出る。
//  1行目に金額を入れると反対側にも同額が入る。複合仕訳は「＋行を追加」。登録後は日付を残して続けて入力できる。
const today = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
const blank = () => ({ dName: "", dAmt: "", dSub: "", cName: "", cAmt: "", cSub: "" });
const label = (a) => `${a.code} ${a.name}`;

export default function JournalEntry({ accounts: allAccounts, subs = {}, onBack }) {
  const accounts = useMemo(() => allAccounts.filter((a) => !a.hidden), [allAccounts]); // 「使用しない」科目は候補に出さない
  const [date, setDate] = useState(today());
  const [dept, setDept] = useState("");
  const [desc, setDesc] = useState("");
  const [rows, setRows] = useState([blank()]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState([]); // この画面で登録した仕訳（新しい順）
  const firstRef = useRef(null);

  // 入力文字 → 勘定科目（コード／名前の完全一致 → 前方一致 → 部分一致で1件だけ）
  const resolve = useMemo(() => (text) => {
    const t = String(text || "").trim();
    if (!t) return null;
    const exact = accounts.find((a) => label(a) === t || a.code === t || a.name === t);
    if (exact) return exact;
    const pre = accounts.filter((a) => a.name.startsWith(t) || a.code.startsWith(t));
    if (pre.length === 1) return pre[0];
    const inc = accounts.filter((a) => a.name.includes(t));
    return inc.length === 1 ? inc[0] : null;
  }, [accounts]);

  const set = (i, patch) => setRows((p) => p.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const onAmt = (i, side, v) => {
    const val = v.replace(/[^0-9]/g, "");
    // 1行だけの通常の仕訳では、反対側にも同じ金額を入れる
    if (rows.length === 1) set(i, side === "d" ? { dAmt: val, cAmt: val } : { cAmt: val, dAmt: val });
    else set(i, side === "d" ? { dAmt: val } : { cAmt: val });
  };
  const fixName = (i, key) => { const a = resolve(rows[i][key]); if (a) set(i, { [key]: label(a) }); };

  const lines = [];
  const problems = [];
  rows.forEach((r, i) => {
    for (const [side, nk, ak, sk] of [["debit", "dName", "dAmt", "dSub"], ["credit", "cName", "cAmt", "cSub"]]) {
      const amount = Number(r[ak]) || 0;
      if (!amount && !r[nk].trim()) continue;
      const a = resolve(r[nk]);
      if (!a) { problems.push(`${i + 1}行目の${side === "debit" ? "借方" : "貸方"}の勘定科目を確認してください`); continue; }
      if (!amount) { problems.push(`${i + 1}行目の${side === "debit" ? "借方" : "貸方"}の金額を入れてください`); continue; }
      const sub = (subs[a.code] || []).some((x) => x.name === r[sk]) ? r[sk] : ""; // 補助科目は登録済みのものだけ
      lines.push({ side, accountCode: a.code, accountName: a.name, amount, ...(sub ? { subAccount: sub } : {}) });
    }
  });
  const debit = lines.filter((l) => l.side === "debit").reduce((s, l) => s + l.amount, 0);
  const credit = lines.filter((l) => l.side === "credit").reduce((s, l) => s + l.amount, 0);
  const balanced = debit === credit && debit > 0 && problems.length === 0;

  async function save() {
    setErr("");
    if (problems.length) { setErr(problems[0]); return; }
    if (!balanced) { setErr("借方と貸方の合計が一致していません。"); return; }
    setBusy(true);
    const r = await fetch("/api/accounting/journal", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ date, description: desc, dept, lines }) });
    const j = await r.json(); setBusy(false);
    if (!j.ok) { setErr(j.error === "unbalanced" ? "貸借が一致していません。" : "登録に失敗しました。"); return; }
    setDone((p) => [j.data, ...p].slice(0, 8));
    setRows([blank()]); setDesc("");
    setTimeout(() => firstRef.current?.focus(), 0);
  }
  const onEnter = (e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); save(); } };

  const subSelect = (i, nk, sk) => {
    const a = resolve(rows[i][nk]); const opts = a ? subs[a.code] || [] : [];
    if (!opts.length) return null;
    return (
      <select className="ye-in ye-sub" value={rows[i][sk]} onChange={(e) => set(i, { [sk]: e.target.value })}>
        <option value="">補助科目（任意）</option>{opts.map((o) => <option key={o.id} value={o.name}>{o.name}</option>)}
      </select>
    );
  };
  const acctInput = (i, key, ph) => (
    <input
      ref={i === 0 && key === "dName" ? firstRef : undefined}
      className={"ye-in" + (rows[i][key].trim() && !resolve(rows[i][key]) ? " bad" : "")}
      list="ye-accts" placeholder={ph} value={rows[i][key]} autoComplete="off"
      onChange={(e) => set(i, { [key]: e.target.value })} onBlur={() => fixName(i, key)}
    />
  );

  return (
    <div className="yz">
      <div className="yz-title">仕訳入力</div>
      <datalist id="ye-accts">{accounts.map((a) => <option key={a.code} value={label(a)} />)}</datalist>

      <div className="ye-head">
        <label className="yz-sel"><span>日付</span><input className="ye-in" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="yz-sel"><span>伝票No</span><input className="ye-in" value="自動" disabled style={{ width: 64 }} /></label>
        <label className="yz-sel"><span>部門</span><input className="ye-in" value={dept} onChange={(e) => setDept(e.target.value)} placeholder="任意（例：店舗）" /></label>
      </div>

      <div className="ye-grid">
        <div className="ye-gh"><span>借方</span><span>貸方</span></div>
        <div className="ye-gh sub"><span><i>勘定科目</i><i>金額</i></span><span><i>勘定科目</i><i>金額</i></span></div>
        {rows.map((r, i) => (
          <div className="ye-row" key={i}>
            <div className="ye-side">
              {acctInput(i, "dName", "借方の科目（コード・名前）")}
              <input className="ye-in num" inputMode="numeric" placeholder="金額" value={r.dAmt ? nf(r.dAmt) : ""} onChange={(e) => onAmt(i, "d", e.target.value.replace(/,/g, ""))} />
              {subSelect(i, "dName", "dSub")}
            </div>
            <div className="ye-side">
              {acctInput(i, "cName", "貸方の科目（コード・名前）")}
              <input className="ye-in num" inputMode="numeric" placeholder="金額" value={r.cAmt ? nf(r.cAmt) : ""} onChange={(e) => onAmt(i, "c", e.target.value.replace(/,/g, ""))} />
              {subSelect(i, "cName", "cSub")}
            </div>
            {rows.length > 1 && <button type="button" className="ye-x" onClick={() => setRows((p) => p.filter((_, k) => k !== i))} aria-label="この行を削除">×</button>}
          </div>
        ))}
        <button type="button" className="yz-btn" style={{ alignSelf: "flex-start" }} onClick={() => setRows((p) => [...p, blank()])}>＋ 行を追加（複合仕訳）</button>
      </div>

      <label className="yz-sel ye-desc"><span>摘要</span><input className="ye-in" value={desc} onChange={(e) => setDesc(e.target.value)} onKeyDown={onEnter} placeholder="例：商品仕入（掛）　※Enterで登録" /></label>

      <div className={"ye-bal " + (balanced ? "ok" : debit || credit ? "ng" : "")}>
        借方計 <b>{nf(debit)}</b>　貸方計 <b>{nf(credit)}</b>　{balanced ? "✓ 貸借一致" : debit || credit ? `差額 ${nf(Math.abs(debit - credit))}` : "金額を入力してください"}
      </div>
      {err && <p className="login-err">{err}</p>}

      <div className="ye-actions">
        <button type="button" className="yz-btn on" disabled={busy || !balanced} onClick={save}>{busy ? "登録中…" : "登録"}</button>
        <button type="button" className="yz-btn" onClick={onBack}>仕訳日記帳に戻る</button>
      </div>

      {done.length > 0 && (
        <div className="ye-done">
          <div className="yz-dhead">登録した仕訳</div>
          {done.map((j) => (
            <div className="ye-d" key={j.id}>
              <span className="mono">{j.code}</span><span>{j.date}</span>
              <span className="ye-dl">{j.lines.filter((l) => l.side === "debit").map((l) => `${l.accountName}${l.subAccount ? `（${l.subAccount}）` : ""} ${nf(l.amount)}`).join("、")} ／ {j.lines.filter((l) => l.side === "credit").map((l) => `${l.accountName}${l.subAccount ? `（${l.subAccount}）` : ""} ${nf(l.amount)}`).join("、")}</span>
              <span className="muted">{j.description}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
