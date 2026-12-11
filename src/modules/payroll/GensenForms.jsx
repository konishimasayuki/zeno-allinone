import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { loadProfile } from "../../shared/print/PrintDoc.jsx";

const ACCENT = "#B23A48";
const n0 = (v) => (v === null || v === undefined || v === "" ? "" : Math.round(Number(v) || 0).toLocaleString());
const reiwa = (y) => { const r = Number(y) - 2018; return r >= 1 ? r : ""; };
const call = (u, o) => fetch(u, { credentials: "include", ...o }).then((r) => r.json());

// 源泉徴収票・源泉徴収簿の出力（年は「支給日」の年。年末調整の結果を使う）
export default function GensenForms() {
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [data, setData] = useState(null);
  const [empId, setEmpId] = useState("all");
  const [print, setPrint] = useState(null); // {kind, list}
  const [addr, setAddr] = useState("");
  const [msg, setMsg] = useState("");

  const load = () => { setData(null); call(`/api/payroll/gensen/forms?year=${year}`).then((j) => setData(j.ok ? j.data : { employees: [] })); };
  useEffect(load, [year]);
  const emps = data?.employees || [];
  const one = empId === "all" ? null : emps.find((e) => e.empId === empId);
  useEffect(() => { setAddr(one?.address || ""); }, [empId, data]);
  const years = useMemo(() => { const y = Number(new Date().getFullYear()); return [y + 1, y, y - 1, y - 2, y - 3].map(String); }, []);
  const list = one ? [one] : emps;

  async function saveAddr() {
    if (!one) return;
    const cur = await call(`/api/payroll/nencho/input?year=${year}&empId=${one.empId}`);
    await call("/api/payroll/nencho/input", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(cur.data || {}), year, empId: one.empId, address: addr }) });
    setMsg("住所を保存しました"); setTimeout(() => setMsg(""), 1500); load();
  }

  return (
    <div className="gf-box">
      <div className="pb-label">源泉徴収票・源泉徴収簿を出力</div>
      <div className="yz-bar">
        <label className="yz-sel"><span>年分</span><select value={year} onChange={(e) => setYear(e.target.value)}>{years.map((y) => <option key={y} value={y}>{y}年（令和{reiwa(y)}年）</option>)}</select></label>
        <label className="yz-sel"><span>社員</span><select value={empId} onChange={(e) => setEmpId(e.target.value)}><option value="all">全員（{emps.length}名）</option>{emps.map((e) => <option key={e.empId} value={e.empId}>{e.code} {e.name}</option>)}</select></label>
      </div>
      <div className="yz-bar" style={{ marginTop: 6 }}>
        <button type="button" className="yz-btn" disabled={!list.length} onClick={() => setPrint({ kind: "hyo", list })}>源泉徴収票を出力</button>
        <button type="button" className="yz-btn" disabled={!list.length} onClick={() => setPrint({ kind: "bo", list })}>源泉徴収簿を出力</button>
      </div>
      {one && (
        <div className="yz-bar" style={{ marginTop: 6 }}>
          <label className="yz-sel" style={{ flex: 1 }}><span>住所</span><input style={{ flex: 1, minWidth: 0 }} value={addr} onChange={(e) => setAddr(e.target.value)} placeholder="源泉徴収票の「住所又は居所」に載せます" /></label>
          <button type="button" className="yz-btn" onClick={saveAddr}>保存</button>
          {msg && <b style={{ color: ACCENT, fontSize: 12 }}>{msg}</b>}
        </div>
      )}
      <p className="muted" style={{ fontSize: 11.5, margin: "6px 0 0" }}>年末調整の画面の入力内容を使って計算します。支払金額は総支給額で、概算です。提出前に内容を確認してください。個人番号（マイナンバー）は保存・印刷しません。</p>
      {data === null && <p className="muted">読み込み中…</p>}
      {data && !emps.length && <p className="muted">{year}年に支給日がある給与データがありません。</p>}
      {print && <FormsPrint kind={print.kind} list={print.list} year={year} onClose={() => setPrint(null)} />}
    </div>
  );
}

function FormsPrint({ kind, list, year, onClose }) {
  const [p, setP] = useState(null);
  useEffect(() => {
    loadProfile().then(setP);
    document.body.classList.add("printing");
    const st = document.createElement("style");
    st.textContent = `@media print{@page{size:A4 ${kind === "bo" ? "landscape" : "portrait"};margin:7mm}}`;
    document.head.appendChild(st);
    const prev = document.title; document.title = kind === "bo" ? `源泉徴収簿_${year}` : `源泉徴収票_${year}`;
    return () => { document.body.classList.remove("printing"); st.remove(); document.title = prev; };
  }, []);
  if (!p) return null;
  return createPortal(
    <div className="print-root">
      <div className="print-bar">
        <span className="print-hint">{list.length}名分　「印刷 / PDF保存」→「PDFとして保存」</span>
        <button className="btn-ghost" onClick={onClose}>閉じる</button>
        <button className="btn-primary" onClick={() => window.print()}>印刷 / PDF保存</button>
      </div>
      <div className={"gh-sheet " + kind}>
        {list.map((e) => (kind === "bo" ? <Bo key={e.empId} e={e} year={year} /> : <Hyo key={e.empId} e={e} year={year} p={p} />))}
      </div>
    </div>,
    document.body
  );
}

