import { PACK, ROLES, ROLE_IDS, type RoleId } from './roles.ts';

export interface Options {
  /** What the village learns when someone dies. */
  reveal: 'role' | 'side' | 'none';
  firstNightKill: boolean;
  seerFirstNight: boolean;
  /** 'thumbs' is a vote by raised hands. The old name stays so saved games still load. */
  vote: 'thumbs' | 'pointing';
  /** House rule: end the game as soon as every living player is in the cult. */
  cultEnds: boolean;
  dayTime: number;
  defenceTime: number;
  wolfTime: number;
  tone: 'plain' | 'story';
}
export const DEFAULT_OPTIONS: Options = {
  reveal: 'role', firstNightKill: false, seerFirstNight: true, vote: 'thumbs', cultEnds: false,
  dayTime: 300, defenceTime: 30, wolfTime: 60, tone: 'story',
};

export type Deck = Partial<Record<RoleId, number>>;
export interface Seat { id: string; name: string; color: string; role?: RoleId | null }
export interface Config { seats: Seat[]; deck: Deck; options: Options }

export interface Player { id: string; name: string; color: string; role: RoleId | null; alive: boolean; turned: boolean }
export type StepRole = RoleId | 'lovers' | 'pack';
export interface Step {
  role: StepRole;
  kind: 'identify' | 'pick' | 'show' | 'witch' | 'fake' | 'note';
  count?: number;
  why?: 'dead' | 'used' | 'sick';
}
export type Cause = 'wolves' | 'poison' | 'wound' | 'grief' | 'hunter' | 'vote' | 'narrator';
export interface LogEntry { time: 'night' | 'day'; n: number; text: string; ids: string[] }
export interface Result { side: 'village' | 'wolves' | 'lovers' | 'lone' | 'cult' | 'none'; winners: string[] }

export interface Game {
  config: Config;
  /** Seat order. Neighbors sit next to each other in this list, and it wraps around. */
  players: Player[];
  phase: 'night' | 'dawn' | 'day' | 'dusk' | 'over';
  night: number;
  steps: Step[];
  at: number;
  tonight: { protect?: string; victims: string[]; heal?: string; poison?: string; silence?: string; exile?: string; turned?: string };
  lovers: string[];
  cult: string[];
  healUsed: boolean;
  poisonUsed: boolean;
  piUsed: boolean;
  lastProtected?: string;
  silencedEver: string[];
  silenced?: string;
  exiled?: string;
  wound?: { id: string; night: number };
  doubleNight?: number;
  sickNight?: number;
  griefDue: string[];
  news: { id: string; cause: Cause }[];
  princeSaved?: string;
  hunters: string[];
  accused?: { target: string; by: string; second: string };
  parity: boolean;
  result?: Result;
  log: LogEntry[];
}

export type Action =
  | { t: 'identify'; ids: string[] }
  | { t: 'pick'; ids: string[]; force?: boolean }
  | { t: 'witch'; heal?: string; poison?: string; force?: boolean }
  | { t: 'next' }
  | { t: 'hunter'; id?: string; force?: boolean }
  | { t: 'parity'; end: boolean }
  | { t: 'continue' }
  | { t: 'accuse'; target: string; by: string; second: string; force?: boolean }
  | { t: 'vote'; yes: string[] }
  | { t: 'point'; tally: Record<string, number> }
  | { t: 'sleep' }
  | { t: 'fix'; id: string; op: 'kill' | 'revive' | 'role'; role?: RoleId };

const uniq = (ids: string[]) => [...new Set(ids)];
const deckOf = (g: Game, r: RoleId) => g.config.deck[r] ?? 0;
export const byId = (g: Game, id: string) => {
  const p = g.players.find(x => x.id === id);
  if (!p) throw new Error('Unknown player');
  return p;
};
export const nameOf = (g: Game, id: string) => byId(g, id).name;
const names = (g: Game, ids: string[]) => ids.map(i => nameOf(g, i)).join(' and ');
export const living = (g: Game) => g.players.filter(p => p.alive);
export const holder = (g: Game, r: RoleId) => g.players.find(p => p.role === r);
const alive = (g: Game, r: RoleId) => g.players.find(p => p.role === r && p.alive);
export const isWolf = (p: Player) => p.turned || (!!p.role && PACK.includes(p.role));
export const onWolfSide = (p: Player) => isWolf(p) || p.role === 'minion' || p.role === 'sorceress';
export const looksWolf = (p: Player) => isWolf(p) || p.role === 'lycan';
export const crossLovers = (g: Game) => g.lovers.length === 2 && onWolfSide(byId(g, g.lovers[0])) !== onWolfSide(byId(g, g.lovers[1]));
const say = (g: Game, text: string, ids: string[] = []): void => {
  g.log.push({ time: g.phase === 'night' || g.phase === 'dawn' ? 'night' : 'day', n: g.night, text, ids });
};

