import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ROLES, ROLE_IDS, type RoleId } from '../engine/roles';
import { cheering, accuseBlocked, answer, blocked, byId, dying, forcedVote, range, shotBlocked, step, tally, voters, type Action, type Game } from '../engine/game';
import { ENDING, announce, nightfall, phoneNightfall, phoneScript, phoneSunrise, script, sunrise } from '../engine/script';
import { Character, Html, MARKS, Scene, Stage, useTall, type Mark, type SeatView } from './Stage';
import { Dialog } from './Dialog';
import { RoleBook } from './RoleBook';
import { clock } from './Setup';
import { useTimer, type Timer } from './useTimer';
import { awake, maskedView, seatView, statusMarks } from './seats';
import { CopyStory, Story } from './Story';
import { chapters } from '../engine/history';
import { setSound, sound, soundOn } from './sound';
import { useStored, type Layout } from './store';
import { room, useRoom } from './room';
import { PhoneBar, PhonesDialog } from './PhoneBar';
import { status, suggest, table } from '../engine/phone';
import { countVotes, tapVote, type Overrides } from './votes';

export type Kept = 'saving' | 'saved' | 'later' | 'shared' | 'failed';
interface Props { /** The game's actions, when players have phones. */ phones: Action[] | null; kept: Kept; onWatch: () => void; game: Game; moves: number; layout: Layout; act: (a: Action) => string | null; undo: () => void; quit: () => void }
type Part = 'target' | 'by' | 'second';
const PARTS: Part[] = ['by', 'target', 'second'];

