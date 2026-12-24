import { useEffect, useState } from 'react';
import { ROLES, type RoleId } from '../engine/roles';
import type { Seat } from '../engine/game';
import { Character } from './Stage';
import { Dialog } from './Dialog';
import type { Saved } from './store';

/** A dealt game that players are still being shown. Saved, so a refresh can't change anyone's role. */
export interface Deal { saved: Saved; seen: string[] }
const SIDE = { village: 'You’re on the village’s side', wolves: 'You’re on the werewolves’ side', other: 'You’re out for yourself' } as const;
const ownWin: Partial<Record<RoleId, string>> = { cursed: 'You start on the village’s side' };

export function Reveal({ deal: { saved, seen }, onSeen, onStart, onCancel }: { deal: Deal; onSeen: (id: string) => void; onStart: () => void; onCancel: () => void }) {
  const [who, setWho] = useState<string | null>(null), [ask, setAsk] = useState(false);
  const seats = saved.config.seats, seat = seats.find(x => x.id === who), left = seats.length - seats.filter(x => seen.includes(x.id)).length;
  if (seat) return <One key={seat.id} seat={seat} seen={seen.includes(seat.id)} onSeen={() => onSeen(seat.id)} onDone={() => setWho(null)} />;
  return (
    <div className="setup reveal">
      <header className="top"><h1>Show the roles</h1><button type="button" onClick={() => (seen.length ? setAsk(true) : onCancel())}>Back to setup</button></header>
      <main className="roles"><section className="card">
        <h2>{left ? 'Who’s at the screen?' : 'Everyone knows their role'}</h2>
        <p>{left ? 'Call players up one at a time and tap their name. Nobody’s role shows until the button is held.' : 'The game starts with roles hidden. Tap Show roles, or press H, once only you can see the screen.'}</p>
        <ul className="callup">{seats.map(x => { const ok = seen.includes(x.id); return <li key={x.id}><button type="button" className={ok ? 'now' : ''} onClick={() => setWho(x.id)}><strong>{x.name}</strong><small>{ok ? 'Has seen it' : 'Not yet'}</small></button></li>; })}</ul>
        <button type="button" className={left ? '' : 'go'} onClick={onStart}>{left ? `Begin now (${left} ${left === 1 ? 'hasn’t' : 'haven’t'} seen their role)` : 'Begin night one'}</button>
      </section></main>
      {ask && <Dialog title="Throw away this deal?" onClose={() => setAsk(false)}><p>Some players have already seen their role. Next time, everyone gets a new one.</p><div className="btns"><button type="button" onClick={() => setAsk(false)}>Keep this deal</button><button type="button" className="go" onClick={onCancel}>Throw it away</button></div></Dialog>}
    </div>
  );
}

function One({ seat, seen, onSeen, onDone }: { seat: Seat; seen: boolean; onSeen: () => void; onDone: () => void }) {
  const [open, setOpen] = useState(false), r = ROLES[seat.role!];
  const show = () => { setOpen(true); onSeen(); }, hide = () => setOpen(false);
  // Letting go anywhere, or switching away, always hides the role.
  useEffect(() => {
    const all = ['pointerup', 'pointercancel', 'blur'] as const;
    all.forEach(e => addEventListener(e, hide)); document.addEventListener('visibilitychange', hide);
    return () => { all.forEach(e => removeEventListener(e, hide)); document.removeEventListener('visibilitychange', hide); };
  }, []);
  return (
    <div className="setup reveal">
      <header className="top"><h1>{seat.name}</h1></header>
      <main className="roles"><section className="card one">
        <div className="secret" aria-live="polite">{open
          ? <><Character role={seat.role!} /><div><h2>{r.name}</h2><strong>{ownWin[seat.role!] ?? SIDE[r.team]}</strong><p>{r.ability}</p></div></>
          : <p className="shut">{seen ? 'Hidden again. Hold the button for another look.' : `Only ${seat.name} should be looking.`}</p>}</div>
        <button type="button" className={`go hold${open ? ' held' : ''}`} onPointerDown={e => { if (e.button === 0) show(); }} onContextMenu={e => e.preventDefault()}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) show(); } }} onKeyUp={hide} onBlur={hide}>{open ? 'Let go to hide' : 'Hold to see your role'}</button>
        <button type="button" disabled={open} onClick={onDone}>{seen ? 'Done, next player' : 'Not this player'}</button>
      </section></main>
    </div>
  );
}
