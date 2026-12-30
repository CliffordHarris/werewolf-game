import { ROLES, type RoleId } from './roles.ts';
import { ENDING, announce } from './script.ts';
import { accuseBlocked, answer, apply, awake, blocked, byId, dying, forcedVote, isWolf, living, nameOf, newGame, play, range, shotBlocked, step, voters, type Action, type Config, type Game, type StepRole } from './game.ts';

/**
 * What each player's phone may show, worked out on the narrator's device. The room passes a player their own view and
 * nothing else, so every rule about who may know what lives in this file.
 */
export type NightStyle = 'closed' | 'everyone';
/** A player's answer. No ids means nobody. null is a finished decoy, whose names never leave the phone. */
export interface Choice { turn: string; ids: string[] | null }
/** Everything about phones that the engine doesn't know. Saved on the narrator's device. */
export interface PhoneState {
  night: NightStyle;
  /** The narrator has confirmed a role's turn, but not moved on yet. */
  paused: boolean;
  voting: boolean;
  /** The last count was a tie, so phones are asked again. */
  tie?: boolean;
  /** Goes up when a turn is taken back, so answers to the old one don't count. */
  round: number;
  choices: Record<string, Choice>;
}
export const freshPhones = (night: NightStyle): PhoneState => ({ night, paused: false, voting: false, round: 0, choices: {} });

export interface Person { id: string; name: string; color: string; alive: boolean; silenced: boolean; away: boolean; shown: string; role: RoleId | null }
export interface Card { role: RoleId; turned: boolean; side: string; ability: string; notes: string[] }
export interface Ask {
  turn: string; kind: 'pick' | 'vote'; decoy: boolean; heading: string; small: string;
  from: string[]; blocked: Record<string, string>; grey: boolean;
  min: number; max: number; bonus: { id: string; extra: number } | null;
  /** At most one player may be chosen from each group. */
  groups: Record<string, string>;
  pass: string | null; sent: string[] | null;
}
export interface PhoneView {
  me: string; scene: 'dealt' | 'night' | 'dawn' | 'day' | 'dusk' | 'over'; title: string; line: string;
  card: Card; people: Person[]; ask: Ask | null; read: string | null; won: boolean | null;
}

/** `seen` is the game phones show. It stays on the role just played while the narrator is paused. */
export interface Table { config: Config; actions: Action[]; now: Game; seen: Game }
export function table(config: Config, actions: Action[], ph: PhoneState): Table {
  const now = play(config, actions);
  return { config, actions, now, seen: ph.paused && actions.length ? play(config, actions.slice(0, -1)) : now };
}

const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
const SIDE = { village: 'You’re on the village’s side', wolves: 'You’re on the werewolves’ side', other: 'You’re out for yourself' } as const;
export const sideOf = (role: RoleId, turned = false) => (turned ? SIDE.wolves : role === 'cursed' ? 'You start on the village’s side' : SIDE[ROLES[role].team]);

/** A Cursed player finds out when they are called, not when they are attacked. */
function knowsTurned(g: Game, id: string) {
  if (!byId(g, id).turned) return false;
  return !(g.phase === 'night' && g.tonight.turned === id && g.at < g.steps.findIndex(s => s.role === 'cursed'));
}

/** What a checking role learns, without anything only the narrator should know. */
function finding(g: Game, target: string): string | null {
  const a = answer(g, target), role = step(g)?.role, name = nameOf(g, target);
  if (!a) return null;
  if (role === 'seer') return `Night ${g.night}: ${name} is ${a.yes ? '' : 'not '}a werewolf.`;
  if (role === 'sorceress') return `Night ${g.night}: ${name} is ${a.yes ? '' : 'not '}the Seer.`;
  const ring = g.players.filter(p => p.alive || p.id === target), i = ring.findIndex(p => p.id === target), n = ring.length;
  const trio = [...new Set([ring[(i + n - 1) % n], ring[i], ring[(i + 1) % n]])].sort((x, y) => g.players.indexOf(x) - g.players.indexOf(y));
  return `Night ${g.night}: ${a.yes ? 'there is a' : 'no'} werewolf among ${list(trio.map(p => p.name))}.`;
}

