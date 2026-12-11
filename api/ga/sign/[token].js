// api/ga/sign/[token].js ── 電子契約の相手先ページ用（ログイン不要）
//  GET  契約内容の確認  /  POST {name, agree:true} 署名（先方署名）
// リンクを知っている人だけが署名できる「当事者型」の簡易な電子署名。署名者名・日時・IP・文書ハッシュを記録する。
import { redis } from "../../_lib/redis.js";
import { gaKey, signTokenKey } from "../_guard.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const token = String(req.query.token || "");
  const link = token.length >= 20 && token.length <= 60 ? await redis.get(signTokenKey(token)) : null;
  const c = link ? await redis.get(gaKey.contract(link.tenant, link.id)) : null;
  if (!c || c.signToken !== token || !["送信済", "先方署名済", "締結済"].includes(c.status)) return res.status(404).json({ ok: false, error: "invalid_link" });
  const profile = (await redis.get(`zeno:${link.tenant}:core:profile`)) || {};

  if (req.method === "GET") {
    return res.status(200).json({ ok: true, data: { title: c.title, type: c.type, counterparty: c.counterparty, company: profile.companyName || "", body: c.body, startDate: c.startDate, endDate: c.endDate, amount: c.amount,
      docHash: c.docHash, status: c.status, signed: c.signatures?.them ? { name: c.signatures.them.name, at: c.signatures.them.at } : null } });
  }
  if (req.method === "POST") {
    if (c.status !== "送信済") return res.status(409).json({ ok: false, error: "not_signable" });
    const b = req.body || {};
    const name = String(b.name || "").trim().slice(0, 60);
    if (!name || b.agree !== true) return res.status(400).json({ ok: false, error: "missing" });
    const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim().slice(0, 45);
    c.signatures = { ...(c.signatures || {}), them: { name, at: Date.now(), ip, hash: c.docHash } };
    c.status = "先方署名済";
    c.history = [...(c.history || []), { at: Date.now(), by: name, action: "署名（相手先ページ）" }];
    await redis.set(gaKey.contract(link.tenant, c.id), c);
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
