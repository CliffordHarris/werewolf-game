import { useCallback, useEffect, useState } from 'react';
import type { GameRecord } from '../engine/history';

// Finished games live in IndexedDB, which has far more room than localStorage.
let opening: Promise<IDBDatabase> | undefined;
const open = () => (opening ??= new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('moonkeeper', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('games', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
}).catch(e => { opening = undefined; throw e; }));

async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  const tx = (await open()).transaction('games', mode), req = f(tx.objectStore('games'));
  return new Promise((ok, no) => {
    tx.oncomplete = () => ok(req ? req.result : undefined as T);
    tx.onerror = tx.onabort = () => no(tx.error);
  });
}
export const allGames = async () => (await run<GameRecord[]>('readonly', s => s.getAll() as IDBRequest<GameRecord[]>)).sort((a, b) => b.endedAt - a.endedAt);
export async function putGames(games: GameRecord[]) {
  await run<unknown>('readwrite', s => { games.forEach(g => s.put(g)); });
  // Ask the browser not to clear this storage when space runs low.
  void navigator.storage?.persist?.().catch(() => {});
}
export const dropGame = (id: string) => run<unknown>('readwrite', s => { s.delete(id); });

export function useGames() {
  const [games, set] = useState<GameRecord[] | null>(null), [error, setError] = useState('');
  const refresh = useCallback(() => allGames().then(g => { set(g); setError(''); }, () => { set([]); setError('This browser won’t let Moonkeeper open its saved games. Private windows often block this.'); }), []);
  useEffect(() => { void refresh(); }, [refresh]);
  return { games, error, refresh };
}
