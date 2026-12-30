import { useEffect, useRef, useState } from 'react';
import { ROLES } from '../engine/roles';
import { sideOf, type NightStyle } from '../engine/phone';
import { useRoom } from './room';
import { PhoneBar } from './PhoneBar';
import { Character } from './Stage';
import { Dialog } from './Dialog';
import type { Saved } from './store';

/** A dealt game that players are still being shown. Saved, so a refresh can't change anyone's role. */
export interface Deal { saved: Saved; seen: string[]; phones?: NightStyle; /** With phones, cards are dealt once everyone has joined. */ dealt?: boolean }

const HOLD = 1000; // the fill in style.css takes the same time

export function Reveal({ deal: { saved, seen: shown, phones }, onSeen, onStart, onCancel }: { deal: Deal; onSeen: (id: string) => void; onStart: () => void; onCancel: () => void }) {
  const [hold, setHold] = useState<{ id: string; open: boolean } | null>(null), [ask, setAsk] = useState(false), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const link = useRoom(), seen = phones ? [...new Set([...shown, ...link.seen])] : shown;
  const seats = saved.config.seats, left = seats.filter(x => !seen.includes(x.id)).length, up = hold?.open ? seats.find(x => x.id === hold.id) : undefined, r = up && ROLES[up.role!];
  const start = (id: string) => { clearTimeout(timer.current); setHold({ id, open: false }); timer.current = setTimeout(() => { setHold({ id, open: true }); onSeen(id); }, HOLD); };
  const stop = () => { clearTimeout(timer.current); setHold(null); };
  // Letting go anywhere, or switching away, always hides the role.
  useEffect(() => {
    const all = ['pointerup', 'pointercancel', 'blur', 'keyup'] as const;
    all.forEach(e => addEventListener(e, stop)); document.addEventListener('visibilitychange', stop);
    return () => { clearTimeout(timer.current); all.forEach(e => removeEventListener(e, stop)); document.removeEventListener('visibilitychange', stop); };
  }, []);
  return (
    <div className="setup reveal">
      <header className="top"><h1>Show the roles</h1><button type="button" onClick={() => (seen.length ? setAsk(true) : onCancel())}>Back to setup</button></header>
      {phones && <PhoneBar names={seats} />}
      <main className="roles"><section className="card">
        <h2>{left ? phones ? 'Cards are on their phones' : 'Who’s at the screen?' : 'Everyone knows their role'}</h2>
        <p>{left && phones ? 'Players can hold the button on their phone to see their role. For anyone without a phone, hold their name here for 1 second.' : left ? 'Call players up one at a time. Hold their name for 1 second to show their role, and let go to hide it.' : 'The game starts with roles hidden. Tap Show roles, or press H, once only you can see the screen.'}</p>
        <ul className="callup">{seats.map(x => { const ok = seen.includes(x.id); return <li key={x.id}><button type="button" className={`${ok ? 'now' : ''}${hold?.id === x.id ? ' filling' : ''}`} aria-describedby="how"
          onPointerDown={e => { if (e.button === 0) start(x.id); }} onContextMenu={e => e.preventDefault()}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) start(x.id); } }}><strong>{x.name}</strong><small>{ok ? 'Has seen it' : 'Hold to show'}</small></button></li>; })}</ul>
        <p id="how" hidden>Hold for 1 second to show this player’s role.</p>
        <button type="button" className={left ? '' : 'go'} onClick={onStart}>{left ? `Begin now (${left} ${left === 1 ? 'hasn’t' : 'haven’t'} seen their role)` : 'Begin night one'}</button>
      </section></main>
      <div aria-live="assertive">{up && r && <div className="unveil"><section className="card secret"><Character role={up.role!} /><div><strong>{up.name}, you are {r.max > 1 ? 'a' : 'the'}</strong><h2>{r.name}</h2><strong>{sideOf(up.role!)}</strong><p>{r.ability}</p><small>Let go to hide</small></div></section></div>}</div>
      {ask && <Dialog title="Throw away this deal?" onClose={() => setAsk(false)}><p>Some players have already seen their role. Next time, everyone gets a new one.</p><div className="btns"><button type="button" onClick={() => setAsk(false)}>Keep this deal</button><button type="button" className="go" onClick={onCancel}>Throw it away</button></div></Dialog>}
    </div>
  );
}
