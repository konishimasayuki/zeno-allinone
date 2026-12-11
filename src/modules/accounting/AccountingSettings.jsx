import { useEffect, useMemo, useState } from "react";
import { SIMPLE_TYPES, TAX_MODES } from "../../core/shared/FiscalTaxFields.jsx";
import AccountSelect from "./AccountSelect.jsx";

// 会計設定（弥生会計の「科目設定」「補助科目設定」「消費税設定」に相当）
const ACCENT = "#0B6E52";
const TYPES = [["asset", "資産"], ["liability", "負債"], ["equity", "純資産"], ["revenue", "収益"], ["expense", "費用"]];
const SUBS = { asset: ["流動資産", "固定資産", "繰延資産"], liability: ["流動負債", "固定負債"], equity: ["純資産"], revenue: ["売上高", "営業外収益", "特別利益"], expense: ["売上原価", "販管費", "営業外費用", "特別損失"] };
const PROTECTED = ["101", "102", "106", "111", "112", "113", "202", "203", "204", "205", "206", "211", "301", "302", "401", "501", "511", "512", "520"];
const call = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const ERR = {
  code_exists: "そのコードは既に使われています", name_exists: "同じ名前の科目（補助科目）が既にあります", invalid_code: "コードは英数字・ハイフンで10文字までです",
  invalid_name: "名前は1〜30文字で入力してください", missing: "コード・科目名・種別を入力してください",
  protected_code: "この科目のコードは、経費精算・給与・減価償却・消費税の自動仕訳で使っているため変えられません",
  protected: "この科目は決算書や資金の計算で使っているため削除できません（名前の変更・使用しないはできます）",
};
const errText = (j) => (j.error === "in_use" ? `仕訳で ${j.count} 件使われているため削除できません。「使用しない」にすると入力候補から外せます。` : ERR[j.error] || "保存できませんでした");