/** Whoever does the Seer's job tonight: the Seer, or the Apprentice once there is no living Seer. */
export function seerActor(g: Game): Player | undefined {
  const seer = alive(g, 'seer');
  if (seer) return seer;
  if (!deckOf(g, 'seer') && g.night < 2) return undefined;
  if (deckOf(g, 'seer') && !holder(g, 'seer')) return undefined;
  return alive(g, 'apprentice');
}

/** Whether a player has their eyes open during this step. */
export function awake(g: Game, p: Player, s: Step | undefined): boolean {
  if (g.phase !== 'night') return p.id !== g.exiled;
  if (!s || s.kind === 'fake' || s.kind === 'note') return false;
  if (s.role === 'pack' || (s.kind === 'identify' && (s.role === 'cub' || s.role === 'lonewolf'))) return isWolf(p) && p.id !== g.tonight.turned;
  if (s.role === 'lovers') return g.lovers.includes(p.id);
  if (s.role === 'seer') return seerActor(g)?.id === p.id;
  return p.role === s.role;
}

// ---------- Night order ----------

const missing = (g: Game, r: RoleId) => deckOf(g, r) - g.players.filter(p => p.role === r).length;

function buildSteps(g: Game): Step[] {
  const out: Step[] = [], first = g.night === 1, hush = g.config.options.reveal !== 'role';
  const identify = (r: RoleId) => { if (first && missing(g, r) > 0) out.push({ role: r, kind: 'identify', count: missing(g, r) }); };
  const has = (r: RoleId) => deckOf(g, r) > 0;
  /** Calls a role, or pretends to when its owner is dead and the village has not been told. */
  const call = (r: RoleId, step: Omit<Step, 'role'>) => {
    if (!has(r)) return;
    identify(r);
    if (first || alive(g, r)) out.push({ role: r, ...step });
    else if (hush) out.push({ role: r, kind: 'fake', why: 'dead' });
  };

  if (first) {
    // Cards with no night action still need to be known to the narrator.
    for (const r of ROLE_IDS) if (r !== 'villager' && (ROLES[r].wakes === 'never' || r === 'apprentice')) identify(r);
    if (has('cupid')) { identify('cupid'); out.push({ role: 'cupid', kind: 'pick', count: 2 }, { role: 'lovers', kind: 'show' }); }
    if (has('mason')) { identify('mason'); out.push({ role: 'mason', kind: 'show' }); }
  }
  call('bodyguard', { kind: 'pick' });
  PACK.forEach(identify);
  if (first && !g.config.options.firstNightKill) out.push({ role: 'pack', kind: 'show' });
  else if (g.sickNight === g.night && !hush) out.push({ role: 'pack', kind: 'note', why: 'sick' });
  else out.push({ role: 'pack', kind: 'pick', ...(g.sickNight === g.night ? { why: 'sick' as const } : {}) });
  if (first && has('minion')) { identify('minion'); out.push({ role: 'minion', kind: 'show' }); }
  call('cursed', { kind: 'show' });
  call('witch', g.healUsed && g.poisonUsed ? { kind: 'fake', why: 'used' } : { kind: 'witch' });
  if (has('seer') || (has('apprentice') && !first)) {
    identify('seer');
    if (!first || g.config.options.seerFirstNight) {
      if (first || seerActor(g)) out.push({ role: 'seer', kind: 'pick' });
      else if (hush) out.push({ role: 'seer', kind: 'fake', why: 'dead' });
    }
  }
  call('pi', g.piUsed ? { kind: 'fake', why: 'used' } : { kind: 'pick' });
  call('sorceress', { kind: 'pick' });
  call('spellcaster', { kind: 'pick' });
  call('hag', { kind: 'pick' });
  call('cultleader', living(g).some(p => !g.cult.includes(p.id) && p.role !== 'cultleader') ? { kind: 'pick' } : { kind: 'fake', why: 'used' });
  return out;
}

