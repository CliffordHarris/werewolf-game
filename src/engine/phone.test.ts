import { describe, expect, it } from 'vitest';
import { DEFAULT_OPTIONS, byId, play, range, step, type Action, type Config, type Options } from './game.ts';
import { ROLES, ROLE_IDS, type RoleId } from './roles.ts';
import { phoneNightfall, phoneScript, phoneSunrise } from './script.ts';
import { accept, actors, freshPhones, status, suggest, table, turnKey, view, type Ask, type NightStyle, type PhoneState, type PhoneView, type Suggestion } from './phone.ts';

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

const everyone = freshPhones('everyone'), STYLES: NightStyle[] = ['closed', 'everyone'];
const ids = (c: Config) => c.seats.map(s => s.id);
/** A player answers on their phone. Fails the test if the answer isn't taken. */
function send(c: Config, a: Action[], ph: PhoneState, id: string, picked: string[] | null): PhoneState {
  const t = table(c, a, ph), next = accept(t, ph, id, { turn: turnKey(t, ph), ids: picked });
  if (!next) throw new Error(`${id} was refused`);
  return next;
}
const ask = (c: Config, a: Action[], id: string, ph: PhoneState = closed) => see(c, a, id, ph).ask;
const at = (c: Config, role: string, picks: Partial<Record<string, string[]>> = {}, from: Action[] = []) => until(c, from, g => step(g)?.role === role && step(g)?.kind !== 'identify', picks);
const day = (c: Config, a: Action[] = [], picks: Partial<Record<string, string[]>> = {}): Action[] => [...until(c, a, dawn, picks), { t: 'continue' }];

