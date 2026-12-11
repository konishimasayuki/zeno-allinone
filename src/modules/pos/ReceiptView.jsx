import { yen } from "../../shared/tax.js";

// レシートの中身（印刷にも設定画面のプレビューにも同じものを使う）
// p: 会社プロフィール（companyName / address / tel / invoiceNo / logo）、s: レシート設定、rcp: 領収書の宛名（undefinedならレシート）
export const RECEIPT_LAYOUTS = [
  { id: 1, name: "標準", desc: "いちばん一般的な形。点線で区切る" },
  { id: 2, name: "シンプル", desc: "線を減らしてすっきり。紙を節約" },
  { id: 3, name: "ロゴ大・見出し強調", desc: "ロゴと店名を大きく。二重線で締める" },
  { id: 4, name: "明細表", desc: "品名・数量・金額を表で見せる" },
  { id: 5, name: "伝票風", desc: "枠で囲み、テーブル・担当を目立たせる" },
  { id: 6, name: "合計ドン", desc: "合計金額を大きく先に。お客様が見やすい" },
  { id: 7, name: "罫線表", desc: "明細を枠線の表に。きっちり読みやすい" },
  { id: 8, name: "飲食スリム", desc: "「2× 生ビール」と数量先頭。短く出る" },
  { id: 9, name: "デコ", desc: "★の飾り罫、中央そろえ。カフェ・雑貨向け" },
  { id: 10, name: "ドットリーダー", desc: "品名と金額を点線でつなぐ。昔ながらの見た目" },
];
export const RECEIPT_DEFAULTS = { autoPrint: "off", copies: 1, layout: 1, showLogo: true, paper: 80, font: "md", headerNote: "", footerNote: "ありがとうございました", showStaff: true, showTable: true, showNo: true, receiptNote: "お品代として" };