export function newGame(config: Config): Game {
  const g: Game = {
    config, players: config.seats.map(s => ({ id: s.id, name: s.name, color: s.color, role: s.role ?? null, alive: true, turned: false })),
    phase: 'night', night: 1, steps: [], at: 0, tonight: { victims: [] }, lovers: [], cult: [],
    healUsed: false, poisonUsed: false, piUsed: false, silencedEver: [], griefDue: [], news: [], hunters: [], parity: false, log: [],
  };
  fillVillagers(g);
  g.steps = buildSteps(g);
  if (!g.steps.length) dawn(g);
  return g;
}

function fillVillagers(g: Game) {
  if (ROLE_IDS.some(r => r !== 'villager' && missing(g, r) > 0)) return;
  for (const p of g.players) p.role ??= 'villager';
  const lead = holder(g, 'cultleader');
  if (lead && !g.cult.includes(lead.id)) g.cult.push(lead.id);
}

// ---------- What the narrator may tap ----------

export const step = (g: Game): Step | undefined => (g.phase === 'night' ? g.steps[g.at] : undefined);

/** How many players this step needs. min 0 means the role may pass. */
export function range(g: Game, picked: string[] = []): { min: number; max: number } {
  const s = step(g);
  if (!s) return { min: 0, max: 0 };
  if (s.kind === 'identify') return { min: s.count ?? 1, max: s.count ?? 1 };
  if (s.kind !== 'pick') return { min: 0, max: 0 };
  if (s.role === 'cupid') return { min: 2, max: 2 };
  if (s.role === 'pack') {
    const cub = picked.some(id => byId(g, id).role === 'cub');
    return { min: 0, max: packBase(g) + (cub ? 2 : 0) };
  }
  return { min: s.role === 'pi' || s.role === 'spellcaster' ? 0 : 1, max: 1 };
}
const packBase = (g: Game) => (g.doubleNight === g.night ? 2 : 1);

/** Why this player can't be chosen for the current night step, or null if they can. */
export function blocked(g: Game, id: string): string | null {
  const s = step(g), p = byId(g, id);
  if (!s) return null;
  if (s.kind === 'identify') return p.role ? `${p.name} already has a card: ${ROLES[p.role].name}.` : null;
  if (!p.alive) return `${p.name} is out of the game.`;
  if (s.kind !== 'pick') return null;
  switch (s.role) {
    case 'bodyguard': return g.lastProtected === id ? `The Bodyguard protected ${p.name} last night, so must choose someone else.` : null;
    case 'pack': return isWolf(p) && p.role !== 'cub' ? `${p.name} is part of the pack. The pack can only eat its own Wolf Cub.` : null;
    case 'seer': return seerActor(g)?.id === id ? 'The Seer can’t check themselves.' : null;
    case 'sorceress': return p.role === 'sorceress' ? 'The Sorceress can’t check themselves.' : null;
    case 'spellcaster': return g.silencedEver.includes(id) ? `${p.name} has already been silenced once this game.` : null;
    case 'hag': return p.role === 'hag' ? 'The Old Hag can’t send themselves away.' : null;
    case 'cultleader': return g.cult.includes(id) ? `${p.name} is already in the cult.` : null;
    default: return null;
  }
}

/** The private answer to show a player who is checking someone. */
export function answer(g: Game, id: string): { yes: boolean; text: string } | null {
  const s = step(g), p = byId(g, id);
  if (s?.kind !== 'pick') return null;
  if (s.role === 'seer') {
    const yes = looksWolf(p);
    return { yes, text: yes ? `Thumbs up: ${p.name} looks like a werewolf.${p.role === 'lycan' ? ' (Really the Lycan.)' : ''}` : `Shake your head: ${p.name} does not look like a werewolf.` };
  }
  if (s.role === 'sorceress') {
    const yes = seerActor(g)?.id === id || p.role === 'seer';
    return { yes, text: yes ? `Both thumbs up: ${p.name} is the Seer.` : `Shake your head: ${p.name} is not the Seer.` };
  }
  if (s.role === 'pi') {
    const trio = [p, ...neighbors(g, id)], yes = trio.some(isWolf);
    return { yes, text: `${yes ? 'Thumbs up: at least one werewolf' : 'Shake your head: no werewolf'} among ${uniq(trio.map(x => x.name)).join(', ')}.` };
  }
  return null;
}