export function Play({ phones, kept, onWatch, game: now, moves, layout, act, undo, quit }: Props) {
  // With phones, the game shown here stays on a role until the narrator has read its closing line.
  const link = useRoom(), ph = phones ? link.play : null, t = useMemo(() => (phones ? table(now.config, phones, link.play) : null), [phones, now, link.play]);
  const g = t?.seen ?? now, s = step(g), paused = !!ph?.paused, every = ph?.night === 'everyone';
  const sug = t && ph ? suggest(t, ph, Object.keys(link.claims)) : null;
  // What the narrator has tapped. Phones add to this; the narrator's own taps win.
  const [own, setPicked] = useState<string[]>([]), [mine, setMine] = useState(false);
  const [ownHeal, setHeal] = useState(false);
  const [ownHealAt, setHealAt] = useState(0);
  const [ownCounts, setCounts] = useState<Record<string, number>>({});
  const [msg, setMsg] = useState<{ text: string; force?: Action; /** Gives nothing away, so it may show while roles are hidden. */ safe?: boolean } | null>(null), [over, setOver] = useState<Overrides>({});
  const [open, setOpen] = useState<'players' | 'book' | 'quit' | 'phones' | null>(null);
  const [cover, setCover] = useState(false);
  const [snd, setSnd] = useState(soundOn());
  // Stays on through a refresh, so reloading the page never shows roles by surprise.
  const [hide, setHide] = useStored<boolean | null>('mk-hide', () => null), masked = !!hide && g.phase !== 'over';
  const quiet = !!ph && masked, offer = !mine && !paused ? sug?.action ?? null : null, votes = sug?.action?.t === 'vote' ? sug.action.yes : null;
  const merged = votes ? countVotes(g.players.map(p => p.id), votes, over) : own;
  const tallied = { ...ownCounts };
  if (sug?.action?.t === 'point') for (const [id, n] of Object.entries(sug.action.tally)) tallied[id] = (tallied[id] ?? 0) + n;
  // With roles hidden, players may be looking, so nothing that came from a phone is drawn.
  const picked = votes ? quiet ? Object.keys(over).filter(id => over[id]) : merged : quiet ? own : offer?.t === 'pick' ? offer.ids : offer?.t === 'witch' ? (offer.poison ? [offer.poison] : []) : offer?.t === 'hunter' ? (offer.id ? [offer.id] : []) : own;
  const counts = quiet ? ownCounts : tallied;
  const [joy, setJoy] = useState<{ ids: string[]; at: number } | null>(null);
  useEffect(() => { if (!joy) return; const t = setTimeout(() => setJoy(null), 2800); return () => clearTimeout(t); }, [joy]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key.toLowerCase() !== 'h' || e.repeat || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return; setHide(h => (h ? null : true)); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [setHide]);
  const card = useRef<HTMLDivElement>(null);

  // Every action starts the next step with a clean slate.
  const seen = useRef(moves);
  if (seen.current !== moves) { seen.current = moves; setPicked([]); setOver({}); setMine(false); setHeal(false); setHealAt(0); setCounts({}); setMsg(null); }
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

  const doomedNow = s?.kind === 'witch' ? dying(g) : [];
  const heal = offer?.t === 'witch' && !quiet ? !!offer.heal : ownHeal, healAt = offer?.t === 'witch' && !quiet && offer.heal ? Math.max(0, doomedNow.indexOf(offer.heal)) : ownHealAt;
  /** Starts from what the phones chose, so the narrator can change part of it. */
  const takeOver = () => { if (mine || votes || g.phase === 'day') return; setMine(true); setPicked(picked); setHeal(heal); setHealAt(healAt); };
  const go = (a: Action) => {
    const was = g.phase, cheer = cheering(g, a), before = ph;
    // The pause and the new game reach the phones together. An open vote ends with whatever the narrator does next.
    if (ph) room.setPlay(p => ({ ...p, paused: !!s, voting: false, tie: false }), true);
    const why = act(a);
    const tie = a.t === 'point' && /tie/.test(why ?? '');
    // After a tie everyone votes again, including anyone the narrator tapped for.
    if (why && before) { room.setPlay(p => (tie ? { ...before, tie, choices: {}, round: p.round + 1 } : before)); if (tie) setCounts({}); }
    if (why) { const f = { ...a, force: true } as Action; setMsg({ text: why, force: a.t === 'pick' || a.t === 'witch' || a.t === 'hunter' || a.t === 'accuse' ? f : undefined, safe: a.t === 'point' }); return; }
    if (cheer.length) setJoy({ ids: cheer, at: moves + 1 });
    if (a.t === 'sleep' || (a.t === 'continue' && was === 'dusk' && !g.result)) sound('howl');
    else if (a.t === 'continue' && g.result) sound('cheer');
    else if (was === 'night' && g.at === g.steps.length - 1 && !ph) sound('rooster');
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

  /** A fix can end a vote, so phones stop asking. */
  const fix = (a: Action) => { const before = ph; if (ph) room.setPlay(p => ({ ...p, voting: false }), true); const why = act(a); if (why && before) room.setPlay(() => before); return why; };
  const move = () => { room.setPlay(p => ({ ...p, paused: false })); if (now.phase !== 'night') sound('rooster'); };
  const back = () => { setJoy(null); if (ph) room.setPlay(p => ({ ...p, paused: false, voting: false, choices: {}, round: p.round + 1 }), true); undo(); };
  const choosing = !paused && (!!hunter || s?.kind === 'pick' || s?.kind === 'identify' || (s?.kind === 'witch' && !g.poisonUsed) || (g.phase === 'day' && !(ph && g.accused && !ph.voting)));
  const tap = (id: string) => {
    if (!choosing || g.phase === 'over') return;
    if (votes && g.accused) { const why = reason(id); setMsg(why ? { text: why } : null); if (!why) setOver(tapVote(over, votes, id, quiet)); return; }
    // While hidden, taking back a stray tap brings back the phone's choice.
    if (quiet && mine && own.length === 1 && own[0] === id && !ownHeal) { setMine(false); setMsg(null); return setPicked([]); }
    if (picked.includes(id)) { takeOver(); setMsg(null); return setPicked(g.phase === 'day' && !g.accused ? picked.slice(0, picked.indexOf(id)) : picked.filter(x => x !== id)); }
    const why = reason(id);
    if (why) return setMsg({ text: why, force: s?.kind === 'pick' && range(g).max === 1 ? { t: 'pick', ids: [id], force: true } : undefined });
    takeOver();
    setMsg(null);
    if (g.phase === 'day' && o.vote === 'pointing') return setCounts({ ...ownCounts, [id]: (ownCounts[id] ?? 0) + 1 });
    if (g.phase === 'day' && !g.accused) return part && setPicked([...picked, id]);
    if (g.phase === 'day') return setPicked([...picked, id]);
    const next = [...picked, id], max = hunter || s?.kind === 'witch' ? 1 : range(g, next).max;
    setPicked(next.length > max ? (max === 1 ? [id] : next.slice(-max)) : next);
  };

  // ---------- What each seat shows ----------
  const marks = (id: string): Mark[] => {
    const p = byId(g, id), out = masked ? maskedView(g, p).marks! : statusMarks(g, id);
    if (g.accused && voters(g).includes(p) && (!ph || (ph.voting && (!quiet || picked.includes(id))))) out.unshift((masked ? null : forcedVote(p)) ?? picked.includes(id) ? 'yes' : 'no');
    if (g.phase === 'day' && !g.accused && o.vote === 'thumbs' && picked[1] === id) out.unshift('accused');
    return out;
  };
  // With roles hidden, only a cheer the whole village is in on may show.
  const cheerSafe = !masked || (g.phase === 'dusk' && o.reveal !== 'none');
  const views: SeatView[] = g.players.map(p => ({
    ...(masked ? maskedView(g, p) : seatView(g, p, s)), jump: joy?.at === moves && joy.ids.includes(p.id) && cheerSafe,
    marks: marks(p.id), on: picked.includes(p.id) && !g.accused, phone: ph ? link.online.includes(p.id) : undefined, dim: !masked && (p.alive && !awake(g, p, s) && choosing && !picked.includes(p.id) && !!reason(p.id) && !g.accused || (g.phase === 'day' && !g.accused && p.alive && !picked.includes(p.id) && !!reason(p.id))), count: counts[p.id],
  }));

  // ---------- The card ----------
  const openVote = () => room.setPlay(p => ({ ...p, voting: true, tie: false, choices: {}, round: p.round + 1 }));
  const nm = (id: string) => byId(g, id).name;
  let body: ReactNode;
  if (g.phase === 'over' && g.result) body = <Ending g={g} kept={kept} onWatch={onWatch} onNew={() => setOpen('quit')} />;
  else if (s) {
    const c = ph ? phoneScript(g, s, ph.night) : script(g, s), told = picked[0] ? answer(g, picked[0]) : null, { min, max } = range(g, picked), doomed = s.kind === 'witch' ? dying(g) : [];
    const full = s.kind === 'identify' || s.kind === 'pick' ? picked.length >= Math.max(min, 1) && picked.length <= max : true, ready = full || !!offer || (quiet && every);
    const text = picked.map(nm).join(' and ');
    // While hidden, the button never changes, because that would show who has just chosen.
    const fire = () => (offer ? go(offer) : quiet && !full ? setMsg({ text: 'Someone still has to choose.', safe: true }) : quiet && !mine && s.kind === 'witch' && sug?.state === 'waiting' ? setMsg({ text: 'Someone still has to choose.', safe: true }) : go(s.kind === 'identify' ? { t: 'identify', ids: picked } : s.kind === 'pick' ? { t: 'pick', ids: picked } : s.kind === 'witch' ? { t: 'witch', heal: heal ? doomed[healAt] : undefined, poison: picked[0] } : { t: 'next' }));
    body = paused ? <>
      <h2>{c.title}</h2>
      {every ? <><Say>{c.then}</Say><p className="note">Give everyone a moment to read, then go on.</p></> : <><p className="note">Give them a moment to read their phone. Then say:</p><Say>{c.then}</Say></>}
      <div className="btns"><button type="button" className="go" onClick={move}>{now.phase === 'night' ? 'Next' : 'Morning comes'}</button></div>
    </> : <>
      {g.at === 0 && <Say>{ph ? phoneNightfall(g, ph.night) : nightfall(g)}</Say>}
      <h2>{c.title}</h2>
      <Say>{c.say}</Say>
      {masked ? <Masked show={() => setHide(null)} /> : s.kind === 'witch' ? <>
        <WitchHeal names={doomed.map(nm)} used={g.healUsed} on={heal} at={healAt} setOn={v => { takeOver(); setHeal(v); }} setAt={setHealAt} />
        <p className="note">{g.poisonUsed ? 'The deadly potion is used up.' : picked[0] ? <>Poison <strong>{text}</strong> tonight. Tap again to cancel.</> : 'To use the deadly potion, tap a player.'}</p>
      </> : <p className={`note${told ? told.yes ? ' yes' : ' no' : ''}`} aria-live="polite">{told ? told.text : c.note || (offer ? picked.length ? `They chose ${text}.` : 'They chose nobody.' : 'Their choice will appear here. You can also tap for them.')}</p>}
      {ph && sug && <p className="status" role="status">{quiet && !every && s.kind === 'fake' ? 'Nobody needs to choose. Wait a moment, then go on.' : status(sug, ph.night, quiet, nm)}</p>}
      {quiet && ph.night === 'closed' && s.role === 'seer' && !!g.config.deck.apprentice && g.night > 1 && g.config.options.reveal !== 'role' && <p className="note">The Apprentice may be the Seer now. Press Show roles to check who to wake.</p>}
      {wolves && <Clock timer={timer} total={o.wolfTime} done="Time’s up. You may call off the hunt." />}
      {s.kind === 'fake' && !masked && <span className="wait" key={moves} aria-hidden="true"><i /></span>}
      {msg && <Broken msg={masked && !msg.safe ? { text: 'That isn’t allowed. Show roles to see why.' } : msg} go={go} />}
      <div className="btns">
        {s.kind === 'pick' && min === 0 && !picked.length && !offer && !quiet && <button type="button" onClick={() => go({ t: 'pick', ids: [] })}>{s.role === 'pack' ? 'No victim' : 'Not tonight'}</button>}
        {ph && mine && !quiet && sug?.action && <button type="button" onClick={() => { setMine(false); setPicked([]); setHeal(false); }}>Use the phone’s choice</button>}
        <button type="button" className="go" disabled={!ready} onClick={fire}>{quiet ? 'Confirm' : offer && !picked.length && s.kind === 'pick' ? 'Confirm nobody' : s.kind === 'pick' || s.kind === 'identify' ? (picked.length ? (masked ? 'Confirm' : `Confirm ${text}`) : max > 1 ? `Choose ${max} players` : 'Choose a player') : s.kind === 'witch' && !heal && !picked[0] ? 'No potion tonight' : g.at === g.steps.length - 1 ? 'Finish the night' : 'Next'}</button>
      </div>
      {c.then && !ph && <p className="then">Then say: “{c.then}”</p>}
    </>;
  } else if (hunter) body = <>
    <h2>{nm(hunter)} is the Hunter</h2>
    {g.phase === 'dawn' && <Say>{ph ? phoneSunrise(g, ph.night) : sunrise(g)} {announce(g).join(' ')}</Say>}
    <Say>{nm(hunter)}, you may take one player with you. {ph ? 'Choose on your phone.' : 'Point now.'}</Say>
    <p className="note">{picked[0] ? `${nm(picked[0])} will be shot.` : ph ? 'Their choice will appear here. You can also tap for them. No discussion allowed.' : 'Tap the Hunter’s target. No discussion allowed.'}</p>
    {ph && sug && <p className="status" role="status">{status(sug, 'closed', quiet, nm)}{offer?.t === 'hunter' && !offer.id && !quiet ? ' They hold fire.' : ''}</p>}
    {msg && <Broken msg={masked && !msg.safe ? { text: 'That isn’t allowed. Show roles to see why.' } : msg} go={go} />}
    <div className="btns"><button type="button" onClick={() => go({ t: 'hunter' })}>Hold fire</button><button type="button" className="go" disabled={!picked[0] && !(quiet && offer)} onClick={() => go(quiet && offer ? offer : { t: 'hunter', id: picked[0] })}>{quiet && offer ? 'Confirm' : picked[0] ? `Shoot ${nm(picked[0])}` : 'Choose a target'}</button></div>
  </>;
  else if (g.phase === 'dawn' || g.phase === 'dusk') {
    const dawn = g.phase === 'dawn', from = g.log.findLastIndex(l => l.time !== (dawn ? 'night' : 'day') || l.n !== g.night), why = g.log.slice(from + 1);
    body = <>
      <h2>{dawn ? `Dawn of day ${g.night}` : g.news.length || g.princeSaved ? 'The village has spoken' : 'Evening'}</h2>
      {dawn && <Say>{ph ? phoneSunrise(g, ph.night) : sunrise(g)}</Say>}
      {announce(g).map(x => <Say key={x}>{x}</Say>)}
      {!masked && <details className="note"><summary>What happened (private)</summary><ul>{why.map((l, i) => <li key={i}>{l.text}</li>)}</ul></details>}
      {g.parity ? <><p className="note yes">The werewolves now equal or outnumber everyone else. You can call the game for them, or play on.</p>
        <div className="btns"><button type="button" onClick={() => go({ t: 'parity', end: false })}>Play on</button><button type="button" className="go" onClick={() => go({ t: 'parity', end: true })}>Werewolves win</button></div></>
        : <div className="btns"><button type="button" className="go" onClick={() => go({ t: 'continue' })}>{g.result ? 'See who won' : dawn ? 'Start the day' : 'Night falls'}</button></div>}
    </>;
  } else if (g.accused) {
    const r = tally(g, picked), done = sug ? `${sug.done} of ${sug.of} phones have voted.` : '', t = nm(g.accused.target), mayor = voters(g).find(p => p.role === 'mayor');
    body = <>
      <h2>{t} stands accused</h2>
      <Say>{t}, defend yourself.</Say>
      <Clock timer={timer} total={o.defenceTime} done="Time to vote." />
      {ph && !ph.voting ? <div className="btns"><button type="button" className="go" onClick={openVote}>Open voting</button></div> : <>
      <Say>{ph ? `Vote on your phone: execute ${t}, or spare them?` : `On three, raise your hand to execute ${t}. One, two, three!`}</Say>
      {ph && <p className="status" role="status">{done}</p>}
      {!quiet && <div className="votes"><strong>{r.votes}</strong><span>to execute. Needs {r.needed} of {r.total}.</span></div>}
      <p className="note">{ph ? 'No vote means spare. Tap anyone without a phone who votes to execute.' : 'Tap everyone with a hand up. No hand means spare.'}{mayor && !masked ? ` ${mayor.name} is the Mayor and counts twice.` : ''}</p>
      {msg && <Broken msg={masked && !msg.safe ? { text: 'That isn’t allowed. Show roles to see why.' } : msg} go={go} />}
      <div className="btns"><button type="button" className="go" onClick={() => go({ t: 'vote', yes: votes ? merged : picked })}>{quiet ? 'Close the vote' : r.votes >= r.needed ? `Execute ${t}` : `Spare ${t}`}</button></div></>}
    </>;
  } else {
    const point = o.vote === 'pointing', total = Object.values(counts).reduce((a, b) => a + b, 0), max = tally(g, []).total;
    body = <>
      <h2>Day {g.night}</h2>
      <Clock timer={timer} total={o.dayTime} done="The sun is setting. Time to decide." big />
      {(g.silenced || g.exiled) && <p className="note">{[g.silenced && `${nm(g.silenced)} may not speak.`, g.exiled && `${nm(g.exiled)} is away and can’t vote or be chosen.`].filter(Boolean).join(' ')}</p>}
      {point && ph ? ph.voting && <><Say>Vote on your phone.</Say><p className="status" role="status">{`${sug!.done} of ${sug!.of} phones have voted.`}</p><p className="note">Tap the choice of anyone without a phone.{quiet ? '' : ` ${total} of ${max} counted.`}</p></>
        : point ? <><Say>One, two, three, point!</Say><p className="note">Tap a player once for every finger pointing at them. {total} of {max} counted.{!masked && voters(g).some(p => p.role === 'mayor') ? ' Count the Mayor’s finger twice.' : ''}</p></>
        : <ol className="accuse">{[['', 'Tap whoever is accusing'], ['accuses', 'tap the accused'], ['seconded by', 'tap who agrees']].map(([l, ask], i) => <li key={ask} className={picked.length === i ? 'now' : ''}>{l && <span>{l}</span>}<strong>{picked[i] ? nm(picked[i]) : picked.length === i ? ask : '…'}</strong></li>)}</ol>}
      {msg && <Broken msg={masked && !msg.safe ? { text: 'That isn’t allowed. Show roles to see why.' } : msg} go={go} />}
      <div className="btns">
        {!picked.length && !total && !ph?.voting && <button type="button" onClick={() => go({ t: 'sleep' })}>Nobody today, night falls</button>}
        {point && !!total && (!ph || !!Object.keys(ownCounts).length) && <button type="button" onClick={() => setCounts({})}>{ph ? 'Clear my taps' : 'Recount'}</button>}
        {point && ph?.voting && <button type="button" onClick={() => { setCounts({}); room.setPlay(p => ({ ...p, voting: false, choices: {}, round: p.round + 1 })); }}>Cancel the vote</button>}
        {point && ph && !ph.voting ? <button type="button" className="go" onClick={openVote}>Open voting</button>
          : point ? <button type="button" className="go" disabled={!total && !quiet} onClick={() => { if (Object.keys(tallied).length) go({ t: 'point', tally: tallied }); else setMsg({ text: 'Nobody has voted yet.', safe: true }); }}>{quiet ? 'Close the vote' : 'Execute the top choice'}</button>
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
          <button type="button" disabled={!moves} onClick={back}>Undo</button>
          <button type="button" disabled={masked} title={masked ? 'Show roles first' : undefined} onClick={() => setOpen('players')}>Players</button>
          {ph && <button type="button" onClick={() => setOpen('phones')}>Phones</button>}
          <button type="button" onClick={() => setOpen('book')}>Roles</button>
          <button type="button" aria-pressed={snd} onClick={() => { setSound(!snd); setSnd(!snd); }}>{snd ? 'Sound on' : 'Sound off'}</button>
          <button type="button" onClick={() => setOpen('quit')}>New game</button>
          {g.phase !== 'over' && <button type="button" className={hide ? 'now hide' : 'hide'} aria-pressed={!!hide} title="Shortcut: H" onClick={() => setHide(h => (h ? null : true))}>{hide ? 'Show roles' : 'Hide roles'}</button>}
          <button type="button" className="hide" onClick={() => setCover(true)}>Hide screen</button>
        </div>
      </header>
      {ph && <PhoneBar names={g.players} />}
      <main className="cols">
        <Stage seats={views} night={dark} layout={layout} onTap={choosing ? tap : undefined} />
        <div className="card" ref={card} tabIndex={-1}>{body}</div>
      </main>
      {open === 'players' && <Players g={g} act={fix} onClose={() => setOpen(null)} />}
      {open === 'phones' && ph && <PhonesDialog names={g.players} canSwitch={g.phase !== 'night' || paused} onClose={() => setOpen(null)} />}
      {open === 'book' && <RoleBook onClose={() => setOpen(null)} />}
      {open === 'quit' && <Dialog title="Start a new game?" onClose={() => setOpen(null)}><p>{g.phase === 'over' && kept !== 'saving' && kept !== 'failed' ? 'This game is saved in Past games.' : 'This game will be cleared and won’t be saved.'} Your players, roles and rules are kept.</p><div className="btns"><button type="button" onClick={() => setOpen(null)}>Keep playing</button><button type="button" className="go" onClick={quit}>New game</button></div></Dialog>}
      {cover && <Cover night={dark} timer={g.phase === 'day' ? timer : null} title={g.phase === 'night' ? 'The village is sleeping' : `Day ${g.night}`} onOpen={() => setCover(false)} />}
    </div>
  );
}

const scrollTo = (el: HTMLElement | null) => { const p = el?.parentElement; if (el && p) p.scrollLeft = el.offsetLeft - p.clientWidth / 2 + el.clientWidth / 2; };
const Say = ({ children }: { children: ReactNode }) => <p className="say">“{children}”</p>;
const Masked = ({ show }: { show: () => void }) => <div className="note"><p>Private notes and answers are hidden.</p><button type="button" onClick={show}>Show roles</button></div>;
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

function Ending({ g, kept, onWatch, onNew }: { g: Game; kept: Kept; onWatch: () => void; onNew: () => void }) {
  const side = g.result!.side, e = ENDING[side], win = g.result!.winners.map(i => byId(g, i)), story = chapters(g.log);
  return <>
    <h2>{e.title}</h2><Say>{e.text}</Say>
    <ul className="winners">{win.map(p => <li key={p.id}><Character role={p.role} mood={p.alive ? 'awake' : 'ghost'} color={p.color} />{p.name}</li>)}</ul>
    <div className="recap"><h3>The story</h3><Story story={story} /></div>
    <p className={`note${kept === 'failed' ? ' stop' : ' no'}`} role="status">{kept === 'failed' ? 'This browser couldn’t save the game. Copy the story to keep it.' : kept === 'shared' ? 'Saved to Past games and shared with your group.' : kept === 'later' ? 'Saved to Past games. Your group will see it once you start a new game.' : kept === 'saved' ? 'Saved to Past games on this device.' : 'Saving…'}</p>
    <div className="btns"><button type="button" onClick={onWatch}>Watch it back</button><CopyStory side={side} story={story} /><button type="button" className="go" onClick={onNew}>New game</button></div>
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
