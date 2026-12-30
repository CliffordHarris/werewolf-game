import { describe, expect, it } from 'vitest';
import { DEFAULT_OPTIONS, accuseBlocked, answer, apply, blocked, byId, cheering, dying, living, newGame, play, range, step, tally, voters, type Action, type Config, type Game, type Options, type StepRole } from './game.ts';
import { ROLES, ROLE_IDS, type RoleId } from './roles.ts';
import { addBlocked, addRole, balance, deckSize, maxWolves, nameWarnings, packSize, preset, warnings, type Preset } from './setup.ts';

const cfg = (roles: RoleId[], o: Partial<Options> = {}): Config => ({
  seats: roles.map((role, i) => ({ id: 'p' + i, name: 'P' + i, color: '#fff', role })),
  deck: roles.reduce<Record<string, number>>((d, r) => ({ ...d, [r]: (d[r] ?? 0) + 1 }), {}),
  options: { ...DEFAULT_OPTIONS, ...o },
});
const id = (g: Game, r: RoleId) => g.players.find(p => p.role === r)!.id;
const up = (g: Game, i: string) => byId(g, i).alive;
type Picks = Partial<Record<StepRole, string[]>> & { heal?: string; poison?: string };
/** Plays through the night, using the given picks and a legal default elsewhere. */
function night(g: Game, p: Picks = {}) {
  while (g.phase === 'night') {
    const s = step(g)!;
    if (s.kind === 'pick') {
      const min = range(g).min, dflt = g.players.filter(x => !blocked(g, x.id)).slice(-min).map(x => x.id);
      apply(g, { t: 'pick', ids: p[s.role] ?? (min ? dflt : []) });
    } else if (s.kind === 'witch') apply(g, { t: 'witch', heal: p.heal, poison: p.poison });
    else apply(g, { t: 'next' });
  }
  return g;
}
const cont = (g: Game) => { if (g.parity) apply(g, { t: 'parity', end: false }); apply(g, { t: 'continue' }); };
const skipDay = (g: Game) => { cont(g); apply(g, { t: 'sleep' }); };
/** Game that has reached night 2. */
const night2 = (roles: RoleId[], o: Partial<Options> = {}, first: Picks = {}) => { const g = night(newGame(cfg(roles, o)), first); skipDay(g); return g; };
const execute = (g: Game, t: string) => {
  const [by, second] = voters(g).filter(p => p.id !== t).map(p => p.id);
  apply(g, { t: 'accuse', target: t, by, second });
  apply(g, { t: 'vote', yes: voters(g).map(p => p.id) });
};
const V: RoleId[] = ['villager', 'villager', 'villager', 'villager', 'villager'];

describe('night order', () => {
  it('follows the rulebook order, with first-night roles first', () => {
    const roles = ROLE_IDS.filter(r => r !== 'villager');
    const g = newGame(cfg([...roles, ...V, ...V]));
    expect(g.steps.map(s => s.role)).toEqual(['cupid', 'lovers', 'mason', 'bodyguard', 'pack', 'minion', 'cursed', 'witch', 'seer', 'pi', 'sorceress', 'spellcaster', 'hag', 'cultleader']);
    expect(g.steps.find(s => s.role === 'pack')!.kind).toBe('show');
    night(g); skipDay(g);
    expect(g.steps.map(s => s.role)).toEqual(['bodyguard', 'pack', 'cursed', 'witch', 'seer', 'pi', 'sorceress', 'spellcaster', 'hag', 'cultleader']);
  });
  it('finds out who has which card on night one, then fills in villagers', () => {
    const c = cfg(['hunter', 'seer', 'werewolf', 'werewolf', 'cub', ...V]);
    c.seats.forEach(s => (s.role = null));
    const g = newGame(c);
    expect(g.steps.map(s => `${s.role}:${s.kind}`)).toEqual(['hunter:identify', 'werewolf:identify', 'cub:identify', 'pack:show', 'seer:identify', 'seer:pick']);
    apply(g, { t: 'identify', ids: ['p0'] });
    expect(() => apply(g, { t: 'identify', ids: ['p2'] })).toThrow('exactly 2');
    expect(() => apply(g, { t: 'identify', ids: ['p0', 'p2'] })).toThrow('already has a card');
    apply(g, { t: 'identify', ids: ['p2', 'p3'] }); apply(g, { t: 'identify', ids: ['p4'] }); apply(g, { t: 'next' });
    expect(byId(g, 'p9').role).toBeNull();
    apply(g, { t: 'identify', ids: ['p1'] });
    expect(byId(g, 'p9').role).toBe('villager');
  });
  it('keeps calling dead roles only when the village was not told', () => {
    for (const [reveal, n] of [['none', 1], ['side', 1], ['role', 0]] as const) {
      const g = night2(['seer', 'werewolf', 'bodyguard', ...V], { reveal });
      night(g, { pack: [id(g, 'bodyguard')], bodyguard: ['p4'] }); skipDay(g);
      expect(g.steps.filter(s => s.role === 'bodyguard' && s.kind === 'fake')).toHaveLength(n);
    }
  });
  it('refuses to skip a step that needs a choice', () => {
    const g = night2(['bodyguard', 'werewolf', ...V]);
    expect(() => apply(g, { t: 'next' })).toThrow('needs a choice');
    expect(() => apply(g, { t: 'pick', ids: [] })).toThrow('must choose');
    apply(g, { t: 'pick', ids: [], force: true });
    expect(g.log.some(l => l.text.includes('override'))).toBe(true);
  });
});