/** What a player is shown just by being called. Empty when this step isn't theirs, or tells them nothing. */
function told(g: Game, id: string): string {
  const s = step(g), me = byId(g, id);
  if (!s || !me.alive || !awake(g, me, s)) return '';
  const others = (ok: (p: Game['players'][number]) => boolean) => list(g.players.filter(p => p.id !== id && ok(p)).map(p => p.name));
  switch (s.role) {
    case 'lovers': return `You and ${others(p => g.lovers.includes(p.id))} are in love.`;
    case 'mason': { const m = others(p => p.role === 'mason'); return m ? `Fellow Masons: ${m}.` : 'You are the only Mason.'; }
    case 'minion': return `The werewolves: ${others(isWolf)}.`;
    case 'pack': { const m = others(p => isWolf(p) && p.id !== g.tonight.turned); return m ? `Your pack: ${m}.` : 'You are the only werewolf.'; }
    case 'cursed': return me.turned ? 'You are a werewolf now.' : 'You are still a villager.';
    case 'seer': return me.role === 'apprentice' ? 'You are the Seer now.' : '';
    default: return '';
  }
}

type Learned = { by: Partial<Record<StepRole, string>>; found: string[] };
const learned = new WeakMap<Table, Record<string, Learned>>();
/** Replays the game once, noting what each player was told along the way. */
function lessons(t: Table): Record<string, Learned> {
  const known = learned.get(t);
  if (known) return known;
  const g = newGame(t.config), out: Record<string, Learned> = Object.fromEntries(g.players.map(p => [p.id, { by: {}, found: [] }]));
  const reach = () => { const s = step(g); if (s && s.role !== 'cursed') for (const p of g.players) { const x = told(g, p.id); if (x) out[p.id].by[s.role] = x; } };
  reach();
  t.actions.forEach((a, i) => {
    const s = step(g), f = a.t === 'pick' && a.ids[0] && s ? finding(g, a.ids[0]) : null;
    if (f) for (const p of g.players) if (p.alive && awake(g, p, s)) out[p.id].found.push(f);
    apply(g, a);
    // While paused, the next role hasn't been called yet.
    if (i < t.actions.length - 1 || t.seen === t.now) reach();
  });
  learned.set(t, out);
  return out;
}

/** Everything this player has privately learned so far. */
export function notes(t: Table, id: string): string[] {
  const { by, found } = lessons(t)[id], cult = byId(t.seen, id).role === 'cultleader' ? list(t.now.cult.filter(x => x !== id).map(x => nameOf(t.now, x))) : '';
  return [knowsTurned(t.seen, id) && 'You are a werewolf now.', by.lovers, by.mason, by.pack, by.minion, cult && `Your cult: ${cult}.`, by.seer, ...found].filter((x): x is string => !!x);
}

// ---------- Turns ----------

export const turnKey = (t: Table, ph: PhoneState) => `${t.actions.length}.${ph.round}`;
const current = (t: Table, ph: PhoneState, id: string) => { const c = ph.choices[id]; return c?.turn === turnKey(t, ph) ? c : undefined; };
const SUSPECT = 'Who do you suspect?', LOCKED = 'That isn’t open to you. Check your card.';
const QUESTION: Partial<Record<StepRole, string>> = {
  cupid: 'Who will fall in love?', bodyguard: 'Who will you protect?', pack: 'Who is your victim?', seer: 'Who do you want to check?', sorceress: 'Who might be the Seer?',
  pi: 'Who do you want to investigate? The answer covers their neighbors too.', spellcaster: 'Who will be silent tomorrow?', hag: 'Who must leave tomorrow?', cultleader: 'Who joins your cult?',
};
const HEADING = ['', 'Choose a player', 'Choose two players'];

/** Why this player can't be chosen, in words that are safe for whoever is choosing. */
function reasons(g: Game, why: (id: string) => string | null): Record<string, string> {
  return Object.fromEntries(living(g).flatMap(p => { const w = why(p.id); return w ? [[p.id, w]] : []; }));
}

