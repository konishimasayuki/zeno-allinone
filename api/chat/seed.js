// api/chat/seed.js ── デモ用：各チャンネルに会話を投入（空のときだけ）
import { redis } from "../_lib/redis.js";
import { guard, DEMO_STAFF } from "../_lib/mod.js";
import { chatKey } from "./messages.js";

const requireChat = guard("chat");
export default async function handler(req, res) {
  const ctx = await requireChat(req, res);
  if (!ctx) return;
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "method" });
  const { tenant, me } = ctx;
  if ((await redis.llen(chatKey(tenant, "general"))) > 0) return res.status(409).json({ ok: false, error: "already_seeded" });
  const [a, b, c, d, e] = DEMO_STAFF;
  const me_ = { id: me.id, name: me.name };
  const script = {
    general: [
      [me_, "おはようございます。今日は13時から全体ミーティングです。"], [a, "了解です。資料は共有フォルダに置いてあります。"],
      [b, "年末の営業カレンダーを更新しました。ご確認ください。"], [me_, "ありがとうございます。助かります。"],
    ],
    sales: [
      [c, "A社の見積、10%と8%の品目を分けて出し直しました。"], [me_, "確認します。請求書にも引き継げましたか？"],
      [c, "はい、見積から請求書に変換できました。"], [e, "来週の訪問は火曜の午後で調整中です。"],
    ],
    ga: [
      [d, "年末調整の書類、まだ未提出の方が3名います。"], [me_, "今日中にリマインドをお願いします。"], [d, "承知しました。"],
    ],
    random: [
      [e, "近くに新しいカフェができてましたよ。ランチ行きませんか？"], [b, "いいですね！12時に出ましょう。"],
    ],
  };
  let t = Date.now() - 6 * 3600 * 1000, n = 0;
  for (const [ch, msgs] of Object.entries(script)) {
    for (const [u, text] of msgs) {
      t += 7 * 60 * 1000;
      await redis.rpush(chatKey(tenant, ch), { id: `s${t}-${n++}`, at: t, userId: u.id, name: u.name, text });
    }
  }
  return res.status(200).json({ ok: true, count: n });
}