describe('taking a turn', () => {
  it('asks only the called player with eyes closed, and everyone when everyone taps', () => {
    const c = cfg(['seer', 'werewolf', ...V]), a = at(c, 'seer');
    expect(ids(c).filter(i => ask(c, a, i))).toEqual(['p0']);
    expect(ids(c).filter(i => ask(c, a, i, everyone))).toEqual(ids(c));
    expect(ask(c, a, 'p2', everyone)).toMatchObject({ decoy: true, small: 'Who do you suspect?', heading: 'Choose a player', pass: 'Nobody' });
    expect(ask(c, a, 'p0')).toMatchObject({ decoy: false, small: 'Who do you want to check?', min: 1, max: 1, pass: null, grey: true });
    expect(actors(table(c, a, closed), closed)).toEqual(['p0']);
  });

  it('tells a called player what they need to know without asking anything', () => {
    const c = cfg(['mason', 'mason', 'werewolf', 'cursed', ...V]);
    expect(see(c, at(c, 'mason'), 'p0')).toMatchObject({ ask: null, line: 'Fellow Masons: Ben.' });
    expect(see(c, at(c, 'mason'), 'p2').line).toBe('Close your eyes until you’re called.');
    expect(ask(c, at(c, 'mason'), 'p0', everyone)).toMatchObject({ decoy: true, small: 'Fellow Masons: Ben. Who do you suspect?' });
    expect(see(c, at(c, 'cursed'), 'p3').line).toBe('You are still a villager.');
  });

  it('lets the pack see each other choose, and agree, including on nobody', () => {
    const c = cfg(['werewolf', 'werewolf', ...V], { firstNightKill: true }), all = ids(c), sug = (ph: PhoneState, joined = all) => suggest(table(c, [], ph), ph, joined);
    const one = send(c, [], closed, 'p0', ['p3']), split = send(c, [], one, 'p1', ['p4']), agreed = send(c, [], split, 'p1', ['p3']);
    expect([one, split, agreed].map(p => sug(p).state)).toEqual(['waiting', 'split', 'ready']);
    expect(sug(agreed).action).toEqual({ t: 'pick', ids: ['p3'] });
    expect(ask(c, [], 'p1', one)!.small).toBe('Who is your victim? Your pack: Ana chose Dee.');
    expect(ask(c, [], 'p0', one)!.small).toBe('Who is your victim? Your pack: Ben hasn’t chosen.');
    const none = send(c, [], send(c, [], closed, 'p0', []), 'p1', []);
    expect(sug(none)).toMatchObject({ state: 'ready', action: { t: 'pick', ids: [] } });
    // A werewolf without a phone doesn't hold the pack up.
    expect(sug(one, all.filter(i => i !== 'p1')).state).toBe('ready');
    expect(ask(c, [], 'p0')!.blocked).toEqual({ p0: 'Ana is in your pack.', p1: 'Ben is in your pack.' });
  });

  it('gives two more victims for the Wolf Cub', () => {
    const c = cfg(['werewolf', 'cub', ...V, ...V], { firstNightKill: true });
    expect(ask(c, [], 'p0')!.bonus).toEqual({ id: 'p1', extra: 2 });
    expect(send(c, [], closed, 'p0', ['p1', 'p3', 'p4']).choices.p0.ids).toHaveLength(3);
    expect(() => send(c, [], closed, 'p0', ['p3', 'p4'])).toThrow();
  });

  it('turns the Witch’s taps into heal and poison', () => {
    const c = cfg(['witch', 'werewolf', ...V, 'seer'], { firstNightKill: true }), a = at(c, 'witch', { pack: ['p2'] }), q = ask(c, a, 'p0')!;
    expect(q).toMatchObject({ min: 0, max: 2, pass: 'No potion', small: 'Dying tonight: Cy. Tap them to heal, or someone else to poison.' });
    const act = (picked: string[]) => { const ph = send(c, a, closed, 'p0', picked); return suggest(table(c, a, ph), ph, ids(c)).action; };
    expect(act(['p2', 'p4'])).toEqual({ t: 'witch', heal: 'p2', poison: 'p4' });
    expect(act([])).toEqual({ t: 'witch', heal: undefined, poison: undefined });
    expect(() => act(['p3', 'p4'])).toThrow(); // one deadly potion
  });

  it('gives an answer only after the narrator confirms', () => {
    const c = cfg(['seer', 'werewolf', ...V]), a = at(c, 'seer'), done: Action[] = [...a, { t: 'pick', ids: ['p1'] }];
    for (const ph of [closed, everyone]) {
      const sent = send(c, a, ph, 'p0', ['p1']), paused = { ...sent, paused: true };
      expect(see(c, a, 'p0', sent)).toMatchObject({ read: null, card: { notes: [] }, ask: { sent: ['p1'] } });
      expect(see(c, done, 'p0', paused)).toMatchObject({ read: 'Night 1: Ben is a werewolf.', ask: null });
    }
    expect(see(c, done, 'p2', { ...closed, paused: true }).read).toBeNull();
    expect(see(c, done, 'p2', { ...everyone, paused: true }).read).toBe('Nothing new tonight. Keep watching the others.');
  });

  it('refuses choices that aren’t allowed', () => {
    const c = cfg(['bodyguard', 'werewolf', ...V]), night2: Action[] = [...day(c, [], { bodyguard: ['p2'] }), { t: 'sleep' }], a = at(c, 'bodyguard', {}, night2), t = table(c, a, closed), turn = turnKey(t, closed);
    const no = (id: string, picked: string[] | null, key = turn, ph = closed) => accept(table(c, a, ph), ph, id, { turn: key, ids: picked });
    expect(no('p0', ['p2'])).toBeNull(); // protected last night
    expect(no('p0', [])).toBeNull();
    expect(no('p0', ['p3', 'p4'])).toBeNull();
    expect(no('p0', ['nobody'])).toBeNull();
    expect(no('p0', null)).toBeNull(); // only decoys may answer without names
    expect(no('p3', ['p4'])).toBeNull(); // not called
    expect(no('p0', ['p3'], 'old')).toBeNull();
    expect(no('p0', ['p3'])).not.toBeNull();
    expect(no('p3', ['p4'], turn, everyone)!.choices.p3.ids).toBeNull(); // a decoy's names are dropped even if sent
  });

  it('ignores a choice made before an undo, and follows a narrator’s fix', () => {
    const c = cfg(['seer', 'werewolf', ...V]), a = at(c, 'seer'), old = { turn: turnKey(table(c, a, closed), closed), ids: ['p1'] }, after = { ...closed, round: 1 };
    expect(accept(table(c, a, after), after, 'p0', old)).toBeNull();
    const fixed: Action[] = [...day(c), { t: 'fix', id: 'p0', op: 'role', role: 'hunter' }];
    expect(see(c, fixed, 'p0').card.role).toBe('hunter');
  });

  it('lets the Hunter shoot once their turn comes', () => {
    const c = cfg(['hunter', 'werewolf', ...V], { firstNightKill: true }), a = until(c, [], dawn, { pack: ['p0'] });
    expect(ask(c, a, 'p0', { ...closed, paused: true })).toBeNull();
    expect(ask(c, a, 'p0')).toMatchObject({ heading: 'Choose a player', small: 'You are dying. Who will you take with you?', pass: 'Hold fire', decoy: false });
    const shot = send(c, a, closed, 'p0', ['p3']), hold = send(c, a, closed, 'p0', []);
    expect(suggest(table(c, a, shot), shot, ids(c)).action).toEqual({ t: 'hunter', id: 'p3' });
    expect(suggest(table(c, a, hold), hold, ids(c)).action).toEqual({ t: 'hunter', id: undefined });
  });
});