describe('night powers', () => {
  it('kills nobody on the first night by default, but can', () => {
    expect(night(newGame(cfg(['werewolf', ...V]))).news).toEqual([]);
    expect(night(newGame(cfg(['werewolf', ...V], { firstNightKill: true })), { pack: ['p1'] }).news).toEqual([{ id: 'p1', cause: 'wolves' }]);
  });
  it('Bodyguard saves, and cannot repeat', () => {
    const g = night2(['bodyguard', 'werewolf', ...V], {}, { bodyguard: ['p2'] });
    expect(() => apply(g, { t: 'pick', ids: ['p2'] })).toThrow('last night');
    night(g, { bodyguard: ['p3'], pack: ['p3'] });
    expect(g.news).toEqual([]);
    skipDay(g);
    expect(blocked(g, 'p2')).toBeNull();
  });
  it('wolves cannot eat werewolves', () => {
    const g = night2(['werewolf', 'werewolf', 'lonewolf', ...V, ...V]);
    expect(blocked(g, 'p1')).toMatch('pack'); expect(blocked(g, 'p2')).toMatch('pack');
    expect(() => apply(g, { t: 'pick', ids: ['p3', 'p4'] })).toThrow('at most 1');
  });
  it('Witch heals, poisons, and has one of each', () => {
    const g = night2(['witch', 'werewolf', ...V, ...V]);
    night(g, { pack: ['p2'], heal: 'p2', poison: 'p3' });
    expect(g.news).toEqual([{ id: 'p3', cause: 'poison' }]);
    skipDay(g);
    expect(g.steps.find(s => s.role === 'witch')).toMatchObject({ kind: 'fake', why: 'used' });
  });
  it('Witch only heals the dying and never reuses a potion', () => {
    const g = night2(['witch', 'werewolf', ...V, ...V]);
    apply(g, { t: 'pick', ids: ['p2'] });
    expect(() => apply(g, { t: 'witch', heal: 'p3' })).toThrow('dying tonight');
    apply(g, { t: 'witch', heal: 'p2' }); skipDay(g);
    apply(g, { t: 'pick', ids: ['p2'] });
    expect(() => apply(g, { t: 'witch', heal: 'p2' })).toThrow('already used');
  });
  it('Bodyguard also stops poison', () => {
    const g = night2(['witch', 'werewolf', 'bodyguard', ...V], {}, { bodyguard: ['p3'] });
    expect(night(g, { bodyguard: ['p4'], poison: 'p4' }).news).toEqual([]);
  });
  it('Seer is fooled by Lycan, Minion and Sorceress; the P.I. is not', () => {
    const g = newGame(cfg(['seer', 'lycan', 'minion', 'sorceress', 'lonewolf', 'werewolf', ...V, ...V]));
    while (step(g)!.role !== 'seer') apply(g, { t: 'next' });
    expect(['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].map(i => answer(g, i)!.yes)).toEqual([true, false, false, true, true, false]);
    expect(blocked(g, 'p0')).toMatch('themselves');
    const h = newGame(cfg(['pi', 'lycan', 'villager', 'werewolf', ...V]));
    while (step(h)!.role !== 'pi') apply(h, { t: 'next' });
    expect(answer(h, 'p1')!.yes).toBe(false); expect(answer(h, 'p2')!.yes).toBe(true);
  });
  it('P.I. counts the nearest living neighbors, around the circle', () => {
    const g = night2(['pi', 'villager', 'villager', 'villager', 'villager', 'villager', 'werewolf']);
    night(g, { pack: ['p5'] }); skipDay(g); apply(g, { t: 'pick', ids: [] });
    expect(answer(g, 'p4')!.yes).toBe(true); expect(answer(g, 'p0')!.yes).toBe(true); expect(answer(g, 'p2')!.yes).toBe(false);
  });
  it('Sorceress finds the Seer, and the Apprentice once promoted', () => {
    const g = night2(['seer', 'apprentice', 'sorceress', 'werewolf', ...V]);
    night(g, { pack: ['p0'] }); skipDay(g); apply(g, { t: 'pick', ids: ['p5'] });
    expect(step(g)).toMatchObject({ role: 'seer', kind: 'pick' });
    expect(blocked(g, 'p1')).toMatch('themselves');
    apply(g, { t: 'pick', ids: ['p3'] });
    expect(answer(g, 'p1')!.yes).toBe(true);
  });
  it('a Seer attacked tonight still gets tonight’s check', () => {
    const g = night2(['seer', 'werewolf', ...V]);
    apply(g, { t: 'pick', ids: ['p0'] });
    expect(step(g)).toMatchObject({ role: 'seer', kind: 'pick' });
  });
  it('Apprentice alone starts on night two', () => {
    const g = newGame(cfg(['apprentice', 'werewolf', ...V]));
    expect(g.steps.some(s => s.role === 'seer')).toBe(false);
    night(g); skipDay(g);
    expect(g.steps.some(s => s.role === 'seer')).toBe(true);
  });
  it('Cursed turns instead of dying, and joins the pack', () => {
    const g = night2(['cursed', 'werewolf', 'witch', 'seer', ...V]);
    apply(g, { t: 'pick', ids: ['p0'] }); apply(g, { t: 'next' });
    expect(dying(g)).toEqual([]);
    apply(g, { t: 'witch' });
    expect(answer(g, 'p0')!.yes).toBe(true);
    night(g); expect(up(g, 'p0')).toBe(true); skipDay(g);
    expect(blocked(g, 'p0')).toMatch('pack');
  });
  it('a protected Cursed does not turn', () => {
    const g = night2(['cursed', 'werewolf', 'bodyguard', ...V], {}, { bodyguard: ['p4'] });
    night(g, { bodyguard: ['p0'], pack: ['p0'] });
    expect(byId(g, 'p0').turned).toBe(false);
  });
  it('Tough Guy dies one night late', () => {
    const g = night2(['tough', 'werewolf', ...V, ...V]);
    night(g, { pack: ['p0'] }); expect(g.news).toEqual([]); skipDay(g);
    night(g, { pack: ['p3'] });
    expect(g.news.map(n => n.id).sort()).toEqual(['p0', 'p3']);
    expect(g.news.find(n => n.id === 'p0')!.cause).toBe('wound');
  });
  it('attacking a wounded Tough Guy again changes nothing', () => {
    const g = night2(['tough', 'werewolf', ...V, ...V]);
    night(g, { pack: ['p0'] }); skipDay(g); night(g, { pack: ['p0'] });
    expect(g.news).toHaveLength(1); expect(g.wound).toBeUndefined();
  });
  it('Diseased makes the pack skip a night, silently or not', () => {
    const g = night2(['diseased', 'werewolf', ...V, ...V]);
    night(g, { pack: ['p0'] }); skipDay(g);
    expect(g.steps[0]).toMatchObject({ role: 'pack', kind: 'note' });
    const h = night2(['diseased', 'werewolf', ...V, ...V], { reveal: 'none' });
    night(h, { pack: ['p0'] }); skipDay(h); night(h, { pack: ['p4'] });
    expect(h.news).toEqual([]); skipDay(h); night(h, { pack: ['p4'] }); expect(h.news).toHaveLength(1);
  });
  it('Wolf Cub: two victims the next night, once', () => {
    const g = night(newGame(cfg(['cub', 'werewolf', ...V, ...V]))); cont(g);
    execute(g, 'p0'); cont(g);
    expect(range(g).max).toBe(2);
    night(g, { pack: ['p3', 'p4'] }); expect(g.news).toHaveLength(2); skipDay(g);
    expect(range(g).max).toBe(1);
  });
  it('eating the Cub allows two more that night, unless the Cub was protected', () => {
    const g = night2(['cub', 'werewolf', ...V, ...V]);
    expect(range(g, ['p0']).max).toBe(3);
    night(g, { pack: ['p0', 'p3', 'p4'] }); expect(g.news).toHaveLength(3); skipDay(g);
    expect(range(g).max).toBe(1);
    const h = night2(['cub', 'werewolf', 'bodyguard', ...V, ...V], {}, { bodyguard: ['p5'] });
    expect(night(h, { bodyguard: ['p0'], pack: ['p0', 'p3', 'p4'] }).news).toEqual([]);
  });
  it('Spellcaster silences once per player; Hag exiles for one day', () => {
    const g = night2(['spellcaster', 'hag', 'werewolf', ...V, ...V], {}, { spellcaster: ['p4'], hag: ['p5'] });
    apply(g, { t: 'pick', ids: [] });
    expect(blocked(g, 'p4')).toMatch('already been silenced');
    apply(g, { t: 'pick', ids: ['p6'] });
    expect(blocked(g, 'p1')).toMatch('themselves');
    apply(g, { t: 'pick', ids: ['p7'] });
    expect([g.silenced, g.exiled]).toEqual(['p6', 'p7']);
    cont(g);
    expect(accuseBlocked(g, 'p7', 'target')).toMatch('away');
    expect(voters(g).some(p => p.id === 'p7')).toBe(false);
  });
});

describe('chains', () => {
  const L: RoleId[] = ['cupid', 'hunter', 'werewolf', ...V, ...V];
  it('Lovers die together', () => {
    const g = night2(L, {}, { cupid: ['p4', 'p5'] });
    expect(night(g, { pack: ['p4'] }).news).toEqual([{ id: 'p4', cause: 'wolves' }, { id: 'p5', cause: 'grief' }]);
  });
  it('Hunter shoots in the morning, before anything else continues', () => {
    const g = night2(L, {}, { cupid: ['p4', 'p5'] });
    night(g, { pack: ['p1'] });
    expect(() => apply(g, { t: 'continue' })).toThrow('Hunter');
    apply(g, { t: 'hunter', id: 'p4' });
    expect(g.news.map(n => n.id)).toEqual(['p1', 'p4', 'p5']);
  });
  it('a Hunter who dies of grief also shoots, and can end the game', () => {
    const g = night(newGame(cfg(L)), { cupid: ['p1', 'p5'] }); cont(g);
    execute(g, 'p5');
    expect(g.result).toBeUndefined();
    apply(g, { t: 'hunter', id: 'p2' });
    expect(g.result!.side).toBe('village');
  });
  it('grief waits for a Lover who is away', () => {
    const g = night(newGame(cfg(['cupid', 'hag', 'werewolf', ...V, ...V])), { cupid: ['p4', 'p5'], hag: ['p5'] }); cont(g);
    execute(g, 'p4'); expect(up(g, 'p5')).toBe(true); cont(g);
    night(g, { pack: [] }); expect(up(g, 'p5')).toBe(false);
  });
});

describe('day', () => {
  it('needs an accusation, a second, and more than half', () => {
    const g = night(newGame(cfg(['werewolf', ...V, 'villager', 'villager']))); cont(g);
    expect(() => apply(g, { t: 'vote', yes: [] })).toThrow('second');
    expect(() => apply(g, { t: 'accuse', target: 'p0', by: 'p1', second: 'p1' })).toThrow('Someone else');
    expect(() => apply(g, { t: 'accuse', target: 'p0', by: 'p0', second: 'p1' })).toThrow('being accused');
    apply(g, { t: 'accuse', target: 'p1', by: 'p0', second: 'p2' });
    apply(g, { t: 'vote', yes: ['p0', 'p2', 'p3', 'p4'] });
    expect([g.phase, up(g, 'p1')]).toEqual(['day', true]);
    execute(g, 'p1'); expect([g.phase, up(g, 'p1')]).toEqual(['dusk', false]);
  });
  it('counts Mayor twice, Idiot always yes, Pacifist always no', () => {
    const g = night(newGame(cfg(['mayor', 'idiot', 'pacifist', 'werewolf', ...V])));
    expect(tally(g, [])).toEqual({ votes: 1, total: 10, needed: 6 });
    expect(tally(g, ['p0', 'p2']).votes).toBe(3);
  });
  it('Prince survives the vote and night falls', () => {
    const g = night(newGame(cfg(['prince', 'werewolf', ...V]))); cont(g); execute(g, 'p0');
    expect([up(g, 'p0'), g.phase, g.princeSaved]).toEqual([true, 'dusk', 'p0']); cont(g); expect(g.night).toBe(2);
  });
  it('pointing vote executes the top player and refuses ties', () => {
    const g = night(newGame(cfg(['werewolf', ...V], { vote: 'pointing' }))); cont(g);
    expect(() => apply(g, { t: 'point', tally: { p1: 2, p2: 2 } })).toThrow('tie');
    expect(() => apply(g, { t: 'point', tally: { p1: 9 } })).toThrow('more votes');
    apply(g, { t: 'point', tally: { p1: 3, p2: 2 } }); expect(up(g, 'p1')).toBe(false);
  });
  it('narrator can fix mistakes', () => {
    const g = night(newGame(cfg(['werewolf', 'hunter', ...V]))); cont(g);
    apply(g, { t: 'fix', id: 'p1', op: 'kill' }); expect([g.phase, g.hunters]).toEqual(['dusk', ['p1']]);
    apply(g, { t: 'fix', id: 'p1', op: 'revive' }); expect(g.hunters).toEqual([]); expect(up(g, 'p1')).toBe(true);
  });
});

describe('endings', () => {
  const voteOut = (roles: RoleId[], out: string[], first: Picks = {}, o: Partial<Options> = {}) => {
    const g = night(newGame(cfg(roles, o)), first); cont(g);
    out.forEach((t, i) => { if (i) { cont(g); night(g, { pack: [] }); cont(g); } execute(g, t); });
    return g;
  };
  it('village wins when every wolf is dead; a dead Tanner also wins', () => {
    const g = voteOut(['tanner', 'werewolf', 'minion', ...V], ['p0', 'p1']);
    expect(g.result!.side).toBe('village');
    expect(g.result!.winners).toContain('p0'); expect(g.result!.winners).not.toContain('p2');
  });
  it('asks at parity instead of ending', () => {
    const g = voteOut(['werewolf', 'villager', 'villager', 'villager', 'villager'], ['p1', 'p2', 'p3']);
    expect([g.parity, g.result]).toEqual([true, undefined]);
    expect(() => apply(g, { t: 'continue' })).toThrow('Decide');
    apply(g, { t: 'parity', end: true }); expect(g.result!).toEqual({ side: 'wolves', winners: ['p0'] });
  });
  it('Lone Wolf wins with one other left, and the pack does not', () => {
    const g = voteOut(['lonewolf', 'werewolf', 'villager', 'villager', 'villager'], ['p1', 'p2', 'p3']);
    expect(g.result).toEqual({ side: 'lone', winners: ['p0'] });
  });
  it('mixed Lovers win only as the last two', () => {
    const g = voteOut(['cupid', 'werewolf', 'villager', 'villager', 'villager'], ['p0', 'p3', 'p4'], { cupid: ['p1', 'p2'] });
    expect(g.result).toEqual({ side: 'lovers', winners: ['p1', 'p2'] });
  });
  it('Cult Leader shares a win if every survivor was recruited', () => {
    const g = night(newGame(cfg(['cultleader', 'werewolf', 'villager', 'villager', 'villager'])), { cultleader: ['p2'] }); cont(g);
    execute(g, 'p3'); cont(g); night(g, { pack: [], cultleader: ['p4'] }); cont(g); execute(g, 'p1');
    expect(g.result!.side).toBe('village'); expect(g.result!.winners).toEqual(['p0', 'p2', 'p3', 'p4']);
  });
});

describe('setup', () => {
  it('presets are full, legal and roughly balanced', () => {
    for (const k of ['first', 'classic', 'secrets'] as Preset[]) for (let n = 6; n <= 30; n++) {
      const d = preset(k, n);
      expect(deckSize(d)).toBe(n); expect(packSize(d)).toBeGreaterThan(0);
      expect(warnings(d, n).filter(w => w.stop)).toEqual([]);
      for (const r of ROLE_IDS) expect(d[r] ?? 0).toBeLessThanOrEqual(ROLES[r].max);
      if (k !== 'first') expect(Math.abs(balance(d)), `${k} ${n}`).toBeLessThanOrEqual(5);
    }
  });
});

describe('setup safeguards', () => {
  const stops = (d: Parameters<typeof warnings>[0], n: number) => warnings(d, n).filter(w => w.stop).map(w => w.text);
  it('presets fit from the smallest table up', () => {
    for (const k of ['first', 'classic', 'secrets'] as Preset[]) for (let n = 5; n <= 30; n++) expect(stops(preset(k, n), n), `${k} ${n}`).toEqual([]);
  });
  it('caps the whole pack, not just plain werewolves', () => {
    const d = { seer: 1, werewolf: 1, cub: 1, villager: 5 };
    expect(maxWolves(8)).toBe(2);
    for (const r of ['werewolf', 'lonewolf'] as RoleId[]) { expect(addBlocked(d, r, 8)).toMatch(/at most 2/); expect(addRole(d, r, 8)).toBe(d); }
    expect(stops({ seer: 1, werewolf: 3, villager: 4 }, 8).join()).toMatch(/Too many werewolves/);
  });
  it('no order of adding roles can overfill the table or the pack', () => {
    for (let n = 5; n <= 30; n++) {
      let d = preset('first', n);
      for (let i = 0; i < 3; i++) for (const r of [...ROLE_IDS].reverse()) d = addRole(d, r, n);
      expect(deckSize(d)).toBe(n); expect(packSize(d)).toBeLessThanOrEqual(maxWolves(n));
      for (const r of ROLE_IDS) { expect(d[r] ?? 0).toBeGreaterThanOrEqual(0); expect(d[r] ?? 0).toBeLessThanOrEqual(ROLES[r].max); }
    }
  });
  it('a new role takes a villager’s place, and is refused when none are left', () => {
    expect(addRole({ seer: 1, werewolf: 1, villager: 4 }, 'witch', 6)).toEqual({ seer: 1, werewolf: 1, villager: 3, witch: 1 });
    expect(addBlocked({ seer: 1, werewolf: 1, witch: 1, hunter: 1, prince: 1 }, 'mayor', 5)).toMatch(/Remove one/);
  });
  it('catches blank and repeated names', () => {
    const seats = (...x: string[]) => x.map((name, i) => ({ id: 'p' + i, name, color: '#fff' }));
    expect(nameWarnings(seats('Ana', 'Ben'))).toEqual([]);
    expect(nameWarnings(seats('Ana', ' ana', 'ANA', ' '))).toHaveLength(2);
  });
});

describe('whole games', () => {
  const rng = (s: number) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  it.each([6, 12, 20, 26])('always finish with %i players, and replay exactly', n => {
    for (let seed = 0; seed < 250; seed++) {
      const r = rng(seed * 31 + n), any = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
      const bag: RoleId[] = ROLE_IDS.filter(x => x !== 'villager').sort(() => r() - .5).slice(0, Math.floor(n * .7));
      if (!bag.includes('werewolf')) bag[0] = 'werewolf';
      while (bag.length < n) bag.push('villager');
      const c = cfg(bag, { reveal: any(['role', 'side', 'none']), vote: any(['thumbs', 'pointing']), firstNightKill: r() < .5, cultEnds: r() < .5 });
      if (r() < .5) c.seats.forEach(s => (s.role = null));
      const truth = [...bag], g = newGame(c), done: Action[] = [];
      const go = (a: Action) => { apply(g, a); done.push(a); };
      for (let i = 0; g.phase !== 'over'; i++) {
        expect(i, `seed ${seed} never ended`).toBeLessThan(2000);
        const s = step(g), ok = g.players.filter(p => !blocked(g, p.id)).map(p => p.id);
        if (s?.kind === 'identify') go({ t: 'identify', ids: truth.flatMap((x, j) => x === s.role ? ['p' + j] : []) });
        else if (s?.kind === 'pick') {
          const ids: string[] = [], pool = ok.sort(() => r() - .5), want = Math.max(range(g).min, r() < .85 ? 1 : 0);
          if (pool.length) while (ids.length < want || (ids.length < range(g, ids).max && r() < .7 && pool.length)) { const x = pool.pop(); if (!x) break; ids.push(x); }
          while (ids.length > range(g, ids).max) ids.pop();
          go({ t: 'pick', ids, force: ids.length < range(g).min });
        } else if (s?.kind === 'witch') go({ t: 'witch', heal: !g.healUsed && dying(g).length && r() < .5 ? any(dying(g)) : undefined, poison: !g.poisonUsed && r() < .2 ? any(living(g)).id : undefined });
        else if (s) go({ t: 'next' });
        else if (g.hunters.length) { const t = living(g).filter(p => p.id !== g.exiled); go({ t: 'hunter', id: t.length && r() < .8 ? any(t).id : undefined }); }
        else if (g.parity) go({ t: 'parity', end: r() < .5 });
        else if (g.phase !== 'day') go({ t: 'continue' });
        else {
          const v = voters(g).sort(() => r() - .5);
          if (c.options.vote === 'pointing' && v.length) go({ t: 'point', tally: { [v[0].id]: 1 } });
          else if (v.length > 2 && r() < .9) { go({ t: 'accuse', target: v[0].id, by: v[1].id, second: v[2].id }); go({ t: 'vote', yes: v.filter(() => r() < .7).map(p => p.id) }); }
          else go({ t: 'sleep' });
        }
        expect(g.lovers.length !== 2 || byId(g, g.lovers[0]).alive === byId(g, g.lovers[1]).alive || g.griefDue.length > 0).toBe(true);
      }
      expect(g.result).toBeDefined();
      expect(play(c, done)).toEqual(g);
    }
  });
});

describe('cheering', () => {
  const day = () => { const g = newGame(cfg(['werewolf', 'werewolf', 'seer', 'lycan', 'villager', 'villager', 'villager', 'villager'])); Object.assign(g, { phase: 'day', steps: [], at: 0 }); return g; };
  const trial = (g: Game, target: string) => apply(g, { t: 'accuse', by: 'p4', target, second: 'p5' });
  const most = ['p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
  it('everyone left jumps when a werewolf is executed', () => { const g = day(); trial(g, 'p0'); expect(cheering(g, { t: 'vote', yes: most })).toEqual(['p1', ...most]); expect(byId(g, 'p0').alive).toBe(true); });
  it('the werewolves jump when one of them is spared', () => { const g = day(); trial(g, 'p0'); expect(cheering(g, { t: 'vote', yes: ['p4'] })).toEqual(['p0', 'p1']); });
  it('nobody jumps for a villager, or a Lycan, either way', () => { for (const t of ['p6', 'p3']) for (const yes of [most, []]) { const g = day(); trial(g, t); expect(cheering(g, { t: 'vote', yes })).toEqual([]); } });
  it('works for pointing votes, and ignores a tie', () => {
    const g = day(); g.config.options.vote = 'pointing';
    expect(cheering(g, { t: 'point', tally: { p0: 5, p4: 1 } })).toHaveLength(7);
    expect(cheering(g, { t: 'point', tally: { p0: 2, p4: 2 } })).toEqual([]);
    expect(cheering(g, { t: 'sleep' })).toEqual([]);
  });
});
