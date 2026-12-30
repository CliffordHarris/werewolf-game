import { useEffect, useRef, useState } from 'react';
import type { Choice, Person, PhoneView } from '../engine/phone';
import { live, type LiveState } from '../live';
import { WIRE, type FromPhone, type Name, type ToPhone } from '../wire';
import { Character } from '../ui/Stage';
import { Card } from './Card';
import { Hold } from './Hold';
import { Turn } from './Turn';
import './phone.css';

type Seat = { id: string; name: string; dealt: boolean };
type At = { k: 'joining' } | { k: 'names'; names: (Name & { taken: boolean })[]; dealt: boolean; refused?: boolean } | { k: 'asking'; name: string } | { k: 'mine'; seat: Seat } | { k: 'end'; text: string; again: boolean };

/** Proves to the room that this is the same phone as before. Kept here only. */
function token(room: string) {
  const key = `mk-phone-${room}`, make = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
  try { const old = localStorage.getItem(key); if (old && /^[a-f0-9]{32}$/.test(old)) return old; const t = make(); localStorage.setItem(key, t); return t; } catch { return make(); }
}

export function Phone({ room }: { room: string }) {
  const [at, setAt] = useState<At>({ k: 'joining' }), [view, setView] = useState<PhoneView | null>(null), [link, setLink] = useState<LiveState>('connecting'), [away, setAway] = useState(false), [tries, setTries] = useState(0);
  const [want, setWant] = useState<Choice | null>(null), wanted = useRef<Choice | null>(null), line = useRef<{ send(m: FromPhone): boolean; stop(): void }>(undefined), key = useRef<string>(undefined);
  key.current ??= token(room);
  const choose = (c: Choice | null) => { wanted.current = c; setWant(c); };
  const say = (m: FromPhone) => line.current?.send(m);

  useEffect(() => {
    const end = (text: string, again: boolean) => { line.current?.stop(); setAt({ k: 'end', text, again }); };
    const l = line.current = live<ToPhone, FromPhone>({
      open: () => l.send({ t: 'join', wire: WIRE, room, token: key.current! }),
      state: setLink,
      message: m => {
        setAway(m.t === 'away');
        switch (m.t) {
          case 'names': setView(null); choose(null); return setAt({ k: 'names', names: m.names, dealt: m.dealt });
          case 'asking': return setAt({ k: 'asking', name: m.name });
          case 'refused': return setAt(a => (a.k === 'asking' ? { k: 'end', text: 'The narrator said no. Check with them, then try again.', again: true } : a));
          case 'mine': if (!m.dealt) { setView(null); choose(null); } return setAt({ k: 'mine', seat: m });
          case 'view': {
            setView(m.view);
            // A choice made while the connection was down goes as soon as it's back, unless the turn has passed.
            const c = wanted.current, q = m.view.ask;
            if (!c) return;
            if (!q || q.turn !== c.turn || (q.sent && (c.ids === null || q.sent.join() === c.ids.join()))) return choose(null);
            l.send({ t: 'choice', choice: c });
            return;
          }
          case 'away': return;
          case 'replaced': return end('This game is open in another tab on this phone.', true);
          case 'closed': return end('The room is closed. Ask the narrator to open it again.', true);
          case 'error': return end(m.why, true);
        }
      },
    });
    return () => l.stop();
  }, [room, tries]);

  const playing = !!view && view.scene !== 'over';
  useEffect(() => {
    if (!playing) return;
    let lock: WakeLockSentinel | undefined, dead = false;
    const get = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then(x => { if (dead) void x.release(); else lock = x; }).catch(() => {}); };
    get(); document.addEventListener('visibilitychange', get);
    return () => { dead = true; void lock?.release(); document.removeEventListener('visibilitychange', get); };
  }, [playing]);

  const again = () => { setAt({ k: 'joining' }); setTries(n => n + 1); };
  const dark = view?.scene === 'night', note = at.k === 'end' ? '' : link === 'lost' ? 'Reconnecting…' : away ? 'Waiting for the narrator’s screen…' : '';
  return (
    <div className={`phone ${dark ? 'dark' : view?.scene ?? 'day'}`}>
      {note && <p className="lost" role="status">{note}</p>}
      {at.k === 'end' ? <main className="mid"><p className="big">{at.text}</p>{at.again && <button type="button" className="go" onClick={again}>Try again</button>}</main>
        : at.k === 'joining' ? <main className="mid"><h1>Moonkeeper</h1><p>{note ? 'Keep this page open.' : 'Joining…'}</p></main>
        : at.k === 'asking' ? <main className="mid"><h1>{at.name}</h1><p>Waiting for the narrator to let you in.</p></main>
        : at.k === 'names' ? <main><h1>Who are you?</h1>{at.dealt && <p>The game has started, so the narrator will be asked to let you in.</p>}
          <div className="names pick">{at.names.map(n => <button key={n.id} type="button" disabled={n.taken && !at.dealt} onClick={() => say({ t: 'claim', id: n.id })}><i style={{ background: n.color }} />{n.name}{n.taken && <small>{at.dealt ? 'has a phone' : 'taken'}</small>}</button>)}</div></main>
        : !view ? <main className="mid"><h1>{at.seat.name}</h1><p>You’re in. Waiting for the narrator to deal.</p>{!at.seat.dealt && <button type="button" onClick={() => say({ t: 'release' })}>That’s not me</button>}</main>
        : <Playing view={view} name={at.seat.name} pending={!!want && want.turn === view.ask?.turn} onSeen={() => say({ t: 'seen' })}
          onSend={ids => { const c = { turn: view.ask!.turn, ids: view.ask!.decoy ? null : ids }; choose(c); say({ t: 'choice', choice: c }); }} />}
    </div>
  );
}

function Playing({ view: v, name, pending, onSeen, onSend }: { view: PhoneView; name: string; pending: boolean; onSeen: () => void; onSend: (ids: string[]) => void }) {
  const over = v.scene === 'over';
  return <>
    <header><strong>{name}</strong>{v.scene !== 'dealt' && !v.ask && <span>{over ? (v.won ? 'You won!' : 'You lost') : ''}</span>}</header>
    <main className={v.ask ? '' : 'mid'}>
      {v.ask ? <><p className="where">{v.title}</p><Turn key={v.ask.turn} ask={v.ask} people={v.people} pending={pending} onSend={onSend} /></>
        : <><h1>{v.title}</h1><p className="big">{v.line}</p>
          {v.read && <Hold label="Hold to read"><p className="big">{v.read}</p></Hold>}
          {(v.scene === 'day' || v.scene === 'dusk' || over) && <Village people={v.people} />}</>}
    </main>
    <footer><Card view={v} onSeen={onSeen} /></footer>
  </>;
}

/** Only what the whole table knows. */
const Village = ({ people }: { people: Person[] }) => (
  <ul className="village">{people.map(p => <li key={p.id} className={p.alive ? '' : 'out'}><Character role={p.role} mood={p.alive ? 'awake' : 'ghost'} color={p.color} /><strong>{p.name}</strong><small>{[p.shown, !p.alive && !p.shown && 'Out', p.silenced && 'Silenced', p.away && 'Away'].filter(Boolean).join(', ')}</small></li>)}</ul>
);