/** The question on this player's phone, or null when they have nothing to do. */
function asking(t: Table, ph: PhoneState, id: string): Ask | null {
  const g = t.now, me = byId(g, id), s = step(g), sent = current(t, ph, id), every = ph.night === 'everyone';
  if (ph.paused) return null;
  const base: Ask = {
    turn: turnKey(t, ph), kind: 'pick', decoy: false, heading: HEADING[1], small: '', from: living(g).map(p => p.id), blocked: {}, grey: true,
    min: 1, max: 1, bonus: null, groups: {}, pass: null, sent: sent ? sent.ids ?? [] : null,
  };
  if (g.hunters.length) return g.hunters[0] === id ? { ...base, small: 'You are dying. Who will you take with you?', blocked: reasons(g, x => shotBlocked(g, x)), min: 0, pass: 'Hold fire' } : null;
  if (g.phase === 'day') {
    if (!ph.voting || !voters(g).includes(me)) return null;
    if (g.accused) {
      const f = forcedVote(me);
      return { ...base, kind: 'vote', heading: `Execute ${nameOf(g, g.accused.target)}?`, from: [g.accused.target], blocked: f === null ? {} : { [f ? 'no' : 'yes']: LOCKED }, min: 0 };
    }
    return g.config.options.vote === 'pointing' ? { ...base, small: `${ph.tie ? 'It’s a tie, so vote again. ' : ''}Who should the village execute?`, blocked: reasons(g, x => (x === id ? 'Choose someone else.' : accuseBlocked(g, x, 'target'))), min: 0, pass: 'Nobody' } : null;
  }
  if (!s || s.kind === 'note' || !me.alive) return null;

  const mine = awake(g, me, s), pack = s.role === 'pack', info = told(g, id);
  // The pack's and the Witch's turns look the same every night, so a dead Cub or Witch can't be noticed.
  const heading = s.role === 'cupid' ? HEADING[2] : HEADING[1], width = s.role === 'cupid' || s.role === 'witch' || pack ? 2 : 1;
  const shared: Ask = every ? { ...base, heading, grey: false, pass: 'Nobody' } : { ...base, heading };
  const wide = width === 2 && s.role !== 'cupid' ? ' Choose one or two.' : '';
  if (!mine || (s.kind !== 'pick' && s.kind !== 'witch')) return every ? { ...shared, decoy: true, small: `${mine && info ? `${info} ` : ''}${SUSPECT}${wide}`, min: 0, max: width } : null;

  if (s.kind === 'witch') {
    const doomed = dying(g), names = list(doomed.map(x => nameOf(g, x))), from = base.from;
    const small = [
      doomed.length ? `Dying tonight: ${names}.` : 'Nobody is dying tonight.',
      doomed.length && !g.healUsed ? `Tap ${doomed.length > 1 ? 'one of them' : 'them'} to heal${g.poisonUsed ? '.' : ', or someone else to poison.'}` : g.poisonUsed ? 'You have nothing to use.' : 'You may poison someone.',
    ].join(' ');
    return {
      ...shared, small, min: 0, max: 2, pass: every ? 'Nobody' : 'No potion', groups: Object.fromEntries(from.map(x => [x, doomed.includes(x) ? 'heal' : 'poison'])),
      blocked: reasons(g, x => (doomed.includes(x) ? (g.healUsed ? `${nameOf(g, x)} is already dying.` : null) : g.poisonUsed ? 'The deadly potion is used up.' : null)),
    };
  }
  const { min, max } = range(g);
  if (pack) {
    const mates = living(g).filter(p => p.id !== id && awake(g, p, s)), cub = living(g).find(p => p.role === 'cub');
    const said = mates.map(p => { const c = current(t, ph, p.id); return `${p.name} ${c ? `chose ${list((c.ids ?? []).map(x => nameOf(g, x))) || 'nobody'}` : 'hasn’t chosen'}`; });
    const small = `${QUESTION.pack}${max > 1 ? ' You may take two tonight.' : ''} ${said.length ? `Your pack: ${said.join(', ')}.` : info}`;
    return { ...shared, small, min, max, pass: every ? 'Nobody' : 'No victim', bonus: cub ? { id: cub.id, extra: 2 } : null, blocked: reasons(g, x => (blocked(g, x) ? `${nameOf(g, x)} is in your pack.` : null)) };
  }
  return { ...shared, small: `${info ? `${info} ` : ''}${QUESTION[s.role]}`, min, max, pass: every ? 'Nobody' : min ? null : 'Not tonight', blocked: reasons(g, x => blocked(g, x)) };
}

/** Players with a real question, or something to be told, right now. */
export function actors(t: Table, ph: PhoneState): string[] {
  const g = t.now, s = step(g);
  if (ph.paused) return [];
  if (s && s.kind !== 'fake' && s.kind !== 'note') return living(g).filter(p => awake(g, p, s)).map(p => p.id);
  return g.players.filter(p => asking(t, ph, p.id)?.decoy === false).map(p => p.id);
}

