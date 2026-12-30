import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';
import { getStore, type Store } from '@netlify/blobs';
import { BlobsServer } from '@netlify/blobs/server';
import type { Plugin } from 'vite';
import { WebSocketServer } from 'ws';
import { handle, type Codes } from './api.ts';
import { Rooms, sameSite } from './room.ts';

/** Runs the players' room on this computer, next to Vite's own connection. */
export function serveRooms(http: { on(e: 'upgrade', f: (req: IncomingMessage, socket: Duplex, head: Buffer) => void): unknown; once(e: 'close', f: () => void): unknown }, codes: Codes) {
  const rooms = new Rooms(codes), wss = new WebSocketServer({ noServer: true, maxPayload: 1_000_000 }), timer = setInterval(() => rooms.sweep(), 30_000);
  timer.unref();
  http.once('close', () => clearInterval(timer));
  http.on('upgrade', (req, socket, head) => {
    if (req.url?.split('?')[0] !== '/api/room') return;
    if (!sameSite(req.headers.origin, req.headers.host)) { socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return; }
    wss.handleUpgrade(req, socket, head, ws => {
      const c = rooms.connect(ws);
      ws.on('message', d => c.message(String(d))); ws.on('close', c.closed); ws.on('error', c.closed);
    });
  });
}

/** Runs the history server on this computer, for `npm run dev` and `npm run preview`. Games go in .netlify/history. */
export function localHistory(): Plugin {
  const codes: Codes = { group: process.env.MOONKEEPER_PASSCODE, narrator: process.env.MOONKEEPER_NARRATOR_PASSCODE };
  let store: Promise<Store> | undefined;
  const open = async () => {
    const { port } = await new BlobsServer({ directory: process.env.MOONKEEPER_DATA ?? '.netlify/history', token: 'local' }).start();
    const edgeURL = `http://localhost:${port}`;
    return getStore({ name: 'history', siteID: 'local', token: 'local', edgeURL, uncachedEdgeURL: edgeURL, consistency: 'strong' });
  };
  const serve = async (req: IncomingMessage, res: ServerResponse, next: (e?: unknown) => void) => {
    if (!req.url?.startsWith('/api/')) return next();
    try {
      const parts: Buffer[] = [];
      for await (const p of req) parts.push(p as Buffer);
      const r = await handle(new Request(`http://local${req.url}`, { method: req.method, body: parts.length ? Buffer.concat(parts) : undefined, headers: { authorization: req.headers.authorization ?? '' } }), await (store ??= open()), codes);
      res.writeHead(r.status, Object.fromEntries(r.headers)).end(await r.text());
    } catch (e) { next(e); }
  };
  return { name: 'local-history', configureServer: s => { s.middlewares.use(serve); if (s.httpServer) serveRooms(s.httpServer, codes); }, configurePreviewServer: s => {
    // Preview uses the same security headers as the real site.
    const rules = [...readFileSync('netlify.toml', 'utf8').split('[headers.values]')[1].matchAll(/^\s*([\w-]+) = "(.*)"$/gm)];
    s.middlewares.use((_req, res, next) => { for (const [, k, v] of rules) res.setHeader(k, v); next(); });
    s.middlewares.use(serve);
    serveRooms(s.httpServer, codes);
  } };
}
