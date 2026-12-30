import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getStore, type Store } from '@netlify/blobs';
import { BlobsServer } from '@netlify/blobs/server';
import { handle, MAX_BATCH, type Codes } from './api.ts';
import type { GameRecord } from '../src/engine/history.ts';
import { DEFAULT_OPTIONS } from '../src/engine/game.ts';

const CODE = 'full moon café', BOSS = 'only the narrator', CODES: Codes = { group: CODE, narrator: BOSS };
let dir: string, server: BlobsServer, store: Store, n = 0, port: number;
beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), 'mk-')); server = new BlobsServer({ directory: dir, token: 't' }); ({ port } = await server.start()); });
afterAll(async () => { await server.stop(); await rm(dir, { recursive: true }); });
beforeEach(() => { const edgeURL = `http://localhost:${port}`; store = getStore({ name: `s${n++}`, siteID: 'x', token: 't', edgeURL, uncachedEdgeURL: edgeURL, consistency: 'strong' }); });

const game = (id: string): GameRecord => ({ id, startedAt: 1, endedAt: 2, layout: 'oval', config: { seats: [{ id: 'a', name: 'Ana', color: '#ff0000', role: 'seer' }], deck: { seer: 1 }, options: DEFAULT_OPTIONS }, actions: [], side: 'village', nights: 1, story: [{ title: 'Night 1', lines: ['Nobody died.'] }], fates: [{ name: 'Ana', role: 'seer', wolf: false, won: true }] });
async function ask(method: string, path: string, body?: unknown, code: string | null = CODE, set: Codes = CODES) {
  const r = await handle(new Request(`http://x/api/${path}`, { method, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body), headers: code === null ? {} : { Authorization: `Bearer ${encodeURIComponent(code)}` } }), store, set);
  return { status: r.status, body: await r.json() as any };
}
const post = (games: unknown[], restore?: string[], code = CODE) => ask('POST', 'games', { games, restore }, code);

describe('group history', () => {
  it('needs the passcode for everything but share links', async () => {
    await post([game('g1')]);
    for (const [m, p] of [['GET', 'games'], ['GET', 'games?ids=g1'], ['POST', 'games'], ['DELETE', 'games/g1'], ['POST', 'games/g1/link']] as const)
      for (const code of [null, '', 'wrong', CODE + ' ']) expect((await ask(m, p, m === 'POST' ? { games: [] } : undefined, code)).status).toBe(401);
    expect((await ask('GET', 'games')).body.games).toEqual(['g1']);
  });
  it('stays shut when the site has no passcode or a short one', async () => {
    for (const group of [undefined, '', 'short']) for (const code of [group ?? '', BOSS]) expect((await ask('GET', 'games', undefined, code, { group, narrator: BOSS })).status).toBe(503);
  });
  it('saves and returns games', async () => {
    expect((await post([game('g1'), game('g2')])).body.saved.sort()).toEqual(['g1', 'g2']);
    expect((await ask('GET', 'games?ids=g1,nope')).body.games).toEqual([game('g1')]);
  });
  it('never overwrites a game', async () => {
    await post([game('g1')]); await post([{ ...game('g1'), nights: 9 }]);
    expect((await ask('GET', 'games?ids=g1')).body.games[0].nights).toBe(1);
  });
  it('refuses damaged games, strange ids and oversized requests', async () => {
    const evil = { ...game('g3'), config: { ...game('g3').config, seats: [{ id: 'a', name: 'A', color: '"><script>', role: null }] } };
    expect((await post([evil, game('../gone/x'), null, { id: 'z' }])).body.saved).toEqual([]);
    expect((await ask('GET', 'games')).body.games).toEqual([]);
    expect((await ask('POST', 'games', 'nope')).status).toBe(400);
    expect((await post(Array(MAX_BATCH + 1).fill(game('g')))).status).toBe(400);
    expect((await ask('POST', 'games', 'x'.repeat(2_000_001))).status).toBe(413);
    expect((await ask('GET', 'games?ids=../x')).status).toBe(400);
  });
  it('leaves stray entries out of the list', async () => {
    await post([game('g1')]); await store.set('games/.half-written', 'x'); await store.set('gone/a b', 'x');
    expect((await ask('GET', 'games')).body).toEqual({ games: ['g1'], gone: [], narrator: false });
  });
  it('lets only the narrator delete or restore', async () => {
    await post([game('g1')]);
    expect((await ask('DELETE', 'games/g1')).status).toBe(403);
    for (const narrator of [undefined, '', 'short', CODE]) for (const code of [CODE, narrator ?? '']) expect([401, 403]).toContain((await ask('DELETE', 'games/g1', undefined, code, { group: CODE, narrator })).status);
    expect((await ask('GET', 'games')).body).toEqual({ games: ['g1'], gone: [], narrator: false });
    expect((await ask('DELETE', 'games/g1', undefined, BOSS)).status).toBe(200);
    expect((await post([game('g1')], ['g1'])).body.refused).toEqual(['g1']);
    expect((await ask('GET', 'games', undefined, BOSS)).body).toEqual({ games: [], gone: ['g1'], narrator: true });
  });
  it('keeps deleted games deleted unless a backup restores them', async () => {
    await post([game('g1')]); await ask('DELETE', 'games/g1', undefined, BOSS);
    expect((await ask('GET', 'games')).body).toEqual({ games: [], gone: ['g1'], narrator: false });
    expect((await post([game('g1')])).body.refused).toEqual(['g1']);
    expect((await post([game('g1')], ['g1'], BOSS)).body.saved).toEqual(['g1']);
    expect((await ask('GET', 'games')).body).toEqual({ games: ['g1'], gone: [], narrator: false });
  });
  it('opens exactly one game from a link, until it is deleted', async () => {
    await post([game('g1'), game('g2')]);
    const { token } = (await ask('POST', 'games/g1/link')).body;
    expect(token).toMatch(/^[a-f0-9]{32}$/);
    expect((await ask('POST', 'games/g1/link')).body.token).toBe(token);
    expect((await ask('GET', `shared/${token}`, undefined, null)).body.game.id).toBe('g1');
    for (const t of ['g1', 'g2', '0'.repeat(32), '']) expect((await ask('GET', `shared/${t}`, undefined, null)).status).toBe(404);
    await ask('DELETE', 'games/g1', undefined, BOSS);
    expect((await ask('GET', `shared/${token}`, undefined, null)).status).toBe(404);
    expect((await ask('POST', 'games/none/link')).status).toBe(404);
  });
});
