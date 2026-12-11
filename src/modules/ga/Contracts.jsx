import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../core/auth/AuthContext.jsx";

const ACCENT = "#2A6F8E";
const yen = (n) => "¥" + (Number(n) || 0).toLocaleString();
const TYPES = ["業務委託","NDA","賃貸借","保守","代理店","請負","リース","顧問","ライセンス","その他"];
const STATUS_CLASS = { "下書き":"draft", "送信済":"partial", "先方署名済":"prospect", "締結済":"active", "却下":"low", "期限切れ":"dormant" };
const LABEL = { 送信済: "署名待ち（相手先）", 先方署名済: "署名待ち（当社）" };
const lab = (s) => LABEL[s] || s;
const today = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
const daysTo = (d) => (d ? Math.round((new Date(d + "T00:00:00Z") - new Date(today() + "T00:00:00Z")) / 86400000) : null);
const needRenew = (c) => c.status === "締結済" && c.endDate && daysTo(c.endDate) !== null && daysTo(c.endDate) <= 60;
// 請負契約の印紙税（概算・第2号文書）。電子契約は印紙が不要
const stamp = (c) => (c.type !== "請負" || !c.amount ? 0 : c.amount <= 1000000 ? 200 : c.amount <= 2000000 ? 400 : c.amount <= 3000000 ? 1000 : c.amount <= 5000000 ? 2000 : 10000);
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const EMPTY = { title:"", type:"業務委託", counterparty:"", counterpartyEmail:"", startDate:"", endDate:"", autoRenew:false, amount:0, note:"", body:"" };

