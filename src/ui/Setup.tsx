import { useState, type FormEvent } from 'react';
import { LOOKS } from '../art/characters';
import { PACK, ROLES, ROLE_IDS, type RoleId } from '../engine/roles';
import type { Deck, Options, Seat } from '../engine/game';
import { PRESETS, addBlocked, addRole, balance, dealCards, deckSize, nameWarnings, preset, warnings, type Preset } from '../engine/setup';
import { Character, Stage, type SeatView } from './Stage';
import { RoleBook, signed } from './RoleBook';
import { Dialog } from './Dialog';
import { Reveal, type Deal } from './Reveal';
import { Lobby } from './Lobby';
import { room } from './room';
import { COLORS, freshSetup, makeSeat, save, useStored, type Layout, type Saved, type Setup as SetupState, type Village } from './store';

const TABS = ['Players', 'Roles', 'Rules'] as const;
const MAX = 30;
const cardsLeft = (deck: Deck, seats: Seat[]) => (r: RoleId) => (deck[r] ?? 0) - seats.filter(s => s.role === r).length;

interface Props { deal: Deal | null; setDeal: (f: Deal | null | ((d: Deal | null) => Deal | null)) => void; onStart: (s: Saved) => void; onHistory: () => void }
export function Setup({ deal, setDeal, onStart, onHistory }: Props) {
  const [s, set] = useStored<SetupState>('mk-setup', freshSetup);
  const [villages, setVillages] = useStored<Village[]>('mk-villages', () => []);
  const [tab, setTab] = useState(0);
  const turn = (i: number) => { setTab(i); window.scrollTo(0, 0); };
  const [edit, setEdit] = useState<string | null>(null);
  const [book, setBook] = useState(false);
  const [name, setName] = useState('');
  const n = s.seats.length, warn = warnings(s.deck, n), stop = warn.some(w => w.stop), names = nameWarnings(s.seats), b = balance(s.deck);

  const setSeats = (seats: Seat[]) => set(o => ({ ...o, seats, deck: o.preset && seats.length >= 5 ? preset(o.preset, seats.length) : o.deck }));
  const setDeck = (r: RoleId, d: number) => set(o => ({ ...o, preset: null, deck: d > 0 ? addRole(o.deck, r, o.seats.length) : { ...o.deck, [r]: Math.max(0, (o.deck[r] ?? 0) - 1) } }));
  const opt = <T extends keyof Options>(k: T, v: Options[T]) => set(o => ({ ...o, options: { ...o.options, [k]: v } }));
  const add = (e: FormEvent) => {
    e.preventDefault();
    const names = name.split(/[,\n]/).map(x => x.trim().slice(0, 14)).filter(Boolean);
    if (!names.length) return;
    // Typed names replace the leftover "Player 3" placeholders first.
    const seats = [...s.seats], over: string[] = [];
    names.forEach(x => { const i = seats.findIndex(p => /^Player \d+$/.test(p.name)); if (i >= 0) seats[i] = { ...seats[i], name: x }; else if (seats.length < MAX) seats.push(makeSeat(seats.length, x)); else over.push(x); });
    setSeats(seats); setName(over.join(', '));
  };
  const count = (d: number) => setSeats(d > 0 ? [...s.seats, makeSeat(n)] : s.seats.slice(0, -1));
  const moveSeat = (id: string, to: number) => { const seats = s.seats.filter(x => x.id !== id); seats.splice(to, 0, s.seats.find(x => x.id === id)!); set(o => ({ ...o, seats })); };
  const patch = (id: string, p: Partial<Seat>) => set(o => ({ ...o, seats: o.seats.map(x => (x.id === id ? { ...x, ...p } : x)) }));
  const shuffled = () => dealCards(s.seats, s.deck), phones = s.phones?.on ? s.phones : null;
  const left = cardsLeft(s.deck, s.seats), overdealt = s.assign === 'now' && ROLE_IDS.some(r => left(r) < 0);
  const blank = !!phones && s.assign === 'now' && s.seats.some(x => !x.role);
  const setPhones = (p: Partial<NonNullable<SetupState['phones']>>) => set(o => {
    const next = { on: false, night: 'closed' as const, ...o.phones, ...p };
    // Phones need every card before the game starts, so finding roles during night one is out.
    return { ...o, phones: next, assign: next.on && o.assign === 'night' ? 'show' : o.assign };
  });
  const start = () => {
    if (phones) {
      const seats = s.seats.map(x => ({ ...x, role: s.assign === 'now' ? x.role : null }));
      setDeal({ saved: { config: { seats, deck: s.deck, options: s.options }, actions: [], layout: s.layout, phones: true }, seen: [], phones: phones.night });
      return window.scrollTo(0, 0);
    }
    const seats = s.assign === 'show' ? shuffled() : s.seats.map(x => ({ ...x, role: s.assign === 'now' ? x.role : null }));
    const saved: Saved = { config: { seats, deck: s.deck, options: s.options }, actions: [], layout: s.layout };
    if (s.assign === 'show') { setDeal({ saved, seen: [] }); window.scrollTo(0, 0); } else onStart(saved);
  };
  const views = (known: boolean): SeatView[] => s.seats.map(x => ({ id: x.id, name: x.name, color: x.color, role: known ? x.role ?? null : null, mood: 'awake', label: known && x.role ? `${x.name}, ${ROLES[x.role].name}` : x.name }));
  const editing = s.seats.find(x => x.id === edit);

  if (deal?.phones && !deal.dealt) return <Lobby deal={deal} onDeal={() => {
    room.reset(deal.phones!);
    setDeal(d => d && { ...d, dealt: true, seen: [], saved: { ...d.saved, config: { ...d.saved.config, seats: d.saved.config.seats.some(x => !x.role) ? dealCards(d.saved.config.seats, d.saved.config.deck) : d.saved.config.seats } } });
    window.scrollTo(0, 0);
  }} onBack={() => setDeal(null)} />;
  if (deal) return <Reveal deal={deal} onSeen={id => setDeal(d => d && { ...d, seen: [...new Set([...d.seen, id])] })} onCancel={() => setDeal(null)} onStart={() => { setDeal(null); save('mk-hide', true); onStart(deal.saved); }} />;
  return (
    <div className="setup">
      <header className="top">
        <h1>Moonkeeper</h1>
        <nav aria-label="Setup steps">{TABS.map((t, i) => <button key={t} type="button" className={i === tab ? 'now' : ''} aria-current={i === tab ? 'step' : undefined} onClick={() => turn(i)}>{t}</button>)}</nav>
        <button type="button" onClick={onHistory}>Past games</button>
        <button type="button" onClick={() => setBook(true)}>All characters</button>
      </header>

      {tab === 0 && (
        <main className="cols">
          <Stage seats={views(false)} night={false} layout={s.layout} onTap={setEdit} onMove={moveSeat} />
          <section className="card">
            <h2>Who’s playing?</h2>
            <p>Drag the characters until they match the room. Tap one to change the name or color.</p>
            <div className="stepper"><button type="button" aria-label="Remove a player" disabled={n <= 5} onClick={() => count(-1)}>−</button><strong>{n} players</strong><button type="button" aria-label="Add a player" disabled={n >= MAX} onClick={() => count(1)}>+</button></div>
            <form onSubmit={add}><label htmlFor="add">Add names, separated by commas</label><div className="line"><input id="add" value={name} onChange={e => setName(e.target.value)} placeholder="Ana, Ben, Cy" autoComplete="off" /><button>Add</button></div></form>
            {n >= MAX && <p className="note">{MAX} players is the most.</p>}
            {names.map(w => <p key={w.text} className="note stop">{w.text}</p>)}
            <Pick label="Table shape" value={s.layout} options={[['oval', 'Oval'], ['round', 'Round'], ['long', 'Long table']] as [Layout, string][]} onChange={layout => set(o => ({ ...o, layout }))} />
            <button type="button" className="go" onClick={() => turn(1)}>Choose roles</button>
          </section>
          <Villages list={villages} current={s} onLoad={v => { set(v.setup); }} onChange={setVillages} />
        </main>
      )}

      {tab === 1 && (
        <main className="roles">
          <section className="card bar">
            <div className="presets">{(Object.keys(PRESETS) as Preset[]).map(k => <button key={k} type="button" className={s.preset === k ? 'now' : ''} aria-pressed={s.preset === k} onClick={() => set(o => ({ ...o, preset: k, deck: preset(k, n) }))}><strong>{PRESETS[k].name}</strong><small>{PRESETS[k].about}</small></button>)}</div>
            <div className="sum"><p><strong>{deckSize(s.deck)} of {n}</strong> roles</p><Balance value={b} /></div>
            <div className="warn" aria-live="polite">{warn.length ? warn.map(w => <p key={w.text} className={w.stop ? 'stop' : ''}>{w.text}</p>) : <p className="ok">Every seat has a role. Ready to play.</p>}
              {deckSize(s.deck) >= n && !s.deck.villager && <p>To add another role, remove one first.</p>}</div>
            <button type="button" className="go" disabled={stop} onClick={() => turn(2)}>Choose rules</button>
          </section>
          {([['village', 'Village'], ['wolves', 'Werewolves'], ['other', 'Out for themselves']] as const).map(([team, title]) => (
            <section key={team} className="team"><h2>{title}</h2><ul>
              {ROLE_IDS.filter(r => ROLES[r].team === team).map(r => { const c = s.deck[r] ?? 0, no = addBlocked(s.deck, r, n), full = PACK.includes(r) && c < ROLES[r].max && !!no; return (
                <li key={r} className={c ? 'in' : ''} style={{ background: c ? LOOKS[r].bg : undefined }}>
                  <Character role={r} />
                  <div><h3>{ROLES[r].name} {signed(ROLES[r].value)}</h3><p>{ROLES[r].ability}</p>
                    {ROLES[r].max === 1
                      ? <button type="button" aria-pressed={!!c} disabled={!c && !!no} aria-label={`${c ? 'Remove' : 'Add'} ${ROLES[r].name}`} onClick={() => setDeck(r, c ? -1 : 1)}>{c ? 'In the game' : 'Add'}</button>
                      : <div className="stepper"><button type="button" aria-label={`Fewer: ${ROLES[r].name}`} disabled={!c} onClick={() => setDeck(r, -1)}>−</button><strong>{c}</strong><button type="button" aria-label={`More: ${ROLES[r].name}`} disabled={!!no} onClick={() => setDeck(r, 1)}>+</button></div>}
                    {full && !(c && ROLES[r].max === 1) && <p className="why">{no}</p>}
                  </div>
                </li>); })}
            </ul></section>
          ))}
        </main>
      )}

      {tab === 2 && (
        <main className="cols">
          <div>
            <Stage seats={views(s.assign === 'now')} night={false} layout={s.layout} onTap={s.assign === 'now' ? setEdit : undefined} />
          </div>
          <section className="card">
            <h2>House rules</h2>
            <Pick label="Player phones" value={phones ? 'on' : 'off'} options={[['off', 'Off'], ['on', 'On']]} onChange={v => setPhones({ on: v === 'on' })}
              hint={phones ? 'Players see their card and choose on their own phones. You still run the game, and nothing happens until you confirm. Needs internet.' : 'Turn on to let players see their card and take their turn on their own phones.'} />
            {phones && <Pick label="At night" value={phones.night} options={[['closed', 'Eyes closed'], ['everyone', 'Everyone taps']]} onChange={night => setPhones({ night })}
              hint={phones.night === 'closed' ? 'Only the role you call looks at their phone.' : 'Nobody closes their eyes. Every phone gets something to tap each turn, so nobody can tell who has a role. Everyone needs a phone.'} />}
            <Pick label="How will you learn who has which role?" value={s.assign} options={([['night', 'During night one'], ['now', 'Enter them now'], ['show', phones ? 'Deal them at random' : 'Show players on this screen']] as [SetupState['assign'], string][]).filter(([k]) => !phones || k !== 'night')} onChange={assign => set(o => ({ ...o, assign }))}
              hint={s.assign === 'night' ? 'The app calls each role on the first night and you tap whoever responds.' : s.assign === 'show' ? phones ? 'No cards needed. Players see their role on their phone.' : 'No cards needed. The app deals at random, then you call players up one at a time to see their role.' : phones ? 'Tap each player and choose their card. Everyone needs one before you start.' : 'Tap each player and choose their card. Anyone left blank is found on night one.'} />
            {s.assign === 'now' && <div className="line"><button type="button" onClick={() => { const seats = shuffled(); set(o => ({ ...o, seats })); }}>Deal at random</button><button type="button" onClick={() => set(o => ({ ...o, seats: o.seats.map(x => ({ ...x, role: null })) }))}>Clear cards</button></div>}
            {blank && <p className="note stop">Give every player a role first. Phones need them before the game starts.</p>}
            {overdealt && <p className="note stop">Some players hold cards that aren’t in this game. Clear the cards or deal again.</p>}
            <Pick label="When someone dies, reveal" value={s.options.reveal} options={[['role', 'Their role'], ['side', 'Werewolf or not'], ['none', 'Nothing']]} onChange={v => opt('reveal', v)} hint={s.options.reveal === 'role' ? undefined : 'Dead roles are still called at night, so nobody can tell who died.'} />
            <Pick label="Voting" value={s.options.vote} options={[['thumbs', 'Accuse, then raise hands'], ['pointing', 'Everyone points']]} onChange={v => opt('vote', v)} />
            <Pick label="First night" value={s.options.firstNightKill ? 'kill' : 'meet'} options={[['meet', 'Pack only meets'], ['kill', 'Pack takes a victim']]} onChange={v => opt('firstNightKill', v === 'kill')} />
            <Toggle label="Seer checks someone on night one" on={s.options.seerFirstNight} onChange={v => opt('seerFirstNight', v)} />
            {!!s.deck.cultleader && <Toggle label="End the game when everyone is in the cult" on={s.options.cultEnds} onChange={v => opt('cultEnds', v)} />}
            <Pick label="Narrator lines" value={s.options.tone} options={[['story', 'Storyteller'], ['plain', 'Plain']]} onChange={v => opt('tone', v)} />
            <div className="times">
              {([['dayTime', 'Discussion', 60, 60, 1800], ['defenceTime', 'Defence', 15, 15, 300], ['wolfTime', 'Werewolves', 15, 15, 300]] as const).map(([k, l, by, lo, hi]) => (
                <div key={k}><span>{l}</span><div className="stepper"><button type="button" aria-label={`Less time: ${l}`} disabled={s.options[k] <= lo} onClick={() => opt(k, s.options[k] - by)}>−</button><strong>{clock(s.options[k])}</strong><button type="button" aria-label={`More time: ${l}`} disabled={s.options[k] >= hi} onClick={() => opt(k, s.options[k] + by)}>+</button></div></div>))}
            </div>
            {stop && <p className="note stop">{warn.find(w => w.stop)!.text} Fix this under Roles.</p>}
            {names.map(w => <p key={w.text} className="note stop">{w.text}</p>)}
            <button type="button" className="go" disabled={stop || overdealt || blank || names.some(w => w.stop)} onClick={start}>{phones ? 'Open the room' : s.assign === 'show' ? 'Deal and show roles' : 'Begin night one'}</button>
          </section>
        </main>
      )}

      {editing && (
        <Dialog title={editing.name} onClose={() => setEdit(null)}>
          {tab === 0 ? <>
            <label htmlFor="nm">Name</label><input id="nm" maxLength={14} value={editing.name} onChange={e => patch(editing.id, { name: e.target.value })} onKeyDown={e => e.key === 'Enter' && setEdit(null)} />
            <div className="swatches" role="group" aria-label="Color">{COLORS.map((c, i) => <button key={c} type="button" aria-label={`Color ${i + 1}`} aria-pressed={editing.color === c} style={{ background: c }} onClick={() => patch(editing.id, { color: c })} />)}</div>
            <div className="line"><button type="button" disabled={n <= 5} onClick={() => { setSeats(s.seats.filter(x => x.id !== editing.id)); setEdit(null); }}>Remove player</button><button type="button" className="go" onClick={() => setEdit(null)}>Done</button></div>
          </> : <div className="chooser">{ROLE_IDS.filter(r => left(r) > 0 || editing.role === r).map(r => <button key={r} type="button" aria-pressed={editing.role === r} onClick={() => { patch(editing.id, { role: editing.role === r ? null : r }); setEdit(null); }}><Character role={r} />{ROLES[r].name}</button>)}</div>}
        </Dialog>
      )}
      {book && <RoleBook onClose={() => setBook(false)} />}
    </div>
  );
}

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function Balance({ value }: { value: number }) {
  const at = Math.max(-12, Math.min(12, value));
  return <div className="balance"><p>Balance <strong>{signed(value)}</strong> {Math.abs(value) <= 3 ? '(fair)' : value > 0 ? '(helps the village)' : '(helps the wolves)'}</p><div aria-hidden="true"><i style={{ left: `${50 + at / 24 * 100}%` }} /></div></div>;
}

