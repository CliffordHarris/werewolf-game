import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { PhoneView } from '../src/engine/phone.ts';
import { WIRE, type FromHost, type FromPhone } from '../src/wire.ts';
import { Rooms, sameSite } from './room.ts';

const CODES = { group: 'full moon café', narrator: 'only the narrator' }, SECRET = 'a'.repeat(64), sha = (s: string) => createHash('sha256').update(s).digest('hex'), ROOM = sha(SECRET).slice(0, 32);
const NAMES = [{ id: 'a', name: 'Ana', color: '#ff0000' }, { id: 'b', name: 'Ben', color: '#00ff00' }, { id: 'c', name: 'Cy', color: '#0000ff' }];
const token = (n: number) => String(n).repeat(32), v = (me: string, title = 'Night 1') => ({ me, title }) as unknown as PhoneView;
let now = 0, rooms: Rooms;
beforeEach(() => { now = 1_000_000; rooms = new Rooms(CODES, () => now); });

function dial(r = rooms) {
  const got: any[] = [], s = { got, shut: false, last: () => got.at(-1), of: (t: string) => got.filter(m => m.t === t) };
  const c = r.connect({ send: x => { if (!s.shut) got.push(JSON.parse(x)); }, close: () => { if (!s.shut) { s.shut = true; c.closed(); } } });
  return Object.assign(s, { say: (m: FromHost | FromPhone | string) => c.message(typeof m === 'string' ? m : JSON.stringify(m)), drop: () => { s.shut = true; c.closed(); } });
}
function host(o: Partial<Extract<FromHost, { t: 'open' }>> = {}, r = rooms) { const h = dial(r); h.say({ t: 'open', wire: WIRE, secret: SECRET, code: CODES.narrator, names: NAMES, claims: {}, dealt: false, ...o }); return h; }
function phone(n: number, r = rooms) { const p = dial(r); p.say({ t: 'join', wire: WIRE, room: ROOM, token: token(n) }); return p; }
function playing() { const h = host(), a = phone(1), b = phone(2); a.say({ t: 'claim', id: 'a' }); b.say({ t: 'claim', id: 'b' }); h.say({ t: 'names', names: NAMES, dealt: true }); h.say({ t: 'views', views: { a: v('a'), b: v('b'), c: v('c') } }); return { h, a, b }; }

describe('opening a room', () => {
  it('needs the narrator passcode', () => {
    for (const code of [CODES.group, 'nope', '']) { const h = host({ code }); expect(h.last()).toEqual({ t: 'error', why: 'That isn’t the narrator passcode.' }); expect(h.shut).toBe(true); }
    expect(host().got[0]).toEqual({ t: 'opened', room: ROOM });
    for (const narrator of [undefined, 'short', CODES.group]) expect(host({ code: narrator ?? '' }, new Rooms({ ...CODES, narrator })).last().t).toBe('error');
  });

  it('slows down guessing, without locking out a room that is already open', () => {
    const h = host();
    for (let i = 0; i < 10; i++) host({ code: `guess ${i}`, secret: 'b'.repeat(64) });
    const late = host({ secret: 'c'.repeat(64) });
    expect(late.last()).toEqual({ t: 'error', why: 'Too many tries. Wait a minute, then try again.' });
    h.drop();
    expect(host().got[0].t).toBe('opened');
    now += 61_000;
    expect(host({ secret: 'c'.repeat(64) }).got[0].t).toBe('opened');
  });

  it('lets a newer tab take over, and tells the older one', () => {
    const { h, a } = playing(), h2 = host({ claims: h.of('claims').at(-1).claims, dealt: true });
    expect(h.last()).toEqual({ t: 'replaced' }); expect(h.shut).toBe(true);
    a.say({ t: 'choice', choice: { turn: '1.0', ids: ['b'] } });
    expect(h2.last()).toEqual({ t: 'choice', id: 'a', choice: { turn: '1.0', ids: ['b'] } });
  });

  it('ignores an older tab once a newer one has taken over', () => {
    let hear = (_: string) => {}; const old: string[] = [], c = rooms.connect({ send: x => old.push(x), close: () => {} }); hear = c.message; // a socket that is slow to close
    hear(JSON.stringify({ t: 'open', wire: WIRE, secret: SECRET, code: CODES.narrator, names: NAMES, claims: {}, dealt: false }));
    const h2 = host(), a = phone(1); a.say({ t: 'claim', id: 'a' });
    hear('{"t":"close"}');
    expect([h2.shut, a.shut]).toEqual([false, false]);
  });

  it('hears the narrator check in, without counting it as playing', () => {
    const { h, a } = playing();
    for (let i = 0; i < 13; i++) { now += 5 * 60_000; h.say({ t: 'ping' }); if (i < 11) expect(h.shut).toBe(false); rooms.sweep(); }
    expect([h.last(), a.last()]).toEqual([{ t: 'closed' }, { t: 'closed' }]);
  });

  it('gives a different room to a different secret', () => {
    host();
    expect(host({ secret: 'b'.repeat(64) }).got[0].room).not.toBe(ROOM);
    expect(host({ secret: ROOM }).last().t).toBe('error');
  });

  it('asks an out-of-date page to refresh', () => {
    expect(host({ wire: WIRE - 1 }).last()).toEqual({ t: 'error', why: 'Refresh this page to update it.' });
    const p = dial(); p.say({ t: 'join', wire: WIRE + 1, room: ROOM, token: token(1) });
    expect(p.last()).toEqual({ t: 'error', why: 'Refresh this page to update it.' });
  });
});

