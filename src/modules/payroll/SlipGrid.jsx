import { yenP } from "../../shared/print/PrintDoc.jsx";

// 給与明細書の「枠表」タイプ（紙の給与明細によくある、勤怠・支給・控除の枠を並べた形）。A4半分・A5横にも収まる
//  11 四分割ブルー枠 ／ 12 ラベル付きグリッド（ブルー）／ 13 ラベル付きグリッド（グリーン）／ 14 モノクロ四分割 ／ 15 ライトブルー・コンパクト
const num = (v) => (v === null || v === undefined || v === "" ? "" : yenP(v));

function blocks(slip) {
  const c = slip.calc;
  if (slip.isBonus) return {
    kintai: [],
    pay: [[slip.label || "賞与", c.gross]],
    ded: [["健康保険", c.health], ["介護保険", c.nursing], ["厚生年金", c.pension], ["雇用保険", c.employment], ["源泉所得税", c.incomeTax]],
  };
  return {
    kintai: [["時間外労働", c.otHours ? `${c.otHours} h` : ""]],
    pay: [["基本給", c.base], ["時間外手当", c.overtimePay], ["役職手当", c.posA], ["その他手当", c.otherA], ["通勤手当（非課税）", c.commute]],
    ded: [["健康保険", c.health], ["介護保険", c.nursing], ["厚生年金", c.pension], ["雇用保険", c.employment], ["源泉所得税", c.incomeTax], ["住民税", c.residentTax]],
  };
}
const pad = (rows, n) => [...rows, ...Array.from({ length: Math.max(0, n - rows.length) }, () => ["", ""])];

// ---- 四分割（11・14）
function Cols4({ slip, cfg, p, tpl }) {
  const c = slip.calc, b = blocks(slip);
  const Sec = ({ title, rows, foot, n = 8 }) => (
    <section className="sg-sec">
      <h4>{title}</h4>
      <div className="sg-rows">
        {pad(rows, n).map(([l, v], i) => <div className="sg-r" key={i}><span>{l}</span><b>{typeof v === "number" ? num(v) : v}</b></div>)}
      </div>
      {foot && <div className="sg-foot"><span>{foot[0]}</span><b>{num(foot[1])}</b></div>}
    </section>
  );
  return (
    <>
      <div className="sg-head4">
        <div className="sg-idbox">
          <div className="sg-title4">{slip.isBonus ? "賞与明細書" : tpl === 11 ? "給与支払　明細書" : "給与明細書"}</div>
          <div className="sg-line"><span>氏　名</span>{slip.name}　様</div>
          {cfg.showDept && <div className="sg-line"><span>所　属</span>{slip.department}　{slip.position}</div>}
          <div className="sg-line"><span>コード</span>{slip.code}</div>
        </div>
        <div className="sg-msgbox">{cfg.note}</div>
        <div className="sg-stamp">受領印</div>
      </div>
      <div className="sg-ymline">{slip.isBonus ? "名称" : "対象月"}　<b>{slip.isBonus ? slip.label : slip.ym}</b>　　支給日　<b>{slip.payDate}</b></div>
      <div className="sg-cols4">
        <Sec title="勤　怠" rows={b.kintai} />
        <Sec title="支　給" rows={b.pay} foot={["合　計", c.gross]} />
        <Sec title="控　除" rows={b.ded} foot={["合　計", c.deductionTotal]} />
        <section className="sg-sec sg-other">
          <h4>差引・その他</h4>
          <div className="sg-box"><span>差引支給額</span><b>{num(c.net)}</b></div>
          <div className="sg-box"><span>振込支給額</span><b>{num(c.net)}</b></div>
          <div className="sg-box"><span>現金支給額</span><b /></div>
        </section>
      </div>
      <div className="sg-co">{p.companyName}</div>
    </>
  );
}

