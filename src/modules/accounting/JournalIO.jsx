import { useEffect, useState } from "react";
import AccountSelect from "./AccountSelect.jsx";

const ACCENT = "#0B6E52";
const FORMATS = [["yayoi", "弥生会計（仕訳日記帳）"], ["mf", "マネーフォワード クラウド"], ["freee", "freee（振替伝票形式）"]];
const post = (url, body) => fetch(url, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());
const today = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);

// CSVを行・列に分解（引用符つきに対応）
function parseCsv(text) {
  const rows = []; let row = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n") { row.push(cur.replace(/\r$/, "")); rows.push(row); row = []; cur = ""; }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur.replace(/\r$/, "")); rows.push(row); }
  return rows.filter((r) => r.some((v) => v !== ""));
}
const iso = (s) => { const m = /^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/.exec(String(s).trim()); return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : ""; };
const amt = (v) => Math.round(Number(String(v).replace(/[,円¥\s]/g, "")) || 0);

// 形式を見分けて、仕訳の配列にそろえる
export function parseJournal(text) {
  const rows = parseCsv(text);
  if (!rows.length) return { format: "", entries: [] };
  const head = rows[0].join(",");
  const entries = [];
  if (head.includes("取引No")) { // マネーフォワード
    const H = rows[0], ix = (n) => H.indexOf(n);
    const m = new Map();
    for (const r of rows.slice(1)) {
      const no = r[ix("取引No")]; const e = m.get(no) || { date: iso(r[ix("取引日")]), description: r[ix("摘要")] || "", lines: [] };
      const d = r[ix("借方勘定科目")], c = r[ix("貸方勘定科目")];
      if (d) e.lines.push({ side: "debit", accountName: d, amount: amt(r[ix("借方金額(円)")]) });
      if (c) e.lines.push({ side: "credit", accountName: c, amount: amt(r[ix("貸方金額(円)")]) });
      m.set(no, e);
    }
    return { format: "マネーフォワード", entries: [...m.values()] };
  }
  if (head.includes("借方勘定科目") && head.includes("取引日")) { // freee
    const H = rows[0], ix = (n) => H.indexOf(n);
    for (const r of rows.slice(1)) entries.push({ date: iso(r[ix("取引日")]), description: r[ix("摘要")] || "", lines: [{ side: "debit", accountName: r[ix("借方勘定科目")], amount: amt(r[ix("借方金額")]) }, { side: "credit", accountName: r[ix("貸方勘定科目")], amount: amt(r[ix("貸方金額")]) }] });
    return { format: "freee", entries };
  }
  if (/^\d{4}$/.test(rows[0][0])) { // 弥生（見出しなし。2000=単一、2111/2110/2101=複合）
    let multi = null;
    for (const r of rows) {
      const flag = r[0], date = iso(r[3]), dA = r[4], dM = amt(r[8]), cA = r[10], cM = amt(r[14]), desc = r[16] || "";
      const lines = [];
      if (dA && dA !== "諸口") lines.push({ side: "debit", accountName: dA, amount: dM });
      if (cA && cA !== "諸口") lines.push({ side: "credit", accountName: cA, amount: cM });
      if (flag === "2000") { entries.push({ date, description: desc, lines }); continue; }
      if (flag === "2111") multi = { date, description: desc, lines: [] };
      if (multi) { multi.lines.push(...lines); if (flag === "2101") { entries.push(multi); multi = null; } }
    }
    return { format: "弥生会計", entries };
  }
  return { format: "", entries: [] };
}

