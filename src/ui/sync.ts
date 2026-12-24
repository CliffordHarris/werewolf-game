import { useSyncExternalStore } from 'react';
import { readGame, type GameRecord } from '../engine/history';
import { allGames, dropGame, putGames } from './db';
import { load, save, type Saved } from './store';

/** What this device remembers about its group. `gone` and `back` are deletions and restores still to be sent. */
interface Group { code: string; narrator?: boolean; gone: string[]; back: string[] }
export interface SyncState { joined: boolean; narrator: boolean; busy: boolean; error: string; at: number }

const BATCH = 10;
const read = () => load<Group>('mk-group');
let state: SyncState = { joined: !!read(), narrator: !!read()?.narrator, busy: false, error: '', at: 0 };
const watchers = new Set<() => void>();
const tell = (s: Partial<SyncState>) => { state = { ...state, ...s }; watchers.forEach(f => f()); };
export const useSync = () => useSyncExternalStore(f => { watchers.add(f); return () => watchers.delete(f); }, () => state);

async function call<T>(path: string, code: string, init: RequestInit = {}): Promise<T> {
  let r: Response;
  try { r = await fetch(`/api/${path}`, { ...init, headers: code ? { Authorization: `Bearer ${encodeURIComponent(code)}` } : {}, signal: AbortSignal.timeout(20000) }); } catch { throw new Error('Can’t reach the online history. Check your connection.'); }
  if (r.status === 429) throw new Error('Too many tries. Wait a minute, then try again.');
  const body = await r.json().catch(() => null) as (T & { error?: string }) | null;
  if (!body) throw new Error('Online history isn’t available at this address.');
  if (!r.ok) throw new Error(body.error ?? 'Something went wrong. Try again in a moment.');
  return body;
}
const batches = <T,>(list: T[]) => Array.from({ length: Math.ceil(list.length / BATCH) }, (_, i) => list.slice(i * BATCH, (i + 1) * BATCH));

async function run(code: string) {
  const group = () => { const g = read(); return g?.code === code ? g : null; };
  const settle = (k: 'gone' | 'back', ids: string[]) => { const g = group(); if (g) save('mk-group', { ...g, [k]: g[k].filter(i => !ids.includes(i)) }); };
  const look = () => call<{ games: string[]; gone: string[]; narrator: boolean }>('games', code);
  let there = await look();
  const { narrator } = there, now = group();
  if (!now) return;
  save('mk-group', { ...now, narrator, ...(narrator ? {} : { gone: [], back: [] }) });
  tell({ narrator });
  const doomed = group()?.gone ?? [];
  for (const id of doomed) { await call(`games/${id}`, code, { method: 'DELETE' }); settle('gone', [id]); }
  if (doomed.length) there = await look();

  // Players can't take a game back, so theirs is shared only once they can no longer undo the ending.
  const open = narrator ? null : load<Saved>('mk-game'), held = open && (open.id ?? `old-${open.config.seats[0].id}`);
  const online = new Set(there.games), deleted = new Set(there.gone);
  const back = new Set(group()?.back ?? []), mine = await allGames(), have = new Set(mine.map(g => g.id));
  for (const g of mine) if (deleted.has(g.id) && !back.has(g.id)) await dropGame(g.id);

  for (const games of batches(mine.filter(g => g.id !== held && !online.has(g.id) && (!deleted.has(g.id) || back.has(g.id))))) {
    const { saved } = await call<{ saved: string[] }>('games', code, { method: 'POST', body: JSON.stringify({ games, restore: games.map(g => g.id).filter(i => back.has(i)) }) });
    settle('back', saved);
  }
  for (const ids of batches(there.games.filter(i => !have.has(i)))) {
    const { games } = await call<{ games: unknown[] }>(`games?ids=${ids.join(',')}`, code);
    // Skip anything damaged, and anything deleted here while this was loading.
    const skip = new Set(group()?.gone ?? []);
    if (!group()) return;
    await putGames(games.flatMap(g => { try { const r = readGame(g); return skip.has(r.id) ? [] : [r]; } catch { return []; } }));
  }
}

let queue: Promise<unknown> = Promise.resolve();
/** Brings this device and the group's history into line. Runs one at a time. Resolves to false if it couldn't finish. */
export function sync(): Promise<boolean> {
  const next = queue.then(async () => {
    const g = read();
    if (!g) return false;
    tell({ busy: true, error: '' });
    try { await run(g.code); tell({ busy: false, at: Date.now() }); return true; } catch (e) { tell({ busy: false, error: e instanceof Error ? e.message : 'Something went wrong.' }); return false; }
  });
  queue = next;
  return next;
}
/** Checks the passcode before keeping it. */
export async function join(code: string) {
  const { narrator } = await call<{ narrator: boolean }>('games', code);
  save('mk-group', { code, narrator, gone: [], back: [] } satisfies Group);
  tell({ joined: true, narrator, error: '' });
  return sync();
}
export function leave() { save('mk-group', null); tell({ joined: false, narrator: false, error: '', at: 0 }); }

/** Deletes a game here, and for the group when joined as narrator. */
export async function removeGame(id: string) {
  await dropGame(id);
  const g = read();
  if (g?.narrator) { save('mk-group', { ...g, gone: [...new Set([...g.gone, id])], back: g.back.filter(i => i !== id) }); void sync(); }
}
/** Adds games from a backup, bringing back any the group had deleted if joined as narrator. */
export async function restoreGames(games: GameRecord[]) {
  await putGames(games);
  const g = read(), ids = games.map(x => x.id);
  if (g?.narrator) save('mk-group', { ...g, back: [...new Set([...g.back, ...ids])], gone: g.gone.filter(i => !ids.includes(i)) });
  if (g) void sync();
}
export async function shareLink(id: string) {
  const g = read();
  if (!g) throw new Error('Join your group first.');
  const { token } = await call<{ token: string }>(`games/${id}/link`, g.code, { method: 'POST' });
  return `${location.origin}/#game=${token}`;
}
export const openShared = async (token: string) => readGame((await call<{ game: unknown }>(`shared/${token}`, '')).game);

addEventListener('online', () => { if (read()) void sync(); });
