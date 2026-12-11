import { useEffect, useMemo, useState } from "react";
import PrintDoc, { yenP } from "../../shared/print/PrintDoc.jsx";
import { useAuth } from "../../core/auth/AuthContext.jsx";

const ACCENT = "#B23A48";
const yen = (n) => "¥" + (Number(n) || 0).toLocaleString();

function thisYm() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

const STEPS = [["close", "勤怠の締め"], ["calc", "計算"], ["approve", "確認・承認"], ["deliver", "明細の配信"], ["transfer", "振込・仕訳"]];
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());

export default function SalaryRun() {
  const { user } = useAuth();
  const [ym, setYm] = useState(thisYm());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [slip, setSlip] = useState(null);
  const [sub, setSub] = useState([]);
  const [bankOpen, setBankOpen] = useState(false);
  const [msg, setMsg] = useState("");

  async function load(m = ym) {
    const j = await call(`/api/payroll/salary?ym=${m}`, "GET");
    setData(j.ok && j.data.count ? j.data : null); setLoading(false);
  }
  useEffect(() => {
    (async () => {
      setLoading(true);
      if (user.company === "TEST") {
        const st = await call("/api/payroll/settings", "GET");
        if (st.ok && !st.data.length) { await fetch("/api/hr/employees/seed", { method: "POST", credentials: "include" }); }
        if (st.ok && st.data.length && st.data.every((r) => !r.setting)) await fetch("/api/payroll/settings/seed", { method: "POST", credentials: "include" });
        await fetch("/api/attendance/seed", { method: "POST", credentials: "include" });
      }
      await load();
      const sj = await call("/api/payroll/subsidy", "GET"); setSub(sj.ok ? sj.data.list.slice(0, 3) : []);
    })();
  }, []);
  useEffect(() => { if (!loading) load(ym); }, [ym]);

  const st = data?.status || {};
  const done = { close: !!st.closedAt, calc: !!st.calculatedAt, approve: !!st.approvedAt, deliver: !!st.deliveredAt, transfer: !!st.transferredAt };
  const cur = STEPS.findIndex(([k]) => !done[k]);

  async function act(action) {
    setBusy(true); setMsg("");
    const j = await call("/api/payroll/salary", "POST", { ym, action });
    setBusy(false);
    if (!j.ok) setMsg(j.error === "not_calculated" ? "先に計算してください。" : j.error === "not_approved" ? "先に承認してください。" : "処理できませんでした。");
    await load();
  }
  async function calc() { setBusy(true); await call("/api/payroll/salary", "POST", { ym }); setBusy(false); await load(); }
  async function furikomi() {
    const c = await call(`/api/payroll/salary/furikomi?ym=${ym}&check=1`, "GET");
    if (c.ok && (c.data.companyMissing || c.data.missing.length)) {
      setMsg(c.data.companyMissing ? "振込元（会社の口座）が未設定です。「振込元の設定」から登録してください。" : `口座情報が足りない社員がいます：${c.data.missing.slice(0, 5).map((m) => `${m.name}（${m.reason}）`).join("、")}${c.data.missing.length > 5 ? ` ほか${c.data.missing.length - 5}名` : ""}`);
      if (c.data.companyMissing) setBankOpen(true);
      return;
    }
    window.location.href = `/api/payroll/salary/furikomi?ym=${ym}`;
  }

  if (slip) return <Payslip slip={slip} onBack={() => setSlip(null)} />;
  const main = cur === 0 ? ["勤怠を締める", () => act("close")] : cur === 1 ? ["給与を計算", calc] : cur === 2 ? ["承認する", () => act("approve")] : cur === 3 ? ["明細をWeb配信", () => act("deliver")] : cur === 4 ? ["振込を確定して仕訳", () => act("transfer")] : null;

  return (
    <div className="page ledger">
      <div className="ledger-top">
        <div><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>給与計算</h2><span className="muted">{ym.replace("-", "年")}月分 給与計算の進み具合</span></div>
        <input type="month" value={ym} onChange={(e) => setYm(e.target.value)} style={{ border: "1px solid #d9dfea", borderRadius: 8, padding: 6 }} />
        {data && <button className="btn-ghost sm" disabled={busy} onClick={calc}>再計算</button>}
        <button className="btn-ghost sm" onClick={() => setBankOpen(true)}>振込元の設定</button>
        {data && <button className="btn-ghost sm" onClick={furikomi}>振込データ出力</button>}
        {main && <button className="btn-primary sm" style={{ background: ACCENT }} disabled={busy} onClick={main[1]}>{main[0]}</button>}
      </div>
      <div className="pr-steps">
        {STEPS.map(([k, l], i) => (
          <div key={k} className={"pr-step" + (done[k] ? " done" : i === cur ? " now" : "")}><small>STEP {i + 1}</small><b>{l}</b><span>{done[k] ? "✓ 完了" : i === cur ? "いまここ" : ""}</span></div>
        ))}
      </div>
      {msg && <p className="sl-warn">{msg}</p>}

      {loading ? <p className="muted">読み込み中…</p> : !data ? (
        <div className="placeholder" style={{ borderColor: ACCENT }}>
          <p><b>{ym} の給与はまだ計算されていません。</b></p>
          <p className="muted">勤怠を締めてから「給与を計算」を押すと、勤怠の残業時間を反映して計算します。</p>
          <button className="btn-primary sm" style={{ background: ACCENT, marginTop: 8 }} disabled={busy} onClick={calc}>この月を計算</button>
        </div>
      ) : (
        <>
          <div className="sl-kpis">
            <div className="sl-kpi"><span>支給総額</span><b>{yen(data.totals.gross)}</b></div>
            <div className="sl-kpi"><span>控除合計</span><b>{yen(data.totals.gross - data.totals.net)}</b></div>
            <div className="sl-kpi"><span>差引支給額</span><b>{yen(data.totals.net)}</b></div>
            <div className="sl-kpi"><span>対象</span><b>{data.count}名</b><i>残業代 {yen(data.totals.overtime)}</i></div>
          </div>
          <div className="sl-grid2" style={{ gridTemplateColumns: "minmax(0,2.4fr) minmax(0,1fr)" }}>
            <div className="sl-card">
              <div className="sl-card-h"><h4>社員別の明細</h4>{data.flagged > 0 && <span style={{ color: "#B23A48", fontSize: 12 }}>確認が必要 {data.flagged}名</span>}</div>
              <div className="sl-scroll"><table className="sl-tbl">
                <thead><tr><th>社員</th><th>雇用</th><th className="num">基本給</th><th className="num">残業</th><th className="num">手当</th><th className="num">社保</th><th className="num">所得税</th><th className="num">差引支給</th><th /></tr></thead>
                <tbody>{data.slips.map((s) => (
                  <tr key={s.empId} onClick={() => setSlip(s)}>
                    <td><b>{s.name}</b></td><td>{s.employmentType || "—"}</td><td className="num">{yen(s.calc.base)}</td><td className="num">{s.calc.overtimePay ? `${yen(s.calc.overtimePay)}（${s.calc.otHours}h）` : "—"}</td>
                    <td className="num">{yen(s.calc.posA + s.calc.otherA + s.calc.commute)}</td><td className="num">{yen(s.calc.socialTotal)}</td><td className="num">{yen(s.calc.incomeTax)}</td><td className="num"><b>{yen(s.calc.net)}</b></td>
                    <td>{s.flags.length ? <span className="status st-partial">{s.flags[0]}</span> : <span className="status st-active">OK</span>}</td></tr>))}</tbody>
              </table></div>
              <p className="muted" style={{ fontSize: 11.5, marginTop: 8 }}>社会保険料・源泉所得税は概算です。残業代は勤怠の時間外（所定8時間超）×25%割増で、月平均所定労働時間を173.3時間として計算しています。</p>
            </div>
            <div className="sl-ai">
              <b>助成金診断AI</b><p style={{ fontSize: 12.5 }}>社員数・雇用形態などから、使える可能性のある助成金を挙げています。</p>
              {sub.map((x) => <div key={x.name} style={{ background: "#1e2d4d", borderRadius: 10, padding: 8, marginBottom: 6, fontSize: 12.5 }}><b>{x.name}</b> <span style={{ float: "right", color: "#7fd1a8" }}>可能性 {x.level}</span><br />{x.why}</div>)}
              <p style={{ fontSize: 11, opacity: 0.8 }}>※ 受給の可否は最新の要件をご確認ください。</p>
            </div>
          </div>
        </>
      )}
      {bankOpen && <BankSetup onClose={() => setBankOpen(false)} />}
    </div>
  );
}

