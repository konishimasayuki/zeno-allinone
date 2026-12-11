// api/sales/activities/seed.js ── デモ：営業活動の記録と、商談の関係者・次の予定を入れる
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requireSales, salesKey, pad4 } from "../_guard.js";
import { jstDate } from "../../_lib/mod.js";

const day = (n) => jstDate(Date.now() + n * 86400000);
const KINDS = ["訪問", "電話", "メール", "会議"];
const SUM = ["デモ実施・操作説明", "導入スケジュールの相談", "見積内容の確認", "POSレジの相談", "年間契約の条件調整", "担当者の変更連絡", "追加要望のヒアリング"];
const NEXT = ["見積の修正版を送付", "次回訪問のアポ", "稟議の状況を確認", "資料を送付"];
const STAFF = ["小西", "田中", "吉田"];

export default async function handler(req, res) {
  const ctx = await requireSales(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  if ((await redis.scard(salesKey.acts(tenant))) > 0) return res.status(409).json({ ok: false, error: "already_seeded" });

  const cids = await redis.smembers(salesKey.customers(tenant));
  const customers = cids.length ? await mgetByIds(cids, (id) => salesKey.customer(tenant, id)) : [];
  customers.sort((a, b) => a.code.localeCompare(b.code));
  let n = 0;
  for (let i = 0; i < 70; i++) {
    const c = customers[(i * 7) % Math.max(1, customers.length)];
    if (!c) break;
    const seq = await redis.incr(salesKey.actSeq(tenant));
    const id = `a${seq}`;
    const a = { id, code: `A${pad4(seq)}`, customerId: c.id, customerName: c.name, kind: KINDS[i % 4], date: day(-((i * 3) % 26) - (i < 12 ? 0 : 5)),
      summary: SUM[i % SUM.length], nextAction: i % 3 === 0 ? NEXT[i % NEXT.length] : "", nextDate: i % 3 === 0 ? day(2 + (i % 6)) : "",
      staff: STAFF[i % 3], createdAt: Date.now() - i * 3600000 };
    await redis.set(salesKey.act(tenant, id), a);
    await redis.sadd(salesKey.acts(tenant), id);
    n++;
  }
  // 商談に関係者・次の予定（上位の数件）
  const dids = await redis.smembers(salesKey.deals(tenant));
  const deals = dids.length ? await mgetByIds(dids, (id) => salesKey.deal(tenant, id)) : [];
  deals.sort((a, b) => a.code.localeCompare(b.code));
  for (const [i, d] of deals.slice(0, 12).entries()) {
    const c = customers.find((x) => x.id === d.customerId);
    d.contacts = [
      { name: c?.contactPerson || "担当者", role: "決裁者", title: "代表" },
      { name: ["高木 真一", "松尾 恵", "原 隆"][i % 3], role: "担当窓口", title: "総務" },
      { name: ["小西", "田中", "吉田"][i % 3], role: "担当営業", title: "当社" },
    ];
    d.events = [{ date: `${day(2 + (i % 5))} 10:00`, text: "最終打ち合わせ", kind: "訪問" }, { date: `${day(4 + (i % 5))}`, text: "見積の修正版を送付", kind: "タスク" }];
    await redis.set(salesKey.deal(tenant, d.id), d);
  }
  return res.status(200).json({ ok: true, count: n });
}
