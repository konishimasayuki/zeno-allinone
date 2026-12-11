// api/accounting/accounts/[code].js ── 科目設定：編集(PUT)・削除(DELETE)
//  編集できるのは 科目名・区分・使用しない(hidden)。コードと種別は仕訳と結びついているので変えない。
//  削除は、仕訳で使われていない科目だけ（使われている科目は「使用しない」にする）。
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requireAccounting, acctKey } from "../_guard.js";
import { TYPE_SUBS, PROTECTED_CODES } from "../_coa.js";

async function allJournals(tenant) {
  const ids = await redis.smembers(acctKey.journals(tenant));
  return ids.length ? mgetByIds(ids, (id) => acctKey.journal(tenant, id)) : [];
}

export default async function handler(req, res) {
  const ctx = await requireAccounting(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  const code = String(req.query?.code || "");
  const cur = await redis.get(acctKey.account(tenant, code));
  if (!cur) return res.status(404).json({ ok: false, error: "not_found" });

  if (req.method === "PUT") {
    const b = req.body || {};
    const next = { ...cur };
    if (b.name !== undefined) {
      const name = String(b.name).trim();
      if (!name || name.length > 30) return res.status(400).json({ ok: false, error: "invalid_name" });
      const codes = await redis.smembers(acctKey.accounts(tenant));
      const list = await mgetByIds(codes, (c) => acctKey.account(tenant, c));
      if (list.some((a) => a.code !== code && a.name === name)) return res.status(409).json({ ok: false, error: "name_exists" });
      next.name = name;
    }
    if (b.sub !== undefined) {
      if (!(TYPE_SUBS[cur.type] || []).includes(b.sub)) return res.status(400).json({ ok: false, error: "invalid_sub" });
      next.sub = b.sub;
    }
    if (typeof b.hidden === "boolean") next.hidden = b.hidden;
    await redis.set(acctKey.account(tenant, code), next);
    return res.status(200).json({ ok: true, data: next });
  }

  if (req.method === "DELETE") {
    if (PROTECTED_CODES.includes(code)) return res.status(409).json({ ok: false, error: "protected" });
    const used = (await allJournals(tenant)).filter((j) => (j.lines || []).some((l) => l.accountCode === code)).length;
    if (used) return res.status(409).json({ ok: false, error: "in_use", count: used });
    await redis.del(acctKey.account(tenant, code));
    await redis.srem(acctKey.accounts(tenant), code);
    const subs = (await redis.get(acctKey.subaccounts(tenant))) || {};
    if (subs[code]) { delete subs[code]; await redis.set(acctKey.subaccounts(tenant), subs); }
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