export default function Contracts({ onBack }) {
  const { user } = useAuth();
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("すべて");
  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);

  async function fetchList() {
    const r = await fetch("/api/ga/contracts", { credentials: "include" });
    const j = await r.json();
    return j.ok ? j.data : [];
  }
  async function init() {
    setLoading(true);
    let data = await fetchList();
    if (data.length === 0 && user.company === "TEST") {
      await fetch("/api/ga/contracts/seed", { method: "POST", credentials: "include" });
      data = await fetchList();
    }
    setList(data); setLoading(false);
  }
  useEffect(() => { init(); }, []);
  async function reload() { setList(await fetchList()); }

  const tabs = ["すべて", "署名待ち", "締結済み", "更新の確認", "下書き", "却下", "テンプレート"];
  const filtered = useMemo(() => {
    if (tab === "署名待ち") return list.filter((c) => ["送信済", "先方署名済"].includes(c.status));
    if (tab === "締結済み") return list.filter((c) => c.status === "締結済");
    if (tab === "更新の確認") return list.filter(needRenew);
    if (tab === "すべて" || tab === "テンプレート") return list;
    return list.filter((c) => c.status === tab);
  }, [list, tab]);
  const ym = today().slice(0, 7);
  const kpi = useMemo(() => ({
    waiting: list.filter((c) => ["送信済", "先方署名済"].includes(c.status)).length,
    monthSigned: list.filter((c) => c.status === "締結済" && c.signedAt && new Date(c.signedAt + 9 * 3600000).toISOString().slice(0, 7) === ym),
    renew: list.filter(needRenew).length,
  }), [list]);
  const [tpls, setTpls] = useState([]);
  useEffect(() => { call("/api/ga/contracts/templates", "GET").then((j) => j.ok && setTpls(j.data)); }, []);
  const stampSaved = kpi.monthSigned.reduce((a, c) => a + stamp(c), 0);

  if (creating) return <ContractEditor onBack={() => { setCreating(false); reload(); }} />;
  if (openId) return <ContractDetail id={openId} onBack={() => { setOpenId(null); reload(); }} />;

  return (
    <div className="page ledger">
      <div className="ledger-top">
        <h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>電子契約</h2>
        <button className="btn-primary sm" style={{ background: ACCENT }} onClick={() => setCreating(true)}>契約書を送る</button>
      </div>

      {loading ? <p className="muted">読み込み中…</p> : (
        <>
          <div className="sl-kpis">
            <div className={"sl-kpi" + (kpi.waiting ? " overdue" : "")}><span>署名待ち</span><b>{kpi.waiting}件</b></div>
            <div className="sl-kpi"><span>今月の締結</span><b>{kpi.monthSigned.length}件</b><i>印紙税の削減 {yen(stampSaved)}（請負・概算）</i></div>
            <div className={"sl-kpi" + (kpi.renew ? " overdue" : "")}><span>期限が近い契約</span><b>{kpi.renew}件</b><i>更新の確認（60日以内）</i></div>
            <div className="sl-kpi"><span>テンプレート</span><b>{tpls.length}種類</b></div>
          </div>
          <div className="tabs">
            {tabs.map((t) => (
              <button key={t} className={"tab" + (tab === t ? " on" : "")} onClick={() => setTab(t)}
                style={tab === t ? { background: ACCENT, borderColor: ACCENT } : undefined}>{t}</button>
            ))}
          </div>
          <div className="sl-grid2" style={{ gridTemplateColumns: "minmax(0,2.4fr) minmax(0,1fr)" }}>
            {tab === "テンプレート" ? (
              <div className="sl-card"><div className="sl-card-h"><h4>契約書テンプレート</h4><button className="btn-ghost sm" onClick={async () => { const name = prompt("テンプレート名"); if (!name) return; const body = prompt("本文（{{相手先}} {{開始日}} {{終了日}} {{金額}} {{会社}} が使えます）"); if (!body) return; await call("/api/ga/contracts/templates", "POST", { name, body, type: "その他" }); setTpls((await call("/api/ga/contracts/templates", "GET")).data); }}>テンプレートを登録</button></div>
                {tpls.map((t) => <p key={t.id} className="sl-li"><b>{t.name}</b>　<span className="muted">{t.type}{t.builtin ? "・標準" : ""}</span></p>)}</div>
            ) : (
              <div className="sl-card"><h4>契約の一覧</h4><div className="sl-scroll" style={{ maxHeight: 520 }}><table className="sl-tbl">
                <thead><tr><th>契約書</th><th>相手先</th><th>送信日</th><th>期限</th><th>状態</th></tr></thead>
                <tbody>{filtered.map((c) => { const d = daysTo(c.endDate); return (
                  <tr key={c.id} onClick={() => setOpenId(c.id)}><td><b>{c.title}</b><br /><span className="muted" style={{ fontSize: 11 }}>{c.code}・{c.type}</span></td><td>{c.counterparty || "—"}</td>
                    <td>{c.createdAt ? new Date(c.createdAt + 9 * 3600000).toISOString().slice(5, 10).replace("-", "/") : "—"}</td>
                    <td>{c.endDate ? c.endDate.slice(2).replaceAll("-", "/") : "—"}{needRenew(c) && <span className="status st-overdue" style={{ marginLeft: 4 }}>{d < 0 ? "期限超過" : `あと${d}日`}</span>}</td>
                    <td><span className={"status st-" + (STATUS_CLASS[c.status] || "prospect")}>{lab(c.status)}</span></td></tr>); })}
                  {filtered.length === 0 && <tr><td colSpan={5} className="muted">該当する契約がありません。</td></tr>}</tbody></table></div></div>
            )}
            <div className="sl-card"><h4>署名の流れ</h4>
              {["当社が作成・送信", "相手先がメールのリンクから確認・署名", "当社が署名して締結", "締結した契約書を自動で保管（控え）"].map((t, i) => <p key={i} className="sl-li" style={{ display: "flex", gap: 8, fontSize: 13 }}><b style={{ background: "#16202e", color: "#fff", borderRadius: "50%", width: 20, height: 20, textAlign: "center", fontSize: 11, lineHeight: "20px", flexShrink: 0 }}>{i + 1}</b>{t}</p>)}
              <p className="muted" style={{ fontSize: 11.5 }}>相手先は、署名リンクを開いて氏名を入れて同意するだけで署名できます（署名者・日時・IP・文書のハッシュを記録）。リンクの送信は「メールで送る」から行います。</p></div>
          </div>
        </>
      )}
    </div>
  );
}

