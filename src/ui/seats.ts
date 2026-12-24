import { ROLES } from '../engine/roles';
import { byId, isWolf, seerActor, type Game, type Player, type Step } from '../engine/game';
import type { Mark, SeatView } from './Stage';

/** Whether a player has their eyes open during this step. */
export function awake(g: Game, p: Player, s: Step | undefined): boolean {
  if (g.phase !== 'night') return p.id !== g.exiled;
  if (!s || s.kind === 'fake' || s.kind === 'note') return false;
  if (s.role === 'pack' || (s.kind === 'identify' && (s.role === 'cub' || s.role === 'lonewolf'))) return isWolf(p) && p.id !== g.tonight.turned;
  if (s.role === 'lovers') return g.lovers.includes(p.id);
  if (s.role === 'seer') return seerActor(g)?.id === p.id;
  return p.role === s.role;
}

/** Whose turn it is: whoever is awake at night, or by day the accused or the Hunter taking a shot. */
export const isUp = (g: Game, p: Player, s: Step | undefined): boolean =>
  g.phase === 'over' ? false : g.phase === 'night' ? p.alive && awake(g, p, s) : g.hunters.length ? g.hunters[0] === p.id : g.accused?.target === p.id;

/** Everything currently affecting a player. */
export function statusMarks(g: Game, id: string): Mark[] {
  const t = g.tonight, out: Mark[] = [], p = byId(g, id), night = g.phase === 'night';
  if (g.accused?.target === id) out.push('accused');
  if (night && t.victims.includes(id) && t.turned !== id) out.push('victim');
  if (night && t.protect === id) out.push('shield');
  if (night && t.heal === id) out.push('heal');
  if (night && t.poison === id) out.push('poison');
  if (g.silenced === id || (night && t.silence === id)) out.push('mute');
  if (g.exiled === id || (night && t.exile === id)) out.push('away');
  if (p.alive && g.wound?.id === id) out.push('wound');
  if (p.turned) out.push('wolf');
  if (g.lovers.includes(id)) out.push('love');
  if (g.cult.length > 1 && g.cult.includes(id)) out.push('cult');
  return out;
}

export const seatView = (g: Game, p: Player, s: Step | undefined): SeatView => ({
  id: p.id, name: p.name, color: p.color, role: p.role, mood: !p.alive ? 'ghost' : awake(g, p, s) ? 'awake' : 'asleep', away: g.exiled === p.id, up: isUp(g, p, s), marks: statusMarks(g, p.id),
  label: `${p.name}, ${p.role ? ROLES[p.role].name : 'card unknown'}${p.alive ? '' : ', out of the game'}`,
});

/** The same seat with nothing secret in it. Everyone living looks alike and awake; only what the whole table knows is shown. */
export function maskedView(g: Game, p: Player): SeatView {
  const day = g.phase !== 'night', known: Mark[] = day ? ['accused', 'mute', 'away'] : [];
  return { id: p.id, name: p.name, color: p.color, role: null, mood: p.alive ? 'awake' : 'ghost', away: day && g.exiled === p.id, up: day && isUp(g, p, undefined), marks: statusMarks(g, p.id).filter(m => known.includes(m)), label: `${p.name}${p.alive ? '' : ', out of the game'}` };
}
