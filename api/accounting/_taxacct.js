// api/accounting/_taxacct.js ── 消費税の設定に合わせて 仮払消費税・仮受消費税 を科目マスタに用意する
//  本則課税：仮払消費税(106)＋仮受消費税(206) ／ 簡易課税：仮受消費税(206)のみ ／ 免税：なし
import { redis } from "../_lib/redis.js";
import { acctKey } from "./_guard.js";
import { TAX_ACCOUNTS } from "./_coa.js";

// codes：すでに分かっている科目コード一覧（渡すと追加の問い合わせを減らせる）。足りない科目を作って、増えた分を含む一覧を返す
export async function ensureTaxAccounts(tenant, codes) {
  const [tax, have] = await Promise.all([redis.get(acctKey.tax(tenant)), codes ? Promise.resolve(codes) : redis.smembers(acctKey.accounts(tenant))]);
  if (!tax || (tax.mode !== "standard" && tax.mode !== "simple")) return have;
  if (have.length === 0) return have; // 標準科目の初期化前
  const want = (tax.mode === "standard" ? ["106", "206"] : ["206"]).filter((c) => !have.includes(c));
  for (const c of want) {
    await redis.set(acctKey.account(tenant, c), TAX_ACCOUNTS[c]);
    await redis.sadd(acctKey.accounts(tenant), c);
  }
  return [...have, ...want];
}
