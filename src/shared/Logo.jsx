// src/shared/Logo.jsx ── ZENO ロゴ（案2 Zサークル）。円の中を、朱の斜線が一本で貫く。
// inverse=true は暗い背景用（白い円）。text=false で記号のみ。
export default function Logo({ size = 28, text = true, inverse = false, tag = false }) {
  const circle = inverse ? "#FFFFFF" : "#141414";
  const bar = inverse ? "#141414" : "#FFFFFF";
  const ink = inverse ? "#FFFFFF" : "#141414";
  return (
    <span className="zeno-logo" style={{ display: "inline-flex", alignItems: "center", gap: Math.round(size * 0.34), lineHeight: 1 }}>
      <svg width={size} height={size} viewBox="0 0 128 128" role="img" aria-label="ZENO">
        <circle cx="64" cy="64" r="62" fill={circle} />
        <path d="M38 40 H90" stroke={bar} strokeWidth="13" strokeLinecap="square" />
        <path d="M90 40 L38 88" stroke="#D4451F" strokeWidth="13" strokeLinecap="square" />
        <path d="M38 88 H90" stroke={bar} strokeWidth="13" strokeLinecap="square" />
      </svg>
      {text && (
        <span style={{ display: "inline-flex", flexDirection: "column", gap: 3 }}>
          <span style={{ fontFamily: "Sora, 'Zen Kaku Gothic New', system-ui, sans-serif", fontWeight: 800, fontSize: Math.round(size * 0.78), letterSpacing: ".14em", color: ink }}>ZENO</span>
          {tag && <span style={{ fontSize: Math.max(10, Math.round(size * 0.3)), letterSpacing: ".3em", color: inverse ? "#cfd3da" : "#5A6678" }}>全業務を、ひとつの知性で。</span>}
        </span>
      )}
    </span>
  );
}
