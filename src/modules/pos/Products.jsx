import { useEffect, useMemo, useState } from "react";
import { yen } from "../../shared/tax.js";
import { fileToThumb } from "../../shared/imageResize.js";

const EMPTY = { name: "", price: 0, category: "", isFood: true, active: true, onMenu: true, barcode: "", allergens: "", tr: {}, trLocked: [], imgV: 0 };
const LANGS = [["en", "English"], ["ko", "한국어"], ["zh", "中文"]];
const PAGE = 60;
const nfkc = (s) => String(s || "").normalize("NFKC").trim().toLowerCase();
const imgUrl = (p) => `/api/pos/img?p=${p.id}&v=${p.imgV}`;
const hasTr = (p) => LANGS.every(([l]) => p.tr?.[l]?.name);
const api = (url, method, body) => fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());


// CSV（Excel・Googleスプレッドシートの「CSV書き出し」想定。"…" の中のカンマ・改行にも対応）
function parseCSV(text) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => String(x).trim() !== ""));
}
const CSV_TEMPLATE = "\uFEFFカテゴリ,商品名,価格（税込）,税抜価格,中国語名,英語名,韓国語名,飲食物,画像ファイル\n麺,担々麺,1078,980,担担面,Dan Dan Noodles,탄탄면,1,担々麺.jpg\n";

// zipの中の画像を取り出す（ライブラリなし。無圧縮と deflate に対応、Windows/Macで作ったzipの日本語名もOK）
async function unzipImages(file) {
  const buf = new Uint8Array(await file.arrayBuffer()); const dv = new DataView(buf.buffer);
  let e = buf.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("zipを読めませんでした");
  const n = dv.getUint16(e + 10, true); let o = dv.getUint32(e + 16, true); const out = [];
  const utf8 = new TextDecoder("utf-8", { fatal: true }); let sjis; try { sjis = new TextDecoder("shift_jis"); } catch { sjis = null; }
  for (let i = 0; i < n; i++) {
    if (dv.getUint32(o, true) !== 0x02014b50) break;
    const flag = dv.getUint16(o + 8, true), method = dv.getUint16(o + 10, true), csize = dv.getUint32(o + 20, true);
    const nl = dv.getUint16(o + 28, true), el = dv.getUint16(o + 30, true), cl = dv.getUint16(o + 32, true), lo = dv.getUint32(o + 42, true);
    const raw = buf.subarray(o + 46, o + 46 + nl); o += 46 + nl + el + cl;
    let name; if (flag & 0x800) name = new TextDecoder().decode(raw); else { try { name = utf8.decode(raw); } catch { name = sjis ? sjis.decode(raw) : new TextDecoder().decode(raw); } }
    const base = name.split("/").pop();
    if (!base || base.startsWith(".") || name.includes("__MACOSX") || !/\.(jpe?g|png|webp|gif)$/i.test(base)) continue;
    const start = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
    const data = buf.slice(start, start + csize);
    let bytes;
    if (method === 0) bytes = data;
    else if (method === 8) bytes = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    else continue;
    const ext = base.split(".").pop().toLowerCase();
    out.push(new File([bytes], base, { type: ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : ext === "gif" ? "image/gif" : "image/jpeg" }));
  }
  return out;
}

