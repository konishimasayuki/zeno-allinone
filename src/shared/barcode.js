// JAN(EAN-13)バーコードをSVG文字列で作る。12桁ならチェックデジットを補う
const L = ["0001101","0011001","0010011","0111101","0100011","0110001","0101111","0111011","0110111","0001011"];
const G = ["0100111","0110011","0011011","0100001","0011101","0111001","0000101","0010001","0001001","0010111"];
const R = ["1110010","1100110","1101100","1000010","1011100","1001110","1010000","1000100","1001000","1110100"];
const PAR = ["LLLLLL","LLGLGG","LLGGLG","LLGGGL","LGLLGG","LGGLLG","LGGGLL","LGLGLG","LGLGGL","LGGLGL"];

export function janCheck(d12) {
  let s = 0;
  for (let i = 0; i < 12; i++) s += Number(d12[i]) * (i % 2 ? 3 : 1);
  return String((10 - (s % 10)) % 10);
}
export function normalizeJan(v) {
  const d = String(v || "").replace(/\D/g, "");
  if (d.length === 12) return d + janCheck(d);
  if (d.length === 13) return d;
  return "";
}
export function isValidJan(v) {
  const d = String(v || "").replace(/\D/g, "");
  return d.length === 13 && janCheck(d.slice(0, 12)) === d[12];
}
export function eanSvg(v, { h = 56, w = 1.6, text = true } = {}) {
  const d = normalizeJan(v);
  if (!d) return "";
  const par = PAR[Number(d[0])];
  let bits = "101";
  for (let i = 0; i < 6; i++) bits += (par[i] === "L" ? L : G)[Number(d[i + 1])];
  bits += "01010";
  for (let i = 0; i < 6; i++) bits += R[Number(d[i + 7])];
  bits += "101";
  const W = (bits.length + 18) * w;
  let rects = "";
  for (let i = 0; i < bits.length; i++) if (bits[i] === "1") rects += `<rect x="${(i + 9) * w}" y="0" width="${w}" height="${h}" fill="#000"/>`;
  const t = text ? `<text x="${W / 2}" y="${h + 12}" font-size="11" text-anchor="middle" font-family="monospace" letter-spacing="2">${d}</text>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${h + (text ? 16 : 0)}" viewBox="0 0 ${W} ${h + (text ? 16 : 0)}"><rect width="${W}" height="${h + 16}" fill="#fff"/>${rects}${t}</svg>`;
}
