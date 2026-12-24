import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ROLES, ROLE_IDS, type RoleId } from '../engine/roles';
import { accuseBlocked, answer, blocked, byId, dying, forcedVote, isWolf, range, seerActor, shotBlocked, step, tally, voters, type Action, type Game } from '../engine/game';
import { ENDING, announce, nightfall, script, sunrise } from '../engine/script';
import { Character, Html, MARKS, Scene, Stage, useTall, type Mark, type SeatView } from './Stage';
import { Dialog } from './Dialog';
import { RoleBook } from './RoleBook';
import { clock } from './Setup';
import { useTimer, type Timer } from './useTimer';
import { setSound, sound, soundOn } from './sound';
import type { Layout } from './store';

interface Props { game: Game; moves: number; layout: Layout; act: (a: Action) => string | null; undo: () => void; quit: () => void }
type Part = 'target' | 'by' | 'second';
const PARTS: Part[] = ['by', 'target', 'second'];

export function Play({ game: g, moves, layout, act, undo, quit }: Props) {
  const s = step(g);
  const [picked, setPicked] = useState<string[]>([]);
  const [heal, setHeal] = useState(false);
  const [healAt, setHealAt] = useState(0);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [msg, setMsg] = useState<{ text: string; force?: Action } | null>(null);
  const [open, setOpen] = useState<'players' | 'book' | 'quit' | null>(null);
  const [cover, setCover] = useState(false);
  const [snd, setSnd] = useState(soundOn());
  const card = useRef<HTMLDivElement>(null);

  // Every action starts the next step with a clean slate.
  const seen = useRef(moves);
  if (seen.current !== moves) { seen.current = moves; setPicked([]); setHeal(false); setHealAt(0); setCounts({}); setMsg(null); }
  useEffect(() => { card.current?.focus({ preventScroll: true }); }, [moves]);
  useEffect(() => {
    let lock: WakeLockSentinel | undefined, dead = false;
    const get = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then(l => { if (dead) void l.release(); else lock = l; }).catch(() => {}); };
    get(); document.addEventListener('visibilitychange', get);
    return () => { dead = true; void lock?.release(); document.removeEventListener('visibilitychange', get); };
  }, []);

  const o = g.config.options, hunter = g.hunters[0] as string | undefined, wolves = s?.role === 'pack' && s.kind === 'pick';
  const [tk, secs] = wolves ? [`w${g.night}`, o.wolfTime] : g.phase === 'day' ? (g.accused ? [`a${moves}`, o.defenceTime] : [`d${g.night}`, o.dayTime]) : ['', 0];
  // A failed vote should not refill the discussion clock, so the day keeps its own.
  const day = useTimer(`d${g.night}`, o.dayTime, false, () => { if (g.phase === 'day' && !g.accused) sound('bell'); });
  const short = useTimer(tk.startsWith('d') ? '' : tk, tk.startsWith('d') ? 0 : secs, true, () => { if (g.phase === 'day') sound('bell'); });
  const timer = g.phase === 'day' && !g.accused ? day : short;
  const inTalk = g.phase === 'day' && !g.accused;
  useEffect(() => { if (inTalk ? !day.running && day.left === o.dayTime : day.running) day.toggle(); /* the clock runs only while people talk */ }, [inTalk, g.night]); // eslint-disable-line

  const go = (a: Action) => {
    const was = g.phase, why = act(a);
    if (why) { const f = { ...a, force: true } as Action; setMsg({ text: why, force: a.t === 'pick' || a.t === 'witch' || a.t === 'hunter' || a.t === 'accuse' ? f : undefined }); return; }
    if (a.t === 'sleep' || (a.t === 'continue' && was === 'dusk' && !g.result)) sound('howl');
    else if (a.t === 'continue' && g.result) sound('cheer');
    else if (was === 'night' && g.at === g.steps.length - 1) sound('rooster');
    else if (a.t === 'accuse') sound('bell');
  };

  const part = PARTS[picked.length];
  const reason = (id: string): string | null => {
    if (hunter) return shotBlocked(g, id);
    if (g.phase === 'night') return s?.kind === 'pick' || s?.kind === 'identify' ? blocked(g, id) : s?.kind === 'witch' && !g.poisonUsed ? blocked(g, id) : null;
    if (g.phase !== 'day') return null;
    if (g.accused) { const p = byId(g, id), f = forcedVote(p); return !voters(g).includes(p) ? `${p.name} can’t vote today.` : f === null ? null : `${p.name} is the ${ROLES[p.role!].name} and must always vote to ${f ? 'execute' : 'spare'}.`; }
    if (o.vote === 'pointing') return accuseBlocked(g, id, 'target');
    return part ? accuseBlocked(g, id, part, { by: picked[0], target: picked[1] }) : null;
  };

  const choosing = !!hunter || s?.kind === 'pick' || s?.kind === 'identify' || (s?.kind === 'witch' && !g.poisonUsed) || g.phase === 'day';
  const tap = (id: string) => {
    if (!choosing || g.phase === 'over') return;
    if (picked.includes(id)) { setMsg(null); return setPicked(g.phase === 'day' && !g.accused ? picked.slice(0, picked.indexOf(id)) : picked.filter(x => x !== id)); }
    const why = reason(id);
    if (why) return setMsg({ text: why, force: s?.kind === 'pick' && range(g).max === 1 ? { t: 'pick', ids: [id], force: true } : undefined });
    setMsg(null);
    if (g.phase === 'day' && o.vote === 'pointing') return setCounts({ ...counts, [id]: (counts[id] ?? 0) + 1 });
    if (g.phase === 'day' && !g.accused) return part && setPicked([...picked, id]);
    if (g.phase === 'day') return setPicked([...picked, id]);
    const next = [...picked, id], max = hunter || s?.kind === 'witch' ? 1 : range(g, next).max;
    setPicked(next.length > max ? (max === 1 ? [id] : next.slice(-max)) : next);
  };

  // ---------- What each seat shows ----------
  const awake = (p: Game['players'][number]) => {
    if (g.phase !== 'night') return p.id !== g.exiled;
    if (!s || s.kind === 'fake' || s.kind === 'note') return false;
    if (s.role === 'pack' || (s.kind === 'identify' && (s.role === 'cub' || s.role === 'lonewolf'))) return isWolf(p) && p.id !== g.tonight.turned;
    if (s.role === 'lovers') return g.lovers.includes(p.id);
    if (s.role === 'seer') return seerActor(g)?.id === p.id;
    return p.role === s.role;
  };
  const marks = (id: string): Mark[] => {
    const t = g.tonight, out: Mark[] = [], p = byId(g, id);
    if (g.accused) out.push(forcedVote(p) ?? picked.includes(id) ? 'yes' : 'no');
    if (g.accused && !voters(g).includes(p)) out.pop();
    if (g.accused?.target === id || (g.phase === 'day' && !g.accused && o.vote === 'thumbs' && picked[1] === id)) out.push('accused');
    if (g.phase === 'night' && t.victims.includes(id) && t.turned !== id) out.push('victim');
    if (g.phase === 'night' && t.protect === id) out.push('shield');
    if (t.heal === id && g.phase === 'night') out.push('heal');
    if (t.poison === id && g.phase === 'night') out.push('poison');
    if (g.silenced === id || (g.phase === 'night' && t.silence === id)) out.push('mute');
    if (g.exiled === id || (g.phase === 'night' && t.exile === id)) out.push('away');
    if (p.alive && g.wound?.id === id) out.push('wound');
    if (p.turned) out.push('wolf');
    if (g.lovers.includes(id)) out.push('love');
    if (g.cult.length > 1 && g.cult.includes(id)) out.push('cult');
    return out;
  };
  const views: SeatView[] = g.players.map(p => ({
    id: p.id, name: p.name, color: p.color, role: p.role, mood: !p.alive ? 'ghost' : awake(p) ? 'awake' : 'asleep',
    label: `${p.name}, ${p.role ? ROLES[p.role].name : 'card unknown'}${p.alive ? '' : ', out of the game'}`,
    marks: marks(p.id), on: picked.includes(p.id) && !g.accused, dim: p.alive && !awake(p) && choosing && !picked.includes(p.id) && !!reason(p.id) && !g.accused || (g.phase === 'day' && !g.accused && p.alive && !picked.includes(p.id) && !!reason(p.id)), away: g.exiled === p.id, count: counts[p.id],
  }));

  // ---------- The card ----------
  const nm = (id: string) => byId(g, id).name;
  let body: ReactNode;
  if (g.phase === 'over' && g.result) body = <Ending g={g} onNew={() => setOpen('quit')} />;
  else if (s) {
    const c = script(g, s), told = picked[0] ? answer(g, picked[0]) : null, { min, max } = range(g, picked), doomed = s.kind === 'witch' ? dying(g) : [];
    const ready = s.kind === 'identify' || s.kind === 'pick' ? picked.length >= Math.max(min, 1) && picked.length <= max : true;
    const text = picked.map(nm).join(' and ');
    const fire = () => go(s.kind === 'identify' ? { t: 'identify', ids: picked } : s.kind === 'pick' ? { t: 'pick', ids: picked } : s.kind === 'witch' ? { t: 'witch', heal: heal ? doomed[healAt] : undefined, poison: picked[0] } : { t: 'next' });
    body = <>
      {g.at === 0 && <Say>{nightfall(g)}</Say>}
      <h2>{c.title}</h2>
      <Say>{c.say}</Say>
      {s.kind === 'witch' ? <>
        <WitchHeal names={doomed.map(nm)} used={g.healUsed} on={heal} at={healAt} setOn={setHeal} setAt={setHealAt} />
        <p className="note">{g.poisonUsed ? 'The deadly potion is used up.' : picked[0] ? <>Poison <strong>{text}</strong> tonight. Tap again to cancel.</> : 'To use the deadly potion, tap a player.'}</p>
      </> : <p className={`note${told ? told.yes ? ' yes' : ' no' : ''}`} aria-live="polite">{told ? told.text : c.note}</p>}
      {wolves && <Clock timer={timer} total={o.wolfTime} done="Time’s up. You may call off the hunt." />}
      {s.kind === 'fake' && <span className="wait" key={moves} aria-hidden="true"><i /></span>}
      {msg && <Broken msg={msg} go={go} />}
      <div className="btns">
        {s.kind === 'pick' && min === 0 && !picked.length && <button type="button" onClick={() => go({ t: 'pick', ids: [] })}>{s.role === 'pack' ? 'No victim' : 'Not tonight'}</button>}
        <button type="button" className="go" disabled={!ready} onClick={fire}>{s.kind === 'pick' || s.kind === 'identify' ? (picked.length ? `Confirm ${text}` : max > 1 ? `Choose ${max} players` : 'Choose a player') : s.kind === 'witch' && !heal && !picked[0] ? 'No potion tonight' : g.at === g.steps.length - 1 ? 'Finish the night' : 'Next'}</button>
      </div>
      {c.then && <p className="then">Then say: “{c.then}”</p>}
    </>;
  } else if (hunter) body = <>
    <h2>{nm(hunter)} is the Hunter</h2>
    {g.phase === 'dawn' && <Say>{sunrise(g)} {announce(g).join(' ')}</Say>}
    <Say>{nm(hunter)}, you may take one player with you. Point now.</Say>
    <p className="note">{picked[0] ? `${nm(picked[0])} will be shot.` : 'Tap the Hunter’s target. No discussion allowed.'}</p>
    {msg && <Broken msg={msg} go={go} />}
    <div className="btns"><button type="button" onClick={() => go({ t: 'hunter' })}>Hold fire</button><button type="button" className="go" disabled={!picked[0]} onClick={() => go({ t: 'hunter', id: picked[0] })}>{picked[0] ? `Shoot ${nm(picked[0])}` : 'Choose a target'}</button></div>
  </>;
  else if (g.phase === 'dawn' || g.phase === 'dusk') {
    const dawn = g.phase === 'dawn', from = g.log.findLastIndex(l => l.time !== (dawn ? 'night' : 'day') || l.n !== g.night), why = g.log.slice(from + 1);
    body = <>
      <h2>{dawn ? `Dawn of day ${g.night}` : g.news.length || g.princeSaved ? 'The village has spoken' : 'Evening'}</h2>
      {dawn && <Say>{sunrise(g)}</Say>}
      {announce(g).map(x => <Say key={x}>{x}</Say>)}
      <details className="note"><summary>What happened (private)</summary><ul>{why.map((l, i) => <li key={i}>{l.text}</li>)}</ul></details>
      {g.parity ? <><p className="note yes">The werewolves now equal or outnumber everyone else. You can call the game for them, or play on.</p>
        <div className="btns"><button type="button" onClick={() => go({ t: 'parity', end: false })}>Play on</button><button type="button" className="go" onClick={() => go({ t: 'parity', end: true })}>Werewolves win</button></div></>
        : <div className="btns"><button type="button" className="go" onClick={() => go({ t: 'continue' })}>{g.result ? 'See who won' : dawn ? 'Start the day' : 'Night falls'}</button></div>}
    </>;
  } else if (g.accused) {
    const r = tally(g, picked), t = nm(g.accused.target), mayor = voters(g).find(p => p.role === 'mayor');
    body = <>
      <h2>{t} stands accused</h2>
      <Say>{t}, defend yourself.</Say>
      <Clock timer={timer} total={o.defenceTime} done="Time to vote." />
      <Say>On three, raise your hand to execute {t}. One, two, three!</Say>
      <div className="votes"><strong>{r.votes}</strong><span>to execute. Needs {r.needed} of {r.total}.</span></div>
      <p className="note">Tap everyone with a hand up. No hand means spare.{mayor ? ` ${mayor.name} is the Mayor and counts twice.` : ''}</p>
      {msg && <Broken msg={msg} go={go} />}
      <div className="btns"><button type="button" className="go" onClick={() => go({ t: 'vote', yes: picked })}>{r.votes >= r.needed ? `Execute ${t}` : `Spare ${t}`}</button></div>
    </>;
  } else {
    const point = o.vote === 'pointing', total = Object.values(counts).reduce((a, b) => a + b, 0), max = tally(g, []).total;
    body = <>
      <h2>Day {g.night}</h2>
      <Clock timer={timer} total={o.dayTime} done="The sun is setting. Time to decide." big />
      {(g.silenced || g.exiled) && <p className="note">{[g.silenced && `${nm(g.silenced)} may not speak.`, g.exiled && `${nm(g.exiled)} is away and can’t vote or be chosen.`].filter(Boolean).join(' ')}</p>}
      {point ? <><Say>One, two, three, point!</Say><p className="note">Tap a player once for every finger pointing at them. {total} of {max} counted.{voters(g).some(p => p.role === 'mayor') ? ' Count the Mayor’s finger twice.' : ''}</p></>
        : <ol className="accuse">{[['', 'Tap whoever is accusing'], ['accuses', 'tap the accused'], ['seconded by', 'tap who agrees']].map(([l, ask], i) => <li key={ask} className={picked.length === i ? 'now' : ''}>{l && <span>{l}</span>}<strong>{picked[i] ? nm(picked[i]) : picked.length === i ? ask : '…'}</strong></li>)}</ol>}
      {msg && <Broken msg={msg} go={go} />}
      <div className="btns">
        {!picked.length && !total && <button type="button" onClick={() => go({ t: 'sleep' })}>Nobody today, night falls</button>}
        {point && !!total && <button type="button" onClick={() => setCounts({})}>Recount</button>}
        {point ? <button type="button" className="go" disabled={!total} onClick={() => go({ t: 'point', tally: counts })}>Execute the top choice</button>
          : <button type="button" className="go" disabled={picked.length < 3} onClick={() => go({ t: 'accuse', by: picked[0], target: picked[1], second: picked[2] })}>Begin the trial</button>}
      </div>
    </>;
  }

  const dark = g.phase === 'night' || g.phase === 'over' && g.result?.side !== 'village';
  return (
    <div className={`play ${dark ? 'night' : g.phase === 'dusk' ? 'day dusk' : g.phase === 'dawn' ? 'day dawn' : 'day'}`}>
      <header className="top">
        <h1>{g.phase === 'over' ? 'The end' : g.phase === 'night' ? `Night ${g.night}` : `Day ${g.night}`}</h1>
        {s && <ol className="steps" aria-label="Night order">{g.steps.map((x, i) => <li key={i} className={i < g.at ? 'done' : i === g.at ? 'now' : ''} aria-current={i === g.at ? 'step' : undefined} ref={i === g.at ? scrollTo : undefined}>{x.kind === 'identify' ? `Find ${ROLES[x.role as RoleId].name}` : x.role === 'pack' ? 'Werewolves' : x.role === 'lovers' ? 'Lovers' : ROLES[x.role].name}</li>)}</ol>}
        <div className="tools">
          <button type="button" disabled={!moves} onClick={undo}>Undo</button>
          <button type="button" onClick={() => setOpen('players')}>Players</button>
          <button type="button" onClick={() => setOpen('book')}>Roles</button>
          <button type="button" aria-pressed={snd} onClick={() => { setSound(!snd); setSnd(!snd); }}>{snd ? 'Sound on' : 'Sound off'}</button>
          <button type="button" onClick={() => setOpen('quit')}>New game</button>
          <button type="button" className="hide" onClick={() => setCover(true)}>Hide screen</button>
        </div>
      </header>
      <main className="cols">
        <Stage seats={views} night={dark} layout={layout} onTap={choosing ? tap : undefined} />
        <div className="card" ref={card} tabIndex={-1}>{body}</div>
      </main>
      {open === 'players' && <Players g={g} act={act} onClose={() => setOpen(null)} />}
      {open === 'book' && <RoleBook onClose={() => setOpen(null)} />}
      {open === 'quit' && <Dialog title="Start a new game?" onClose={() => setOpen(null)}><p>This game will be cleared. Your players, roles and rules are kept.</p><div className="btns"><button type="button" onClick={() => setOpen(null)}>Keep playing</button><button type="button" className="go" onClick={quit}>New game</button></div></Dialog>}
      {cover && <Cover night={dark} timer={g.phase === 'day' ? timer : null} title={g.phase === 'night' ? 'The village is sleeping' : `Day ${g.night}`} onOpen={() => setCover(false)} />}
    </div>
  );
}

