import { PACK, ROLES, ROLE_IDS, type RoleId } from './roles.ts';
import type { Deck, Seat } from './game.ts';

export const deckSize = (d: Deck) => ROLE_IDS.reduce((n, r) => n + (d[r] ?? 0), 0);
export const balance = (d: Deck) => ROLE_IDS.reduce((n, r) => n + (d[r] ?? 0) * ROLES[r].value, 0);
export const packSize = (d: Deck) => PACK.reduce((n, r) => n + (d[r] ?? 0), 0);

/** Rulebook starting counts: 1 for 6–8 players, 2 for 9–11, 3 for 12–15, then about one more per five players. */
export const wolvesFor = (n: number) => (n < 9 ? 1 : n < 12 ? 2 : n < 16 ? 3 : 4 + Math.floor((n - 16) / 5));

/** The most pack members a table can take: a third of the players, so the village has time to find them. */
export const maxWolves = (n: number) => Math.max(1, Math.floor(n / 3));

/** Why one more of this role can't be added, or null when it can. */
export function addBlocked(d: Deck, r: RoleId, n: number): string | null {
  if ((d[r] ?? 0) >= ROLES[r].max) return `${ROLES[r].max} is the most for this role.`;
  if (PACK.includes(r) && packSize(d) >= maxWolves(n)) return `${n} players can have at most ${maxWolves(n)} ${maxWolves(n) === 1 ? 'werewolf' : 'werewolves'}, counting the Wolf Cub and Lone Wolf.`;
  if (deckSize(d) >= n && (r === 'villager' || !d.villager)) return 'Every seat has a role. Remove one first.';
  return null;
}
/** Adds a role if allowed. At a full table it takes a villager's place. */
export function addRole(d: Deck, r: RoleId, n: number): Deck {
  if (addBlocked(d, r, n)) return d;
  const out = { ...d, [r]: (d[r] ?? 0) + 1 };
  if (deckSize(out) > n) out.villager = (out.villager ?? 0) - 1;
  return out;
}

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
  else if (wolves > maxWolves(n)) out.push({ text: `Too many werewolves: ${n} players can have at most ${maxWolves(n)}.`, stop: true });
  if (d.mason === 1) out.push({ text: 'A single Mason has nobody to meet. Use two or three.', stop: false });
  const against = ROLE_IDS.reduce((k, r) => k + (ROLES[r].team === 'village' ? 0 : d[r] ?? 0), 0);
  if (against * 2 >= n) out.push({ text: 'Half the table or more is against the village.', stop: false });
  if (d.sorceress && !d.seer && !d.apprentice) out.push({ text: 'The Sorceress has no Seer to look for.', stop: false });
  if (!d.seer && !d.apprentice) out.push({ text: 'There is no Seer, which makes it hard for the village.', stop: false });
  if (size === n && Math.abs(b) > 5) out.push({ text: b > 0 ? 'This strongly favors the village.' : 'This strongly favors the werewolves.', stop: false });
  return out;
}

/** Names the narrator could not tell apart. */
export function nameWarnings(seats: Seat[]): Warning[] {
  const out: Warning[] = [], names = seats.map(s => s.name.trim()), seen = new Set<string>(), twice = new Set<string>();
  if (names.some(x => !x)) out.push({ text: 'Someone has no name. Tap them to add one.', stop: true });
  for (const x of names.filter(Boolean)) { const k = x.toLowerCase(); if (seen.has(k) && !twice.has(k)) { twice.add(k); out.push({ text: `More than one player is called ${x}. Rename one so you can tell them apart.`, stop: true }); } seen.add(k); }
  return out;
}

/** Shuffles the deck and gives every seat one card. */
export function dealCards(seats: Seat[], deck: Deck): Seat[] {
  const cards = ROLE_IDS.flatMap(r => Array<RoleId>(deck[r] ?? 0).fill(r));
  for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
  return seats.map((x, i) => ({ ...x, role: cards[i] ?? null }));
}
