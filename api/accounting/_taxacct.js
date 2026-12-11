// api/accounting/_taxacct.js ── 消費税の設定に合わせて 仮払消費税・仮受消費税 を科目マスタに用意する
//  本則課税：仮払消費税(106)＋仮受消費税(206) ／ 簡易課税：仮受消費税(206)のみ ／ 免税：なし
import { redis } from "../_lib/redis.js";
import { acctKey } from "./_guard.js";
import { TAX_ACCOUNTS } from "./_coa.js";

export async function ensureTaxAccounts(tenant) {
  const tax = await redis.get(acctKey.tax(tenant));
  if (!tax || (tax.mode !== "standard" && tax.mode !== "simple")) return;
  if ((await redis.scard(acctKey.accounts(tenant))) === 0) return; // 標準科目の初期化前
  const want = tax.mode === "standard" ? ["106", "206"] : ["206"];
  for (const c of want) {
    const has = await redis.get(acctKey.account(tenant, c));
    if (has) continue;
    // 同じコードを別の科目に使っていないので、そのまま追加できる
    await redis.set(acctKey.account(tenant, c), TAX_ACCOUNTS[c]);
    await redis.sadd(acctKey.accounts(tenant), c);
  }
}