const scrollTo = (el: HTMLElement | null) => { const p = el?.parentElement; if (el && p) p.scrollLeft = el.offsetLeft - p.clientWidth / 2 + el.clientWidth / 2; };
const Say = ({ children }: { children: ReactNode }) => <p className="say">“{children}”</p>;
const Broken = ({ msg, go }: { msg: { text: string; force?: Action }; go: (a: Action) => void }) => (
  <div className="note stop" role="alert"><p>{msg.text}</p>{msg.force && <button type="button" onClick={() => go(msg.force!)}>Allow it anyway</button>}</div>
);

function WitchHeal({ names, used, on, at, setOn, setAt }: { names: string[]; used: boolean; on: boolean; at: number; setOn: (v: boolean) => void; setAt: (n: number) => void }) {
  if (!names.length) return <p className="note">Nobody is dying tonight, so there is nobody to heal.</p>;
  return <div className="note"><p>Dying tonight: <strong>{names.join(', ')}</strong>.{used ? ' The healing potion is used up.' : ''}</p>
    {!used && <div className="line">{names.map((n, i) => <button key={n + i} type="button" aria-pressed={on && at === i} className={on && at === i ? 'now' : ''} onClick={() => { setOn(!(on && at === i)); setAt(i); }}>Heal {n}</button>)}</div>}</div>;
}

