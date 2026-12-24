import { useState } from 'react';
import { storyText, type Chapter } from '../engine/history';
import type { Result } from '../engine/game';

export const Story = ({ story }: { story: Chapter[] }) => <>{story.map(c => <section key={c.title}><h4>{c.title}</h4>{c.lines.map((l, i) => <p key={i}>{l}</p>)}</section>)}</>;
export function CopyStory({ side, story }: { side: Result['side']; story: Chapter[] }) {
  const [said, say] = useState('');
  return <button type="button" onClick={() => navigator.clipboard.writeText(storyText(side, story)).then(() => say('Copied'), () => say('Couldn’t copy'))}>{said || 'Copy the story'}</button>;
}