describe('taking a name', () => {
  it('gives a name to whoever taps first, and shows the other it is taken', () => {
    const h = host(), a = phone(1), b = phone(2);
    expect(a.last()).toMatchObject({ t: 'names', dealt: false, names: [{ id: 'a', taken: false }, { id: 'b' }, { id: 'c' }] });
    a.say({ t: 'claim', id: 'a' }); b.say({ t: 'claim', id: 'a' });
    expect(a.last()).toEqual({ t: 'mine', id: 'a', name: 'Ana', dealt: false });
    expect(b.last().names[0]).toMatchObject({ id: 'a', taken: true });
    expect(h.last()).toEqual({ t: 'claims', claims: { a: sha(token(1)) }, online: ['a'] });
    b.say({ t: 'claim', id: 'b' });
    expect(b.last().name).toBe('Ben');
  });

  it('lets a player give a name back before the deal, but not after', () => {
    const h = host(), a = phone(1);
    a.say({ t: 'claim', id: 'a' }); a.say({ t: 'release' });
    expect(a.last().t).toBe('names');
    a.say({ t: 'claim', id: 'b' }); h.say({ t: 'names', names: NAMES, dealt: true }); a.say({ t: 'release' });
    expect(h.of('claims').at(-1).claims).toEqual({ b: sha(token(1)) });
  });

  it('asks the narrator before handing over a name once cards are dealt', () => {
    const { h, a } = playing(), p = phone(3);
    p.say({ t: 'claim', id: 'a' });
    expect(p.last()).toEqual({ t: 'asking', name: 'Ana' });
    const { ask } = h.last();
    expect(h.last()).toMatchObject({ t: 'asking', id: 'a' });
    expect(p.of('view')).toEqual([]);
    h.say({ t: 'let', ask, ok: false });
    expect(p.last()).toEqual({ t: 'refused' });
    p.say({ t: 'claim', id: 'a' }); h.say({ t: 'let', ask: h.last().ask, ok: true });
    expect(p.last()).toEqual({ t: 'view', view: v('a') });
    expect(a.last().t).toBe('names'); // the old phone no longer has the name
  });

  it('withdraws a request when that phone leaves', () => {
    const { h } = playing(), p = phone(3);
    p.say({ t: 'claim', id: 'c' }); const { ask } = h.last(); p.drop();
    expect(h.of('gone')).toEqual([{ t: 'gone', ask }]);
    h.say({ t: 'let', ask, ok: true });
    expect(h.of('claims').at(-1).claims.c).toBeUndefined();
  });

  it('frees a name when the narrator says so, or removes the player', () => {
    const h = host(), a = phone(1), b = phone(2);
    a.say({ t: 'claim', id: 'a' }); b.say({ t: 'claim', id: 'b' });
    h.say({ t: 'free', id: 'a' }); expect(a.last().t).toBe('names');
    h.say({ t: 'names', names: [NAMES[0]], dealt: false }); expect(b.last()).toMatchObject({ t: 'names', names: [{ id: 'a' }] });
    expect(h.last().claims).toEqual({});
  });
});

describe('passing things on', () => {
  it('never shows a phone anyone else’s view', () => {
    const { h, a, b } = playing(), p = phone(3);
    h.say({ t: 'views', views: { a: v('a', 'x'), b: v('b', 'y'), c: v('c', 'z') } });
    expect([a, b].map(x => [...new Set(x.of('view').map(m => m.view.me))])).toEqual([['a'], ['b']]);
    expect(p.of('view')).toEqual([]);
  });

  it('sends a view only when it changes', () => {
    const { h, a, b } = playing();
    h.say({ t: 'views', views: { a: v('a'), b: v('b', 'Day 1') } });
    expect([a.of('view').length, b.of('view').length]).toEqual([1, 2]);
  });

  it('gives a phone that slept its name and latest view back', () => {
    const { h, a } = playing();
    a.drop(); expect(h.last()).toMatchObject({ t: 'claims', online: ['b'] });
    h.say({ t: 'views', views: { a: v('a', 'Day 1') } });
    const again = phone(1);
    expect(again.got).toEqual([{ t: 'mine', id: 'a', name: 'Ana', dealt: true }, { t: 'view', view: v('a', 'Day 1') }]);
  });

  it('keeps one tab per phone', () => {
    const { a } = playing(), again = phone(1);
    expect(a.last()).toEqual({ t: 'replaced' }); expect(a.shut).toBe(true);
    expect(again.last().t).toBe('view');
  });

  it('carries on after the server restarts', () => {
    const { h } = playing(), { claims } = h.of('claims').at(-1), fresh = new Rooms(CODES, () => now), early = phone(1, fresh);
    expect(early.last()).toEqual({ t: 'away' });
    const h2 = host({ claims, dealt: true }, fresh);
    expect(early.last()).toEqual({ t: 'mine', id: 'a', name: 'Ana', dealt: true });
    h2.say({ t: 'views', views: { a: v('a') } });
    expect(early.last()).toEqual({ t: 'view', view: v('a') });
  });

  it('tells phones when the narrator drops off, and catches them up after', () => {
    const { h, a } = playing(); h.drop();
    expect(a.last()).toEqual({ t: 'away' });
    host({ claims: h.of('claims').at(-1).claims, dealt: true });
    expect(a.last()).toEqual({ t: 'view', view: v('a') });
  });

  it('clears old cards for the next game', () => {
    const { h, a } = playing();
    h.say({ t: 'names', names: NAMES, dealt: false });
    expect(a.last()).toEqual({ t: 'mine', id: 'a', name: 'Ana', dealt: false });
    h.say({ t: 'names', names: NAMES, dealt: true });
    expect(a.last()).toEqual({ t: 'mine', id: 'a', name: 'Ana', dealt: true });
  });

  it('says who has looked at their card', () => { const { h, a } = playing(); a.say({ t: 'seen' }); expect(h.last()).toEqual({ t: 'seen', id: 'a' }); });
});