export default function Products({ onBack, embedded }) {
  const [list, setList] = useState([]);
  const [edit, setEdit] = useState(null);
  const [cat, setCat] = useState("すべて");
  const [q, setQ] = useState("");
  const [more, setMore] = useState({});
  const [msg, setMsg] = useState("");

  async function load() {
    const j = await api("/api/pos/products", "GET");
    setList(j.ok ? j.data : []);
  }
  useEffect(() => { load(); }, []);

  const cats = useMemo(() => {
    const m = new Map();
    for (const p of list) { const c = p.category || "未分類"; m.set(c, (m.get(c) || 0) + 1); }
    return [...m.entries()];
  }, [list]);
  const shown = useMemo(() => {
    const k = nfkc(q);
    return list.filter((p) => {
      if (cat !== "すべて" && (p.category || "未分類") !== cat) return false;
      if (!k) return true;
      return [p.name, p.category, ...LANGS.map(([l]) => p.tr?.[l]?.name)].some((s) => nfkc(s).includes(k));
    });
  }, [list, cat, q]);
  const groups = useMemo(() => {
    const m = new Map();
    for (const p of shown) { const c = p.category || "未分類"; if (!m.has(c)) m.set(c, []); m.get(c).push(p); }
    return [...m.entries()];
  }, [shown]);

  async function bulkImages(picked) {
    let files = [];
    for (const f of picked) {
      if (/\.zip$/i.test(f.name) || f.type.includes("zip")) {
        setMsg("zipを開いています…");
        try { files.push(...(await unzipImages(f))); } catch { setMsg(`${f.name} を開けませんでした`); return; }
      } else files.push(f);
    }
    if (!files.length) { setMsg("画像が見つかりませんでした"); return; }
    let ok = 0; const miss = [];
    for (const f of files) {
      const stem = f.name.replace(/\.[^.]+$/, "");
      const p = list.find((x) => nfkc(x.name) === nfkc(stem) || x.id === stem);
      if (!p) { miss.push(f.name); continue; }
      setMsg(`画像を登録中… ${ok + miss.length + 1} / ${files.length}`);
      try { await api(`/api/pos/products/${p.id}`, "PUT", { image: await fileToThumb(f), autoTranslate: false }); ok++; } catch { miss.push(f.name); }
    }
    setMsg(`画像を ${ok} 件登録しました。${miss.length ? `商品名と一致しなかったファイル：${miss.slice(0, 8).join("、")}${miss.length > 8 ? " ほか" : ""}` : ""}`);
    load();
  }
  async function importCSV(file) {
    const text = (await file.text()).replace(/^\uFEFF/, "");
    const rows = parseCSV(text);
    if (rows.length < 2) { setMsg("CSVに商品の行がありません"); return; }
    const head = rows[0].map((h) => nfkc(h).replace(/\s/g, ""));
    const col = (...names) => head.findIndex((h) => names.some((n) => h === nfkc(n) || h.includes(nfkc(n))));
    const ci = { cat: col("カテゴリ", "分類"), name: col("商品名", "名称", "品名"), price: col("価格(税込)", "税込価格", "税込"), ex: col("税抜価格", "税抜"), zh: col("中国語名", "中文"), en: col("英語名", "english"), ko: col("韓国語名", "한국어"), food: col("飲食物", "食品"), img: col("画像ファイル", "画像") };
    if (ci.name < 0) { setMsg("1行目に「商品名」の列が見つかりません"); return; }
    let priceCol = ci.price; if (priceCol < 0) priceCol = col("価格", "売価");
    const byName = new Map(list.map((p) => [nfkc(p.name), p]));
    let add = 0, upd = 0; const bad = [];
    const body = rows.slice(1);
    for (let i = 0; i < body.length; i++) {
      const r = body[i]; const v = (k) => (k >= 0 ? String(r[k] ?? "").trim() : "");
      const name = v(ci.name); if (!name) continue;
      let price = Number(v(priceCol).replace(/[^0-9.]/g, ""));
      if (!(price > 0) && ci.ex >= 0) price = Math.round(Number(v(ci.ex).replace(/[^0-9.]/g, "")) * 1.1);
      if (!(price >= 0)) { bad.push(name); continue; }
      setMsg(`CSVを登録中… ${i + 1} / ${body.length}`);
      const cur = byName.get(nfkc(name));
      const tr = { ...(cur?.tr || {}) }; const locked = new Set(cur?.trLocked || []);
      for (const [k, l] of [["zh", "zh"], ["en", "en"], ["ko", "ko"]]) { const t = v(ci[k]); if (t) { tr[l] = { ...(tr[l] || {}), name: t }; locked.add(l); } }
      const data = { name, price, category: ci.cat >= 0 ? v(ci.cat) : cur?.category || "", isFood: ci.food >= 0 ? !/^(0|false|いいえ|×|x)$/i.test(v(ci.food)) : cur ? cur.isFood : true, tr, trLocked: [...locked], autoTranslate: false };
      try {
        const j = cur ? await api(`/api/pos/products/${cur.id}`, "PUT", data) : await api("/api/pos/products", "POST", { ...data, active: true, onMenu: true });
        if (j.ok) { cur ? upd++ : add++; byName.set(nfkc(name), j.data); } else bad.push(name);
      } catch { bad.push(name); }
    }
    setMsg(`CSVから ${add} 件追加、${upd} 件更新しました。${bad.length ? `登録できなかった行：${bad.slice(0, 6).join("、")}${bad.length > 6 ? " ほか" : ""}` : ""}続けて「画像を一括登録」で写真を選んでください。`);
    load();
  }
  function downloadTemplate() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([CSV_TEMPLATE], { type: "text/csv" }));
    a.download = "商品CSVひな形.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  async function bulkTranslate() {
    let total = 0;
    for (let i = 0; i < 40; i++) {
      setMsg(`自動翻訳中… ${total}件完了`);
      const j = await api("/api/pos/products/translate", "POST");
      if (!j.ok) { setMsg(j.error === "ai_not_configured" ? "自動翻訳にはAIの設定が必要です（運営コンソールでAPIキーを設定してください）" : `翻訳に失敗しました（${j.error}）`); load(); return; }
      total += j.done;
      if (!j.remaining) break;
    }
    setMsg(total ? `${total}件を自動翻訳しました` : "未翻訳の商品はありません");
    load();
  }

  const untranslated = list.filter((p) => !hasTr(p)).length;

  return (
    <div className={embedded ? "" : "page ledger"}>
      <div className="ledger-top">
        <h4 style={{ margin: 0 }}>商品マスタ（{list.length}件）</h4>
        <button className="btn-primary sm" onClick={() => setEdit({ ...EMPTY })}>＋ 商品を追加</button>
      </div>
      <p className="muted">価格は税込です。「飲食料品」にすると、持ち帰りの会計で自動的に8%（軽減税率）になります。商品名は英語・韓国語・中国語に自動翻訳され、商品ごとに手で直せます。</p>

      <div className="pm-tools">
        <input className="search" placeholder="商品名・カテゴリで検索（他言語の名前も対象）" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="btn-ghost pm-file">CSVで一括登録<input type="file" accept=".csv,text/csv" hidden onChange={(e) => { if (e.target.files[0]) importCSV(e.target.files[0]); e.target.value = ""; }} /></label>
        <label className="btn-ghost pm-file">画像を一括登録<input type="file" accept="image/*" multiple hidden onChange={(e) => { bulkImages([...e.target.files]); e.target.value = ""; }} /></label>
        <label className="btn-ghost pm-file">写真zipで一括登録<input type="file" accept=".zip,application/zip,application/x-zip-compressed" hidden onChange={(e) => { bulkImages([...e.target.files]); e.target.value = ""; }} /></label>
        <button className="btn-ghost" onClick={bulkTranslate} disabled={untranslated === 0}>未翻訳をまとめて翻訳（{untranslated}）</button>
      </div>
      <p className="muted" style={{ fontSize: 12, margin: "0 0 10px" }}>CSVの一括登録：1行目に「カテゴリ・商品名・価格（税込）」の列を入れたCSVを選びます（中国語名・英語名・韓国語名・税抜価格・飲食物の列も使えます。同じ商品名はあれば更新）。<button type="button" className="linkbtn" onClick={downloadTemplate}>ひな形をダウンロード</button><br />画像の一括登録：画像ファイル名を「商品名.jpg」（例：麻婆豆腐.jpg）にして複数選ぶか、「写真zipで一括登録」でまとめたzipを選ぶと、商品名が一致するものに自動で入ります。</p>
      {msg && <p className="pm-msg">{msg}</p>}

      <div className="tabs pm-cats">
        {[["すべて", list.length], ...cats].map(([c, n]) => <button key={c} className={"tab" + (cat === c ? " on" : "")} onClick={() => setCat(c)}>{c}<em>{n}</em></button>)}
      </div>

      {groups.map(([c, items]) => {
        const lim = more[c] || PAGE;
        return (
          <details className="pm-group" key={c} open={cat !== "すべて" || groups.length <= 3 || !!q}>
            <summary><b>{c}</b><span>{items.length}件</span></summary>
            <div className="pm-rows">
              {items.slice(0, lim).map((p) => (
                <button key={p.id} className="pm-row" onClick={() => setEdit(p)}>
                  {p.imgV ? <img src={imgUrl(p)} alt="" loading="lazy" /> : <span className="pm-noimg">No image</span>}
                  <span className="pm-name"><b>{p.name}</b><small>{p.tr?.en?.name || "—"}</small></span>
                  <span className={"status " + (p.isFood ? "st-active" : "st-dormant")}>{p.isFood ? "飲食料品" : "10%"}</span>
                  {p.active === false && <span className="status st-dormant">非表示</span>}
                  <span className="pm-tr" title="翻訳">{hasTr(p) ? "多言語 ✓" : "未翻訳"}</span>
                  <span className="pm-price">{yen(p.price)}</span>
                </button>
              ))}
            </div>
            {items.length > lim && <button className="btn-ghost" style={{ margin: "8px 0" }} onClick={() => setMore({ ...more, [c]: lim + PAGE })}>さらに表示（残り{items.length - lim}件）</button>}
          </details>
        );
      })}
      {list.length === 0 && <p className="muted">商品がありません。</p>}
      {list.length > 0 && shown.length === 0 && <p className="muted">条件に合う商品がありません。</p>}

      {edit && <ProductForm initial={edit} categories={cats.map(([c]) => c).filter((c) => c !== "未分類")} onClose={() => setEdit(null)} onDone={(note) => { setEdit(null); if (note) setMsg(note); load(); }} />}
    </div>
  );
}

