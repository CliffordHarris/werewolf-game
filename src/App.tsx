import { useEffect, useMemo, useState } from 'react';
import { Setup } from './ui/Setup';
import { Play, type Kept } from './ui/Play';
import { History } from './ui/History';
import { Replay } from './ui/Replay';
import { putGames } from './ui/db';
import { Shared } from './ui/Shared';
import { removeGame, sync, useSync } from './ui/sync';
import { makeRecord } from './engine/history';
import { useGame, useStored } from './ui/store';
import type { Deal } from './ui/Reveal';
import { room } from './ui/room';
import { sound } from './ui/sound';

export function App() {
  const { game, saved, act, undo, start, quit } = useGame();
  const [link, setLink] = useState(() => location.hash.match(/^#game=(\w+)$/)?.[1]), { joined, narrator } = useSync();
  const [past, setPast] = useState(location.hash === '#past'), [watching, setWatching] = useState(false), [kept, setKept] = useState<Kept>('saving');
  const [deal, setDeal] = useStored<Deal | null>('mk-deal', () => null);
  // Phones follow the deal, then the game. Between games they wait, and keep their names.
  const phones = !!(saved ? saved.phones : deal?.phones);
  useEffect(() => {
    if (saved) room.publish(saved.phones ? { config: saved.config, actions: saved.actions, dealt: true, started: true } : null);
    else room.publish(deal?.phones ? { config: deal.saved.config, actions: [], dealt: !!deal.dealt, started: false } : null);
  }, [saved, deal]);
  useEffect(() => { if (phones) room.resume(); }, [phones]);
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
    {link ? <Shared token={link} onClose={home(() => { clear(); setLink(undefined); })} />
      : watching && record ? <Replay record={record} onClose={home(() => setWatching(false))} />
      : game && saved ? <Play phones={saved.phones ? saved.actions : null} game={game} moves={saved.actions.length} layout={saved.layout} act={act} undo={back} quit={home(quit)} kept={kept} onWatch={() => setWatching(true)} />
      : past ? <History onClose={home(() => { clear(); setPast(false); })} />
      : <Setup deal={deal} setDeal={setDeal} onHistory={home(() => setPast(true))} onStart={s => { start(s); sound('howl'); window.scrollTo(0, 0); }} />}
  </>;
}
