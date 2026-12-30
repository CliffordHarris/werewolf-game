import { ENDING, nightfall } from './script.ts';
import { ROLES, ROLE_IDS, type RoleId } from './roles.ts';
import { DEFAULT_OPTIONS, apply, cheering, isWolf, newGame, play, step, type Action, type Cause, type Config, type Deck, type Game, type LogEntry, type Options, type Result, type Seat, type Step } from './game.ts';

export const LAYOUTS = ['oval', 'round', 'long'] as const;
export type Layout = (typeof LAYOUTS)[number];
export interface Chapter { title: string; lines: string[] }
export interface Fate { name: string; role: RoleId; wolf: boolean; won: boolean; died?: { cause: Cause; time: 'night' | 'day'; n: number; order: number } }

/** A finished game. The story, result and fates are stored as written, so later rule changes can't rewrite them. */
export interface GameRecord {
  id: string; startedAt: number; endedAt: number; layout: Layout;
  config: Config; actions: Action[];
  side: Result['side']; nights: number; story: Chapter[]; fates: Fate[];
}

export function chapters(log: LogEntry[]): Chapter[] {
  const out: Chapter[] = [];
  for (const l of log) {
    const title = `${l.time === 'night' ? 'Night' : 'Day'} ${l.n}`;
    if (out.at(-1)?.title !== title) out.push({ title, lines: [] });
    out.at(-1)!.lines.push(l.text);
  }
  return out;
}
export const storyText = (side: Result['side'], story: Chapter[]) =>
  [ENDING[side].title, ENDING[side].text, ...story.flatMap(c => ['', c.title, ...c.lines])].join('\n');

export function makeRecord(id: string, startedAt: number, endedAt: number, layout: Layout, config: Config, actions: Action[]): GameRecord {
  const g = newGame(config), died = new Map<string, NonNullable<Fate['died']>>();
  let order = 0;
  const watch = () => {
    // News lists deaths in the order they happened.
    for (const { id: who, cause } of g.news) if (!died.has(who)) died.set(who, { cause, time: g.phase === 'dawn' ? 'night' : 'day', n: g.night, order: order++ });
    for (const p of g.players) if (p.alive) died.delete(p.id);
  };
  watch();
  for (const a of actions) { apply(g, a); watch(); }
  if (g.phase !== 'over' || !g.result) throw new Error('This game isn’t finished.');
  return {
    id, startedAt, endedAt, layout, config, actions, side: g.result.side, nights: g.night, story: chapters(g.log),
    fates: g.players.map(p => ({ name: p.name, role: p.role!, wolf: isWolf(p), won: g.result!.winners.includes(p.id), died: died.get(p.id) })),
  };
}

// ---------- Replay ----------

export interface Frame { game: Game; title: string; lines: string[]; acting?: Step; cheer?: string[] }
const titleOf = (g: Game) => (g.phase === 'over' ? 'The end' : g.phase === 'dawn' ? `Dawn of day ${g.night}` : g.phase === 'dusk' ? `Evening of day ${g.night}` : `${g.phase === 'night' ? 'Night' : 'Day'} ${g.night}`);

/** Scenes for watching a game back, or null if today's rules no longer play it out the same way. */
export function frames(r: GameRecord): Frame[] | null {
  try {
    const end = play(r.config, r.actions);
    if (end.phase !== 'over' || end.result?.side !== r.side || JSON.stringify(chapters(end.log)) !== JSON.stringify(r.story)) return null;
    // Show everyone's card from the start, even if the narrator only learned it during night one.
    const cards = new Map(end.players.map(p => [p.id, p.role]));
    const shot = (g: Game) => { const c = structuredClone(g); for (const p of c.players) p.role ??= cards.get(p.id) ?? null; return c; };
    const g = newGame(r.config), out: Frame[] = [{ game: shot(g), title: 'Night 1', lines: [nightfall(g)] }];
    if (g.phase === 'dawn') out.push({ game: shot(g), title: titleOf(g), lines: g.log.map(l => l.text) });
    for (const a of r.actions) {
      const from = g.log.length, was = g.phase, acting = step(g), cheer = cheering(g, a);
      let split = from;
      if (was === 'night' && g.at === g.steps.length - 1) {
        // The last choice of the night also triggers dawn. Show the choice first, then the sunrise.
        const before = structuredClone(g);
        before.steps.push({ role: 'pack', kind: 'note' });
        apply(before, a);
        split = before.log.length;
        if (split > from) out.push({ game: shot(before), title: titleOf(before), lines: before.log.slice(from).map(l => l.text), acting });
      }
      apply(g, a);
      const lines = g.log.slice(split).map(l => l.text);
      if (g.phase === 'over') lines.push(ENDING[g.result!.side].title + '.', ENDING[g.result!.side].text);
      else if (g.phase === 'night' && was !== 'night') lines.push(nightfall(g));
      if (lines.length) out.push({ game: shot(g), title: titleOf(g), lines, cheer, acting: g.phase === 'night' && was === 'night' ? acting : undefined });
    }
    return out;
  } catch { return null; }
}

