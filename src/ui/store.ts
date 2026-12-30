import { useCallback, useMemo, useState } from 'react';
import { DEFAULT_OPTIONS, play, type Action, type Config, type Deck, type Game, type Options, type Seat } from '../engine/game';
import { preset, type Preset } from '../engine/setup';
import type { Layout } from '../engine/history';
import type { NightStyle } from '../engine/phone';

export type { Layout };
export interface Setup { seats: Seat[]; deck: Deck; options: Options; layout: Layout; preset: Preset | null; assign: 'night' | 'now' | 'show'; phones?: { on: boolean; night: NightStyle } }
export interface Village { name: string; setup: Setup }
export interface Saved { config: Config; actions: Action[]; layout: Layout; id?: string; startedAt?: number; endedAt?: number; phones?: true }

export const COLORS = ['#8b3fe8', '#ff5d8f', '#1fa8f0', '#ff8a1f', '#1fbf75', '#e0383e', '#ffc928', '#12b5a6', '#c06bff', '#8a5a3c'];
export const newId = () => crypto.getRandomValues(new Uint32Array(2)).reduce((s, n) => s + n.toString(36), '');
export const makeSeat = (i: number, name = `Player ${i + 1}`): Seat => ({ id: newId(), name, color: COLORS[i % COLORS.length], role: null });
export const freshSetup = (): Setup => ({ seats: Array.from({ length: 8 }, (_, i) => makeSeat(i)), deck: preset('first', 8), options: DEFAULT_OPTIONS, layout: 'oval', preset: 'first', assign: 'night' });

export function load<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null; } catch { return null; }
}
export function save(key: string, v: unknown) {
  try { if (v == null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage full or blocked: keep playing */ }
}
export function useStored<T>(key: string, make: () => T) {
  const [v, set] = useState<T>(() => load<T>(key) ?? make());
  const put = useCallback((next: T | ((old: T) => T)) => set(old => { const n = next instanceof Function ? next(old) : next; save(key, n); return n; }), [key]);
  return [v, put] as const;
}

/** The running game. Only the setup and the list of actions are saved. */
export function useGame() {
  const [saved, put] = useStored<Saved | null>('mk-game', () => null);
  const game = useMemo<Game | null>(() => {
    if (!saved) return null;
    try { return play(saved.config, saved.actions); } catch { return null; }
  }, [saved]);
  /** Tries an action. Returns the rule it breaks, or null when it worked. */
  const act = useCallback((a: Action): string | null => {
    if (!saved) return null;
    const actions = [...saved.actions, a];
    let over: boolean;
    try { over = play(saved.config, actions).phase === 'over'; } catch (e) { return (e as Error).message; }
    put({ ...saved, id: saved.id ?? newId(), startedAt: saved.startedAt ?? Date.now(), actions, endedAt: over ? Date.now() : undefined });
    return null;
  }, [saved, put]);
  return { game, saved, act, undo: () => saved && put({ ...saved, id: game?.phase === 'over' ? newId() : saved.id, actions: saved.actions.slice(0, -1), endedAt: undefined }), start: (s: Saved) => put({ ...s, id: newId(), startedAt: Date.now() }), quit: () => put(null) };
}
