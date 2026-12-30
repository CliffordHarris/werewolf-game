import { useState } from 'react';
import type { Ask, Person } from '../engine/phone';
import { ready, tap } from './taps';

/** One question. Every phone's looks the same from the next seat: only the small text may differ. */
export function Turn({ ask: a, people, pending, onSend }: { ask: Ask; people: Person[]; pending: boolean; onSend: (ids: string[]) => void }) {
  const [chosen, setChosen] = useState<string[]>(a.sent ?? []), [passed, setPassed] = useState(!a.decoy && a.sent?.length === 0), [why, setWhy] = useState<string | null>(null), [edited, setEdited] = useState(false);
  const sent = a.sent !== null || pending;
  const status = sent && !edited ? (pending ? 'Sending…' : a.kind === 'vote' ? 'Your vote is in. You can change it until the narrator closes the vote.' : 'Sent. You can change it until the narrator moves on.') : '';
  if (a.kind === 'vote') {
    const vote = (yes: boolean) => { const no = a.blocked[yes ? 'yes' : 'no']; if (no) return setWhy(no); setWhy(null); setChosen(yes ? a.from : []); setPassed(!yes); onSend(yes ? a.from : []); };
    return <section className="turn"><h2>{a.heading}</h2>
      <div className="ballot"><button type="button" className={`yes${sent && chosen.length ? ' on' : ''}`} aria-pressed={sent && !!chosen.length} onClick={() => vote(true)}>Execute</button><button type="button" className={`no${sent && !chosen.length ? ' on' : ''}`} aria-pressed={sent && !chosen.length} onClick={() => vote(false)}>Spare</button></div>
      <p className="tiny" role="status">{why ?? status}</p></section>;
  }
  const pick = (id: string) => { const t = tap(a, chosen, id); setWhy(t.why); if (!t.why) { setChosen(t.chosen); setPassed(false); setEdited(true); } };
  const pass = () => { const r = ready(a, [], true); setWhy(r.why); if (r.ok) { setChosen([]); setPassed(true); setEdited(true); } };
  const confirm = () => { const r = ready(a, chosen, passed); setWhy(r.why); if (r.ok) { setEdited(false); onSend(chosen); } };
  return (
    <section className="turn">
      <h2>{a.heading}</h2>
      <p className="tiny" aria-live="polite">{why ?? a.small}</p>
      <div className="names">{a.from.map(id => { const p = people.find(x => x.id === id)!, on = chosen.includes(id); return <button key={id} type="button" aria-pressed={on} className={`${on ? 'on' : ''}${a.grey && a.blocked[id] ? ' grey' : ''}`} onClick={() => pick(id)}><i style={{ background: p.color }} />{p.name}</button>; })}</div>
      <div className="send">{a.pass && <button type="button" aria-pressed={passed} className={passed ? 'on' : ''} onClick={pass}>{a.pass}</button>}<button type="button" className="go" disabled={!chosen.length && !passed} onClick={confirm}>Confirm</button></div>
      <p className="tiny sent" role="status">{status}</p>
    </section>
  );
}