function BankSetup({ onClose }) {
  const [f, setF] = useState(null);
  useEffect(() => { call("/api/payroll/bank", "GET").then((j) => setF(j.data)); }, []);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  if (!f) return null;
  return (
    <div className="modal-back" style={{ zIndex: 70 }} onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>給与振込の振込元</h3>
        <p className="muted" style={{ fontSize: 12 }}>全銀データの依頼人情報です。委託者コードは取引銀行から通知されたものを入れてください。名称はカナで入力します。</p>
        <div className="form2">
          <label className="fld"><span>委託者コード（10桁）</span><input value={f.clientCode || ""} onChange={(e) => set("clientCode", e.target.value)} /></label>
          <label className="fld"><span>依頼人名（カナ）</span><input value={f.clientName || ""} onChange={(e) => set("clientName", e.target.value)} /></label>
          <label className="fld"><span>金融機関コード</span><input value={f.bankCode || ""} onChange={(e) => set("bankCode", e.target.value)} /></label>
          <label className="fld"><span>金融機関名（カナ）</span><input value={f.bankName || ""} onChange={(e) => set("bankName", e.target.value)} /></label>
          <label className="fld"><span>支店コード</span><input value={f.branchCode || ""} onChange={(e) => set("branchCode", e.target.value)} /></label>
          <label className="fld"><span>支店名（カナ）</span><input value={f.branchName || ""} onChange={(e) => set("branchName", e.target.value)} /></label>
          <label className="fld"><span>預金種目</span><select value={f.accountType || "1"} onChange={(e) => set("accountType", e.target.value)}><option value="1">普通</option><option value="2">当座</option></select></label>
          <label className="fld"><span>口座番号</span><input value={f.accountNumber || ""} onChange={(e) => set("accountNumber", e.target.value)} /></label>
        </div>
        <div className="modal-actions"><span style={{ flex: 1 }} /><button className="btn-ghost" onClick={onClose}>閉じる</button>
          <button className="btn-primary" style={{ background: ACCENT }} onClick={async () => { await call("/api/payroll/bank", "PUT", f); onClose(); }}>保存</button></div>
      </div>
    </div>
  );
}

