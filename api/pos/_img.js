// api/pos/_img.js ── 商品画像(data URL)をバイナリで返す。版(v)つきURLなので長期キャッシュさせる
export function sendImage(res, dataUrl) {
  const m = /^data:(image\/[a-z+.-]+);base64,(.+)$/i.exec(dataUrl || "");
  if (!m) return res.status(404).end();
  res.setHeader("Content-Type", m[1]);
  // s-maxage で Vercel のCDNにも置く（2人目以降のお客様はサーバー・Redisを通らずに届く）。URLに版が入るので古い画像が残ることはない
  res.setHeader("Cache-Control", "public, max-age=31536000, s-maxage=31536000, immutable");
  if (m[1].includes("svg")) res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'");
  return res.status(200).send(Buffer.from(m[2], "base64"));
}
