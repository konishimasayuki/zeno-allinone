// api/accounting/journal/trial.js ── 残高試算表（月次・期間）：弥生会計の「残高試算表」と同じ集計
//  GET ?fy=2026&period=4&mode=month|all
//   fy     … 期の開始年（会社情報の決算月から期首月を決める）。省略時は今日を含む期
//   period … 期首からの月番号 1〜12
//   mode   … month: 前月繰越／当月借方／当月貸方／当月残高、all: 前期繰越／当期借方／当期貸方／当期残高（期首〜指定月）
//  貸借科目は期首以前の繰越を含めた累計、損益科目は期首からの累計（期をまたぐと0から）
import { redis } from "../../_lib/redis.js";
import { mgetByIds } from "../../_lib/core.js";
import { requireAccounting, acctKey } from "../_guard.js";

const pad = (n) => String(n).padStart(2, "0");
const addYm = (ym, n) => { const [y, m] = ym.split("-").map(Number); const t = y * 12 + (m - 1) + n; return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`; };

// 弥生の中分類にあたる区分（科目コード→区分名）。未登録の科目は sub（流動資産など）を区分にする
const GROUP = {
  101: "現金・預金", 102: "現金・預金", 103: "売上債権", 104: "棚卸資産", 105: "その他流動資産",
  111: "有形固定資産", 112: "有形固定資産", 113: "有形固定資産",
  201: "仕入債務", 202: "その他流動負債", 203: "その他流動負債", 204: "その他流動負債", 205: "短期借入金", 211: "長期借入金",
  301: "資本金", 302: "利益剰余金",
};

export default async function handler(req, res) {
  const ctx = await requireAccounting(req, res);
  if (!ctx) return;
  const { tenant } = ctx;
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "method" });

  // 期首月
  const [profileRaw, codes, ids] = await Promise.all([redis.get(`zeno:${tenant}:core:profile`), redis.smembers(acctKey.accounts(tenant)), redis.smembers(acctKey.journals(tenant))]);
  const profile = profileRaw || {};
  const closing = parseInt(profile.fiscalMonth, 10) || 12;
  const startMonth = (closing % 12) + 1;
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 7);
  const [ty, tm] = today.split("-").map(Number);
  const curFy = tm >= startMonth ? ty : ty - 1;
  const fy = Number(req.query?.fy) || curFy;
  const nowPeriod = fy === curFy ? ((tm - startMonth + 12) % 12) + 1 : 1; // 今月が期の何か月目か
  const period = Math.min(12, Math.max(1, Number(req.query?.period) || nowPeriod));
  const mode = req.query?.mode === "all" ? "all" : "month";
  const fyStartYm = `${fy}-${pad(startMonth)}`;

  const [accounts, journals] = await Promise.all([
    codes.length ? mgetByIds(codes, (c) => acctKey.account(tenant, c)) : [],
    ids.length ? mgetByIds(ids, (id) => acctKey.journal(tenant, id)) : [],
  ]);
  const acc = {}; for (const a of accounts) acc[a.code] = a;

  // 指定した期・月・モードで 科目ごとに carry/debit/credit を集計
  function aggregate(fyStart, per) {
    const monthYm = addYm(fyStart, per - 1);
    const from = mode === "month" ? monthYm : fyStart; // 「当月」または「当期」の開始
    const to = monthYm;
    const out = {}; // code -> { carry:{debit,credit}, debit, credit, depts:{name:{carry,debit,credit}} }
    for (const j of journals) {
      const ym = (j.date || "").slice(0, 7);
      if (ym > to) continue;
      const dept = (j.dept || "").trim() || "指定なし";
      for (const l of j.lines || []) {
        const a = acc[l.accountCode];
        const isPl = a?.stmt === "pl";
        const amt = Number(l.amount) || 0;
        const side = l.side === "credit" ? "credit" : "debit";
        const o = (out[l.accountCode] ||= { carry: { debit: 0, credit: 0 }, debit: 0, credit: 0, depts: {} });
        const d = (o.depts[dept] ||= { carry: { debit: 0, credit: 0 }, debit: 0, credit: 0 });
        if (ym >= from) { o[side] += amt; d[side] += amt; }
        else if (!isPl || ym >= fyStart) { o.carry[side] += amt; d.carry[side] += amt; } // 損益科目は期首より前を繰越にしない
      }
    }
    return out;
  }

  const sign = (side, dr, cr) => (side === "debit" ? dr - cr : cr - dr);
  function build(fyStart, per) {
    const agg = aggregate(fyStart, per);
    const codeSet = new Set([...Object.keys(acc), ...Object.keys(agg)]);
    const rows = [];
    for (const code of [...codeSet].sort()) {
      const a = acc[code] || { code, name: code, side: "debit", type: "asset", stmt: "bs", sub: "" };
      const g = agg[code] || { carry: { debit: 0, credit: 0 }, debit: 0, credit: 0, depts: {} };
      const carry = sign(a.side, g.carry.debit, g.carry.credit);
      const depts = Object.entries(g.depts).map(([name, d]) => {
        const c = sign(a.side, d.carry.debit, d.carry.credit);
        return { name, carry: c, debit: d.debit, credit: d.credit, balance: c + sign(a.side, d.debit, d.credit) };
      }).filter((d) => d.carry || d.debit || d.credit).sort((x, y) => (x.name === "指定なし") - (y.name === "指定なし") || x.name.localeCompare(y.name));
      rows.push({
        code, name: a.name, type: a.type, side: a.side, stmt: a.stmt, sub: a.sub || "", group: GROUP[code] || a.sub || "その他",
        carry, debit: g.debit, credit: g.credit, balance: carry + sign(a.side, g.debit, g.credit), depts,
      });
    }
    // 前期以前の損益は繰越利益剰余金へ、当期分は「当期純利益」として純資産に組み入れる（貸借を一致させる）
    const plRows = rows.filter((r) => r.stmt === "pl");
    const sumPl = (key) => plRows.reduce((s, r) => s + (r.type === "revenue" ? 1 : -1) * r[key], 0);
    const prior = (() => { // 期首より前の損益累計
      let n = 0;
      for (const j of journals) {
        if ((j.date || "").slice(0, 7) >= fyStart) continue;
        for (const l of j.lines || []) if (acc[l.accountCode]?.stmt === "pl") n += (Number(l.amount) || 0) * (l.side === "credit" ? 1 : -1);
      }
      return n;
    })();
    if (prior) {
      const r = rows.find((x) => x.code === "302");
      if (r) { r.carry += prior; r.balance += prior; }
      else rows.push({ code: "302", name: "繰越利益剰余金", type: "equity", side: "credit", stmt: "bs", sub: "純資産", group: "利益剰余金", carry: prior, debit: 0, credit: 0, balance: prior, depts: [] });
    }
    // 当期純利益（貸方科目として扱う）：借方＝損益科目の借方合計、貸方＝貸方合計
    const niDebit = plRows.reduce((t, r) => t + r.debit, 0);
    const niCredit = plRows.reduce((t, r) => t + r.credit, 0);
    const niCarry = sumPl("carry");
    rows.push({
      code: "NI", name: "当期純利益", type: "equity", side: "credit", stmt: "bs", sub: "純資産", group: "利益剰余金", virtual: true,
      carry: niCarry, debit: niDebit, credit: niCredit, balance: niCarry + niCredit - niDebit, depts: [],
    });
    return rows;
  }

  const rows = build(fyStartYm, period);
  const prev = build(addYm(fyStartYm, -12), period);
  const prevBy = {}; for (const r of prev) prevBy[r.code] = r.balance;
  for (const r of rows) r.prev = prevBy[r.code] || 0;

  return res.status(200).json({
    ok: true,
    data: {
      fy, curFy, period, mode, startMonth, closing,
      fyStartYm, fyEndYm: addYm(fyStartYm, 11), monthYm: addYm(fyStartYm, period - 1),
      rows,
    },
  });
}
