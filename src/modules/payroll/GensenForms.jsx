import { Fragment, useEffect, useMemo, useState } from "react";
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
        {list.map((e) => (kind === "bo" ? <Bo key={e.empId} e={e} year={year} p={p} /> : <Hyo key={e.empId} e={e} year={year} p={p} />))}
      </div>
    </div>,
    document.body
  );
}

const C = ({ l, v, cls = "", span, w }) => <td className={cls} colSpan={span} style={w ? { width: w } : undefined}>{l && <div className="gh-l">{l}</div>}<div className="gh-v">{v}</div></td>;

// 元号（受給者生年月日）
function era(d) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || "");
  if (!m) return null;
  const v = Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]);
  const E = [[20190501, "令和", 2019], [19890108, "平成", 1989], [19261225, "昭和", 1926], [19120730, "大正", 1912], [18680125, "明治", 1868]];
  for (const [from, name, y0] of E) if (v >= from) return { name, y: Number(m[1]) - y0 + 1, m: Number(m[2]), d: Number(m[3]) };
  return null;
}
const E = ({ children, ...r }) => <td {...r}>{children}</td>;
const Chk = ({ on, children }) => <span className="gh-chk">{on ? "☑" : "□"}{children}</span>;

// ---------- 給与所得の源泉徴収票（国税庁の様式にあわせた版・A4縦） ----------
function Hyo({ e, year, p }) {
  const y = e.ye;
  const b = era(e.birthDate);
  const slots = [0, 1, 2, 3];
  return (
    <section className="gh-page off">
      <div className="gh-ohead">
        <table className="gh-t sm nob"><tbody><tr><th style={{ width: "16mm" }}>無効区分</th><td style={{ width: "16mm" }} /></tr></tbody></table>
        <div className="gh-otitle"><span className="gh-orw">元号 <b>令和</b>　<b>{reiwa(year)}</b> 年分</span><h1>給与所得の源泉徴収票</h1></div>
        <div className="gh-oid">様式ID　NTA0HSZ062010060</div>
      </div>

      <table className="gh-t"><tbody>
        <tr><th rowSpan={4} className="v" style={{ width: "6mm" }}>支払を受ける者</th><th style={{ width: "26mm" }}>住所又は居所</th><td colSpan={3} className="addr">{e.address}</td></tr>
        <tr><th>フリガナ</th><td>{e.kana}</td><th style={{ width: "30mm" }}>（受給者番号）</th><td style={{ width: "34mm" }}>{e.code}</td></tr>
        <tr><th>氏　名</th><td className="big">{e.name}</td><th>（役職名）</th><td>{e.position}</td></tr>
        <tr><th>個人番号</th><td colSpan={3} /></tr>
      </tbody></table>

      <table className="gh-t">
        <thead><tr><th style={{ width: "17%" }}>種　　別</th><th>支　払　金　額</th><th>給与所得控除後の金額<br /><small>（調整控除後）</small></th><th>所得控除の額の合計額</th><th>源泉徴収税額</th></tr></thead>
        <tbody><tr className="mny"><td className="c">給料・賞与</td><td className="r">{n0(y.salaryIncome)}<i>円</i></td><td className="r">{n0(y.incomeAfterEmp)}<i>円</i></td><td className="r">{n0(e.totalDeductions)}<i>円</i></td><td className="r">{n0(y.yearTax)}<i>円</i></td></tr></tbody>
      </table>

      <table className="gh-t">
        <thead>
          <tr><th colSpan={2}>（源泉）控除対象<br />配偶者の有無等</th><th rowSpan={2}>配偶者（特別）<br />控除の額</th><th colSpan={6}>控除対象扶養親族の数（配偶者を除く。）</th><th rowSpan={2}>16歳未満<br />扶養親族<br />の数</th><th colSpan={2}>障害者の数（本人を除く。）</th><th rowSpan={2}>非居住者<br />である親族<br />の数</th></tr>
          <tr><th>有　無</th><th>老人</th><th colSpan={2}>特　定</th><th colSpan={2}>老　人</th><th colSpan={2}>その他</th><th>特　別</th><th>その他</th></tr>
        </thead>
        <tbody><tr className="mny s"><td className="c">{e.hasSpouse ? "有" : "無"}</td><td /><td className="r">{y.spouse ? n0(y.spouse) : ""}<i>円</i></td><td /><td /><td /><td /><td className="c">{e.dependents || ""}</td><td className="c">{e.dependents ? "" : ""}</td><td /><td /><td /><td /></tr></tbody>
      </table>

      <table className="gh-t">
        <thead><tr><th>特定増改築等<br />住宅借入金等特別控除の額</th><th>社会保険料等の金額</th><th>生命保険料の控除額</th><th>地震保険料の控除額</th><th>住宅借入金等特別控除の額</th></tr></thead>
        <tbody><tr className="mny"><td className="r"><i>円</i></td><td className="r">{n0(y.socialPaid)}<i>円</i></td><td className="r">{n0(y.lifeInsurance)}<i>円</i></td><td className="r">{n0(y.earthquake)}<i>円</i></td><td className="r">{y.housingLoan ? n0(y.housingLoan) : ""}<i>円</i></td></tr></tbody>
      </table>

      <table className="gh-t"><tbody><tr><th className="v" style={{ width: "6mm" }}>摘要</th><td className="rem">{y.settlement > 0 ? `年末調整により ${n0(y.settlement)} 円を還付` : y.settlement < 0 ? `年末調整により ${n0(-y.settlement)} 円を不足徴収` : ""}</td></tr></tbody></table>

      <table className="gh-t sm">
        <thead><tr><th rowSpan={2} style={{ width: "13mm" }}>生命保険料<br />の金額の<br />内訳</th><th>新生命保険料<br />の金額</th><th>旧生命保険料<br />の金額</th><th>介護医療保険料<br />の金額</th><th>新個人年金保険料<br />の金額</th><th>旧個人年金保険料<br />の金額</th></tr>
          <tr><td className="r"><i>円</i></td><td className="r"><i>円</i></td><td className="r"><i>円</i></td><td className="r"><i>円</i></td><td className="r"><i>円</i></td></tr></thead>
      </table>
      <table className="gh-t sm">
        <thead><tr><th rowSpan={3} style={{ width: "13mm" }}>住宅借入金等特別控除</th><th>住宅借入金等<br />特別控除適用数</th><th>住宅借入金等特別控除可能額</th><th colSpan={2}>居住開始年月日（1回目）</th><th>住宅借入金等特別控除区分（1回目）</th><th>住宅借入金等年末残高（1回目）</th></tr>
          <tr><td rowSpan={2} /><td rowSpan={2} className="r"><i>円</i></td><td colSpan={2}>　元号　　年　　月　　日</td><td /><td className="r"><i>円</i></td></tr>
          <tr><td colSpan={2}>居住開始年月日（2回目）　元号　年　月　日</td><td /><td className="r"><i>円</i></td></tr></thead>
      </table>

      <table className="gh-t sm">
        <thead>
          <tr><th rowSpan={3} style={{ width: "13mm" }}>（源泉・特別）<br />控除対象<br />配偶者</th><th style={{ width: "12mm" }}>フリガナ</th><td colSpan={2} /><th rowSpan={3} style={{ width: "9mm" }}>区分</th><th rowSpan={2}>配偶者の<br />合計所得</th><th rowSpan={2}>国民年金<br />保険料等の金額</th><th rowSpan={2}>旧長期損害<br />保険料の金額</th></tr>
          <tr><th>氏名</th><td colSpan={2} className="nm">{e.hasSpouse ? "" : ""}</td></tr>
          <tr><th>個人番号</th><td colSpan={2} /><td className="r"><i>円</i></td><td className="r"><i>円</i></td><td className="r"><i>円</i></td></tr>
          <tr><th colSpan={4} style={{ textAlign: "left", paddingLeft: "2mm" }}>基礎控除の額</th><td colSpan={2} className="r">{n0(y.basic)}<i>円</i></td><th>所得金額<br />調整控除額</th><td className="r"><i>円</i></td></tr>
        </thead>
      </table>

      <table className="gh-t sm dep">
        <tbody>
          {slots.map((k) => (
            <Fragment key={k}>
              <tr>
                {k === 0 && <th rowSpan={12} className="v" style={{ width: "5mm" }}>控除対象扶養親族</th>}
                <th rowSpan={3} style={{ width: "4mm" }}>{k + 1}</th><th style={{ width: "14mm" }}>フリガナ</th><td />
                <th rowSpan={3} style={{ width: "8mm" }}>区分</th>
                {k === 0 && <th rowSpan={12} className="v" style={{ width: "5mm" }}>16歳未満の扶養親族</th>}
                <th rowSpan={3} style={{ width: "4mm" }}>{k + 1}</th><th style={{ width: "14mm" }}>フリガナ</th><td />
                {k === 0 && <th rowSpan={12} style={{ width: "22mm" }}>備　考</th>}
              </tr>
              <tr><th>氏　名</th><td /><th>氏　名</th><td /></tr>
              <tr><th>個人番号</th><td /><th>個人番号</th><td /></tr>
            </Fragment>
          ))}
        </tbody>
      </table>

      <table className="gh-t sm">
        <thead>
          <tr><th rowSpan={2}>未成年者</th><th rowSpan={2}>外国人</th><th rowSpan={2}>死亡退職</th><th rowSpan={2}>災害者</th><th rowSpan={2}>乙欄</th><th colSpan={2}>本人が障害者</th><th rowSpan={2}>寡婦</th><th rowSpan={2}>ひとり親</th><th rowSpan={2}>勤労学生</th><th colSpan={4}>中途就・退職</th><th colSpan={4}>受給者生年月日</th></tr>
          <tr><th>特別</th><th>その他</th><th>就職</th><th>退職</th><th colSpan={2}>年月日</th><th>元号</th><th>年</th><th>月</th><th>日</th></tr>
        </thead>
        <tbody><tr className="mny s"><td className="c">□</td><td className="c">□</td><td className="c">□</td><td className="c">□</td><td className="c">□</td><td className="c">□</td><td className="c">□</td><td className="c">□</td><td className="c">□</td><td className="c">□</td><td className="c">□</td><td className="c">□</td><td colSpan={2} /><td className="c">{b ? b.name : ""}</td><td className="c">{b ? b.y : ""}</td><td className="c">{b ? b.m : ""}</td><td className="c">{b ? b.d : ""}</td></tr></tbody>
      </table>

      <table className="gh-t"><tbody>
        <tr><th rowSpan={3} className="v" style={{ width: "6mm" }}>支払者</th><th style={{ width: "26mm" }}>個人番号又は<br />法人番号</th><td colSpan={3} /></tr>
        <tr><th>住所（居所）<br />又は所在地</th><td colSpan={3}>{p.postal ? `〒${p.postal}　` : ""}{p.address}</td></tr>
        <tr><th>氏名又は名称</th><td className="big">{p.companyName}</td><th style={{ width: "22mm" }}>（電話）</th><td style={{ width: "38mm" }}>{p.tel}</td></tr>
      </tbody></table>
    </section>
  );
}