/** Records a player's answer. Null when it's late or breaks a rule. */
export function accept(t: Table, ph: PhoneState, id: string, c: Choice): PhoneState | null {
  const q = t.config.seats.some(s => s.id === id) ? asking(t, ph, id) : null;
  if (!q || c.turn !== q.turn) return null;
  const keep = (ids: string[] | null): PhoneState => ({ ...ph, choices: { ...ph.choices, [id]: { turn: q.turn, ids } } });
  if (q.decoy) return keep(null);
  const ids = c.ids;
  if (!ids || new Set(ids).size !== ids.length || !ids.every(x => q.from.includes(x) && !q.blocked[x])) return null;
  if (q.kind === 'vote' && q.blocked[ids.length ? 'yes' : 'no']) return null;
  const groups = ids.flatMap(x => q.groups[x] ?? []);
  if (ids.length < q.min || ids.length > q.max + (q.bonus && ids.includes(q.bonus.id) ? q.bonus.extra : 0) || new Set(groups).size !== groups.length) return null;
  return keep(ids);
}

/** What the phones are asking the narrator to do. Nothing happens until the narrator confirms it. */
export interface Suggestion { state: 'none' | 'waiting' | 'split' | 'ready'; action: Action | null; picks: { id: string; ids: string[] }[]; done: number; of: number }
export function suggest(t: Table, ph: PhoneState, joined: string[]): Suggestion {
  const g = t.now, s = step(g), asked = joined.filter(id => asking(t, ph, id)), real = asked.filter(id => !asking(t, ph, id)!.decoy);
  const picks = real.flatMap(id => { const c = current(t, ph, id); return c?.ids ? [{ id, ids: c.ids }] : []; });
  const count = { picks, done: asked.filter(id => current(t, ph, id)).length, of: asked.length };
  const ready = (action: Action): Suggestion => ({ state: 'ready', action, ...count }), wait = (state: Suggestion['state']): Suggestion => ({ state, action: null, ...count });
  if (!real.length) return wait('none');
  if (g.accused && !g.hunters.length) { const yes = new Set(picks.filter(p => p.ids.length).map(p => p.id)); return ready({ t: 'vote', yes: voters(g).map(p => p.id).filter(id => yes.has(id)) }); }
  if (!picks.length) return wait('waiting');
  const ids = picks[0].ids;
  if (g.hunters.length) return ready({ t: 'hunter', id: ids[0] });
  if (g.phase === 'day') {
    const tally: Record<string, number> = {};
    for (const p of picks) for (const x of p.ids) tally[x] = (tally[x] ?? 0) + (byId(g, p.id).role === 'mayor' ? 2 : 1);
    return Object.keys(tally).length ? ready({ t: 'point', tally }) : wait('waiting');
  }
  if (s?.kind === 'witch') { const doomed = dying(g); return ready({ t: 'witch', heal: ids.find(x => doomed.includes(x)), poison: ids.find(x => !doomed.includes(x)) }); }
  if (picks.length < real.length) return wait('waiting');
  const same = (x: string[]) => [...x].sort().join() === [...ids].sort().join();
  return picks.every(p => same(p.ids)) ? ready({ t: 'pick', ids }) : wait('split');
}

/** How the choice is going. With roles hidden it never says who, or whether the called player is the one still choosing. */
export function status(s: Suggestion, style: NightStyle, hidden: boolean, name: (id: string) => string): string {
  const how = s.state === 'ready' ? 'The choice is in.' : s.state === 'waiting' ? 'Waiting for a choice.' : s.state === 'split'
    ? hidden ? 'The pack hasn’t agreed yet.' : `The pack hasn’t agreed: ${s.picks.map(p => `${name(p.id)} chose ${list(p.ids.map(name)) || 'nobody'}`).join(', ')}.` : '';
  if (style === 'closed') return how;
  return `${s.done} of ${s.of} done.${how && !hidden ? ` ${how}` : ''}`;
}

/** What a player reads during the pause after a turn. When everyone taps, everyone has something to read. */
function reading(t: Table, ph: PhoneState, id: string): string | null {
  const a = t.actions.at(-1), s = step(t.seen), me = byId(t.seen, id);
  if (!ph.paused || !s || !me.alive) return null;
  const mine = a?.t === 'pick' && a.ids[0] && awake(t.seen, me, s) ? finding(t.seen, a.ids[0]) : null;
  return mine ?? (ph.night === 'everyone' ? 'Nothing new tonight. Keep watching the others.' : null);
}

