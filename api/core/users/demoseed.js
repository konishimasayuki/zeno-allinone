// api/core/users/demoseed.js ── デモ（会社コードTEST）専用：権限の見本として社員アカウントを数件入れる
import { redis } from "../../_lib/redis.js";
import { getCurrentUser, k, hashPassword, ALL_MODULES } from "../../_lib/core.js";
import { ROLES } from "../../_lib/roles.js";

const ACC = [
  ["nakamura", "中村 大輔", "accounting"], ["tanaka", "田中 翔太", "sales"],
  ["yoshida", "吉田 真理", "manager"], ["harada", "原田 健", "staff"],
];

export default async function handler(req, res) {
  const me = await getCurrentUser(req);
  if (!me || me.scope !== "company" || me.company !== "TEST" || !me.canManageUsers) return res.status(403).json({ ok: false, error: "forbidden" });
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const code = me.company;
  let n = 0;
  for (const [i, [id, name, rk]] of ACC.entries()) {
    if (await redis.get(k.user(code, id))) continue;
    const r = ROLES[rk];
    const edit = r.edit.filter((m) => ALL_MODULES.includes(m));
    await redis.set(k.user(code, id), {
      id, name, company: code, passwordHash: await hashPassword("demo1234"), role: r.label,
      allowedModules: [...new Set([...edit, ...r.view])], editModules: edit, canManageUsers: false, isActive: true,
      createdAt: Date.now(), lastLogin: Date.now() - (i + 1) * 5400000,
    });
    await redis.sadd(k.users(code), id);
    n++;
  }
  // 自分（デモ管理者）の権限表示を「管理者」にする
  const self = await redis.get(k.user(code, me.id));
  if (self && !self.role) await redis.set(k.user(code, me.id), { ...self, role: "管理者" });
  return res.status(200).json({ ok: true, count: n });
}
