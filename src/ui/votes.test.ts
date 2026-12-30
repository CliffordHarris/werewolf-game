import { describe, expect, it } from 'vitest';
import { countVotes, tapVote } from './votes';

const order = ['a', 'b', 'c', 'd'];
describe('narrator taps and phone votes together', () => {
  it('never cancels a phone’s vote by accident while roles are hidden', () => {
    const over = tapVote({}, ['a', 'b'], 'a', true);
    expect(countVotes(order, ['a', 'b'], over)).toEqual(['a', 'b']);
    expect(countVotes(order, ['a', 'b'], tapVote(over, ['a', 'b'], 'a', true))).toEqual(['a', 'b']);
  });
  it('adds a player without a phone, and takes them off again', () => {
    const over = tapVote({}, ['a'], 'd', true);
    expect(countVotes(order, ['a'], over)).toEqual(['a', 'd']);
    expect(countVotes(order, ['a'], tapVote(over, ['a'], 'd', true))).toEqual(['a']);
  });
  it('lets the narrator overrule what they can see, whatever the phone does next', () => {
    const off = tapVote({}, ['a'], 'a', false), on = tapVote({}, [], 'b', false);
    expect(countVotes(order, ['a'], off)).toEqual([]);
    expect(countVotes(order, ['b'], on)).toEqual(['b']);
  });
});
