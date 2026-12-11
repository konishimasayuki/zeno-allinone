// api/accounting/accounts/index.js ── 勘定科目：一覧(GET) / 標準科目の初期化(POST seed) / 追加(POST)
import { ensureTaxAccounts } from "../_taxacct.js";
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requireAccounting, acctKey } from "../_guard.js";
import { STANDARD_ACCOUNTS, TYPE_SUBS } from "../_coa.js";

export default async function handler(req, res) {
  const ctx = await requireAccounting(req, res);
  if (!ctx) return;
  const { tenant } = ctx;

  if (req.method === "GET") {
    await ensureTaxAccounts(tenant);
    const codes = await redis.smembers(acctKey.accounts(tenant));
    let list = codes.length ? await mgetByIds(codes, (c) => acctKey.account(tenant, c)) : [];
    list.sort((a, b) => (a.code || "").localeCompare(b.code || ""));
    return res.status(200).json({ ok: true, data: list });
  }

  if (req.method === "POST") {
    const body = req.body || {};
    // 標準科目の一括初期化
    if (body.seed) {
      const existing = await redis.scard(acctKey.accounts(tenant));
      if (existing > 0) return res.status(409).json({ ok: false, error: "already_seeded", count: existing });
      for (const a of STANDARD_ACCOUNTS) {
        await redis.set(acctKey.account(tenant, a.code), a);
        await redis.sadd(acctKey.accounts(tenant), a.code);
      }
      return res.status(200).json({ ok: true, data: { created: STANDARD_ACCOUNTS.length } });
    }
    // 個別追加（科目設定）
    const code = String(body.code || "").trim(), name = String(body.name || "").trim();
    if (!code || !name || !body.type) return res.status(400).json({ ok: false, error: "missing" });
    if (!/^[0-9A-Za-z-]{1,10}$/.test(code)) return res.status(400).json({ ok: false, error: "invalid_code" });
    if (!TYPE_SUBS[body.type]) return res.status(400).json({ ok: false, error: "invalid_type" });
    if (name.length > 30) return res.status(400).json({ ok: false, error: "name_too_long" });
    const codes = await redis.smembers(acctKey.accounts(tenant));
    const cur = codes.length ? await mgetByIds(codes, (c) => acctKey.account(tenant, c)) : [];
    if (cur.some((a) => a.code === code)) return res.status(409).json({ ok: false, error: "code_exists" });
    if (cur.some((a) => a.name === name)) return res.status(409).json({ ok: false, error: "name_exists" });
    const side = ["asset", "expense"].includes(body.type) ? "debit" : "credit";
    const stmt = ["revenue", "expense"].includes(body.type) ? "pl" : "bs";
    const sub = TYPE_SUBS[body.type].includes(body.sub) ? body.sub : TYPE_SUBS[body.type][0];
    const a = { code, name, type: body.type, side, stmt, sub };
    await redis.set(acctKey.account(tenant, a.code), a);
    await redis.sadd(acctKey.accounts(tenant), a.code);
    return res.status(200).json({ ok: true, data: a });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
