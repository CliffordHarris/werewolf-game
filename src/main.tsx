import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/grandstander/500.css';
import '@fontsource/grandstander/700.css';
import '@fontsource/grandstander/800.css';
import '@fontsource/grenze-gotisch/700.css';
import './style.css';
import { DEFS } from './art/characters';
import { Setup } from './ui/Setup';
import { Play } from './ui/Play';
import { useGame } from './ui/store';
import { sound } from './ui/sound';

function App() {
  const { game, saved, act, undo, start, quit } = useGame();
  return <>
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: DEFS }} />
    {game && saved ? <Play game={game} moves={saved.actions.length} layout={saved.layout} act={act} undo={undo} quit={quit} />
      : <Setup onStart={s => { start(s); sound('howl'); window.scrollTo(0, 0); }} />}
  </>;
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