describe('voting', () => {
  const c = cfg(['idiot', 'pacifist', 'mayor', 'werewolf', ...V]), a: Action[] = [...day(c), { t: 'accuse', target: 'p3', by: 'p1', second: 'p2' }], open = { ...closed, voting: true };

  it('waits for the narrator to open the vote', () => {
    expect(ask(c, a, 'p4')).toBeNull();
    expect(ask(c, a, 'p4', open)).toMatchObject({ kind: 'vote', heading: 'Execute Dee?', from: ['p3'], blocked: {} });
  });

  it('locks the Idiot and the Pacifist to their vote', () => {
    const why = 'That isn’t open to you. Check your card.';
    expect([ask(c, a, 'p0', open)!.blocked, ask(c, a, 'p1', open)!.blocked]).toEqual([{ no: why }, { yes: why }]);
    expect(() => send(c, a, open, 'p0', [])).toThrow();
    expect(() => send(c, a, open, 'p1', ['p3'])).toThrow();
  });

  it('counts votes, then says who voted without giving a number', () => {
    let ph = open;
    for (const i of ['p2', 'p4', 'p5']) ph = send(c, a, ph, i, ['p3']);
    ph = send(c, a, ph, 'p6', []);
    const s = suggest(table(c, a, ph), ph, ids(c));
    expect(s).toMatchObject({ state: 'ready', action: { t: 'vote', yes: ['p2', 'p4', 'p5'] }, done: 4, of: 9 });
    const v = see(c, [...a, s.action!], 'p7', freshPhones('closed'));
    expect(v.line).toContain('Voted to execute: Ana, Cy, Eli and Fay.');
    expect(v.line).not.toMatch(/\d/);
    expect(see(c, [...a, { t: 'vote', yes: [] }], 'p7').line).toBe('Dee was spared. Voted to execute: Ana.');
  });

  it('counts pointing, with the Mayor twice', () => {
    const c2 = cfg(['mayor', 'werewolf', ...V], { vote: 'pointing' }), a2 = day(c2);
    let ph: PhoneState = { ...closed, voting: true };
    expect(ask(c2, a2, 'p0', ph)!.blocked).toEqual({ p0: 'Choose someone else.' });
    ph = send(c2, a2, send(c2, a2, ph, 'p0', ['p1']), 'p2', ['p3']);
    const s = suggest(table(c2, a2, ph), ph, ids(c2));
    expect(s.action).toEqual({ t: 'point', tally: { p1: 2, p3: 1 } });
    expect(see(c2, [...a2, s.action!], 'p4', ph).line).toContain('Voted to execute: Ana.');
  });

  it('puts a dying Hunter before an open accusation', () => {
    const c2 = cfg(['hunter', 'werewolf', ...V, ...V]), a2: Action[] = [...day(c2), { t: 'accuse', target: 'p1', by: 'p2', second: 'p4' }, { t: 'fix', id: 'p0', op: 'kill' }];
    const ph = send(c2, a2, closed, 'p0', ['p3']);
    expect(suggest(table(c2, a2, ph), ph, ids(c2)).action).toEqual({ t: 'hunter', id: 'p3' });
  });

  it('tells phones why they are voting again after a tie', () => {
    const c2 = cfg(['mayor', 'werewolf', ...V], { vote: 'pointing' }), a2 = day(c2);
    expect(ask(c2, a2, 'p2', { ...open, tie: true })!.small).toBe('It’s a tie, so vote again. Who should the village execute?');
  });

  it('leaves out anyone who is away', () => {
    const c2 = cfg(['hag', 'werewolf', ...V]), a2: Action[] = [...day(c2, [], { hag: ['p3'] }), { t: 'accuse', target: 'p1', by: 'p2', second: 'p4' }];
    expect(ask(c2, a2, 'p3', open)).toBeNull();
    expect(suggest(table(c2, a2, open), open, ids(c2)).of).toBe(6);
  });
});

