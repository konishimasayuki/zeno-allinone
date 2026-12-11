import { useMemo, useState } from "react";

export const label = (a) => `${a.code} ${a.name}`;
export const norm = (t) => String(t || "").normalize("NFKC").trim();

// 入力文字 → 勘定科目（コード／名前の完全一致 → 前方一致 → 部分一致で1件だけ）
export const makeResolve = (accounts) => (text) => {
  const t = norm(text);
  if (!t) return null;
  const exact = accounts.find((a) => label(a) === t || a.code === t || a.name === t);
  if (exact) return exact;
  const pre = accounts.filter((a) => a.name.startsWith(t) || a.code.startsWith(t));
  if (pre.length === 1) return pre[0];
  const inc = accounts.filter((a) => a.name.includes(t));
  return inc.length === 1 ? inc[0] : null;
};

// 勘定科目の入力欄：コードの頭や名前の一部を打つと候補が出る（↑↓とEnter／タップで選ぶ）
export default function AcctInput({ accounts, value, onChange, onPick, inputRef, placeholder, bad, autoFocus, onKeyDownExtra }) {
  const [open, setOpen] = useState(false);
  const [act, setAct] = useState(-1);
  const items = useMemo(() => {
    const t = norm(value);
    if (!t) return accounts.slice(0, 40);
    const byCode = accounts.filter((a) => a.code.startsWith(t));
    const byName = accounts.filter((a) => !a.code.startsWith(t) && (a.name.includes(t) || label(a) === t));
    return [...byCode, ...byName].slice(0, 40);
  }, [accounts, value]);
  const pick = (a) => { onPick(a); setOpen(false); setAct(-1); };
  const onKey = (e) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setAct((x) => Math.min(items.length - 1, x + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAct((x) => Math.max(0, x - 1)); }
    else if (e.key === "Enter" && open && items.length && (act >= 0 || norm(value))) { e.preventDefault(); pick(items[act >= 0 ? act : 0]); }
    else if (e.key === "Escape") setOpen(false);
  };
  return (
    <div className="ye-ac">
      <input
        ref={inputRef} autoFocus={autoFocus} className={"ye-in" + (bad ? " bad" : "")} placeholder={placeholder} value={value} autoComplete="off"
        onChange={(e) => { onChange(e.target.value); setOpen(true); setAct(-1); }}
        onFocus={() => setOpen(true)} onKeyDown={onKey}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
      />
      {open && items.length > 0 && (
        <ul className="ye-sg" role="listbox">
          {items.map((a, i) => (
            <li key={a.code} role="option" aria-selected={i === act} className={i === act ? "on" : ""} onMouseDown={(e) => { e.preventDefault(); pick(a); }}>
              <b className="mono">{a.code}</b> {a.name}<small>{a.sub}</small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

