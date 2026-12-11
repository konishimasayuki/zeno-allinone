import { useEffect, useMemo, useState } from "react";

const ACCENT = "#6A34A0";
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const CHECKS = [["contract", "雇用契約書の締結"], ["social", "社会保険・雇用保険の加入手続き"], ["mynumber", "マイナンバーの回収"], ["bank", "給与振込口座の登録"], ["pc", "アカウント・備品の準備"]];
const TABS = ["基本情報", "契約・勤務", "資格・スキル", "評価履歴"];
const ST_CLS = { 在籍: "active", 休職: "partial", 退職: "prospect", 入社手続き中: "overdue" };

export default function EmployeeDetail() {
  const [list, setList] = useState([]);
  const [sel, setSel] = useState(null);
  const [q, setQ] = useState("");
  const [tab, setTab] = useState(TABS[0]);
  const [leave, setLeave] = useState(null);
  const [ev, setEv] = useState(null);

  async function load() { const j = await call("/api/hr/employees", "GET"); if (j.ok) { setList(j.data); setSel((c) => c || (j.data.find((e) => e.status === "入社手続き中") || j.data[0] || {}).id); } }
  useEffect(() => { load(); call("/api/hr/leave", "GET").then((j) => j.ok && setLeave(j.data)); }, []);
  const e = list.find((x) => x.id === sel);
  useEffect(() => { setEv(null); }, [sel]);
  const shown = useMemo(() => list.filter((x) => !q || (x.name + x.kana + x.code + x.department).includes(q)), [list, q]);
  const onb = list.filter((x) => x.status === "入社手続き中");
  const lv = leave?.rows.find((r) => r.empId === sel);

  async function patch(body) { const j = await call(`/api/hr/employees/${sel}`, "PUT", body); if (j.ok) setList((l) => l.map((x) => (x.id === sel ? j.data : x))); }
  const evs = ev || e?.evaluations || [];

  return (
    <div className="page ledger">
      <div className="ledger-top"><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>社員詳細</h2></div>
      {onb.length > 0 && <p className="sl-warn" style={{ background: "#F5EEFB", color: ACCENT }}>入社手続き中：{onb.map((x) => <button key={x.id} className="btn-ghost sm" style={{ marginLeft: 6 }} onClick={() => setSel(x.id)}>{x.name}（入社 {x.joinDate}）</button>)}</p>}
      <div className="sl-grid2" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,2.4fr)" }}>
        <div className="sl-card" style={{ maxHeight: 640, overflow: "auto" }}>
          <input className="search" placeholder="氏名・部署で検索" value={q} onChange={(x) => setQ(x.target.value)} style={{ width: "100%", marginBottom: 8 }} />
          {shown.map((x) => (
            <button key={x.id} className="sl-act" style={sel === x.id ? { background: "#F5EEFB" } : undefined} onClick={() => setSel(x.id)}>
              <span className="sl-act-b"><b>{x.name}</b><br /><span className="muted">{x.department}・{x.position}</span></span>
              {x.status !== "在籍" && <span className={"status st-" + ST_CLS[x.status]}>{x.status}</span>}
            </button>
          ))}
        </div>
        {!e ? <div className="sl-card"><p className="muted">社員を選んでください。</p></div> : (
          <div className="sl-card">
            <div className="sl-card-h"><div><h3 style={{ margin: 0 }}>{e.name} <span className={"status st-" + ST_CLS[e.status]}>{e.status}</span></h3>
              <span className="muted">{e.code}　{e.kana}　{e.department}・{e.position}・{e.employmentType}</span></div></div>
            <div className="tabs">{TABS.map((t) => <button key={t} className={"tab" + (tab === t ? " on" : "")} onClick={() => setTab(t)} style={tab === t ? { background: ACCENT, borderColor: ACCENT } : undefined}>{t}</button>)}</div>

            {tab === "基本情報" && (
              <>
                {[["性別", e.gender], ["生年月日", e.birthDate], ["国籍", e.nationality || "日本"], ["メール", e.email], ["電話", e.phone], ["勤務地", e.location], ["趣味・特技", e.hobbies], ["ひとこと", e.bio]].map(([k, v]) => <p key={k} className="sl-li" style={{ display: "flex", gap: 12 }}><span className="muted" style={{ width: 90 }}>{k}</span><span>{v || "—"}</span></p>)}
                {e.nationality && e.nationality !== "日本" && <p className="muted" style={{ fontSize: 12 }}>外国籍の社員です。在留資格・在留期限を確認し、ハローワークへの外国人雇用状況の届出もあわせて管理してください。</p>}
              </>
            )}
            {tab === "契約・勤務" && (
              <>
                {[["雇用形態", e.employmentType], ["入社日", e.joinDate], ["契約満了日", e.contractEnd || "（期間の定めなし）"], ["所属", `${e.department}・${e.position}`]].map(([k, v]) => <p key={k} className="sl-li" style={{ display: "flex", gap: 12 }}><span className="muted" style={{ width: 90 }}>{k}</span><span>{v || "—"}</span></p>)}
                <h4>有給休暇（今年度）</h4>
                {lv ? <p className="sl-li">付与 <b>{lv.granted}日</b>　取得 <b>{lv.taken}日</b>　残り <b>{lv.remaining}日</b>{lv.shortage && <span className="status st-overdue" style={{ marginLeft: 8 }}>年5日の取得義務が未達</span>}</p> : <p className="muted">付与の対象外、または勤続6か月未満です。</p>}
                {e.status === "入社手続き中" && (
                  <>
                    <h4>入社手続きのチェック</h4>
                    {CHECKS.map(([k, l]) => <label key={k} className="chk-row"><input type="checkbox" checked={!!e.onboarding?.[k]} onChange={(x) => patch({ onboarding: { ...(e.onboarding || {}), [k]: x.target.checked } })} /> {l}</label>)}
                    <button className="btn-primary sm" style={{ background: ACCENT, marginTop: 8 }} disabled={CHECKS.some(([k]) => !e.onboarding?.[k])} onClick={() => patch({ status: "在籍" })}>すべて完了・在籍にする</button>
                  </>
                )}
              </>
            )}
            {tab === "資格・スキル" && (
              <>
                <h4>資格</h4><div className="chips-row">{(e.qualifications || []).map((s) => <em key={s} className="qual-chip">{s}</em>)}{!(e.qualifications || []).length && <span className="muted">登録なし</span>}</div>
                <h4>スキル</h4><div className="chips-row">{(e.skills || []).map((s) => <em key={s} className="skill-chip lg">{s}</em>)}{!(e.skills || []).length && <span className="muted">登録なし</span>}</div>
                <p className="muted" style={{ fontSize: 12, marginTop: 10 }}>資格・スキルの追加は「人事台帳」の編集から行えます。</p>
              </>
            )}
            {tab === "評価履歴" && (
              <>
                {evs.map((x, i) => (
                  <div key={i} className="sl-li" style={{ display: "grid", gridTemplateColumns: "110px 70px 1fr 28px", gap: 6, alignItems: "center" }}>
                    <input value={x.period} placeholder="期間" onChange={(v) => setEv(evs.map((y, k) => (k === i ? { ...y, period: v.target.value } : y)))} />
                    <select value={x.rating} onChange={(v) => setEv(evs.map((y, k) => (k === i ? { ...y, rating: v.target.value } : y)))}>{["", "S", "A", "B", "C", "D"].map((r) => <option key={r}>{r}</option>)}</select>
                    <input value={x.comment} placeholder="コメント" onChange={(v) => setEv(evs.map((y, k) => (k === i ? { ...y, comment: v.target.value } : y)))} />
                    <button className="btn-ghost sm" onClick={() => setEv(evs.filter((_, k) => k !== i))}>×</button>
                  </div>
                ))}
                {!evs.length && <p className="muted">評価の履歴はまだありません。</p>}
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <button className="btn-ghost sm" onClick={() => setEv([{ period: "", rating: "B", comment: "" }, ...evs])}>評価を追加</button>
                  {ev && <button className="btn-primary sm" style={{ background: ACCENT }} onClick={async () => { await patch({ evaluations: ev }); setEv(null); }}>保存</button>}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
