import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import { loadProfile } from "../../shared/print/PrintDoc.jsx";
import { usePosSettings } from "./posSettings.js";
import { drawQrPoster, POSTER_W, POSTER_H, withDpi } from "./qrPoster.js";

const urlOf = (t) => `${window.location.origin}/o/${t.token}`;

// QR画像（PNG・ハガキサイズ 100×148mm / 300dpi）：「スマホで注文」ポップ形式。そのまま印刷・保存できる
async function poster(t, shop, layout = 1) {
  const table = String(t.name || "").trim();
  if (!table) throw new Error("テーブル名がありません");
  try { await Promise.all(["700", "900"].map((w) => document.fonts.load(`${w} 64px 'Noto Sans JP'`, `${table}スマホで注文コードを読み取り注文画面へ${shop || ""}`))); } catch {}
  const qr = await QRCode.toDataURL(urlOf(t), { width: 1120, margin: 1, errorCorrectionLevel: "M", color: { dark: "#141414", light: "#ffffff" } });
  const img = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = qr; });
  const c = document.createElement("canvas"); c.width = POSTER_W; c.height = POSTER_H;
  drawQrPoster(c.getContext("2d"), { qr: img, table, shop, layout });
  const blob = await new Promise((res) => c.toBlob(res, "image/png"));
  const png = withDpi(new Uint8Array(await blob.arrayBuffer()));
  return URL.createObjectURL(new Blob([png], { type: "image/png" }));
}

export default function Tables({ onBack }) {
  const [list, setList] = useState([]);
  const [shop, setShop] = useState("");
  const [qrs, setQrs] = useState({});
  const [name, setName] = useState("");
  const [print, setPrint] = useState(false);
  const [ps] = usePosSettings();

  async function load() {
    const r = await fetch("/api/pos/tables", { credentials: "include" });
    const j = await r.json();
    let d = j.ok ? j.data : [];
    setList(d);
  }
  useEffect(() => { load(); loadProfile().then((p) => setShop(p.companyName || "")); }, []);
  useEffect(() => {
    (async () => {
      const m = {};
      for (const t of list) m[t.id + t.token] = await QRCode.toDataURL(urlOf(t), { width: 240, margin: 1, color: { dark: "#141414", light: "#ffffff" } });
      setQrs(m);
    })();
  }, [list]);

  async function add() {
    if (!name.trim()) return;
    await fetch("/api/pos/tables", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
    setName(""); load();
  }
  async function addMany() {
    const n = Number(prompt("何卓まとめて追加しますか？（例：10）", "10"));
    if (!(n >= 1 && n <= 50)) return;
    const start = list.length;
    for (let i = 1; i <= n; i++) await fetch("/api/pos/tables", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: `テーブル${start + i}` }) });
    load();
  }
  async function rename(t) {
    const v = prompt("テーブル名", t.name);
    if (!v || !v.trim()) return;
    await fetch(`/api/pos/tables/${t.id}`, { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: v }) });
    load();
  }
  async function regen(t) {
    if (!confirm(`${t.name} のQRを再発行しますか？\n古いQRは使えなくなります（印刷し直しが必要です）。`)) return;
    await fetch(`/api/pos/tables/${t.id}`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "regen" }) });
    load();
  }
  async function remove(t) {
    if (!confirm(`${t.name} を削除しますか？`)) return;
    await fetch(`/api/pos/tables/${t.id}`, { method: "DELETE", credentials: "include" });
    load();
  }
  async function save(t) {
    if (!String(t.name || "").trim()) { alert("テーブル名を設定してから保存してください"); return; }
    const url = await poster(t, ps.shopName || shop, ps.qrLayout || 1);
    const a = document.createElement("a");
    a.href = url; a.download = `QR_${t.name}_ハガキ.png`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  return (
    <div className="page ledger">
      <div className="ledger-top">
        <button className="back-btn" onClick={onBack}>← ポスレジ</button>
        <h2 className="page-h" style={{ margin: 0 }}>テーブル・QR</h2>
        <button className="btn-ghost" style={{ marginLeft: "auto" }} onClick={() => setPrint(true)} disabled={!list.length}>全テーブルのQRを印刷</button>
      </div>
      <p className="muted">テーブルごとのQRを印刷して置くと、お客様がスマホから注文・注文履歴・現在の金額の確認ができます。QRを紛失・持ち去りされたら「QR再発行」で古いQRを無効にできます。</p>
      <div className="tb-add">
        <input className="search" placeholder="テーブル名（例：テーブル7、カウンター3）" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
        <button className="btn-primary sm" onClick={add} disabled={!name.trim()}>追加</button>
        <button className="btn-ghost" onClick={addMany}>まとめて追加</button>
      </div>
      <div className="tb-grid">
        {list.map((t) => (
          <div className="tb-card" key={t.id}>
            <b className="tb-name">{t.name}</b>
            {qrs[t.id + t.token] ? <img src={qrs[t.id + t.token]} alt={`${t.name}のQR`} width={150} height={150} /> : <div style={{ height: 150 }} />}
            <a className="tb-url" href={urlOf(t)} target="_blank" rel="noreferrer">お客様画面を開く</a>
            <div className="tb-btns">
              <button className="btn-primary sm" onClick={() => save(t)}>QR画像を保存（ハガキ）</button>
              <button className="btn-ghost" onClick={() => rename(t)}>名前</button>
              <button className="btn-ghost" onClick={() => regen(t)}>QR再発行</button>
              <button className="btn-ghost" style={{ color: "#B3261E" }} onClick={() => remove(t)}>削除</button>
            </div>
          </div>
        ))}
        {list.length === 0 && <p className="muted">テーブルがありません。上の欄から追加してください。</p>}
      </div>
      {print && <QrSheet list={list} shop={ps.shopName || shop} layout={ps.qrLayout || 1} onClose={() => setPrint(false)} />}
    </div>
  );
}

// 全テーブル印刷：設定で選んだレイアウトのハガキ画像を、A4に4枚（2×2）並べる
function QrSheet({ list, shop, layout, onClose }) {
  const [imgs, setImgs] = useState({});
  useEffect(() => {
    document.body.classList.add("printing");
    const st = document.createElement("style");
    st.textContent = "@media print{@page{size:A4 portrait;margin:0}}";
    document.head.appendChild(st);
    let live = true;
    (async () => {
      const m = {};
      for (const t of list) { try { m[t.id] = await poster(t, shop, layout); } catch {} if (live) setImgs({ ...m }); }
    })();
    return () => { live = false; document.body.classList.remove("printing"); st.remove(); };
  }, []);
  const done = list.filter((t) => imgs[t.id]).length;
  return createPortal(
    <div className="print-root">
      <div className="print-bar">
        <span className="print-hint">A4・1枚に4卓（ハガキサイズ）。設定したレイアウトで出ます。{done < list.length ? `作成中… ${done}/${list.length}` : "切り取ってテーブルに置いてください"}</span>
        <button className="btn-ghost" onClick={onClose}>閉じる</button>
        <button className="btn-primary" onClick={() => window.print()} disabled={done < list.length}>印刷</button>
      </div>
      {Array.from({ length: Math.ceil(list.length / 4) }, (_, k) => list.slice(k * 4, k * 4 + 4)).map((pg, k) => (
        <div className="qr-sheet4" key={k}>
          {pg.map((t) => <div className="qr-p" key={t.id}>{imgs[t.id] ? <img src={imgs[t.id]} alt={t.name} /> : <span className="muted">作成中…</span>}</div>)}
        </div>
      ))}
    </div>,
    document.body
  );
}