// ---------- Stats ----------

export interface PlayerStats { name: string; games: number; wins: number; wolfGames: number; wolfWins: number; eatenFirst: number; survived: number }
export interface Stats { games: number; village: number; wolves: number; other: number; players: PlayerStats[]; awards: { title: string; names: string[]; detail: string }[] }

export function stats(records: GameRecord[]): Stats {
  const people = new Map<string, PlayerStats>();
  for (const r of [...records].sort((a, b) => a.endedAt - b.endedAt)) {
    const eaten = r.fates.filter(f => f.died?.cause === 'wolves').sort((a, b) => a.died!.order - b.died!.order)[0];
    for (const f of r.fates) {
      const name = f.name.trim(), key = name.toLowerCase();
      if (/^player \d+$/.test(key)) continue; // unnamed seats aren't the same person each time
      const p = people.get(key) ?? { name, games: 0, wins: 0, wolfGames: 0, wolfWins: 0, eatenFirst: 0, survived: 0 };
      p.name = name; p.games++; p.wins += +f.won; p.wolfGames += +f.wolf; p.wolfWins += +(f.wolf && f.won); p.eatenFirst += +(f === eaten); p.survived += +!f.died;
      people.set(key, p);
    }
  }
  const players = [...people.values()].sort((a, b) => b.games - a.games || b.wins - a.wins || a.name.localeCompare(b.name));
  const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
  const awards: Stats['awards'] = [];
  const award = (title: string, score: (p: PlayerStats) => number, detail: (n: number) => string) => {
    const top = Math.max(0, ...players.map(score)), names = players.filter(p => score(p) === top).map(p => p.name);
    if (top && names.length <= 3) awards.push({ title, names, detail: detail(top) });
  };
  award('Wolf bait', p => p.eatenFirst, n => `Eaten first ${times(n)}`);
  award('Top wolf', p => p.wolfWins, n => `Won as a werewolf ${times(n)}`);
  award('Survivor', p => p.survived, n => `Lived to the end ${times(n)}`);
  award('Most wins', p => p.wins, n => `Won ${times(n)}`);
  const count = (s: Result['side']) => records.filter(r => r.side === s).length;
  const village = count('village'), wolves = count('wolves');
  return { games: records.length, village, wolves, other: records.length - village - wolves, players, awards };
}

// ---------- Backup files ----------

export interface VillageBackup { name: string; setup: { seats: Seat[]; deck: Deck; options: Options; layout: Layout; preset: 'first' | 'classic' | 'secrets' | null; assign: 'night' | 'now' | 'show'; phones?: { on: boolean; night: 'closed' | 'everyone' } } }
export interface Backup { app: 'moonkeeper'; version: 1; games: GameRecord[]; villages: VillageBackup[] }

// A backup can come from anyone, so every value is checked and copied field by field.
type Raw = Record<string, unknown>;
const bad = (): never => { throw new Error('bad'); };
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? v as Raw : bad());
const arr = (v: unknown, max: number): unknown[] => (Array.isArray(v) && v.length <= max ? v : bad());
const str = (v: unknown, max: number): string => (typeof v === 'string' && v.length <= max ? v : bad());
const num = (v: unknown, lo: number, hi: number): number => (typeof v === 'number' && v >= lo && v <= hi ? v : bad());
const bool = (v: unknown): boolean => (typeof v === 'boolean' ? v : bad());
const one = <T extends string>(v: unknown, of: readonly T[]): T => (of.includes(v as T) ? v as T : bad());
const role = (v: unknown): RoleId => one(v, ROLE_IDS);
const SIDES = Object.keys(ENDING) as Result['side'][];
const CAUSES: Cause[] = ['wolves', 'poison', 'wound', 'grief', 'hunter', 'vote', 'narrator'];
const DATE = 8.64e15;

