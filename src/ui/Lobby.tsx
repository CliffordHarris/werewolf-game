import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { encode } from 'uqr';
import type { Deal } from './Reveal';
import { room, useRoom } from './room';
import { load } from './store';

/** Made here rather than by an outside service, so the room's address stays private. */
function Code({ text }: { text: string }) {
  const { size, path } = useMemo(() => { const { data } = encode(text, { ecc: 'M', border: 0 }); return { size: data.length, path: data.flatMap((row, y) => row.flatMap((on, x) => (on ? `M${x} ${y}h1v1h-1z` : []))).join('') }; }, [text]);
  return <svg className="qr" viewBox={`-4 -4 ${size + 8} ${size + 8}`} role="img" aria-label="QR code for players to scan" shapeRendering="crispEdges"><rect x="-4" y="-4" width={size + 8} height={size + 8} fill="#fff" /><path d={path} fill="#1a1022" /></svg>;
}

export function Lobby({ deal, onDeal, onBack }: { deal: Deal; onDeal: () => void; onBack: () => void }) {
  const r = useRoom(), [code, setCode] = useState(''), [copied, setCopied] = useState(''), seats = deal.saved.config.seats;
  const missing = seats.filter(s => !r.claims[s.id]).map(s => s.name), everyone = deal.phones === 'everyone', link = `${location.origin}/#play=${r.room}`, ready = r.link === 'open' && !!r.room;
  // Someone already in the group as narrator has given the passcode once.
  useEffect(() => { if (room.get().on) return room.resume(); const g = load<{ code: string; narrator?: boolean }>('mk-group'); if (g?.narrator) room.open(g.code); }, []);
  const submit = (e: FormEvent) => { e.preventDefault(); if (code.trim()) room.open(code.trim()); };
  const copy = () => { navigator.clipboard?.writeText(link).then(() => setCopied('Copied'), () => setCopied('Select the link and copy it')) ?? setCopied('Select the link and copy it'); };
  const list = missing.length > 3 ? `${missing.slice(0, 3).join(', ')} and ${missing.length - 3} more` : missing.join(' and ');
  return (
    <div className="setup lobby">
      <header className="top"><h1>Join the village</h1><button type="button" onClick={onBack}>Back to setup</button></header>
      <main className="cols">
        <section className="card">
          <h2>{missing.length ? 'Who’s here?' : 'Everyone’s here'}</h2>
          <p>Players scan the code, then tap their name. If someone takes the wrong name, press Free.</p>
          <ul className="joined">{seats.map(s => { const has = !!r.claims[s.id], on = r.online.includes(s.id); return <li key={s.id} className={has ? 'in' : ''}><i style={{ background: s.color }} /><span><strong>{s.name}</strong><small>{on ? 'Ready' : has ? 'Phone asleep' : 'Not here yet'}</small></span>{has && <button type="button" aria-label={`Free ${s.name}`} onClick={() => room.free(s.id)}>Free</button>}</li>; })}</ul>
        </section>
        <section className="card">
          {ready ? <>
            <Code text={link} />
            {/^(localhost|127\.|\[::1\])/.test(location.hostname) && <p className="note stop">Phones can’t open this address. Open Moonkeeper at your computer’s network address instead.</p>}
            <div className="line"><input id="link" aria-label="Link for players" readOnly value={link} onFocus={e => e.target.select()} /><button type="button" onClick={copy}>Copy link</button></div>
            {copied && <p role="status">{copied}</p>}
            {!!missing.length && <p className="note">{everyone ? `Waiting for ${list} to join. Everyone needs a phone when everyone taps.` : `Not here yet: ${list}. You can start without them and tap for them.`}</p>}
            <button type="button" className="go" disabled={everyone && !!missing.length} onClick={onDeal}>Deal the roles</button>
            <button type="button" onClick={() => { room.close(); onBack(); }}>Close the room</button>
          </> : r.link === 'connecting' || (r.link === 'open' && !r.room) || (r.link === 'lost' && r.on) ? <p role="status">{r.link === 'lost' ? 'Can’t reach the room. Check your internet connection. Still trying…' : 'Opening the room…'}</p>
            : r.link === 'replaced' ? <><p className="note stop">Moonkeeper is open in another tab, which now has the phones.</p><button type="button" onClick={room.takeOver}>Use this tab</button></>
            : <form onSubmit={submit}><h2>Open the room</h2><p>Your narrator passcode keeps strangers from opening rooms on your site.</p>{r.error && <p className="note stop" role="alert">{r.error}</p>}
              <label htmlFor="roomcode">Narrator passcode</label><input id="roomcode" type="password" autoComplete="current-password" value={code} onChange={e => setCode(e.target.value)} /><button className="go" disabled={!code.trim()}>Open the room</button></form>}
        </section>
      </main>
    </div>
  );
}