/** Nearest living players to the left and right. Dead players leave the circle. */
export function neighbors(g: Game, id: string): Player[] {
  const ring = g.players.filter(p => p.alive || p.id === id), i = ring.findIndex(p => p.id === id), n = ring.length;
  return n < 2 ? [] : [ring[(i + n - 1) % n], ring[(i + 1) % n]];
}

/** Wolf victims who were not protected. */
function hits(g: Game): string[] {
  if (g.sickNight === g.night) return [];
  const { victims, protect } = g.tonight;
  const cub = victims.find(id => byId(g, id).role === 'cub');
  const list = cub && protect === cub ? victims.filter(v => v !== cub).slice(0, packBase(g) - 1) : victims;
  return list.filter(v => v !== protect);
}

/** Players who will die at dawn unless the Witch steps in. */
export function dying(g: Game): string[] {
  const out = hits(g).filter(id => id !== g.tonight.turned && (byId(g, id).role !== 'tough' || g.wound?.id === id));
  if (g.wound?.night === g.night && g.wound.id !== g.tonight.protect) out.push(g.wound.id);
  return uniq(out).filter(id => byId(g, id).alive);
}

// ---------- Deaths and endings ----------

const CAUSE: Record<Cause, string> = {
  wolves: 'was eaten by the werewolves', poison: 'was poisoned by the Witch', wound: 'died of last night’s wounds', grief: 'died of grief for their Lover',
  hunter: 'was shot by the Hunter', vote: 'was executed by the village', narrator: 'was removed by the narrator',
};

function kill(g: Game, id: string, cause: Cause) {
  const p = byId(g, id);
  if (!p.alive) return;
  p.alive = false;
  g.news.push({ id, cause });
  say(g, `${p.name} (${p.role ? ROLES[p.role].name : 'unknown'}) ${CAUSE[cause]}.`, [id]);
  if (p.role === 'cub' && cause !== 'wolves') { g.doubleNight = g.night + 1; say(g, 'The Wolf Cub is dead, so the pack takes two victims next night.'); }
  if (p.role === 'diseased' && cause === 'wolves') { g.sickNight = g.night + 1; say(g, 'The pack ate the Diseased and can’t eat anyone next night.'); }
  if (p.role === 'tanner') say(g, `${p.name} got the Tanner’s wish and wins.`, [id]);
  if (p.role === 'hunter') g.hunters.push(id);
  if (g.lovers.includes(id)) {
    const other = g.lovers.find(x => x !== id)!;
    if (g.exiled === other) g.griefDue.push(other);
    else kill(g, other, 'grief');
  }
}

function dawn(g: Game) {
  const t = g.tonight, eaten = hits(g), doomed = dying(g);
  g.silenced = g.exiled = undefined;
  g.news = [];
  g.griefDue.splice(0).forEach(id => kill(g, id, 'grief'));
  // Work out every death before applying any, so one death can't change another.
  const deaths: [string, Cause][] = doomed.filter(id => id !== t.heal).map(id => [id, g.wound?.id === id && g.wound.night === g.night ? 'wound' : 'wolves']);
  if (t.poison && t.poison !== t.protect) deaths.push([t.poison, 'poison']);
  if (g.wound?.night === g.night) g.wound = undefined;
  const tough = eaten.find(id => byId(g, id).role === 'tough' && !doomed.includes(id));
  deaths.forEach(([id, c]) => kill(g, id, c));
  if (tough && byId(g, tough).alive) {
    g.wound = { id: tough, night: g.night + 1 };
    say(g, `${nameOf(g, tough)} (Tough Guy) was attacked and will die tomorrow night.`, [tough]);
  }
  g.lastProtected = t.protect;
  if (t.silence && byId(g, t.silence).alive) g.silenced = t.silence;
  if (t.exile && byId(g, t.exile).alive) g.exiled = t.exile;
  if (!g.news.length) say(g, 'Nobody died.');
  g.phase = 'dawn';
  settle(g);
}