// ---------- 給与所得に対する源泉徴収簿（国税庁の様式にあわせた版・A4横） ----------
const CIRC = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳㉑㉒㉓㉔㉕㉖";
function Bo({ e, year, p }) {
  const y = e.ye;
  const sal = e.items.filter((i) => i.kind === "salary").sort((a, b) => a.payDate.localeCompare(b.payDate));
  const bon = e.items.filter((i) => i.kind === "bonus");
  const mk = (i) => ({ pm: Number(i.payDate.slice(5, 7)), day: Number(i.payDate.slice(8)), gross: i.calc?.gross, soc: i.calc?.socialTotal, after: i.calc ? i.calc.gross - i.calc.socialTotal : "", tax: i.calc?.incomeTax, empty: !i.calc });
  const sr = sal.map(mk);
  const br = bon.map(mk);
  const bpad = Math.max(0, 3 - br.length);
  const sum = (a, k) => a.reduce((t, r) => t + (Number(r[k]) || 0), 0);
  const rows = [
    ["給与・手当等", y.salaryIncome - e.bonusGross, ""], ["賞与等", e.bonusGross, ""], ["計", y.salaryIncome, ""],
    ["給与所得控除後の給与等の金額", y.incomeAfterEmp, ""],
    ["社会保険料等の控除額", y.socialPaid, ""], ["生命保険料の控除額", y.lifeInsurance, ""], ["地震保険料の控除額", y.earthquake, ""],
    ["配偶者（特別）控除の額", y.spouse, ""], ["扶養控除の額", y.dependentDeduction, ""], ["基礎控除の額", y.basic, ""],
    ["所得控除額の合計額", e.totalDeductions, ""], ["差引課税給与所得金額", y.taxableIncome, ""],
    ["算出所得税額", "", y.computedTax], ["（特定増改築等）住宅借入金等特別控除額", "", y.housingLoan || ""],
    ["年調所得税額", "", y.computedTax - (y.housingLoan || 0)], ["年調年税額（×102.1%）", "", y.yearTax],
    ["本年中に源泉徴収した税額", "", y.taxWithheld], [y.settlement >= 0 ? "差引超過額（還付する金額）" : "差引不足額（徴収する金額）", "", Math.abs(y.settlement)],
  ];
  return (
    <section className="gh-page off bo">
      <div className="gh-bo-wrap">
        <div className="gh-bo-side"><span>令和 {reiwa(year)} 年分　給与所得に対する源泉徴収簿</span></div>
        <div className="gh-bo-body">
          <table className="gh-t sm"><tbody>
            <tr><td rowSpan={2} style={{ width: "16mm", lineHeight: 1.7 }}><Chk on>甲</Chk><br /><Chk>乙</Chk></td><th style={{ width: "13mm" }}>所属</th><td style={{ width: "36mm" }}>{e.department}</td><th style={{ width: "13mm" }}>職名</th><td style={{ width: "30mm" }}>{e.position}</td><th style={{ width: "13mm" }}>氏名</th><td className="big" style={{ width: "42mm" }}>{e.name}</td><th style={{ width: "13mm" }}>住所</th><td colSpan={2}>{e.address}</td><th style={{ width: "13mm" }}>整理番号</th><td style={{ width: "24mm" }}>{e.code}</td></tr>
            <tr><th>配偶者</th><td>{e.hasSpouse ? "有" : "無"}</td><th>扶養親族</th><td>{e.dependents}人</td><th>フリガナ</th><td>{e.kana}</td><th>支払者</th><td colSpan={4}>{p.companyName}</td></tr>
          </tbody></table>
          <div className="gh-bo-main">
            <table className="gh-t gh-bo2">
              <thead><tr><th rowSpan={2} style={{ width: "6mm" }}>区分</th><th rowSpan={2} style={{ width: "7mm" }}>月</th><th rowSpan={2} style={{ width: "12mm" }}>支給<br />月日</th><th rowSpan={2}>総支給金額</th><th rowSpan={2}>社会保険料等<br />の控除額</th><th rowSpan={2}>社会保険料等<br />控除後の<br />給与等の金額</th><th rowSpan={2} style={{ width: "10mm" }}>扶養<br />親族等<br />の数</th><th colSpan={2}>税　額</th></tr><tr><th>算出税額</th><th>差引徴収税額</th></tr></thead>
              <tbody>
                {sr.map((r, k) => (
                  <tr key={"s" + k}>{k === 0 && <th rowSpan={sr.length + 1} className="v">給与・手当</th>}<td className="c">{r.pm}</td><td className="c">{r.pm}/{r.day}</td><td className="r">{n0(r.gross)}</td><td className="r">{n0(r.soc)}</td><td className="r">{n0(r.after)}</td><td className="c">{r.empty ? "" : e.dependents}</td><td className="r">{n0(r.tax)}</td><td className="r">{n0(r.tax)}</td></tr>
                ))}
                <tr className="sum"><td className="c" colSpan={2}>計 ①②③</td><td className="r">{n0(sum(sr, "gross"))}</td><td className="r">{n0(sum(sr, "soc"))}</td><td className="r">{n0(sum(sr, "after"))}</td><td /><td className="r">{n0(sum(sr, "tax"))}</td><td className="r">{n0(sum(sr, "tax"))}</td></tr>
                {br.map((r, k) => (
                  <tr key={"b" + k}>{k === 0 && <th rowSpan={br.length + bpad + 1} className="v">賞　与　等</th>}<td className="c">{r.pm}</td><td className="c">{r.pm}/{r.day}</td><td className="r">{n0(r.gross)}</td><td className="r">{n0(r.soc)}</td><td className="r">{n0(r.after)}</td><td className="c">{e.dependents}</td><td className="r">{n0(r.tax)}</td><td className="r">{n0(r.tax)}</td></tr>
                ))}
                {Array.from({ length: bpad }).map((_, k) => <tr key={"bp" + k}>{br.length === 0 && k === 0 && <th rowSpan={bpad + 1} className="v">賞　与　等</th>}<td>&nbsp;</td><td /><td /><td /><td /><td /><td /><td /></tr>)}
                <tr className="sum"><td className="c" colSpan={2}>計 ④⑤⑥</td><td className="r">{n0(sum(br, "gross"))}</td><td className="r">{n0(sum(br, "soc"))}</td><td className="r">{n0(sum(br, "after"))}</td><td /><td className="r">{n0(sum(br, "tax"))}</td><td className="r">{n0(sum(br, "tax"))}</td></tr>
              </tbody>
            </table>
            <table className="gh-t gh-ye">
              <thead><tr><th colSpan={4}>年　末　調　整</th></tr><tr><th colSpan={2}>区　分</th><th style={{ width: "27mm" }}>金　額</th><th style={{ width: "24mm" }}>税　額</th></tr></thead>
              <tbody>
                {rows.map(([l, a, t], k) => <tr key={l}><td className="c" style={{ width: "6mm" }}>{CIRC[k + 6] || ""}</td><td>{l}</td><td className="r">{n0(a)}</td><td className="r">{n0(t)}</td></tr>)}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
