import { PACK, ROLES, ROLE_IDS, type RoleId } from './roles';
import type { Deck } from './game';

export const deckSize = (d: Deck) => ROLE_IDS.reduce((n, r) => n + (d[r] ?? 0), 0);
export const balance = (d: Deck) => ROLE_IDS.reduce((n, r) => n + (d[r] ?? 0) * ROLES[r].value, 0);
export const packSize = (d: Deck) => PACK.reduce((n, r) => n + (d[r] ?? 0), 0);

/** Rulebook starting counts: 1 for 6–8 players, 2 for 9–11, 3 for 12–15, then about one more per five players. */
export const wolvesFor = (n: number) => (n < 9 ? 1 : n < 12 ? 2 : n < 16 ? 3 : 4 + Math.floor((n - 16) / 5));

export type Preset = 'first' | 'classic' | 'secrets';
export const PRESETS: Record<Preset, { name: string; about: string }> = {
  first: { name: 'First game', about: 'One Seer, werewolves and villagers' },
  classic: { name: 'Classic village', about: 'Adds the best-known roles' },
  secrets: { name: 'Secrets everywhere', about: 'Lots of powers and hidden loyalties' },
};
const POOL: Record<Preset, RoleId[]> = {
  first: [],
  classic: ['witch', 'hunter', 'sorceress', 'bodyguard', 'mayor', 'cub', 'prince', 'lycan'],
  secrets: ['witch', 'cupid', 'bodyguard', 'cursed', 'cultleader', 'hunter', 'lycan', 'spellcaster', 'sorceress', 'pi', 'tanner', 'hag', 'lonewolf', 'tough', 'minion', 'apprentice', 'diseased', 'idiot', 'pacifist', 'prince'],
};

/** Swaps villagers for special roles, taking whichever keeps the balance closest to zero. */
export function preset(kind: Preset, n: number): Deck {
  const d: Deck = { seer: 1, werewolf: wolvesFor(n) };
  d.villager = n - 1 - d.werewolf!;
  const pool = [...POOL[kind]], limit = Math.floor(n * (kind === 'secrets' ? .5 : .3));
  for (let i = 0; i < limit && pool.length; i++) {
    const score = (r: RoleId) => Math.abs(balance(d) + ROLES[r].value - 1);
    const best = pool.slice(0, 5).reduce((a, b) => (score(b) < score(a) ? b : a));
    if (d.villager! <= Math.ceil(n * .2)) break;
    d[best] = 1; d.villager!--; pool.splice(pool.indexOf(best), 1);
  }
  // One werewolf for one villager moves the balance by 7.
  while (kind !== 'first' && balance(d) > 4 && d.villager! > 1) { d.werewolf!++; d.villager!--; }
  while (kind !== 'first' && balance(d) < -4 && d.werewolf! > 1) { d.werewolf!--; d.villager!++; }
  return d;
}

export interface Warning { text: string; stop: boolean }
export function warnings(d: Deck, n: number): Warning[] {
  const out: Warning[] = [], size = deckSize(d), wolves = packSize(d), b = balance(d);
  if (n < 5) out.push({ text: 'You need at least 5 players.', stop: true });
  if (size !== n) out.push({ text: size < n ? `Add ${n - size} more ${n - size === 1 ? 'role' : 'roles'}.` : `Remove ${size - n} ${size - n === 1 ? 'role' : 'roles'}.`, stop: true });
  if (!wolves) out.push({ text: 'Add at least one werewolf.', stop: true });
  else if (wolves * 2 >= n) out.push({ text: 'Too many werewolves: they would win right away.', stop: true });
  if (d.mason === 1) out.push({ text: 'A single Mason has nobody to meet. Use two or three.', stop: false });
  if (!d.seer && !d.apprentice) out.push({ text: 'There is no Seer, which makes it hard for the village.', stop: false });
  if (size === n && Math.abs(b) > 5) out.push({ text: b > 0 ? 'This strongly favors the village.' : 'This strongly favors the werewolves.', stop: false });
  return out;
}
