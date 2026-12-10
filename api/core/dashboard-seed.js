// api/core/dashboard-seed.js ── デモ（会社コードTEST）専用：ダッシュボードの売上推移用に過去月のレジ売上合計を入れる
import { redis } from "../_lib/redis.js";
import { getCurrentUser } from "../_lib/core.js";
import { jstDate } from "../_lib/mod.js";

const addMonths = (ym, n) => { const [y, m] = ym.split("-").map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };

export default async function handler(req, res) {
  const me = await getCurrentUser(req);
  if (!me || me.scope !== "company" || me.company !== "TEST") return res.status(403).json({ ok: false, error: "forbidden" });
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const ym = jstDate().slice(0, 7);
  const base = [9200000, 10100000, 9800000, 10900000, 11500000, 12300000]; // 5か月前〜今月（今月は請求書分と合わせて目安）
  let n = 0;
  for (let i = 0; i < 6; i++) {
    const ok = await redis.set(`zeno:${me.company}:pos:sum:${addMonths(ym, i - 5)}`, base[i], { nx: true });
    if (ok) n++;
  }
  // 今日の予定（入出金予定）を数件
  const t = me.company, today = jstDate();
  if (me.effectiveModules.includes("accounting") && (await redis.set(`zeno:${t}:dashseed:cf:${today}`, 1, { nx: true }))) {
    for (const [type, partner, category, amount] of [["in", "九州エレクトロ株式会社", "売上入金", 396000], ["out", "西日本電機商会", "仕入支払", 248000], ["out", "福岡ビルメンテ", "諸経費", 55000]]) {
      const seq = await redis.incr(`zeno:${t}:accounting:seq:cf`);
      const id = `cf${seq}`;
      await redis.set(`zeno:${t}:accounting:cf:${id}`, { id, code: `CF${String(seq).padStart(4, "0")}`, type, date: today, category, partner, amount, status: "予定", note: "", createdAt: Date.now() });
      await redis.sadd(`zeno:${t}:accounting:cfentries`, id);
    }
  }
  return res.status(200).json({ ok: true, count: n });
}
