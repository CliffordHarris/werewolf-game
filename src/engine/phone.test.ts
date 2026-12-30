import { describe, expect, it } from 'vitest';
import { DEFAULT_OPTIONS, play, step, type Action, type Config, type Options } from './game';
import type { RoleId } from './roles';
import { freshPhones, table, view, type PhoneState } from './phone';

const NAMES = 'Ana Ben Cy Dee Eli Fay Gus Hal Ivy Jo Kit Lou Mia Ned Ola Pam Quin Ray Sue Tom'.split(' ');
const cfg = (roles: RoleId[], o: Partial<Options> = {}): Config => ({
  seats: roles.map((role, i) => ({ id: 'p' + i, name: NAMES[i], color: '#ffffff', role })),
  deck: roles.reduce<Record<string, number>>((d, r) => ({ ...d, [r]: (d[r] ?? 0) + 1 }), {}),
  options: { ...DEFAULT_OPTIONS, ...o },
});
const V: RoleId[] = ['villager', 'villager', 'villager', 'villager', 'villager'];
const closed = freshPhones('closed');
const see = (c: Config, a: Action[], id: string, ph: PhoneState = closed) => view(table(c, a, ph), ph, id);
/** Adds actions until `stop` is true, using `picks` for a role's choice and the narrator's Next elsewhere. */
function until(c: Config, a: Action[], stop: (g: ReturnType<typeof play>) => boolean, picks: Partial<Record<string, string[]>> = {}): Action[] {
  const out = [...a];
  for (let g = play(c, out); !stop(g); g = play(c, out)) {
    const s = step(g);
    if (!s) throw new Error(`Never stopped: ${g.phase}`);
    out.push(s.kind === 'pick' ? { t: 'pick', ids: picks[s.role] ?? [], force: true } : s.kind === 'witch' ? { t: 'witch' } : { t: 'next' });
  }
  return out;
}
const dawn = (g: ReturnType<typeof play>) => g.phase === 'dawn';

describe('what a phone shows', () => {
  it('gives a player their own card and nobody else’s', () => {
    const v = see(cfg(['seer', 'werewolf', ...V]), [], 'p0');
    expect(v.card.role).toBe('seer');
    expect(v.people.every(p => p.role === null && p.shown === '')).toBe(true);
  });

  it('tells the Seer the Lycan is a werewolf, and nothing more', () => {
    const c = cfg(['seer', 'lycan', 'werewolf', ...V]), v = see(c, until(c, [], dawn, { seer: ['p1'] }), 'p0');
    expect(v.card.notes).toEqual(['Night 1: Ben is a werewolf.']);
    expect(JSON.stringify(v)).not.toMatch(/lycan/i);
  });

  it('writes down every other kind of answer', () => {
    const c = cfg(['sorceress', 'pi', 'seer', 'werewolf', ...V]), a = until(c, [], dawn, { sorceress: ['p2'], pi: ['p5'], seer: ['p1'] });
    expect(see(c, a, 'p0').card.notes).toEqual(['Night 1: Cy is the Seer.']);
    expect(see(c, a, 'p1').card.notes).toEqual(['Night 1: no werewolf among Eli, Fay and Gus.']);
    expect(see(c, a, 'p2').card.notes).toEqual(['Night 1: Ben is not a werewolf.']);
  });

  it('introduces Lovers, Masons, the pack and the Minion’s wolves once they are called', () => {
    const c = cfg(['cupid', 'mason', 'mason', 'werewolf', 'lonewolf', 'minion', ...V]), all = until(c, [], dawn, { cupid: ['p1', 'p3'] });
    expect(see(c, [], 'p1').card.notes).toEqual([]);
    expect(see(c, all, 'p1').card.notes).toEqual(['You and Dee are in love.', 'Fellow Masons: Cy.']);
    expect(see(c, all, 'p3').card.notes).toEqual(['You and Ben are in love.', 'Your pack: Eli.']);
    expect(see(c, all, 'p5').card.notes).toEqual(['The werewolves: Dee and Eli.']);
    expect(see(c, all, 'p0').card.notes).toEqual([]);
  });

  it('hides night deaths until the day starts', () => {
    const c = cfg(['werewolf', ...V, 'seer'], { firstNightKill: true }), a = until(c, [], dawn, { pack: ['p1'], seer: ['p2'] });
    const ben = (x: Action[], id = 'p2') => see(c, x, id).people.find(p => p.id === 'p1')!;
    expect(ben(a)).toMatchObject({ alive: true, shown: '' });
    expect(see(c, a, 'p1').line).toBe('Listen to the narrator.');
    expect(ben([...a, { t: 'continue' }])).toMatchObject({ alive: false, shown: 'Villager', role: 'villager' });
  });

  it('follows the reveal rule for the dead', () => {
    const shown = (reveal: Options['reveal']) => {
      const c = cfg(['werewolf', 'werewolf', ...V], { reveal }), a: Action[] = [...until(c, [], dawn), { t: 'continue' }, { t: 'fix', id: 'p0', op: 'kill' }];
      const p = see(c, a, 'p3').people[0];
      return [p.shown, p.role];
    };
    expect([shown('role'), shown('side'), shown('none')]).toEqual([['Werewolf', 'werewolf'], ['Werewolf', null], ['', null]]);
  });

  it('tells the Cursed only when they are called', () => {
    const c = cfg(['cursed', 'werewolf', 'seer', ...V], { firstNightKill: true });
    const next = until(c, [], g => step(g)?.role === 'cursed', { pack: ['p0'] }), paused = { ...closed, paused: true };
    expect(see(c, next, 'p0', paused).card.turned).toBe(false);
    expect(see(c, next, 'p0').card).toMatchObject({ turned: true, notes: ['You are a werewolf now.'], side: 'You’re on the werewolves’ side' });
    expect(see(c, next, 'p1').card.notes).toEqual(['You are the only werewolf.']);
  });

  it('never tells the wounded Tough Guy or a cult recruit', () => {
    const c = cfg(['tough', 'cultleader', 'werewolf', ...V], { firstNightKill: true }), a: Action[] = [...until(c, [], dawn, { pack: ['p0'], cultleader: ['p3'] }), { t: 'continue' }];
    expect(see(c, a, 'p0').card.notes).toEqual([]);
    expect(see(c, a, 'p3').card.notes).toEqual([]);
    expect(see(c, a, 'p1').card.notes).toEqual(['Your cult: Dee.']);
  });

  it('tells the Apprentice they are the Seer when they are first called', () => {
    const c = cfg(['apprentice', 'seer', 'werewolf', ...V], { firstNightKill: true });
    const day: Action[] = [...until(c, [], dawn, { pack: ['p1'], seer: ['p2'] }), { t: 'continue' }, { t: 'sleep' }];
    expect(see(c, day, 'p0').card.notes).toEqual([]);
    expect(see(c, until(c, day, g => step(g)?.role === 'seer'), 'p0').card.notes).toEqual(['You are the Seer now.']);
  });

  it('shows no notes before the game starts', () => {
    const c = cfg(['mason', 'mason', 'werewolf', ...V]), v = view(table(c, [], closed), closed, 'p0', false);
    expect([v.scene, v.card.notes]).toEqual(['dealt', []]);
  });

  it('shows every role once the game is over', () => {
    const c = cfg(['werewolf', ...V], { reveal: 'none' }), v = see(c, [...until(c, [], dawn), { t: 'fix', id: 'p0', op: 'kill' }, { t: 'continue' }], 'p1');
    expect(v).toMatchObject({ scene: 'over', won: true, title: 'The village wins' });
    expect(v.people.every(p => p.role)).toBe(true);
  });
});
