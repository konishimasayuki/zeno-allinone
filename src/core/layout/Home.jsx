import { useEffect, useState } from "react";
import { MODULES } from "../modules.js";

const yen = (n) => "¥" + Math.round(n || 0).toLocaleString("ja-JP");
const md = (s) => (s ? `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))}` : "");

// ホーム（ダッシュボード）：使えるモジュールの分だけ集計を出す
export default function Home({ user, go }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState(false);

  async function load() {
    try {
      const r = await fetch("/api/core/dashboard", { credentials: "include" });
      const j = await r.json();
      if (j.ok) setD(j.data); else setErr(true);
    } catch { setErr(true); }
  }
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, []);

  async function toggle(task) {
    setD((x) => ({ ...x, tasks: x.tasks.map((t) => (t.id === task.id ? { ...t, done: !t.done } : t)) }));
    await fetch(`/api/tasks/${task.id}`, { method: "PUT", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: task.done ? "todo" : "done" }) });
    load();
  }

  if (err) return <div className="page"><p className="muted">ダッシュボードを読み込めませんでした。</p></div>;
  if (!d) return <div className="page"><p className="muted">読み込み中…</p></div>;

  const mods = MODULES.filter((m) => user.effectiveModules.includes(m.id));
  const max = d.trend ? Math.max(...d.trend.values, 1) : 1;
  const manMax = d.trend ? Math.round(max / 10000) : 0;
  const last = d.trend ? d.trend.values.length - 1 : 0;
  const today = new Date(d.today + "T00:00:00");
  const hello = `${user.name || ""}さん、${["日", "月", "火", "水", "木", "金", "土"][today.getDay()]}曜日の状況です`;

  return (
    <div className="page hm">
      <div className="hm-head">
        <div><small>ホーム</small><h2>ホーム（ダッシュボード）</h2></div>
        <span className="muted">{hello}</span>
      </div>

      {d.kpis.length > 0 && (
        <div className="hm-kpis">
          {d.kpis.map((k) => (
            <button key={k.id} className="hm-card hm-kpi" onClick={() => go(k.to)}>
              <span>{k.label}</span>
              <b className={k.fmt === "text" ? "txt" : ""}>{k.fmt === "yen" ? yen(k.value) : k.fmt === "count" ? `${k.value}件` : k.value}</b>
              {k.delta != null && <em className={k.delta >= 0 ? "up" : "down"}>{k.delta >= 0 ? "▲" : "▼"} 前月比 {k.delta >= 0 ? "+" : ""}{k.delta}%</em>}
              {k.sub && <em className={k.warn ? "down" : k.good ? "up" : ""}>{k.good ? "✓ " : ""}{k.sub}</em>}
            </button>
          ))}
        </div>
      )}

      <div className="hm-mid">
        {d.trend && (
          <section className="hm-card hm-chart">
            <header><b>売上の推移（6か月）</b><span>単位：万円</span></header>
            <div className="hm-bars">
              {d.trend.values.map((v, i) => (
                <div key={i} className="hm-bar">
                  <span className={i === last ? "cur" : ""}>{Math.round(v / 10000).toLocaleString("ja-JP")}</span>
                  <i className={i === last ? "cur" : ""} style={{ height: `${Math.max(3, (v / max) * 100)}%` }} />
                  <small>{d.trend.labels[i]}</small>
                </div>
              ))}
            </div>
            {manMax === 0 && <p className="muted" style={{ margin: 0 }}>売上データがまだありません。</p>}
          </section>
        )}
        <section className={"hm-card hm-tips" + (d.trend ? "" : " wide")}>
          <header><b>提案</b>{d.tips.length > 0 && <span className="hm-badge">{d.tips.length}件</span>}</header>
          {d.tips.map((t, i) => (
            <button key={i} className="hm-tip" onClick={() => go(t.to)}><b>{t.title}</b><span>{t.text}</span></button>
          ))}
          {d.tips.length === 0 && <p className="hm-tipnone">いま提案はありません。順調です。</p>}
        </section>
      </div>

      <div className="hm-low">
        <section className="hm-card">
          <header><b>今日の予定</b></header>
          {d.schedule.map((s, i) => <div className="hm-line" key={i}><span>{s.text}</span></div>)}
          {d.schedule.length === 0 && <p className="muted">今日の入出金・期限の予定はありません。</p>}
        </section>
        <section className="hm-card">
          <header><b>今日のタスク</b>{d.tasks.length > 0 && <span className="hm-badge">{d.tasks.filter((t) => !t.done).length}件</span>}</header>
          {d.tasks.map((t) => (
            <label className="hm-task" key={t.id}>
              <input type="checkbox" checked={t.done} onChange={() => toggle(t)} />
              <span className={t.done ? "done" : ""}>{t.title}</span>
              {t.due && <small className={t.late ? "late" : ""}>{t.late ? "期限切れ " : ""}{md(t.due)}</small>}
            </label>
          ))}
          {d.tasks.length === 0 && <p className="muted">{user.effectiveModules.includes("tasks") ? "今日のタスクはありません。" : "タスク管理は利用できません。"}</p>}
        </section>
        <section className="hm-card">
          <header><b>お知らせ</b></header>
          {d.notices.map((n, i) => <div className="hm-line" key={i}><em className={"hm-tag " + n.tone}>{n.tag}</em><span>{n.text}</span></div>)}
          {d.notices.length === 0 && <p className="muted">新しいお知らせはありません。</p>}
        </section>
      </div>

      <section className="hm-card">
        <header><b>モジュール</b></header>
        <div className="hm-mods">
          {mods.map((m, i) => (
            <button key={m.id} onClick={() => go(m.id)}><small>{String(i + 1).padStart(2, "0")}</small><b>{m.label}</b></button>
          ))}
        </div>
      </section>
    </div>
  );
}
