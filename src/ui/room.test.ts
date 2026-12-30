import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_OPTIONS, type Action, type Config } from '../engine/game';
import type { FromHost, ToHost } from '../wire';
import { keepClaims, makeRoom, readRoom, type Dial } from './room';

const print = (c: string) => c.repeat(64), config: Config = {
  seats: (['seer', 'werewolf', 'villager', 'villager', 'villager'] as const).map((role, i) => ({ id: 'p' + i, name: 'ABCDE'[i], color: '#ffffff', role })),
  deck: { seer: 1, werewolf: 1, villager: 3 }, options: DEFAULT_OPTIONS,
};
const atSeer: Action[] = [{ t: 'next' }];
let disk: Record<string, unknown>, sent: FromHost[], on: Parameters<Dial>[0], stopped: number;
const dial: Dial = h => { on = h; return { send: m => { sent.push(structuredClone(m)); return true; }, stop: () => { stopped++; } }; };
const make = () => makeRoom(dial, { load: k => structuredClone(disk[k] ?? null), save: (k, v) => { if (v == null) delete disk[k]; else disk[k] = structuredClone(v); } });
const last = <T extends FromHost['t']>(t: T) => sent.filter(m => m.t === t).at(-1) as Extract<FromHost, { t: T }>;
const hear = (m: ToHost) => on.message(m);
beforeEach(() => { disk = {}; sent = []; stopped = 0; });

function started() {
  const r = make();
  r.publish({ config, actions: [], dealt: false, started: false }); r.open('only the narrator'); on.open(); hear({ t: 'opened', room: 'a'.repeat(32) });
  hear({ t: 'claims', claims: { p0: print('a'), p1: print('b') }, online: ['p0'] });
  r.reset('everyone'); r.publish({ config, actions: atSeer, dealt: true, started: true });
  return r;
}

