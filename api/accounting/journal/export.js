// api/accounting/journal/export.js ── 仕訳をCSVで出力（GET ?format=yayoi|freee|mf&from=&to=&account=科目コード）
//  account を付けると、その勘定科目を含む仕訳だけを出力する（仕訳は1件まるごと出すので、取り込み時も貸借が合う）。省略すると全科目。
//  弥生会計：仕訳日記帳形式（Shift_JIS・見出しなし）／ マネーフォワード：仕訳帳インポート形式（Shift_JIS）／ freee：振替伝票形式（UTF-8）
//  各ソフトの取り込み設定は、まず数件で試してから全件を取り込むことをおすすめします。
import iconv from "iconv-lite";
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requireAccounting, acctKey } from "../_guard.js";

// 複数行の仕訳を「借方1・貸方1」の組に分解（金額を順に割り当てる）
export function pairs(j) {
  const D = j.lines.filter((l) => l.side === "debit").map((l) => ({ n: l.accountName, a: l.amount }));
  const C = j.lines.filter((l) => l.side === "credit").map((l) => ({ n: l.accountName, a: l.amount }));
  const out = []; let i = 0, k = 0;
  while (i < D.length && k < C.length) {
    const v = Math.min(D[i].a, C[k].a);
    if (v > 0) out.push({ d: D[i].n, c: C[k].n, a: v });
    D[i].a -= v; C[k].a -= v;
    if (D[i].a === 0) i++;
    if (C[k].a === 0) k++;
  }
  return out;
}
const q = (v) => { const s = String(v ?? ""); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const slash = (d) => d.replace(/-0?/g, "/").replace(/\/(\d)\//, "/$1/");

export default async function handler(req, res) {
  const ctx = await requireAccounting(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "method" });
  const { format = "yayoi", from, to, account } = req.query || {};
  if (!["yayoi", "freee", "mf"].includes(format)) return res.status(400).json({ ok: false, error: "bad_format" });

  // 科目名は最新の科目設定の名前で出す（名前を変えた科目も古い名前にならない）
  const accCodes = await redis.smembers(acctKey.accounts(tenant));
  const nm = {}; for (const a of accCodes.length ? await mgetByIds(accCodes, (c) => acctKey.account(tenant, c)) : []) nm[a.code] = a.name;
  const ids = await redis.smembers(acctKey.journals(tenant));
  let js = ids.length ? await mgetByIds(ids, (id) => acctKey.journal(tenant, id)) : [];
  js = js.map((j) => ({ ...j, lines: (j.lines || []).map((l) => ({ ...l, accountName: nm[l.accountCode] || l.accountName })) }));
  js = js.filter((j) => (!from || j.date >= from) && (!to || j.date <= to) && (!account || (j.lines || []).some((l) => l.accountCode === account))).sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt || 0) - (b.createdAt || 0));

  const rows = []; let no = 0;
  if (format === "mf") rows.push("取引No,取引日,借方勘定科目,借方補助科目,借方部門,借方取引先,借方税区分,借方インボイス,借方金額(円),借方税額,貸方勘定科目,貸方補助科目,貸方部門,貸方取引先,貸方税区分,貸方インボイス,貸方金額(円),貸方税額,摘要,仕訳メモ,タグ,MF仕訳タイプ,決算整理仕訳,作成日時,作成者,最終更新日時,最終更新者");
  if (format === "freee") rows.push("取引日,借方勘定科目,借方補助科目,借方税区分,借方金額,借方税額,貸方勘定科目,貸方補助科目,貸方税区分,貸方金額,貸方税額,摘要");
  for (const j of js) {
    no++;
    for (const p of pairs(j)) {
      const desc = j.description || "";
      if (format === "yayoi") rows.push(["2000", no, "", slash(j.date), p.d, "", j.dept || "", "対象外", p.a, 0, p.c, "", j.dept || "", "対象外", p.a, 0, desc, "", "", 0, "", "", "", 0, "no"].map(q).join(","));
      else if (format === "mf") rows.push([no, j.date.replace(/-/g, "/"), p.d, "", j.dept || "", "", "対象外", "", p.a, 0, p.c, "", j.dept || "", "", "対象外", "", p.a, 0, desc, "", "", "インポート", "", "", "", "", ""].map(q).join(","));
      else rows.push([j.date, p.d, "", "対象外", p.a, 0, p.c, "", "対象外", p.a, 0, desc].map(q).join(","));
    }
  }
  const text = rows.join("\r\n") + (rows.length ? "\r\n" : "");
  const buf = format === "freee" ? Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(text, "utf8")]) : iconv.encode(text, "Shift_JIS");
  res.setHeader("Content-Type", `text/csv; charset=${format === "freee" ? "utf-8" : "shift_jis"}`);
  res.setHeader("Content-Disposition", `attachment; filename="journal_${format}.csv"`);
  res.status(200).send ? res.status(200).send(buf) : res.end(buf);
}
