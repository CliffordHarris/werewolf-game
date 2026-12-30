// Plays whole games in a real browser: one narrator and six phones. Run `npm run build` first.
import { mkdirSync } from 'node:fs';
import { CODE, NAMES, open, serve } from './kit.mjs';

const ROLES = ['werewolf', 'seer', 'witch', 'bodyguard', 'villager', 'villager'], LAPTOP = { width: 1280, height: 850 };
const TITLES = { werewolf: 'Werewolf', seer: 'Seer', witch: 'Witch', bodyguard: 'Bodyguard' };
const shots = process.env.SHOTS; if (shots) mkdirSync(shots, { recursive: true });
const s = await serve(), done = [], failed = [];
const must = (ok, what) => { if (!ok) throw new Error(what); };

const setupFor = o => ({ 'mk-setup': {
  seats: NAMES.map((name, i) => ({ id: `p${i}`, name, color: ['#8b3fe8', '#ff5d8f', '#1fa8f0', '#ff8a1f', '#1fbf75', '#e0383e'][i], role: (o.roles ?? ROLES)[i] })),
  deck: (o.roles ?? ROLES).reduce((d, r) => ({ ...d, [r]: (d[r] ?? 0) + 1 }), {}), layout: 'oval', preset: null, assign: 'now', phones: { on: o.on ?? true, night: o.night ?? 'closed' },
  options: { reveal: 'role', firstNightKill: true, seerFirstNight: true, vote: o.vote ?? 'thumbs', cultEnds: false, dayTime: 300, defenceTime: 30, wolfTime: 60, tone: 'plain' },
} });
const view = p => { for (let i = p.heard.length - 1; i >= 0; i--) { const m = JSON.parse(p.heard[i]); if (m.t === 'view') return m.view; if (m.t === 'names') return null; } return null; };
const until = async (what, f, ms = 8000) => { for (let t = 0; t < ms; t += 40) { const x = await f(); if (x) return x; await new Promise(r => setTimeout(r, 40)); } throw new Error(`Timed out: ${what}`); };
const shot = (p, name) => (shots ? p.screenshot({ path: `${shots}/${name}.png` }) : null);

async function begin(o = {}) {
  const L = await open(s.browser, s.url, LAPTOP, setupFor(o)), P = [];
  await L.click('nav >> text=Rules'); await L.click('button.go:text-is("Open the room")');
  await L.fill('#roomcode', CODE); await L.click('form button.go'); await L.waitForSelector('.qr');
  const link = await L.inputValue('#link');
  await Promise.all(NAMES.map(async (n, i) => { if (o.missing === i) return; const p = await open(s.browser, link, { width: o.width ?? 390, height: 780 }); await p.click(`.names button:has-text("${n}")`); await p.waitForSelector('text=Waiting for the narrator to deal'); P[i] = p; }));
  await L.click('text=Deal the roles'); await L.click('button:has-text("Begin")'); await L.waitForSelector('.play');
  await until('first night on phones', () => P.every(p => !p || view(p)?.scene === 'night'));
  return { L, P, link };
}
/** Answers whatever each phone is asking. */
async function answer({ P }) {
  await Promise.all(P.map(async (p, i) => {
    const q = p && view(p)?.ask;
    if (!q || q.sent !== null) return;
    if (q.kind === 'vote') await p.click(q.from.includes(`p${i}`) ? '.ballot .no' : '.ballot .yes');
    else {
      const ok = q.from.filter(x => !q.blocked[x] && x !== `p${i}`), id = q.heading === 'Choose a player' && !q.decoy && ok.includes('p4') && i === 0 ? 'p4' : ok.at(-1);
      if (id) await p.click(`.turn .names button:has-text("${NAMES[id.slice(1)]}")`); else await p.click('.send button:not(.go)');
      await p.click('.send .go');
    }
    await until(`${NAMES[i]}’s choice to arrive`, () => { const v = view(p); return !v?.ask || v.ask.turn !== q.turn || v.ask.sent !== null; });
  }));
}
const go = L => L.click('.play .card .go:not([disabled])');
const seat = (L, i) => L.click(`button.seat >> nth=${i}`, { force: true });
const phase = L => L.textContent('.top h1');
const phones = L => L.evaluate(() => JSON.parse(localStorage.getItem('mk-room')).play);
const alive = v => v.people.filter(p => p.alive).map(p => +p.id.slice(1));

