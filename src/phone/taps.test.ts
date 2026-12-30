import { describe, expect, it } from 'vitest';
import type { Ask } from '../engine/phone';
import { ready, tap } from './taps';

const ask = (o: Partial<Ask> = {}): Ask => ({ turn: '1.0', kind: 'pick', decoy: false, heading: '', small: '', from: ['a', 'b', 'c', 'd', 'e'], blocked: {}, grey: true, min: 1, max: 1, bonus: null, groups: {}, pass: null, sent: null, ...o });
const taps = (a: Ask, ...ids: string[]) => ids.reduce((c, id) => tap(a, c, id).chosen, [] as string[]);

describe('tapping names on a phone', () => {
  it('swaps to the newest name past the limit, and takes a name back on a second tap', () => {
    expect(taps(ask(), 'a', 'b')).toEqual(['b']);
    expect(taps(ask({ max: 2 }), 'a', 'b', 'c')).toEqual(['b', 'c']);
    expect(taps(ask(), 'a', 'a')).toEqual([]);
  });
  it('allows two more with the Wolf Cub, and trims back without it', () => {
    const a = ask({ min: 0, bonus: { id: 'c', extra: 2 } });
    expect(taps(a, 'c', 'a', 'b')).toEqual(['c', 'a', 'b']);
    expect(taps(a, 'c', 'a', 'b', 'c')).toEqual(['b']);
  });
  it('keeps one player for each potion', () => {
    const a = ask({ min: 0, max: 2, groups: { a: 'heal', b: 'poison', c: 'poison' } });
    expect(taps(a, 'a', 'b', 'c')).toEqual(['a', 'c']);
  });
  it('explains a name that isn’t allowed, and leaves the choice alone', () => {
    expect(tap(ask({ blocked: { b: 'No.' } }), ['a'], 'b')).toEqual({ chosen: ['a'], why: 'No.' });
  });
  it('says when nobody isn’t an option', () => {
    expect(ready(ask(), [], true)).toEqual({ ok: false, why: 'You need to choose someone.' });
    expect(ready(ask({ min: 2, max: 2 }), ['a'], false)).toEqual({ ok: false, why: 'Choose 2 players.' });
    expect(ready(ask({ min: 0 }), [], true)).toEqual({ ok: true, why: null });
    expect(ready(ask({ min: 0 }), [], false)).toEqual({ ok: false, why: null });
    expect(ready(ask(), ['a'], false)).toEqual({ ok: true, why: null });
  });
});
