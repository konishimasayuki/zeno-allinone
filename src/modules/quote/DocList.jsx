import { useEffect, useState } from "react";
import { yen, calcTax } from "../../shared/tax.js";
import PrintDoc, { fmtDate, loadProfile } from "../../shared/print/PrintDoc.jsx";

const ACCENT = "#C2410C";
const LABEL = { quote: "見積書", invoice: "請求書", delivery: "納品書" };
const STATUSES = { quote: ["下書き", "提出済み", "受注", "失注", "請求済み"], invoice: ["未入金", "一部入金", "入金済み"], delivery: ["納品済み", "請求済み"] };
const today = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const blankItem = () => ({ name: "", qty: 1, unit: "", price: 0, rate: 10 });

export default function DocList({ type: type0, onBack, onSwitch, prefill }) {
  const [typeS, setTypeS] = useState(type0);
  const type = typeS;
  const switchT = (t) => { setTypeS(t); onSwitch && onSwitch(t); };
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [printing, setPrinting] = useState(null);

  async function load() {
    const r = await fetch(`/api/quote/docs?type=${type}`, { credentials: "include" });
    const j = await r.json();
    setList(j.ok ? j.data : []);
    setLoading(false);
  }
  useEffect(() => { setLoading(true); load(); }, [type]);
  useEffect(() => { if (prefill) setEditing({ type, customerName: prefill.customerName || "", customerId: prefill.customerId || "", customerAddress: "", subject: prefill.title || "", issueDate: today(), dueDate: "", note: "", items: [{ ...blankItem(), name: prefill.title || "", price: prefill.amount || 0 }], isNew: true }); }, []);

  function openNew() {
    setEditing({ type, customerName: "", customerAddress: "", subject: "", issueDate: today(), dueDate: "", note: "", items: [blankItem()], isNew: true });
  }

  return (
    <div className="page ledger">
      <div className="ledger-top">
                <h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>{LABEL[type]}</h2>
        <button className="btn-primary sm" onClick={openNew}>＋ {LABEL[type]}を作成</button>
      </div>
      <div className="tabs">
        {["quote", "invoice", "delivery"].map((t) => (
          <button key={t} className={"tab" + (type === t ? " on" : "")} onClick={() => switchT(t)}>{LABEL[t]}</button>
        ))}
      </div>

      {loading ? <p className="muted">読み込み中…</p> : list.length === 0 ? (
        <div className="placeholder"><p><b>{LABEL[type]}がまだありません。</b></p><p className="muted">「＋ {LABEL[type]}を作成」から作れます。</p></div>
      ) : (
        <div className="cust-list">
          {list.map((d) => (
            <button key={d.id} className="cust-row" onClick={() => setEditing(d)}>
              <div className="cust-main">
                <span className="cust-code">{d.no}</span>
                <span className="cust-name">{d.customerName}</span>
                <span className="status st-prospect">{d.status}</span>
                <span style={{ marginLeft: "auto", fontWeight: 800 }}>{yen(d.total)}</span>
              </div>
              <div className="cust-sub">発行 {d.issueDate}{d.dueDate ? ` ／ 期限 ${d.dueDate}` : ""} ／ {d.subject || "—"}</div>
            </button>
          ))}
        </div>
      )}

      {editing && (
        <DocForm
          initial={editing}
          onClose={() => setEditing(null)}
          onDone={() => { setEditing(null); load(); }}
          onPrint={(d) => setPrinting(d)}
          onSwitch={switchT}
        />
      )}
      {printing && <DocPrint doc={printing} onClose={() => setPrinting(null)} />}
    </div>
  );
}

