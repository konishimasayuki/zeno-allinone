// api/accounting/bank/index.js ── 口座・入出金：一覧(GET ?account=) / 明細の取り込み(POST {account, rows:[{date,desc,in,out}]})
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requireAccounting, acctKey, pad4 } from "../_guard.js";
import { loadTargets, matchTx } from "./_match.js";

export const DEFAULT_ACCOUNTS = [{ id: "b1", name: "福岡銀行", kind: "bank" }, { id: "b2", name: "西日本シティ", kind: "bank" }, { id: "b3", name: "法人カード", kind: "card" }];
const num = (v) => Math.max(0, Math.round(Number(String(v ?? "").replace(/[,円¥\s]/g, "")) || 0));

export default async function handler(req, res) {
  const ctx = await requireAccounting(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  const accounts = (await redis.get(acctKey.bank(tenant))) || DEFAULT_ACCOUNTS;

  if (req.method === "GET") {
    const ids = await redis.smembers(acctKey.btxs(tenant));
    let list = ids.length ? await mgetByIds(ids, (id) => acctKey.btx(tenant, id)) : [];
    list.sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || 0) - (a.createdAt || 0));
    const sum = {
      balance: list.filter((t) => t.kind !== "card").reduce((s, t) => s + t.in - t.out, 0),
      accountCount: accounts.filter((a) => a.kind === "bank").length,
      unmatched: list.filter((t) => t.status === "未照合").length,
      toConfirm: list.filter((t) => t.status === "確認").length,
      rate: list.length ? Math.round(list.filter((t) => t.status === "照合済み").length / list.length * 100) : 0,
      card: list.filter((t) => t.kind === "card" && t.date.startsWith(new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 7))).reduce((s, t) => s + t.out, 0),
    };
    return res.status(200).json({ ok: true, data: { accounts, list: list.slice(0, 300), sum } });
  }

  if (req.method === "POST") {
    const b = req.body || {};
    const acc = accounts.find((a) => a.id === b.account);
    if (!acc || !Array.isArray(b.rows) || !b.rows.length) return res.status(400).json({ ok: false, error: "bad_request" });
    const T = await loadTargets(tenant);
    const existing = await redis.smembers(acctKey.btxs(tenant));
    const have = new Set((existing.length ? await mgetByIds(existing, (id) => acctKey.btx(tenant, id)) : []).map((t) => `${t.account}|${t.date}|${t.desc}|${t.in}|${t.out}`));
    let created = 0, dup = 0;
    for (const r of b.rows.slice(0, 1000)) {
      const tx = { account: acc.id, accountName: acc.name, kind: acc.kind, date: /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : "", desc: String(r.desc || "").slice(0, 80), in: num(r.in), out: num(r.out) };
      if (!tx.date || (!tx.in && !tx.out)) continue;
      const key = `${tx.account}|${tx.date}|${tx.desc}|${tx.in}|${tx.out}`;
      if (have.has(key)) { dup++; continue; }
      have.add(key);
      const m = matchTx(tx, T);
      if (m.ref) { // 同じ請求書・経費に二重で候補を出さない
        if (m.ref.type === "invoice") T.invoices = T.invoices.filter((i) => i.id !== m.ref.id);
        if (m.ref.type === "expense") T.expenses = T.expenses.filter((i) => i.id !== m.ref.id);
        if (m.ref.type === "cf") T.cf = T.cf.filter((i) => i.id !== m.ref.id);
      }
      const seq = await redis.incr(acctKey.btxSeq(tenant));
      const full = { id: `bt${seq}`, code: `BT${pad4(seq)}`, ...tx, status: m.status, ref: m.ref || null, createdAt: Date.now() };
      await redis.set(acctKey.btx(tenant, full.id), full);
      await redis.sadd(acctKey.btxs(tenant), full.id);
      created++;
    }
    return res.status(200).json({ ok: true, data: { created, dup } });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
