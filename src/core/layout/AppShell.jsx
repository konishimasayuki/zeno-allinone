import Logo from "../../shared/Logo.jsx";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { MODULES } from "../modules.js";
import { visibleNav, locate, Planned } from "../nav.jsx";
import UsersPage from "../settings/UsersPage.jsx";
import CompanyProfile from "../settings/CompanyProfile.jsx";
import InstallGuide from "../settings/InstallGuide.jsx";
import AccountMenu from "../account/AccountMenu.jsx";
import DemoSeeder from "./DemoSeeder.jsx";
import AiChat from "../../modules/work/AiChat.jsx";
import Home from "./Home.jsx";
import { MODULE_COMPONENTS } from "../../modules/registry.js";

export default function AppShell() {
  const { user } = useAuth();
  return <DemoSeeder user={user}><Shell /></DemoSeeder>;
}

// 更新（再読み込み）しても今の画面に戻れるよう、開いている画面を端末に覚えておく
const LS = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };
function Shell() {
  const { user, logout } = useAuth();
  const saved = useMemo(() => LS(`zeno:view:${user.company || ""}:${user.id || user.name || ""}`), []); // eslint-disable-line
  const viewKey = `zeno:view:${user.company || ""}:${user.id || user.name || ""}`;
  const visible = MODULES.filter((m) => user.effectiveModules.includes(m.id));
  const [active, setActive] = useState(saved?.active || "home");
  const [menuOpen, setMenuOpen] = useState(false);
  const [setTab, setSetTab] = useState(saved?.setTab || "profile");
  const nav = visibleNav(user.effectiveModules);
  const [sub, setSub] = useState(saved?.sub ?? null);
  const open = (gid, sid) => { setActive(gid); setSub(sid); setExp(gid); setMenuOpen(false); };
  const goModule = (mid) => { if (mid === "settings") return setActive("settings"); const l = locate(mid, nav); if (l) open(l.group, l.sub); };

  const cur = MODULES.find((m) => m.id === active) || null;
  const [aiOpen, setAiOpen] = useState(false);
  // メニューの開閉（タップでツリーを開く／閉じる。移動はサブ項目のタップで行う）
  const [exp, setExp] = useState(saved?.exp ?? null);
  useEffect(() => { try { localStorage.setItem(viewKey, JSON.stringify({ active, sub, exp, setTab })); } catch {} }, [active, sub, exp, setTab]); // eslint-disable-line
  const toggle = (id) => setExp((v) => (v === id ? null : id));
  const canAi = user.effectiveModules.includes("chat");
  // どこからでも「この画面を開く」（AIの回答のボタンなど）
  useEffect(() => {
    const h = (e) => { const d = e.detail || {}; if (nav.some((g) => g.id === d.group && g.subs.some((x) => x.id === d.sub))) open(d.group, d.sub); };
    window.addEventListener("zeno:goto", h);
    return () => window.removeEventListener("zeno:goto", h);
  });

  return (
    <div className="shell">
      <header className="topbar">
        <button className="hamburger" onClick={() => setMenuOpen((v) => !v)} aria-label="メニュー">≡</button>
        <span className="topbar-brand"><Logo size={26} /></span>
        {active === "home" && <span className="topbar-cur" style={{ color: "#141414" }}>ホーム</span>}
        {active !== "home" && (() => { const g = nav.find((x) => x.id === active); return g ? <span className="topbar-cur" style={{ color: g.color }}>{g.no} {g.label}</span> : cur ? <span className="topbar-cur" style={{ color: cur.color }}>{cur.no} {cur.label}</span> : null; })()}
        <div className="topbar-right">
          {canAi && <button className="ask-ai" onClick={() => setAiOpen((v) => !v)}>AIに質問</button>}
          <TopbarDate />
          <span className="topbar-company">{user.companyName}</span>
          <AccountMenu user={user} logout={logout} />
        </div>
      </header>

      {aiOpen && (
        <aside className="ai-drawer" role="dialog" aria-label="AIに質問">
          <div className="ai-drawer-h"><b>AIに質問</b><button className="btn-ghost sm" onClick={() => setAiOpen(false)}>閉じる</button></div>
          <AiChat compact onNavigate={() => setAiOpen(false)} />
        </aside>
      )}
      <div className="body">
        <nav className={"sidenav" + (menuOpen ? " open" : "")}>
          <div className="nav-co"><small>会社</small><b>{user.companyName}</b></div>
          <button className={"navitem" + (active === "home" ? " active" : "")} style={{ "--mc": "#D4451F" }} onClick={() => { setActive("home"); setSub(null); setMenuOpen(false); }}>
            <span className="navno">◎</span>
            <span className="navlabel">ホーム</span>
          </button>
          {nav.map((g) => (
            <div key={g.id}>
              <button className={"navitem" + (g.id === active ? " active" : "")} style={{ "--mc": g.color }} onClick={() => toggle(g.id)} aria-expanded={exp === g.id}>
                <span className="navno">{g.no}</span>
                <span className="navlabel">{g.label}</span>
                <span className={"navcaret" + (exp === g.id ? " on" : "")}>›</span>
              </button>
              {exp === g.id && (
                <div className="subnav">
                  {g.subs.map((x) => <button key={x.id} className={sub === x.id ? "on" : ""} onClick={() => open(g.id, x.id)}>{x.label}</button>)}
                </div>
              )}
            </div>
          ))}
          {user.effectiveModules.includes("settings") && (
            <div>
              <button className={"navitem" + (active === "settings" ? " active" : "")} style={{ "--mc": "#334155" }} onClick={() => toggle("settings")} aria-expanded={exp === "settings"}>
                <span className="navno">⚙</span><span className="navlabel">設定</span><span className={"navcaret" + (exp === "settings" ? " on" : "")}>›</span>
              </button>
              {exp === "settings" && (
                <div className="subnav">
                  <button className={setTab === "profile" ? "on" : ""} onClick={() => { setActive("settings"); setSetTab("profile"); setMenuOpen(false); }}>会社・モジュール設定</button>
                  <button className={setTab === "users" ? "on" : ""} onClick={() => { setActive("settings"); setSetTab("users"); setMenuOpen(false); }}>社員アカウント・権限</button>
                  <button className={setTab === "install" ? "on" : ""} onClick={() => { setActive("settings"); setSetTab("install"); setMenuOpen(false); }}>アプリとして追加</button>
                </div>
              )}
            </div>
          )}
          {nav.length === 0 && !user.effectiveModules.includes("settings") && <p className="nav-empty">表示できる画面がありません</p>}
        </nav>
        {menuOpen && <div className="nav-scrim" onClick={() => setMenuOpen(false)} />}

        <main className="content">
          <Suspense fallback={<p className="muted" style={{ padding: 24 }}>読み込み中…</p>}>{active === "home" ? <Home user={user} nav={nav} go={goModule} open={open} /> : active === "settings" ? <ModuleView moduleId="settings" module={cur} setTab={setTab} /> : <NavView nav={nav} gid={active} sid={sub} />}</Suspense>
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

function NavView({ nav, gid, sid }) {
  const g = nav.find((x) => x.id === gid);
  const sb = g && (g.subs.find((x) => x.id === sid) || g.subs[0]);
  if (!sb) return null;
  if (!sb.Comp) return <Planned group={g} sub={sb} />;
  const C = sb.Comp;
  return <C key={g.id + sb.id} />;
}

function ModuleView({ moduleId, module, setTab }) {
  const { user } = useAuth();

  // 設定はコアが担当
  if (moduleId === "settings") return <SettingsView user={user} tab={setTab} />;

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

// ⑦設定：会社情報・モジュール設定 / 社員アカウント・権限（切り替えは左メニューの下位項目）
function SettingsView({ user, tab }) {
  return (
    <div className="page st-page">
      <div className="st-head"><small>設定</small><h2>{tab === "profile" ? "会社情報・モジュール設定" : tab === "install" ? "アプリとして追加" : "社員アカウント・権限"}</h2></div>
      {tab === "install" ? <InstallGuide /> : tab === "profile"
        ? <CompanyProfile canEdit={!!user.canManageUsers} user={user} />
        : user.canManageUsers
          ? <UsersPage enabledModules={user.enabledModules} />
          : <p className="muted">アカウント管理の権限がありません。</p>}
    </div>
  );
}