function ProductForm({ initial, categories, onClose, onDone }) {
  const isNew = !initial.id;
  const [f, setF] = useState({ ...initial, tr: { ...(initial.tr || {}) }, trLocked: [...(initial.trLocked || [])] });
  const [image, setImage] = useState(undefined); // undefined=変更なし / dataURL / null=削除
  const [busy, setBusy] = useState(false);
  const [retr, setRetr] = useState(false);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const setTr = (l, k, v) => setF((p) => ({ ...p, tr: { ...p.tr, [l]: { ...(p.tr[l] || {}), [k]: v } }, trLocked: p.trLocked.includes(l) ? p.trLocked : [...p.trLocked, l] }));
  const preview = image === null ? "" : image || (f.imgV ? imgUrl(f) : "");

  async function pick(file) { if (file) setImage(await fileToThumb(file)); }
  async function save() {
    setBusy(true);
    const body = { name: f.name, price: f.price, category: f.category, isFood: f.isFood, active: f.active, onMenu: f.onMenu !== false, barcode: f.barcode, allergens: f.allergens, tr: f.tr, trLocked: f.trLocked, ...(retr ? { retranslate: "all" } : {}) };
    if (image !== undefined) body.image = image;
    const j = await api(isNew ? "/api/pos/products" : `/api/pos/products/${f.id}`, isNew ? "POST" : "PUT", body);
    setBusy(false);
    if (!j.ok) return alert(j.error === "dup_barcode" ? "同じバーコードの商品がすでにあります" : "保存できませんでした");
    onDone(j.trError ? (j.trError === "ai_not_configured" ? "保存しました。自動翻訳にはAIの設定が必要です（運営コンソールでAPIキーを設定）。翻訳は手入力もできます。" : `保存しました。自動翻訳に失敗しました（${j.trError}）`) : "");
  }
  async function remove() {
    if (!confirm(`${f.name} を削除しますか？`)) return;
    await api(`/api/pos/products/${f.id}`, "DELETE");
    onDone("");
  }

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal doc-modal" onClick={(e) => e.stopPropagation()}>
        <h3>{isNew ? "商品を追加" : "商品を編集"}</h3>
        <div className="pm-edit-top">
          <div className="pm-thumb">{preview ? <img src={preview} alt="" /> : <span>No image</span>}</div>
          <div className="pm-thumb-btns">
            <label className="btn-ghost pm-file">画像を選ぶ<input type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files[0])} /></label>
            {preview && <button className="btn-ghost" onClick={() => setImage(null)}>画像を外す</button>}
            <small className="muted">自動で 4:3 に縮小されます</small>
          </div>
        </div>
        <label className="fld"><span>商品名（日本語）</span><input value={f.name} onChange={(e) => set("name", e.target.value)} /></label>
        <div className="form2">
          <label className="fld"><span>価格（税込）</span><input type="number" inputMode="numeric" value={f.price} onChange={(e) => set("price", e.target.value)} /></label>
          <label className="fld"><span>カテゴリ</span><input list="pm-cats" value={f.category} onChange={(e) => set("category", e.target.value)} /><datalist id="pm-cats">{categories.map((c) => <option key={c} value={c} />)}</datalist></label>
        </div>
        <div className="form2">
          <label className="fld"><span>バーコード（JAN等）</span><input value={f.barcode || ""} onChange={(e) => set("barcode", e.target.value)} inputMode="numeric" /></label>
          <label className="fld"><span>アレルギー表示</span><input value={f.allergens || ""} onChange={(e) => set("allergens", e.target.value)} placeholder="乳・卵・小麦" /></label>
        </div>
        <label className="chk"><input type="checkbox" checked={f.onMenu !== false} onChange={(e) => set("onMenu", e.target.checked)} /> テーブルオーダー（お客様のスマホ）のメニューに出す</label>
        <label className="chk"><input type="checkbox" checked={f.isFood} onChange={(e) => set("isFood", e.target.checked)} /> 飲食料品（持ち帰りは8%）</label>
        <label className="chk"><input type="checkbox" checked={f.active !== false} onChange={(e) => set("active", e.target.checked)} /> レジ・お客様画面に表示する</label>

        <div className="items-head"><b>多言語の表示名</b><span className="muted">保存時に自動翻訳。手で直した言語は手動扱いになり、上書きされません</span></div>
        {LANGS.map(([l, label]) => (
          <div className="pm-lang" key={l}>
            <span className="pm-lang-h">{label}{f.trLocked.includes(l) && <em>手動</em>}</span>
            <input placeholder="商品名" value={f.tr[l]?.name || ""} onChange={(e) => setTr(l, "name", e.target.value)} />
            <input placeholder="カテゴリ" value={f.tr[l]?.category || ""} onChange={(e) => setTr(l, "category", e.target.value)} />
          </div>
        ))}
        <label className="chk"><input type="checkbox" checked={retr} onChange={(e) => setRetr(e.target.checked)} /> 手動の分も含めて、日本語から自動翻訳し直す</label>

        <div className="modal-actions">
          {!isNew && <button className="btn-ghost" onClick={remove} style={{ marginRight: "auto", color: "#B3261E" }}>削除</button>}
          <button className="btn-ghost" onClick={onClose}>閉じる</button>
          <button className="btn-primary" disabled={!f.name.trim() || busy} onClick={save}>{busy ? "保存中…（翻訳中）" : "保存"}</button>
        </div>
      </div>
    </div>
  );
}