async function finish(game, o = {}) {
  const { L, P } = game;
  for (let i = 0; i < 160; i++) {
    const h = await phase(L);
    if (h === 'The end') { await until('the end on phones', () => P.every(p => !p || view(p).scene === 'over')); return; }
    await o.each?.(game, h);
    await answer(game);
    const title = await L.textContent('.play .card h2'), openVote = await L.$('button.go:text-is("Open voting")');
    if (openVote) { await openVote.click(); await until('voting', async () => (await phones(L)).voting); continue; }
    if (/^Day \d/.test(title) && o.vote !== 'pointing') { const live = alive(view(P.find(Boolean))), target = live.at(-1); for (const k of [live[0], target, live[1]]) await seat(L, k); await go(L); continue; }
    if (await L.$('.play .card .go[disabled]')) { // someone has no phone, so the narrator taps for them
      for (const k of [4, 5, 3, 2, 1]) { await seat(L, k); if (!(await L.$('.play .card .go[disabled]'))) break; }
    }
    const before = await L.evaluate(() => [localStorage.getItem('mk-game'), localStorage.getItem('mk-room')].join());
    await go(L);
    const moved = await until('the game to move', async () => before !== await L.evaluate(() => [localStorage.getItem('mk-game'), localStorage.getItem('mk-room')].join()), 600).catch(() => false);
    if (!moved) { const m = await L.textContent('.note.stop').catch(() => ''); if (/tie/.test(m ?? '')) { await L.click('text=Cancel the vote'); await L.click('text=Nobody today'); } else if (m) throw new Error(`Stuck: ${m}`); }
  }
  throw new Error('The game never ended');
}
/** Nothing a phone received may name another living player's role. */
function secrets({ P }) {
  P.forEach((p, i) => { if (p) for (const f of p.heard) { const m = JSON.parse(f); if (m.t !== 'view') continue; const v = m.view; must(v.me === `p${i}`, 'got someone else’s view'); if (v.scene === 'over') continue; for (const x of v.people) must(!x.alive || (!x.role && !x.shown), `${NAMES[i]} was sent ${x.name}’s role`); const t = JSON.stringify([v.title, v.line, v.people.filter(x => x.alive)]); for (const [r, n] of Object.entries(TITLES)) must(!t.includes(n) || v.people.some(x => !x.alive && x.role === r), `${NAMES[i]} saw ${n}: ${t}`); } });
}
async function clean({ L, P }) {
  for (const p of [L, ...P.filter(Boolean)]) { must(!p.errors.length, `errors: ${p.errors.join('; ')}`); must(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'scrolls sideways'); await p.ctx.close(); }
}