/** Checks for an ending, but only once every Hunter shot is done. */
function settle(g: Game) {
  g.result = undefined;
  g.parity = false;
  if (g.hunters.length) return;
  const up = living(g), wolves = up.filter(isWolf), rest = up.filter(p => !isWolf(p));
  const lone = up.find(p => p.role === 'lonewolf');
  if (!up.length) return finish(g, 'none');
  if (up.length === 2 && crossLovers(g) && up.every(p => g.lovers.includes(p.id))) return finish(g, 'lovers');
  if (lone && wolves.length === 1 && rest.length <= 1) return finish(g, 'lone');
  if (!wolves.length) return finish(g, 'village');
  if (!rest.length) return finish(g, 'wolves');
  if (g.config.options.cultEnds && holder(g, 'cultleader') && up.every(p => g.cult.includes(p.id))) return finish(g, 'cult');
  g.parity = wolves.length >= rest.length;
}

function finish(g: Game, side: Result['side']) {
  const cross = crossLovers(g) ? g.lovers : [];
  const won = (p: Player) => {
    if (p.role === 'tanner') return !p.alive;
    if (p.role === 'cultleader') return !!living(g).length && living(g).every(x => g.cult.includes(x.id));
    if (cross.includes(p.id)) return side === 'lovers';
    if (p.role === 'lonewolf') return side === 'lone';
    if (side === 'wolves') return onWolfSide(p);
    return side === 'village' && !onWolfSide(p);
  };
  g.result = { side, winners: g.players.filter(won).map(p => p.id) };
}

// ---------- Day ----------

export const voters = (g: Game) => living(g).filter(p => p.id !== g.exiled);
export const forcedVote = (p: Player): boolean | null => (p.role === 'idiot' ? true : p.role === 'pacifist' ? false : null);
const weight = (p: Player) => (p.role === 'mayor' ? 2 : 1);
/** Adds up votes to execute, including the Mayor's double and the two locked votes. */
export function tally(g: Game, yes: string[]) {
  const all = voters(g), sum = (ps: Player[]) => ps.reduce((n, p) => n + weight(p), 0);
  const total = sum(all), votes = sum(all.filter(p => forcedVote(p) ?? yes.includes(p.id)));
  return { votes, total, needed: Math.floor(total / 2) + 1 };
}

export function accuseBlocked(g: Game, id: string, part: 'target' | 'by' | 'second', so: { target?: string; by?: string } = {}): string | null {
  const p = byId(g, id);
  if (!p.alive) return `${p.name} is out of the game.`;
  if (g.exiled === id) return `${p.name} is away from the village today.`;
  if (part !== 'target' && so.target === id) return `${p.name} is the one being accused.`;
  if (part === 'second' && so.by === id) return `${p.name} made the accusation. Someone else must second it.`;
  return null;
}
export const shotBlocked = (g: Game, id: string): string | null => accuseBlocked(g, id, 'target');

function execute(g: Game, id: string) {
  const p = byId(g, id);
  g.accused = undefined;
  g.news = [];
  g.phase = 'dusk';
  if (p.role === 'prince') {
    g.princeSaved = id;
    g.log.push({ time: 'day', n: g.night, text: `${p.name} was voted out, but is the Prince and survives.`, ids: [id] });
  } else kill(g, id, 'vote');
  settle(g);
}

// ---------- Actions ----------

const need = (ok: unknown, why: string) => { if (!ok) throw new Error(why); };
const allow = (g: Game, why: string | null, force?: boolean) => {
  if (!why) return;
  if (!force) throw new Error(why);
  say(g, `Narrator override: ${why}`);
};

function advance(g: Game) { g.at++; if (g.at >= g.steps.length) dawn(g); }

