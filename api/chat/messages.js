// api/chat/messages.js ── 社内チャット
//  GET  ?ch=general&after=<ms>  メッセージ取得（after 以降）／ ?channels=1 でチャンネル一覧
//  POST {ch, text}              投稿
import { redis } from "../_lib/redis.js";
import { guard } from "../_lib/mod.js";

const requireChat = guard("chat");
export const CHANNELS = [
  { id: "general", name: "全体連絡" }, { id: "sales", name: "営業" }, { id: "ga", name: "総務" }, { id: "random", name: "雑談" },
];
export const chatKey = (t, ch) => `zeno:${t}:chat:msgs:${ch}`;
const LIMIT = 300;

export default async function handler(req, res) {
  const ctx = await requireChat(req, res);
  if (!ctx) return;
  const { me, tenant } = ctx;

  if (req.method === "GET") {
    if (req.query.channels === "1") return res.status(200).json({ ok: true, data: CHANNELS });
    const ch = CHANNELS.find((c) => c.id === req.query.ch)?.id;
    if (!ch) return res.status(400).json({ ok: false, error: "bad_channel" });
    const after = Number(req.query.after) || 0;
    const all = await redis.lrange(chatKey(tenant, ch), -100, -1);
    const list = all.filter((m) => m.at > after);
    return res.status(200).json({ ok: true, data: list, me: { id: me.id, name: me.name } });
  }

  if (req.method === "POST") {
    const b = req.body || {};
    const ch = CHANNELS.find((c) => c.id === b.ch)?.id;
    const text = String(b.text || "").trim().slice(0, 1000);
    if (!ch || !text) return res.status(400).json({ ok: false, error: "bad_request" });
    const msg = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, at: Date.now(), userId: me.id, name: me.name, text };
    await redis.rpush(chatKey(tenant, ch), msg);
    await redis.ltrim(chatKey(tenant, ch), -LIMIT, -1);
    return res.status(200).json({ ok: true, data: msg });
  }
  return res.status(405).json({ ok: false, error: "method" });
}
