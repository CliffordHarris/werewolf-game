export type LiveState = 'connecting' | 'open' | 'lost';
const FIRST = 500, MOST = 5000, NAP = 10_000;
const address = () => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/room`;

/** A connection to the room that comes back by itself. `open` runs after every reconnect, so say who you are there. */
export function live<In, Out>(on: { open(): void; message(m: In): void; state(s: LiveState): void }, make = () => new WebSocket(address())) {
  let ws: WebSocket | undefined, timer: ReturnType<typeof setTimeout> | undefined, wait = FIRST, dead = false, hidden = 0;
  const lost = () => {
    if (dead) return;
    on.state('lost');
    clearTimeout(timer);
    // Spread out, so a roomful of phones doesn't all come back in the same instant.
    timer = setTimeout(dial, wait * (.5 + Math.random() / 2));
    wait = Math.min(wait * 2, MOST);
  };
  function dial() {
    clearTimeout(timer);
    let mine: WebSocket;
    try { mine = ws = make(); } catch { return lost(); }
    mine.onopen = () => { if (mine !== ws) return; wait = FIRST; on.state('open'); on.open(); };
    mine.onmessage = e => { if (mine !== ws) return; let m: In; try { m = JSON.parse(e.data) as In; } catch { return; } on.message(m); };
    mine.onclose = () => { if (mine === ws) lost(); };
  }
  const redial = () => { if (dead) return; const old = ws; ws = undefined; old?.close(); wait = FIRST; dial(); };
  // A phone that has been asleep often has a connection that looks open but isn't.
  const wake = () => {
    if (document.visibilityState === 'hidden') { hidden = Date.now(); return; }
    if (ws?.readyState !== 1 || (hidden && Date.now() - hidden > NAP)) redial();
    hidden = 0;
  };
  const online = () => { if (ws?.readyState !== 1) redial(); }, page = typeof document !== 'undefined';
  if (page) { document.addEventListener('visibilitychange', wake); addEventListener('online', online); }
  dial();
  return {
    send(m: Out) { if (ws?.readyState !== 1) return false; ws.send(JSON.stringify(m)); return true; },
    stop() { dead = true; clearTimeout(timer); if (page) { document.removeEventListener('visibilitychange', wake); removeEventListener('online', online); } const old = ws; ws = undefined; old?.close(); },
  };
}
