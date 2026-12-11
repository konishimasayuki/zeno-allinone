import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../core/auth/AuthContext.jsx";

const ACCENT = "#0B6E52";
const yen = (n) => "¥" + (Number(n) || 0).toLocaleString();
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const CLS = { 照合済み: "active", 確認: "partial", 未照合: "overdue" };
const iso = (s) => { const m = /^(\d{4})[\/\-.年](\d{1,2})[\/\-.月](\d{1,2})/.exec(String(s).trim()); return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : ""; };

// 明細CSV（日付・摘要・入金・出金 の列名で判別。銀行ごとの列名の違いにある程度対応）
function parseStatement(text) {
  const rows = []; let row = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === ",") { row.push(cur); cur = ""; } else if (c === "\n") { row.push(cur.replace(/\r$/, "")); rows.push(row); row = []; cur = ""; } else cur += c; }
  if (cur || row.length) { row.push(cur.replace(/\r$/, "")); rows.push(row); }
  const hi = rows.findIndex((r) => r.some((v) => /日付|取扱日|年月日|日$/.test(v)) && r.some((v) => /入金|お預かり|預入/.test(v)));
  if (hi < 0) return [];
  const H = rows[hi], f = (re) => H.findIndex((v) => re.test(v));
  const di = f(/日付|取扱日|年月日|^日$/), ei = f(/摘要|内容|お取引|取引内容|備考/), ii = f(/入金|お預かり|預入/), oi = f(/出金|お支払|払戻/);
  return rows.slice(hi + 1).map((r) => ({ date: iso(r[di]), desc: r[ei] || "", in: r[ii] || 0, out: r[oi] || 0 })).filter((r) => r.date);
}

export default function Bank() {
  const { user } = useAuth();
  const [d, setD] = useState(null);
  const [acc, setAcc] = useState("all");
  const [msg, setMsg] = useState("");
  const fileRef = useRef(null);

  async function load() {
    let j = await call("/api/accounting/bank", "GET");
    if (user.company === "TEST" && j.ok && !j.data.list.length) {
      await fetch("/api/quote/seed", { method: "POST", credentials: "include" });
      await fetch("/api/accounting/expenses/seed", { method: "POST", credentials: "include" });
      await call("/api/accounting/bank/seed", "POST");
      j = await call("/api/accounting/bank", "GET");
    }
    setD(j.ok ? j.data : null);
  }
  useEffect(() => { load(); }, []);

  async function upload(file) {
    if (!file) return;
    const buf = await file.arrayBuffer();
    let text = new TextDecoder("utf-8").decode(buf);
    if (text.includes("�")) text = new TextDecoder("shift_jis").decode(buf);
    const rows = parseStatement(text.replace(/^﻿/, ""));
    if (!rows.length) return setMsg("明細を読み取れませんでした。「日付・摘要・入金・出金」の列があるCSVを選んでください。");
    const target = acc === "all" ? d.accounts[0].id : acc;
    const j = await call("/api/accounting/bank", "POST", { account: target, rows });
    setMsg(j.ok ? `${j.data.created}件を取り込みました（重複 ${j.data.dup}件はスキップ）。取り込み先：${d.accounts.find((a) => a.id === target).name}` : "取り込めませんでした。");
    load();
  }
  async function act(t, action) { await call(`/api/accounting/bank/${t.id}`, "POST", { action }); load(); }
  async function confirmAll() {
    const c = d.list.filter((t) => t.status === "確認" && t.ref);
    if (!c.length || !confirm(`候補のある ${c.length} 件をすべて確定しますか？（請求書は入金済みに、経費は精算済みになります）`)) return;
    for (const t of c) await call(`/api/accounting/bank/${t.id}`, "POST", { action: "confirm" });
    load();
  }

  if (!d) return <div className="page"><p className="muted">読み込み中…</p></div>;
  const list = d.list.filter((t) => acc === "all" || t.account === acc);
  return (
    <div className="page ledger">
      <div className="ledger-top"><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>口座の入出金・照合</h2>
        <input ref={fileRef} type="file" accept=".csv" hidden onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
        <button className="btn-ghost sm" onClick={() => fileRef.current?.click()}>明細を取り込む</button>
        <button className="btn-primary sm" style={{ background: ACCENT }} onClick={confirmAll}>照合を確定</button></div>
      <div className="sl-kpis">
        <div className="sl-kpi"><span>預金残高合計（取込分）</span><b>{yen(d.sum.balance)}</b><i>{d.sum.accountCount}口座</i></div>
        <div className="sl-kpi"><span>未照合の明細</span><b>{d.sum.unmatched}件</b><i>確認待ち {d.sum.toConfirm}件</i></div>
        <div className="sl-kpi"><span>自動照合率</span><b>{d.sum.rate}%</b></div>
        <div className="sl-kpi"><span>カード利用（今月）</span><b>{yen(d.sum.card)}</b></div>
      </div>
      <div className="tabs">{[{ id: "all", name: "すべての口座" }, ...d.accounts].map((a) => <button key={a.id} className={"tab" + (acc === a.id ? " on" : "")} onClick={() => setAcc(a.id)}>{a.name}</button>)}</div>
      {msg && <p className="sl-msg">{msg}</p>}
      <div className="sl-card"><h4>入出金の明細</h4>
        <div className="sl-scroll"><table className="sl-tbl" style={{ cursor: "default" }}>
          <thead><tr><th>日付</th><th>口座</th><th>摘要</th><th className="num">入金</th><th className="num">出金</th><th>照合候補</th><th>状態</th><th /></tr></thead>
          <tbody>{list.map((t) => (
            <tr key={t.id}><td>{t.date.slice(5).replace("-", "/")}</td><td>{t.accountName}</td><td>{t.desc}</td><td className="num">{t.in ? yen(t.in) : ""}</td><td className="num">{t.out ? yen(t.out) : ""}</td>
              <td>{t.ref?.label || "—"}</td><td><span className={"status st-" + CLS[t.status]}>{t.status}</span></td>
              <td>{t.status === "確認" && <button className="btn-ghost sm" onClick={() => act(t, "confirm")}>確定</button>}{t.status === "照合済み" && t.ref && <button className="btn-ghost sm" onClick={() => act(t, "unmatch")}>解除</button>}</td></tr>
          ))}{list.length === 0 && <tr><td colSpan={8} className="muted">明細がありません。</td></tr>}</tbody>
        </table></div>
        <p className="muted" style={{ fontSize: 11.5, marginTop: 8 }}>入金は未回収の請求書（残高と同額）、出金は承認済みの経費・資金繰りの支払予定と金額で照合します。振込名義はカナのため、金額が一致して名称で確かめられない場合は「確認」になります。確定すると、請求書は入金済み、経費は精算済みに反映されます。</p>
      </div>
    </div>
  );
}
