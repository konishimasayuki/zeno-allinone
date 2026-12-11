// api/accounting/subaccounts.js ── 補助科目の設定（科目ごとに複数）
//  GET：全科目ぶん { 科目コード: [{id,name}] } ／ POST {accountCode,name}：追加 ／ PUT {accountCode,id,name}：名前変更（仕訳の補助科目名も更新）
//  DELETE ?accountCode=&id=：削除（仕訳で使われていれば不可）
import { redis } from "../_lib/redis.js";
import { mgetByIds } from "../_lib/core.js";
import { requireAccounting, acctKey } from "./_guard.js";

const newId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export default async function handler(req, res) {
  const ctx = await requireAccounting(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  const subs = (await redis.get(acctKey.subaccounts(tenant))) || {};

  if (req.method === "GET") return res.status(200).json({ ok: true, data: subs });

  const b = req.method === "DELETE" ? req.query || {} : req.body || {};
  const code = String(b.accountCode || "");
  if (!code || !(await redis.get(acctKey.account(tenant, code)))) return res.status(404).json({ ok: false, error: "no_account" });
  const list = subs[code] || [];
  const journals = async () => { const ids = await redis.smembers(acctKey.journals(tenant)); return ids.length ? mgetByIds(ids, (id) => acctKey.journal(tenant, id)) : []; };
  const save = async () => { subs[code] = list; await redis.set(acctKey.subaccounts(tenant), subs); };

  if (req.method === "POST") {
    const name = String(b.name || "").trim();
    if (!name || name.length > 30) return res.status(400).json({ ok: false, error: "invalid_name" });
    if (list.some((s) => s.name === name)) return res.status(409).json({ ok: false, error: "name_exists" });
    list.push({ id: newId(), name });
    await save();
    return res.status(200).json({ ok: true, data: list });
  }

  const cur = list.find((s) => s.id === b.id);
  if (!cur) return res.status(404).json({ ok: false, error: "not_found" });

  if (req.method === "PUT") {
    const name = String(b.name || "").trim();
    if (!name || name.length > 30) return res.status(400).json({ ok: false, error: "invalid_name" });
    if (list.some((s) => s.id !== cur.id && s.name === name)) return res.status(409).json({ ok: false, error: "name_exists" });
    const old = cur.name;
    cur.name = name;
    if (old !== name) { // すでに入力した仕訳の補助科目名も合わせる
      for (const j of await journals()) {
        let hit = false;
        for (const l of j.lines || []) if (l.accountCode === code && l.subAccount === old) { l.subAccount = name; hit = true; }
        if (hit) await redis.set(acctKey.journal(tenant, j.id), j);
      }
    }
    await save();
    return res.status(200).json({ ok: true, data: list });
  }

  if (req.method === "DELETE") {
    const used = (await journals()).filter((j) => (j.lines || []).some((l) => l.accountCode === code && l.subAccount === cur.name)).length;
    if (used) return res.status(409).json({ ok: false, error: "in_use", count: used });
    list.splice(list.indexOf(cur), 1);
    await save();
    return res.status(200).json({ ok: true, data: list });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
