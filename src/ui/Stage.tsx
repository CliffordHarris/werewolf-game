import { useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { draw, type Mood } from '../art/characters';
import type { RoleId } from '../engine/roles';
import type { Layout } from './store';

const K = '#1a1022';
const icon = (g: string) => `<svg viewBox="-30 -30 60 60" aria-hidden="true"><g stroke="${K}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round">${g}</g></svg>`;
const bottle = (c: string, sign: string) => icon(`<path d="M-7-25h14v13c12 5 17 13 17 21c0 11-10 16-24 16s-24-5-24-16c0-8 5-16 17-21z" fill="${c}"/>${sign}`);
export const MARKS = {
  shield: { label: 'Protected', svg: icon('<path d="M0-24q12 8 22 6q2 30-22 42q-24-12-22-42q10 2 22-6z" fill="#26b8ff"/><path d="M-8 0l6 7l11-13" fill="none" stroke="#fff"/>') },
  love: { label: 'Lover', svg: icon('<path d="M0 22C-34-4-24-26-10-24C-3-23 0-16 0-13C0-16 3-23 10-24C24-26 34-4 0 22z" fill="#ff3d6e"/>') },
  mute: { label: 'Silenced', svg: icon('<path d="M-23-18h46v30h-24l-12 12v-12h-10z" fill="#fff"/><path d="M-9-10l18 14M9-10l-18 14" fill="none" stroke="#ff4438"/>') },
  away: { label: 'Away today', svg: icon('<path d="M-9-12v-9h18v9" fill="none"/><path d="M-24-12h48v32h-48z" fill="#c98a4b"/><path d="M-24 2h48" fill="none" stroke-width="4"/>') },
  cult: { label: 'In the cult', svg: icon('<path d="M-26 0q26-32 52 0q-26 32-52 0z" fill="#2fe0d0"/><circle r="8" fill="#ff4db8" stroke-width="5"/>') },
  victim: { label: 'Attacked', svg: icon('<circle r="24" fill="#fff"/><path d="M-13-12q6 10 2 24M0-15q6 12 2 29M13-12q6 10 2 24" fill="none" stroke="#e0263c" stroke-width="7"/>') },
  heal: { label: 'Healed', svg: bottle('#ff6f91', '<path d="M0 0v16M-8 8h16" fill="none" stroke="#fff"/>') },
  poison: { label: 'Poisoned', svg: bottle('#7ddb3c', '<path d="M-6 3l12 12M6 3l-12 12" fill="none"/>') },
  wound: { label: 'Wounded, dies tomorrow night', svg: icon('<g transform="rotate(-35)"><rect x="-27" y="-12" width="54" height="24" rx="11" fill="#ffd9ae"/><rect x="-9" y="-12" width="18" height="24" fill="#ffb98a" stroke-width="4"/></g>') },
  wolf: { label: 'Turned werewolf', svg: icon('<circle r="25" fill="#c9d2de"/><ellipse cx="0" cy="7" rx="10" ry="8" fill="#1a1022"/><g fill="#1a1022" stroke-width="3"><circle cx="-12" cy="-5" r="3"/><circle cx="-4" cy="-12" r="3"/><circle cx="5" cy="-12" r="3"/><circle cx="13" cy="-5" r="3"/></g>') },
  accused: { label: 'Accused', svg: icon('<circle r="25" fill="#ffc928"/><path d="M0-13v14M0 12v1" fill="none" stroke-width="8"/>') },
  yes: { label: 'Votes to execute', svg: icon('<circle r="26" fill="#ff4d5a"/><path d="M-13 4V-9a3 3 0 0 1 6 0V-13a3 3 0 0 1 6 0V-11a3 3 0 0 1 6 0V3l4-5a3 3 0 0 1 5 4l-7 11q-3 5-10 5q-10 0-10-14z" fill="#fff" stroke-width="4"/>') },
  no: { label: 'Votes to spare', svg: icon('<circle r="26" fill="#8fe3a8"/><path d="M-11 0h22" fill="none" stroke-width="8"/>') },
};
export type Mark = keyof typeof MARKS;
export const Html = ({ svg, className }: { svg: string; className?: string }) => <span className={className} dangerouslySetInnerHTML={{ __html: svg }} />;
export const Character = ({ role, mood, color }: { role: RoleId | null; mood?: Mood; color?: string }) => <Html className="art" svg={useMemo(() => draw(role, mood, color), [role, mood, color])} />;

export interface SeatView {
  id: string; name: string; color: string; role: RoleId | null; mood: Mood; label: string;
  marks?: Mark[]; dim?: boolean; on?: boolean; away?: boolean; count?: number; locked?: boolean; up?: boolean; jump?: boolean;
  /** Whether this player's phone is connected. Unset without player phones. */
  phone?: boolean;
}

const SHAPES: Record<Layout, { rx: number; ry: number; e: number }> = { oval: { rx: 41, ry: 29, e: 1 }, round: { rx: 30, ry: 31, e: 1 }, long: { rx: 42, ry: 24, e: .5 } };

/** Evenly spaced seats around the table, starting to the narrator's left and going clockwise. */
function places(n: number, layout: Layout, tall: boolean) {
  const { rx, ry, e } = SHAPES[layout], h = tall ? 1.1 : .8, bend = (v: number) => Math.sign(v) * Math.abs(v) ** e, X = tall && layout === 'round' ? 38 : rx;
  const pts = Array.from({ length: 721 }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / 360; return { x: 50 + X * bend(Math.cos(a)), y: 57 + ry * bend(Math.sin(a)) }; });
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, (pts[i].y - pts[i - 1].y) * h));
  const gap = len[720] / n;
  const at = Array.from({ length: n }, (_, i) => pts[len.findIndex(l => l >= gap * (i + .5))]);
  return { at, size: Math.max(7.5, Math.min(tall ? 23 : 17.5, gap * .92)) };
}