function pick(g: Game, ids: string[], force?: boolean) {
  const s = step(g)!, { min, max } = range(g, ids), t = g.tonight, id = ids[0] as string | undefined, who = names(g, ids);
  need(uniq(ids).length === ids.length, 'Choose different players.');
  need(ids.length <= max, `Choose at most ${max}.`);
  if (ids.length < min) allow(g, `This role must choose ${min === 1 ? 'a player' : `${min} players`}.`, force);
  ids.forEach(i => allow(g, blocked(g, i), force));
  const told = id ? answer(g, id) : null;
  switch (s.role) {
    case 'cupid': g.lovers = ids.length === 2 ? ids : []; if (ids.length) say(g, `Cupid linked ${who} as Lovers.`, ids); break;
    case 'bodyguard': t.protect = id; say(g, id ? `The Bodyguard protected ${who}.` : 'The Bodyguard protected nobody.', ids); break;
    case 'pack': {
      t.victims = ids;
      say(g, s.why === 'sick' ? 'The pack chose, but is too sick to eat.' : ids.length ? `The pack chose ${who}.` : 'The pack chose nobody.', ids);
      const cursed = hits(g).map(i => byId(g, i)).find(p => p.role === 'cursed' && !p.turned);
      if (cursed) { cursed.turned = true; t.turned = cursed.id; say(g, `${cursed.name} (Cursed) became a werewolf.`, [cursed.id]); }
      break;
    }
    case 'seer': case 'sorceress': case 'pi':
      if (s.role === 'pi') { if (id) g.piUsed = true; else { say(g, 'The P.I. waited.'); break; } }
      if (id) say(g, `${s.role === 'pi' ? 'The P.I.' : s.role === 'seer' ? 'The Seer' : 'The Sorceress'} checked ${who}: ${told?.yes ? 'yes' : 'no'}.`, ids);
      break;
    case 'spellcaster': t.silence = id; if (id) g.silencedEver.push(id); say(g, id ? `The Spellcaster silenced ${who} for the day.` : 'The Spellcaster silenced nobody.', ids); break;
    case 'hag': t.exile = id; say(g, id ? `The Old Hag sent ${who} away for the day.` : 'The Old Hag sent nobody away.', ids); break;
    case 'cultleader': if (id) { g.cult.push(id); say(g, `The Cult Leader recruited ${who}.`, ids); } break;
  }
  advance(g);
}

