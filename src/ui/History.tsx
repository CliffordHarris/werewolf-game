import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { makeBackup, readBackup, stats, type GameRecord } from '../engine/history';
import { ENDING } from '../engine/script';
import { ROLES } from '../engine/roles';
import { Character } from './Stage';
import { Dialog } from './Dialog';
import { Replay, when } from './Replay';
import { useGames } from './db';
import { join, leave, removeGame, restoreGames, sync, useSync } from './sync';
import { load, save, type Village } from './store';

const pct = (n: number, of: number) => (of ? `${Math.round(n / of * 100)}%` : '0%');
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export function History({ onClose }: { onClose: () => void }) {
  const { games, error, refresh } = useGames();
  const [watch, setWatch] = useState<GameRecord | null>(null), [drop, setDrop] = useState<GameRecord | null>(null), [msg, setMsg] = useState('');
  const net = useSync();
  useEffect(() => { if (net.joined) void sync(); }, [net.joined]);
  useEffect(() => { if (!net.busy) void refresh(); }, [net.busy, net.at, refresh]);
  const file = useRef<HTMLInputElement>(null);
  const s = useMemo(() => stats(games ?? []), [games]);

  const backup = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(makeBackup(games ?? [], load<Village[]>('mk-villages') ?? []))], { type: 'application/json' }));
    const a = document.createElement('a'), d = new Date();
    a.href = url; a.download = `moonkeeper-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMsg('Backup file created. Keep it somewhere safe.');
  };
  const restore = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const b = readBackup(await f.text()), have = new Set((games ?? []).map(g => g.id)), fresh = b.games.filter(g => !have.has(g.id));
      const mine = load<Village[]>('mk-villages') ?? [], names = new Set(mine.map(v => v.name)), more = b.villages.filter(v => !names.has(v.name));
      if (fresh.length) await restoreGames(fresh);
      if (more.length) save('mk-villages', [...mine, ...more]);
      await refresh();
      const same = b.games.length - fresh.length + b.villages.length - more.length;
      setMsg(`Added ${many(fresh.length, 'game')} and ${many(more.length, 'village')}.${same ? ` Skipped ${same} you already have.` : ''}${b.skipped ? ` ${many(b.skipped, 'damaged entry').replace('entrys', 'entries')} couldn’t be read.` : ''}${net.joined && !net.narrator && fresh.length ? ' Games your group deleted stay deleted.' : ''}`);
    } catch (x) { setMsg(x instanceof Error && /Moonkeeper/.test(x.message) ? x.message : 'Couldn’t save those games in this browser.'); }
  };

  if (watch) return <Replay record={watch} onClose={() => setWatch(null)} share={net.joined} />;
  return (
    <div className="setup past">
      <header className="top"><h1>Past games</h1><nav><button type="button" disabled={!games?.length && !load<Village[]>('mk-villages')?.length} onClick={backup}>Back up</button><button type="button" onClick={() => file.current?.click()}>Restore a backup</button><button type="button" className="hide" onClick={onClose}>Back to setup</button></nav>
        <input ref={file} type="file" accept=".json,application/json" hidden aria-label="Backup file" onChange={restore} /></header>
      <main className="roles">
        {(msg || error) && <p className={`note${error ? ' stop' : ''}`} role="status">{error || msg}</p>}
        <GroupCard count={games?.length ?? 0} />
        {games && !games.length && !error && !net.busy && <section className="card empty"><Character role="werewolf" mood="asleep" /><div><h2>No games yet</h2><p>When a game ends, it’s saved here on this device so you can watch it back. Games you quit early aren’t saved.</p></div></section>}
        {!!s.games && <>
          <section className="card tale">
            <div><h2>{many(s.games, 'game')} played</h2>
              <div className="split" role="img" aria-label={`Village won ${s.village}, werewolves won ${s.wolves}, others won ${s.other}`}>{([['v', s.village, 'Village'], ['w', s.wolves, 'Werewolves'], ['o', s.other, 'Others']] as const).filter(x => x[1]).map(([k, n, l]) => <i key={k} className={k} style={{ flexGrow: n }}><b>{l}</b> {pct(n, s.games)}</i>)}</div></div>
            {!!s.awards.length && <ul className="awards">{s.awards.map(a => <li key={a.title}><small>{a.title}</small><strong>{a.names.join(', ').replace(/, (?=[^,]*$)/, ' and ')}</strong><span>{a.detail}</span></li>)}</ul>}
          </section>
          <section className="team"><ul className="games">
            {games!.map(g => (
              <li key={g.id}>
                <div className="cast">{g.fates.filter(f => f.won).slice(0, 5).map((f, i) => <Character key={i} role={f.role} mood={f.died ? 'ghost' : 'awake'} />)}</div>
                <div><h3>{ENDING[g.side].title}</h3><p>{when(g.endedAt)}<br />{g.fates.length} players, {many(g.nights, 'night')}</p>
                  <div className="line"><button type="button" className="now" onClick={() => setWatch(g)}>Watch</button>{(!net.joined || net.narrator) && <button type="button" aria-label={`Delete the game from ${when(g.endedAt)}`} onClick={() => setDrop(g)}>Delete</button>}</div></div>
              </li>))}
          </ul></section>
          {!!s.players.length && <section className="card"><h2>Players</h2><div className="scroll"><table><thead><tr><th>Name</th><th>Games</th><th>Wins</th><th>Wins as werewolf</th><th>Eaten first</th><th>Survived</th></tr></thead>
            <tbody>{s.players.map(p => <tr key={p.name}><th scope="row">{p.name}</th><td>{p.games}</td><td>{p.wins} ({pct(p.wins, p.games)})</td><td>{p.wolfGames ? `${p.wolfWins} of ${p.wolfGames}` : 'No wolf games'}</td><td>{p.eatenFirst}</td><td>{p.survived}</td></tr>)}</tbody></table></div>
            <small>Players are matched by name, so use the same spelling each time. Unnamed seats like “Player 3” aren’t counted.</small></section>}
        </>}
      </main>
      {drop && <Dialog title="Delete this game?" onClose={() => setDrop(null)}><p>{ENDING[drop.side].title}, {when(drop.endedAt)}. {drop.fates.map(f => `${f.name} (${ROLES[f.role].name})`).join(', ')}. {net.joined ? 'This deletes it for your whole group.' : 'This can’t be undone.'}</p>
        <div className="btns"><button type="button" onClick={() => setDrop(null)}>Keep it</button><button type="button" className="go" onClick={() => { void removeGame(drop.id).then(refresh, () => setMsg('Couldn’t delete that game.')); setDrop(null); }}>Delete</button></div></Dialog>}
    </div>
  );
}

function GroupCard({ count }: { count: number }) {
  const net = useSync(), [code, setCode] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const enter = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await join(code.trim()); setCode(''); } catch (x) { setError((x as Error).message); }
    setBusy(false);
  };
  if (net.joined) return (
    <section className="card group"><div role="status"><h2>Group history</h2><p>{net.narrator && !net.busy && !net.error ? 'You joined as narrator, so you can delete games for everyone. ' : ''}{net.busy ? 'Checking for new games…' : net.error || 'Up to date. Finished games are shared with everyone who has the passcode.'}</p></div>
      <div className="line"><button type="button" disabled={net.busy} onClick={() => void sync()}>Check now</button><button type="button" onClick={leave}>Leave group</button></div></section>
  );
  return (
    <section className="card group"><div><h2>Group history</h2><p>Enter your group’s passcode to see everyone’s games.{count ? ` The ${many(count, 'game')} on this device will be added for the group to see.` : ''}</p></div>
      <form className="line" onSubmit={enter}><input type="password" name="passcode" autoComplete="current-password" aria-label="Group passcode" placeholder="Passcode" required maxLength={200} value={code} onChange={e => setCode(e.target.value)} /><button type="submit" className="go" disabled={busy}>{busy ? 'Joining…' : 'Join'}</button></form>
      {error && <p className="note stop" role="alert">{error}</p>}</section>
  );
}
