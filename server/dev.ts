import type { IncomingMessage, ServerResponse } from 'node:http';
import { getStore, type Store } from '@netlify/blobs';
import { BlobsServer } from '@netlify/blobs/server';
import type { Plugin } from 'vite';
import { handle, type Codes } from './api.ts';
import { securityHeaders } from './site.ts';
import { serveRooms } from './sockets.ts';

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
    const rules = securityHeaders();
    s.middlewares.use((_req, res, next) => { for (const [k, v] of rules) res.setHeader(k, v); next(); });
    s.middlewares.use(serve);
    serveRooms(s.httpServer, codes);
  } };
}