function Clock({ timer, total, done, big }: { timer: Timer; total: number; done: string; big?: boolean }) {
  return (
    <div className={`clock${big ? ' big' : ''}${timer.left <= 10 ? ' low' : ''}`}>
      <strong role="timer">{clock(timer.left)}</strong>
      <span aria-hidden="true"><i style={{ width: `${Math.min(100, timer.left / total * 100)}%` }} /></span>
      <div><button type="button" disabled={!timer.left} onClick={timer.toggle}>{timer.running ? 'Pause' : 'Start'}</button><button type="button" onClick={() => timer.add(big ? 60 : 15)}>{big ? '+1 min' : '+15 sec'}</button></div>
      {!timer.left && <p role="status">{done}</p>}
    </div>
  );
}

function Players({ g, act, onClose }: { g: Game; act: (a: Action) => string | null; onClose: () => void }) {
  const [who, setWho] = useState<string | null>(null), [err, setErr] = useState<string | null>(null);
  const can = g.phase !== 'night' && g.phase !== 'over';
  const fix = (a: Action) => setErr(act(a));
  return (
    <Dialog title="Players" onClose={onClose}>
      <ul className="people">{g.players.map(p => { const mine = g.log.filter(l => l.ids.includes(p.id)), on = who === p.id; return (
        <li key={p.id}>
          <button type="button" className="row" aria-expanded={on} onClick={() => { setErr(null); setWho(on ? null : p.id); }}><Character role={p.role} mood={p.alive ? 'awake' : 'ghost'} color={p.color} /><span><strong>{p.name}</strong>{p.role ? ROLES[p.role].name : 'Card unknown'}{p.turned ? ', now a werewolf' : ''}{p.alive ? '' : ', out'}</span>
            <span className="tags">{g.lovers.includes(p.id) && <Html svg={MARKS.love.svg} />}{g.cult.includes(p.id) && <Html svg={MARKS.cult.svg} />}{p.turned && <Html svg={MARKS.wolf.svg} />}{g.wound?.id === p.id && <Html svg={MARKS.wound.svg} />}</span></button>
          {on && <div className="more">
            {p.role && <p>{ROLES[p.role].ability}</p>}
            <h3>What has happened</h3>
            {mine.length ? <ul>{mine.map((l, i) => <li key={i}>{l.time === 'night' ? 'Night' : 'Day'} {l.n}: {l.text}</li>)}</ul> : <p>Nothing yet.</p>}
            <h3>Fix a mistake</h3>
            {can ? <div className="line"><button type="button" onClick={() => fix({ t: 'fix', id: p.id, op: p.alive ? 'kill' : 'revive' })}>{p.alive ? 'Take out of the game' : 'Bring back'}</button>
              <select id={`role-${p.id}`} aria-label={`Change card for ${p.name}`} value={p.role ?? ''} onChange={e => fix({ t: 'fix', id: p.id, op: 'role', role: e.target.value as RoleId })}>{ROLE_IDS.map(r => <option key={r} value={r}>{ROLES[r].name}</option>)}</select></div>
              : <p>{g.phase === 'over' ? 'The game is over.' : 'Use Undo at night. Other fixes open up at dawn.'}</p>}
            {err && <p className="note stop">{err}</p>}
          </div>}
        </li>); })}</ul>
    </Dialog>
  );
}

