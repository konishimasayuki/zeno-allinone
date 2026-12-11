// api/work/files.js ── ストレージ：一覧(GET)・ダウンロード(GET ?id=&download=1)・保存(POST {name, type, folder, data(base64)})・削除(DELETE ?id)
//  R2 が設定されていれば R2 に、無ければ Redis に保存（小さいファイルのみ）。電子契約の締結済み書類は自動で一覧に並ぶ。
import { redis } from "../_lib/redis.js";
import { mgetByIds, canUse } from "../_lib/core.js";
import { guard, jstDate } from "../_lib/mod.js";
import { r2Configured, r2Put, r2Get, r2Delete } from "../_lib/r2.js";
import { wk } from "./_lib.js";

export const config = { api: { bodyParser: { sizeLimit: "4.5mb" } } };
const requireFiles = guard("chat");
const FOLDERS = ["契約書", "領収書", "帳票", "社内文書", "その他"];
const MAX_R2 = 3 * 1024 * 1024, MAX_REDIS = 600 * 1024;
const safeName = (s) => String(s || "file").replace(/[\\/:*?"<>|\r\n]/g, "_").slice(0, 80);

export default async function handler(req, res) {
  const ctx = await requireFiles(req, res);
  if (!ctx) return;
  const { me, tenant } = ctx;
  const useR2 = r2Configured();

  if (req.method === "GET" && req.query.download) {
    const f = await redis.get(wk.file(tenant, String(req.query.id || "")));
    if (!f) return res.status(404).json({ ok: false, error: "not_found" });
    let buf;
    if (f.store === "r2") buf = await r2Get(f.key);
    else { const b64 = await redis.get(wk.fileBody(tenant, f.id)); buf = b64 ? Buffer.from(b64, "base64") : null; }
    if (!buf) return res.status(404).json({ ok: false, error: "gone" });
    res.setHeader("Content-Type", f.type || "application/octet-stream");
    res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`);
    res.setHeader("Cache-Control", "private, no-store");
    return res.status(200).send(buf);
  }

  if (req.method === "GET") {
    const ids = await redis.smembers(wk.files(tenant));
    const list = ids.length ? await mgetByIds(ids, (id) => wk.file(tenant, id)) : [];
    const out = list.map((f) => ({ id: f.id, name: f.name, type: f.type, size: f.size, folder: f.folder, date: f.date, by: f.by, note: f.note || "", kind: "file" }));
    // 電子契約の締結済み書類（自動保管）
    if (canUse(me, "ga", "GET")) {
      const cids = await redis.smembers(`zeno:${tenant}:ga:contracts`);
      const cs = cids.length ? await mgetByIds(cids, (id) => `zeno:${tenant}:ga:contract:${id}`) : [];
      for (const c of cs.filter((x) => x.status === "締結済")) out.push({ id: `contract:${c.id}`, name: `${c.title}（${c.counterparty || ""}）`, type: "電子契約", size: 0, folder: "契約書", date: jstDate(c.signedAt || c.createdAt), by: "電子契約", note: c.code, kind: "contract", contractId: c.id });
    }
    out.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    return res.status(200).json({ ok: true, data: { files: out, folders: FOLDERS, r2: useR2, limit: useR2 ? MAX_R2 : MAX_REDIS } });
  }

  if (req.method === "POST") {
    const b = req.body || {};
    const buf = b.data ? Buffer.from(String(b.data), "base64") : null;
    if (!buf || !buf.length) return res.status(400).json({ ok: false, error: "empty" });
    if (buf.length > (useR2 ? MAX_R2 : MAX_REDIS)) return res.status(413).json({ ok: false, error: "too_large", limit: useR2 ? MAX_R2 : MAX_REDIS });
    const seq = await redis.incr(wk.fileSeq(tenant));
    const id = `fl${seq}`, name = safeName(b.name);
    const f = { id, name, type: String(b.type || "application/octet-stream").slice(0, 80), size: buf.length, folder: FOLDERS.includes(b.folder) ? b.folder : "その他", date: jstDate(), by: me.name, note: String(b.note || "").slice(0, 100), createdAt: Date.now() };
    if (useR2) { f.store = "r2"; f.key = `${tenant}/work/${id}/${name}`; await r2Put(f.key, buf, f.type); }
    else { f.store = "redis"; await redis.set(wk.fileBody(tenant, id), buf.toString("base64")); }
    await redis.set(wk.file(tenant, id), f); await redis.sadd(wk.files(tenant), id);
    return res.status(200).json({ ok: true, data: f });
  }

  if (req.method === "DELETE") {
    const id = String(req.query.id || "");
    const f = await redis.get(wk.file(tenant, id));
    if (!f) return res.status(404).json({ ok: false, error: "not_found" });
    if (f.by !== me.name && !me.canManageUsers) return res.status(403).json({ ok: false, error: "forbidden" });
    if (f.store === "r2") { try { await r2Delete(f.key); } catch { /* 残っても一覧からは消す */ } } else await redis.del(wk.fileBody(tenant, id));
    await redis.del(wk.file(tenant, id)); await redis.srem(wk.files(tenant), id);
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