const stampOf = (t) => { const d = new Date(t); const z = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}/${z(d.getMonth() + 1)}/${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`; };

export default function ReceiptView({ sale, p = {}, s = {}, rcp, tag }) {
  const o = { ...RECEIPT_DEFAULTS, ...s };
  const L = Number(o.layout) || 1;
  const stamp = stampOf(sale.createdAt);
  const logo = o.showLogo && p.logo ? <div className="rc-c"><img className={`rc-logo l${L}`} src={p.logo} alt="" /></div> : null;
  const kind = `${sale.mode === "takeout" ? "持ち帰り" : "店内"}${o.showTable && sale.tableName ? `（${sale.tableName}）` : ""}`;
  const has8 = sale.items.some((x) => x.rate === 8);
  const groups = sale.groups.filter((g) => g.base > 0);
  const hr = <div className={L === 2 ? "rc-hr2" : L === 3 ? "rc-hr3" : "rc-hr"} />;

  const head = (
    <>
      {logo}
      <div className={`rc-c rc-b ${L === 3 ? "rc-xl" : L === 5 ? "rc-big" : ""}`}>{p.companyName}</div>
      {o.headerNote && <div className="rc-c rc-sub" style={{ whiteSpace: "pre-wrap" }}>{o.headerNote}</div>}
      {p.address && <div className="rc-c">{p.address}</div>}
      {p.tel && <div className="rc-c">TEL {p.tel}</div>}
      {p.invoiceNo && <div className="rc-c">登録番号 {p.invoiceNo}</div>}
      {sale.voided && <div className="rc-c rc-b rc-big">【取消済】</div>}
    </>
  );
  const receiptBox = rcp !== undefined && (
    <div style={{ marginBottom: 8 }}>
      <div className="rc-c rc-b rc-big">領　収　書</div>
      <div className="rc-row" style={{ marginTop: 6 }}><span style={{ borderBottom: "1px solid #000", minWidth: 120 }}>{rcp || "　　　　　　"} 様</span></div>
      <div className="rc-row rc-b rc-big"><span>金額</span><span>{yen(sale.total)}</span></div>
      <div className="rc-sub">但し {o.receiptNote || "お品代として"}　上記正に領収いたしました</div>
      {sale.total >= 50000 && <div className="rc-sub">※ 5万円以上の領収書には収入印紙が必要な場合があります</div>}
    </div>
  );
  const meta = (
    <>
      <div className="rc-row"><span>{stamp}</span>{o.showNo && <span>No.{sale.no}</span>}</div>
      <div className="rc-row"><span>{kind}</span>{o.showStaff && <span>担当 {sale.staff}</span>}</div>
    </>
  );
  const pay = (
    <>
      {sale.payments ? sale.payments.map((x, i) => <div className="rc-row" key={i}><span>{x.method}</span><span>{yen(x.method === "現金" ? (x.tendered ?? x.amount) : x.amount)}</span></div>)
        : <div className="rc-row"><span>{sale.method}</span><span>{yen(sale.method === "現金" ? sale.tendered : sale.total)}</span></div>}
      {(sale.method === "現金" || sale.payments) && sale.change > 0 && <div className="rc-row"><span>お釣り</span><span>{yen(sale.change)}</span></div>}
    </>
  );
  const taxLines = groups.map((g) => (
    <div key={g.rate}>
      <div className="rc-row"><span>{g.rate}%対象{g.rate === 8 ? "（軽減）" : ""}</span><span>{yen(g.gross)}</span></div>
      <div className="rc-row"><span>　(内消費税 {g.rate}%)</span><span>{yen(g.tax)}</span></div>
    </div>
  ));
  const foot = (
    <>
      {has8 && <div className="rc-sub" style={{ marginTop: 8 }}>※ は軽減税率（8%）対象品目です</div>}
      {o.footerNote && <div className="rc-c" style={{ marginTop: 10, whiteSpace: "pre-wrap" }}>{o.footerNote}</div>}
    </>
  );
  const lineSimple = (it, i) => (
    <div key={i}>
      <div className="rc-row"><span>{it.name}{it.rate === 8 ? " ※" : ""}</span><span>{yen(it.amount)}</span></div>
      {it.qty > 1 && <div className="rc-sub">　{yen(it.price)} × {it.qty}</div>}
    </div>
  );

  const lineLead = (it, i) => <div key={i} className="rc-row" style={{ alignItems: "baseline" }}><span>{it.name}{it.rate === 8 ? " ※" : ""}{it.qty > 1 ? ` ×${it.qty}` : ""}</span><i className="rc-dots" /><span>{yen(it.amount)}</span></div>;
  let body;
  if (L === 6) {
    body = (
      <>
        {head}{hr}{meta}
        <div className="rc-c rc-sub">お会計</div>
        <div className="rc-total6">{yen(sale.total)}</div>
        {hr}{sale.items.map(lineSimple)}{hr}{taxLines}{hr}{pay}{foot}
      </>
    );
  } else if (L === 7) {
    body = (
      <>
        {head}<div className="rc-hr" />{meta}<div className="rc-hr" />
        <table className="rc-tbl rc-bd">
          <thead><tr><th>品名</th><th>数量</th><th>金額</th></tr></thead>
          <tbody>
            {sale.items.map((it, i) => <tr key={i}><td>{it.name}{it.rate === 8 ? " ※" : ""}</td><td>{it.qty}</td><td>{yen(it.amount)}</td></tr>)}
            <tr><td colSpan={2} style={{ textAlign: "left", fontWeight: 800 }}>合計</td><td style={{ fontWeight: 800 }}>{yen(sale.total)}</td></tr>
            {groups.map((g) => <tr key={g.rate}><td colSpan={2} style={{ textAlign: "left" }}>{g.rate}%対象（内消費税 {yen(g.tax)}）</td><td>{yen(g.gross)}</td></tr>)}
          </tbody>
        </table>
        <div style={{ height: 6 }} />{pay}{foot}
      </>
    );
  } else if (L === 8) {
    body = (
      <>
        {head}{meta}<div className="rc-hr2" />
        {sale.items.map((it, i) => <div key={i} className="rc-row"><span>{it.qty}× {it.name}{it.rate === 8 ? " ※" : ""}</span><span>{yen(it.amount)}</span></div>)}
        <div className="rc-hr2" />
        <div className="rc-row rc-b rc-big"><span>合計</span><span>{yen(sale.total)}</span></div>
        {groups.length > 0 && <div className="rc-sub">{groups.map((g) => `${g.rate}%対象 ${yen(g.gross)}（内税 ${yen(g.tax)}）`).join("　")}</div>}
        {pay}{foot}
      </>
    );
  } else if (L === 9) {
    const deco = <div className="rc-deco">★☆★☆★☆★☆★☆★☆</div>;
    body = (
      <>
        {head}{deco}
        <div className="rc-c">{stamp}{o.showNo ? `　No.${sale.no}` : ""}</div>
        <div className="rc-c">{kind}{o.showStaff ? `　担当 ${sale.staff}` : ""}</div>
        {deco}
        {sale.items.map((it, i) => <div key={i} className="rc-c" style={{ margin: "3px 0" }}><div>{it.name}{it.rate === 8 ? " ※" : ""}</div><div className="rc-sub">{yen(it.price)} × {it.qty}　＝　{yen(it.amount)}</div></div>)}
        {deco}
        <div className="rc-c rc-b rc-big">合計　{yen(sale.total)}</div>
        {groups.map((g) => <div key={g.rate} className="rc-c rc-sub">{g.rate}%対象 {yen(g.gross)}（内消費税 {yen(g.tax)}）</div>)}
        {hr}{pay}{foot}
      </>
    );
  } else if (L === 10) {
    body = (
      <>
        {head}{hr}{meta}{hr}
        {sale.items.map(lineLead)}
        {hr}
        <div className="rc-row rc-b rc-big" style={{ alignItems: "baseline" }}><span>合計</span><i className="rc-dots" /><span>{yen(sale.total)}</span></div>
        {taxLines}{hr}{pay}{foot}
      </>
    );
  } else if (L === 2) {
    body = (
      <>
        {head}{hr}{meta}{hr}
        {sale.items.map(lineSimple)}
        {hr}
        <div className="rc-row rc-b rc-big"><span>合計</span><span>{yen(sale.total)}</span></div>
        {groups.length > 0 && <div className="rc-sub">{groups.map((g) => `${g.rate}%対象 ${yen(g.gross)}（内税 ${yen(g.tax)}）`).join("　")}</div>}
        {pay}{foot}
      </>
    );
  } else if (L === 3) {
    body = (
      <>
        {head}{hr}{meta}{hr}
        {sale.items.map(lineSimple)}
        {hr}
        <div className="rc-row rc-b rc-xl"><span>合計</span><span>{yen(sale.total)}</span></div>
        {taxLines}{hr}{pay}{foot}
      </>
    );
  } else if (L === 4) {
    body = (
      <>
        {head}<div className="rc-hr" />{meta}<div className="rc-hr" />
        <table className="rc-tbl">
          <thead><tr><th>品名</th><th>数量</th><th>単価</th><th>金額</th></tr></thead>
          <tbody>
            {sale.items.map((it, i) => <tr key={i}><td>{it.name}{it.rate === 8 ? " ※" : ""}</td><td>{it.qty}</td><td>{yen(it.price)}</td><td>{yen(it.amount)}</td></tr>)}
          </tbody>
        </table>
        <div className="rc-hr" />
        <div className="rc-row rc-b rc-big"><span>合計</span><span>{yen(sale.total)}</span></div>
        <table className="rc-tbl" style={{ marginTop: 4 }}>
          <thead><tr><th>税率</th><th>対象額（税込）</th><th>内消費税</th></tr></thead>
          <tbody>{groups.map((g) => <tr key={g.rate}><td>{g.rate}%{g.rate === 8 ? "軽減" : ""}</td><td>{yen(g.gross)}</td><td>{yen(g.tax)}</td></tr>)}</tbody>
        </table>
        <div className="rc-hr" />{pay}{foot}
      </>
    );
  } else if (L === 5) {
    body = (
      <div className="rc-frame">
        {head}
        <div className="rc-c rc-b" style={{ margin: "6px 0", letterSpacing: 4 }}>お 会 計</div>
        <div className="rc-box">
          <div className="rc-row rc-b"><span>{kind}</span>{o.showNo && <span>No.{sale.no}</span>}</div>
          <div className="rc-row"><span>{stamp}</span>{o.showStaff && <span>担当 {sale.staff}</span>}</div>
        </div>
        <div className="rc-eq">＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝</div>
        {sale.items.map(lineSimple)}
        <div className="rc-eq">＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝</div>
        <div className="rc-box rc-row rc-b rc-big"><span>合計</span><span>{yen(sale.total)}</span></div>
        {taxLines}{hr}{pay}{foot}
      </div>
    );
  } else {
    body = (
      <>
        {head}{hr}{meta}{hr}
        {sale.items.map(lineSimple)}
        {hr}
        <div className="rc-row rc-b rc-big"><span>合計</span><span>{yen(sale.total)}</span></div>
        {taxLines}{hr}{pay}{foot}
      </>
    );
  }
  return (
    <div className={`receipt rc-w${o.paper} rc-f${o.font}`}>
      {tag && <div className="rc-c rc-b" style={{ marginBottom: 4 }}>{tag}</div>}
      {receiptBox}
      {body}
    </div>
  );
}

// 設定画面のプレビュー用サンプル
export const SAMPLE_SALE = {
  no: "0123", createdAt: Date.now(), mode: "dinein", tableName: "テーブル3", staff: "山田", voided: false,
  items: [
    { name: "生ビール", price: 600, qty: 2, amount: 1200, rate: 10 },
    { name: "唐揚げ定食", price: 980, qty: 1, amount: 980, rate: 10 },
    { name: "お弁当（持ち帰り）", price: 540, qty: 1, amount: 540, rate: 8 },
  ],
  groups: [{ rate: 10, base: 1982, gross: 2180, tax: 198 }, { rate: 8, base: 500, gross: 540, tax: 40 }],
  total: 2720, method: "現金", tendered: 3000, change: 280,
};
