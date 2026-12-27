// src/shared/imageResize.js ── 画像ファイルを 4:3・最大 480x360 のJPEGに縮小して data URL にする（商品サムネイル用）
// WebP が作れるブラウザは WebP（同じ見た目で JPEG の半分くらいの重さ）、作れなければ JPEG
export function fileToThumb(file, w = 480, h = 360, q = 0.78) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const g = c.getContext("2d");
      g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);
      // 中央を 4:3 で切り出す（cover）
      const s = Math.max(w / img.width, h / img.height);
      const dw = img.width * s, dh = img.height * s;
      g.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
      URL.revokeObjectURL(url);
      const webp = c.toDataURL("image/webp", q);
      resolve(webp.startsWith("data:image/webp") ? webp : c.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("bad_image")); };
    img.src = url;
  });
}
