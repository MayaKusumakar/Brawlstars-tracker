import { useEffect, useRef, useState } from 'react';

/** One shared tooltip for any element with a data-tip attribute. */
export function Tooltip() {
  const ref = useRef<HTMLDivElement>(null);
  const [text, setText] = useState<string | null>(null);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  const target = useRef<Element | null>(null);

  useEffect(() => {
    const over = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.('[data-tip]') ?? null;
      target.current = el;
      setText(el ? el.getAttribute('data-tip') : null);
    };
    const hide = () => { target.current = null; setText(null); };
    document.addEventListener('pointerover', over);
    document.addEventListener('scroll', hide, { passive: true });
    return () => {
      document.removeEventListener('pointerover', over);
      document.removeEventListener('scroll', hide);
    };
  }, []);

  useEffect(() => {
    const el = target.current, tip = ref.current;
    if (!el || !tip || text == null) return;
    const r = el.getBoundingClientRect();
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    setPos({
      left: Math.min(window.innerWidth - tw - 8, Math.max(8, r.left + r.width / 2 - tw / 2)),
      top: r.top - th - 8 < 8 ? r.bottom + 8 : r.top - th - 8,
    });
  }, [text]);

  if (text == null) return null;
  return <div id="tip" ref={ref} style={pos}>{text}</div>;
}
