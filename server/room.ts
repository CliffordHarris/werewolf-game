import { createHash } from 'node:crypto';
import type { Choice } from '../src/engine/phone.ts';
import { WIRE, type FromHost, type FromPhone, type Name, type ToHost, type ToPhone } from '../src/wire.ts';
import { isNarrator, type Codes } from './api.ts';

/** Anything that can send text and close. Nothing here depends on where the server runs. */
export interface Sock { send(text: string): void; close(code?: number, why?: string): void }

/** Browsers say which site a connection comes from. Other sites may not use this one's rooms. */
export function sameSite(origin: string | null | undefined, ...hosts: (string | null | undefined)[]) {
  if (!origin) return true;
  try { return hosts.includes(new URL(origin).host); } catch { return false; }
}

const MIN = 60_000, NO_HOST = 15 * MIN, IDLE = 60 * MIN, WAIT = 2 * MIN;
const MAX_ROOMS = 10, MAX_PHONES = 40, MAX_WAITING = 200, MAX_HOST = 512_000, MAX_PHONE = 4_000, TRIES = 10, BURST = 100, BURST_MS = 10_000;
const HEX64 = /^[a-f0-9]{64}$/, ROOM = /^[a-f0-9]{32}$/, TOKEN = /^[a-f0-9]{32,64}$/, ID = /^[\w-]{1,40}$/, COLOR = /^#[0-9a-f]{6}$/i;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

interface Host { kind: 'host'; sock: Sock; room: Room }
interface Phone { kind: 'phone'; sock: Sock; room: string; print: string; since: number; sent: string; wants?: string; ask?: string }
interface Stranger { kind: 'new'; sock: Sock; since: number }
interface Room { id: string; host?: Host; hostLeft: number; active: number; names: Name[]; claims: Map<string, string>; dealt: boolean; views: Map<string, string> }

const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, ok: RegExp): v is string => typeof v === 'string' && ok.test(v);
class Bad extends Error {}
const must: (ok: unknown, why?: string) => asserts ok = (ok, why = 'Something went wrong. Refresh and try again.') => { if (!ok) throw new Bad(why); };
const readNames = (v: unknown): Name[] => {
  must(Array.isArray(v) && v.length <= MAX_PHONES);
  return v.map(n => { must(obj(n) && str(n.id, ID) && typeof n.name === 'string' && n.name.length <= 40 && str(n.color, COLOR)); return { id: n.id, name: n.name, color: n.color }; });
};
const readClaims = (v: unknown) => { must(obj(v)); return new Map(Object.entries(v).map(([id, p]) => { must(str(id, ID) && str(p, HEX64)); return [id, p] as const; })); };
const readChoice = (v: unknown): Choice => {
  must(obj(v) && typeof v.turn === 'string' && v.turn.length <= 40 && (v.ids === null || (Array.isArray(v.ids) && v.ids.length <= MAX_PHONES && v.ids.every(i => str(i, ID)))));
  return { turn: v.turn, ids: v.ids as string[] | null };
};

/**
 * Connects phones to the narrator's device. It knows which phone holds which name, and hands each phone its own view.
 * It keeps everything in memory, holds no rules, and never logs what it carries. After a restart, the narrator's device
 * opens the room again and resends the lot.
 */
export class Rooms {
  private rooms = new Map<string, Room>();
  private phones = new Set<Phone>();
  private strangers = new Set<Stranger>();
  private wrong: number[] = [];
  private asks = 0;
  private codes: Codes;
  private now: () => number;
  constructor(codes: Codes, now: () => number = Date.now) { this.codes = codes; this.now = now; }

  connect(sock: Sock) {
    let me: Host | Phone | Stranger = { kind: 'new', sock, since: this.now() }, open = true, recent: number[] = [];
    this.strangers.add(me);
    const closed = () => { if (!open) return; open = false; this.leave(me); };
    return {
      closed,
      message: (text: string) => {
        if (!open) return;
        try {
          must(text.length <= (me.kind === 'phone' ? MAX_PHONE : MAX_HOST), 'That was too much at once.');
          if (me.kind === 'phone') {
            recent = [...recent.filter(t => t > this.now() - BURST_MS), this.now()];
            must(recent.length <= BURST, 'Too fast. Wait a moment, then refresh.');
          }
          let m: unknown;
          try { m = JSON.parse(text); } catch { must(false); }
          must(obj(m));
          if (me.kind === 'new') { const next = m.t === 'open' ? this.open(sock, m) : this.join(sock, m); this.strangers.delete(me); me = next; if (next.kind === 'phone') this.place(next); }
          else if (me.kind === 'host') this.fromHost(me, m as FromHost);
          else this.fromPhone(me, m as FromPhone);
        } catch (e) {
          this.tell({ sock }, { t: 'error', why: e instanceof Bad ? e.message : 'Something went wrong. Refresh and try again.' });
          closed(); sock.close(1008);
        }
      },
    };
  }