const checks = {
  async 'eyes closed, roles shown'() {
    const g = await begin(); await g.L.press('body', 'h');
    await finish(g, { each: async ({ L, P }, h) => {
      if (!/^Night/.test(h)) return;
      const asked = P.filter(p => view(p)?.ask); must(asked.length <= 1, 'more than one phone was called with eyes closed');
      if (asked[0] && shots) { await shot(asked[0], `closed-${view(asked[0]).card.role}`); await shot(L, `closed-laptop`); }
    } });
    secrets(g); await clean(g);
  },
  async 'everyone taps, roles hidden, small phones'() {
    const g = await begin({ night: 'everyone', width: 320 }); let taken = 0;
    await finish(g, { each: async ({ L, P }, h) => {
      const v = P.map(view);
      if (/^Night/.test(h) && !(await phones(L)).paused) { must(v.every(x => !!x.ask === x.people.find(p => p.id === x.me).alive), 'a living player had nothing to tap'); if (taken++ < 4) for (const i of [0, 1, 2, 4]) await shot(P[i], `everyone-${taken}-${NAMES[i]}`); }
      must(!(await L.$('.seat.on, .count, .votes')), 'the hidden laptop showed a choice'); must(!/to execute\. Needs/.test(await L.textContent('.play .card')), 'the hidden laptop showed a total');
    } });
    await shot(g.P[1], 'over'); secrets(g); await clean(g);
  },
  async 'pointing, with a player who has no phone'() { const g = await begin({ vote: 'pointing', missing: 3 }); await g.L.press('body', 'h'); await finish(g, { vote: 'pointing' }); secrets(g); await clean(g); },
  async 'lost connections and refreshes'() {
    const g = await begin(), { L, P } = g; await L.press('body', 'h');
    // The Bodyguard chooses while offline; it goes through when they're back.
    await until('the Bodyguard’s turn', () => view(P[3])?.ask); await P[3].ctx.setOffline(true); await P[3].evaluate(() => dispatchEvent(new Event('offline')));
    await P[3].click('.turn .names button:has-text("Cy")'); await P[3].click('.send .go'); await P[3].ctx.setOffline(false);
    await until('the offline choice', async () => (await phones(L)).choices.p3?.ids?.[0] === 'p2', 15000);
    await L.reload(); await L.waitForSelector('text=The choice is in.'); await until('phones back', async () => (await L.$$('.tag u.ok')).length === 6);
    await go(L); await L.waitForSelector('button:text-is("Next")'); await L.reload(); await L.waitForSelector('button:text-is("Next")'); must((await phones(L)).paused, 'the pause was lost');
    await go(L); await until('the pack’s turn', () => view(P[0])?.ask); await P[0].reload(); await P[0].waitForSelector('.turn');
    await L.click('text=Undo'); await until('the undo on phones', () => view(P[3])?.ask && !view(P[0])?.ask);
    for (let i = 0; i < 40 && !/^Day \d/.test(await L.textContent('.play .card h2')); i++) { await answer(g); await go(L); await L.waitForTimeout(60); }
    const live = alive(view(P[1])); for (const k of [live[0], live.at(-1), live[1]]) await seat(L, k); await go(L); await L.click('text=Open voting'); await until('the vote', () => view(P[live[1]])?.ask?.kind === 'vote'); await shot(P[live[1]], 'vote');
    await P[live[1]].click('.ballot .yes'); await L.waitForSelector(`text=1 of ${live.length} phones have voted`); await shot(L, 'laptop-vote'); await L.reload(); await L.waitForSelector(`text=1 of ${live.length} phones have voted`);
    await finish(g); await clean(g);
  },
  async 'a new phone needs the narrator'() {
    const { L, P, link } = await begin(), p = await open(s.browser, link, { width: 390, height: 780 });
    await p.click('.names button:has-text("Ana")'); await p.waitForSelector('text=Waiting for the narrator to let you in'); must(!p.heard.some(x => x.includes('"view"')), 'saw a card too early');
    await L.click('button:text-is("Let in")'); await p.waitForSelector('text=Hold to see your card'); await P[0].waitForSelector('text=Who are you?');
    await clean({ L, P: [...P, p] });
  },
  async 'hidden roles: narrator taps next to phone choices'() {
    const g = await begin({ missing: 3, roles: ['werewolf', 'seer', 'bodyguard', 'villager', 'villager', 'villager'] }), { L, P } = g, act = () => L.evaluate(() => JSON.parse(localStorage.getItem('mk-game')).actions.at(-1));
    await until('the Bodyguard’s turn', () => view(P[2])?.ask); await P[2].click('.turn .names button:has-text("Ana")'); await P[2].click('.send .go'); await L.waitForSelector('text=The choice is in.');
    await seat(L, 5); await seat(L, 5); await go(L); must((await act()).ids[0] === 'p0', 'a stray tap lost the phone’s choice');
    for (let i = 0; i < 40 && !/^Day \d/.test(await L.textContent('.play .card h2')); i++) { await answer(g); await go(L); await L.waitForTimeout(60); }
    const live = alive(view(P[1])), out = [0, 1, 2, 3, 4, 5].find(x => !live.includes(x)); must(live.includes(3), 'Dee should be alive');
    const target = live.filter(i => i !== 3).at(-1), yes = live.filter(i => i !== 3 && i !== target).slice(0, 3);
    for (const k of [yes[0], target, yes[1]]) await seat(L, k); await go(L); await L.click('text=Open voting');
    for (const i of yes) { await until('the vote', () => view(P[i])?.ask?.kind === 'vote'); await P[i].click('.ballot .yes'); }
    await L.waitForSelector(`text=${yes.length} of ${live.length - 1} phones have voted`); await seat(L, yes[0]); await L.click('text=Close the vote');
    must((await act()).yes?.length === yes.length, `a tap cancelled a vote (${out} was out)`);
    await L.click('text=Phones'); await L.click('button:text-is("Close the room")'); await L.click('button:text-is("Close it")'); await P[1].waitForSelector('text=The room is closed');
    await L.click('button:text-is("Reconnect")'); await P[1].click('text=Try again'); await P[1].waitForSelector('text=Hold to see your card'); await clean(g);
  },
  async 'hidden roles: a tie is voted again from scratch'() {
    const g = await begin({ vote: 'pointing', missing: 3 }), { L, P } = g;
    must(await L.$('.play .card .go[disabled]'), 'expected to wait'); await L.click('text=Show roles'); await seat(L, 5); await go(L); await go(L); await L.click('text=Hide roles');
    for (let i = 0; i < 40 && !/^Day \d/.test(await L.textContent('.play .card h2')); i++) { await answer(g); await go(L); await L.waitForTimeout(60); }
    const live = alive(view(P[1])).filter(i => i !== 3), [a, b] = live, vote = async (i, x) => { await until('a ballot', () => view(P[i])?.ask && view(P[i]).ask.sent === null); await P[i].click(`.turn .names button:has-text("${NAMES[x]}")`); await P[i].click('.send .go'); await until('the vote', () => view(P[i])?.ask?.sent); };
    await L.click('text=Open voting'); await go(L); await L.waitForSelector('text=Nobody has voted yet.');
    await vote(a, b); await seat(L, a); await go(L); await L.waitForSelector('text=It’s a tie'); must(!(await L.$('.count')), 'old taps were kept after a tie');
    await P[a].waitForSelector('text=It’s a tie, so vote again.'); await vote(a, b); await go(L);
    const t = await L.evaluate(() => JSON.parse(localStorage.getItem('mk-game')).actions.at(-1)); must(JSON.stringify(t) === JSON.stringify({ t: 'point', tally: { [`p${b}`]: 1 } }), `counted ${JSON.stringify(t)}`); await clean(g);
  },
  async 'no phones'() {
    const L = await open(s.browser, s.url, LAPTOP, setupFor({ on: false })); await L.click('nav >> text=Rules'); await L.click('button.go:has-text("Begin night one")');
    for (let i = 0; i < 120 && await phase(L) !== 'The end'; i++) {
      if (/^Day \d/.test(await L.textContent('.play .card h2'))) { await L.click('text=Nobody today'); continue; }
      if (await L.$('button.go:text-is("Werewolves win")')) { await go(L); continue; }
      for (let k = 5; k >= 1 && await L.$('.play .card .go[disabled]'); k--) await seat(L, k);
      await go(L);
    }
    must(await phase(L) === 'The end', 'never ended'); must(!L.sockets.length, 'opened a connection'); await clean({ L, P: [] });
  },
};
const only = process.argv[2];
await Promise.all(Object.entries(checks).filter(([n]) => !only || n.includes(only)).map(async ([name, f]) => { const t = Date.now(); try { await f(); done.push(name); console.log(`ok    ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); } catch (e) { failed.push(name); console.log(`FAIL  ${name}: ${e.message.split('\n').slice(0, 3).join(' ')}`); } }));
await s.stop();
console.log(`${done.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
