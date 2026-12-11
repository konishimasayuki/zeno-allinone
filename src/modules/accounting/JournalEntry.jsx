import { useMemo, useRef, useState } from "react";
import { nf, withPastAck } from "./fy.js";

// 仕訳入力（弥生会計の「仕訳日記帳」入力の見せ方）
//  日付・摘要を入れ、借方／貸方に「勘定科目」と「金額」を並べる。科目は コード・名前の一部を打つと候補が出る。
//  1行目に金額を入れると反対側にも同額が入る。複合仕訳は「＋行を追加」。登録後は日付を残して続けて入力できる。
const today = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
const blank = () => ({ dName: "", dAmt: "", dSub: "", dTax: null, cName: "", cAmt: "", cSub: "", cTax: null });
const label = (a) => `${a.code} ${a.name}`;
const norm = (t) => String(t || "").normalize("NFKC").trim();

// 消費税の区分（金額は税込で入れる。税額は 税込 × 税率 ÷ (100+税率) を切り捨て）
const TAXC = {
  OUT: { l: "対象外", r: 0 },
  P10: { l: "課対仕入 10%", r: 10 }, P8: { l: "課対仕入 8%（軽減）", r: 8 }, PN: { l: "非課税仕入", r: 0 },
  S10: { l: "課税売上 10%", r: 10 }, S8: { l: "課税売上 8%（軽減）", r: 8 }, SN: { l: "非課税売上", r: 0 },
};
const TAX_OPTS = { debit: ["OUT", "P10", "P8", "PN"], credit: ["OUT", "S10", "S8", "SN"] };
const NONTAX = ["511", "512", "520", "531", "402"]; // 給与・利息・減価償却などは消費税がかからない
const defaultCat = (a, side) => {
  if (!a) return "OUT";
  if (side === "debit") return (a.type === "expense" && !NONTAX.includes(a.code)) || (a.type === "asset" && a.sub === "固定資産") ? "P10" : "OUT";
  return a.type === "revenue" && !NONTAX.includes(a.code) ? "S10" : "OUT";
};
const taxOf = (amount, cat) => { const r = TAXC[cat]?.r || 0; return r ? Math.floor((amount * r) / (100 + r)) : 0; };