/** Applies one action to the game in place. Throws, with a message for the narrator, if a rule is broken. */
export function apply(g: Game, a: Action): void {
  const s = step(g);
  switch (a.t) {
    case 'identify': {
      need(s?.kind === 'identify', 'Nobody is being identified now.');
      need(uniq(a.ids).length === s!.count, `Choose exactly ${s!.count}.`);
      a.ids.forEach(i => { const why = blocked(g, i); need(!why, why ?? ''); });
      a.ids.forEach(i => { byId(g, i).role = s!.role as RoleId; });
      fillVillagers(g);
      return advance(g);
    }
    case 'pick': need(s?.kind === 'pick', 'Nobody is choosing now.'); return pick(g, a.ids, a.force);
    case 'witch': {
      need(s?.kind === 'witch', 'The Witch is not awake.');
      if (a.heal) {
        need(!g.healUsed, 'The healing potion is already used.');
        need(dying(g).includes(a.heal), 'The Witch can only heal someone who is dying tonight.');
        g.healUsed = true; g.tonight.heal = a.heal; say(g, `The Witch healed ${nameOf(g, a.heal)}.`, [a.heal]);
      }
      if (a.poison) {
        need(!g.poisonUsed, 'The deadly potion is already used.');
        allow(g, blocked(g, a.poison), a.force);
        g.poisonUsed = true; g.tonight.poison = a.poison; say(g, `The Witch poisoned ${nameOf(g, a.poison)}.`, [a.poison]);
      }
      if (!a.heal && !a.poison) say(g, 'The Witch used no potion.');
      return advance(g);
    }
    case 'next':
      need(s && (s.kind === 'show' || s.kind === 'fake' || s.kind === 'note'), 'This step needs a choice first.');
      return advance(g);
    case 'hunter': {
      need(g.hunters.length, 'No Hunter is choosing now.');
      if (a.id) allow(g, shotBlocked(g, a.id), a.force);
      g.hunters.shift();
      if (a.id) kill(g, a.id, 'hunter'); else say(g, 'The Hunter held fire.');
      return settle(g);
    }
    case 'parity':
      need(g.parity, 'The werewolves do not equal the others.');
      g.parity = false;
      if (a.end) finish(g, 'wolves');
      return;
    case 'continue': {
      need(g.phase === 'dawn' || g.phase === 'dusk', 'Nothing to continue.');
      need(!g.hunters.length, 'The Hunter must choose first.');
      need(!g.parity, 'Decide whether the werewolves have won first.');
      if (g.result) { g.phase = 'over'; return; }
      if (g.phase === 'dawn') { g.phase = 'day'; return; }
      return nightfall(g);
    }
    case 'accuse': {
      need(g.phase === 'day' && !g.accused, 'You can’t accuse anyone now.');
      allow(g, accuseBlocked(g, a.target, 'target'), a.force);
      allow(g, accuseBlocked(g, a.by, 'by', a), a.force);
      allow(g, accuseBlocked(g, a.second, 'second', a), a.force);
      g.accused = { target: a.target, by: a.by, second: a.second };
      return say(g, `${nameOf(g, a.by)} accused ${nameOf(g, a.target)}, seconded by ${nameOf(g, a.second)}.`, [a.target]);
    }
    case 'vote': {
      need(g.phase === 'day' && g.accused, 'An accusation and a second are needed before a vote.');
      const id = g.accused!.target, r = tally(g, a.yes);
      say(g, `${r.votes} of ${r.total} votes to execute ${nameOf(g, id)} (${r.needed} needed).`, [id]);
      if (r.votes >= r.needed) return execute(g, id);
      g.accused = undefined;
      return;
    }
    case 'point': {
      need(g.phase === 'day', 'You can’t vote now.');
      const rows = Object.entries(a.tally).filter(([, n]) => n > 0).sort((x, y) => y[1] - x[1]);
      need(rows.length, 'Count at least one vote.');
      rows.forEach(([id]) => { const why = accuseBlocked(g, id, 'target'); need(!why, why ?? ''); });
      need(rows.reduce((n, r) => n + r[1], 0) <= tally(g, []).total, 'That is more votes than there are voters.');
      need(rows.length < 2 || rows[0][1] > rows[1][1], 'It’s a tie. Vote again between the tied players.');
      say(g, `The village pointed at ${nameOf(g, rows[0][0])} (${rows[0][1]} votes).`, [rows[0][0]]);
      return execute(g, rows[0][0]);
    }
    case 'sleep':
      need(g.phase === 'day', 'It isn’t day.');
      need(!g.accused, 'Finish the vote first.');
      say(g, 'The village executed nobody.');
      return nightfall(g);
    case 'fix': {
      need(g.phase !== 'night' && g.phase !== 'over', 'Use Undo at night. Fixes are for the day.');
      const p = byId(g, a.id);
      if (a.op === 'role' && a.role) { p.role = a.role; p.turned = false; say(g, `Narrator fix: ${p.name} is the ${ROLES[a.role].name}.`, [p.id]); }
      if (a.op === 'revive') { p.alive = true; g.news = g.news.filter(x => x.id !== p.id); g.hunters = g.hunters.filter(x => x !== p.id); say(g, `Narrator fix: ${p.name} is back in the game.`, [p.id]); }
      if (a.op === 'kill') kill(g, p.id, 'narrator');
      if (g.accused && [g.accused.target, g.accused.by, g.accused.second].some(i => !byId(g, i).alive)) g.accused = undefined;
      settle(g);
      // A death during the day may need a Hunter shot or an ending, which dusk handles.
      if (g.phase === 'day' && (g.hunters.length || g.result || g.parity)) g.phase = 'dusk';
      return;
    }
  }
}

function nightfall(g: Game) {
  g.night++;
  Object.assign(g, { phase: 'night', at: 0, tonight: { victims: [] }, news: [], princeSaved: undefined, silenced: undefined, exiled: undefined, accused: undefined });
  g.steps = buildSteps(g);
  if (!g.steps.length) dawn(g);
}

/** Rebuilds a game from its actions. Undo is just replaying one action fewer. */
export function play(config: Config, actions: Action[]): Game {
  const g = newGame(config);
  actions.forEach(a => apply(g, a));
  return g;
}

/**
 * Who jumps for joy after this vote: everyone still in the game when the village executes a werewolf,
 * or the living werewolves when one of them is voted on and spared.
 */
export function cheering(g: Game, a: Action): string[] {
  const target = a.t === 'vote' ? g.accused?.target : a.t === 'point' ? Object.entries(a.tally).sort((x, y) => y[1] - x[1])[0]?.[0] : undefined;
  if (!target || !isWolf(byId(g, target))) return [];
  const after = structuredClone(g);
  try { apply(after, a); } catch { return []; }
  const alive = after.players.filter(p => p.alive);
  return (byId(after, target).alive ? (a.t === 'vote' ? alive.filter(isWolf) : []) : alive).map(p => p.id);
}
