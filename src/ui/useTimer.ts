import { useEffect, useRef, useState } from 'react';
import { load, save } from './store';

interface T { key: string; left: number; end: number | null }
export interface Timer { left: number; running: boolean; toggle: () => void; add: (s: number) => void }

/** One countdown at a time. A new key starts a new countdown, and a page refresh picks up where it was. */
export function useTimer(key: string, seconds: number, auto: boolean, onDone: () => void): Timer {
  const make = (): T => ({ key, left: seconds, end: auto && seconds ? Date.now() + seconds * 1000 : null });
  const [t, set] = useState<T>(() => { const old = load<T>('mk-timer'); return old?.key === key ? old : make(); });
  const [, tick] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;
  const now = t.key === key ? t : make();
  if (now !== t) set(now);
  useEffect(() => save('mk-timer', now), [now]);
  const left = now.end ? Math.max(0, Math.ceil((now.end - Date.now()) / 1000)) : now.left;
  useEffect(() => {
    if (!now.end) return;
    const i = setInterval(() => {
      if (now.end! <= Date.now()) { set({ ...now, left: 0, end: null }); done.current(); } else tick(x => x + 1);
    }, 250);
    return () => clearInterval(i);
  }, [now]);
  return {
    left, running: !!now.end,
    toggle: () => set({ key, left, end: now.end || !left ? null : Date.now() + left * 1000 }),
    add: s => { const l = left + s; set({ key, left: l, end: now.end || !left ? Date.now() + l * 1000 : null }); },
  };
}
