import { useEffect, useState } from "react";

// 電子契約の相手先ページ（ログイン不要）
export default function SignPage({ token }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = () => fetch(`/api/ga/sign/${token}`).then((r) => r.json()).then((j) => (j.ok ? setD(j.data) : setErr("このリンクは無効か、すでに期限が切れています。")));
  useEffect(() => { load(); }, []);
  async function sign() {
    setBusy(true);
    const j = await fetch(`/api/ga/sign/${token}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, agree }) }).then((r) => r.json());
    setBusy(false);
    if (!j.ok) return setErr("署名できませんでした。すでに署名済みか、リンクが無効です。");
    load();
  }
  const box = { maxWidth: 720, margin: "0 auto", padding: 16, fontFamily: "sans-serif" };
  if (err && !d) return <div style={box}><h2>電子契約</h2><p>{err}</p></div>;
  if (!d) return <div style={box}><p>読み込み中…</p></div>;
  return (
    <div style={box}>
      <p style={{ color: "#6b7385", fontSize: 13, margin: 0 }}>{d.company}　より契約書のご確認・ご署名のお願い</p>
      <h2 style={{ margin: "4px 0 12px" }}>{d.title}</h2>
      <p style={{ fontSize: 13, color: "#444" }}>相手先：{d.counterparty}　{d.startDate && `期間：${d.startDate}〜${d.endDate || ""}`}{d.amount ? `　金額：¥${Number(d.amount).toLocaleString()}` : ""}</p>
      <pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", background: "#f6f7f9", padding: 14, borderRadius: 10, lineHeight: 1.8 }}>{d.body || "（本文なし）"}</pre>
      <p style={{ fontSize: 11, color: "#6b7385", wordBreak: "break-all" }}>文書のハッシュ（SHA-256）：{d.docHash}</p>
      {d.signed ? (
        <p style={{ background: "#E6F4F1", color: "#0F766E", padding: 12, borderRadius: 10 }}>{d.signed.name} 様が {new Date(d.signed.at).toLocaleString("ja-JP")} に署名しました。{d.status === "締結済" ? "契約は締結されました。" : "当社の署名・締結をお待ちください。"}</p>
      ) : (
        <div style={{ border: "1px solid #d9dfea", borderRadius: 10, padding: 14 }}>
          <label style={{ display: "block", fontSize: 13, marginBottom: 8 }}>署名者のお名前<input value={name} onChange={(e) => setName(e.target.value)} style={{ display: "block", width: "100%", padding: 8, marginTop: 4, boxSizing: "border-box" }} /></label>
          <label style={{ display: "block", fontSize: 13, marginBottom: 10 }}><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> 上記の契約内容を確認し、同意します。</label>
          {err && <p style={{ color: "#B23A48" }}>{err}</p>}
          <button disabled={busy || !name.trim() || !agree} onClick={sign} style={{ background: "#2A6F8E", color: "#fff", border: 0, borderRadius: 8, padding: "10px 18px", fontSize: 15 }}>署名する</button>
          <p style={{ fontSize: 11, color: "#6b7385" }}>署名すると、お名前・日時・接続元のIPアドレス・文書のハッシュが記録されます。</p>
        </div>
      )}
    </div>
  );
}