// 勘定科目の入力欄：コードの頭や名前の一部を打つと候補が出る（↑↓とEnter／タップで選ぶ）
function AcctInput({ accounts, value, onChange, onPick, inputRef, placeholder, bad }) {
  const [open, setOpen] = useState(false);
  const [act, setAct] = useState(-1);
  const items = useMemo(() => {
    const t = norm(value);
    if (!t) return accounts.slice(0, 40);
    const byCode = accounts.filter((a) => a.code.startsWith(t));
    const byName = accounts.filter((a) => !a.code.startsWith(t) && (a.name.includes(t) || label(a) === t));
    return [...byCode, ...byName].slice(0, 40);
  }, [accounts, value]);
  const pick = (a) => { onPick(a); setOpen(false); setAct(-1); };
  const onKey = (e) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setAct((x) => Math.min(items.length - 1, x + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAct((x) => Math.max(0, x - 1)); }
    else if (e.key === "Enter" && open && items.length && (act >= 0 || norm(value))) { e.preventDefault(); pick(items[act >= 0 ? act : 0]); }
    else if (e.key === "Escape") setOpen(false);
  };
  return (
    <div className="ye-ac">
      <input
        ref={inputRef} className={"ye-in" + (bad ? " bad" : "")} placeholder={placeholder} value={value} autoComplete="off"
        onChange={(e) => { onChange(e.target.value); setOpen(true); setAct(-1); }}
        onFocus={() => setOpen(true)} onKeyDown={onKey}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
      />
      {open && items.length > 0 && (
        <ul className="ye-sg" role="listbox">
          {items.map((a, i) => (
            <li key={a.code} role="option" aria-selected={i === act} className={i === act ? "on" : ""} onMouseDown={(e) => { e.preventDefault(); pick(a); }}>
              <b className="mono">{a.code}</b> {a.name}<small>{a.sub}</small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function JournalEntry({ accounts: allAccounts, subs = {}, tax = null, onBack }) {
  const accounts = useMemo(() => allAccounts.filter((a) => !a.hidden), [allAccounts]); // 「使用しない」科目は候補に出さない
  const [date, setDate] = useState(today());
  const [desc, setDesc] = useState("");
  const [rows, setRows] = useState([blank()]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState([]); // この画面で登録した仕訳（新しい順）
  const firstRef = useRef(null);

  // 入力文字 → 勘定科目（コード／名前の完全一致 → 前方一致 → 部分一致で1件だけ）
  const resolve = useMemo(() => (text) => {
    const t = norm(text);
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

  const taxOn = !!tax && (tax.mode === "standard" || tax.mode === "simple");
  const excluded = taxOn && tax.method === "excluded";
  const taxAcct = (code) => allAccounts.find((a) => a.code === code);
  const lines = [];
  const taxInfo = {}; // `${行}:${side}` → 税額の表示用
  const problems = [];
  rows.forEach((r, i) => {
    for (const [side, nk, ak, sk, tk] of [["debit", "dName", "dAmt", "dSub", "dTax"], ["credit", "cName", "cAmt", "cSub", "cTax"]]) {
      const amount = Number(r[ak]) || 0;
      if (!amount && !r[nk].trim()) continue;
      const a = resolve(r[nk]);
      if (!a) { problems.push(`${i + 1}行目の${side === "debit" ? "借方" : "貸方"}の勘定科目を確認してください`); continue; }
      if (!amount) { problems.push(`${i + 1}行目の${side === "debit" ? "借方" : "貸方"}の金額を入れてください`); continue; }
      const sub = (subs[a.code] || []).some((x) => x.name === r[sk]) ? r[sk] : ""; // 補助科目は登録済みのものだけ
      const base = { side, accountCode: a.code, accountName: a.name, ...(sub ? { subAccount: sub } : {}) };
      const cat = taxOn ? (r[tk] && TAX_OPTS[side].includes(r[tk]) ? r[tk] : defaultCat(a, side)) : "OUT";
      const t = taxOf(amount, cat);
      taxInfo[`${i}:${side}`] = { cat, t };
      if (cat !== "OUT") {
        const rate = TAXC[cat].r;
        const meta = { taxCat: cat, taxRate: rate, taxAmount: t };
        // 税抜経理：税額を 仮払消費税（本則の仕入）／仮受消費税（売上）に分ける。簡易課税は売上だけ分ける
        const split = excluded && t > 0 && (side === "credit" || tax.mode === "standard");
        if (split) {
          const tc = side === "debit" ? "106" : "206";
          lines.push({ ...base, amount: amount - t, ...meta, taxSplit: true });
          lines.push({ side, accountCode: tc, accountName: taxAcct(tc)?.name || (tc === "106" ? "仮払消費税" : "仮受消費税"), amount: t, taxLine: true });
          continue;
        }
        lines.push({ ...base, amount, ...meta });
        continue;
      }
      lines.push({ ...base, amount });
    }
  });
  const finalLines = lines;
  const debit = lines.filter((l) => l.side === "debit").reduce((s, l) => s + l.amount, 0);
  const credit = lines.filter((l) => l.side === "credit").reduce((s, l) => s + l.amount, 0);
  const balanced = debit === credit && debit > 0 && problems.length === 0;

  async function save() {
    setErr("");
    if (problems.length) { setErr(problems[0]); return; }
    if (!balanced) { setErr("借方と貸方の合計が一致していません。"); return; }
    setBusy(true);
    const j = await withPastAck((ack) => fetch("/api/accounting/journal", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ date, description: desc, lines: finalLines, ...(ack ? { ackPast: true } : {}) }) }).then((r) => r.json()));
    setBusy(false);
    if (j.cancelled) return;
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
    <AcctInput
      accounts={accounts} inputRef={i === 0 && key === "dName" ? firstRef : undefined} placeholder={ph}
      value={rows[i][key]} bad={!!rows[i][key].trim() && !resolve(rows[i][key])}
      onChange={(v) => set(i, { [key]: v, [key === "dName" ? "dTax" : "cTax"]: null })}
      onPick={(a) => set(i, { [key]: label(a), [key === "dName" ? "dTax" : "cTax"]: null })}
    />
  );
  const taxSelect = (i, side, nk, tk) => {
    if (!taxOn || !resolve(rows[i][nk])) return null;
    const info = taxInfo[`${i}:${side}`];
    return (
      <div className="ye-tax">
        <select className="ye-in" value={info?.cat || "OUT"} onChange={(e) => set(i, { [tk]: e.target.value })} aria-label="税区分">
          {TAX_OPTS[side].map((c) => <option key={c} value={c}>{TAXC[c].l}</option>)}
        </select>
        {info && info.t > 0 && <small>消費税 {nf(info.t)}{excluded && (side === "credit" || tax.mode === "standard") ? `（${side === "debit" ? "仮払" : "仮受"}消費税に振分）` : "（税込）"}</small>}
      </div>
    );
  };

  return (
    <div className="yz">
      <div className="yz-title">仕訳入力</div>

      <div className="ye-head">
        <label className="yz-sel"><span>日付</span><input className="ye-in" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="yz-sel"><span>伝票No</span><input className="ye-in" value="自動" disabled style={{ width: 64 }} /></label>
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
              {taxSelect(i, "debit", "dName", "dTax")}
            </div>
            <div className="ye-side">
              {acctInput(i, "cName", "貸方の科目（コード・名前）")}
              <input className="ye-in num" inputMode="numeric" placeholder="金額" value={r.cAmt ? nf(r.cAmt) : ""} onChange={(e) => onAmt(i, "c", e.target.value.replace(/,/g, ""))} />
              {subSelect(i, "cName", "cSub")}
              {taxSelect(i, "credit", "cName", "cTax")}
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
