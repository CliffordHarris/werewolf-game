import { readdirSync, readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, relative, sep } from 'node:path';
import { MAX_BODY, type Codes } from './api.ts';
import { serveRooms } from './sockets.ts';

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff': 'font/woff', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };

/** The security headers in netlify.toml, so every way of running the app uses the same ones. */
export const securityHeaders = (): [string, string][] => [...readFileSync('netlify.toml', 'utf8').split('[headers.values]')[1].matchAll(/^\s*([\w-]+) = "(.*)"$/gm)].map(m => [m[1], m[2]]);

/** Reads the main site's address however it was typed. */
export function siteAddress(typed: string | undefined) {
  const s = typed?.trim();
  if (!s) return undefined;
  try { return new URL(/^https?:\/\//.test(s) ? s : `https://${s}`).origin; } catch { throw new Error('MOONKEEPER_HISTORY should be your main site’s address, like https://example.netlify.app'); }
}

/**
 * The whole app on one ordinary web server: its files, the players' room, and the group's history.
 * History stays on the main site. This server only passes those requests along, so both sites share the same games.
 */
export function makeSite({ dir, codes, history, hosts }: { dir: string; codes: Codes; history?: string; hosts?: string[] }) {
  // Only files that were there at the start can ever be sent, whatever address is asked for.
  const files = new Map(readdirSync(dir, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => {
    const path = join(f.parentPath, f.name), url = `/${relative(dir, path).split(sep).join('/')}`;
    return [url === '/index.html' ? '/' : url, { body: readFileSync(path), type: TYPES[extname(path)] ?? 'application/octet-stream' }];
  }));
  const safe = securityHeaders();
  const json = (res: ServerResponse, status: number, body: string) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(body); };
  const no = (res: ServerResponse, status: number, error: string) => json(res, status, JSON.stringify({ error }));

  async function pass(req: IncomingMessage, res: ServerResponse, url: URL) {
    if (!history) return no(res, 503, 'Shared history isn’t set up here. Games are still saved on this device.');
    const parts: Buffer[] = [];
    let size = 0;
    for await (const p of req) { size += (p as Buffer).length; if (size <= MAX_BODY) parts.push(p as Buffer); }
    if (size > MAX_BODY) return no(res, 413, 'Too much at once.');
    let status: number, body: string;
    try {
      const r = await fetch(history + url.pathname + url.search, { method: req.method, body: parts.length ? Buffer.concat(parts) : undefined, headers: req.headers.authorization ? { authorization: req.headers.authorization } : {}, redirect: 'error', signal: AbortSignal.timeout(15_000) });
      [status, body] = [r.status, await r.text()];
    } catch { return no(res, 502, 'Can’t reach the shared history right now. Try again in a moment.'); }
    json(res, status, body);
  }

  const http = createServer((req, res) => {
    for (const [k, v] of safe) res.setHeader(k, v);
    let url: URL;
    try { url = new URL(req.url ?? '/', 'http://local'); } catch { return no(res, 400, 'Bad request.'); }
    if (/^\/api\/(games|shared)(\/|$)/.test(url.pathname)) return void pass(req, res, url).catch(() => { if (res.headersSent) res.destroy(); else no(res, 500, 'Something went wrong. Try again in a moment.'); });
    const f = files.get(url.pathname);
    if (!f) return no(res, 404, 'Not found.');
    if (req.method !== 'GET' && req.method !== 'HEAD') return no(res, 405, 'Not allowed.');
    // Names in assets/ change with their contents. Everything else is checked each time, so updates arrive.
    res.writeHead(200, { 'Content-Type': f.type, 'Content-Length': f.body.length, 'Cache-Control': url.pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' }).end(req.method === 'HEAD' ? undefined : f.body);
  });
  const rooms = serveRooms(http, codes, hosts);
  // Vite answers other live connections itself. Here there aren't any.
  http.on('upgrade', (req, socket) => { if (req.url?.split('?')[0] !== '/api/room') socket.destroy(); });
  return { http, stop: () => { rooms.stop(); http.close(); } };
}
