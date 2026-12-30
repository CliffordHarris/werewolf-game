import { ROLES, type RoleId } from './roles';
import { ENDING, announce } from './script';
import { answer, apply, awake, byId, forcedVote, isWolf, nameOf, newGame, play, step, voters, type Action, type Config, type Game } from './game';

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

/** Everything this player has privately learned so far. */
export function notes(t: Table, id: string): string[] {
  const g = newGame(t.config), found: string[] = [];
  let love = '', pack = '', masons = '', wolves = '', seer = '';
  const reach = () => {
    const s = step(g), me = byId(g, id);
    if (!s || !me.alive || !awake(g, me, s)) return;
    const others = (ok: (p: Game['players'][number]) => boolean) => list(g.players.filter(p => p.id !== id && ok(p)).map(p => p.name));
    if (s.role === 'lovers') love = `You and ${others(p => g.lovers.includes(p.id))} are in love.`;
    if (s.role === 'mason') masons = others(p => p.role === 'mason');
    if (s.role === 'minion') wolves = others(isWolf);
    if (s.role === 'pack') pack = others(p => isWolf(p) && p.id !== g.tonight.turned) || '-';
    if (s.role === 'seer' && me.role === 'apprentice') seer = 'You are the Seer now.';
  };
  reach();
  t.actions.forEach((a, i) => {
    const s = step(g), me = byId(g, id);
    if (a.t === 'pick' && a.ids[0] && s && me.alive && awake(g, me, s)) { const f = finding(g, a.ids[0]); if (f) found.push(f); }
    apply(g, a);
    // While paused, the next role hasn't been called yet.
    if (i < t.actions.length - 1 || t.seen === t.now) reach();
  });
  const me = byId(t.seen, id), cult = me.role === 'cultleader' ? list(t.now.cult.filter(x => x !== id).map(x => nameOf(t.now, x))) : '';
  return [
    knowsTurned(t.seen, id) && 'You are a werewolf now.', love, masons && `Fellow Masons: ${masons}.`,
    pack && (pack === '-' ? 'You are the only werewolf.' : `Your pack: ${pack}.`), wolves && `The werewolves: ${wolves}.`, cult && `Your cult: ${cult}.`, seer, ...found,
  ].filter((x): x is string => !!x);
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
    people: everyone, ask: null, read: null, won: null,
  };
  if (!started) return base;
  const out = 'You’re out of the game. Keep what you know to yourself.';
  switch (g.phase) {
    case 'night': return { ...base, scene: 'night', title: `Night ${g.night}`, line: !mine.alive ? out : ph.night === 'closed' ? 'Close your eyes until you’re called.' : 'Keep your eyes on your own phone.' };
    case 'dawn': return { ...base, scene: 'dawn', title: 'Dawn', line: 'Listen to the narrator.' };
    case 'day': {
      const last = outcome(t, ph), line = g.accused ? `${nameOf(g, g.accused.target)} stands accused.` : last || 'Talk it over. Who do you trust?';
      return { ...base, scene: 'day', title: `Day ${g.night}`, line: [line, !mine.alive ? out : mine.away ? 'You’re away today, so you can’t talk or vote.' : mine.silenced ? 'You may not speak today, but you can vote.' : ''].filter(Boolean).join(' ') };
    }
    case 'dusk': return { ...base, scene: 'dusk', title: 'The village has spoken', line: outcome(t, ph) || announce(g).join(' ') || 'Listen to the narrator.' };
    case 'over': { const end = ENDING[g.result!.side]; return { ...base, scene: 'over', title: end.title, line: end.text, won: g.result!.winners.includes(id) }; }
  }
}
