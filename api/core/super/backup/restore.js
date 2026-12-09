// api/core/super/backup/restore.js ── 運営専用：バックアップからの復元
//  POST { code, key, mode: "replace"|"diff", overwriteChanged, dryRun:true }  → 復元した場合の件数を確認（変更しない）
//  POST { code, key, mode, overwriteChanged, confirm: 会社コード }           → 復元を実行
//   実行の直前に、今の状態を「before-restore」としてバックアップする
import { redis } from "../../../_lib/redis.js";
import { getCurrentUser, k } from "../../../_lib/core.js";
import { r2Configured } from "../../../_lib/r2.js";
import { loadBackup, planRestore, restoreCompany, backupCompany, summarize } from "../../../_lib/backup.js";

export default async function handler(req, res) {
  const me = await getCurrentUser(req);
  if (!me || me.scope !== "super") return res.status(403).json({ ok: false, error: "forbidden" });
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  if (!r2Configured() || !process.env.BACKUP_ENC_KEY) return res.status(400).json({ ok: false, error: "not_configured" });

  const { code, key, mode, overwriteChanged, dryRun, confirm } = req.body || {};
  if (!code || !key || !["replace", "diff"].includes(mode)) return res.status(400).json({ ok: false, error: "missing" });
  if (!key.startsWith(`backups/${code}/`)) return res.status(400).json({ ok: false, error: "wrong_company" });

  try {
    const data = await loadBackup(key);
    if (dryRun) {
      const { plan } = await planRestore(code, data, mode, !!overwriteChanged);
      return res.status(200).json({ ok: true, data: { summary: summarize(plan), backupAt: data.createdAt } });
    }
    if (confirm !== code) return res.status(400).json({ ok: false, error: "confirm_mismatch" });
    const safety = await backupCompany(code, "before-restore");
    const summary = await restoreCompany(code, data, mode, !!overwriteChanged);
    await redis.set(`zeno:_super:backup:restorelog:${Date.now()}`, { at: new Date().toISOString(), by: me.id, code, key, mode, overwriteChanged: !!overwriteChanged, summary, safety: safety.key });
    return res.status(200).json({ ok: true, data: { summary, safety: safety.key } });
  } catch (e) {
    return res.status(500).json({ ok: false, error: "restore_failed", message: String(e.message || e) });
  }
}
