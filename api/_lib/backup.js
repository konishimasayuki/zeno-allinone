// api/_lib/backup.js ── 会社ごとのバックアップ（R2へ暗号化して保存）と復元
//  保存先：backups/{会社コード}/{YYYY-MM-DD_HHmmss}[_種類].zeno   （会社ごとに直近7日分を保持）
//  中身  ：JSON → gzip → AES-256-GCM で暗号化（鍵は環境変数 BACKUP_ENC_KEY）
import crypto from "node:crypto";
import zlib from "node:zlib";
import { redis } from "./redis.js";
import { k } from "./core.js";
import { r2Put, r2Get, r2List, r2Delete } from "./r2.js";

export const KEEP_DAYS = 7;
const FORMAT = "zeno-backup-v1";

// ── 暗号化 ─────────────────────────────────────────
function encKey() {
  const raw = process.env.BACKUP_ENC_KEY || "";
  if (!raw) throw new Error("BACKUP_ENC_KEY が設定されていません");
  return crypto.createHash("sha256").update(raw).digest(); // 任意の文字列から32バイトの鍵を作る
}
export function encrypt(buf) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", encKey(), iv);
  const body = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([Buffer.from("ATB1"), iv, c.getAuthTag(), body]);
}
export function decrypt(buf) {
  if (buf.subarray(0, 4).toString() !== "ATB1") throw new Error("バックアップの形式が違います");
  const iv = buf.subarray(4, 16), tag = buf.subarray(16, 32), body = buf.subarray(32);
  const d = crypto.createDecipheriv("aes-256-gcm", encKey(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(body), d.final()]);
}

// ── データの書き出し ──────────────────────────────
async function scanKeys(pattern) {
  const keys = [];
  let cursor = "0";
  for (let i = 0; i < 100000; i++) {
    const [next, batch] = await redis.scan(cursor, { match: pattern, count: 1000 });
    keys.push(...batch);
    cursor = String(next);
    if (cursor === "0") break;
  }
  return [...new Set(keys)];
}

// 文字列（JSON・数値）はMGETでまとめて取得し、取れなかったキーはセットとして取得する（命令数を少なくするため）
async function readKeys(keys) {
  const strings = {}, sets = {};
  for (let i = 0; i < keys.length; i += 200) {
    const part = keys.slice(i, i + 200);
    const vals = await redis.mget(...part);
    part.forEach((key, j) => { if (vals[j] !== null && vals[j] !== undefined) strings[key] = vals[j]; });
  }
  for (const key of keys) {
    if (key in strings) continue;
    const members = await redis.smembers(key);
    if (members && members.length) sets[key] = members;
  }
  return { strings, sets };
}

export async function dumpCompany(code) {
  const keys = await scanKeys(`zeno:${code}:*`);
  const { strings, sets } = await readKeys(keys);
  const company = await redis.get(k.company(code));
  return { format: FORMAT, company: code, companyRecord: company, createdAt: new Date().toISOString(), counts: { strings: Object.keys(strings).length, sets: Object.keys(sets).length }, strings, sets };
}

// ── 保存・一覧・削除 ──────────────────────────────
function stamp(d = new Date()) {
  const j = new Date(d.getTime() + 9 * 3600 * 1000); // 日本時間
  const p = (n) => String(n).padStart(2, "0");
  return `${j.getUTCFullYear()}-${p(j.getUTCMonth() + 1)}-${p(j.getUTCDate())}_${p(j.getUTCHours())}${p(j.getUTCMinutes())}${p(j.getUTCSeconds())}`;
}
const prefixOf = (code) => `backups/${code}/`;

export async function backupCompany(code, label = "") {
  const data = await dumpCompany(code);
  const packed = encrypt(zlib.gzipSync(Buffer.from(JSON.stringify(data))));
  const key = `${prefixOf(code)}${stamp()}${label ? "_" + label : ""}.zeno`;
  await r2Put(key, packed);
  return { key, size: packed.length, counts: data.counts };
}

export async function listBackups(code) {
  const items = await r2List(prefixOf(code));
  // 新しい順（保存日時、同じならファイル名）
  return items.sort((a, b) => (Date.parse(b.lastModified) || 0) - (Date.parse(a.lastModified) || 0) || (b.key > a.key ? 1 : b.key < a.key ? -1 : 0));
}

