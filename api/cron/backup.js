// api/cron/backup.js ── 毎晩の自動バックアップ（Vercel Cron から呼ばれる。vercel.json の crons を参照）
//  Vercel は環境変数 CRON_SECRET を設定すると「Authorization: Bearer {CRON_SECRET}」を付けて呼び出す
import { r2Configured } from "../_lib/r2.js";
import { backupAll } from "../_lib/backup.js";

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ ok: false, error: "unauthorized" });
  if (!r2Configured() || !process.env.BACKUP_ENC_KEY) return res.status(400).json({ ok: false, error: "not_configured" });
  const log = await backupAll();
  return res.status(200).json({ ok: true, data: log });
}