function DocForm({ initial, onClose, onDone, onPrint, onSwitch }) {
  const isNew = !!initial.isNew;
  const type = initial.type;
  const [f, setF] = useState({
    customerId: initial.customerId || "", customerName: initial.customerName || "", customerAddress: initial.customerAddress || "", subject: initial.subject || "",
    issueDate: initial.issueDate || today(), dueDate: initial.dueDate || "", note: initial.note || "", status: initial.status || STATUSES[type][0],
    items: (initial.items && initial.items.length ? initial.items : [blankItem()]).map((x) => ({ ...x })),
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const setItem = (i, k, v) => setF((p) => ({ ...p, items: p.items.map((x, n) => (n === i ? { ...x, [k]: v } : x)) }));
  const calc = calcTax(f.items.filter((x) => x.name));

  async function save() {
    setErr("");
    if (!f.customerName.trim()) return setErr("宛先を入力してください");
    const items = f.items.filter((x) => x.name.trim());
    if (items.length === 0) return setErr("明細を1行以上入力してください");
    setBusy(true);
    const url = isNew ? "/api/quote/docs" : `/api/quote/docs/${initial.id}`;
    const r = await fetch(url, {
      method: isNew ? "POST" : "PUT", credentials: "include", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...f, items, type }),
    });
    const j = await r.json();
    setBusy(false);
    if (!j.ok) return setErr("保存に失敗しました");
    return j.data;
  }
  async function saveClose() { const d = await save(); if (d) onDone(); }
  async function savePrint() { const d = await save(); if (d) { onPrint(d); onDone(); } }
  async function toInvoice() {
    if (!confirm("この見積書から請求書を作成しますか？")) return;
    setBusy(true);
    const r = await fetch(`/api/quote/docs/${initial.id}`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "toInvoice" }) });
    const j = await r.json();
    setBusy(false);
    if (j.ok) { onDone(); onSwitch("invoice"); } else setErr("変換に失敗しました");
  }
  async function remove() {
    if (!confirm(`${initial.no} を削除しますか？`)) return;
    await fetch(`/api/quote/docs/${initial.id}`, { method: "DELETE", credentials: "include" });
    onDone();
  }

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal wide doc-modal" onClick={(e) => e.stopPropagation()}>
        <h3>{isNew ? `${LABEL[type]}を作成` : `${initial.no}　${LABEL[type]}`}</h3>
        <div className="form2">
          <label className="fld"><span>宛先（会社名・氏名）</span><input value={f.customerName} onChange={(e) => set("customerName", e.target.value)} /></label>
          <label className="fld"><span>件名</span><input value={f.subject} onChange={(e) => set("subject", e.target.value)} /></label>
          <label className="fld wide-col"><span>宛先住所</span><input value={f.customerAddress} onChange={(e) => set("customerAddress", e.target.value)} /></label>
          <label className="fld"><span>発行日</span><input type="date" value={f.issueDate} onChange={(e) => set("issueDate", e.target.value)} /></label>
          <label className="fld"><span>{type === "invoice" ? "支払期限" : "有効期限"}</span><input type="date" value={f.dueDate} onChange={(e) => set("dueDate", e.target.value)} /></label>
          <label className="fld"><span>状況</span>
            <select value={f.status} onChange={(e) => set("status", e.target.value)}>{STATUSES[type].map((s) => <option key={s}>{s}</option>)}</select></label>
        </div>

        <div className="items-head"><b>明細</b><span className="muted">税率は品目ごとに選択（8%は軽減税率の飲食料品・新聞）</span></div>
        <div className="items">
          {f.items.map((it, i) => (
            <div className="item-row" key={i}>
              <input className="i-name" placeholder="品名" value={it.name} onChange={(e) => setItem(i, "name", e.target.value)} />
              <input className="i-num" type="number" min="0" inputMode="decimal" value={it.qty} onChange={(e) => setItem(i, "qty", e.target.value)} />
              <input className="i-unit" placeholder="単位" value={it.unit || ""} onChange={(e) => setItem(i, "unit", e.target.value)} />
              <input className="i-num" type="number" min="0" inputMode="numeric" value={it.price} onChange={(e) => setItem(i, "price", e.target.value)} />
              <select className="i-rate" value={it.rate} onChange={(e) => setItem(i, "rate", Number(e.target.value))}>
                <option value={10}>10%</option><option value={8}>8%※</option>
              </select>
              <span className="i-amt">{yen(Math.round((Number(it.qty) || 0) * (Number(it.price) || 0)))}</span>
              <button className="i-del" aria-label="行を削除" onClick={() => setF((p) => ({ ...p, items: p.items.length > 1 ? p.items.filter((_, n) => n !== i) : [blankItem()] }))}>×</button>
            </div>
          ))}
        </div>
        <button className="btn-ghost" onClick={() => setF((p) => ({ ...p, items: [...p.items, blankItem()] }))}>＋ 行を追加</button>

        <table className="sum-tbl">
          <tbody>
            {calc.groups.filter((g) => g.base > 0).map((g) => (
              <tr key={g.rate}><td>{g.rate}%対象{g.rate === 8 ? "（軽減）" : ""} {yen(g.net)}</td><td>消費税 {yen(g.tax)}</td></tr>
            ))}
            <tr className="grand"><td>合計（税込）</td><td>{yen(calc.total)}</td></tr>
          </tbody>
        </table>

        <label className="fld"><span>備考</span><textarea rows={2} value={f.note} onChange={(e) => set("note", e.target.value)} /></label>
        {err && <p className="login-err">{err}</p>}
        <div className="modal-actions">
          {!isNew && <button className="btn-ghost" onClick={remove} disabled={busy} style={{ marginRight: "auto", color: "#B23A48" }}>削除</button>}
          {!isNew && type === "quote" && <button className="btn-ghost" onClick={toInvoice} disabled={busy}>請求書にする</button>}
          <button className="btn-ghost" onClick={onClose}>閉じる</button>
          <button className="btn-ghost" onClick={() => window.open(`mailto:?subject=${encodeURIComponent(`【${LABEL[type]}】${f.subject || initial.no || ""}`)}&body=${encodeURIComponent(`${f.customerName} 御中\n\nいつもお世話になっております。\n${LABEL[type]}（${initial.no || "新規"}）をお送りします。合計 ${yen(calc.total)}（税込）\nPDFを添付してお送りください。`)}`)}>メールで送る</button>
          <button className="btn-ghost" onClick={savePrint} disabled={busy}>保存してPDF</button>
          <button className="btn-primary" onClick={saveClose} disabled={busy}>保存</button>
        </div>
      </div>
    </div>
  );
}

