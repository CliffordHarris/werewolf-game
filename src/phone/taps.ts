import type { Ask } from '../engine/phone';

/** What a tap on a name does. The narrator's device checks the finished choice again. */
export function tap(a: Ask, chosen: string[], id: string): { chosen: string[]; why: string | null } {
  if (a.blocked[id]) return { chosen, why: a.blocked[id] };
  const group = a.groups[id];
  let next = chosen.includes(id) ? chosen.filter(x => x !== id) : [...chosen.filter(x => !group || a.groups[x] !== group), id];
  const most = () => a.max + (a.bonus && next.includes(a.bonus.id) ? a.bonus.extra : 0);
  while (next.length > most()) next = next.slice(1);
  return { chosen: next, why: null };
}

export function ready(a: Ask, chosen: string[], passed: boolean): { ok: boolean; why: string | null } {
  if (passed) return a.min ? { ok: false, why: a.min > 1 ? `Choose ${a.min} players.` : 'You need to choose someone.' } : { ok: true, why: null };
  if (!chosen.length) return { ok: false, why: null };
  return chosen.length < a.min ? { ok: false, why: `Choose ${a.min} players.` } : { ok: true, why: null };
}
