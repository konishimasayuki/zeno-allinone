import Logo from "../../shared/Logo.jsx";
import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { MODULES } from "../modules.js";
import UsersPage from "../settings/UsersPage.jsx";
import CompanyProfile from "../settings/CompanyProfile.jsx";
import AccountMenu from "../account/AccountMenu.jsx";
import DemoSeeder from "./DemoSeeder.jsx";
import Home from "./Home.jsx";
import { MODULE_COMPONENTS } from "../../modules/registry.js";

export default function AppShell() {
  const { user } = useAuth();
  return <DemoSeeder user={user}><Shell /></DemoSeeder>;
}

function Shell() {
  const { user, logout } = useAuth();
  const visible = MODULES.filter((m) => user.effectiveModules.includes(m.id));
  const [active, setActive] = useState("home");
  const [menuOpen, setMenuOpen] = useState(false);

  const cur = MODULES.find((m) => m.id === active) || null;

  return (
    <div className="shell">
      <header className="topbar">
        <button className="hamburger" onClick={() => setMenuOpen((v) => !v)} aria-label="メニュー">≡</button>
        <span className="topbar-brand"><Logo size={26} /></span>
        {active === "home" && <span className="topbar-cur" style={{ color: "#141414" }}>ホーム</span>}
        {cur && <span className="topbar-cur" style={{ color: cur.color }}>{cur.no} {cur.label}</span>}
        <div className="topbar-right">
          <TopbarDate />
          <span className="topbar-company">{user.companyName}</span>
          <AccountMenu user={user} logout={logout} />
        </div>
      </header>

      <div className="body">
        <nav className={"sidenav" + (menuOpen ? " open" : "")}>
          <button className={"navitem" + (active === "home" ? " active" : "")} style={{ "--mc": "#D4451F" }} onClick={() => { setActive("home"); setMenuOpen(false); }}>
            <span className="navno">●</span>
            <span className="navlabel">ホーム<small>ダッシュボード</small></span>
          </button>
          {visible.map((m) => (
            <button
              key={m.id}
              className={"navitem" + (m.id === active ? " active" : "")}
              style={{ "--mc": m.color }}
              onClick={() => { setActive(m.id); setMenuOpen(false); }}
            >
              <span className="navno">{m.no}</span>
              <span className="navlabel">{m.label}<small>{m.desc}</small></span>
            </button>
          ))}
          {visible.length === 0 && <p className="nav-empty">表示できる画面がありません</p>}
        </nav>
        {menuOpen && <div className="nav-scrim" onClick={() => setMenuOpen(false)} />}

        <main className="content">
          {active === "home" ? <Home user={user} go={(id) => setActive(id)} /> : <ModuleView moduleId={active} module={cur} />}
        </main>
      </div>
    </div>
  );
}

// 今日の日付（例：2026年10月12日（月））。継続利用の証明として画面保存に使う。スマートフォンでは非表示（CSS）
function formatToday(d) {
  const w = ["日", "月", "火", "水", "木", "金", "土"][d.getDay()];
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日（${w}）`;
}

function TopbarDate() {
  const [today, setToday] = useState(() => formatToday(new Date()));
  useEffect(() => {
    // 1分ごとに確認し、日付が変わったら表示を更新する
    const t = setInterval(() => setToday(formatToday(new Date())), 60 * 1000);
    return () => clearInterval(t);
  }, []);
  return <span className="topbar-date">{today}</span>;
}

function ModuleView({ moduleId, module }) {
  const { user } = useAuth();

  // 設定はコアが担当
  if (moduleId === "settings") return <SettingsView user={user} />;

  // 各モジュール（登録済みならそのコンポーネント）
  const Comp = MODULE_COMPONENTS[moduleId];
  if (Comp) return <Comp module={module} />;

  // 未実装モジュールのプレースホルダ
  if (!module) return null;
  return (
    <div className="page">
      <h2 className="page-h" style={{ color: module.color }}>{module.no} {module.label}</h2>
      <div className="placeholder" style={{ borderColor: module.color }}>
        <p><b>{module.label}</b>（{module.desc}）</p>
        <p className="muted">この画面は担当者が実装します。接続仕様書の名前空間「{module.id}」で作成してください。</p>
      </div>
    </div>
  );
}

// ⑦設定：会社情報 / ユーザー管理
function SettingsView({ user }) {
  const [tab, setTab] = useState("profile");
  return (
    <div className="page">
      <h2 className="page-h" style={{ color: "#334155" }}>⑦ 設定</h2>
      <div className="tabs" style={{ marginBottom: 16 }}>
        <button className={"tab" + (tab === "profile" ? " on" : "")} onClick={() => setTab("profile")}>会社情報</button>
        <button className={"tab" + (tab === "users" ? " on" : "")} onClick={() => setTab("users")}>ユーザー管理</button>
      </div>
      {tab === "profile"
        ? <CompanyProfile canEdit={!!user.canManageUsers} />
        : user.canManageUsers
          ? <UsersPage enabledModules={user.enabledModules} />
          : <p className="muted">ユーザー管理の権限がありません。</p>}
    </div>
  );
}
