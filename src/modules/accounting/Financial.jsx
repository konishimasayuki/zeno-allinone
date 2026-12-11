import { useEffect, useMemo, useState } from "react";

const ACCENT = "#0B6E52";
const yen = (n) => "¥" + (Math.round(Number(n)) || 0).toLocaleString();
const get = (u) => fetch(u, { credentials: "include" }).then((r) => r.json());
const jst = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
const pct = (a, b) => (b ? Math.round((a / b) * 100) + "%" : "—");

// 期の開始日（4月始まり）と、月数
function period() {
  const t = jst(), y = +t.slice(0, 4), m = +t.slice(5, 7);
  const sy = m >= 4 ? y : y - 1;
  const months = (y - sy) * 12 + m - 4 + 1;
  return { from: `${sy}-04-01`, to: t, pFrom: `${sy - 1}-04-01`, pTo: `${y - 1}${t.slice(4)}`, months, sy };
}
const loadReport = async (from, to) => { const j = await get(`/api/accounting/journal/report?from=${from}&to=${to}`); return j.ok ? j.data : null; };

export default function Financial() {
  const P = useMemo(period, []);
  const [tab, setTab] = useState("pl");
  const [cur, setCur] = useState(null);
  const [prev, setPrev] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      let c = await loadReport(P.from, P.to);
      if (c && c.journalCount === 0) { await fetch("/api/accounting/journal/seed", { method: "POST", credentials: "include" }); c = await loadReport(P.from, P.to); }
      setCur(c); setPrev(await loadReport(P.pFrom, P.pTo)); setLoading(false);
    })();
  }, []);

  function csv() {
    const pl = cur.pl, pp = prev?.pl || {}, b = cur.budget || {};
    const rows = [["損益計算書", `${P.from}〜${P.to}`], ["科目", "当期", "前年同期", "差", "予算"],
      ["売上高", pl.sales, pp.sales || 0, pl.sales - (pp.sales || 0), (b.sales || 0) * P.months], ["売上原価", pl.cogs, pp.cogs || 0, pl.cogs - (pp.cogs || 0), (b.cogs || 0) * P.months],
      ["売上総利益", pl.grossProfit, pp.grossProfit || 0, pl.grossProfit - (pp.grossProfit || 0), ""], ["販売費及び一般管理費", pl.sga, pp.sga || 0, pl.sga - (pp.sga || 0), (b.sga || 0) * P.months],
      ["営業利益", pl.operatingProfit, pp.operatingProfit || 0, pl.operatingProfit - (pp.operatingProfit || 0), ""], ["当期純利益", pl.netIncome, pp.netIncome || 0, pl.netIncome - (pp.netIncome || 0), ""]];
    const blob = new Blob(["﻿" + rows.map((r) => r.map((v) => `"${v}"`).join(",")).join("\r\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `財務三表_${P.to}.csv`; a.click();
  }

  return (
    <div className="page ledger">
      <div className="ledger-top">
        <div><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>財務三表（損益・貸借・キャッシュフロー）</h2><span className="muted">{P.sy}年4月〜{jst().slice(0, 7).replace("-", "年")}月（{P.months}か月）</span></div>
        {cur && <><button className="btn-ghost sm" onClick={csv}>Excel出力</button><button className="btn-primary sm" style={{ background: ACCENT }} onClick={() => window.print()}>PDF出力</button></>}
      </div>
      <div className="tabs">
        {[["pl", "損益計算書"], ["bs", "貸借対照表"], ["cf", "キャッシュフロー"], ["dept", "部門別"]].map(([k, l]) => (
          <button key={k} className={"tab" + (tab === k ? " on" : "")} onClick={() => setTab(k)} style={tab === k ? { background: ACCENT, borderColor: ACCENT } : undefined}>{l}</button>
        ))}
      </div>
      {loading ? <p className="muted">読み込み中…</p> : !cur || cur.journalCount === 0 ? (
        <div className="placeholder" style={{ borderColor: ACCENT }}><p><b>仕訳データがありません。</b></p><p className="muted">「仕訳日記帳」で仕訳を登録すると、財務三表が自動生成されます。</p></div>
      ) : tab === "pl" ? <PL cur={cur} prev={prev} P={P} /> : tab === "bs" ? <BS bs={cur.bs} /> : tab === "cf" ? <CF cf={cur.cf} net={cur.pl.netIncome} /> : <Dept dept={cur.dept} />}
      <p className="muted" style={{ fontSize: 11.5, marginTop: 10 }}>登録済みの仕訳から自動集計した概算です（決算整理・税効果等は未反映）。前年同期は前年の同じ期間、予算は月あたりの予算×経過月数です。</p>
    </div>
  );
}

function PL({ cur, prev, P }) {
  const pl = cur.pl, pp = prev?.pl || null, b = cur.budget;
  const bud = (k) => (b ? (b[k] || 0) * P.months : null);
  const budGross = b ? bud("sales") - bud("cogs") : null, budOp = b ? budGross - bud("sga") : null;
  const rows = [
    ["売上高", pl.sales, pp?.sales, bud("sales")], ["売上原価", pl.cogs, pp?.cogs, bud("cogs")], ["売上総利益", pl.grossProfit, pp?.grossProfit, budGross, true],
    ["販売費及び一般管理費", pl.sga, pp?.sga, bud("sga")], ["営業利益", pl.operatingProfit, pp?.operatingProfit, budOp, true], ["当期純利益", pl.netIncome, pp?.netIncome, null, true],
  ];
  const ym = Object.keys(cur.monthly).filter((m) => m >= P.from.slice(0, 7)).sort().slice(-8);
  const prof = ym.map((m) => (cur.monthly[m].sales - cur.monthly[m].expense) / 10000);
  const max = Math.max(1, ...prof.map(Math.abs));
  const rate = pl.sales ? Math.round((pl.operatingProfit / pl.sales) * 1000) / 10 : 0;
  const yoy = pp?.operatingProfit ? Math.round((pl.operatingProfit / pp.operatingProfit - 1) * 1000) / 10 : null;
  return (
    <div className="sl-grid2">
      <div className="sl-card"><h4>損益計算書（{P.from.slice(0, 7).replace("-", "年")}月〜{P.to.slice(0, 7).replace("-", "年")}月）</h4>
        <table className="sl-tbl" style={{ cursor: "default" }}>
          <thead><tr><th>科目</th><th className="num">当期</th><th className="num">前年同期</th><th className="num">差</th><th className="num">前年比</th><th className="num">予算比</th></tr></thead>
          <tbody>{rows.map(([n, v, p, bv, strong]) => (
            <tr key={n} style={strong ? { fontWeight: 800 } : undefined}><td>{n}</td><td className="num">{yen(v)}</td><td className="num">{p == null ? "—" : yen(p)}</td>
              <td className="num">{p == null ? "—" : (v - p >= 0 ? "+" : "") + yen(v - p).replace("¥-", "-¥")}</td><td className="num">{p ? pct(v, p) : "—"}</td><td className="num">{bv ? pct(v, bv) : "—"}</td></tr>
          ))}</tbody>
        </table>
        <div className="pb-label" style={{ marginTop: 14 }}>内訳</div>
        {pl.rows.map((r) => <div key={r.code} className="fs-detail"><span>{r.name}<small className="muted">（{r.sub}）</small></span><span>{yen(r.balance)}</span></div>)}
      </div>
      <div>
        <div className="sl-card"><h4>利益の推移（万円）</h4>
          <div className="sl-chart">{prof.map((v, i) => <div key={ym[i]}><small style={{ fontSize: 10 }}>{Math.round(v)}</small><i style={{ height: `${Math.max(2, Math.abs(v) / max * 80)}%`, background: v < 0 ? "#B23A48" : ACCENT }} /><span>{Number(ym[i].slice(5))}月</span></div>)}</div>
        </div>
        <div className="sl-card"><h4>AIのひとこと</h4>
          <p style={{ fontSize: 13, lineHeight: 1.7, margin: 0 }}>営業利益率は{rate}%です。{yoy !== null ? `前年同期より営業利益は${yoy >= 0 ? "+" : ""}${yoy}%の変化です。` : ""}{pl.sales && pl.sga / pl.sales > 0.4 ? "販売費及び一般管理費の売上比が高めです。内訳を確認してください。" : "販管費の比率は落ち着いています。"}{bud("sales") && pl.sales < bud("sales") ? " 売上が予算を下回っています。" : ""}</p>
        </div>
      </div>
    </div>
  );
}

const Line = ({ l, v, strong, indent }) => <div className={"fs-row" + (strong ? " strong" : "")} style={indent ? { paddingLeft: 20 } : undefined}><span>{l}</span><span>{yen(v)}</span></div>;

function BS({ bs }) {
  return (
    <div className="fs-sheet">
      <div className="fs-title">貸借対照表</div>
      <div className="bs-cols">
        <div className="bs-col"><div className="bs-h">資産の部</div>
          {bs.asset.map((a) => <div key={a.code} className="fs-detail"><span>{a.name}</span><span>{yen(a.balance)}</span></div>)}
          <div className="fs-row strong"><span>資産合計</span><span>{yen(bs.assetTotal)}</span></div></div>
        <div className="bs-col"><div className="bs-h">負債の部</div>
          {bs.liability.map((a) => <div key={a.code} className="fs-detail"><span>{a.name}</span><span>{yen(a.balance)}</span></div>)}
          <div className="fs-row"><span>負債合計</span><span>{yen(bs.liabTotal)}</span></div>
          <div className="bs-h" style={{ marginTop: 10 }}>純資産の部</div>
          {bs.equity.map((a) => <div key={a.code} className="fs-detail"><span>{a.name}</span><span>{yen(a.balance)}</span></div>)}
          <div className="fs-detail"><span>利益剰余金（累計）</span><span>{yen(bs.netIncome)}</span></div>
          <div className="fs-row"><span>純資産合計</span><span>{yen(bs.equityTotal)}</span></div>
          <div className="fs-row strong"><span>負債・純資産合計</span><span>{yen(bs.liabTotal + bs.equityTotal)}</span></div></div>
      </div>
      <div className={"bs-check " + (bs.balanced ? "ok" : "ng")}>{bs.balanced ? "✓ 貸借一致（資産 = 負債 + 純資産）" : "貸借不一致"}</div>
    </div>
  );
}

function CF({ cf, net }) {
  return (
    <div className="fs-sheet">
      <div className="fs-title">キャッシュ・フロー計算書（簡易・直接法）</div>
      <Line l="期首 現金・預金" v={cf.start} />
      <Line l="営業活動によるキャッシュ・フロー" v={cf.operating} indent />
      <Line l="投資活動によるキャッシュ・フロー" v={cf.investing} indent />
      <Line l="財務活動によるキャッシュ・フロー" v={cf.financing} indent />
      <div className="fs-net"><span>期末 現金・預金</span><span>{yen(cf.cashEnd)}</span></div>
      <p className="muted" style={{ fontSize: 12, marginTop: 12, lineHeight: 1.7 }}>現金・預金が動いた仕訳を、相手科目で分類しています（固定資産→投資、借入・資本金→財務、それ以外→営業）。当期純利益は {yen(net)} です。</p>
    </div>
  );
}

function Dept({ dept }) {
  const rows = Object.entries(dept).map(([n, v]) => [n, v.sales, v.expense, v.sales - v.expense]).sort((a, b) => b[3] - a[3]);
  return (
    <div className="sl-card"><h4>部門別の損益</h4>
      <table className="sl-tbl" style={{ cursor: "default" }}><thead><tr><th>部門</th><th className="num">収益</th><th className="num">費用</th><th className="num">損益</th></tr></thead>
        <tbody>{rows.map(([n, s, e, p]) => <tr key={n}><td><b>{n}</b></td><td className="num">{yen(s)}</td><td className="num">{yen(e)}</td><td className="num" style={{ color: p < 0 ? "#B23A48" : undefined }}>{yen(p)}</td></tr>)}</tbody></table>
      <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>仕訳に部門を付けると、ここで部門ごとに集計されます（部門のない仕訳は「共通」）。</p>
    </div>
  );
}