describe('secrecy', () => {
  const rng = (s: number) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const shape = (q: Ask) => ({ kind: q.kind, heading: q.heading, from: q.from, grey: q.grey, pass: q.pass });
  const NAMED = new RegExp(ROLE_IDS.map(r => ROLES[r].name).sort((x, y) => y.length - x.length).join('|'), 'g');

  it.each(STYLES)('never gives away a role in whole games (%s)', style => {
    for (let seed = 0; seed < 150; seed++) {
      const r = rng(seed * 977 + 5), any = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)], n = 6 + Math.floor(r() * 9);
      const pool = ROLE_IDS.filter(x => x !== 'villager' && x !== 'mason' && x !== 'werewolf'), roles: RoleId[] = ['werewolf'];
      while (roles.length < n) { const x = r() < .3 ? 'villager' : pool.splice(Math.floor(r() * pool.length), 1)[0]; if (x) roles.push(x); }
      roles.sort(() => r() - .5);
      const c = cfg(roles, { reveal: any(['role', 'side', 'none']), firstNightKill: r() < .5, vote: any(['thumbs', 'pointing']) }), all = ids(c), a: Action[] = [];
      let ph = freshPhones(style);
      for (let i = 0; i < 400; i++) {
        const t = table(c, a, ph), g = t.now, views = new Map<string, PhoneView>(all.map(p => [p, view(t, ph, p)]));
        for (const [p, v] of views) {
          const known = new Set(v.people.filter(x => !x.alive || v.scene === 'over').map(x => x.id));
          for (const x of v.people) if (!known.has(x.id) && (x.role || x.shown)) throw new Error(`seed ${seed}: ${x.name} is shown to ${p}`);
          // Role names may appear only for the dead when roles are revealed, or as the narrator reads them aloud.
          const mayName = new Set<string>(['Hunter', 'Prince', ...(c.options.reveal === 'role' || v.scene === 'over' ? [...known].map(x => ROLES[byId(g, x).role!].name) : [])]);
          for (const m of [v.title, v.line].join(' ').match(NAMED) ?? []) if (!mayName.has(m)) throw new Error(`seed ${seed}: ${v.line}`);
          const own = new Set<string>([ROLES[v.card.role].name, 'Seer', 'Mason']);
          for (const m of JSON.stringify([v.ask, v.read, v.card.notes]).match(NAMED) ?? []) if (!own.has(m)) throw new Error(`seed ${seed}: ${v.card.role} was told about the ${m}: ${JSON.stringify(v.ask)}`);
        }
        if (style === 'everyone' && g.phase === 'night') {
          const asks = [...views.values()].flatMap(v => (v.ask ? [v.ask] : []));
          const first = JSON.stringify(asks[0] && shape(asks[0]));
          for (const q of asks) if (JSON.stringify(shape(q)) !== first) throw new Error(`seed ${seed}: ${JSON.stringify(shape(q))} is not ${first}`);
          expect(new Set([...views].filter(([p]) => byId(g, p).alive).map(([, v]) => v.read === null)).size).toBe(1);
        }
        if (g.phase === 'over') break;
        if (ph.paused) { ph = { ...ph, paused: false }; continue; }
        for (const [p, v] of views) if (v.ask) {
          const q = v.ask, free = q.from.filter(x => !q.blocked[x]);
          const pick = q.decoy ? null : q.kind === 'vote' ? (q.blocked.yes || (!q.blocked.no && r() < .4) ? [] : q.from) : q.min ? free.sort(() => r() - .5).slice(0, q.min) : r() < .2 || !free.length ? [] : [any(free)];
          if (pick && pick.length < q.min) continue; // nobody left to choose: the narrator overrides
          ph = send(c, a, ph, p, pick);
        }
        const s = suggest(table(c, a, ph), ph, all), st = step(g);
        let next: Action;
        if (s.action) next = s.action;
        else if (st) next = st.kind === 'pick' ? { t: 'pick', ids: [], force: true } : st.kind === 'witch' ? { t: 'witch' } : { t: 'next' };
        else if (g.hunters.length) next = { t: 'hunter' };
        else if (g.parity) next = { t: 'parity', end: r() < .5 };
        else if (g.phase !== 'day') next = { t: 'continue' };
        else if (c.options.vote === 'thumbs' && !g.accused) { const up = g.players.filter(p => p.alive && p.id !== g.exiled).map(p => p.id).sort(() => r() - .5); next = up.length > 2 && r() < .8 ? { t: 'accuse', target: up[0], by: up[1], second: up[2] } : { t: 'sleep' }; }
        else if (!ph.voting) { ph = { ...ph, voting: true }; continue; }
        else next = { t: 'sleep' };
        try { play(c, [...a, next]); } catch { next = { t: 'sleep' }; } // a tie
        a.push(next);
        ph = { ...ph, paused: !!st, voting: false };
      }
      expect(play(c, a).phase, `seed ${seed} never ended`).toBe('over');
    }
  }, 60_000);

  it('gives a Villager the same screens whoever holds the other roles', () => {
    const roles: RoleId[] = ['villager', 'seer', 'witch', 'bodyguard', 'werewolf', 'cub', 'minion', 'mason', 'mason', 'cupid', 'sorceress', 'hag', 'pi', 'cursed'], r = rng(7);
    for (const style of STYLES) for (let k = 0; k < 20; k++) {
      const other: RoleId[] = ['villager', ...roles.slice(1).sort(() => r() - .5)], seen = [roles, other].map(x => {
        const c = cfg([...x], { firstNightKill: true, reveal: 'none' }), a: Action[] = [], out: string[] = [];
        for (let g = play(c, a); g.phase === 'night'; g = play(c, a)) {
          for (const paused of [false, true]) out.push(JSON.stringify(see(c, a, 'p0', { ...freshPhones(style), paused: paused && !!a.length })));
          const s = step(g)!, free = g.players.filter(p => p.role !== 'villager' && !['werewolf', 'cub'].includes(p.role!)).map(p => p.id);
          a.push(s.kind === 'pick' ? { t: 'pick', ids: free.slice(0, Math.max(1, range(g).min)), force: true } : s.kind === 'witch' ? { t: 'witch' } : { t: 'next' });
        }
        return out;
      });
      expect(seen[0]).toEqual(seen[1]);
    }
  });

  it('doesn’t show through the decoys that the Wolf Cub or the Witch has died', () => {
    const c = cfg(['cub', 'werewolf', 'witch', ...V, ...V], { reveal: 'none' }), a = day(c);
    const next = (dead: string, role: string) => ask(c, at(c, role, {}, [...a, { t: 'fix', id: dead, op: 'kill' }, { t: 'sleep' }]), 'p5', everyone)!;
    for (const role of ['pack', 'witch']) {
      const [x, y] = [next('p0', role), next('p2', role)];
      expect({ ...x, turn: '', from: [] }).toEqual({ ...y, turn: '', from: [] });
    }
  });
});