function DocPrint({ doc, onClose }) {
  const isInv = doc.type === "invoice";
  const hasReduced = doc.items.some((x) => x.rate === 8);
  const [bank, setBank] = useState("");
  useEffect(() => { loadProfile().then((p) => setBank(p.bankInfo || "")); }, []);
  return (
    <PrintDoc title={LABEL[doc.type]} docNo={doc.no} date={doc.issueDate} to={doc.customerName ? `${doc.customerName} 御中` : ""}
      meta={doc.dueDate ? [[isInv ? "支払期限" : "有効期限", fmtDate(doc.dueDate)]] : []} fileName={`${doc.no}_${doc.customerName}`} onClose={onClose}>
      {doc.subject && <p className="pd-subject">件名：{doc.subject}</p>}
      <div className="pd-grand top"><span>{isInv ? "ご請求金額（税込）" : doc.type === "delivery" ? "納品金額（税込）" : "お見積金額（税込）"}</span><span>{yen(doc.total)}</span></div>
      <table className="pd-table">
        <thead><tr><th>品名</th><th className="num">数量</th><th className="num">単価</th><th className="num">税率</th><th className="num">金額（税抜）</th></tr></thead>
        <tbody>
          {doc.items.map((it, i) => (
            <tr key={i}>
              <td>{it.name}{it.rate === 8 ? " ※" : ""}</td>
              <td className="num">{it.qty}{it.unit}</td>
              <td className="num">{yen(it.price)}</td>
              <td className="num">{it.rate}%</td>
              <td className="num">{yen(it.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table className="pd-sum">
        <tbody>
          {doc.groups.filter((g) => g.base > 0).map((g) => (
            <tr key={g.rate}><td>{g.rate}%対象（税抜）</td><td className="num">{yen(g.net)}</td><td>消費税</td><td className="num">{yen(g.tax)}</td></tr>
          ))}
          <tr className="sum"><td colSpan={2}>合計（税込）</td><td colSpan={2} className="num">{yen(doc.total)}</td></tr>
        </tbody>
      </table>
      {hasReduced && <p className="pd-note" style={{ marginTop: 8 }}>※ は軽減税率（8%）対象品目です。</p>}
      {isInv && bank && <p className="pd-note">【お振込先】{"\n"}{bank}</p>}
      {doc.note && <p className="pd-note">{doc.note}</p>}
    </PrintDoc>
  );
}