export function Pick<T extends string>({ label, value, options, onChange, hint }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void; hint?: string }) {
  return <fieldset className="pick"><legend>{label}</legend><div>{options.map(([v, t]) => <button key={v} type="button" aria-pressed={v === value} className={v === value ? 'now' : ''} onClick={() => onChange(v)}>{t}</button>)}</div>{hint && <small>{hint}</small>}</fieldset>;
}
const Toggle = ({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) => <label className="toggle"><input type="checkbox" checked={on} onChange={e => onChange(e.target.checked)} /><span>{label}</span></label>;

function Villages({ list, current, onLoad, onChange }: { list: Village[]; current: SetupState; onLoad: (v: Village) => void; onChange: (v: Village[]) => void }) {
  const [name, setName] = useState('');
  return (
    <section className="villages">
      <h2>Saved villages</h2>
      {list.length ? <ul>{list.map(v => <li key={v.name}><button type="button" onClick={() => onLoad(v)}><strong>{v.name}</strong> {v.setup.seats.length} players</button><button type="button" aria-label={`Delete ${v.name}`} onClick={() => onChange(list.filter(x => x !== v))}>Delete</button></li>)}</ul> : <p>Save this group to reuse its names, seats, roles and rules next time.</p>}
      <form className="line" onSubmit={e => { e.preventDefault(); const t = name.trim(); if (!t) return; onChange([...list.filter(v => v.name !== t), { name: t, setup: current }]); setName(''); }}>
        <input id="vname" aria-label="Village name" placeholder="Friday group" maxLength={24} value={name} onChange={e => setName(e.target.value)} /><button>Save village</button>
      </form>
    </section>
  );
}