describe('the narrator’s screen with phones', () => {
  it('never asks players to point, or anyone to close their eyes when everyone taps', () => {
    const roles = ROLE_IDS.filter(r => r !== 'villager'), c = cfg([...roles.slice(0, 14), 'werewolf', ...V], { firstNightKill: true }), rest = cfg([...roles.slice(14), ...V], { reveal: 'none' });
    let steps = 0;
    for (const k of [c, rest]) for (const reached of [[] as Action[], [...day(k), { t: 'sleep' } as Action]]) {
      const a = [...reached];
      for (let g = play(k, a); g.phase === 'night'; g = play(k, a)) {
        const s = step(g)!; steps++;
        for (const style of STYLES) {
          const x = phoneScript(g, s, style), aloud = `${x.say} ${x.then ?? ''}`;
          expect(`${aloud} ${x.note}`).not.toMatch(/\b(point|tap|raise|thumb)/i);
          if (style === 'everyone') expect(aloud).not.toMatch(/(open|close) your eyes/i);
        }
        a.push(s.kind === 'pick' ? { t: 'pick', ids: [], force: true } : s.kind === 'witch' ? { t: 'witch' } : { t: 'next' });
      }
    }
    expect(steps).toBeGreaterThan(25);
  });

  it('uses the agreed lines', () => {
    const c = cfg(['seer', 'werewolf', ...V]), g = play(c, at(c, 'seer')), s = step(g)!;
    expect(phoneScript(g, s, 'closed')).toMatchObject({ say: 'Seer, open your eyes and look at your phone.', then: 'Seer, close your eyes.' });
    expect(phoneScript(g, s, 'everyone')).toMatchObject({ say: 'Seer, it’s your turn. Everyone, choose on your phones.', then: 'Everyone, hold to read your phone.' });
    expect(phoneNightfall(g, 'everyone')).toMatch(/Everyone, eyes on your own phone\.$/); expect(phoneSunrise(g, 'everyone')).toMatch(/Everyone, look up\.$/);
    expect(phoneNightfall(g, 'closed')).toMatch(/close your eyes\.$/);
  });

  it('says how the choice is going, without names or hints while roles are hidden', () => {
    const name = (id: string) => ({ a: 'Ana', b: 'Ben', c: 'Cy' })[id]!, sug = (state: Suggestion['state'], done = 1, of = 2): Suggestion => ({ state, action: state === 'ready' ? { t: 'pick', ids: ['c'] } : null, picks: state === 'split' ? [{ id: 'a', ids: ['c'] }, { id: 'b', ids: [] }] : [], done, of });
    expect(status(sug('waiting'), 'closed', false, name)).toBe('Waiting for a choice.');
    expect(status(sug('ready'), 'closed', true, name)).toBe('The choice is in.');
    expect(status(sug('split'), 'closed', false, name)).toBe('The pack hasn’t agreed: Ana chose Cy, Ben chose nobody.');
    expect(status(sug('split'), 'closed', true, name)).toBe('The pack hasn’t agreed yet.');
    expect(status(sug('ready', 7, 9), 'everyone', false, name)).toBe('7 of 9 done. The choice is in.');
    for (const st of ['none', 'waiting', 'split', 'ready'] as const) expect(status(sug(st, 7, 9), 'everyone', true, name)).toBe('7 of 9 done.');
  });

  it('tells everyone else they are not in love', () => {
    const c = cfg(['cupid', 'werewolf', ...V]), a = at(c, 'lovers', { cupid: ['p2', 'p3'] });
    expect(see(c, a, 'p2').line).toBe('You and Dee are in love.');
    expect(see(c, a, 'p4').line).toBe('You are not in love. Close your eyes.');
  });
});
