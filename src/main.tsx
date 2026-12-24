import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/grandstander/500.css';
import '@fontsource/grandstander/700.css';
import '@fontsource/grandstander/800.css';
import '@fontsource/grenze-gotisch/700.css';
import './style.css';
import { DEFS } from './art/characters';
import { Setup } from './ui/Setup';
import { Play, type Kept } from './ui/Play';
import { History } from './ui/History';
import { Replay } from './ui/Replay';
import { putGames } from './ui/db';
import { Shared } from './ui/Shared';
import { removeGame, sync, useSync } from './ui/sync';
import { makeRecord } from './engine/history';
import { useGame } from './ui/store';
import { sound } from './ui/sound';

function App() {
  const { game, saved, act, undo, start, quit } = useGame();
  const [link, setLink] = useState(() => location.hash.match(/^#game=(\w+)$/)?.[1]), { joined, narrator } = useSync();
  const [past, setPast] = useState(location.hash === '#past'), [watching, setWatching] = useState(false), [kept, setKept] = useState<Kept>('saving');
  const over = game?.phase === 'over';
  const record = useMemo(() => {
    if (!over || !saved) return null;
    const end = saved.endedAt ?? Date.now();
    return makeRecord(saved.id ?? `old-${saved.config.seats[0].id}`, saved.startedAt ?? end, end, saved.layout, saved.config, saved.actions);
  }, [over, saved]);
  useEffect(() => {
    if (!record) return;
    let live = true;
    setKept('saving');
    putGames([record]).then(async () => { if (live) setKept('saved'); if (joined && !narrator && live) setKept('later'); if (narrator && await sync() && live) setKept('shared'); }, () => live && setKept('failed'));
    return () => { live = false; };
  }, [record, joined, narrator]);
  // Catches up with the group when the app opens, and after leaving a finished game.
  const idle = !saved;
  useEffect(() => { if (idle && joined) void sync(); }, [idle, joined]);
  useEffect(() => {
    const f = () => { setLink(location.hash.match(/^#game=(\w+)$/)?.[1]); if (location.hash === '#past') setPast(true); };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  const clear = () => history.replaceState(null, '', location.pathname);
  // Undoing the ending takes the game out of history. It gets a new id, so it can be saved again when it finishes.
  const back = () => { if (record) removeGame(record.id).catch(() => {}); undo(); };
  const home = (f: () => void) => () => { f(); window.scrollTo(0, 0); };
  return <>
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: DEFS }} />
    {link ? <Shared token={link} onClose={home(() => { clear(); setLink(undefined); })} />
      : watching && record ? <Replay record={record} onClose={home(() => setWatching(false))} />
      : game && saved ? <Play game={game} moves={saved.actions.length} layout={saved.layout} act={act} undo={back} quit={home(quit)} kept={kept} onWatch={() => setWatching(true)} />
      : past ? <History onClose={home(() => { clear(); setPast(false); })} />
      : <Setup onHistory={home(() => setPast(true))} onStart={s => { start(s); sound('howl'); window.scrollTo(0, 0); }} />}
  </>;
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
