// api/tasks/seed.js ── デモ用タスク12件を投入
import { redis } from "../_lib/redis.js";
import { guard, jstDate, DEMO_STAFF } from "../_lib/mod.js";
import { taskKey } from "./index.js";

const requireTasks = guard("tasks");
const addDays = (n) => jstDate(Date.now() + n * 86400000);

export default async function handler(req, res) {
  const ctx = await requireTasks(req, res);
  if (!ctx) return;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const { tenant, me } = ctx;
  if ((await redis.scard(taskKey.tasks(tenant))) > 0) return res.status(409).json({ ok: false, error: "already_seeded" });
  const S = DEMO_STAFF.map((s) => s.name);
  const T = [
    ["新店舗の見積書を作成", "天神店の内装工事の見積。10%と8%の品目を分けること", me.name, "doing", "高", 1],
    ["12月分の請求書を発行", "締め日は25日。適格請求書で出力", S[1], "todo", "高", 3],
    ["ポスレジの商品マスタ登録", "冬季メニューの追加と価格改定", S[0], "doing", "中", 2],
    ["年末調整の書類回収", "扶養控除申告書の未提出者へ連絡", S[3], "todo", "高", 5],
    ["在庫の実地棚卸", "12/28実施。担当割りを決める", S[2], "todo", "中", 14],
    ["取引先A社への訪問", "来期の契約更新の打ち合わせ", S[4], "done", "中", -2],
    ["ホームページの更新", "年末年始の営業案内を掲載", S[1], "done", "低", -4],
    ["経費精算の確認", "11月分の領収書チェック", S[3], "done", "中", -1],
    ["新入社員の研修資料", "eラーニングの教材をまとめる", S[0], "todo", "低", 20],
    ["クレーム対応の報告書", "B社の納期遅れの経緯をまとめる", S[2], "doing", "高", 0],
    ["勤怠の月次締め", "残業時間の集計と確認", me.name, "todo", "中", 6],
    ["バックアップの確認", "夜間バックアップの結果をチェック", S[4], "done", "低", -7],
  ];
  for (const [title, desc, assignee, status, priority, due] of T) {
    const seq = await redis.incr(taskKey.seq(tenant));
    const t = { id: `t${seq}`, title, desc, assignee, status, priority, due: addDays(due), createdBy: me.name, createdAt: Date.now() };
    await redis.set(taskKey.task(tenant, t.id), t);
    await redis.sadd(taskKey.tasks(tenant), t.id);
  }
  return res.status(200).json({ ok: true, count: T.length });
}
