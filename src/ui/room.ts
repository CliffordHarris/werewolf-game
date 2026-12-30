import { useSyncExternalStore } from 'react';
import { accept, freshPhones, table, view, type Choice, type NightStyle, type PhoneState } from '../engine/phone';
import type { Action, Config } from '../engine/game';
import { live, type LiveState } from '../live';
import { WIRE, type FromHost, type Name, type ToHost } from '../wire';
import { load, save } from './store';

/** What this device remembers about its room, so a refresh loses nothing. */
export interface RoomSave { secret: string; code: string; claims: Record<string, string>; seen: string[]; play: PhoneState; /** Closed on purpose, so a refresh doesn't open it again. */ closed?: boolean }
/** The players and game to show on phones. Nobody's card is sent before `dealt`. */
export interface Shown { config: Config; actions: Action[]; dealt: boolean; started: boolean }
export interface RoomState {
  /** There is a room to go back to. */
  on: boolean;
  link: LiveState | 'off' | 'replaced'; error: string; room: string;
  claims: Record<string, string>; online: string[]; seen: string[]; asking: { ask: string; id: string }[]; play: PhoneState;
}

const dict = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(x => typeof x === 'string');
const isChoice = (v: unknown): v is Choice => dict(v) && typeof v.turn === 'string' && (v.ids === null || strings(v.ids));
export function readRoom(v: unknown): RoomSave | null {
  if (!dict(v) || typeof v.secret !== 'string' || !/^[a-f0-9]{64}$/.test(v.secret) || typeof v.code !== 'string' || !strings(v.seen)) return null;
  if (!dict(v.claims) || !Object.values(v.claims).every(c => typeof c === 'string' && /^[a-f0-9]{64}$/.test(c))) return null;
  const p = v.play;
  if (!dict(p) || (p.night !== 'closed' && p.night !== 'everyone') || typeof p.paused !== 'boolean' || typeof p.voting !== 'boolean' || typeof p.round !== 'number' || !dict(p.choices) || !Object.values(p.choices).every(isChoice)) return null;
  return v as unknown as RoomSave;
}
export const keepClaims = (claims: Record<string, string>, names: Name[]) => Object.fromEntries(Object.entries(claims).filter(([id]) => names.some(n => n.id === id)));
export const randomHex = (bytes: number) => [...crypto.getRandomValues(new Uint8Array(bytes))].map(b => b.toString(16).padStart(2, '0')).join('');

type On = Parameters<typeof live<ToHost, FromHost>>[0];
export type Dial = (on: On) => { send(m: FromHost): boolean; stop(): void };
interface Disk { load(key: string): unknown; save(key: string, v: unknown): void }
const KEY = 'mk-room', CHECK_IN = 4 * 60_000;