function ContractEditor({ onBack }) {
  const [f, setF] = useState({ ...EMPTY });
  const [busy, setBusy] = useState(false);
  const [tpls, setTpls] = useState([]);
  const [company, setCompany] = useState("当社");
  useEffect(() => { call("/api/ga/contracts/templates", "GET").then((j) => j.ok && setTpls(j.data)); call("/api/core/profile", "GET").then((j) => j?.data?.companyName && setCompany(j.data.companyName)); }, []);
  function set(k, v) { setF((p) => ({ ...p, [k]: v })); }
  function fill(t) {
    const body = t.body.replaceAll("{{会社}}", company).replaceAll("{{相手先}}", f.counterparty || "（相手先）").replaceAll("{{開始日}}", f.startDate || "（開始日）").replaceAll("{{終了日}}", f.endDate || "（終了日）").replaceAll("{{金額}}", f.amount ? yen(f.amount) : "（金額）");
    setF((p) => ({ ...p, title: p.title || t.name, type: TYPES.includes(t.type) ? t.type : p.type, body }));
  }
  async function save() {
    setBusy(true);
    await fetch("/api/ga/contracts", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify(f) });
    setBusy(false); onBack();
  }
  return (
    <div className="page ledger">
      <div className="ledger-top"><button className="back-btn" onClick={onBack}>← 一覧</button><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>契約を作成</h2></div>
      <div className="tabs">{tpls.map((t) => <button key={t.id} className="tab" onClick={() => fill(t)}>{t.name}</button>)}</div>
      <p className="muted" style={{ fontSize: 12 }}>テンプレートを押すと、本文に相手先・期間・金額が差し込まれます（先に下の欄を入力してください）。</p>
      <div className="form2">
        <label className="fld wide-col"><span>契約タイトル</span><input value={f.title} onChange={(e) => set("title", e.target.value)} /></label>
        <label className="fld"><span>種別</span><select value={f.type} onChange={(e) => set("type", e.target.value)}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label className="fld"><span>契約金額</span><input inputMode="numeric" value={f.amount} onChange={(e) => set("amount", Number(e.target.value.replace(/[^0-9]/g, "")) || 0)} /></label>
        <label className="fld"><span>相手先</span><input value={f.counterparty} onChange={(e) => set("counterparty", e.target.value)} /></label>
        <label className="fld"><span>相手先メール</span><input value={f.counterpartyEmail} onChange={(e) => set("counterpartyEmail", e.target.value)} inputMode="email" /></label>
        <label className="fld"><span>開始日</span><input type="date" value={f.startDate} onChange={(e) => set("startDate", e.target.value)} /></label>
        <label className="fld"><span>終了日</span><input type="date" value={f.endDate} onChange={(e) => set("endDate", e.target.value)} /></label>
        <label className="chk-row" style={{ gridColumn: "1 / -1" }}><input type="checkbox" checked={f.autoRenew} onChange={(e) => set("autoRenew", e.target.checked)} /><span>自動更新あり</span></label>
        <label className="fld wide-col"><span>契約本文</span><textarea rows={5} value={f.body} onChange={(e) => set("body", e.target.value)} placeholder="契約条項を入力…" /></label>
      </div>
      <div className="st-actions">
        <button className="btn-primary" style={{ background: ACCENT }} disabled={busy || !f.title} onClick={save}>{busy ? "保存中…" : "下書きを保存"}</button>
      </div>
    </div>
  );
}