function people(g: Game): Person[] {
  const mode = g.config.options.reveal, over = g.phase === 'over', dawn = g.phase === 'dawn';
  return g.players.map(p => {
    // Phones never get ahead of the narrator, who reads the night's deaths aloud first.
    const alive = p.alive || (dawn && g.news.some(n => n.id === p.id));
    const role = over || (!alive && mode === 'role') ? p.role : null;
    const shown = role ? `${ROLES[role].name}${p.turned ? ', turned werewolf' : ''}` : !alive && mode === 'side' ? (isWolf(p) ? 'Werewolf' : 'Not a werewolf') : '';
    return { id: p.id, name: p.name, color: p.color, alive, silenced: !dawn && g.silenced === p.id, away: !dawn && g.exiled === p.id, shown, role };
  });
}

/** The last vote, if nothing but its aftermath has happened since: how it went and who voted to execute. */
function outcome(t: Table, ph: PhoneState): string {
  const i = t.actions.findLastIndex(a => !['hunter', 'parity', 'fix'].includes(a.t)), a = t.actions[i];
  if (!a || (a.t !== 'vote' && a.t !== 'point')) return '';
  const g = play(t.config, t.actions.slice(0, i)), said = t.now.phase === 'dusk' ? announce(t.now).join(' ') : '';
  if (a.t === 'vote') {
    // Never a total: the Mayor's second vote would show in the arithmetic.
    const yes = voters(g).filter(p => forcedVote(p) ?? a.yes.includes(p.id)).map(p => p.name);
    return `${said || `${nameOf(g, g.accused!.target)} was spared.`} Voted to execute: ${list(yes) || 'nobody'}.`;
  }
  const top = Object.entries(a.tally).sort((x, y) => y[1] - x[1])[0][0], key = `${i}.${ph.round}`;
  const by = voters(g).filter(p => ph.choices[p.id]?.turn === key && ph.choices[p.id].ids?.[0] === top).map(p => p.name);
  return by.length ? `${said} Voted to execute: ${list(by)}.` : said;
}

export function view(t: Table, ph: PhoneState, id: string, started = true): PhoneView {
  const g = t.seen, me = byId(g, id), everyone = people(g), mine = everyone.find(p => p.id === id)!, turned = started && knowsTurned(g, id);
  const role = me.role;
  if (!role) throw new Error(`${me.name} has no role yet.`);
  const base: PhoneView = {
    me: id, scene: 'dealt', title: 'Your card is ready', line: 'Hold the button below to see it. Keep it to yourself.',
    card: { role, turned, side: sideOf(role, turned), ability: ROLES[role].ability, notes: started ? notes(t, id) : [] },
    people: everyone, ask: started ? asking(t, ph, id) : null, read: started ? reading(t, ph, id) : null, won: null,
  };
  if (!started) return base;
  const out = 'You’re out of the game. Keep what you know to yourself.';
  switch (g.phase) {
    case 'night': {
      const info = !base.ask && !ph.paused && ph.night === 'closed' ? told(g, id) : '';
      return { ...base, scene: 'night', title: `Night ${g.night}`, line: !mine.alive ? out : info || (ph.night === 'closed' && !ph.paused && step(g)?.role === 'lovers' ? 'You are not in love. Close your eyes.' : ph.night === 'closed' ? 'Close your eyes until you’re called.' : 'Keep your eyes on your own phone.') };
    }
    case 'dawn': return { ...base, scene: 'dawn', title: 'Dawn', line: 'Listen to the narrator.' };
    case 'day': {
      const last = outcome(t, ph), line = g.accused ? `${nameOf(g, g.accused.target)} stands accused.` : last || 'Talk it over. Who do you trust?';
      return { ...base, scene: 'day', title: `Day ${g.night}`, line: [line, !mine.alive ? out : mine.away ? 'You’re away today, so you can’t talk or vote.' : mine.silenced ? 'You may not speak today, but you can vote.' : ''].filter(Boolean).join(' ') };
    }
    case 'dusk': return { ...base, scene: 'dusk', title: 'The village has spoken', line: outcome(t, ph) || announce(g).join(' ') || 'Listen to the narrator.' };
    case 'over': { const end = ENDING[g.result!.side]; return { ...base, scene: 'over', title: end.title, line: end.text, won: g.result!.winners.includes(id) }; }
  }
}
