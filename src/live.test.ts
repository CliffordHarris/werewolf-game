import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { live, type LiveState } from './live.ts';

class Fake {
  static made: Fake[] = [];
  readyState = 0; sent: string[] = []; onopen?: () => void; onclose?: () => void; onmessage?: (e: { data: string }) => void;
  constructor() { Fake.made.push(this); }
  send(x: string) { this.sent.push(x); }
  close() { this.readyState = 3; this.onclose?.(); }
  accept() { this.readyState = 1; this.onopen?.(); }
}
const start = () => { const got: unknown[] = [], states: LiveState[] = []; let opens = 0; const l = live<unknown, unknown>({ open: () => { opens++; }, message: m => got.push(m), state: s => states.push(s) }, () => new Fake() as unknown as WebSocket); return { l, got, states, opens: () => opens }; };
beforeEach(() => { Fake.made = []; vi.useFakeTimers(); vi.spyOn(Math, 'random').mockReturnValue(1); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('a live connection', () => {
  it('retries more slowly each time, up to every 5 seconds', () => {
    const { l } = start();
    for (const wait of [500, 1000, 2000, 4000, 5000, 5000]) {
      const n = Fake.made.length; Fake.made.at(-1)!.close();
      vi.advanceTimersByTime(wait - 1); expect(Fake.made).toHaveLength(n);
      vi.advanceTimersByTime(1); expect(Fake.made).toHaveLength(n + 1);
    }
    l.stop();
  });
  it('says hello again after every reconnect, and starts retrying quickly again', () => {
    const { l, opens, states } = start();
    Fake.made[0].accept(); Fake.made[0].close(); vi.advanceTimersByTime(500); Fake.made[1].accept();
    expect(opens()).toBe(2); expect(states).toEqual(['open', 'lost', 'open']);
    Fake.made[1].close(); vi.advanceTimersByTime(500); expect(Fake.made).toHaveLength(3);
    l.stop();
  });
  it('sends only while connected', () => {
    const { l, got } = start();
    expect(l.send({ a: 1 })).toBe(false); Fake.made[0].accept(); expect(l.send({ a: 1 })).toBe(true);
    expect(Fake.made[0].sent).toEqual(['{"a":1}']);
    Fake.made[0].onmessage!({ data: '{"t":"x"}' }); Fake.made[0].onmessage!({ data: 'oops' }); expect(got).toEqual([{ t: 'x' }]);
    l.stop();
  });
  it('stays stopped', () => { const { l } = start(); Fake.made[0].accept(); l.stop(); vi.advanceTimersByTime(60_000); expect(Fake.made).toHaveLength(1); });
});
