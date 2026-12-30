import type { Name } from '../wire';
import { room, useRoom } from './room';

/** What the narrator needs to know about the phones: lost connections, and anyone asking to join. */
export function PhoneBar({ names }: { names: Name[] }) {
  const r = useRoom(), nameOf = (id: string) => names.find(n => n.id === id)?.name ?? 'someone';
  const trouble = r.link === 'replaced' ? 'Moonkeeper is open in another tab, which now has the phones.' : r.link === 'lost' ? 'Phones are disconnected. You can keep tapping for players while it reconnects.' : r.link === 'off' ? r.error || 'Phones aren’t connected.' : '';
  if (!trouble && !r.asking.length) return null;
  return (
    <div className="phonebar" role="status">
      {trouble && <div className="note stop"><p>{trouble}</p>{r.link !== 'lost' && <button type="button" onClick={room.takeOver}>{r.link === 'replaced' ? 'Use this tab' : 'Reconnect'}</button>}</div>}
      {r.asking.map(a => <div className="note" key={a.ask}><p>A new phone wants to be <strong>{nameOf(a.id)}</strong>. It will show their card.</p><div className="line"><button type="button" onClick={() => room.answer(a.ask, false)}>No</button><button type="button" className="now" onClick={() => room.answer(a.ask, true)}>Let in</button></div></div>)}
    </div>
  );
}
