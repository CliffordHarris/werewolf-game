import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { WIRE } from '../src/wire.ts';
import { serveRooms } from './dev.ts';

let http: Server, port: number;
beforeAll(async () => { http = createServer((_q, r) => r.end('page')); serveRooms(http, { group: 'practice moon', narrator: 'practice wolf' }); await new Promise<void>(d => http.listen(0, '127.0.0.1', d)); port = (http.address() as AddressInfo).port; });
afterAll(() => { http.closeAllConnections(); http.close(); });

const dial = (path = '/api/room', origin?: string) => new WebSocket(`ws://127.0.0.1:${port}${path}`, { origin });
it('opens a room over a real connection', async () => {
  const s = dial('/api/room', `http://127.0.0.1:${port}`);
  const first = new Promise<string>((ok, no) => { s.on('message', d => ok(String(d))); s.on('error', no); });
  s.on('open', () => s.send(JSON.stringify({ t: 'open', wire: WIRE, secret: 'a'.repeat(64), code: 'practice wolf', names: [], claims: {}, dealt: false })));
  expect(JSON.parse(await first)).toMatchObject({ t: 'opened' });
  s.close();
});
it('refuses other websites', async () => {
  const s = dial('/api/room', 'https://example.com');
  expect(await new Promise<string>(ok => s.on('error', e => ok(e.message)))).toContain('403');
});
it('leaves other connections for Vite', async () => {
  let asked = '';
  http.on('upgrade', (q, sock) => { if (q.url === '/hmr') { asked = q.url; sock.destroy(); } });
  await new Promise(ok => dial('/hmr').on('error', ok));
  expect(asked).toBe('/hmr');
});
