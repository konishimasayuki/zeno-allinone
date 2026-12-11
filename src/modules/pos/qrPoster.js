// テーブルオーダー用QRポップ（ハガキサイズ 100×148mm / 300dpi = 1181×1748px）
// 「Order」吹き出し＋「スマホで注文」＋テーブル名＋スマホ枠のQR＋案内ボタンのデザイン。
// 描画は drawQrPoster(g, opts) に分離（ブラウザ・Node どちらの canvas でも描ける）。

export const POSTER_W = 1181;
export const POSTER_H = 1748;
export const POSTER_DPI = 300;

const C = {
  bg: "#F8F2E7",
  brown: "#6B4A2E",
  green: "#3E9E78",
  orange: "#F08A24",
  white: "#FFFFFF",
};
const JP = "'Noto Sans JP','Noto Sans CJK JP','Hiragino Sans',sans-serif";

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// 背景の薄い料理イラスト（線画）
function doodles(g) {
  g.save();
  g.strokeStyle = C.brown;
  g.globalAlpha = 0.13;
  g.lineWidth = 6;
  g.lineCap = "round";
  const bowl = (x, y, s) => {
    g.beginPath(); g.ellipse(x, y, 70 * s, 16 * s, 0, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(x - 70 * s, y); g.quadraticCurveTo(x, y + 110 * s, x + 70 * s, y); g.stroke();
    g.beginPath(); g.moveTo(x - 20 * s, y - 10 * s); g.lineTo(x + 60 * s, y - 80 * s); g.moveTo(x - 5 * s, y - 8 * s); g.lineTo(x + 78 * s, y - 70 * s); g.stroke();
  };
  const cup = (x, y, s) => {
    rr(g, x - 45 * s, y - 40 * s, 90 * s, 90 * s, 14 * s); g.stroke();
    g.beginPath(); g.arc(x + 55 * s, y + 5 * s, 22 * s, -Math.PI / 2, Math.PI / 2); g.stroke();
    for (const dx of [-18, 12]) {
      g.beginPath(); g.moveTo(x + dx * s, y - 55 * s);
      g.bezierCurveTo(x + (dx - 14) * s, y - 75 * s, x + (dx + 14) * s, y - 90 * s, x + dx * s, y - 110 * s); g.stroke();
    }
  };
  const plate = (x, y, s) => {
    g.beginPath(); g.arc(x, y, 70 * s, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(x, y, 45 * s, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(x - 105 * s, y - 60 * s); g.lineTo(x - 105 * s, y + 70 * s); g.stroke();
    g.beginPath(); g.moveTo(x + 105 * s, y - 60 * s); g.quadraticCurveTo(x + 125 * s, y - 10 * s, x + 105 * s, y + 10 * s); g.lineTo(x + 105 * s, y + 70 * s); g.stroke();
  };
  bowl(140, 170, 1);
  cup(1060, 200, 1);
  plate(95, 1010, 0.9);
  bowl(1095, 820, 0.85);
  cup(110, 1560, 0.9);
  plate(1080, 1530, 0.9);
  g.restore();
}

// 文字が幅に収まるまでフォントを縮める
function fitFont(g, text, weight, size, maxW, min = 28) {
  let s = size;
  for (; s > min; s -= 2) {
    g.font = `${weight} ${s}px ${JP}`;
    if (g.measureText(text).width <= maxW) break;
  }
  return s;
}

/**
 * @param g  CanvasRenderingContext2D（POSTER_W×POSTER_H）
 * @param o  { qr: 描画可能なQR画像, table: テーブル名(必須), shop: 店名(任意) }
 */
export function drawQrPoster(g, { qr, table, shop }) {
  const W = POSTER_W, H = POSTER_H, cx = W / 2;
  g.textAlign = "center";
  g.textBaseline = "alphabetic";

  // 背景
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  doodles(g);

  // 「Order」吹き出し
  const bw = 380, bh = 150, bx = cx - bw / 2, by = 95;
  g.fillStyle = C.green;
  rr(g, bx, by, bw, bh, 75); g.fill();
  g.beginPath(); g.moveTo(bx + 90, by + bh - 6); g.lineTo(bx + 70, by + bh + 46); g.lineTo(bx + 150, by + bh - 6); g.closePath(); g.fill();
  g.fillStyle = C.white;
  g.font = "italic 700 96px Georgia,'Times New Roman',serif";
  g.fillText("Order", cx, by + 106);

  // タイトル
  g.fillStyle = C.brown;
  g.font = `700 128px ${JP}`;
  g.fillText("スマホで注文", cx, 440);

  // テーブル名（必須・大きく）
  const tname = String(table || "").trim();
  const ts = fitFont(g, tname, 900, 92, W - 260, 40);
  g.font = `900 ${ts}px ${JP}`;
  const tw = Math.max(520, Math.min(W - 160, g.measureText(tname).width + 140));
  rr(g, cx - tw / 2, 480, tw, 140, 70);
  g.fillStyle = C.brown; g.fill();
  g.fillStyle = C.white;
  g.textBaseline = "middle";
  g.fillText(tname, cx, 553);
  g.textBaseline = "alphabetic";

  // スマホ枠
  const px = 165, py = 670, pw = W - 330, ph = 980;
  g.fillStyle = C.white;
  rr(g, px, py, pw, ph, 96); g.fill();
  g.lineWidth = 18; g.strokeStyle = C.brown;
  rr(g, px, py, pw, ph, 96); g.stroke();
  g.fillStyle = C.brown;
  rr(g, cx - 140, py - 2, 280, 46, 20); g.fill();

  // QR＋オレンジのコーナー枠
  const qs = 560, qx = cx - qs / 2, qy = py + 110;
  g.imageSmoothingEnabled = false;
  g.drawImage(qr, qx, qy, qs, qs);
  g.imageSmoothingEnabled = true;
  const m = 34, L = 96, x0 = qx - m, y0 = qy - m, x1 = qx + qs + m, y1 = qy + qs + m;
  g.strokeStyle = C.orange; g.lineWidth = 16; g.lineCap = "square";
  g.beginPath();
  g.moveTo(x0, y0 + L); g.lineTo(x0, y0); g.lineTo(x0 + L, y0);
  g.moveTo(x1 - L, y0); g.lineTo(x1, y0); g.lineTo(x1, y0 + L);
  g.moveTo(x0, y1 - L); g.lineTo(x0, y1); g.lineTo(x0 + L, y1);
  g.moveTo(x1 - L, y1); g.lineTo(x1, y1); g.lineTo(x1, y1 - L);
  g.stroke();
  g.lineCap = "butt";

  // 案内ボタン（上向きのしっぽ付き）
  const ow = 640, oh = 170, ox = cx - ow / 2, oy = y1 + 64;
  g.fillStyle = C.orange;
  g.beginPath(); g.moveTo(cx - 30, oy + 2); g.lineTo(cx, oy - 30); g.lineTo(cx + 30, oy + 2); g.closePath(); g.fill();
  rr(g, ox, oy, ow, oh, 85); g.fill();
  g.fillStyle = C.white;
  g.font = `700 56px ${JP}`;
  g.fillText("コードを読み取り", cx, oy + 76);
  g.fillText("注文画面へ", cx, oy + 144);

  // 店名（任意）
  if (shop) {
    g.fillStyle = C.brown;
    const ss = fitFont(g, shop, 700, 46, W - 200, 26);
    g.font = `700 ${ss}px ${JP}`;
    g.fillText(shop, cx, H - 38);
  }
}

// --- PNG に 300dpi(pHYs) を書き込む：印刷アプリでそのままハガキサイズになる ---
const CRC_T = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(b) { let c = 0xffffffff; for (const x of b) c = CRC_T[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

export function withDpi(png, dpi = POSTER_DPI) {
  const ppm = Math.round(dpi / 0.0254);
  const chunk = new Uint8Array(21);
  const dv = new DataView(chunk.buffer);
  dv.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // "pHYs"
  dv.setUint32(8, ppm); dv.setUint32(12, ppm); chunk[16] = 1;
  dv.setUint32(17, crc32(chunk.subarray(4, 17)));
  const at = 33; // signature(8) + IHDR(25)
  const out = new Uint8Array(png.length + 21);
  out.set(png.subarray(0, at)); out.set(chunk, at); out.set(png.subarray(at), at + 21);
  return out;
}
