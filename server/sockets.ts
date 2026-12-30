import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer } from 'ws';
import type { Codes } from './api.ts';
import { Rooms, sameSite } from './room.ts';

interface Http { on(e: 'upgrade', f: (req: IncomingMessage, socket: Duplex, head: Buffer) => void): unknown; once(e: 'close', f: () => void): unknown }

/** Runs the players' room on a web server. `hosts` are public names the server may not see for itself behind a proxy. */
export function serveRooms(http: Http, codes: Codes, hosts: string[] = [], every = 30_000) {
  const rooms = new Rooms(codes), wss = new WebSocketServer({ noServer: true, maxPayload: 1_000_000 }), quiet = new WeakSet<object>();
  const timer = setInterval(() => {
    rooms.sweep();
    // A phone that lost signal looks connected until it fails to answer.
    for (const ws of wss.clients) { if (quiet.has(ws)) ws.terminate(); else { quiet.add(ws); ws.ping(); } }
  }, every);
  timer.unref();
  http.once('close', () => clearInterval(timer));
  http.on('upgrade', (req, socket, head) => {
    if (req.url?.split('?')[0] !== '/api/room') return;
    if (!sameSite(req.headers.origin, req.headers.host, ...hosts)) { socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return; }
    wss.handleUpgrade(req, socket, head, ws => {
      const c = rooms.connect(ws);
      ws.on('pong', () => quiet.delete(ws));
      ws.on('message', d => { quiet.delete(ws); c.message(String(d)); }); ws.on('close', c.closed); ws.on('error', c.closed);
    });
  });
  return { stop: () => { clearInterval(timer); rooms.stop(); } };
}
