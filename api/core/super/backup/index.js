// api/core/super/backup/index.js ── 運営専用：バックアップの状況と手動実行
//  GET                               → 設定状況・前回の自動実行の結果・会社ごとのバックアップ一覧
//  POST { action: "run", code }      → その会社を今すぐバックアップ（古いものの整理も実行）
//  POST { action: "runAll" }         → 全社を今すぐバックアップ
import { redis } from "../../../_lib/redis.js";
import { getCurrentUser, k, mgetByIds } from "../../../_lib/core.js";
import { r2Configured } from "../../../_lib/r2.js";
import { backupCompany, pruneCompany, listBackups, backupAll, KEEP_DAYS } from "../../../_lib/backup.js";

export default async function handler(req, res) {
  const me = await getCurrentUser(req);
  if (!me || me.scope !== "super") return res.status(403).json({ ok: false, error: "forbidden" });
  const configured = r2Configured() && !!process.env.BACKUP_ENC_KEY;

  if (req.method === "GET") {
    const last = await redis.get("zeno:_super:backup:last");
    const codes = (await redis.smembers(k.companies())).sort();
    const companies = await mgetByIds(codes, (c) => k.company(c));
    const out = [];
    for (const co of companies) {
      let backups = [], error = "";
      if (configured) {
        try { backups = await listBackups(co.code); } catch (e) { error = String(e.message || e); }
      }
      out.push({ code: co.code, name: co.name, backups, error });
    }
    return res.status(200).json({ ok: true, data: { configured, keepDays: KEEP_DAYS, last, companies: out } });
  }

  if (req.method === "POST") {
    if (!configured) return res.status(400).json({ ok: false, error: "not_configured" });
    const { action, code } = req.body || {};
    try {
      if (action === "run") {
        if (!code || !(await redis.get(k.company(code)))) return res.status(404).json({ ok: false, error: "not_found" });
        const r = await backupCompany(code, "manual");
        const pruned = await pruneCompany(code);
        return res.status(200).json({ ok: true, data: { ...r, pruned } });
      }
      if (action === "runAll") {
        const log = await backupAll({ label: "manual", saveLog: false });
        return res.status(200).json({ ok: true, data: log });
      }
    } catch (e) {
      return res.status(500).json({ ok: false, error: "backup_failed", message: String(e.message || e) });
    }
    return res.status(400).json({ ok: false, error: "bad_action" });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
