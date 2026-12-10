// api/core/users/loginlog.js ── ログイン履歴（GET・ユーザー管理権限のみ）
import { redis } from "../../_lib/redis.js";
import { getCurrentUser } from "../../_lib/core.js";

export default async function handler(req, res) {
  const me = await getCurrentUser(req);
  if (!me || me.scope !== "company" || !me.canManageUsers) return res.status(403).json({ ok: false, error: "forbidden" });
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "method" });
  const raw = await redis.lrange(`zeno:${me.company}:core:loginlog`, 0, 99);
  const list = raw.map((x) => (typeof x === "string" ? JSON.parse(x) : x));
  return res.status(200).json({ ok: true, data: list });
}