  /** Call every 30 seconds or so. Closes whatever has been forgotten, so it doesn't keep the server running. */
  sweep() {
    const t = this.now();
    for (const r of [...this.rooms.values()]) if ((!r.host && t - r.hostLeft > NO_HOST) || t - r.active > IDLE) this.shut(r);
    for (const p of [...this.phones]) if (!this.rooms.has(p.room) && t - p.since > WAIT) this.end(p, { t: 'closed' });
    for (const s of [...this.strangers]) if (t - s.since > WAIT) { this.strangers.delete(s); s.sock.close(1000); }
  }

  /** Closes every connection politely before the server stops. They reconnect by themselves. */
  stop() { for (const c of [...this.phones, ...[...this.rooms.values()].flatMap(r => r.host ?? [])]) c.sock.close(1012, 'Restarting'); }

  private tell(to: { sock: Sock }, m: ToHost | ToPhone) { try { to.sock.send(JSON.stringify(m)); } catch { /* it has already gone */ } }
  private end(c: Host | Phone, m: ToHost | ToPhone) { this.tell(c, m); if (c.kind === 'phone') this.phones.delete(c); else if (c.room.host === c) { c.room.host = undefined; c.room.hostLeft = this.now(); } c.sock.close(1000); }
  private inRoom(r: Room) { return [...this.phones].filter(p => p.room === r.id); }
  private seat(r: Room, p: Phone) { return r.names.find(n => r.claims.get(n.id) === p.print); }

  private open(sock: Sock, m: Record<string, unknown>): Host {
    must(m.wire === WIRE, 'Refresh this page to update it.');
    must(str(m.secret, HEX64) && typeof m.code === 'string' && typeof m.dealt === 'boolean');
    const names = readNames(m.names), claims = readClaims(m.claims), id = sha(m.secret).slice(0, 32), t = this.now();
    let r = this.rooms.get(id);
    // Knowing an open room's secret is proof enough, so a stranger's wrong guesses can't lock the narrator out mid-game.
    if (!r) {
      this.wrong = this.wrong.filter(x => x > t - MIN);
      must(this.wrong.length < TRIES, 'Too many tries. Wait a minute, then try again.');
      if (!isNarrator(m.code, this.codes)) { this.wrong.push(t); must(false, 'That isn’t the narrator passcode.'); }
      must(this.rooms.size < MAX_ROOMS, 'Too many rooms are open. Try again later.');
      r = { id, hostLeft: t, active: t, names, claims, dealt: m.dealt, views: new Map() };
      this.rooms.set(id, r);
    }
    if (r.host) this.end(r.host, { t: 'replaced' });
    const host: Host = { kind: 'host', sock, room: r };
    Object.assign(r, { host, names, claims, dealt: m.dealt });
    if (!r.dealt) r.views.clear();
    this.tell(host, { t: 'opened', room: id });
    for (const p of this.inRoom(r)) { p.sent = ''; p.ask = p.wants = undefined; this.place(p); }
    this.count(r);
    return host;
  }

  private join(sock: Sock, m: Record<string, unknown>): Phone {
    must(m.t === 'join');
    must(m.wire === WIRE, 'Refresh this page to update it.');
    must(str(m.room, ROOM) && str(m.token, TOKEN));
    const print = sha(m.token), here = [...this.phones].filter(p => p.room === m.room), old = here.find(p => p.print === print);
    if (old) this.end(old, { t: 'replaced' });
    must(here.length - (old ? 1 : 0) < MAX_PHONES, 'This room is full.');
    must(this.rooms.has(m.room) || [...this.phones].filter(p => !this.rooms.has(p.room)).length < MAX_WAITING, 'Too busy. Try again in a minute.');
    const p: Phone = { kind: 'phone', sock, room: m.room, print, since: this.now(), sent: '' };
    this.phones.add(p);
    return p;
  }

  /** Shows a phone wherever it belongs right now. */
  private place(p: Phone) {
    const r = this.rooms.get(p.room);
    if (!r?.host) return this.tell(p, { t: 'away' });
    const n = this.seat(r, p);
    if (!n) return this.tell(p, { t: 'names', dealt: r.dealt, names: r.names.map(x => ({ ...x, taken: r.claims.has(x.id) })) });
    this.tell(p, { t: 'mine', id: n.id, name: n.name, dealt: r.dealt });
    p.sent = '';
    this.show(r, p, n.id);
    this.count(r);
  }
  private show(r: Room, p: Phone, id: string) {
    const v = r.dealt ? r.views.get(id) : undefined;
    if (!v || v === p.sent) return;
    p.sent = v;
    try { p.sock.send(`{"t":"view","view":${v}}`); } catch { /* it has already gone */ }
  }
  private count(r: Room) {
    if (r.host) this.tell(r.host, { t: 'claims', claims: Object.fromEntries(r.claims), online: this.inRoom(r).flatMap(p => this.seat(r, p)?.id ?? []) });
  }
  /** Everyone still choosing a name needs to see which are left. */
  private refresh(r: Room) { for (const p of this.inRoom(r)) if (!this.seat(r, p) && !p.ask) this.place(p); this.count(r); }

