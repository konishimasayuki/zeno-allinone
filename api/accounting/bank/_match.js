// 銀行明細の自動照合：請求書（入金）／経費・資金繰りの支払予定（出金）と金額・名称で突き合わせる
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { acctKey } from "../_guard.js";
import { postExpense } from "../_post.js";
import { quoteKey } from "../../quote/_guard.js";

// 全角・半角・カナ/かな・会社種別を揃えて比較しやすくする
export function norm(s) {
  return String(s || "").normalize("NFKC")
    .replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60))
    .replace(/株式会社|有限会社|合同会社|\(株\)|（株）|ｶ\)|カ\)|ユ\)|\s|　/g, "").toLowerCase();
}
const hit = (desc, name) => { const d = norm(desc), n = norm(name); return n.length >= 2 && (d.includes(n) || n.includes(d) && d.length >= 3 || d.includes(n.slice(0, 3))); };

export async function loadTargets(tenant) {
  const dIds = await redis.smembers(quoteKey.docs(tenant));
  const docs = dIds.length ? await mgetByIds(dIds, (id) => quoteKey.doc(tenant, id)) : [];
  const invoices = docs.filter((d) => d.type === "invoice" && (d.paid || 0) < d.total);
  const eIds = await redis.smembers(acctKey.expenses(tenant));
  const expenses = (eIds.length ? await mgetByIds(eIds, (id) => acctKey.expense(tenant, id)) : []).filter((e) => e.status === "承認済");
  const cIds = await redis.smembers(acctKey.cfEntries(tenant));
  const cf = (cIds.length ? await mgetByIds(cIds, (id) => acctKey.cfEntry(tenant, id)) : []).filter((e) => e.status === "予定");
  return { invoices, expenses, cf };
}

// → { status:"照合済み"|"確認"|"未照合", ref? }
export function matchTx(tx, T) {
  if (tx.in > 0) {
    for (const inv of T.invoices) {
      const remain = inv.total - (inv.paid || 0);
      const name = hit(tx.desc, inv.customerName);
      if (remain === tx.in) return { status: name ? "照合済み" : "確認", ref: { type: "invoice", id: inv.id, label: `請求 ${inv.no}` } };
    }
    for (const inv of T.invoices) {
      const remain = inv.total - (inv.paid || 0);
      if (hit(tx.desc, inv.customerName) && tx.in < remain) return { status: "確認", ref: { type: "invoice", id: inv.id, label: `請求 ${inv.no}（一部）` } };
    }
    return { status: "未照合" };
  }
  if (tx.out > 0) {
    for (const e of T.expenses) if (e.total === tx.out) return { status: "照合済み", ref: { type: "expense", id: e.id, label: `経費 ${e.code} ${e.applicantName}` } };
    for (const c of T.cf) if (c.amount === tx.out && c.type === "out") return { status: hit(tx.desc, c.partner) ? "照合済み" : "確認", ref: { type: "cf", id: c.id, label: `${c.category} ${c.partner}` } };
  }
  return { status: "未照合" };
}

// 確定：照合先に反映（請求→入金記録、経費→精算済、資金繰り→確定）
export async function applyMatch(tenant, tx, ref, who) {
  if (!ref) return;
  const today = tx.date || new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  if (ref.type === "invoice") {
    const inv = await redis.get(quoteKey.doc(tenant, ref.id)); if (!inv) return;
    inv.payments = [...(inv.payments || []), { date: today, amount: tx.in, method: "振込" }];
    inv.paid = inv.payments.reduce((s, p) => s + p.amount, 0);
    inv.status = inv.paid >= inv.total ? "入金済み" : "一部入金";
    await redis.set(quoteKey.doc(tenant, inv.id), inv);
  } else if (ref.type === "expense") {
    const e = await redis.get(acctKey.expense(tenant, ref.id)); if (!e || e.status !== "承認済") return;
    e.status = "精算済"; e.settledAt = Date.now(); e.history = [...(e.history || []), { at: Date.now(), by: who, action: "精算（銀行照合）" }];
    await postExpense(tenant, e, "approve", who); await postExpense(tenant, e, "settle", who);
    await redis.set(acctKey.expense(tenant, e.id), e);
  } else if (ref.type === "cf") {
    const c = await redis.get(acctKey.cfEntry(tenant, ref.id)); if (!c) return;
    c.status = "確定"; await redis.set(acctKey.cfEntry(tenant, c.id), c);
  }
}
