import { describe, expect, it } from 'vitest';
import { DEFAULT_OPTIONS, blocked, newGame, apply, range, step, voters, type Action, type Config } from './game.ts';
import { frames, makeBackup, makeRecord, readBackup, stats, type GameRecord } from './history.ts';
import type { RoleId } from './roles.ts';

const NAMES = ['Ana', 'Ben', 'Cy', 'Dee', 'Eli', 'Flo', 'Jo'];
const config = (known: boolean, extra: Partial<typeof DEFAULT_OPTIONS> = {}): Config => {
  const roles: RoleId[] = ['werewolf', 'seer', 'hunter', 'villager', 'villager', 'villager', 'villager'];
  return { seats: roles.map((role, i) => ({ id: 'p' + i, name: NAMES[i], color: '#ff8800', role: known ? role : null })), deck: { werewolf: 1, seer: 1, hunter: 1, villager: 4 }, options: { ...DEFAULT_OPTIONS, ...extra } };
};
/** Night 1 passes, nobody is voted out, Dee is eaten, then Ana the werewolf is voted out. */
function played(known = true, id = 'g1', end = 2000): GameRecord {
  const c = config(known), g = newGame(c), done: Action[] = [];
  const go = (a: Action) => { apply(g, a); done.push(a); };
  const night = (victim: string) => { while (g.phase === 'night') { const s = step(g)!;
    if (s.kind === 'identify') go({ t: 'identify', ids: [({ werewolf: 'p0', seer: 'p1', hunter: 'p2' } as Record<string, string>)[s.role]] });
    else if (s.kind === 'pick') go({ t: 'pick', ids: s.role === 'pack' ? [victim] : [g.players.find(p => !blocked(g, p.id))!.id].slice(0, Math.max(1, range(g).min)) });
    else go({ t: 'next' }); } };
  night('p3'); go({ t: 'continue' }); go({ t: 'sleep' }); night('p3'); go({ t: 'continue' });
  go({ t: 'accuse', target: 'p0', by: 'p1', second: 'p2' }); go({ t: 'vote', yes: voters(g).map(p => p.id) }); go({ t: 'continue' });
  return makeRecord(id, 1000, end, 'oval', c, done);
}

describe('records', () => {
  it('keeps the result, story and each player’s fate', () => {
    const r = played();
    expect([r.side, r.nights]).toEqual(['village', 2]);
    expect(r.story.map(c => c.title)).toEqual(['Night 1', 'Day 1', 'Night 2', 'Day 2']);
    expect(r.fates[3]).toEqual({ name: 'Dee', role: 'villager', wolf: false, won: true, died: { cause: 'wolves', time: 'night', n: 2, order: 0 } });
    expect(r.fates[0]).toMatchObject({ wolf: true, won: false, died: { cause: 'vote', time: 'day', order: 1 } });
    expect(r.fates[1].died).toBeUndefined();
  });
  it('refuses unfinished games', () => expect(() => makeRecord('x', 0, 0, 'oval', config(true), [])).toThrow('finished'));
});

describe('replay', () => {
  it('tells the whole story once, in order, with every card shown from the start', () => {
    for (const known of [true, false]) {
      const r = played(known), f = frames(r)!;
      const told = f.flatMap(x => x.lines), story = r.story.flatMap(c => c.lines);
      expect(told.filter(l => story.includes(l))).toEqual(story);
      expect(f[0].game.players.map(p => p.role)).toEqual(r.fates.map(x => x.role));
      expect(f.at(-1)!.title).toBe('The end');
    }
  });
  it('shows the last night choice before the sunrise', () => {
    const f = frames(played())!, i = f.findIndex(x => x.title === 'Dawn of day 2');
    expect(f[i].lines).toEqual(['Dee (Villager) was eaten by the werewolves.']);
    expect(f[i - 1]).toMatchObject({ title: 'Night 2', acting: { role: 'seer' } });
    expect(f[i - 1].game.players[3].alive).toBe(true);
  });
  it('declines when the rules would now tell a different story', () => {
    const r = played(); r.story[0].lines[0] = 'Something else happened.';
    expect(frames(r)).toBeNull();
    expect(frames({ ...played(), actions: [{ t: 'sleep' }] })).toBeNull();
  });
});

describe('stats', () => {
  it('counts wins, wolves, first victims and survivors, ignoring capitals and unnamed seats', () => {
    const a = played(true, 'a', 1), b = played(true, 'b', 2);
    b.fates[3].name = ' dee '; b.fates[6].name = 'Player 7';
    const s = stats([b, a]), dee = s.players.find(p => p.name === 'dee')!;
    expect(s).toMatchObject({ games: 2, village: 2, wolves: 0, other: 0 });
    expect(dee).toMatchObject({ games: 2, wins: 2, eatenFirst: 2, survived: 0 });
    expect(s.players.some(p => p.name === 'Player 7')).toBe(false);
    expect(s.players.find(p => p.name === 'Ana')).toMatchObject({ wolfGames: 2, wolfWins: 0 });
    expect(s.awards[0]).toEqual({ title: 'Wolf bait', names: ['dee'], detail: 'Eaten first twice' });
  });
  it('is empty without games', () => expect(stats([])).toEqual({ games: 0, village: 0, wolves: 0, other: 0, players: [], awards: [] }));
});

describe('backups', () => {
  const setup = { ...config(false), layout: 'oval' as const, preset: null, assign: 'night' as const };
  it('round-trips games and villages exactly', () => {
    const games = [JSON.parse(JSON.stringify(played(false))) as GameRecord], villages = [{ name: 'Friday', setup }];
    const b = readBackup(JSON.stringify(makeBackup(games, villages)));
    expect(b).toEqual({ games, villages, skipped: 0 });
    expect(frames(b.games[0])).not.toBeNull();
  });
  it('keeps a village’s phone settings, and loads villages from before phones', () => {
    const phones = { on: true, night: 'everyone' as const }, read = (extra: object) => readBackup(JSON.stringify(makeBackup([], [{ name: 'x', setup: { ...setup, ...extra } }])));
    expect(read({ phones }).villages[0].setup.phones).toEqual(phones);
    expect(read({}).villages[0].setup.phones).toBeUndefined();
    expect(read({ phones: { on: true, night: 'loud' } })).toMatchObject({ villages: [], skipped: 1 });
  });
  it('rejects other files and newer versions', () => {
    for (const x of ['', 'null', '[]', '{}', '{"app":"other"}']) expect(() => readBackup(x)).toThrow('isn’t a Moonkeeper backup');
    expect(() => readBackup('{"app":"moonkeeper","version":2}')).toThrow('newer');
  });
  it('skips entries that could break or attack the page', () => {
    const evil = (f: (r: GameRecord) => void) => { const r = JSON.parse(JSON.stringify(played())) as GameRecord; f(r); return r; };
    const games = [
      evil(r => { r.config.seats[0].color = '"/><img src=x onerror=alert(1)>'; }), evil(r => { r.fates[0].role = 'constructor' as RoleId; }),
      evil(r => { r.actions.push({ t: 'fix', id: 'p1', op: 'role', role: 'toString' as RoleId }); }), evil(r => { r.endedAt = 'x' as unknown as number; }), evil(r => { r.side = 'x' as 'none'; }), played(),
    ];
    const b = readBackup(JSON.stringify(makeBackup(games, [{ name: 'x', setup: { ...setup, seats: [] } }])));
    expect([b.games.length, b.villages.length, b.skipped]).toEqual([1, 0, 6]);
  });
});
