import { useLayoutEffect, useRef, useState } from "react";

// A4（幅794px）の帳票を、入れ物の幅に合わせて縮小して見せる
export default function Scaled({ children, maxH }) {
  const box = useRef(null), inner = useRef(null);
  const [k, setK] = useState({ s: 0.3, h: 300 });
  useLayoutEffect(() => {
    const fit = () => { if (!box.current || !inner.current) return; const s = box.current.clientWidth / 794; setK({ s, h: inner.current.offsetHeight * s }); };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(box.current); ro.observe(inner.current);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} className="ts-scaled" style={{ height: maxH ? Math.min(k.h, maxH) : k.h, overflow: "hidden", position: "relative" }}>
      <div ref={inner} style={{ width: 794, transform: `scale(${k.s})`, transformOrigin: "0 0", position: "absolute", left: 0, top: 0 }}>{children}</div>
    </div>
  );
}
