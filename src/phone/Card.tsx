import { ROLES } from '../engine/roles';
import type { PhoneView } from '../engine/phone';
import { Character } from '../ui/Stage';
import { Hold } from './Hold';

export function Card({ view: { card, people, me }, onSeen }: { view: PhoneView; onSeen: () => void }) {
  const mine = people.find(p => p.id === me)!, r = ROLES[card.role];
  return (
    <Hold label="Hold to see your card" onOpen={onSeen}>
      <Character role={card.role} mood={mine.alive ? 'awake' : 'ghost'} color={mine.color} />
      <strong>You are {r.max > 1 ? 'a' : 'the'}</strong>
      <h2>{r.name}</h2>
      <strong>{card.side}</strong>
      <p>{r.ability}</p>
      {!!card.notes.length && <ul>{card.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
    </Hold>
  );
}
