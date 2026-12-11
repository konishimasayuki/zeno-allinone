import TaxSummary from "./TaxSummary.jsx";
import { useEffect, useState } from "react";
import { useAuth } from "../../core/auth/AuthContext.jsx";
import { loadProfile } from "../../shared/print/PrintDoc.jsx";
import AccountLedger from "./AccountLedger.jsx";
import DiaryBook from "./DiaryBook.jsx";
import JournalEntry from "./JournalEntry.jsx";
import MonthlyTrend from "./MonthlyTrend.jsx";
import { startMonthOf } from "./fy.js";
import TrialBalance from "./TrialBalance.jsx";

const ACCENT = "#0B6E52";
let CACHE = null; // 直前に読んだデータ（画面を行き来しても、まず即表示する）

export default function Journal({ onBack }) {
  const { user } = useAuth();
  const [tab, setTab] = useState(() => { try { return localStorage.getItem("zeno:journalTab") || "diary"; } catch { return "diary"; } });
  useEffect(() => { try { localStorage.setItem("zeno:journalTab", tab); } catch {} }, [tab]); // diary(仕訳日記帳) | ledger(勘定科目明細) | trial(試算表) | trend(月次推移表)
  const [nav, setNav] = useState({}); // 画面間ジャンプの指定：{ code, fy, from, to, focus }
  const [nonce, setNonce] = useState(0);
  const [startMonth, setStartMonth] = useState(1);
  const [fiscalSet, setFiscalSet] = useState(true);
  const [firstFy, setFirstFy] = useState(null); // 第1期の期首の年（期の表示用）
  const [tax, setTax] = useState(null); // 消費税設定 { mode, method, simpleType }
  const [subs, setSubs] = useState({}); // 補助科目 { 科目コード: [{id,name}] }
  const go = (t, patch = {}) => { setNav(patch); setNonce((n) => n + 1); setTab(t); };
  const [journals, setJournals] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const J = (url) => fetch(url, { credentials: "include" }).then((r) => r.json()).catch(() => ({}));
  // 5つのAPIとプロフィールを同時に取りに行く（順番に待たない）
  async function fetchAll() {
    const [jr, ac, pd, tx, sb, prof] = await Promise.all([
      J("/api/accounting/journal"), J("/api/accounting/accounts"), J("/api/accounting/period"), J("/api/accounting/tax"), J("/api/accounting/subaccounts"), loadProfile(),
    ]);
    return { journals: jr.ok ? jr.data : [], accounts: ac.ok ? ac.data : [], subs: sb.ok ? sb.data : {}, tax: tx.ok ? tx.data.tax : null, firstFy: pd.ok ? pd.data.firstFy : null, prof };
  }
  function apply(d) {
    setStartMonth(startMonthOf(d.prof)); setFiscalSet(!!parseInt(d.prof?.fiscalMonth, 10));
    setJournals(d.journals); setAccounts(d.accounts); setSubs(d.subs); setTax(d.tax); setFirstFy(d.firstFy);
  }
  async function init() {
    // 前に開いたときのデータがあれば先に表示し、裏で最新に更新する（待たされない）
    if (CACHE && CACHE.user === user.company) { apply(CACHE.d); setLoading(false); } else setLoading(true);
    let d = await fetchAll();
    // 勘定科目が無ければ初期化。デモは仕訳もseed（このときだけ取り直す）
    let seeded = false;
    if (d.accounts.length === 0) { await fetch("/api/accounting/accounts", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ seed: true }) }); seeded = true; }
    if (d.journals.length === 0 && user.company === "TEST") { await fetch("/api/accounting/journal/seed", { method: "POST", credentials: "include" }); seeded = true; }
    if (seeded) d = await fetchAll();
    CACHE = { user: user.company, d };
    apply(d); setLoading(false);
  }
  // 画面を切り替えずにデータだけ読み直す（修正・削除のあと。選んでいる期間や科目を保つ）
  async function refresh() { const d = await fetchAll(); CACHE = { user: user.company, d }; setJournals(d.journals); setAccounts(d.accounts); setSubs(d.subs); }
  useEffect(() => { init(); }, []);

  if (creating) return <JournalEntry accounts={accounts} subs={subs} tax={tax} onBack={() => { setCreating(false); init(); }} />;

  return (
    <div className="page ledger">
      <div className="ledger-top acct-top">
        <button className="back-btn" onClick={onBack}>← 会計管理</button>
        <h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>仕訳日記帳・試算表</h2>
        <span id="acct-print-slot" className="acct-print-slot" />
        <button className="btn-primary sm" style={{ background: ACCENT }} onClick={() => setCreating(true)}>＋ 仕訳を入力</button>
      </div>

      {!loading && !fiscalSet && <p className="login-err" style={{ margin: "0 0 10px" }}>決算月が未設定のため、12月決算（1月〜12月）として表示しています。設定 → 会社情報で決算月を入れると、期首・期末がその月に変わります。</p>}

      {!loading && fiscalSet && firstFy === null && <p className="login-err" style={{ margin: "0 0 10px" }}>今が第何期かが未設定です。会計設定 → 会計期間で入れると、期の表示に「第◯期」が付きます。</p>}

      <div className="tabs">
        {[["diary", "仕訳日記帳"], ["ledger", "勘定科目明細"], ["trial", "試算表"], ["trend", "月次推移表"], ["tax", "消費税集計"]].map(([k, l]) => (
          <button key={k} className={"tab" + (tab === k ? " on" : "")} onClick={() => go(k)} style={tab === k ? { background: ACCENT, borderColor: ACCENT } : undefined}>{l}</button>
        ))}
      </div>

      {loading ? <p className="muted">読み込み中…</p> : tab === "diary" ? (
        <DiaryBook key={nonce} firstFy={firstFy} journals={journals} accounts={accounts} startMonth={startMonth} init={nav} onChanged={refresh} go={go} />
      ) : tab === "ledger" ? (
        <AccountLedger key={nonce} firstFy={firstFy} journals={journals} accounts={accounts} startMonth={startMonth} init={nav} go={go} onChanged={refresh} />
      ) : tab === "tax" ? (
        <TaxSummary key={nonce} firstFy={firstFy} journals={journals} startMonth={startMonth} tax={tax} onTaxSaved={init} />
      ) : tab === "trend" ? (
        <MonthlyTrend key={nonce} firstFy={firstFy} journals={journals} accounts={accounts} startMonth={startMonth} go={go} />
      ) : (
        <TrialBalance key={nonce} firstFy={firstFy} onOpen={(code, o) => go("ledger", { code, ...o })} />
      )}
    </div>
  );
}
