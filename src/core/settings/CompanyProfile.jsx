// src/core/settings/CompanyProfile.jsx ── 会社情報・モジュール設定（帳票PDFのヘッダーにも使用）
import { useEffect, useState } from "react";
import { clearProfileCache } from "../../shared/print/PrintDoc.jsx";
import { MODULES } from "../modules.js";

// 画像を縮小して dataURL 化（ロゴ・社印用。保存容量を抑える）
function resizeImage(file, maxSize) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/png"));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

const MONTHS = Array.from({ length: 12 }, (_, i) => `${i + 1}月`);
const CLOSINGS = ["末日締め・翌月25日払い", "末日締め・翌月末払い", "20日締め・翌月10日払い", "15日締め・当月末払い", "都度"];

export default function CompanyProfile({ canEdit, user }) {
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [ask, setAsk] = useState(null); // モジュール追加の問い合わせ

  useEffect(() => {
    (async () => {
      const r = await fetch("/api/core/profile", { credentials: "include" });
      const j = await r.json();
      setF(j.ok ? j.data : {});
    })();
  }, []);

  function set(k, v) { setF((p) => ({ ...p, [k]: v })); }

  async function onImage(field, file, maxSize) {
    if (!file) return;
    try { set(field, await resizeImage(file, maxSize)); }
    catch { setMsg({ ok: false, text: "画像の読み込みに失敗しました" }); }
  }

  async function save() {
    setBusy(true); setMsg(null);
    const r = await fetch("/api/core/profile", {
      method: "PUT", headers: { "Content-Type": "application/json" }, credentials: "include",
      body: JSON.stringify(f),
    });
    const j = await r.json(); setBusy(false);
    if (j.ok) { setF(j.data); clearProfileCache(); setMsg({ ok: true, text: "保存しました。請求書・レシート・各種PDFに反映されます。" }); }
    else setMsg({ ok: false, text: j.error === "image_too_large" ? "画像が大きすぎます。小さい画像を選んでください" : "保存に失敗しました" });
  }

  async function sendAsk() {
    const m = ask;
    setAsk(null);
    const r = await fetch("/api/core/inquiry", {
      method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
      body: JSON.stringify({ category: "契約・請求", subject: `モジュール追加のご相談：${m.no} ${m.label}`, body: `${m.label}の追加（契約）を希望します。ご案内をお願いします。` }),
    });
    const j = await r.json();
    setMsg(j.ok ? { ok: true, text: `${m.label}の追加を運営に連絡しました。ご案内をお待ちください。` } : { ok: false, text: "送信に失敗しました" });
  }

  if (!f) return <p className="muted">読み込み中…</p>;
  const dis = !canEdit;
  const enabled = user.enabledModules || [];

  // 注意：入力欄を「関数の中で定義したコンポーネント」にすると、1文字ごとに作り直されて入力が途切れる。通常の関数として呼び出す。
  const fld = ({ k, label, ph, wide }) => (
    <label key={k} className={"fld" + (wide ? " wide-col" : "")}><span>{label}</span>
      <input value={f[k] || ""} onChange={(e) => set(k, e.target.value)} placeholder={ph} disabled={dis} />
    </label>
  );

  return (
    <div className="st-two">
      <section className="st-card">
        <h3>会社情報</h3>
        <div className="form2">
          {fld({ k: 'companyName', label: '会社名', ph: '株式会社〇〇' })}
          {fld({ k: 'representative', label: '代表者', ph: '代表取締役 〇〇 〇〇' })}
          {fld({ k: 'address', label: '住所', ph: '福岡県福岡市中央区天神1-2-3', wide: true })}
          {fld({ k: 'tel', label: '電話', ph: '092-123-4567' })}
          {fld({ k: 'invoiceNo', label: '適格請求書の登録番号', ph: 'T1234567890123' })}
          <label className="fld"><span>決算月</span>
            <select value={f.fiscalMonth || ""} onChange={(e) => set("fiscalMonth", e.target.value)} disabled={dis}>
              {!f.fiscalMonth && <option value="">未設定</option>}{MONTHS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </label>
          <label className="fld"><span>締め日・支払日</span>
            <input list="closings" value={f.closingPay || ""} onChange={(e) => set("closingPay", e.target.value)} placeholder="末日締め・翌月25日払い" disabled={dis} />
            <datalist id="closings">{CLOSINGS.map((c) => <option key={c} value={c} />)}</datalist>
          </label>
          {fld({ k: 'postal', label: '郵便番号', ph: '810-0001' })}
          {fld({ k: 'fax', label: 'FAX', ph: '' })}
          {fld({ k: 'email', label: 'メールアドレス', ph: '', wide: true })}
          <label className="fld wide-col"><span>振込先（請求書等に表示）</span>
            <textarea rows={3} value={f.bankInfo || ""} onChange={(e) => set("bankInfo", e.target.value)} placeholder={"〇〇銀行 〇〇支店\n普通 1234567\nカ）〇〇"} disabled={dis} />
          </label>
        </div>

        <div className="st-imgs">
          {[["logo", "会社ロゴ", 600, ""], ["seal", "社印の画像", 300, "seal"]].map(([k, label, max, cls]) => (
            <div key={k} className={"st-img " + cls}>
              {f[k] ? <img src={f[k]} alt="" /> : <span>{label}</span>}
              {canEdit && (
                <div className="st-img-btns">
                  <label>{f[k] ? "変更" : "画像を選択"}<input type="file" accept="image/*" hidden onChange={(e) => onImage(k, e.target.files[0], max)} /></label>
                  {f[k] && <button onClick={() => set(k, "")}>削除</button>}
                </div>
              )}
            </div>
          ))}
        </div>
        <p className="muted" style={{ fontSize: 11.5, margin: "8px 0 0" }}>社印は背景が透明なPNG画像がおすすめです。登録番号は請求書とレシートに印字されます。</p>

        {msg && <p className={msg.ok ? "login-ok" : "login-err"}>{msg.text}</p>}
        {canEdit
          ? <button className="btn-primary" style={{ width: "auto", marginTop: 12 }} disabled={busy} onClick={save}>{busy ? "保存中…" : "保存"}</button>
          : <p className="muted">編集にはユーザー管理権限が必要です。</p>}
      </section>

      <section className="st-card">
        <h3>契約中のモジュール</h3>
        <div className="st-mods">
          {MODULES.filter((m) => m.id !== "settings").map((m, i) => {
            const on = enabled.includes(m.id);
            return (
              <div key={m.id} className="st-mod">
                <small>{String(i + 1).padStart(2, "0")}</small>
                <b>{m.label}</b>
                {on ? <span className="st-on">利用中</span>
                  : canEdit ? <button className="st-add" onClick={() => setAsk(m)}>追加する</button> : <span className="st-off">未契約</span>}
              </div>
            );
          })}
        </div>
      </section>

      {ask && (
        <div className="modal-back" onClick={() => setAsk(null)}>
          <div className="modal" style={{ maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
            <h3>{ask.label}を追加しますか？</h3>
            <p className="muted">運営に追加の希望を連絡します。料金と開始時期は、運営からご案内します。</p>
            <div className="modal-actions"><button className="btn-ghost" onClick={() => setAsk(null)}>やめる</button><button className="btn-primary" onClick={sendAsk}>連絡する</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
