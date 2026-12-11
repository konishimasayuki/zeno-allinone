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

export default function Journal({ onBack }) {
  const { user } = useAuth();
  const [tab, setTab] = useState("diary"); // diary(仕訳日記帳) | ledger(勘定科目明細) | trial(試算表) | trend(月次推移表)
  const [nav, setNav] = useState({}); // 画面間ジャンプの指定：{ code, fy, from, to, focus }
  const [nonce, setNonce] = useState(0);
  const [startMonth, setStartMonth] = useState(1);
  const go = (t, patch = {}) => { setNav(patch); setNonce((n) => n + 1); setTab(t); };
  const [journals, setJournals] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  async function fetchAll() {
    const [jr, ac] = await Promise.all([
      fetch("/api/accounting/journal", { credentials: "include" }).then((r) => r.json()),
      fetch("/api/accounting/accounts", { credentials: "include" }).then((r) => r.json()),
    ]);
    return { journals: jr.ok ? jr.data : [], accounts: ac.ok ? ac.data : [] };
  }
  async function init() {
    setLoading(true);
    let d = await fetchAll();
    // 勘定科目が無ければ初期化。デモは仕訳もseed
    if (d.accounts.length === 0) {
      await fetch("/api/accounting/accounts", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ seed: true }) });
    }
    if (d.journals.length === 0 && user.company === "TEST") {
      await fetch("/api/accounting/journal/seed", { method: "POST", credentials: "include" });
    }
    d = await fetchAll();
    setStartMonth(startMonthOf(await loadProfile()));
    setJournals(d.journals); setAccounts(d.accounts);
    setLoading(false);
  }
  useEffect(() => { init(); }, []);

  if (creating) return <JournalEntry accounts={accounts} onBack={() => { setCreating(false); init(); }} />;

  return (
    <div className="page ledger">
      <div className="ledger-top">
        <button className="back-btn" onClick={onBack}>← 会計管理</button>
        <h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>仕訳日記帳・試算表</h2>
        <button className="btn-primary sm" style={{ background: ACCENT }} onClick={() => setCreating(true)}>＋ 仕訳を入力</button>
      </div>

      <div className="tabs">
        {[["diary", "仕訳日記帳"], ["ledger", "勘定科目明細"], ["trial", "試算表"], ["trend", "月次推移表"]].map(([k, l]) => (
          <button key={k} className={"tab" + (tab === k ? " on" : "")} onClick={() => go(k)} style={tab === k ? { background: ACCENT, borderColor: ACCENT } : undefined}>{l}</button>
        ))}
      </div>

      {loading ? <p className="muted">読み込み中…</p> : tab === "diary" ? (
        <DiaryBook key={nonce} journals={journals} accounts={accounts} startMonth={startMonth} init={nav} onChanged={init} go={go} />
      ) : tab === "ledger" ? (
        <AccountLedger key={nonce} journals={journals} accounts={accounts} startMonth={startMonth} init={nav} go={go} />
      ) : tab === "trend" ? (
        <MonthlyTrend key={nonce} journals={journals} accounts={accounts} startMonth={startMonth} go={go} />
      ) : (
        <TrialBalance key={nonce} onOpen={(code, o) => go("ledger", { code, ...o })} />
      )}
    </div>
  );
}