export default function AccountingSettings() {
  const [tab, setTab] = useState(() => { try { return localStorage.getItem("zeno:acctSettingsTab") || "accounts"; } catch { return "accounts"; } });
  useEffect(() => { try { localStorage.setItem("zeno:acctSettingsTab", tab); } catch {} }, [tab]);
  return (
    <div className="page ledger">
      <div className="ledger-top"><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>会計設定</h2></div>
      <div className="tabs">
        {[["accounts", "科目設定"], ["subs", "補助科目設定"], ["tax", "消費税設定"], ["period", "会計期間"]].map(([k, l]) => (
          <button key={k} type="button" className={"tab" + (tab === k ? " on" : "")} style={tab === k ? { background: ACCENT, borderColor: ACCENT } : undefined} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === "accounts" ? <AccountsTab /> : tab === "subs" ? <SubsTab /> : tab === "tax" ? <TaxTab /> : <PeriodTab />}
    </div>
  );
}

// ---- 科目設定 ----
function AccountsTab() {
  const [list, setList] = useState(null);
  const [subs, setSubs] = useState({});
  const [filter, setFilter] = useState("all");
  const [form, setForm] = useState(null); // { mode:"add"|"edit", code, name, type, sub, hidden }
  const [msg, setMsg] = useState("");

  async function load() {
    let j = await call("/api/accounting/accounts", "GET");
    if (j.ok && j.data.length === 0) { await call("/api/accounting/accounts", "POST", { seed: true }); j = await call("/api/accounting/accounts", "GET"); }
    setList(j.ok ? j.data : []);
    const s = await call("/api/accounting/subaccounts", "GET"); setSubs(s.ok ? s.data : {});
  }
  useEffect(() => { load(); }, []);

  const shown = useMemo(() => (list || []).filter((a) => filter === "all" || a.type === filter), [list, filter]);
  const nextCode = (type) => {
    const lead = { asset: "1", liability: "2", equity: "3", revenue: "4", expense: "5" }[type];
    const nums = (list || []).map((a) => a.code).filter((c) => /^\d+$/.test(c) && c.startsWith(lead)).map(Number);
    return String(nums.length ? Math.max(...nums) + 1 : Number(`${lead}01`));
  };
  const startAdd = () => { const type = filter === "all" ? "expense" : filter; setMsg(""); setForm({ mode: "add", code: nextCode(type), name: "", type, sub: SUBS[type][0], hidden: false }); };
  const startEdit = (a) => { setMsg(""); setForm({ mode: "edit", code: a.code, origCode: a.code, name: a.name, type: a.type, sub: a.sub, hidden: !!a.hidden }); };

  async function save() {
    const j = form.mode === "add"
      ? await call("/api/accounting/accounts", "POST", { code: form.code, name: form.name, type: form.type, sub: form.sub })
      : await call(`/api/accounting/accounts/${encodeURIComponent(form.origCode)}`, "PUT", { name: form.name, sub: form.sub, hidden: form.hidden, ...(form.code !== form.origCode ? { newCode: form.code.trim() } : {}) });
    if (!j.ok) { setMsg(errText(j)); return; }
    setForm(null); setMsg("保存しました"); load();
  }
  async function del() {
    if (!confirm(`${form.code} ${form.name} を削除しますか？`)) return;
    const j = await call(`/api/accounting/accounts/${encodeURIComponent(form.origCode)}`, "DELETE");
    if (!j.ok) { setMsg(errText(j)); return; }
    setForm(null); setMsg("削除しました"); load();
  }

  if (!list) return <p className="muted">読み込み中…</p>;
  return (
    <div className="yz">
      <div className="yz-title">科目設定</div>
      <div className="yz-bar">
        <label className="yz-sel"><span>種別</span>
          <select value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">すべて</option>{TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </label>
        <button type="button" className="yz-btn on" onClick={startAdd}>＋ 科目を追加</button>
      </div>
      {msg && <p className={msg.includes("しました") && !msg.includes("できません") ? "login-ok" : "login-err"} style={{ margin: 0 }}>{msg}</p>}

      {form && (
        <div className="as-form">
          <div className="yz-dhead">{form.mode === "add" ? "科目を追加" : `科目を編集：${form.origCode} ${form.origName || ""}`}</div>
          <div className="as-grid">
            <label className="yz-sel"><span>コード</span><input className="ye-in" value={form.code} disabled={form.mode === "edit" && PROTECTED.includes(form.origCode)} onChange={(e) => setForm({ ...form, code: e.target.value })} /></label>
            <label className="yz-sel"><span>科目名</span><input className="ye-in" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="例：車両費" /></label>
            <label className="yz-sel"><span>種別</span>
              <select className="ye-in" value={form.type} disabled={form.mode === "edit"} onChange={(e) => setForm({ ...form, type: e.target.value, sub: SUBS[e.target.value][0], code: nextCode(e.target.value) })}>{TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            </label>
            <label className="yz-sel"><span>区分</span>
              <select className="ye-in" value={form.sub} onChange={(e) => setForm({ ...form, sub: e.target.value })}>{SUBS[form.type].map((s) => <option key={s}>{s}</option>)}</select>
            </label>
            {form.mode === "edit" && <label className="yz-sel as-chk"><input type="checkbox" checked={form.hidden} onChange={(e) => setForm({ ...form, hidden: e.target.checked })} />使用しない（仕訳入力の候補に出さない）</label>}
          </div>
          <p className="muted" style={{ fontSize: 11.5, margin: "4px 0" }}>区分は試算表・財務三表の見出し（流動資産・販管費など）になります。コードは最初はシステムが自動で振りますが、自由に変えられます（変えると過去の仕訳のコードも一緒に付け替わります）。種別は後から変えられません。</p>
          <div className="ye-actions">
            <button type="button" className="yz-btn on" disabled={!form.code.trim() || !form.name.trim()} onClick={save}>保存</button>
            <button type="button" className="yz-btn" onClick={() => setForm(null)}>キャンセル</button>
            {form.mode === "edit" && !PROTECTED.includes(form.origCode) && <button type="button" className="yz-btn" style={{ color: "#B3341A", marginLeft: "auto" }} onClick={del}>削除</button>}
          </div>
        </div>
      )}

      <div className="yz-scroll">
        <table className="yz-table" style={{ minWidth: 520 }}>
          <thead><tr><th className="lbl">コード</th><th className="lbl2" style={{ textAlign: "left" }}>科目名</th><th style={{ textAlign: "left" }}>種別</th><th style={{ textAlign: "left" }}>区分</th><th className="num">補助科目</th><th /></tr></thead>
          <tbody>
            {shown.map((a) => (
              <tr key={a.code} className={a.hidden ? "as-off" : ""}>
                <td className="lbl mono">{a.code}</td>
                <td>{a.name}{a.hidden && <span className="as-badge">使用しない</span>}</td>
                <td>{TYPES.find(([k]) => k === a.type)?.[1]}</td>
                <td>{a.sub}</td>
                <td className="num">{(subs[a.code] || []).length || ""}</td>
                <td><button type="button" className="yz-btn" onClick={() => startEdit(a)}>編集</button></td>
              </tr>
            ))}
            {shown.length === 0 && <tr><td colSpan={6} className="muted" style={{ padding: 16 }}>科目がありません</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---- 補助科目設定 ----
function SubsTab() {
  const [accounts, setAccounts] = useState([]);
  const [subs, setSubs] = useState({});
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");

  async function load() {
    const [a, s] = await Promise.all([call("/api/accounting/accounts", "GET"), call("/api/accounting/subaccounts", "GET")]);
    const l = a.ok ? a.data : []; setAccounts(l); setSubs(s.ok ? s.data : {}); setCode((c) => c || l[0]?.code || "");
  }
  useEffect(() => { load(); }, []);
  const list = subs[code] || [];
  const done = (j) => { if (!j.ok) { setMsg(errText(j)); return false; } setMsg(""); load(); return true; };

  async function add() { if (!name.trim()) return; if (done(await call("/api/accounting/subaccounts", "POST", { accountCode: code, name }))) setName(""); }
  async function rename(s) { const v = prompt("補助科目の名前", s.name); if (!v || !v.trim() || v.trim() === s.name) return; done(await call("/api/accounting/subaccounts", "PUT", { accountCode: code, id: s.id, name: v })); }
  async function remove(s) { if (!confirm(`補助科目「${s.name}」を削除しますか？`)) return; done(await call(`/api/accounting/subaccounts?accountCode=${encodeURIComponent(code)}&id=${encodeURIComponent(s.id)}`, "DELETE")); }

  return (
    <div className="yz">
      <div className="yz-title">補助科目設定</div>
      <div className="yz-bar">
        <label className="yz-sel"><span>勘定科目</span><AccountSelect accounts={accounts} value={code} onChange={(c) => { setCode(c); setMsg(""); }} /></label>
      </div>
      <p className="muted" style={{ fontSize: 12, margin: 0 }}>例：普通預金 → 〇〇銀行、売掛金 → 取引先名。仕訳入力でその科目を選ぶと、補助科目を選べます。</p>
      {msg && <p className="login-err" style={{ margin: 0 }}>{msg}</p>}
      <div className="yz-bar">
        <input className="ye-in" style={{ maxWidth: 280 }} placeholder="補助科目の名前" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && add()} />
        <button type="button" className="yz-btn on" disabled={!name.trim() || !code} onClick={add}>＋ 追加</button>
      </div>
      <div className="yz-scroll">
        <table className="yz-table" style={{ minWidth: 320 }}>
          <thead><tr><th className="lbl">補助科目</th><th /></tr></thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.id}>
                <td className="lbl">{s.name}</td>
                <td style={{ whiteSpace: "nowrap" }}><button type="button" className="yz-btn" onClick={() => rename(s)}>名前を変更</button> <button type="button" className="yz-btn" style={{ color: "#B3341A" }} onClick={() => remove(s)}>削除</button></td>
              </tr>
            ))}
            {list.length === 0 && <tr><td colSpan={2} className="muted" style={{ padding: 16 }}>この科目の補助科目はまだありません</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---- 消費税設定 ----
function TaxTab() {
  const [d, setD] = useState(null);
  const [f, setF] = useState({ mode: "", simpleType: "", method: "included" });
  const [msg, setMsg] = useState("");
  useEffect(() => {
    call("/api/accounting/tax", "GET").then((j) => { if (!j.ok) return; setD(j.data); if (j.data.tax) setF({ mode: j.data.tax.mode, simpleType: j.data.tax.simpleType || "", method: j.data.tax.method || "included" }); });
  }, []);
  async function save() {
    const j = await call("/api/accounting/tax", "PUT", { taxMode: f.mode, taxSimpleType: f.simpleType ? Number(f.simpleType) : undefined, taxMethod: f.method });
    setMsg(j.ok ? "保存しました" : "保存できませんでした（簡易課税は事業区分を選んでください）");
  }
  if (!d) return <p className="muted">読み込み中…</p>;
  const DESC = { exempt: "消費税の納税義務がない事業者。消費税は計算しません。", simple: "売上の消費税にみなし仕入率をかけて納税額を計算します。事業区分を選びます。", standard: "売上の消費税から、実際に払った仕入・経費の消費税を差し引いて納税額を計算します。" };
  return (
    <div className="yz">
      <div className="yz-title">消費税設定</div>
      {!d.tax && <p className="login-err" style={{ margin: 0 }}>消費税設定がまだ未設定です。選んで保存してください。</p>}
      <div className="as-cards">
        {TAX_MODES.map(([k, l]) => (
          <label key={k} className={"as-card" + (f.mode === k ? " on" : "")}>
            <input type="radio" name="taxmode" checked={f.mode === k} onChange={() => setF({ ...f, mode: k })} />
            <b>{l}</b><span>{DESC[k]}</span>
          </label>
        ))}
      </div>
      {f.mode === "simple" && (
        <label className="yz-sel"><span>事業区分</span>
          <select className="ye-in" value={f.simpleType} onChange={(e) => setF({ ...f, simpleType: e.target.value })}>
            <option value="">選んでください</option>{SIMPLE_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
      )}
      {(f.mode === "simple" || f.mode === "standard") && (
        <label className="yz-sel"><span>経理方式</span>
          <select className="ye-in" value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}><option value="included">税込経理</option><option value="excluded">税抜経理</option></select>
        </label>
      )}
      <p className="muted" style={{ fontSize: 12, margin: 0 }}>{f.method === "excluded" && f.mode === "standard" ? "税抜経理：仕訳入力で税区分を選ぶと、税額が「仮払消費税」「仮受消費税」に自動で振り分けられ、試算表に出ます。" : f.method === "excluded" && f.mode === "simple" ? "税抜経理：売上の税額が「仮受消費税」に自動で振り分けられ、試算表に出ます（簡易課税は仕入側の仮払消費税は使いません）。" : f.mode && f.mode !== "exempt" ? "税込経理：仕訳には税区分と税額だけ記録し、科目は税込のままです。" : ""}</p>
      <p className="muted" style={{ fontSize: 12, margin: 0 }}>インボイス登録番号：{d.invoiceNo || "未登録（設定 → 会社情報で入力できます）"}</p>
      {msg && <p className={msg === "保存しました" ? "login-ok" : "login-err"} style={{ margin: 0 }}>{msg}</p>}
      <div className="ye-actions"><button type="button" className="yz-btn on" disabled={!f.mode || (f.mode === "simple" && !f.simpleType)} onClick={save}>保存</button></div>
    </div>
  );
}

// ---- 会計期間：決算月と「今は第何期か」 ----
function PeriodTab() {
  const [d, setD] = useState(null);
  const [term, setTerm] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => { call("/api/accounting/period", "GET").then((j) => { if (j.ok) { setD(j.data); setTerm(j.data.term ?? ""); } }); }, []);
  if (!d) return <p className="muted">読み込み中…</p>;
  async function save() {
    if (!confirm(`今の期を「第${term}期」にします。\n画面や印刷の「第◯期」の表示がすべて変わります（仕訳の中身は変わりません）。よろしいですか？`)) return;
    const j = await call("/api/accounting/period", "PUT", { term: Number(term) });
    if (j.ok) { setD(j.data); setMsg("保存しました"); } else setMsg("1〜200の数字を入れてください");
  }
  const m = d.fiscalSet ? d.closing : null;
  const ym = (y, mo) => `${y}/${String(mo).padStart(2, "0")}`;
  const rows = d.firstFy === null ? [] : [-2, -1, 0, 1].map((k) => d.curFy + k).filter((fy) => fy >= d.firstFy).map((fy) => ({ fy, n: fy - d.firstFy + 1, from: ym(fy, d.startMonth), to: d.startMonth === 1 ? ym(fy, 12) : ym(fy + 1, d.startMonth - 1) }));
  return (
    <div className="yz">
      <div className="yz-title">会計期間</div>
      {m ? (
        <div className="as-card on" style={{ cursor: "default" }}>
          <b>決算月：{m}月</b>
          <span>期首（始まりの月）：{d.startMonth}月　／　期末（終わりの月）：{m}月</span>
          <span>残高試算表・月次推移表・勘定科目明細は、この決算月から期首〜期末の12か月で表示します。決算月の変更は 設定 → 会社情報 で行います。</span>
        </div>
      ) : <p className="login-err" style={{ margin: 0 }}>決算月が未設定です（いまは12月決算として表示しています）。設定 → 会社情報の「決算月」を入れてください。</p>}

      <div className="as-form" style={{ padding: "10px" }}>
        <div className="yz-dhead" style={{ marginBottom: 8 }}>今の期{d.term ? `：第${d.term}期（${ym(d.curFy, d.startMonth)}〜）` : "：未設定"}</div>
        <div className="yz-bar">
          <label className="yz-sel"><span>今は第</span><input className="ye-in num" style={{ width: 80 }} type="number" min="1" max="200" inputMode="numeric" value={term} onChange={(e) => { setTerm(e.target.value); setMsg(""); }} /><span>期</span></label>
          <button type="button" className="yz-btn on" disabled={!(Number(term) >= 1) || Number(term) === d.term} onClick={save}>保存</button>
          {msg && <span className="muted" style={{ fontSize: 12 }}>{msg}</span>}
        </div>
        <p className="muted" style={{ fontSize: 12, margin: "6px 0 0" }}>入れた期をもとに、前の期・次の期の番号も自動で決まります。試算表・仕訳日記帳・印刷などの「第◯期」の表示はここを参照します。</p>
      </div>

      {rows.length > 0 && (
        <div className="yz-scroll"><table className="yz-table" style={{ minWidth: 320 }}>
          <thead><tr><th className="lbl">期</th><th className="lbl2" style={{ textAlign: "left" }}>期間</th><th /></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.fy}><td className="lbl">第{r.n}期</td><td>{r.from}〜{r.to}</td><td>{r.fy === d.curFy ? "← 今の期" : r.fy < d.curFy ? "前期以前" : "来期"}</td></tr>)}</tbody>
        </table></div>
      )}
      <p className="muted" style={{ fontSize: 12, margin: 0 }}>※ 前期以前の仕訳を登録・削除・取り込みするときは、繰越残高が変わるため必ず警告が出ます。</p>
    </div>
  );
}