/** The narrator's end of the room: keeps the connection, sends each player's view, and collects their choices. */
export function makeRoom(dial: Dial, disk: Disk) {
  let kept = readRoom(disk.load(KEY)), shown: Shown | null = null, line: ReturnType<Dial> | undefined, checks: ReturnType<typeof setInterval> | undefined, fresh = false, up = false, ready = false, namesSent = '';
  let state: RoomState = { on: !!kept, link: 'off', error: '', room: '', claims: kept?.claims ?? {}, online: [], seen: kept?.seen ?? [], asking: [], play: kept?.play ?? freshPhones('closed') };
  const watchers = new Set<() => void>();
  const set = (s: Partial<RoomState>) => { state = { ...state, ...s }; watchers.forEach(f => f()); };
  const keep = (s: Partial<RoomSave>) => { if (!kept) return; kept = { ...kept, ...s }; disk.save(KEY, kept); };
  const names = (): Name[] => shown?.config.seats.map(({ id, name, color }) => ({ id, name, color })) ?? [];
  const hang = () => { clearInterval(checks); line?.stop(); line = undefined; up = ready = false; };

  const views = () => {
    if (!shown?.dealt || !ready) return;
    const t = table(shown.config, shown.actions, state.play), { started, config } = shown;
    line?.send({ t: 'views', views: Object.fromEntries(config.seats.map(s => [s.id, view(t, state.play, s.id, started)])) });
  };
  const hear = (m: ToHost) => {
    switch (m.t) {
      case 'opened': fresh = false; ready = true; set({ room: m.room, error: '' }); return views();
      case 'claims': keep({ claims: m.claims }); return set({ claims: m.claims, online: m.online });
      case 'asking': return set({ asking: [...state.asking.filter(a => a.ask !== m.ask), { ask: m.ask, id: m.id }] });
      case 'gone': return set({ asking: state.asking.filter(a => a.ask !== m.ask) });
      case 'seen': { const seen = [...new Set([...state.seen, m.id])]; keep({ seen }); return set({ seen }); }
      case 'choice': {
        if (!shown?.dealt || !shown.started) return;
        const next = accept(table(shown.config, shown.actions, state.play), state.play, m.id, m.choice);
        if (next) api.setPlay(() => next);
        return;
      }
      case 'replaced': hang(); return set({ link: 'replaced', online: [], asking: [] });
      case 'closed': hang(); return set({ link: 'off', online: [], asking: [], error: 'The room closed. Open it again to bring the phones back.' });
      case 'error':
        hang();
        // A passcode that never worked isn't worth keeping.
        if (fresh) { kept = null; disk.save(KEY, null); }
        return set({ on: !!kept, link: 'off', error: m.why, online: [], asking: [] });
    }
  };
  /** Opens the room once both the connection and the players are here. Without players, every phone would lose its name. */
  const hello = () => {
    if (!kept || !shown || !up) return;
    namesSent = JSON.stringify([names(), shown.dealt]);
    line?.send({ t: 'open', wire: WIRE, secret: kept.secret, code: kept.code, names: names(), claims: keepClaims(kept.claims, names()), dealt: shown.dealt });
  };
  const call = () => {
    if (!kept) return;
    hang();
    keep({ closed: false });
    set({ on: true, link: 'connecting', error: '' });
    checks = setInterval(() => { if (ready) line?.send({ t: 'ping' }); }, CHECK_IN);
    line = dial({
      open: () => { up = true; hello(); },
      message: hear,
      state: link => { if (link !== 'open') up = ready = false; set({ link, ...(link === 'open' ? {} : { online: [], asking: [] }) }); },
    });
  };

  const api = {
    get: () => state,
    watch: (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; },
    /** Opens the room, or reopens the last one so phones can come straight back. */
    open(code: string) { fresh = !kept; kept = kept ? { ...kept, code } : { secret: randomHex(32), code, claims: {}, seen: [], play: state.play }; disk.save(KEY, kept); call(); },
    /** Goes back to a room after a refresh. */
    resume() { if (kept && !kept.closed && !line && state.link !== 'replaced') call(); },
    takeOver() { if (kept) call(); },
    /** The link and names are kept, so a room closed by mistake can come straight back. */
    close() { line?.send({ t: 'close' }); hang(); keep({ closed: true }); set({ link: 'off', error: '', room: '', online: [], asking: [] }); },
    free(id: string) { line?.send({ t: 'free', id }); },
    answer(ask: string, ok: boolean) { line?.send({ t: 'let', ask, ok }); set({ asking: state.asking.filter(a => a.ask !== ask) }); },
    /** Clears the last game's choices before a new deal. */
    reset(night: NightStyle) { const play = freshPhones(night); keep({ play, seen: [] }); set({ play, seen: [] }); },
    /** `quiet` holds the new views back until the game itself changes, so phones never see half a step. */
    setPlay(f: (p: PhoneState) => PhoneState, quiet = false) { const play = f(state.play); if (play === state.play) return; keep({ play }); set({ play }); if (!quiet) views(); },
    publish(s: Shown | null) {
      // Between games the last players stay listed, so phones keep their names.
      if (!s && !shown) return;
      const next = s ?? { ...shown!, dealt: false, started: false, actions: [] };
      const first = !shown;
      shown = next;
      if (first) hello();
      if (!ready) return;
      const now = JSON.stringify([names(), next.dealt]);
      if (now !== namesSent) { namesSent = now; line?.send({ t: 'names', names: names(), dealt: next.dealt }); }
      views();
    },
  };
  return api;
}
export type Room = ReturnType<typeof makeRoom>;

export const room = makeRoom(on => live<ToHost, FromHost>(on), { load, save });
export const useRoom = () => useSyncExternalStore(room.watch, room.get);
