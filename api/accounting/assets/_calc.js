// 固定資産の償却計算（月割り・取得月から償却。備忘価額1円を残す）
//  定額法：(取得価額-1) ÷ (耐用年数×12) を毎月
//  定率法：簡易版（償却率=2÷耐用年数、毎月 期首簿価×率÷12。保証率・改定償却率は未対応）
const ymIdx = (ym) => { const [y, m] = ym.split("-").map(Number); return y * 12 + m - 1; };
export const idxYm = (i) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;

export function schedule(a, uptoYm) {
  const start = ymIdx((a.acquiredAt || "").slice(0, 7));
  const end = ymIdx(uptoYm);
  const cost = Number(a.cost) || 0;
  const life = Math.max(1, Number(a.life) || 1);
  const out = []; // { ym, dep, acc, bv }
  let acc = 0, bv = cost;
  for (let i = start; i <= end && i < start + 1200; i++) {
    let dep;
    if (bv <= 1) dep = 0;
    else if (a.method === "定率法") dep = Math.floor(bv * (2 / life) / 12);
    else dep = Math.floor((cost - 1) / (life * 12));
    dep = Math.min(dep, bv - 1);
    // 定額法の最終月は端数を寄せる
    if (a.method !== "定率法" && i === start + life * 12 - 1) dep = bv - 1;
    acc += dep; bv -= dep;
    out.push({ ym: idxYm(i), dep, acc, bv });
  }
  return out;
}

export function summarize(a, asOfYm, fyStartYm) {
  const s = schedule(a, asOfYm);
  const last = s[s.length - 1];
  const accNow = last ? last.acc : 0;
  const before = s.filter((r) => r.ym < fyStartYm);
  const accBefore = before.length ? before[before.length - 1].acc : 0;
  return { accumulated: accNow, bookValue: (Number(a.cost) || 0) - accNow, thisTerm: accNow - accBefore, monthly: last ? last.dep : 0 };
}

// 決算月（例：3月）から、asOf を含む期の開始月（YYYY-MM）
export function fyStart(asOfYm, closingMonth = 3) {
  const [y, m] = asOfYm.split("-").map(Number);
  const startMonth = (closingMonth % 12) + 1;
  const sy = m >= startMonth ? y : y - 1;
  return `${sy}-${String(startMonth).padStart(2, "0")}`;
}
