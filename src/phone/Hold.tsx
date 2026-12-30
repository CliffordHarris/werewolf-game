import { useEffect, useRef, useState, type ReactNode } from 'react';

const HOLD = 1000; // the fill in phone.css takes the same time

/** Shows something private only while the button is held. Letting go anywhere, or switching away, hides it. */
export function Hold({ label, onOpen, children }: { label: string; onOpen?: () => void; children: ReactNode }) {
  const [at, setAt] = useState<'up' | 'filling' | 'open'>('up'), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const start = () => { clearTimeout(timer.current); setAt('filling'); timer.current = setTimeout(() => { setAt('open'); onOpen?.(); }, HOLD); };
  useEffect(() => {
    const stop = () => { clearTimeout(timer.current); setAt('up'); }, all = ['pointerup', 'pointercancel', 'blur', 'keyup'] as const;
    all.forEach(e => addEventListener(e, stop)); document.addEventListener('visibilitychange', stop);
    return () => { clearTimeout(timer.current); all.forEach(e => removeEventListener(e, stop)); document.removeEventListener('visibilitychange', stop); };
  }, []);
  return <>
    <button type="button" className={`hold${at === 'filling' ? ' filling' : ''}`} onContextMenu={e => e.preventDefault()} onPointerDown={e => { if (e.button === 0) start(); }}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) start(); } }}><span>{label}</span></button>
    <div aria-live="assertive">{at === 'open' && <div className="unveil"><div className="private">{children}<small>Let go to hide</small></div></div>}</div>
  </>;
}