export default function JournalIO() {
  const [fmt, setFmt] = useState("yayoi");
  const yr = today().slice(0, 4);
  const [from, setFrom] = useState(`${today().slice(5, 7) >= "04" ? yr : yr - 1}-04-01`);
  const [to, setTo] = useState(today());
  const [scope, setScope] = useState("all"); // all=全科目 / one=指定科目
  const [accounts, setAccounts] = useState([]);
  const [account, setAccount] = useState("");
  const [parsed, setParsed] = useState(null);
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/accounting/accounts", { credentials: "include" }).then((r) => r.json()).then((j) => {
      const list = j.ok ? j.data : [];
      setAccounts(list); setAccount((c) => c || list[0]?.code || "");
    }).catch(() => {});
  }, []);
  const exportUrl = `/api/accounting/journal/export?format=${fmt}&from=${from}&to=${to}${scope === "one" && account ? `&account=${encodeURIComponent(account)}` : ""}`;

  async function readFile(file) {
    if (!file) return;
    setMsg(""); setName(file.name);
    const buf = await file.arrayBuffer();
    let text = new TextDecoder("utf-8", { fatal: false }).decode(buf);
    if (text.includes("�")) text = new TextDecoder("shift_jis").decode(buf); // 弥生・MFはShift_JIS
    text = text.replace(/^﻿/, "");
    const p = parseJournal(text);
    setParsed(p);
    if (!p.entries.length) setMsg("仕訳を読み取れませんでした。弥生・MF・freeeの形式か確認してください。");
  }
  async function run(createMissing, ackPast = false) {
    setBusy(true);
    const j = await post("/api/accounting/journal/import", { entries: parsed.entries, createMissing, ...(ackPast ? { ackPast: true } : {}) });
    setBusy(false);
    if (j.ok) { setMsg(`${j.data.created}件を取り込みました。${j.data.newAccounts.length ? `新しい勘定科目：${j.data.newAccounts.join("、")}` : ""}`); setParsed(null); }
    else if (j.error === "past_period") { if (confirm(`⚠ 警告\n${j.message}`)) run(createMissing, true); }
    else if (j.error === "missing_accounts") { if (confirm(`未登録の勘定科目があります：\n${j.missing.join("、")}\n\n新しい科目として登録して取り込みますか？`)) run(true, ackPast); }
    else setMsg("取り込めませんでした。" + (j.detail ? "\n" + j.detail.join("\n") : ""));
  }

  return (
    <div className="page ledger">
      <div className="ledger-top"><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>仕訳インポート・エクスポート</h2></div>
      <div className="sl-grid2">
        <div className="sl-card"><h4>仕訳を出力する</h4>
          <div className="sl-mform">
            <label><span>形式</span><select value={fmt} onChange={(e) => setFmt(e.target.value)}>{FORMATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label><span>期間（開始）</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
            <label><span>期間（終了）</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
            <label><span>出力する科目</span>
              <select value={scope} onChange={(e) => setScope(e.target.value)}><option value="all">全科目</option><option value="one">指定した科目</option></select>
            </label>
            {scope === "one" && <label><span>勘定科目</span><AccountSelect accounts={accounts} value={account} onChange={setAccount} /></label>}
            <div className="sl-row-end"><a className="btn-primary sm" style={{ background: ACCENT, textDecoration: "none" }} href={exportUrl}>CSVをダウンロード</a></div>
          </div>
          <p className="muted" style={{ fontSize: 11.5, marginTop: 8 }}>「指定した科目」は、その科目を使った仕訳を1件まるごと出力します（相手科目も含むので、取り込んでも貸借が合います）。弥生・マネーフォワードはShift_JIS、freeeはUTF-8で出力します。複数行の仕訳は借方・貸方の組に分けて出力します。税区分は「対象外」で出るため、取り込み後に会計ソフト側で調整してください。まず数件で試してから全件を取り込むことをおすすめします。</p>
        </div>
        <div className="sl-card"><h4>他の会計ソフトの仕訳を取り込む</h4>
          <p className="muted" style={{ fontSize: 12.5 }}>弥生会計・マネーフォワード・freeeのCSVを選ぶと、形式を自動で判別します。</p>
          <input type="file" accept=".csv,text/csv" onChange={(e) => { readFile(e.target.files?.[0]); e.target.value = ""; }} />
          {parsed && parsed.entries.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <p className="sl-msg">{name}：{parsed.format}形式の仕訳 {parsed.entries.length} 件を読み取りました。</p>
              {parsed.entries.slice(0, 4).map((e, i) => <p key={i} className="sl-li">{e.date} {e.description}　{e.lines.map((l) => `${l.side === "debit" ? "借" : "貸"}${l.accountName} ${l.amount.toLocaleString()}`).join(" ／ ")}</p>)}
              <div className="sl-row-end"><button className="btn-primary sm" style={{ background: ACCENT }} disabled={busy} onClick={() => run(false)}>{busy ? "取り込み中…" : "取り込む"}</button></div>
            </div>
          )}
          {msg && <p className="sl-msg" style={{ whiteSpace: "pre-wrap" }}>{msg}</p>}
        </div>
      </div>
    </div>
  );
}
