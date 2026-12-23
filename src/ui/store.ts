import { useCallback, useMemo, useState } from 'react';
import { DEFAULT_OPTIONS, play, type Action, type Config, type Deck, type Game, type Options, type Seat } from '../engine/game';
import { preset, type Preset } from '../engine/setup';

export type Layout = 'oval' | 'round' | 'long';
export interface Setup { seats: Seat[]; deck: Deck; options: Options; layout: Layout; preset: Preset | null; assign: 'night' | 'now' }
export interface Village { name: string; setup: Setup }
export interface Saved { config: Config; actions: Action[]; layout: Layout }

export const COLORS = ['#8b3fe8', '#ff5d8f', '#1fa8f0', '#ff8a1f', '#1fbf75', '#e0383e', '#ffc928', '#12b5a6', '#c06bff', '#8a5a3c'];
export const newId = () => Math.random().toString(36).slice(2, 9);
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
    try { play(saved.config, actions); } catch (e) { return (e as Error).message; }
    put({ ...saved, actions });
    return null;
  }, [saved, put]);
  return { game, saved, act, undo: () => saved && put({ ...saved, actions: saved.actions.slice(0, -1) }), start: (s: Saved) => put(s), quit: () => put(null) };
}
