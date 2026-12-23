import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { frames, type GameRecord } from '../engine/history';
import { ENDING } from '../engine/script';
import { Stage } from './Stage';
import { CopyStory, Story } from './Story';
import { Dialog } from './Dialog';
import { seatView } from './seats';

export const when = (t: number) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(t);

export function Replay({ record: r, onClose }: { record: GameRecord; onClose: () => void }) {
  const list = useMemo(() => frames(r), [r]);
  const [i, setI] = useState(0), [playing, setPlaying] = useState(false), [story, setStory] = useState(false);
  const last = list ? list.length - 1 : 0, f = list?.[i];
  useEffect(() => { window.scrollTo(0, 0); }, []);
  useEffect(() => {
    if (!playing || !f) return;
    if (i >= last) { setPlaying(false); return; }
    // Longer scenes stay up longer, so there is time to read them aloud.
    const t = setTimeout(() => setI(i + 1), 1600 + f.lines.join(' ').length * 40);
    return () => clearTimeout(t);
  }, [playing, i, last, f]);
  const go = (n: number) => { setPlaying(false); setI(Math.max(0, Math.min(last, n))); };
  const keys = (e: KeyboardEvent) => {
    if (story || (e.target as HTMLElement).tagName === 'INPUT') return;
    if (e.key === 'ArrowRight') go(i + 1); else if (e.key === 'ArrowLeft') go(i - 1); else return;
    e.preventDefault();
  };
  const starts = list?.flatMap((x, k) => (x.title !== list[k - 1]?.title && /^(Night|Day)/.test(x.title) ? [{ k, title: x.title }] : [])) ?? [];
  const phase = f?.game.phase, dark = !f || phase === 'night' || (phase === 'over' && r.side !== 'village');

  return (
    <div className={`play replay ${dark ? 'night' : phase === 'dusk' ? 'day dusk' : phase === 'dawn' ? 'day dawn' : 'day'}`} onKeyDown={keys}>
      <header className="top">
        <h1>{f?.title ?? 'Past game'}</h1>
        <div className="tools"><button type="button" onClick={() => setStory(true)}>Read the story</button><button type="button" className="hide" onClick={onClose}>Close replay</button></div>
        {f && <nav className="steps" aria-label="Jump to">{starts.map((s, n) => { const now = i >= s.k && i < (starts[n + 1]?.k ?? Infinity); return <button key={s.k} type="button" className={now ? 'now' : ''} aria-current={now ? 'step' : undefined} onClick={() => go(s.k)}>{s.title}</button>; })}</nav>}
      </header>
      {f ? (
        <main className="cols">
          <Stage seats={f.game.players.map(p => seatView(f.game, p, f.acting))} night={dark} layout={r.layout} you={false} />
          <div className="card">
            <p className="when">{when(r.endedAt)}</p>
            <div className="scene-text" aria-live={playing ? 'off' : 'polite'}>{f.lines.map((l, k) => <p key={`${i}-${k}`} className="say">{l}</p>)}</div>
            <div className="scrub"><label htmlFor="scene">Scene {i + 1} of {last + 1}</label><input id="scene" type="range" min={0} max={last} value={i} onChange={e => go(+e.target.value)} /></div>
            <div className="btns">
              <button type="button" disabled={!i} onClick={() => go(i - 1)}>Back</button>
              <button type="button" className="go" onClick={() => { if (i >= last) setI(0); setPlaying(!playing || i >= last); }}>{playing ? 'Pause' : i >= last ? 'Watch again' : 'Play'}</button>
              <button type="button" disabled={i >= last} onClick={() => go(i + 1)}>Next</button>
            </div>
          </div>
        </main>
      ) : (
        <main className="cols one"><div className="card"><h2>{ENDING[r.side].title}</h2><p className="note">This game was played under older rules, so it can’t be acted out any more. Here is the story as it was written.</p><Story story={r.story} /><div className="btns"><CopyStory side={r.side} story={r.story} /></div></div></main>
      )}
      {story && <Dialog title={ENDING[r.side].title} onClose={() => setStory(false)}><p>{when(r.endedAt)}</p><Story story={r.story} /><div className="btns"><CopyStory side={r.side} story={r.story} /></div></Dialog>}
    </div>
  );
}