// ---- ラベル付きグリッド（12・13・15）
function GridRows({ slip, cfg, p, tpl }) {
  const c = slip.calc;
  const cell = (l, v) => ({ l, v });
  const bonus = !!slip.isBonus;
  const secs = bonus ? [
    ["支給", [cell(slip.label || "賞与", c.gross), cell("", ""), cell("", ""), cell("", ""), cell("", ""), cell("", ""), cell("総支給額", c.gross)]],
    ["控除", [cell("健康保険", c.health), cell("介護保険", c.nursing), cell("厚生年金", c.pension), cell("雇用保険", c.employment), cell("源泉所得税", c.incomeTax), cell("", ""), cell("控除合計", c.deductionTotal)]],
    ["合計", [cell("総支給額", c.gross), cell("控除合計", c.deductionTotal), cell("", ""), cell("", ""), cell("", ""), cell("", ""), cell("差引支給額", c.net)]],
  ] : [
    ["勤怠", [cell("時間外労働", c.otHours ? `${c.otHours} h` : ""), cell("出勤日数", ""), cell("欠勤日数", ""), cell("有給消化", ""), cell("遅刻早退", ""), cell("", ""), cell("", "")]],
    ["支給", [cell("基本給", c.base), cell("時間外手当", c.overtimePay), cell("役職手当", c.posA), cell("その他手当", c.otherA), cell("通勤手当", c.commute), cell("", ""), cell("総支給額", c.gross)]],
    ["控除", [cell("健康保険", c.health), cell("介護保険", c.nursing), cell("厚生年金", c.pension), cell("雇用保険", c.employment), cell("源泉所得税", c.incomeTax), cell("住民税", c.residentTax), cell("控除合計", c.deductionTotal)]],
    ["合計", [cell("総支給額", c.gross), cell("控除合計", c.deductionTotal), cell("", ""), cell("", ""), cell("", ""), cell("", ""), cell("差引支給額", c.net)]],
  ];
  return (
    <>
      {tpl === 13 ? (
        <div className="sg-head13">
          <div className="sg-idbox">
            <div className="sg-title4">{slip.isBonus ? "賞与明細書" : "給与明細書"}</div>
            <div className="sg-line"><span>社員No</span>{slip.code}</div>
            <div className="sg-line"><span>氏　名</span>{slip.name}　様</div>
            {cfg.showDept && <div className="sg-line"><span>所　属</span>{slip.department}　{slip.position}</div>}
          </div>
          <div className="sg-ym13">{slip.isBonus ? slip.label : `${slip.ym} 分`}<br /><small>支給日 {slip.payDate}</small><br /><small>{p.companyName}</small></div>
          <div className="sg-stamp">検印</div>
        </div>
      ) : (
        <div className="sg-headg">
          <div><div className="sg-co2">{p.companyName}</div><div>{slip.isBonus ? slip.label : `${slip.ym} 分`}</div><div>支給日：{slip.payDate}</div></div>
          <div className="sg-titleg">{slip.isBonus ? "賞与支給明細書" : "給与支給明細書"}</div>
          <div className="sg-idg"><div>社員番号：{slip.code}</div><div>氏名：{slip.name}　様</div>{cfg.showDept && <div>{slip.department}　{slip.position}</div>}</div>
        </div>
      )}
      {secs.map(([name, cells]) => (
        <div className="sg-gsec" key={name}>
          <div className="sg-side">{name.split("").map((ch, i) => <span key={i}>{ch}</span>)}</div>
          <div className="sg-grid7">
            {cells.map((x, i) => <div className="sg-gl" key={"l" + i}>{x.l}</div>)}
            {cells.map((x, i) => <div className="sg-gv" key={"v" + i}>{typeof x.v === "number" ? num(x.v) : x.v}</div>)}
          </div>
        </div>
      ))}
      {tpl === 13 && cfg.note && <div className="sg-notebox">{cfg.note}</div>}
      {tpl !== 13 && cfg.note && <div className="sg-notebox">{cfg.note}</div>}
    </>
  );
}

export default function SlipGrid({ slip, cfg, p, tpl, color }) {
  return (
    <div className={`print-paper sg sg-t${tpl}`} style={color ? { "--pd-c": color } : undefined}>
      {tpl === 11 || tpl === 14 ? <Cols4 slip={slip} cfg={cfg} p={p} tpl={tpl} /> : <GridRows slip={slip} cfg={cfg} p={p} tpl={tpl} />}
      {((cfg.showLogo && p.logo) || (cfg.showSeal && p.seal)) && (
        <div className="sg-brand">
          <div>{cfg.showLogo && p.logo ? <img className="sg-logo" src={p.logo} alt="" /> : null}</div>
          <div className="sg-sealbox">{cfg.showSeal && p.seal ? <img className="sg-seal" src={p.seal} alt="" /> : null}</div>
        </div>
      )}
    </div>
  );
}