function ContractDetail({ id, onBack }) {
  const [c, setC] = useState(null);
  const [busy, setBusy] = useState(false);
  async function load() {
    const r = await fetch(`/api/ga/contracts/${id}`, { credentials: "include" });
    const j = await r.json();
    if (j.ok) setC(j.data);
  }
  useEffect(() => { load(); }, []);
  if (!c) return <div className="page"><p className="muted">読み込み中…</p></div>;

  async function transition(status, ok) {
    if (ok && !confirm(ok)) return;
    setBusy(true);
    await fetch(`/api/ga/contracts/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ status }) });
    setBusy(false); load();
  }
  async function remove() {
    if (!confirm("この契約を削除しますか？")) return;
    setBusy(true);
    await fetch(`/api/ga/contracts/${id}`, { method: "DELETE", credentials: "include" });
    setBusy(false); onBack();
  }

  return (
    <div className="page ledger">
      <div className="ledger-top">
        <button className="back-btn" onClick={onBack}>← 一覧</button>
        <h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>{c.code}</h2>
        <span className={"status st-" + (STATUS_CLASS[c.status] || "prospect")} style={{ marginLeft: "auto" }}>{lab(c.status)}</span>
      </div>

      <div className="payslip">
        <h3 style={{ margin: "0 0 6px" }}>{c.title}</h3>
        <div className="cust-sub" style={{ marginBottom: 12 }}>{c.type}／{c.counterparty}{c.amount ? `　${yen(c.amount)}` : ""}</div>
        <div className="ps-row"><span>相手先</span><span>{c.counterparty || "—"}</span></div>
        <div className="ps-row"><span>相手先メール</span><span>{c.counterpartyEmail || "—"}</span></div>
        <div className="ps-row"><span>契約期間</span><span>{c.startDate || "—"} 〜 {c.endDate || "—"}</span></div>
        <div className="ps-row"><span>自動更新</span><span>{c.autoRenew ? "あり" : "なし"}</span></div>
        {c.body && <div style={{ marginTop: 12 }}><div className="pb-label">契約本文</div><div className="contract-body">{c.body}</div></div>}
      </div>

      {c.signToken && ["送信済", "先方署名済", "締結済"].includes(c.status) && (() => {
        const url = `${window.location.origin}/s/${c.signToken}`;
        return (
          <div className="sl-card"><h4>署名リンク（相手先用）</h4>
            <p style={{ fontSize: 12.5, wordBreak: "break-all", margin: "0 0 8px" }}>{url}</p>
            <button className="btn-ghost sm" onClick={() => { navigator.clipboard?.writeText(url); alert("リンクをコピーしました。"); }}>リンクをコピー</button>{" "}
            <a className="btn-ghost sm" style={{ textDecoration: "none" }} href={`mailto:${c.counterpartyEmail || ""}?subject=${encodeURIComponent(`【契約書のご確認・ご署名のお願い】${c.title}`)}&body=${encodeURIComponent(`${c.counterparty || ""} ご担当者様\n\n下記のリンクから契約書をご確認のうえ、ご署名をお願いいたします。\n${url}\n`)}`}>メールで送る</a>
            <div style={{ marginTop: 10, fontSize: 12.5 }}>
              <p className="sl-li">文書のハッシュ（SHA-256）：<span style={{ fontFamily: "monospace", wordBreak: "break-all" }}>{c.docHash}</span></p>
              {c.signatures?.them && <p className="sl-li">先方の署名：{c.signatures.them.name}　{new Date(c.signatures.them.at).toLocaleString("ja-JP")}　IP {c.signatures.them.ip || "—"}</p>}
              {c.signatures?.us && <p className="sl-li">当社の署名：{c.signatures.us.by}　{new Date(c.signatures.us.at).toLocaleString("ja-JP")}</p>}
            </div></div>
        );
      })()}
      {c.history?.length > 0 && (
        <div className="exp-history">
          <div className="pb-label">締結の履歴</div>
          {c.history.map((h, i) => <div key={i} className="hist-row">{new Date(h.at).toLocaleDateString("ja-JP")} — {h.by} が{h.action}</div>)}
        </div>
      )}

      <div className="st-actions">
        {["下書き", "却下"].includes(c.status) && <button className="btn-ghost danger" disabled={busy} onClick={remove}>削除</button>}
        <span style={{ flex: 1 }} />
        {c.status === "下書き" && <button className="btn-primary" style={{ background: ACCENT }} disabled={busy} onClick={() => transition("送信済", "相手先へ契約書を送信します。よろしいですか？")}>先方へ送信</button>}
        {c.status === "先方署名済" && <>
          <button className="btn-ghost danger" disabled={busy} onClick={() => transition("却下", "却下として差し戻します。よろしいですか？")}>却下</button>
          <button className="btn-primary" style={{ background: "#0B6E52" }} disabled={busy} onClick={() => transition("締結済", "当社として署名し、締結します。よろしいですか？")}>当社が署名して締結する</button>
        </>}
        {c.status === "締結済" && <button className="btn-ghost" onClick={() => printCopy(c)}>締結済みの控えを印刷</button>}
        {c.status === "送信済" && <>
          <button className="btn-ghost danger" disabled={busy} onClick={() => transition("却下", "却下として差し戻します。よろしいですか？")}>却下</button>
          <button className="btn-primary" style={{ background: "#0B6E52" }} disabled={busy} onClick={() => transition("締結済", "相手先の署名を待たず、紙などで署名済みとして締結します。よろしいですか？")}>署名済みとして締結</button>
        </>}
        {c.status === "却下" && <button className="btn-primary" style={{ background: ACCENT }} disabled={busy} onClick={() => transition("下書き")}>下書きに戻す</button>}
        {c.status === "締結済" && <button className="btn-ghost" disabled={busy} onClick={() => transition("期限切れ", "期限切れにします。よろしいですか？")}>期限切れにする</button>}
      </div>
    </div>
  );
}

function printCopy(c) {
  const w = window.open("", "_blank");
  if (!w) return;
  const esc = (t) => String(t || "").replace(/[&<>]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[m]));
  w.document.write(`<html><head><meta charset="utf-8"><title>${esc(c.title)}</title><style>body{font-family:sans-serif;max-width:720px;margin:30px auto;line-height:1.8}pre{white-space:pre-wrap;font-family:inherit}.sig{border-top:1px solid #999;margin-top:24px;padding-top:8px;font-size:12px;color:#444}</style></head><body><h2>${esc(c.title)}</h2><pre>${esc(c.body)}</pre><div class="sig"><b>電子署名の記録</b><br>先方：${esc(c.signatures?.them?.name)}（${c.signatures?.them ? new Date(c.signatures.them.at).toLocaleString("ja-JP") : ""}、IP ${esc(c.signatures?.them?.ip)}）<br>当社：${esc(c.signatures?.us?.by)}（${c.signatures?.us ? new Date(c.signatures.us.at).toLocaleString("ja-JP") : ""}）<br>文書ハッシュ(SHA-256)：${esc(c.docHash)}</div></body></html>`);
  w.document.close(); w.focus(); w.print();
}