const C = ({ l, v, cls = "", span, w }) => <td className={cls} colSpan={span} style={w ? { width: w } : undefined}>{l && <div className="gh-l">{l}</div>}<div className="gh-v">{v}</div></td>;

// ---------- 給与所得の源泉徴収票 ----------
function Hyo({ e, year, p }) {
  const y = e.ye;
  const sal = e.items.filter((i) => i.calc);
  return (
    <section className="gh-page">
      <div className="gh-head"><span className="gh-rw">令和 <b>{reiwa(year)}</b> 年分</span><h1>給与所得の源泉徴収票</h1><span className="gh-sub">（受給者交付用）</span></div>
      <table className="gh-t">
        <tbody>
          <tr><th rowSpan={3} className="v">支払を受ける者</th><th className="w1">住所又は居所</th><td colSpan={3} className="big">{e.address}</td></tr>
          <tr><th>フリガナ</th><td>{e.kana}</td><th className="w1">（受給者番号）</th><td>{e.code}</td></tr>
          <tr><th>氏　名</th><td className="big">{e.name}</td><th>（役職名）</th><td>{e.position}</td></tr>
        </tbody>
      </table>
      <table className="gh-t">
        <thead><tr><th style={{ width: "13%" }}>種　別</th><th>支 払 金 額</th><th>給与所得控除後の金額<br /><small>（調整控除後）</small></th><th>所得控除の額の合計額</th><th>源泉徴収税額</th></tr></thead>
        <tbody><tr className="gh-money"><td className="c">給料・賞与</td><td className="r">{n0(y.salaryIncome)}<i>円</i></td><td className="r">{n0(y.incomeAfterEmp)}<i>円</i></td><td className="r">{n0(e.totalDeductions)}<i>円</i></td><td className="r">{n0(y.yearTax)}<i>円</i></td></tr></tbody>
      </table>
      <table className="gh-t">
        <thead>
          <tr><th rowSpan={2}>（源泉）控除対象<br />配偶者の有無等</th><th rowSpan={2}>配偶者（特別）<br />控除の額</th><th colSpan={4}>控除対象扶養親族の数（配偶者を除く）</th><th rowSpan={2}>16歳未満の<br />扶養親族の数</th><th colSpan={2}>障害者の数（本人を除く）</th><th rowSpan={2}>非居住者である<br />親族の数</th></tr>
          <tr><th>特定</th><th>老人</th><th>その他</th><th>計</th><th>特別</th><th>その他</th></tr>
        </thead>
        <tbody><tr className="gh-money"><td className="c">{e.hasSpouse ? "有" : "無"}</td><td className="r">{y.spouse ? n0(y.spouse) : ""}<i>円</i></td><td /><td /><td className="c">{e.dependents || ""}</td><td className="c">{e.dependents || ""}</td><td /><td /><td /><td /></tr></tbody>
      </table>
      <table className="gh-t">
        <thead><tr><th>社会保険料等の金額</th><th>生命保険料の控除額</th><th>地震保険料の控除額</th><th>住宅借入金等特別控除の額</th></tr></thead>
        <tbody><tr className="gh-money"><td className="r">{n0(y.socialPaid)}<i>円</i></td><td className="r">{n0(y.lifeInsurance)}<i>円</i></td><td className="r">{n0(y.earthquake)}<i>円</i></td><td className="r">{n0(y.housingLoan)}<i>円</i></td></tr></tbody>
      </table>
      <table className="gh-t">
        <tbody><tr><th className="v" style={{ width: "6%" }}>摘　要</th><td style={{ height: "28mm" }} className="rem">{y.settlement > 0 ? `年末調整により ${n0(y.settlement)} 円を還付` : y.settlement < 0 ? `年末調整により ${n0(-y.settlement)} 円を不足徴収` : ""}</td></tr></tbody>
      </table>
      <table className="gh-t">
        <tbody>
          <tr><th rowSpan={3} className="v">支払者</th><th className="w1">個人番号又は<br />法人番号</th><td colSpan={3} /></tr>
          <tr><th>住所（居所）<br />又は所在地</th><td colSpan={3}>{p.postal ? `〒${p.postal}　` : ""}{p.address}</td></tr>
          <tr><th>氏名又は名称</th><td className="big">{p.companyName}</td><th className="w1">（電話）</th><td>{p.tel}</td></tr>
        </tbody>
      </table>
      <div className="gh-foot">※ 年末調整の概算です。支払金額は総支給額で計算しています（提出前に確認してください）。</div>
    </section>
  );
}