function Payslip({ slip, onBack }) {
  const c = slip.calc;
  const [printing, setPrinting] = useState(false);
  const Row = ({ l, v, strong }) => (
    <div className={"ps-row" + (strong ? " strong" : "")}><span>{l}</span><span>{yen(v)}</span></div>
  );
  return (
    <div className="page ledger">
      <div className="ledger-top">
        <button className="back-btn" onClick={onBack}>← 一覧</button>
        <h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>給与明細</h2>
        <button className="btn-primary sm" style={{ background: ACCENT, marginLeft: "auto" }} onClick={() => setPrinting(true)}>PDF出力</button>
      </div>
      {printing && (
        <PrintDoc title="給与明細書" to={`${slip.name} 様`} seal={false}
          meta={[["対象年月", slip.ym], ["社員番号", slip.code], ["所属", `${slip.department}・${slip.position}`]]}
          fileName={`給与明細_${slip.ym}_${slip.name}`} onClose={() => setPrinting(false)}>
          <div className="pd-2col">
            <table className="pd-table">
              <thead><tr><th colSpan={2}>支給</th></tr></thead>
              <tbody>
                <tr><td>基本給</td><td className="num">{yenP(c.base)}</td></tr>
                {c.overtimePay > 0 && <tr><td>時間外手当（{c.otHours}h）</td><td className="num">{yenP(c.overtimePay)}</td></tr>}
                {c.posA > 0 && <tr><td>役職手当</td><td className="num">{yenP(c.posA)}</td></tr>}
                {c.otherA > 0 && <tr><td>その他手当</td><td className="num">{yenP(c.otherA)}</td></tr>}
                {c.commute > 0 && <tr><td>通勤手当（非課税）</td><td className="num">{yenP(c.commute)}</td></tr>}
                <tr className="sum"><td>総支給額</td><td className="num">{yenP(c.gross)}</td></tr>
              </tbody>
            </table>
            <table className="pd-table">
              <thead><tr><th colSpan={2}>控除</th></tr></thead>
              <tbody>
                <tr><td>健康保険</td><td className="num">{yenP(c.health)}</td></tr>
                {c.nursing > 0 && <tr><td>介護保険</td><td className="num">{yenP(c.nursing)}</td></tr>}
                <tr><td>厚生年金</td><td className="num">{yenP(c.pension)}</td></tr>
                <tr><td>雇用保険</td><td className="num">{yenP(c.employment)}</td></tr>
                <tr><td>源泉所得税</td><td className="num">{yenP(c.incomeTax)}</td></tr>
                <tr><td>住民税</td><td className="num">{yenP(c.residentTax)}</td></tr>
                <tr className="sum"><td>控除合計</td><td className="num">{yenP(c.deductionTotal)}</td></tr>
              </tbody>
            </table>
          </div>
          <div className="pd-grand"><span>差引支給額</span><span>{yenP(c.net)}</span></div>
        </PrintDoc>
      )}
      <div className="payslip">
        <div className="ps-head">
          <div><b>{slip.name}</b>　<span className="muted">{slip.code}・{slip.department}・{slip.position}</span></div>
          <div className="ps-ym">{slip.ym}</div>
        </div>
        <div className="ps-sec">支給</div>
        <Row l="基本給" v={c.base} />
        {c.overtimePay > 0 && <Row l={`時間外手当（${c.otHours}h）`} v={c.overtimePay} />}
        {c.posA > 0 && <Row l="役職手当" v={c.posA} />}
        {c.otherA > 0 && <Row l="その他手当" v={c.otherA} />}
        {c.commute > 0 && <Row l="通勤手当（非課税）" v={c.commute} />}
        <Row l="総支給額" v={c.gross} strong />
        <div className="ps-sec">控除</div>
        <Row l="健康保険" v={c.health} />
        {c.nursing > 0 && <Row l="介護保険" v={c.nursing} />}
        <Row l="厚生年金" v={c.pension} />
        <Row l="雇用保険" v={c.employment} />
        <Row l="源泉所得税" v={c.incomeTax} />
        <Row l="住民税" v={c.residentTax} />
        <Row l="控除合計" v={c.deductionTotal} strong />
        <div className="ps-net"><span>差引支給額（手取り）</span><span>{yen(c.net)}</span></div>
      </div>
      <p className="muted" style={{ fontSize: 11.5 }}>※ 社会保険料・源泉所得税は概算です。正式な計算は協会けんぽ料率・源泉徴収税額表に基づいて行ってください。</p>
    </div>
  );
}
