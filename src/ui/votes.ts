/** Votes the narrator has set by hand. These win over what a phone says. */
export type Overrides = Record<string, boolean>;

/** With roles hidden the narrator can't see phone votes, so a tap only ever adds a vote, or takes back their own tap. */
export function tapVote(over: Overrides, phones: string[], id: string, hidden: boolean): Overrides {
  if (hidden && over[id]) { const { [id]: _, ...rest } = over; return rest; }
  return { ...over, [id]: hidden || !(over[id] ?? phones.includes(id)) };
}
export const countVotes = (order: string[], phones: string[], over: Overrides) => order.filter(id => over[id] ?? phones.includes(id));
