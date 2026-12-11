import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { loadProfile } from "../../shared/print/PrintDoc.jsx";
import { yen } from "../../shared/tax.js";

// 80mm幅のレシート。適格簡易請求書の記載事項（発行者名・登録番号・取引年月日・内容・税率ごとの対価と税額）を満たす。
export default function Receipt({ sale, onClose, recipient }) {
  const [p, setP] = useState({});
  const [rcp, setRcp] = useState(recipient);
  useEffect(() => {
    loadProfile().then(setP);
    document.body.classList.add("printing");
    return () => document.body.classList.remove("printing");
  }, []);
  const d = new Date(sale.createdAt);
  const stamp = `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return createPortal(
    <div className="print-root">
      <div className="print-bar">
        <span className="print-hint">レシートプリンタ・通常プリンタどちらでも印刷できます</span>
        <button className="btn-ghost" onClick={() => { const n = window.prompt("領収書の宛名（空欄でも可）", rcp || ""); if (n !== null) setRcp(n); }}>{rcp === undefined ? "領収書にする" : "宛名を変更"}</button>
        {rcp !== undefined && <button className="btn-ghost" onClick={() => setRcp(undefined)}>レシートに戻す</button>}
        <button className="btn-ghost" onClick={onClose}>閉じる</button>
        <button className="btn-primary" onClick={() => window.print()}>印刷</button>
      </div>
      <div className="receipt">
        {rcp !== undefined && (
          <div style={{ marginBottom: 8 }}>
            <div className="rc-c rc-b rc-big">領　収　書</div>
            <div className="rc-row" style={{ marginTop: 6 }}><span style={{ borderBottom: "1px solid #000", minWidth: 120 }}>{rcp || "　　　　　　"} 様</span></div>
            <div className="rc-row rc-b rc-big"><span>金額</span><span>{yen(sale.total)}</span></div>
            <div className="rc-sub">但し お品代として　上記正に領収いたしました</div>
            {sale.total >= 50000 && <div className="rc-sub">※ 5万円以上の領収書には収入印紙が必要な場合があります</div>}
          </div>
        )}
        <div className="rc-c rc-b">{p.companyName}</div>
        {p.address && <div className="rc-c">{p.address}</div>}
        {p.tel && <div className="rc-c">TEL {p.tel}</div>}
        {p.invoiceNo && <div className="rc-c">登録番号 {p.invoiceNo}</div>}
        {sale.voided && <div className="rc-c rc-b rc-big">【取消済】</div>}
        <div className="rc-hr" />
        <div className="rc-row"><span>{stamp}</span><span>No.{sale.no}</span></div>
        <div className="rc-row"><span>{sale.mode === "takeout" ? "持ち帰り" : "店内"}{sale.tableName ? `（${sale.tableName}）` : ""}</span><span>担当 {sale.staff}</span></div>
        <div className="rc-hr" />
        {sale.items.map((it, i) => (
          <div key={i}>
            <div className="rc-row"><span>{it.name}{it.rate === 8 ? " ※" : ""}</span><span>{yen(it.amount)}</span></div>
            {it.qty > 1 && <div className="rc-sub">　{yen(it.price)} × {it.qty}</div>}
          </div>
        ))}
        <div className="rc-hr" />
        <div className="rc-row rc-b rc-big"><span>合計</span><span>{yen(sale.total)}</span></div>
        {sale.groups.filter((g) => g.base > 0).map((g) => (
          <div key={g.rate}>
            <div className="rc-row"><span>{g.rate}%対象{g.rate === 8 ? "（軽減）" : ""}</span><span>{yen(g.gross)}</span></div>
            <div className="rc-row"><span>　(内消費税 {g.rate}%)</span><span>{yen(g.tax)}</span></div>
          </div>
        ))}
        <div className="rc-hr" />
        {sale.payments ? sale.payments.map((x, i) => <div className="rc-row" key={i}><span>{x.method}</span><span>{yen(x.method === "現金" ? (x.tendered ?? x.amount) : x.amount)}</span></div>)
          : <div className="rc-row"><span>{sale.method}</span><span>{yen(sale.method === "現金" ? sale.tendered : sale.total)}</span></div>}
        {(sale.method === "現金" || sale.payments) && sale.change > 0 && <div className="rc-row"><span>お釣り</span><span>{yen(sale.change)}</span></div>}
        {sale.items.some((x) => x.rate === 8) && <div className="rc-sub" style={{ marginTop: 8 }}>※ は軽減税率（8%）対象品目です</div>}
        <div className="rc-c" style={{ marginTop: 10 }}>ありがとうございました</div>
      </div>
    </div>,
    document.body
  );
}
