// 契約書テンプレート：一覧(GET)・登録(POST)。{{相手先}} {{開始日}} {{終了日}} {{金額}} は作成時に差し込む
import { redis } from "../../_lib/redis.js";
import { requireGa, gaKey2 } from "../_guard.js";

const DEF = [
  ["雇用契約書", "雇用", "雇用契約書\n\n{{会社}}（以下「甲」）と{{相手先}}（以下「乙」）は、次のとおり雇用契約を締結する。\n第1条（雇用期間）{{開始日}}から{{終了日}}まで\n第2条（就業場所・業務）甲が指定する場所・業務とする。\n第3条（賃金）別途、賃金規程および労働条件通知書による。\n第4条（その他）本契約に定めのない事項は、就業規則および関係法令による。"],
  ["業務委託契約書", "業務委託", "業務委託契約書\n\n{{会社}}（以下「甲」）と{{相手先}}（以下「乙」）は、次のとおり業務委託契約を締結する。\n第1条（委託業務）甲は乙に、別途定める業務を委託する。\n第2条（契約期間）{{開始日}}から{{終了日}}まで\n第3条（報酬）{{金額}}（税別）とし、月末締め翌月末払いとする。\n第4条（再委託）乙は、甲の承諾なく再委託してはならない。\n第5条（秘密保持）乙は、業務上知り得た秘密を第三者に漏らしてはならない。"],
  ["秘密保持契約書（NDA）", "NDA", "秘密保持契約書\n\n{{会社}}（以下「甲」）と{{相手先}}（以下「乙」）は、秘密情報の取扱いについて次のとおり契約する。\n第1条（秘密情報）開示された技術上・営業上の情報のうち、秘密と指定されたもの。\n第2条（義務）目的外使用および第三者への開示をしない。\n第3条（有効期間）{{開始日}}から{{終了日}}まで。契約終了後も2年間は効力を有する。"],
  ["賃貸借契約書", "賃貸借", "賃貸借契約書\n\n貸主{{相手先}}と借主{{会社}}は、次のとおり賃貸借契約を締結する。\n第1条（期間）{{開始日}}から{{終了日}}まで\n第2条（賃料）月額{{金額}}\n第3条（解約）6か月前までの書面による通知により解約できる。"],
  ["請負契約書", "請負", "請負契約書\n\n{{会社}}（以下「甲」）と{{相手先}}（以下「乙」）は、次のとおり請負契約を締結する。\n第1条（仕事の内容）別紙のとおり\n第2条（期間）{{開始日}}から{{終了日}}まで\n第3条（請負代金）{{金額}}（税別）\n第4条（検収）甲は、納品後10日以内に検収を行う。"],
].map(([name, type, body], i) => ({ id: `tpl_d${i + 1}`, name, type, body, builtin: true }));

export default async function handler(req, res) {
  const ctx = await requireGa(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  const custom = (await redis.get(gaKey2.templates(tenant))) || [];
  if (req.method === "GET") return res.status(200).json({ ok: true, data: [...DEF, ...custom] });
  if (req.method === "POST") {
    const b = req.body || {};
    if (!b.name || !b.body) return res.status(400).json({ ok: false, error: "missing" });
    const t = { id: `tpl_${Date.now()}`, name: String(b.name).slice(0, 40), type: String(b.type || "その他").slice(0, 20), body: String(b.body).slice(0, 8000) };
    await redis.set(gaKey2.templates(tenant), [...custom, t].slice(-30));
    return res.status(200).json({ ok: true, data: t });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
