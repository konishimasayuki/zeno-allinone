// api/core/companies/index.js ── スーパー管理者専用：会社の一覧 / 追加（初期管理者も同時作成）
import { redis } from "../../_lib/redis.js";
import {
  getCurrentUser, k, ALL_MODULES, SUPER_CODE, isValidCompanyCode, hashPassword,
} from "../../_lib/core.js";
import { parseCompanyAccounting, saveCompanyAccounting } from "../../_lib/acctSettings.js";

export default async function handler(req, res) {
  const me = await getCurrentUser(req);
  if (!me || me.scope !== "super") return res.status(403).json({ ok: false, error: "forbidden" });

  if (req.method === "GET") {
    const codes = await redis.smembers(k.companies());
    // 会社レコードを1往復でまとめ取得
    const recs = codes.length ? await redis.mget(...codes.map((c) => k.company(c))) : [];
    // 各社のユーザー数はpipelineで1往復にまとめる
    const pipe = redis.pipeline();
    for (const code of codes) pipe.scard(k.users(code));
    const counts = codes.length ? await pipe.exec() : [];
    const companies = [];
    recs.forEach((c, i) => {
      if (!c) return;
      companies.push({
        code: c.code, name: c.name,
        enabledModules: c.enabledModules || [],
        isActive: c.isActive !== false,
        userCount: Number(counts[i]) || 0,
      });
    });
    companies.sort((a, b) => a.code.localeCompare(b.code));
    return res.status(200).json({ ok: true, data: companies });
  }

  if (req.method === "POST") {
    const { code, name, enabledModules, adminId, adminPassword } = req.body || {};
    if (!code || !name || !adminId || !adminPassword) {
      return res.status(400).json({ ok: false, error: "missing" });
    }
    if (code === SUPER_CODE || !isValidCompanyCode(code)) {
      return res.status(400).json({ ok: false, error: "invalid_code" });
    }
    // 決算月・消費税設定は必須
    const acct = parseCompanyAccounting(req.body);
    if (!acct.ok) return res.status(400).json({ ok: false, error: acct.error });
    const exists = await redis.get(k.company(code));
    if (exists) return res.status(409).json({ ok: false, error: "exists" });

    // 契約機能：指定分のうち有効なものだけ。設定(⑦)は必ず付与（管理者ロック回避）
    const req2 = Array.isArray(enabledModules) ? enabledModules : [];
    const enabled = ALL_MODULES.filter((m) => req2.includes(m) || m === "settings");

    const company = {
      code, name,
      enabledModules: enabled,
      isActive: true,
      createdAt: Date.now(),
    };
    await redis.set(k.company(code), company);
    await redis.sadd(k.companies(), code);
    await saveCompanyAccounting(code, name, acct);

    // 初期管理者（会社の全契約機能＋ユーザー管理）
    const admin = {
      id: adminId,
      name: adminId,
      company: code,
      passwordHash: await hashPassword(adminPassword),
      allowedModules: enabled,
      canManageUsers: true,
      isActive: true,
      createdAt: Date.now(),
    };
    await redis.set(k.user(code, adminId), admin);
    await redis.sadd(k.users(code), adminId);

    return res.status(200).json({
      ok: true,
      data: { code, name, enabledModules: enabled, isActive: true, userCount: 1 },
    });
  }

  return res.status(405).json({ ok: false, error: "method" });
}
