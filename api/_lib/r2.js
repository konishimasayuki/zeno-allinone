// api/_lib/r2.js ── Cloudflare R2（S3互換）への保存・取得・一覧・削除
// 環境変数：R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET
//           （テスト用に R2_ENDPOINT を指定すると、その接続先を使う）
import { AwsClient } from "aws4fetch";

export function r2Configured() {
  return !!(process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET &&
    (process.env.R2_ACCOUNT_ID || process.env.R2_ENDPOINT));
}

function client() {
  return new AwsClient({
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    service: "s3",
    region: "auto",
  });
}

function base() {
  const ep = process.env.R2_ENDPOINT || `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  return `${ep.replace(/\/$/, "")}/${process.env.R2_BUCKET}`;
}

const enc = (key) => key.split("/").map(encodeURIComponent).join("/");

export async function r2Put(key, body, contentType = "application/octet-stream") {
  const r = await client().fetch(`${base()}/${enc(key)}`, { method: "PUT", body, headers: { "Content-Type": contentType } });
  if (!r.ok) throw new Error(`R2 保存に失敗しました（${r.status}）`);
}

export async function r2Get(key) {
  const r = await client().fetch(`${base()}/${enc(key)}`, { method: "GET" });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`R2 取得に失敗しました（${r.status}）`);
  return Buffer.from(await r.arrayBuffer());
}

export async function r2Delete(key) {
  const r = await client().fetch(`${base()}/${enc(key)}`, { method: "DELETE" });
  if (!r.ok && r.status !== 404) throw new Error(`R2 削除に失敗しました（${r.status}）`);
}

// prefix 以下の一覧（ListObjectsV2）。[{ key, size, lastModified }]
export async function r2List(prefix) {
  const out = [];
  let token = "";
  for (let i = 0; i < 50; i++) {
    const q = new URLSearchParams({ "list-type": "2", prefix, "max-keys": "1000" });
    if (token) q.set("continuation-token", token);
    const r = await client().fetch(`${base()}?${q.toString()}`, { method: "GET" });
    if (!r.ok) throw new Error(`R2 一覧の取得に失敗しました（${r.status}）`);
    const xml = await r.text();
    for (const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      const block = m[1];
      const pick = (tag) => (block.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`)) || [])[1] || "";
      out.push({ key: decodeXml(pick("Key")), size: Number(pick("Size")) || 0, lastModified: pick("LastModified") });
    }
    const truncated = /<IsTruncated>true<\/IsTruncated>/.test(xml);
    token = decodeXml((xml.match(/<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/) || [])[1] || "");
    if (!truncated || !token) break;
  }
  return out;
}

function decodeXml(s) {
  return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}
