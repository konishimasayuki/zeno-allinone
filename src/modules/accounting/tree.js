// 科目ツリー（貸借対照表・損益計算書）→ 表示行。残高試算表と月次推移表で共通。
//  KEYS … 合計する数値の項目名、PKEYS … 損益の利益行（売上総利益など）を計算する項目名
export const TYPES = [["asset", "資産の部"], ["liability", "負債の部"], ["equity", "純資産の部"]];
export const PL_ORDER = ["売上高", "売上原価", "販管費", "営業外収益", "営業外費用"];

export function groupBy(rows, fn) {
  const m = new Map();
  for (const r of rows) { const k = fn(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
  return [...m.entries()];
}

export function makeTree(KEYS, PKEYS = KEYS) {
  const zero = () => Object.fromEntries(KEYS.map((k) => [k, 0]));
  const sumRows = (rows) => rows.reduce((t, r) => { for (const k of KEYS) t[k] += r[k] || 0; return t; }, zero());

  // 科目ツリー → 表示行（フラット）。グループは開いている時は見出し行を空にして末尾に「計」行を出す（弥生と同じ）
  function flatten(node, ctx, out) {
    const folded = ctx.collapsed.has(node.key) || (ctx.summary && node.accts);
    const total = sumRows(node.all);
    out.push({ kind: "head", key: node.key, label: node.label, level: node.level, vals: folded ? total : null, folded });
    if (folded) return;
    for (const k of node.kids || []) flatten(k, ctx, out);
    for (const r of node.accts || []) {
      out.push({ kind: "acct", key: r.code, label: r.name, level: node.level + 1, vals: r, code: r.code, virtual: r.virtual });
      if (ctx.dept && r.depts?.some((d) => d.name !== "指定なし")) {
        for (const d of r.depts) out.push({ kind: "dept", key: `${r.code}:${d.name}`, label: d.name, level: node.level + 2, vals: { ...d, prev: 0 } });
      }
    }
    out.push({ kind: "sum", key: `${node.key}:sum`, label: node.sumLabel || `[${node.label}] 計`, level: node.level, vals: total });
  }

  function buildBs(rows, ctx) {
    const out = [];
    const tot = {};
    for (const [type, tl] of TYPES) {
      const rs = rows.filter((r) => r.type === type && r.stmt === "bs");
      if (!rs.length) continue;
      const subs = groupBy(rs, (r) => r.sub || "その他").map(([sub, srs]) => {
        const groups = groupBy(srs, (r) => r.group);
        const flat = groups.length === 1 && groups[0][0] === sub;
        return {
          key: `${type}/${sub}`, label: sub, level: 1, all: srs,
          ...(flat ? { accts: srs } : { kids: groups.map(([g, grs]) => ({ key: `${type}/${sub}/${g}`, label: g, level: 2, all: grs, accts: grs })) }),
        };
      });
      flatten({ key: type, label: tl, sumLabel: `${tl.replace("の部", "")}合計`, level: 0, all: rs, kids: subs }, ctx, out);
      tot[type] = sumRows(rs);
    }
    if (tot.asset && (tot.liability || tot.equity)) {
      const l = tot.liability || zero(), e = tot.equity || zero();
      const v = {}; for (const k of KEYS) v[k] = l[k] + e[k];
      out.push({ kind: "profit", key: "le", label: "負債・純資産合計", level: 0, vals: v });
    }
    return { out, base: tot.asset?.balance || 0 };
  }

  function buildPl(rows, ctx) {
    const out = [];
    const rs = rows.filter((r) => r.stmt === "pl");
    const by = {}; for (const [sub, srs] of groupBy(rs, (r) => r.sub || "その他")) by[sub] = srs;
    const order = [...PL_ORDER, ...Object.keys(by).filter((s) => !PL_ORDER.includes(s))];
    const S = (s) => sumRows(by[s] || []);
    const lin = (terms) => { const v = {}; for (const k of PKEYS) v[k] = terms.reduce((t, [sg, s]) => t + sg * S(s)[k], 0); return v; };
    const sign = (r) => (r.type === "revenue" ? 1 : -1);
    const extra = Object.keys(by).filter((s) => !PL_ORDER.includes(s));
    const net = () => { const v = {}; for (const k of PKEYS) v[k] = rs.reduce((t, r) => t + sign(r) * r[k], 0); return v; };
    const profit = (key, label, v) => out.push({ kind: "profit", key, label, level: 0, vals: v });
    for (const s of order) {
      if (by[s]) flatten({ key: `pl/${s}`, label: s, level: 0, all: by[s], accts: by[s] }, ctx, out);
      if (s === "売上原価") profit("gp", "売上総利益", lin([[1, "売上高"], [-1, "売上原価"]]));
      if (s === "販管費") profit("op", "営業利益", lin([[1, "売上高"], [-1, "売上原価"], [-1, "販管費"]]));
      if (s === "営業外費用") profit("ord", "経常利益", lin([[1, "売上高"], [-1, "売上原価"], [-1, "販管費"], [1, "営業外収益"], [-1, "営業外費用"]]));
    }
    if (extra.length || rs.length) profit("ni", "当期純利益", net());
    return { out, base: S("売上高").balance };
  }

  return { buildBs, buildPl, sumRows, zero };
}

// 弥生の中分類にあたる区分（科目コード→区分名）。未登録の科目は sub（流動資産など）を区分にする
export const GROUP = {
  101: "現金・預金", 102: "現金・預金", 103: "売上債権", 104: "棚卸資産", 105: "その他流動資産",
  111: "有形固定資産", 112: "有形固定資産", 113: "有形固定資産",
  201: "仕入債務", 202: "その他流動負債", 203: "その他流動負債", 204: "その他流動負債", 205: "短期借入金", 211: "長期借入金",
  301: "資本金", 302: "利益剰余金",
};
