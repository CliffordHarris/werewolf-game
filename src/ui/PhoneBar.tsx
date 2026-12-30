import { useMemo, useState } from 'react';
import { encode } from 'uqr';
import type { Name } from '../wire';
import { Dialog } from './Dialog';
import { Pick } from './Setup';
import { room, useRoom } from './room';

/** What the narrator needs to know about the phones: lost connections, and anyone asking to join. */
export function PhoneBar({ names }: { names: Name[] }) {
  const r = useRoom(), nameOf = (id: string) => names.find(n => n.id === id)?.name ?? 'someone';
  const trouble = r.link === 'replaced' ? 'Moonkeeper is open in another tab, which now has the phones.' : r.link === 'lost' ? 'Phones are disconnected. You can keep tapping for players while it reconnects.' : r.link === 'off' ? r.error || 'Phones aren’t connected.' : '';
  if (!trouble && !r.asking.length) return null;
  return (
    <div className="phonebar" role="status">
      {trouble && <div className="note stop"><p>{trouble}</p>{r.link !== 'lost' && <button type="button" onClick={() => (r.link === 'replaced' ? location.reload() : room.takeOver())}>{r.link === 'replaced' ? 'Use this tab' : 'Reconnect'}</button>}</div>}
      {r.asking.map(a => <div className="note" key={a.ask}><p>A new phone wants to be <strong>{nameOf(a.id)}</strong>. It will show their card.</p><div className="line"><button type="button" onClick={() => room.answer(a.ask, false)}>No</button><button type="button" className="now" onClick={() => room.answer(a.ask, true)}>Let in</button></div></div>)}
    </div>
  );
}

export const playLink = (id: string) => `${location.origin}/#play=${id}`;
/** Made here rather than by an outside service, so the room's address stays private. */
export function Code({ text }: { text: string }) {
  const { size, path } = useMemo(() => { const { data } = encode(text, { ecc: 'M', border: 0 }); return { size: data.length, path: data.flatMap((row, y) => row.flatMap((on, x) => (on ? `M${x} ${y}h1v1h-1z` : []))).join('') }; }, [text]);
  return <svg className="qr" viewBox={`-4 -4 ${size + 8} ${size + 8}`} role="img" aria-label="QR code for players to scan" shapeRendering="crispEdges"><rect x="-4" y="-4" width={size + 8} height={size + 8} fill="#fff" /><path d={path} fill="#1a1022" /></svg>;
}

/** For the middle of a game: a player's phone died, or the night style isn't working out. */
export function PhonesDialog({ names, canSwitch, onClose }: { names: Name[]; canSwitch: boolean; onClose: () => void }) {
  const r = useRoom(), [sure, setSure] = useState(false);
  return (
    <Dialog title="Phones" onClose={onClose}>
      <ul className="joined">{names.map(n => { const has = !!r.claims[n.id]; return <li key={n.id} className={has ? 'in' : ''}><i style={{ background: n.color }} /><span><strong>{n.name}</strong><small>{r.online.includes(n.id) ? 'Connected' : has ? 'Phone asleep' : 'No phone. Tap for them.'}</small></span>{has && <button type="button" aria-label={`Free ${n.name}`} onClick={() => room.free(n.id)}>Free</button>}</li>; })}</ul>
      {canSwitch ? <Pick label="At night" value={r.play.night} options={[['closed', 'Eyes closed'], ['everyone', 'Everyone taps']]} onChange={night => room.setPlay(p => ({ ...p, night }))} /> : <p className="note">You can change the night style between turns.</p>}
      {r.link === 'open' && !!r.room && <details className="note"><summary>Show the code to join</summary><p>You’ll be asked before a new phone gets a card.</p><Code text={playLink(r.room)} /></details>}
      {r.link !== 'off' && (sure ? <div className="note stop"><p>Every phone will disconnect. You can reconnect them later.</p><div className="line"><button type="button" onClick={() => setSure(false)}>Keep it open</button><button type="button" onClick={() => { room.close(); onClose(); }}>Close it</button></div></div> : <button type="button" onClick={() => setSure(true)}>Close the room</button>)}
    </Dialog>
  );
}