const seats = (v: unknown): Seat[] => arr(v, 40).map(x => { const s = obj(x); return { id: str(s.id, 40), name: str(s.name, 40), color: /^#[0-9a-f]{6}$/i.test(str(s.color, 7)) ? s.color as string : bad(), role: s.role == null ? null : role(s.role) }; });
const deck = (v: unknown): Deck => Object.fromEntries(Object.entries(obj(v)).map(([k, n]) => [role(k), num(n, 0, ROLES[role(k)].max)]));
const options = (v: unknown): Options => { const o = { ...DEFAULT_OPTIONS, ...obj(v) }; return {
  reveal: one(o.reveal, ['role', 'side', 'none']), vote: one(o.vote, ['thumbs', 'pointing']), tone: one(o.tone, ['plain', 'story']),
  firstNightKill: bool(o.firstNightKill), seerFirstNight: bool(o.seerFirstNight), cultEnds: bool(o.cultEnds),
  dayTime: num(o.dayTime, 0, 7200), defenceTime: num(o.defenceTime, 0, 7200), wolfTime: num(o.wolfTime, 0, 7200),
}; };
const ids = (v: unknown) => arr(v, 40).map(i => str(i, 40));
const maybe = <T>(v: unknown, f: (v: unknown) => T): T | undefined => (v === undefined ? undefined : f(v));
function action(v: unknown): Action {
  const a = obj(v), id = (x: unknown) => str(x, 40), force = maybe(a.force, bool);
  const t = one(a.t, ['identify', 'pick', 'witch', 'next', 'hunter', 'parity', 'continue', 'accuse', 'vote', 'point', 'sleep', 'fix'] as const);
  switch (t) {
    case 'identify': return { t, ids: ids(a.ids) };
    case 'pick': return { t, ids: ids(a.ids), force };
    case 'witch': return { t, heal: maybe(a.heal, id), poison: maybe(a.poison, id), force };
    case 'hunter': return { t, id: maybe(a.id, id), force };
    case 'parity': return { t, end: bool(a.end) };
    case 'accuse': return { t, target: id(a.target), by: id(a.by), second: id(a.second), force };
    case 'vote': return { t, yes: ids(a.yes) };
    case 'point': return { t, tally: Object.fromEntries(Object.entries(obj(a.tally)).map(([k, n]) => [id(k), num(n, 0, 99)])) };
    case 'fix': return { t, id: id(a.id), op: one(a.op, ['kill', 'revive', 'role']), role: maybe(a.role, role) };
    default: return { t };
  }
}
/** Drops undefined fields, so a checked copy matches the original exactly. */
const tidy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
/** Checks and copies one game. Throws if anything about it is wrong. */
export function readGame(v: unknown): GameRecord {
  const r = obj(v), c = obj(r.config);
  return tidy({
    id: str(r.id, 40), startedAt: num(r.startedAt, 0, DATE), endedAt: num(r.endedAt, 0, DATE), layout: one(r.layout, LAYOUTS),
    config: { seats: seats(c.seats), deck: deck(c.deck), options: options(c.options) }, actions: arr(r.actions, 5000).map(action),
    side: one(r.side, SIDES), nights: num(r.nights, 1, 1000),
    story: arr(r.story, 2000).map(x => { const s = obj(x); return { title: str(s.title, 60), lines: arr(s.lines, 500).map(l => str(l, 500)) }; }),
    fates: arr(r.fates, 40).map(x => { const f = obj(x); return { name: str(f.name, 40), role: role(f.role), wolf: bool(f.wolf), won: bool(f.won), died: maybe(f.died, y => { const d = obj(y); return { cause: one(d.cause, CAUSES), time: one(d.time, ['night', 'day']), n: num(d.n, 1, 1000), order: num(d.order, 0, 1000) }; }) }; }),
  });
}
function village(v: unknown): VillageBackup {
  const x = obj(v), s = obj(x.setup), list = seats(s.seats);
  if (list.length < 5) bad();
  return tidy({ name: str(x.name, 40), setup: { seats: list, deck: deck(s.deck), options: options(s.options), layout: one(s.layout, LAYOUTS), preset: s.preset == null ? null : one(s.preset, ['first', 'classic', 'secrets']), assign: one(s.assign, ['night', 'now', 'show']), phones: maybe(s.phones, p => { const o = obj(p); return { on: bool(o.on), night: one(o.night, ['closed', 'everyone']) }; }) } });
}

export const makeBackup = (games: GameRecord[], villages: VillageBackup[]): Backup => ({ app: 'moonkeeper', version: 1, games, villages });

/** Reads a backup file. Damaged entries are skipped and counted, never half-loaded. */
export function readBackup(text: string): { games: GameRecord[]; villages: VillageBackup[]; skipped: number } {
  let b: Raw;
  try { b = obj(JSON.parse(text)); } catch { throw new Error('That file isn’t a Moonkeeper backup.'); }
  if (b.app !== 'moonkeeper') throw new Error('That file isn’t a Moonkeeper backup.');
  if (b.version !== 1) throw new Error('That backup was made by a newer version of Moonkeeper.');
  let skipped = 0;
  const each = <T,>(v: unknown, f: (x: unknown) => T): T[] => (Array.isArray(v) ? v : []).flatMap(x => { try { return [f(x)]; } catch { skipped++; return []; } });
  return { games: each(b.games, readGame), villages: each(b.villages, village), skipped };
}
