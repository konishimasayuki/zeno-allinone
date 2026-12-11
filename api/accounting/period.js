// api/accounting/period.js ── 会計期間：決算月と「今は第何期か」の参照・変更
//  GET：{ fiscalMonth, closing, startMonth, curFy, firstFy, term } ／ PUT：{ term }（今の期を第N期にする）
import { redis } from "../_lib/redis.js";
import { periodKey } from "../_lib/acctSettings.js";
import { requireAccounting } from "./_guard.js";
import { periodInfo } from "./_period.js";

export default async function handler(req, res) {
  const ctx = await requireAccounting(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method === "PUT") {
    const term = parseInt(req.body?.term, 10);
    if (!(term >= 1 && term <= 200)) return res.status(400).json({ ok: false, error: "invalid_term" });
    const i = await periodInfo(tenant);
    await redis.set(periodKey(tenant), { firstFy: i.curFy - term + 1 });
  } else if (req.method !== "GET") return res.status(405).json({ ok: false, error: "method" });
  const i = await periodInfo(tenant);
  return res.status(200).json({ ok: true, data: { ...i, term: i.firstFy === null ? null : i.curFy - i.firstFy + 1 } });
}
