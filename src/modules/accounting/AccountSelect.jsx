const TYPES = [["asset", "資産"], ["liability", "負債"], ["equity", "純資産"], ["revenue", "収益"], ["expense", "費用"]];

// 勘定科目のプルダウン（種別ごとにまとめる）。all を渡すと先頭に「すべて」を出す
export default function AccountSelect({ accounts, value, onChange, all }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {all && <option value="">{all}</option>}
      {TYPES.map(([t, l]) => {
        const arr = accounts.filter((a) => a.type === t);
        return arr.length ? <optgroup key={t} label={l}>{arr.map((a) => <option key={a.code} value={a.code}>{a.code} {a.name}</option>)}</optgroup> : null;
      })}
    </select>
  );
}