  private give(r: Room, p: Phone, id: string) {
    const old = this.inRoom(r).find(x => x !== p && x.print === r.claims.get(id));
    for (const [k, v] of r.claims) if (v === p.print) r.claims.delete(k);
    r.claims.set(id, p.print);
    p.ask = p.wants = undefined;
    this.place(p);
    if (old) this.place(old);
    this.refresh(r);
  }

  private fromHost(h: Host, m: FromHost) {
    const r = h.room;
    if (r.host !== h) return; // a newer tab has taken over
    switch (m.t) {
      case 'names': {
        must(typeof m.dealt === 'boolean');
        const names = readNames(m.names), had = new Map(this.inRoom(r).map(p => [p, this.seat(r, p)?.id])), changed = m.dealt !== r.dealt;
        r.names = names; r.dealt = m.dealt; r.active = this.now();
        if (changed) r.views.clear();
        for (const id of [...r.claims.keys()]) if (!names.some(n => n.id === id)) r.claims.delete(id);
        for (const [p, id] of had) { const n = this.seat(r, p); if (n && n.id === id) { this.tell(p, { t: 'mine', id: n.id, name: n.name, dealt: r.dealt }); p.sent = ''; this.show(r, p, n.id); } }
        return this.refresh(r);
      }
      case 'views': {
        must(obj(m.views));
        for (const n of r.names) {
          const v = Object.hasOwn(m.views, n.id) ? JSON.stringify(m.views[n.id]) : undefined;
          if (v && r.views.get(n.id) !== v) { r.views.set(n.id, v); r.active = this.now(); }
        }
        for (const p of this.inRoom(r)) { const n = this.seat(r, p); if (n) this.show(r, p, n.id); }
        return;
      }
      case 'free': {
        const p = this.inRoom(r).find(x => x.print === r.claims.get(m.id));
        r.active = this.now();
        if (!r.claims.delete(m.id)) return;
        if (p) p.sent = '';
        return this.refresh(r);
      }
      case 'let': {
        const p = this.inRoom(r).find(x => x.ask && x.ask === m.ask);
        r.active = this.now();
        if (!p) return;
        if (m.ok && r.names.some(n => n.id === p.wants)) return this.give(r, p, p.wants!);
        p.ask = p.wants = undefined;
        return this.tell(p, { t: 'refused' });
      }
      // Keeps a sleepy server awake. It isn't playing, so a forgotten room still closes.
      case 'ping': return;
      case 'close': return this.shut(r);
      default: must(false);
    }
  }

  private fromPhone(p: Phone, m: FromPhone) {
    const r = this.rooms.get(p.room), n = r && this.seat(r, p);
    if (!['claim', 'release', 'seen', 'choice'].includes(m.t)) must(false);
    const choice = m.t === 'choice' ? readChoice(m.choice) : null;
    if (!r?.host) return this.tell(p, { t: 'away' });
    r.active = this.now();
    if (m.t === 'claim') {
      const want = r.names.find(x => x.id === m.id);
      if (!want || n) return this.place(p);
      if (!r.dealt) return r.claims.has(want.id) ? this.place(p) : this.give(r, p, want.id);
      if (p.ask) this.tell(r.host, { t: 'gone', ask: p.ask });
      p.ask = `ask-${++this.asks}`; p.wants = want.id;
      this.tell(p, { t: 'asking', name: want.name });
      return this.tell(r.host, { t: 'asking', ask: p.ask, id: want.id });
    }
    if (!n) return;
    if (m.t === 'release' && !r.dealt) { r.claims.delete(n.id); return this.refresh(r); }
    if (m.t === 'seen') this.tell(r.host, { t: 'seen', id: n.id });
    if (choice) this.tell(r.host, { t: 'choice', id: n.id, choice });
  }

  private leave(c: Host | Phone | Stranger) {
    if (c.kind === 'new') { this.strangers.delete(c); return; }
    if (c.kind === 'host') {
      const r = c.room;
      if (r.host !== c) return;
      r.host = undefined; r.hostLeft = this.now();
      for (const p of this.inRoom(r)) this.tell(p, { t: 'away' });
      return;
    }
    if (!this.phones.delete(c)) return;
    const r = this.rooms.get(c.room);
    if (!r) return;
    if (c.ask && r.host) this.tell(r.host, { t: 'gone', ask: c.ask });
    this.count(r);
  }

  private shut(r: Room) {
    this.rooms.delete(r.id);
    for (const p of this.inRoom(r)) this.end(p, { t: 'closed' });
    if (r.host) this.end(r.host, { t: 'closed' });
  }
}
