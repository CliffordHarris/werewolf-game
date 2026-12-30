import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { WIRE } from '../src/wire.ts';
import { makeSite, siteAddress } from './site.ts';

const CODES = { group: 'practice moon', narrator: 'practice wolf' }, dir = mkdtempSync(join(tmpdir(), 'mk-site-'));
const listen = (s: Server) => new Promise<number>(ok => s.listen(0, '127.0.0.1', () => ok((s.address() as AddressInfo).port)));
let seen: { method?: string; url?: string; headers: IncomingHttpHeaders; body: string }[] = [], main: Server, site: ReturnType<typeof makeSite>, alone: ReturnType<typeof makeSite>, at: string, lone: string;
beforeAll(async () => {
  mkdirSync(join(dir, 'assets')); writeFileSync(join(dir, 'index.html'), '<h1>app</h1>'); writeFileSync(join(dir, 'sw.js'), '1'); writeFileSync(join(dir, 'assets/a-1.js'), '2');
  main = createServer(async (q, r) => { let body = ''; for await (const p of q) body += p; seen.push({ method: q.method, url: q.url, headers: q.headers, body }); r.writeHead(q.url!.includes('missing') ? 404 : 200, { 'Content-Type': 'application/json', 'Set-Cookie': 'x=1' }).end('{"games":[]}'); });
  site = makeSite({ dir, codes: CODES, history: `http://127.0.0.1:${await listen(main)}`, hosts: ['moon.example'] }); alone = makeSite({ dir, codes: CODES });
  at = `127.0.0.1:${await listen(site.http)}`; lone = `127.0.0.1:${await listen(alone.http)}`;
});
beforeEach(() => { seen = []; });
afterAll(() => { for (const s of [main, site.http, alone.http]) { s.closeAllConnections(); s.close(); } rmSync(dir, { recursive: true }); });

describe('the app’s files', () => {
  it('are served with the same security headers as Netlify', async () => {
    const r = await fetch(`http://${at}/`);
    expect([r.status, await r.text(), r.headers.get('content-type')]).toEqual([200, '<h1>app</h1>', 'text/html; charset=utf-8']);
    expect(r.headers.get('content-security-policy')).toContain("default-src 'self'"); expect(r.headers.get('x-robots-tag')).toBe('noindex');
  });
  it('are kept only when their name changes with their contents', async () => {
    const cache = async (p: string) => (await fetch(`http://${at}${p}`)).headers.get('cache-control');
    expect([await cache('/'), await cache('/sw.js'), await cache('/assets/a-1.js')]).toEqual(['no-cache', 'no-cache', 'public, max-age=31536000, immutable']);
  });
  it('are the only files it gives out', async () => {
    for (const p of ['/nope', '/../package.json', '/%2e%2e/package.json', '/assets', '/%']) expect((await fetch(`http://${at}${p}`)).status).toBe(404);
    expect((await fetch(`http://${at}/`, { method: 'POST' })).status).toBe(405);
  });
});

describe('the group’s history', () => {
  it('comes from the main site', async () => {
    const r = await fetch(`http://${at}/api/games?ids=a,b`, { headers: { authorization: 'Bearer practice%20moon', cookie: 'private=1' } });
    expect([r.status, await r.json(), r.headers.get('set-cookie'), r.headers.get('cache-control')]).toEqual([200, { games: [] }, null, 'no-store']);
    expect(seen[0]).toMatchObject({ method: 'GET', url: '/api/games?ids=a,b' }); expect(seen[0].headers.authorization).toBe('Bearer practice%20moon'); expect(seen[0].headers.cookie).toBeUndefined();
    expect((await fetch(`http://${at}/api/games`, { method: 'POST', body: '{"games":[1]}' })).status).toBe(200); expect(seen[1].body).toBe('{"games":[1]}');
    expect((await fetch(`http://${at}/api/shared/missing`)).status).toBe(404);
  });
  it('passes on nothing else', async () => {
    for (const p of ['/api/other', '/api/games/%2e%2e/%2e%2e/admin', '/api/gamesx']) expect((await fetch(`http://${at}${p}`)).status).toBe(404);
    expect((await fetch(`http://${at}/api/games`, { method: 'POST', body: 'x'.repeat(2_000_001) })).status).toBe(413);
    expect(seen).toEqual([]);
  });
  it('says so when it isn’t set up or can’t be reached', async () => {
    const r = await fetch(`http://${lone}/api/games`); expect(r.status).toBe(503); expect((await r.json()).error).toContain('isn’t set up here');
    const gone = makeSite({ dir, codes: CODES, history: 'http://127.0.0.1:1' }), port = await listen(gone.http);
    const g = await fetch(`http://127.0.0.1:${port}/api/games`); expect(g.status).toBe(502); expect((await g.json()).error).toContain('Can’t reach'); gone.http.closeAllConnections(); gone.http.close();
  });
  it('takes the address however it’s typed', () => {
    expect(['moon.netlify.app', 'https://moon.netlify.app/', ' https://moon.netlify.app/#x ', '', undefined].map(siteAddress)).toEqual(['https://moon.netlify.app', 'https://moon.netlify.app', 'https://moon.netlify.app', undefined, undefined]);
    expect(() => siteAddress('not a site')).toThrow('MOONKEEPER_HISTORY');
  });
});

it('opens rooms under its public name, refuses other websites, and hangs up politely when it stops', async () => {
  const dial = (origin: string) => new WebSocket(`ws://${at}/api/room`, { origin });
  expect(await new Promise<string>(ok => dial('https://evil.example').on('error', e => ok(e.message)))).toContain('403');
  const s = dial('https://moon.example'), first = new Promise<string>((ok, no) => { s.on('message', d => ok(String(d))); s.on('error', no); });
  s.on('open', () => s.send(JSON.stringify({ t: 'open', wire: WIRE, secret: 'a'.repeat(64), code: CODES.narrator, names: [], claims: {}, dealt: false })));
  expect(JSON.parse(await first)).toMatchObject({ t: 'opened' });
  const shut = new Promise<number>(ok => s.on('close', ok)); site.stop(); expect(await shut).toBe(1012);
});