describe('the narrator’s side of the room', () => {
  it('opens with a secret, then sends names and one view per player', () => {
    const r = started();
    expect(sent[0]).toMatchObject({ t: 'open', code: 'only the narrator', dealt: false });
    expect((sent[0] as any).secret).toMatch(/^[a-f0-9]{64}$/);
    expect(last('names')).toMatchObject({ dealt: true, names: [{ id: 'p0', name: 'A', color: '#ffffff' }, {}, {}, {}, {}] });
    expect(JSON.stringify(last('names'))).not.toContain('seer');
    expect(Object.keys(last('views').views)).toEqual(['p0', 'p1', 'p2', 'p3', 'p4']);
    expect(r.get()).toMatchObject({ on: true, room: 'a'.repeat(32), online: ['p0'] });
  });

  it('checks in every few minutes, so a long discussion doesn’t put the server to sleep', () => {
    vi.useFakeTimers();
    try {
      const r = started(), pings = () => sent.filter(m => m.t === 'ping').length;
      vi.advanceTimersByTime(14 * 60_000); expect(pings()).toBeGreaterThanOrEqual(3);
      const n = pings(); r.close(); vi.advanceTimersByTime(60 * 60_000); expect(pings()).toBe(n);
    } finally { vi.useRealTimers(); }
  });

  it('takes a choice, shows the player it arrived, and ignores a late one', () => {
    const r = started(), { turn } = last('views').views.p0.ask!;
    hear({ t: 'choice', id: 'p0', choice: { turn, ids: ['p1'] } });
    expect(last('views').views.p0.ask!.sent).toEqual(['p1']);
    hear({ t: 'choice', id: 'p0', choice: { turn: 'old', ids: ['p2'] } });
    expect(r.get().play.choices.p0.ids).toEqual(['p1']);
  });

  it('carries on after a refresh, mid-pause and mid-vote', () => {
    const r = started(), { turn } = last('views').views.p0.ask!, { secret } = sent[0] as any;
    hear({ t: 'choice', id: 'p0', choice: { turn, ids: ['p1'] } });
    r.setPlay(p => ({ ...p, paused: true, voting: true }));
    sent = [];
    const again = make();
    expect(again.get().play).toEqual(r.get().play);
    again.resume(); on.open(); again.publish({ config, actions: [...atSeer, { t: 'pick', ids: ['p1'] }], dealt: true, started: true });
    hear({ t: 'opened', room: 'a'.repeat(32) });
    expect(sent[0]).toMatchObject({ t: 'open', secret, claims: { p0: print('a'), p1: print('b') } });
    expect(last('views').views.p0.read).toBe('Night 1: B is a werewolf.');
  });

  it('sends nothing halfway through a step that changes both the game and the pause', () => {
    const r = started(); sent = [];
    r.setPlay(p => ({ ...p, paused: true }), true); // the narrator confirms: the pause comes first…
    expect(sent).toEqual([]);
    r.publish({ config, actions: [...atSeer, { t: 'pick', ids: ['p1'] }], dealt: true, started: true }); // …then the game
    expect(sent.map(m => m.t)).toEqual(['views']);
    expect(last('views').views.p0.read).toBe('Night 1: B is a werewolf.');
  });

  it('resends everything when the connection comes back', () => {
    started(); sent = []; on.state('lost'); on.state('open'); on.open(); hear({ t: 'opened', room: 'a'.repeat(32) });
    expect(sent.map(m => m.t)).toEqual(['open', 'views']);
    expect(sent[0]).toMatchObject({ dealt: true });
  });

  it('stops, rather than fighting, when another tab takes over or the room closes', () => {
    const r = started(); hear({ t: 'replaced' });
    expect([r.get().link, stopped]).toEqual(['replaced', 1]);
    const r2 = started(); hear({ t: 'closed' });
    expect([r2.get().link, stopped]).toEqual(['off', 2]);
  });

  it('keeps requests to join until they are answered or withdrawn', () => {
    const r = started();
    hear({ t: 'asking', ask: 'x', id: 'p2' }); hear({ t: 'asking', ask: 'y', id: 'p3' });
    expect(r.get().asking).toEqual([{ ask: 'x', id: 'p2' }, { ask: 'y', id: 'p3' }]);
    r.answer('x', true); hear({ t: 'gone', ask: 'y' });
    expect(r.get().asking).toEqual([]); expect(last('let')).toEqual({ t: 'let', ask: 'x', ok: true });
  });

  it('can be reopened after closing, with the same link and names', () => {
    const r = started(), { secret } = sent[0] as any; r.close();
    expect(last('close')).toBeTruthy(); expect(r.get()).toMatchObject({ link: 'off', on: true });
    sent = []; const again = make(); again.publish({ config, actions: atSeer, dealt: true, started: true }); again.resume();
    expect(sent).toEqual([]); // closed on purpose, so a refresh doesn't reopen it
    again.takeOver(); on.open();
    expect(sent[0]).toMatchObject({ t: 'open', secret, claims: { p0: print('a'), p1: print('b') } });
  });

  it('explains a wrong passcode and forgets it', () => {
    const r = make(); r.publish({ config, actions: [], dealt: false, started: false }); r.open('nope'); on.open(); hear({ t: 'error', why: 'That isn’t the narrator passcode.' });
    expect(r.get()).toMatchObject({ on: false, link: 'off', error: 'That isn’t the narrator passcode.' });
    expect(disk['mk-room']).toBeUndefined();
  });
});

describe('saved rooms', () => {
  it('drops claims for players who have left', () => { expect(keepClaims({ a: 'x', b: 'y' }, [{ id: 'b', name: 'B', color: '' }])).toEqual({ b: 'y' }); });
  it('starts over if what was saved is damaged', () => {
    const good = { secret: print('c'), code: 'x', claims: {}, seen: [], play: { night: 'closed', paused: false, voting: false, round: 0, choices: {} } };
    expect(readRoom(good)).toEqual(good);
    for (const bad of [null, 3, {}, { ...good, secret: 'short' }, { ...good, play: { ...good.play, night: 'loud' } }, { ...good, claims: { a: 1 } }, { ...good, play: { ...good.play, choices: { a: { turn: 1 } } } }]) expect(readRoom(bad)).toBeNull();
  });
});