describe('limits', () => {
  it('closes after 15 minutes without the narrator, or an hour of nothing', () => {
    const { h, a } = playing(); h.drop();
    now += 14 * 60_000; rooms.sweep(); expect(a.shut).toBe(false);
    now += 2 * 60_000; rooms.sweep(); expect(a.last()).toEqual({ t: 'closed' }); expect(a.shut).toBe(true);
    rooms = new Rooms(CODES, () => now);
    const b = playing();
    now += 59 * 60_000; b.a.drop(); const back = phone(1); rooms.sweep(); expect(back.shut).toBe(false);
    now += 2 * 60_000; rooms.sweep(); // reconnecting isn't activity
    expect([b.h.last(), back.last()]).toEqual([{ t: 'closed' }, { t: 'closed' }]);
  });

  it('closes when the narrator says so', () => { const { h, a } = playing(); h.say({ t: 'close' }); expect(a.last()).toEqual({ t: 'closed' }); expect(h.shut).toBe(true); expect(phone(1).last()).toEqual({ t: 'away' }); });

  it('stops waiting for a room nobody opens', () => {
    const p = phone(1), silent = dial(); now += 121_000; rooms.sweep();
    expect(p.last()).toEqual({ t: 'closed' }); expect([p.shut, silent.shut]).toEqual([true, true]);
  });

  it('turns away nonsense, floods and oversized messages', () => {
    host();
    for (const bad of ['{', '[]', 'null', '{"t":"join"}', '{"t":"fly"}', JSON.stringify({ t: 'join', wire: WIRE, room: '../x', token: token(1) }), JSON.stringify({ t: 'join', wire: WIRE, room: ROOM, token: 'short' })]) { const p = dial(); p.say(bad); expect(p.shut, bad).toBe(true); }
    const big = phone(1); big.say(JSON.stringify({ t: 'claim', id: 'x'.repeat(5000) })); expect(big.shut).toBe(true);
    const fast = phone(2); for (let i = 0; i < 80; i++) fast.say({ t: 'seen' });
    expect(fast.shut, 'someone changing their mind quickly isn’t a flood').toBe(false);
    for (let i = 0; i < 40; i++) fast.say({ t: 'seen' }); expect(fast.shut).toBe(true);
    const odd = phone(3); odd.say({ t: 'claim', id: 'a' }); odd.say(JSON.stringify({ t: 'choice', choice: { turn: '1', ids: [{}] } })); expect(odd.shut).toBe(true);
    const h = host({ secret: 'd'.repeat(64) }); h.say(`{"t":"views","views":{"a":"${'x'.repeat(530_000)}"}}`); expect(h.shut).toBe(true);
    const proto = host({ secret: 'e'.repeat(64) }); proto.say('{"t":"free","id":"__proto__"}'); expect(proto.shut).toBe(false);
  });

  it('caps rooms and phones', () => {
    for (let i = 0; i < 10; i++) expect(host({ secret: i.toString(16).repeat(64) }).got[0].t).toBe('opened');
    expect(host({ secret: 'f'.repeat(64) }).last()).toEqual({ t: 'error', why: 'Too many rooms are open. Try again later.' });
    rooms = new Rooms(CODES, () => now); host();
    for (let i = 0; i < 40; i++) { const p = dial(); p.say({ t: 'join', wire: WIRE, room: ROOM, token: sha(String(i)) }); expect(p.shut).toBe(false); }
    expect(phone(1).last()).toEqual({ t: 'error', why: 'This room is full.' });
  });
});

describe('other websites', () => {
  it('are refused, however the server learns its own address', () => {
    expect(sameSite('https://a.example', 'internal:8080', 'a.example')).toBe(true);
    expect(sameSite('https://evil.example', 'internal:8080', 'a.example', null)).toBe(false);
    expect([sameSite(null, 'a.example'), sameSite('nonsense', 'a.example')]).toEqual([true, false]);
  });
});
