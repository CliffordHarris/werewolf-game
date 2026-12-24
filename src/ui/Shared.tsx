import { useEffect, useState } from 'react';
import type { GameRecord } from '../engine/history';
import { Character } from './Stage';
import { Replay } from './Replay';
import { openShared } from './sync';

/** One game opened from a share link. Nothing is saved on this device. */
export function Shared({ token, onClose }: { token: string; onClose: () => void }) {
  const [game, setGame] = useState<GameRecord | null>(null), [error, setError] = useState('');
  useEffect(() => { let live = true; openShared(token).then(g => live && setGame(g), e => live && setError((e as Error).message)); return () => { live = false; }; }, [token]);
  if (game) return <Replay record={game} onClose={onClose} />;
  return (
    <div className="setup past"><header className="top"><h1>Shared game</h1></header>
      <main className="roles"><section className="card empty"><Character role="werewolf" mood={error ? 'ghost' : 'asleep'} /><div role="status"><h2>{error ? 'Couldn’t open this game' : 'Opening the game…'}</h2>{error && <><p>{error}</p><div className="btns"><button type="button" onClick={onClose}>Go to Moonkeeper</button></div></>}</div></section></main></div>
  );
}