// ---------- 給与所得に対する源泉徴収簿 ----------
function Bo({ e, year }) {
  const y = e.ye;
  const sal = e.items.filter((i) => i.kind === "salary").sort((a, b) => a.payDate.localeCompare(b.payDate));
  const bon = e.items.filter((i) => i.kind === "bonus");
  const salRows = sal.map((i) => ({ i, c: i.calc, pd: i.payDate }));
  const mk = (i) => ({ pm: Number(i.payDate.slice(5, 7)), day: Number(i.payDate.slice(8)), gross: i.calc?.gross, soc: i.calc?.socialTotal, after: i.calc ? i.calc.gross - i.calc.socialTotal : "", tax: i.calc?.incomeTax, empty: !i.calc });
  const sr = salRows.map((r) => mk(r.i));
  const br = bon.map(mk);
  const sum = (arr, k) => arr.reduce((a, r) => a + (Number(r[k]) || 0), 0);
  const bonusPad = Math.max(0, 2 - br.length);
  const right = [
    ["給与等の支給金額の合計額", y.salaryIncome], ["給与所得控除後の給与等の金額", y.incomeAfterEmp],
    ["社会保険料等の控除額", y.socialPaid], ["基礎控除の額", y.basic], ["扶養控除等の額", y.dependentDeduction], ["配偶者（特別）控除の額", y.spouse],
    ["生命保険料控除の額", y.lifeInsurance], ["地震保険料控除の額", y.earthquake], ["所得控除額の合計額", e.totalDeductions],
    ["差引課税給与所得金額", y.taxableIncome], ["算出所得税額", y.computedTax], ["住宅借入金等特別控除額", y.housingLoan],
    ["年調年税額（×102.1%）", y.yearTax], ["本年中に徴収した税額", y.taxWithheld], [y.settlement >= 0 ? "超過額（還付）" : "不足額（徴収）", Math.abs(y.settlement)],
  ];
  return (
    <section className="gh-page bo">
      <div className="gh-bohead">
        <div className="gh-botitle">令和 {reiwa(year)} 年分　給与所得に対する源泉徴収簿</div>
        <table className="gh-t gh-who"><tbody><tr><th>氏　名</th><td className="big">{e.name}</td><th>社員番号</th><td>{e.code}</td><th>所　属</th><td>{e.department}</td><th>区分</th><td>甲欄　扶養親族等 {e.dependents}人{e.hasSpouse ? "（配偶者あり）" : ""}</td></tr></tbody></table>
      </div>
      <div className="gh-bomain">
        <table className="gh-t gh-bo">
          <thead><tr><th>区分</th><th>月</th><th>支給日</th><th>総支給金額</th><th>社会保険料等<br />の控除額</th><th>社保等控除後の<br />給与等の金額</th><th>扶養<br />人数</th><th>源泉徴収税額</th></tr></thead>
          <tbody>
            {sr.map((r, k) => (
              <tr key={"s" + k}>{k === 0 && <th rowSpan={sr.length + 1} className="v">給　与</th>}<td className="c">{r.pm}</td><td className="c">{r.day}日</td><td className="r">{n0(r.gross)}</td><td className="r">{n0(r.soc)}</td><td className="r">{n0(r.after)}</td><td className="c">{r.empty ? "" : e.dependents}</td><td className="r">{n0(r.tax)}</td></tr>
            ))}
            <tr className="sum"><td className="c" colSpan={2}>計</td><td className="r">{n0(sum(sr, "gross"))}</td><td className="r">{n0(sum(sr, "soc"))}</td><td className="r">{n0(sum(sr, "after"))}</td><td /><td className="r">{n0(sum(sr, "tax"))}</td></tr>
            {br.map((r, k) => (
              <tr key={"b" + k}>{k === 0 && <th rowSpan={br.length + bonusPad + 1} className="v">賞　与</th>}<td className="c">{r.pm}</td><td className="c">{r.day}日</td><td className="r">{n0(r.gross)}</td><td className="r">{n0(r.soc)}</td><td className="r">{n0(r.after)}</td><td className="c">{e.dependents}</td><td className="r">{n0(r.tax)}</td></tr>
            ))}
            {Array.from({ length: bonusPad }).map((_, k) => <tr key={"bp" + k}>{br.length === 0 && k === 0 && <th rowSpan={bonusPad + 1} className="v">賞　与</th>}<td className="c">&nbsp;</td><td /><td /><td /><td /><td /><td /></tr>)}
            <tr className="sum"><td className="c" colSpan={2}>計</td><td className="r">{n0(sum(br, "gross"))}</td><td className="r">{n0(sum(br, "soc"))}</td><td className="r">{n0(sum(br, "after"))}</td><td /><td className="r">{n0(sum(br, "tax"))}</td></tr>
          </tbody>
        </table>
        <table className="gh-t gh-ye">
          <thead><tr><th colSpan={2}>年　末　調　整</th></tr></thead>
          <tbody>{right.map(([l, v]) => <tr key={l}><td>{l}</td><td className="r">{n0(v)}</td></tr>)}</tbody>
        </table>
      </div>
    </section>
  );
}