// 会社ごとに、作成から KEEP_DAYS 日を過ぎたバックアップを削除（最新の1件は必ず残す）
export async function pruneCompany(code, now = Date.now()) {
  const items = await listBackups(code);
  const limit = now - KEEP_DAYS * 24 * 3600 * 1000;
  let deleted = 0;
  for (const [i, it] of items.entries()) {
    if (i === 0) continue;
    const t = Date.parse(it.lastModified);
    if (t && t < limit) { await r2Delete(it.key); deleted++; }
  }
  return deleted;
}

export async function loadBackup(key) {
  const buf = await r2Get(key);
  if (!buf) throw new Error("バックアップが見つかりません");
  const data = JSON.parse(zlib.gunzipSync(decrypt(buf)).toString());
  if (data.format !== FORMAT) throw new Error("バックアップの形式が違います");
  return data;
}

// 全社のバックアップ（毎晩の自動実行）。結果をログに残す
export async function backupAll({ deadlineMs = 280000, label = "", saveLog = true } = {}) {
  const started = Date.now();
  const codes = (await redis.smembers(k.companies())).sort();
  const results = [];
  for (const code of codes) {
    if (Date.now() - started > deadlineMs) { results.push({ code, ok: false, error: "時間切れのため次回に実行" }); continue; }
    try {
      const r = await backupCompany(code, label);
      const pruned = await pruneCompany(code);
      results.push({ code, ok: true, key: r.key, size: r.size, keys: r.counts.strings + r.counts.sets, pruned });
    } catch (e) {
      results.push({ code, ok: false, error: String(e.message || e) });
    }
  }
  const log = { at: new Date().toISOString(), ok: results.every((r) => r.ok), results };
  if (saveLog) await redis.set("zeno:_super:backup:last", log); // 毎晩の自動実行の結果だけを記録
  return log;
}

// ── 復元 ──────────────────────────────────────────
// mode: "replace" … 会社のデータを全部消してバックアップの内容に入れ替える
//       "diff"    … バックアップにあって今ないデータを戻す。今あるデータは残す
//                   overwriteChanged=true なら、内容が違うデータもバックアップの内容に戻す
// 一覧（セット）は「差分」では合わせる（今の要素も残す）、採番の数字は大きい方を使う（番号の重複を防ぐ）
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isSeq = (key) => /:seq:/.test(key);

export async function planRestore(code, data, mode, overwriteChanged = false) {
  if (data.company !== code) throw new Error("別の会社のバックアップです");
  const curKeys = await scanKeys(`zeno:${code}:*`);
  const cur = await readKeys(curKeys);
  const plan = { add: [], update: [], keep: [], remove: [], setMerge: [] };
  for (const [key, val] of Object.entries(data.strings)) {
    if (!(key in cur.strings)) plan.add.push(key);
    else if (same(cur.strings[key], val)) plan.keep.push(key);
    else if (mode === "replace" || overwriteChanged || isSeq(key)) plan.update.push(key);
    else plan.keep.push(key);
  }
  for (const [key, members] of Object.entries(data.sets)) {
    const now = cur.sets[key] || [];
    if (!now.length) plan.add.push(key);
    else if (same([...now].sort(), [...members].sort())) plan.keep.push(key);
    else plan.setMerge.push(key);
  }
  if (mode === "replace") {
    for (const key of curKeys) if (!(key in data.strings) && !(key in data.sets)) plan.remove.push(key);
  }
  return { plan, cur };
}

export async function restoreCompany(code, data, mode, overwriteChanged = false) {
  const { plan, cur } = await planRestore(code, data, mode, overwriteChanged);
  if (mode === "replace") {
    for (let i = 0; i < plan.remove.length; i += 200) await redis.del(...plan.remove.slice(i, i + 200));
  }
  for (const key of [...plan.add, ...plan.update]) {
    if (key in data.strings) {
      let v = data.strings[key];
      if (isSeq(key) && key in cur.strings) v = Math.max(Number(v) || 0, Number(cur.strings[key]) || 0);
      await redis.set(key, v);
    } else if (key in data.sets) {
      if (mode === "replace") await redis.del(key);
      await redis.sadd(key, ...data.sets[key]);
    }
  }
  for (const key of plan.setMerge) {
    if (mode === "replace") { await redis.del(key); await redis.sadd(key, ...data.sets[key]); }
    else await redis.sadd(key, ...data.sets[key]);
  }
  // 会社の登録情報が消えていれば戻す
  if (data.companyRecord && !(await redis.get(k.company(code)))) {
    await redis.set(k.company(code), data.companyRecord);
    await redis.sadd(k.companies(), code);
  }
  return summarize(plan);
}

export function summarize(plan) {
  return { add: plan.add.length, update: plan.update.length, keep: plan.keep.length, remove: plan.remove.length, setMerge: plan.setMerge.length };
}
