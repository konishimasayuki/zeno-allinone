import { useEffect, useRef, useState } from "react";

const ACCENT = "#1657B0";
const post = (url, body) => fetch(url, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());

// 画像を縦横1600px以内のJPEGに縮小（通信量とAI読み取りの上限対策）
function toJpeg(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

const EMPTY = { company: "", department: "", title: "", name: "", phone: "", email: "", address: "" };

// 名刺の読み取り→確認→顧客台帳へ登録
export function MeishiPanel({ customers = [], onRegistered, incoming }) {
  const fileRef = useRef(null);
  const [img, setImg] = useState("");
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [edit, setEdit] = useState(false);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));

  async function pick(file) {
    if (!file) return;
    setMsg(""); setF(null); setEdit(false); setBusy(true);
    try {
      const data = await toJpeg(file);
      setImg(data);
      const j = await post("/api/sales/meishi", { image: data });
      if (j.ok) { setF({ ...EMPTY, ...j.data }); setMsg("読み取りました。内容を確認してください。"); }
      else { setF({ ...EMPTY }); setEdit(true); setMsg(j.error === "ai_not_configured" ? "AIの読み取りは未設定です。写真を見ながら入力してください。" : "うまく読み取れませんでした。手で直してください。"); }
    } catch { setMsg("画像を開けませんでした。"); }
    setBusy(false);
  }

  // ヘッダーの「名刺を撮って登録」で選んだ写真を受け取る
  useEffect(() => { if (incoming?.file) pick(incoming.file); }, [incoming?.n]);

  const dup = f && customers.find((c) => (f.company && c.name.replace(/\s/g, "") === f.company.replace(/\s/g, "")) || (f.email && c.email === f.email));

  async function register() {
    setBusy(true);
    const j = await post("/api/sales/customers", {
      name: f.company || f.name, type: f.company ? "法人" : "個人", contactPerson: f.name, phone: f.phone, email: f.email, address: f.address,
      status: "見込み", rank: "B", note: [f.department, f.title].filter(Boolean).join(" ／ ") ? `名刺：${[f.department, f.title].filter(Boolean).join(" ")}` : "",
    });
    setBusy(false);
    if (j.ok) { setImg(""); setF(null); setEdit(false); setMsg(`${j.data.name} を顧客台帳に登録しました。`); onRegistered && onRegistered(j.data); }
    else setMsg("登録に失敗しました。");
  }

  return (
    <div className="sl-card">
      <h4>名刺の読み取り</h4>
      <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      {!img && (
        <button className="sl-drop" onClick={() => fileRef.current?.click()}
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files?.[0]); }}>
          名刺の写真をここにドロップ<br />またはスマホで撮影
        </button>
      )}
      {img && <img src={img} alt="名刺" className="sl-meishi-img" />}
      {!img && !busy && !msg && !f && <p className="muted" style={{ fontSize: 12, margin: "6px 0 0" }}>読み取り結果がここに出ます。確認して「顧客台帳に登録」を押すと、見込み客として登録されます。</p>}
      {busy && <p className="muted">処理中…</p>}
      {msg && <p className="sl-msg">{msg}</p>}
      {f && !edit && (
        <div className="sl-mres">
          <div className="sl-mres-h">読み取り結果<button type="button" className="sl-link" onClick={() => setEdit(true)}>直す</button></div>
          <b>{f.company || "（会社名なし）"}</b>
          <div>{[f.department, f.title, f.name].filter(Boolean).join("　")}</div>
          <div className="muted">{[f.phone, f.email].filter(Boolean).join(" ／ ")}</div>
          {f.address && <div className="muted">{f.address}</div>}
          {dup && <p className="sl-warn">⚠ 「{dup.name}」は登録済みの可能性があります。</p>}
          <button className="sl-mreg" disabled={busy || !(f.company || f.name)} onClick={register}>顧客台帳に登録</button>
          <button type="button" className="sl-link" style={{ marginTop: 6 }} onClick={() => { setImg(""); setF(null); setMsg(""); }}>やり直す</button>
        </div>
      )}
      {f && edit && (
        <div className="sl-mform">
          {[["company", "会社名"], ["department", "部署"], ["title", "役職"], ["name", "氏名"], ["phone", "電話"], ["email", "メール"], ["address", "住所"]].map(([k, l]) => (
            <label key={k}><span>{l}</span><input value={f[k]} onChange={(e) => set(k, e.target.value)} /></label>
          ))}
          {dup && <p className="sl-warn">⚠ 「{dup.name}」は登録済みの可能性があります。</p>}
          <div className="sl-row-end">
            <button className="btn-ghost sm" onClick={() => { setImg(""); setF(null); setMsg(""); }}>やり直す</button>
            <button className="btn-ghost sm" onClick={() => setEdit(false)}>確認に戻る</button>
            <button className="btn-primary sm" style={{ background: "#141414" }} disabled={busy || !(f.company || f.name)} onClick={register}>顧客台帳に登録</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function MeishiPage() {
  const [customers, setCustomers] = useState([]);
  const [recent, setRecent] = useState([]);
  const load = () => fetch("/api/sales/customers", { credentials: "include" }).then((r) => r.json()).then((j) => {
    const l = j.ok ? j.data : []; setCustomers(l); setRecent(l.filter((c) => (c.note || "").startsWith("名刺")).slice(-8).reverse());
  });
  useEffect(() => { load(); }, []);
  return (
    <div className="page ledger">
      <div className="ledger-top"><h2 className="page-h" style={{ color: ACCENT, margin: 0 }}>名刺管理</h2></div>
      <div className="sl-grid2">
        <MeishiPanel customers={customers} onRegistered={load} />
        <div className="sl-card"><h4>名刺から登録した顧客</h4>
          {recent.length === 0 && <p className="muted">まだありません。</p>}
          {recent.map((c) => <p key={c.id} className="sl-li"><b>{c.name}</b><span className="muted"> {c.contactPerson} ／ {c.note.replace("名刺：", "")}</span></p>)}
          <p className="muted" style={{ marginTop: 10 }}>読み取りには、スーパー管理者コンソールでAIキーの設定が必要です。未設定の場合は写真を見ながら手入力できます。</p>
        </div>
      </div>
    </div>
  );
}
