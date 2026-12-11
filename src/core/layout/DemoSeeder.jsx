// src/core/layout/DemoSeeder.jsx ── デモ会社(TEST)の初回ログイン時に、全モジュールへサンプルデータを自動投入する。
// 各APIは投入済みなら 409 を返して何もしない（何度走らせても重複しない）。
import { useEffect, useState } from "react";

const post = (url, body) =>
  fetch(url, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).catch(() => null);

const ym = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };

// 依存順：人事の社員 → 給与設定 → 給与（年間）
const STEPS = [
  ["hr", ["/api/hr/employees/seed"], ["/api/hr/shift/seed", { ym: ym() }], ["/api/hr/stresscheck/seed"]],
  ["payroll", ["/api/payroll/settings/seed"], ["/api/payroll/salary/seedyear", { year: String(new Date().getFullYear()) }]],
  ["sales", ["/api/sales/customers/seed"], ["/api/sales/deals/seed"]],
  ["inventory", ["/api/inventory/items/seed"], ["/api/inventory/movements/seed"]],
  ["accounting", ["/api/accounting/accounts", { seed: true }], ["/api/accounting/journal/seed"], ["/api/accounting/expenses/seed"], ["/api/accounting/cashflow/seed"]],
  ["ga", ["/api/ga/assets/seed"], ["/api/ga/contracts/seed"], ["/api/ga/elearning/seed"], ["/api/ga/suppliers/seed"]],
  ["quote", ["/api/quote/seed"]],
  ["pos", ["/api/pos/products/seed"], ["/api/pos/tables/seed"]],
  ["attendance", ["/api/attendance/seed"]],
  ["tasks", ["/api/tasks/seed"]],
  ["chat", ["/api/chat/seed"]],
  ["pos", ["/api/core/dashboard-seed"]],
  ["settings", ["/api/core/users/demoseed"]],
];

export default function DemoSeeder({ user, children }) {
  const need = user.company === "TEST" && !localStorage.getItem("zeno_demo_seeded_v5");
  const [done, setDone] = useState(!need);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (done) return;
    let stop = false;
    (async () => {
      // すでにデモデータが入っている会社（別の端末・ホーム画面アプリで開いた場合など）は、待たせずにそのまま開く
      try {
        const j = await fetch("/api/sales/customers", { credentials: "include" }).then((r) => r.json());
        if (j.ok && j.data.length > 0) { try { localStorage.setItem("zeno_demo_seeded_v5", "1"); } catch {} if (!stop) setDone(true); return; }
      } catch {}
      for (let i = 0; i < STEPS.length; i++) {
        if (stop) return;
        const [mod, ...calls] = STEPS[i];
        setStep(i + 1);
        if (!user.effectiveModules.includes(mod)) continue;
        for (const [url, body] of calls) await post(url, body);
      }
      try { localStorage.setItem("zeno_demo_seeded_v5", "1"); } catch {}
      setDone(true);
    })();
    return () => { stop = true; };
  }, []);

  if (done) return children;
  return (
    <div className="splash" style={{ flexDirection: "column", gap: 10 }}>
      <b>デモデータを準備しています…</b>
      <span>{step} / {STEPS.length}（初回のみ・十数秒かかります）</span>
    </div>
  );
}
