// api/payroll/subsidy.js ── 助成金診断（ルールベース）：人事台帳・給与・勤怠から、検討できる助成金を挙げる（GET）
//  ※ 受給できるかどうかの判断ではありません。要件・金額・受付期間は年度で変わるため、必ず厚生労働省・労働局の最新情報で確認してください。
import { requirePayroll, hrRoster } from "./_guard.js";

export default async function handler(req, res) {
  const ctx = await requirePayroll(req, res);
  if (!ctx) return;
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "method" });
  const roster = (await hrRoster(ctx.tenant)).filter((e) => (e.status || "在籍") !== "退職");
  const n = roster.length, part = roster.filter((e) => /パート|アルバイト|契約|嘱託/.test(e.employmentType || "")).length;
  const now = Date.now(), young = roster.filter((e) => e.joinDate && now - new Date(e.joinDate).getTime() < 365 * 864e5).length;
  const list = [];
  if (part > 0) list.push({ name: "キャリアアップ助成金（正社員化コース）", level: "高", why: `パート・契約など非正規の社員が${part}名います。正社員に転換して賃金を上げる場合に対象になる可能性があります。`, note: "転換前の雇用期間・賃金の引き上げ幅などの要件があります。" });
  if (n > 0) list.push({ name: "業務改善助成金", level: n <= 30 ? "高" : "中", why: "事業場内の最低賃金を引き上げ、設備投資（POSレジ・予約システム等）を行う場合に検討できます。", note: "事業場内最低賃金が一定額以下であることが要件です。" });
  if (n >= 1) list.push({ name: "人材開発支援助成金", level: "中", why: `社員${n}名への研修（eラーニング・外部講座）の費用と訓練中の賃金の一部が助成される場合があります。`, note: "事前の計画届と、訓練時間などの要件があります。" });
  if (young > 0) list.push({ name: "雇用関係助成金（採用・定着）", level: "中", why: `直近1年に入社した社員が${young}名います。採用の形態によっては対象になる助成金があります。`, note: "ハローワーク等の紹介経由かなど、採用経路の要件があります。" });
  list.push({ name: "働き方改革推進支援助成金", level: "低", why: "残業の削減や有給休暇の取得促進のための取り組みに対する助成です。残業の多い社員がいる場合に検討できます。", note: "年度ごとに内容が変わります。" });
  const order = { 高: 0, 中: 1, 低: 2 };
  list.sort((a, b) => order[a.level] - order[b.level]);
  return res.status(200).json({ ok: true, data: { headcount: n, partTime: part, list, disclaimer: "社員数・雇用形態などの社内データから挙げた候補です。受給できるかは、最新の要件を厚生労働省・労働局・社会保険労務士にご確認ください。" } });
}
