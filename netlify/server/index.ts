import { onShutdown, upgradeWebSocket, type Config } from '@netlify/server';
import { Rooms, sameSite } from '../../server/room.ts';

// Rooms live in this one instance's memory, so there must never be a second.
export const config: Config = { path: '/api/room', size: 'small', scale: { max: 1 } };

const rooms = new Rooms({ group: process.env.MOONKEEPER_PASSCODE, narrator: process.env.MOONKEEPER_NARRATOR_PASSCODE });
const timer = setInterval(() => rooms.sweep(), 30_000);
onShutdown(() => { clearInterval(timer); rooms.stop(); });

export default async (req: Request) => {
  if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('This address is for player phones.', { status: 426 });
  // Netlify may pass requests along under an internal name. Other websites can't set either of these headers.
  if (!sameSite(req.headers.get('origin'), req.headers.get('host'), req.headers.get('x-forwarded-host'), new URL(req.url).host)) return new Response('Not allowed.', { status: 403 });
  const { socket, response } = upgradeWebSocket(req, { idleTimeout: 30 }), c = rooms.connect(socket);
  socket.onmessage = e => { if (typeof e.data === 'string') c.message(e.data); };
  socket.onclose = c.closed;
  socket.onerror = c.closed;
  return response;
};