function Ending({ g, onNew }: { g: Game; onNew: () => void }) {
  const e = ENDING[g.result!.side], win = g.result!.winners.map(i => byId(g, i)), [copied, setCopied] = useState('');
  const chapters: { title: string; lines: string[] }[] = [];
  g.log.forEach(l => { const title = `${l.time === 'night' ? 'Night' : 'Day'} ${l.n}`; if (chapters.at(-1)?.title !== title) chapters.push({ title, lines: [] }); chapters.at(-1)!.lines.push(l.text); });
  const copy = () => navigator.clipboard.writeText([e.title, e.text, ...chapters.flatMap(c => ['', c.title, ...c.lines])].join('\n')).then(() => setCopied('Copied'), () => setCopied('Couldn’t copy'));
  return <>
    <h2>{e.title}</h2><Say>{e.text}</Say>
    <ul className="winners">{win.map(p => <li key={p.id}><Character role={p.role} mood={p.alive ? 'awake' : 'ghost'} color={p.color} />{p.name}</li>)}</ul>
    <div className="recap"><h3>The story</h3>{chapters.map(c => <section key={c.title}><h4>{c.title}</h4>{c.lines.map((l, i) => <p key={i}>{l}</p>)}</section>)}</div>
    <div className="btns"><button type="button" onClick={copy}>{copied || 'Copy the story'}</button><button type="button" className="go" onClick={onNew}>New game</button></div>
  </>;
}