const house = (x: number, y: number, s: number, c: string) => `<g transform="translate(${x} ${y}) scale(${s})" stroke="${K}" stroke-width="7" stroke-linejoin="round"><path d="M-46 0v-58h92v58z" fill="${c}"/><path d="M-62-52L0-112l62 60z" fill="#ff5d47"/><path d="M-12 0v-34q12-12 24 0v34z" fill="#7a3b1d"/><path class="lit" d="M20-44h16v16h-16zM-36-44h16v16h-16z" stroke-width="5"/></g>`;
const tree = (x: number, y: number, s: number) => `<g transform="translate(${x} ${y}) scale(${s})" stroke="${K}" stroke-width="7" stroke-linejoin="round"><path d="M-8 0v-30h16v30z" fill="#7a3b1d"/><path d="M0-150q14 34 34 52h-14q12 26 34 40q-54 24-108 0q22-14 34-40h-14q20-18 34-52z" fill="var(--grass2)"/></g>`;

export function Scene({ night, tall, layout = 'oval' }: { night: boolean; tall: boolean; layout?: Layout }) {
  const svg = useMemo(() => {
    const H = tall ? 1100 : 800, d = H * .354 - 283, long = layout === 'long';
    return `<svg viewBox="0 0 1000 ${H}" aria-hidden="true"><g transform="translate(0 ${d})">
<g class="orb"><circle cx="500" cy="150" r="112" fill="var(--moon)" stroke="${K}" stroke-width="7"/>${night ? '<g fill="#f2cf62"><circle cx="455" cy="110" r="20"/><circle cx="545" cy="170" r="28"/><circle cx="535" cy="88" r="11"/></g>' : ''}</g>
${night ? '<g fill="#fff"><circle cx="90" cy="60" r="5"/><circle cx="250" cy="30" r="4"/><circle cx="330" cy="105" r="5"/><circle cx="720" cy="40" r="5"/><circle cx="900" cy="95" r="4"/><circle cx="820" cy="25" r="4"/></g>' : '<g class="cloud" fill="#fff" stroke="#1a1022" stroke-width="7" stroke-linejoin="round"><path d="M110 120q-6-30 26-32q12-32 46-18q34-10 38 20q28 4 22 30z"/><path d="M760 90q-4-24 20-26q12-24 38-12q26-6 30 16q22 4 18 22z"/></g>'}
<path d="M-900 330Q-250 180 60 260T520 230T1000 240T2200 300V2600H-900z" fill="var(--far)"/>
${house(330, 300, .8, '#ffe9c4')}${house(660, 300, .85, '#ffd0dc')}${tree(215, 310, .8)}${tree(790, 315, .9)}${tree(430, 290, .55)}</g>
${long ? `<rect x="6" y="${H * .354}" width="988" height="${H * .638}" rx="170" fill="var(--grass)" stroke="${K}" stroke-width="7"/><rect x="250" y="${H * .53}" width="500" height="${H * .22}" rx="40" fill="#a8622d" stroke="${K}" stroke-width="7"/><path d="M280 ${H * .6}h440M280 ${H * .68}h440" stroke="#7a3b1d" stroke-width="5" stroke-linecap="round"/>`
      : `<ellipse cx="500" cy="${H * .676}" rx="496" ry="${H * .32}" fill="var(--grass)" stroke="${K}" stroke-width="7"/><ellipse cx="500" cy="${H * .6}" rx="180" ry="${H * .09}" fill="var(--grass2)"/>
<g transform="translate(500 ${H * .6})" stroke="${K}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"><path d="M-54 26l108-22M-54 4l108 22" stroke-width="26"/><path d="M-54 26l108-22M-54 4l108 22" stroke="#a8622d" stroke-width="13"/>${night ? '<g class="fire"><path d="M0-104q10 28 32 48q22 44-32 60q-54-16-32-60q8 4 12 12q2-34 20-60z" fill="#ff7a1a"/><path d="M0-52q24 26 12 44q-12 10-24 0q-12-18 12-44z" fill="#ffe14d" stroke="none"/></g>' : '<path d="M-8-20q-14-14 0-28t0-28" fill="none" stroke="#fff"/>'}</g>`}</svg>`;
  }, [night, tall, layout]);
  return <Html className="scene" svg={svg} />;
}

