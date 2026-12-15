import { useEffect, useState } from "react";
import QRCode from "qrcode";

// ホーム画面に追加（PWA）の案内。Android/PCはボタンで直接インストール、iPhoneは手順を表示。
const standalone = () => window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
const detect = () => {
  const ua = navigator.userAgent || "";
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/.test(ua)) return "android";
  return "pc";
};

const Share = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1657B0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ verticalAlign: "-3px" }}>
    <path d="M12 3v12M8 7l4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
  </svg>
);

const STEPS = {
  ios: { title: "iPhone・iPad（Safari）", steps: [
    <>Safariで ZENO を開きます（他のアプリ内ブラウザでは出ません）。</>,
    <>画面下の共有ボタン <Share /> をタップします。</>,
    <>メニューを少し上にスクロールし、<b>「ホーム画面に追加」</b>をタップします。</>,
    <>右上の<b>「追加」</b>をタップすると、ホーム画面にZENOのアイコンができます。</>,
  ] },
  android: { title: "Android（Chrome）", steps: [
    <>Chromeで ZENO を開きます。</>,
    <>右上のメニュー（︙）をタップします。</>,
    <><b>「アプリをインストール」</b>（または「ホーム画面に追加」）をタップします。</>,
    <><b>「インストール」</b>をタップすると、ホーム画面にZENOのアイコンができます。</>,
  ] },
  pc: { title: "パソコン（Chrome・Edge）", steps: [
    <>ChromeまたはEdgeで ZENO を開きます。</>,
    <>アドレスバーの右端に出る<b>インストールのアイコン</b>（モニターに下矢印）をクリックします。</>,
    <><b>「インストール」</b>をクリックすると、ZENOが専用のウィンドウで開きます。</>,
  ] },
};

export default function InstallGuide() {
  const [os, setOs] = useState(detect());
  const [prompt, setPrompt] = useState(window.__zenoInstall || null);
  const [done, setDone] = useState(standalone());
  const [qr, setQr] = useState("");
  const url = window.location.origin + "/";

  useEffect(() => {
    const h = () => setPrompt(window.__zenoInstall || null);
    window.addEventListener("zeno:installready", h);
    const d = () => { setDone(true); setPrompt(null); };
    window.addEventListener("appinstalled", d);
    return () => { window.removeEventListener("zeno:installready", h); window.removeEventListener("appinstalled", d); };
  }, []);
  useEffect(() => { QRCode.toDataURL(url, { width: 360, margin: 1, color: { dark: "#141414", light: "#ffffff" } }).then(setQr).catch(() => {}); }, [url]);

  async function install() {
    if (!prompt) return;
    prompt.prompt();
    const r = await prompt.userChoice.catch(() => null);
    window.__zenoInstall = null; setPrompt(null);
    if (r?.outcome === "accepted") setDone(true);
  }
  const g = STEPS[os];

  return (
    <div className="st-two">
      <section className="st-card">
        <h3>アプリとして使う（ホーム画面に追加）</h3>
        {done ? (
          <p style={{ color: "#0F766E", fontWeight: 700 }}>✓ すでにアプリとして使っています。</p>
        ) : (
          <p className="muted" style={{ fontSize: 13, lineHeight: 1.8 }}>ホーム画面にZENOのアイコンを追加すると、ブラウザを開かず、アプリのように起動できます。</p>
        )}
        {!done && prompt && (
          <button className="btn-primary" style={{ background: "#D4451F", margin: "6px 0 14px" }} onClick={install}>このデバイスにインストール</button>
        )}
        <div className="tabs" style={{ marginTop: 4 }}>
          {Object.entries(STEPS).map(([k, v]) => <button key={k} className={"tab" + (os === k ? " on" : "")} onClick={() => setOs(k)}>{v.title.split("（")[0]}</button>)}
        </div>
        <h4 style={{ margin: "12px 0 6px", fontSize: 14 }}>{g.title}</h4>
        <ol className="inst-steps">{g.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
        {os === "ios" && <p className="muted" style={{ fontSize: 12 }}>iPhoneは、ボタン1つで追加する方法がありません。上の手順で追加してください。</p>}
      </section>
      <section className="st-card">
        <h3>スマホで開く</h3>
        <p className="muted" style={{ fontSize: 13, lineHeight: 1.8 }}>パソコンからスマホに追加するときは、スマホのカメラでこのコードを読み取ってください。</p>
        {qr && <img src={qr} alt="ZENOのQRコード" style={{ width: 180, height: 180, border: "1px solid #E6E3DC", borderRadius: 8 }} />}
        <p style={{ fontSize: 12, wordBreak: "break-all", margin: "8px 0 0" }}>{url}</p>
      </section>
    </div>
  );
}