/** Safe to show the players: no names, roles or marks. */
function Cover({ night, timer, title, onOpen }: { night: boolean; timer: Timer | null; title: string; onOpen: () => void }) {
  const hold = useRef<ReturnType<typeof setTimeout>>(undefined), [held, setHeld] = useState(false), ref = useRef<HTMLDialogElement>(null), tall = useTall();
  useEffect(() => { ref.current?.showModal(); return () => clearTimeout(hold.current); }, []);
  const down = () => { clearTimeout(hold.current); setHeld(true); hold.current = setTimeout(onOpen, 800); };
  const up = () => { clearTimeout(hold.current); setHeld(false); };
  return (
    <dialog ref={ref} className={`cover ${night ? 'night' : 'day'}`} aria-label={title} onCancel={e => e.preventDefault()}>
      <Scene night={night} tall={tall} />
      <h1>{title}</h1>
      {timer && <strong className={`huge${timer.left <= 10 ? ' low' : ''}`} role="timer">{clock(timer.left)}</strong>}
      <button type="button" className={held ? 'held' : ''} onPointerDown={down} onPointerUp={up} onPointerLeave={up} onPointerCancel={up} onContextMenu={e => e.preventDefault()}
        onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) down(); }} onKeyUp={up}>Narrator: hold to open</button>
    </dialog>
  );
}