const narrow = matchMedia('(max-width:600px)');
const onNarrow = (f: () => void) => { narrow.addEventListener('change', f); return () => narrow.removeEventListener('change', f); };
export const useTall = () => useSyncExternalStore(onNarrow, () => narrow.matches);

interface Props { seats: SeatView[]; night: boolean; layout: Layout; onTap?: (id: string) => void; onMove?: (id: string, to: number) => void; you?: boolean; children?: ReactNode }

export function Stage({ seats, night, layout, onTap, onMove, you = true }: Props) {
  const tall = useTall(), box = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; moved: boolean; sx: number; sy: number } | null>(null);
  const { at, size } = useMemo(() => places(seats.length, layout, tall), [seats.length, layout, tall]);

  const down = (e: PointerEvent, id: string) => {
    if (!onMove) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setDrag({ id, x: 0, y: 0, moved: false, sx: e.clientX, sy: e.clientY });
  };
  const move = (e: PointerEvent) => {
    if (!drag || !box.current) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 8) return;
    const r = box.current.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 100, y = (e.clientY - r.top) / r.height * 100;
    setDrag({ ...drag, x, y, moved: true });
    const d = at.map(p => Math.hypot(p.x - x, (p.y - y) * r.height / r.width)), to = d.indexOf(Math.min(...d));
    if (seats[to].id !== drag.id) onMove!(drag.id, to);
  };
  const keys = (e: KeyboardEvent, i: number, id: string) => {
    const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!by || !onMove) return;
    e.preventDefault();
    onMove(id, (i + by + seats.length) % seats.length);
  };
  const skip = useRef(false);

  return (
    <div className={`stage ${layout}${seats.some(s => s.up) ? ' focus' : ''}`} ref={box} style={{ '--w': `${size}%`, '--f': `${Math.max(11, Math.min(16, size))}px` } as CSSProperties}>
      <Scene night={night} tall={tall} layout={layout} />
      {seats.map((s, i) => {
        const held = drag?.id === s.id && drag.moved, p = held ? drag : at[i];
        return (
          <button key={s.id} type="button" className={`seat${s.dim ? ' dim' : ''}${s.on ? ' on' : ''}${s.away ? ' gone' : ''}${s.up ? ' up' : ''}${s.jump ? ' jump' : ''}${held ? ' held' : ''}${onMove ? ' movable' : ''}`}
            style={{ left: `${p.x}%`, top: `${p.y}%`, zIndex: held ? 200 : Math.round(p.y) }}
            aria-label={[s.label, ...(s.phone === undefined ? [] : [s.phone ? 'phone connected' : 'no phone']), ...(s.marks ?? []).map(m => MARKS[m].label)].join(', ')} aria-pressed={onTap && !onMove ? !!s.on : undefined}
            onPointerDown={e => down(e, s.id)} onPointerMove={move} onPointerCancel={() => setDrag(null)}
            onPointerUp={() => { skip.current = !!drag?.moved; setDrag(null); }}
            onClick={() => { if (skip.current) { skip.current = false; return; } onTap?.(s.id); }} onKeyDown={e => keys(e, i, s.id)}>
            <Character role={s.role} mood={s.mood} color={s.color} />
            {!!s.marks?.length && <span className="marks">{s.marks.map(m => <Html key={m} svg={MARKS[m].svg} />)}</span>}
            {!!s.count && <span className="count">{s.count}</span>}
            <b aria-hidden="true">{s.name}</b>
          </button>
        );
      })}
      {/* Names sit in their own layer, so a tall hat never covers the name behind it. */}
      {seats.map((s, i) => { const held = drag?.id === s.id && drag.moved, p = held ? drag : at[i]; return <span key={s.id} aria-hidden="true" className={`seat tag${s.up ? ' up' : ''}${s.on ? ' on' : ''}${held ? ' held' : ''}`} style={{ left: `${p.x}%`, top: `${p.y}%`, zIndex: held ? 201 : 110 }}><i /><b>{s.phone !== undefined && <u className={s.phone ? 'ok' : ''} />}{s.name}</b></span>; })}
      {you && <span className="you">You</span>}
    </div>
  );
}
