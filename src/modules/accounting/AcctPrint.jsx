import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { loadProfile } from "../../shared/print/PrintDoc.jsx";

// 会計の印刷帳票（弥生会計の印刷レイアウトをまねる）
//  ・A4（縦／横）、左上に事業所名、中央に帳票名と期間、右上に「頁」と処理日
//  ・罫線は細い横線だけ、科目区分は [流動資産] ／ [流動資産] 計 の形、ページごとに見出しを繰り返す
//  ・「マイナス値の印刷」を -9,999 ／ △9,999 ／ ▲9,999 から選べる、ページ番号・事業所名・処理日の出力も選べる
//  columns: [{ label, num?: true, w?: "22mm" }]  rows: [{ kind: "head"|"acct"|"sum"|"total"|"row", level?: 0.., c: [セル…] }]
//   num の列は数値（null/"" は空欄）、それ以外は文字列
const MINUS = [["-", "-9,999"], ["△", "△9,999"], ["▲", "▲9,999"]];
const jpDate = (d) => `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;

export default function AcctPrint({ title, period, note, columns, rows, landscape: land0 = false, perPage, rules = false, direct = false, onClose }) {
  const [p, setP] = useState(null);
  const [land, setLand] = useState(land0);
  const [minus, setMinus] = useState("△");
  const [showCo, setShowCo] = useState(true);
  const [showPage, setShowPage] = useState(true);
  const [showDate, setShowDate] = useState(true);

  useEffect(() => {
    loadProfile().then(setP);
    document.body.classList.add("printing");
    const prev = document.title; document.title = title;
    return () => { document.body.classList.remove("printing"); document.title = prev; };
  }, [title]);
  // direct：プレビューを出さず、そのまま端末の印刷画面を開く（閉じたら onClose）
  const closeRef = useRef(onClose); closeRef.current = onClose;
  useEffect(() => {
    if (!direct || !p) return;
    const done = () => closeRef.current?.();
    window.addEventListener("afterprint", done, { once: true });
    const t = setTimeout(() => window.print(), 80);
    return () => { clearTimeout(t); window.removeEventListener("afterprint", done); };
  }, [direct, p]);
  // 用紙の向きは印刷時の @page に反映
  useEffect(() => {
    const st = document.createElement("style");
    st.textContent = `@media print{@page{size:A4 ${land ? "landscape" : "portrait"};margin:10mm 10mm}}`;
    document.head.appendChild(st);
    return () => st.remove();
  }, [land]);

  const fmt = (n) => {
    if (n === null || n === undefined || n === "") return "";
    const v = Math.round(Number(n) || 0);
    if (v < 0) return minus === "-" ? `-${(-v).toLocaleString()}` : `${minus}${(-v).toLocaleString()}`;
    return v.toLocaleString();
  };
  const per = perPage || (land ? 28 : 42);
  const pages = useMemo(() => {
    const out = [];
    for (let i = 0; i < rows.length; i += per) out.push(rows.slice(i, i + per));
    return out.length ? out : [[]];
  }, [rows, per]);
  const today = jpDate(new Date());

  return createPortal(
    <div className={"print-root" + (direct ? " ap-direct" : "")}>
      <div className="print-bar ap-bar">
        <div className="ap-opts">
          <label>用紙 <select value={land ? "l" : "p"} onChange={(e) => setLand(e.target.value === "l")}><option value="p">A4 縦</option><option value="l">A4 横</option></select></label>
          <label>マイナス値 <select value={minus} onChange={(e) => setMinus(e.target.value)}>{MINUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label><input type="checkbox" checked={showCo} onChange={(e) => setShowCo(e.target.checked)} />事業所名</label>
          <label><input type="checkbox" checked={showPage} onChange={(e) => setShowPage(e.target.checked)} />頁</label>
          <label><input type="checkbox" checked={showDate} onChange={(e) => setShowDate(e.target.checked)} />処理日</label>
        </div>
        <button className="btn-ghost" onClick={onClose}>閉じる</button>
        <button className="btn-primary" onClick={() => window.print()}>印刷 / PDF保存</button>
      </div>

      <div className={"ap-sheet" + (land ? " land" : "")}>
        {pages.map((pg, pi) => (
          <section className="ap-page" key={pi}>
            <header className="ap-head">
              <div className="ap-co">{showCo ? p?.companyName || "" : ""}</div>
              <div className="ap-title"><h1>{title.split("").join(" ")}</h1>{period && <div className="ap-period">{period}</div>}</div>
              <div className="ap-pg">{showPage && <div>頁　{pi + 1}</div>}{showDate && <div>{today}</div>}</div>
            </header>
            <table className={"ap-tbl" + (rules ? " rules" : "") + (columns.length > 12 ? " xs" : columns.length > 8 ? " sm" : "")}>
              <colgroup>{columns.map((c, i) => <col key={i} style={c.w ? { width: c.w } : undefined} />)}</colgroup>
              <thead><tr>{columns.map((c, i) => <th key={i} className={c.num ? "n" : ""}>{c.label}</th>)}</tr></thead>
              <tbody>
                {pg.map((r, ri) => (
                  <tr key={ri} className={`k-${r.kind || "row"}`}>
                    {columns.map((c, ci) => (
                      <td key={ci} className={c.num ? "n" : ""} style={ci === 0 && r.level ? { paddingLeft: `${r.level * 3.2 + 1}mm` } : undefined}>
                        {c.num ? fmt(r.c[ci]) : r.c[ci] ?? ""}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {pi === pages.length - 1 && note && <div className="ap-note">{note}</div>}
          </section>
        ))}
      </div>
    </div>,
    document.body
  );
}
