import type { RoleId } from '../engine/roles';

// Everyone shares one stocky body; each role adds skin, clothes, a hat and props.
// Drawings are our own fixed SVG strings: never put player names or other input in here.
export type Mood = 'awake' | 'asleep' | 'ghost';
interface Look { bg: string; skin: string; scale?: number; back?: string; cloth?: string; hat: string; face: (m: Mood) => string; front?: string }

const INK = '#1a1022';
const body = (dx = 0, dy = 0) => `M${100 + dx} ${40 + dy}c40 0 57 25 60 60c2 22 8 38 6 60c-2 26-24 38-66 38s-64-12-66-38c-2-22 4-38 6-60c3-35 20-60 60-60z`;
const P = (d: string, fill = 'none', more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const E = (x: number, y: number, rx: number, ry: number, fill: string, more = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${more}/>`;
const NO = 'stroke="none"';
/** Everyone is drawn wide, then slimmed. `round` keeps shields, orbs and lenses circular. */
const SLIM = .82;
const round = (x: number, g: string) => `<g transform="translate(${x} 0) scale(${1 / SLIM} 1) translate(${-x} 0)">${g}</g>`;
const star = (x: number, y: number, r: number, fill: string) => P(Array.from({ length: 10 }, (_, i) => {
  const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .48 : r;
  return (i ? 'L' : 'M') + (x + q * Math.cos(a)).toFixed(1) + ' ' + (y + q * Math.sin(a)).toFixed(1);
}).join('') + 'z', fill, 'stroke-width="4"');
const potion = (x: number, y: number, c: string, r: number) => `<g transform="translate(${x} ${y}) rotate(${r})">${P('M-6-26h12v12c10 4 15 12 15 20c0 12-9 18-21 18s-21-6-21-18c0-8 5-16 15-20z', '#eafcff')}${P('M-19 3q10-6 19 0t19 0c2 14-7 19-19 19s-21-5-19-19z', c, NO)}${E(-7, 10, 3, 3, '#fff', NO)}${P('M-6-26h12v12c10 4 15 12 15 20c0 12-9 18-21 18s-21-6-21-18c0-8 5-16 15-20z')}${P('M-8-34h16v9h-16z', '#c98a4b')}</g>`;
const heart = (x: number, y: number, s: number, fill: string, w = 5) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 9C-14-2-11-13-4-12C-1-12 0-8 0-7C0-8 1-12 4-12C11-13 14-2 0 9z" fill="${fill}" stroke-width="${w / s}"/>`;

const eyes = (mood: Mood, o: { y?: number; gap?: number; rx?: number; ry?: number; iris?: string } = {}) => {
  const { y = 102, gap = 24, iris } = o, rx = (o.rx ?? 8) * (iris ? 1.2 : 1.42), ry = (o.ry ?? 11) * (iris ? 1.08 : 1.2);
  return [100 - gap, 100 + gap].map(x => mood !== 'awake'
    ? P(`M${x - 10} ${y}q10 9 20 0`)
    : iris ? E(x, y, rx, ry, '#fff') + E(x, y + 1, rx * .62, ry * .66, iris, NO) + E(x, y + 1, rx * .36, ry * .42, INK, NO) + E(x - rx * .25, y - ry * .28, rx * .22, rx * .22, '#fff', NO)
      : E(x, y, rx, ry, INK, NO) + E(x - 3.4, y - 4.6, 4.3, 4.5, '#fff', NO) + E(x + 3.4, y + 5, 2.2, 2.2, '#fff', NO)).join('');
};
const cheeks = (c = '#ff6f7d', y = 120, gap = 40) => E(100 - gap, y, 9, 6, c, NO) + E(100 + gap, y, 9, 6, c, NO);
const smile = (y = 118, w = 9) => P(`M${100 - w} ${y}q${w} ${w} ${w * 2} 0`);
const arm = (side: number, c: string, y = 146, r = 24) => E(side < 0 ? 33 : 167, y, 13, 19, c, `transform="rotate(${side * -r} ${side < 0 ? 33 : 167} ${y})"`);

const fangs = (y: number, l = 84, r = 116) => P(`M${l} ${y}l5 13l8-11z`, '#fff', 'stroke-width="4"') + P(`M${r} ${y}l-5 13l-8-11z`, '#fff', 'stroke-width="4"');
const claws = 'M18 160l-3 11l9-6l1 11l8-9l4 9l3-12zM182 160l3 11l-9-6l-1 11l-8-9l-4 9l-3-12z';
/** A slanted upper eyelid in fur color: the glare, without heavy eyebrows. */
const lids = (m: Mood, fur: string, y = 98) => (m !== 'awake' ? '' : P(`M54 ${y - 20}h40v${13}l-36-9zM146 ${y - 20}h-40v${13}l36-9z`, fur, NO) + P(`M63 ${y - 11}l24 6M137 ${y - 11}l-24 6`, 'none', 'stroke-width="4"'));
/** Soft, high arches: friendly rather than cross. */
const brows = (c: string, y = 86, w = 5) => P(`M62 ${y}q11-9 23-3M138 ${y}q-11-9-23-3`, 'none', `stroke="${c}" stroke-width="${w}"`);
const ear = (c: string, inner: string) => P('M46 88C30 60 28 32 34 10c20 8 38 26 46 44z', c) + P('M50 66c-5-13-6-24-5-33c9 6 17 14 21 23z', inner, NO)
  + P('M154 88c16-28 18-56 12-78c-20 8-38 26-46 44z', c) + P('M150 66c5-13 6-24 5-33c-9 6-17 14-21 23z', inner, NO);
const wolf = (fur: string, belly: string, iris: string) => ({
  back: P('M158 178c34 8 46-18 34-46c-4 10-10 13-17 11c4-11 0-20-5-25', fur) + P('M44 96l-18 8l14 8l-16 10l18 6zM156 96l18 8l-14 8l16 10l-18 6z', fur),
  cloth: P('M100 128l12 10l12-6l6 14l10 4l-2 60h-76l-2-60l10-4l6-14l12 6z', belly, NO),
  hat: ear(fur, '#d98a9c') + P('M80 48l2-22l13 13l7-19l8 19l12-11l0 20z', fur),
  face: (m: Mood) => eyes(m, { y: 98, gap: 26, rx: 13, ry: 12, iris }) + lids(m, fur)
    + P('M70 122c0-14 14-20 30-20s30 6 30 20c0 16-14 24-30 24s-30-8-30-24z', belly) + E(100, 109, 11, 8, INK, NO)
    + P('M78 126q22 12 44 0q-4 16-22 16t-22-16z', '#7a1626', 'stroke-width="5"') + fangs(129),
  front: arm(-1, fur) + arm(1, fur) + P(claws, '#fff', 'stroke-width="4"'),
});
const robeHood = (fill: string, skin: string) => ({ skin: fill, cloth: E(100, 104, 50, 40, skin) });

export const LOOKS: Record<RoleId, Look> = {
  seer: {
    bg: '#ffc928', skin: '#8b3fe8',
    back: P('M62 60C70 20 104 4 146 14c-14 8-16 20-10 44z', '#8b3fe8'),
    cloth: E(100, 104, 53, 41, '#9a5a35') + star(48, 172, 9, '#ffc928') + star(152, 172, 9, '#ffc928'),
    hat: P('M100 46l9 11l-9 13l-9-13z', '#2fe0d0', 'stroke-width="5"'),
    face: m => eyes(m, { y: 102, gap: 23, rx: 16, ry: 18, iris: '#18b7a8' }) + cheeks('#e2574f', 124, 38) + smile(128, 6),
    front: round(100, E(100, 172, 27, 27, '#5ff0ff') + P('M80 178q12-12 22-2t22-4q-2 22-24 22q-16 0-20-16z', '#2aa9ff', NO) + E(90, 160, 6, 5, '#fff', NO) + E(100, 172, 27, 27, 'none'))
      + E(68, 176, 13, 14, '#8b3fe8') + E(132, 176, 13, 14, '#8b3fe8'),
  },
  witch: {
    bg: '#ff7a1a', skin: '#7ddb3c',
    back: P('M40 72c-18 26-18 56-8 80l34-20zM160 72c18 26 18 56 8 80l-34-20z', '#ff3d8b'),
    cloth: P('M10 142q40 14 90 14t90-14v80h-180z', '#5b2bb5') + P('M88 158h24v18h-24z', '#ffc928'),
    hat: P('M52 60C62 24 84 4 128-6c14-3 26 4 28 14c-12-4-20 0-22 8c4 18 10 30 14 44z', '#5b2bb5') + P('M55 50q45 12 90-1l5 15q-48 12-100 0z', '#ffc928') + E(100, 66, 82, 13, '#5b2bb5'),
    face: m => eyes(m, { y: 102, gap: 25 }) + cheeks('#ff8a5c', 122, 42) + P('M94 112q6-10 12 0q2 9-6 9t-6-9z', '#62bf28') + P('M84 130q18 12 32-3') + P('M106 133l2 8l6-9z', '#fff', 'stroke-width="3.5"') + E(130, 118, 3, 3, INK, NO),
    front: potion(24, 150, '#ff3355', -14) + potion(176, 150, '#26b8ff', 14) + E(36, 166, 13, 12, '#7ddb3c') + E(164, 166, 13, 12, '#7ddb3c'),
  },
  hunter: {
    bg: '#1fbf75', skin: '#f2a56f',
    back: '',
    cloth: P('M10 150q40 10 90 10t90-10v80h-180z', '#8a4a22'),
    hat: P('M136 50c10-30 26-42 44-44c0 22-10 42-32 52z', '#ff4438') + P('M142 52c10-18 18-28 30-38', 'none', 'stroke-width="4"') + P('M36 74C40 36 72 24 100 24c32 0 58 14 64 50q-64-16-128 0z', '#0f7f6e') + P('M26 76q74-26 148 0q-6 13-20 9q-54-15-108 0q-14 4-20-9z', '#0a5f55'),
    face: m => P('M42 112c6 4 14 6 22 4c12-8 26-6 36 0c10-6 24-8 36 0c8 2 16 0 22-4c8 34-4 52-20 58l-4-6c-4 12-14 20-20 24l-4-8l-10 14l-10-14l-4 8c-8-6-16-12-20-24l-4 6c-16-8-28-26-20-58z', '#ff7a1a')
      + P('M84 142q16 14 32 0z', '#7a1626', 'stroke-width="5"') + eyes(m, { y: 102, gap: 25 }) + P('M62 86q12-8 24 0M114 86q12-8 24 0', 'none', 'stroke="#c4500a" stroke-width="8"') + E(100, 116, 11, 9, '#ff8a5c'),
    front: `<g transform="translate(12 18) rotate(-12 164 150)">${P('M158 112h12v78h-12z', '#a8622d')}${P('M128 132c12-22 60-22 72 0', 'none', 'stroke-width="14"')}${P('M128 132c12-22 60-22 72 0', 'none', 'stroke="#ffc928" stroke-width="5"')}${P('M128 132l36 28l36-28', 'none', 'stroke-width="3"')}${P('M164 88l9 16h-18z', '#e6eef7', 'stroke-width="5"')}</g>` + E(172, 172, 14, 13, '#f2a56f') + arm(-1, '#8a4a22'),
  },
  villager: {
    bg: '#ff8fc4', skin: '#c98050',
    back: P('M42 80c-10 16-8 34-2 44l24-20zM158 80c10 16 8 34 2 44l-24-20z', '#3a1a12'),
    cloth: P('M10 146q40 12 90 12t90-12v80h-180z', '#fff3d6') + P('M62 164h76v50h-76z', '#1d7bf2') + P('M64 166l-10-20M136 166l10-20', 'none', 'stroke-width="15"') + P('M64 166l-10-20M136 166l10-20', 'none', 'stroke="#1d7bf2" stroke-width="5"') + E(68, 170, 4, 4, '#ffc928', 'stroke-width="3"') + E(132, 170, 4, 4, '#ffc928', 'stroke-width="3"'),
    hat: P('M58 64C58 28 74 18 100 18s42 10 42 46z', '#ffc928') + P('M59 48q41 12 82 0l2 16q-43 10-86 0z', '#ff4438') + P('M16 70q84-26 168 0q-10 14-30 12q-54-8-108 0q-20 2-30-12z', '#ffc928') + P('M40 72l16-3M150 70l14 3M92 66l16 0', 'none', 'stroke-width="3"'),
    face: m => eyes(m, { y: 104, gap: 26 }) + cheeks('#f0564a', 124, 43) + E(100, 114, 7, 5, '#a85f34', NO) + P('M84 124q16 18 32 0z', '#7a1626') + P('M91 126h9v6h-9z', '#fff', NO),
    front: arm(-1, '#fff3d6') + P('M170 122c-12-18-8-28-2-34c8 8 8 20 6 32c4-14 14-20 24-18c0 12-10 20-24 24z', '#35c24a', 'stroke-width="5"') + P('M172 124c18 0 24 12 20 24c-4 12-14 16-18 28c-6-12-18-16-22-28c-4-14 4-24 20-24z', '#fff') + P('M172 124c18 0 24 12 20 23q-20 7-40 0c-3-13 4-23 20-23z', '#c23fd0') + E(158, 164, 13, 12, '#c98050'),
  },
  cupid: {
    bg: '#2fd6c3', skin: '#ffb59a',
    back: P('M50 130C20 128-4 108 0 78c12 6 20 6 28 4c-6-8-6-16-4-22c22 6 36 24 40 44zM150 130c30-2 54-22 50-52c-12 6-20 6-28 4c6-8 6-16 4-22c-22 6-36 24-40 44z', '#fff'),
    cloth: P('M10 162q40 14 90 14t90-14v60h-180z', '#fff') + heart(100, 188, .8, '#ff3d6e', 4),
    hat: P('M46 80c-14-8-10-26 4-28c-2-16 16-24 28-16c6-14 28-16 36-4c14-8 32 2 30 16c16 2 20 22 8 32c-10 4-18-2-22-8c-10 8-22 6-28-2c-8 10-24 8-30 0c-6 10-16 14-26 10z', '#ffd43b') + P('M62 54q10-8 16 4M98 46q12-6 16 6M130 58q10-4 14 6', 'none', 'stroke-width="4"'),
    face: m => eyes(m, { y: 106, gap: 25 }) + cheeks('#ff5c7a', 126, 42) + smile(122, 9),
    front: P('M172 100c34 14 34 66 0 84', 'none', 'stroke-width="15"') + P('M172 100c34 14 34 66 0 84', 'none', 'stroke="#ff3d6e" stroke-width="5"') + P('M172 100v84', 'none', 'stroke-width="3"') + P('M132 142h54', 'none', 'stroke-width="5"') + heart(192, 143, 1.15, '#ff3d6e') + E(166, 146, 13, 13, '#ffb59a') + arm(-1, '#ffb59a', 150),
  },
  werewolf: { bg: '#ff4d5a', skin: '#74849c', ...wolf('#74849c', '#c9d2de', '#ffc400') },
  lonewolf: {
    bg: '#ffb020', skin: '#4c5364', ...wolf('#4c5364', '#9aa3b5', '#ff5a3c'),
    face: m => eyes(m, { y: 98, gap: 26, rx: 13, ry: 12, iris: '#ff5a3c' }) + lids(m, '#4c5364') + P('M138 78l-14 38', 'none', 'stroke="#f0b3b3" stroke-width="5"')
      + P('M70 122c0-14 14-20 30-20s30 6 30 20c0 16-14 24-30 24s-30-8-30-24z', '#9aa3b5') + E(100, 109, 11, 8, INK, NO) + P('M80 130q20-6 40 2') + P('M88 129l5 13l8-13z', '#fff', 'stroke-width="4"'),
    front: P('M38 142q62 26 124 0l4 19q-66 28-132 0z', '#e0263c') + P('M130 158l24 38l-24 6l-14-38z', '#e0263c') + arm(-1, '#4c5364', 152) + arm(1, '#4c5364', 152) + P(claws, '#fff', 'stroke-width="4" transform="translate(0 6)"'),
  },
  cub: {
    bg: '#a98bff', skin: '#a9a3b8', scale: .84,
    back: P('M158 180c22 8 36-6 30-26c-8 8-18 6-24 2', '#a9a3b8'),
    hat: ear('#a9a3b8', '#ff9bb5') + P('M84 48l4-20l11 11l9-15l4 22z', '#a9a3b8'),
    face: m => eyes(m, { y: 100, gap: 27, rx: 15, ry: 16, iris: '#8b3fe8' }) + lids(m, '#a9a3b8', 97) + cheeks('#ff6f95', 124, 45) + E(100, 121, 21, 15, '#f1ecf7') + E(100, 113, 7, 5, INK, NO) + P('M86 123q14 10 28 0') + P('M90 126l4 11l7-10z', '#fff', 'stroke-width="3.5"'),
    front: P('M56 142q44 22 88 0c6 34-14 48-44 48s-50-14-44-48z', '#fff') + `<g transform="rotate(8 100 170)">${E(100, 172, 9, 8, '#ff4438', NO)}${E(88, 162, 4, 5, '#ff4438', NO)}${E(100, 158, 4, 5, '#ff4438', NO)}${E(112, 162, 4, 5, '#ff4438', NO)}</g>` + arm(-1, '#a9a3b8', 150) + P('M176 156l8-34', 'none', 'stroke-width="13"') + P('M176 156l8-34', 'none', 'stroke="#fff" stroke-width="4"') + E(187, 106, 18, 18, '#2fe0d0') + P('M170 104q17 8 34-2', 'none', 'stroke="#ffc928" stroke-width="6"') + E(187, 106, 18, 18, 'none') + arm(1, '#a9a3b8', 152),
  },
  bodyguard: {
    bg: '#18b8f0', skin: '#ffc79a',
    cloth: P('M10 146q40 14 90 14t90-14v80h-180z', '#c92a2a') + P('M10 176h180v13h-180z', '#5a2b16') + P('M92 172h18v20h-18z', '#ffc928'),
    hat: P('M160 48h34q6 0 6 7t-6 7h-34z', '#7a3b1d') + P('M42 78V30q0-12 12-12h92q12 0 12 12v48q-58 12-116 0z', '#aebfd2') + P('M128 21h18q9 0 9 9v46l-27 4z', '#8397b0', NO) + P('M54 34v26', 'none', 'stroke="#fff" stroke-width="7"') + P('M42 78V30q0-12 12-12h92q12 0 12 12v48q-58 12-116 0z') + P('M104 26l-8 12l9 7l-6 11', 'none', 'stroke-width="4"') + P('M34 72q66 18 132 0v13q-66 18-132 0z', '#8397b0'),
    face: m => eyes(m, { y: 113, gap: 25, rx: 7.5, ry: 9.5 }) + brows('#4a1f0c', 99) + E(100, 118, 10, 8, '#ff9a72') + P('M100 127c-8-6-32-7-42 12c14 5 34 3 42-4c8 7 28 9 42 4c-10-19-34-18-42-12z', '#4a1f0c') + P('M87 143q13 11 26 0'),
    front: arm(1, '#c92a2a') + E(170, 164, 13, 12, '#ffc79a') + round(46, `<g transform="translate(0 38) scale(.8)">${P('M46 112l8 14l15-6l1 16l16 3l-7 14l12 11l-13 9l5 15l-16 1l-3 16l-14-7l-11 12l-9-13l-15 5l-1-16l-16-3l7-14l-12-11l13-9l-5-15l16-1l3-16l14 7z', '#ffc928', 'stroke-width="5"')}${E(43, 162, 32, 32, '#c9d6e4')}${P('M66 140a32 32 0 0 1-40 50a32 32 0 0 0 40-50z', '#8397b0', NO)}${E(43, 162, 32, 32, 'none')}${E(43, 162, 10, 10, '#c92a2a')}</g>`),
  },
  apprentice: {
    bg: '#ffe066', scale: .88, ...robeHood('#c06bff', '#f0b58a'),
    back: P('M66 60C72 14 112 2 158 26c-18 4-22 16-18 38z', '#c06bff'),
    hat: P('M44 88q56-46 112 0q-4-46-56-46t-56 46z', '#a24be6') + star(100, 60, 11, '#ffc928'),
    face: m => eyes(m, { y: 108, gap: 22, rx: 14, ry: 15, iris: '#8b3fe8' }) + cheeks('#f0786a', 128, 36) + smile(130, 5),
    front: P('M56 158l44 8l44-8v32l-44 8l-44-8z', '#ff5d8f') + P('M100 166v32') + P('M66 168l22 4M66 178l22 4M112 172l22-4M112 182l22-4', 'none', 'stroke="#fff" stroke-width="4"') + E(50, 172, 12, 13, '#c06bff') + E(150, 172, 12, 13, '#c06bff'),
  },
  pi: {
    bg: '#5ad1ff', skin: '#7b4a2c',
    cloth: P('M10 138q40 12 90 12t90-12v88h-180z', '#d9a441') + P('M100 150v60M74 146l26 30l26-30', 'none') + E(112, 186, 4, 4, INK, NO),
    hat: P('M50 62C52 28 66 16 84 22q16 8 32 0c18-6 32 6 34 40z', '#a8742a') + P('M49 50q51 14 102 0l2 14q-53 14-106 0z', INK) + P('M22 72q78-24 156 0q-8 16-30 10q-48-10-96 0q-22 6-30-10z', '#a8742a'),
    face: m => eyes(m, { y: 104, gap: 25 }) + brows(INK, 88) + E(100, 114, 8, 6, '#5e361e', NO) + P('M86 125q14 11 28 0'),
    front: arm(-1, '#d9a441') + P('M160 164l14 26', 'none', 'stroke-width="17"') + P('M160 164l14 26', 'none', 'stroke="#ff4438" stroke-width="7"') + E(148, 138, 27, 27, 'rgba(220,250,255,.55)') + E(148, 138, 27, 27, 'none', 'stroke-width="13"') + E(148, 138, 27, 27, 'none', 'stroke="#ffc928" stroke-width="5"') + P('M134 132q4-10 13-11', 'none', 'stroke="#fff" stroke-width="5"') + E(168, 176, 13, 12, '#7b4a2c'),
  },
  prince: {
    bg: '#8fb4ff', skin: '#f4b183',
    back: P('M50 130c-22 20-30 50-30 74h160c0-24-8-54-30-74z', '#d6244a'),
    cloth: P('M10 144q40 14 90 14t90-14v80h-180z', '#2f55e8') + P('M94 152h12v60h-12z', '#ffc928', NO),
    hat: P('M44 86c-6-26 14-46 56-46s62 20 56 46c-10-14-24-20-34-20c-20 8-50 8-78 20z', '#f0c02c') + `<g transform="rotate(9 100 30)">${P('M62 52l-8-42l24 18l22-28l22 28l24-18l-8 42z', '#ffd43b')}${E(100, 40, 6, 6, '#ff3d6e', 'stroke-width="4"')}${E(76, 42, 4, 4, '#26b8ff', 'stroke-width="3"')}${E(124, 42, 4, 4, '#26b8ff', 'stroke-width="3"')}</g>`,
    face: m => eyes(m, { y: 106, gap: 25 }) + cheeks('#f27a62', 124, 42) + P('M84 122q16 16 34-2') + P('M62 90q12-8 22-2M116 88q12-6 22 2', 'none', 'stroke-width="5"'),
    front: P('M52 142q48 24 96 0l4 14q-52 24-104 0z', '#fff') + E(74, 156, 3, 4, INK, NO) + E(100, 160, 3, 4, INK, NO) + E(126, 156, 3, 4, INK, NO) + arm(-1, '#2f55e8', 154) + arm(1, '#2f55e8', 154),
  },
  tough: {
    bg: '#ff9a3c', skin: '#d98e5f',
    cloth: P('M10 150q40 12 90 12t90-12v80h-180z', '#f4f4f4') + P('M82 150v60M118 150v60', 'none', 'stroke="#4b5a75" stroke-width="7"'),
    hat: P('M46 84c-4-30 18-46 54-46s58 16 54 46l-10-12h-88z', '#2b2230') + P('M42 68q58-16 116 0v17q-58-16-116 0z', '#fff') + P('M76 63l6 16M112 62l-4 16', 'none', 'stroke-width="3"') + P('M154 70l22-8l-6 14l12 8l-26 2z', '#fff', 'stroke-width="5"'),
    face: m => eyes(m, { y: 104, gap: 25, rx: 7.5, ry: 10 }) + brows(INK, 87) + P('M120 118l24 8', 'none', 'stroke-width="15"') + P('M120 118l24 8', 'none', 'stroke="#ffe3c2" stroke-width="7"') + E(100, 114, 9, 7, '#c0714a') + P('M80 128q20 8 40-2q-1 20-20 20t-20-18z', '#7a1626', 'stroke-width="5"') + P('M86 131q14 4 29-1l-1 6q-13 4-27 0z', '#fff', NO),
    front: E(28, 150, 19, 23, '#d98e5f') + E(172, 150, 19, 23, '#d98e5f') + P('M12 146l32 4M156 150l32-4', 'none', 'stroke="#fff" stroke-width="9"'),
  },
  diseased: {
    bg: '#c7e84a', skin: '#e9d9a6',
    cloth: P('M10 144q40 12 90 12t90-12v80h-180z', '#7f6bd6') + E(60, 180, 7, 7, '#c7b8ff', NO) + E(130, 184, 9, 9, '#c7b8ff', NO),
    hat: P('M44 78C48 40 76 26 112 26c40 0 62 26 62 58q-12 6-18-8q-60-16-112 2z', '#7f6bd6') + E(176, 92, 11, 11, '#fff'),
    face: m => (m === 'awake' ? [76, 124].map(x => E(x, 104, 14, 14, '#fff') + E(x, 109, 7, 7, INK, NO) + P(`M${x - 14} 101h28`)).join('') : eyes(m)) + E(100, 116, 11, 9, '#5fc23c') + E(70, 126, 4, 4, '#e2574f', NO) + E(134, 128, 4, 4, '#e2574f', NO) + E(128, 120, 3, 3, '#e2574f', NO) + P('M88 138q12-7 24 0') + P('M112 134l34 12', 'none', 'stroke-width="13"') + P('M112 134l34 12', 'none', 'stroke="#fff" stroke-width="5"') + E(147, 147, 6, 6, '#ff3355', 'stroke-width="4"') + P('M100 124q-3 8 0 10', 'none', 'stroke="#5fc23c" stroke-width="5"'),
    front: arm(-1, '#7f6bd6') + arm(1, '#7f6bd6', 158),
  },
  mason: {
    bg: '#5fd6a2', skin: '#a8683f',
    cloth: P('M10 146q40 12 90 12t90-12v80h-180z', '#33415f') + P('M58 150h84v52h-84z', '#fff'),
    hat: P('M44 76C44 38 66 26 100 26s56 12 56 50q-56-14-112 0z', '#ff7a1a') + P('M90 27h20v40h-20z', '#ffc928') + P('M30 80q70-24 140 0q-8 12-24 8q-46-10-92 0q-16 4-24-8z', '#ff7a1a'),
    face: m => eyes(m, { y: 106, gap: 25 }) + brows(INK, 92) + E(100, 116, 8, 6, '#874c2a', NO) + cheeks('#d9634c', 125, 42) + P('M82 126q18 6 36 0q-2 18-18 18t-18-18z', '#7a1626', 'stroke-width="5"') + P('M88 129q12 3 24 0l-1 5q-11 2-22 0z', '#fff', NO),
    front: P('M100 164l-18 26M100 164l18 26M88 182h24', 'none', 'stroke="#1d7bf2" stroke-width="6"') + arm(-1, '#33415f') + P('M168 170l16-40', 'none', 'stroke-width="16"') + P('M168 170l16-40', 'none', 'stroke="#a8622d" stroke-width="6"') + P('M160 116l44 16l-7 20l-44-16z', '#aebfd2') + E(168, 164, 13, 12, '#a8683f'),
  },
  mayor: {
    bg: '#ff6f91', skin: '#f7c9a4',
    cloth: P('M10 142q40 14 90 14t90-14v88h-180z', '#24324f') + P('M44 134l20-6l84 74l-18 12z', '#ffc928') + P('M86 154l14 8l14-8v16l-14-8l-14 8z', '#e0263c', 'stroke-width="4"'),
    hat: P('M56 66L50 2q50-14 100 0l-6 64z', '#24324f') + P('M54 44q46 12 92 0l-2 18q-44 10-88 0z', '#e0263c') + P('M26 68q74-18 148 0q-4 14-22 11q-52-9-104 0q-18 3-22-11z', '#24324f'),
    face: m => eyes(m, { y: 102, gap: 25 }) + E(124, 102, 17, 18, 'none', 'stroke="#ffc928" stroke-width="5"') + P('M138 114q10 10 8 24', 'none', 'stroke="#ffc928" stroke-width="3"') + cheeks('#f0786a', 122, 45) + E(100, 114, 9, 7, '#f0a07c') + P('M100 122c-10-8-30-4-40-14c-2 18 24 28 40 20c16 8 42-2 40-20c-10 10-30 6-40 14z', '#e8e8ee') + smile(136, 7),
    front: arm(-1, '#24324f') + arm(1, '#24324f') + E(136, 186, 11, 11, '#ffd43b', 'stroke-width="5"'),
  },
  idiot: {
    bg: '#ffd93b', skin: '#ffbf94',
    cloth: P('M10 148q40 12 90 12t90-12v80h-180z', '#ff5fa2') + P('M20 176q20-12 40 0t40 0t40 0t40 0', 'none', 'stroke="#fff" stroke-width="7"'),
    hat: `<g transform="rotate(-8 100 50)">${P('M50 74L60 14h80l10 60q-50 14-100 0z', '#26b8ff')}${P('M120 16h20l10 58l-22 5z', '#1a8fd0', NO)}${P('M50 74L60 14h80l10 60q-50 14-100 0z')}${P('M50 70q50 16 100 0', 'none', 'stroke-width="5"')}${P('M56 40c-34 20-30 70 0 80', 'none', 'stroke-width="5"')}</g>`,
    face: m => (m === 'awake' ? E(75, 104, 18, 17, '#fff') + E(82, 107, 7, 7, INK, NO) + E(126, 106, 13, 12, '#fff') + E(121, 102, 5.5, 5.5, INK, NO) : eyes(m)) + cheeks('#ff7a6b', 126, 43) + P('M80 122q20 10 42-2q0 22-20 22t-22-20z', '#7a1626') + P('M94 138q8 18 20 4q-2-8-10-7t-10 3z', '#ff7aa5', 'stroke-width="4"') + P('M90 126h9v8h-9z', '#fff', NO),
    front: arm(-1, '#ff5fa2') + arm(1, '#ff5fa2', 134, 150) + P('M46 86q-6-18-16-10t8 14', '#35c24a', 'stroke-width="4"'),
  },
  spellcaster: {
    bg: '#ff9ecb', ...robeHood('#2743c9', '#e8b48c'),
    back: P('M46 132c-20 22-26 48-28 70h164c-2-22-8-48-28-70z', '#1a2f96'),
    cloth: E(100, 106, 50, 38, '#e8b48c') + star(54, 176, 9, '#ffd43b') + star(146, 168, 8, '#ffd43b') + star(88, 188, 7, '#ffd43b'),
    hat: P('M44 72C64 40 78 12 88-14c24 22 48 50 68 86q-56-18-112 0z', '#2743c9') + star(94, 40, 10, '#ffd43b') + star(122, 54, 6, '#ffd43b') + P('M36 76q64-26 128 0v11q-64-24-128 0z', '#ffd43b'),
    face: m => eyes(m, { y: 104, gap: 23 }) + brows('#fff', 90) + cheeks('#f0786a', 122, 34) + P('M66 126q10 12 34 6q24 6 34-6q0 20-18 26l-16 26l-16-26q-18-6-18-26z', '#fff') + P('M89 124q11 9 22 0'),
    front: P('M170 186L182 92', 'none', 'stroke-width="15"') + P('M170 186L182 92', 'none', 'stroke="#a8622d" stroke-width="5"') + star(184, 78, 20, '#ffd43b') + E(174, 156, 13, 13, '#2743c9') + arm(-1, '#2743c9'),
  },
  hag: {
    bg: '#b6a0ff', skin: '#b9c98a',
    back: P('M48 72c-22 28-22 70-10 98l36-20zM152 72c22 28 22 70 10 98l-36-20z', '#dfe3ea'),
    cloth: P('M10 144q40 10 90 10t90-10v80h-180z', '#6b4a7d') + P('M56 176h22v20h-22z', '#ff9a3c', 'stroke-width="4"'),
    hat: P('M42 92C38 50 64 30 100 30s62 20 58 62q-26-34-58-34t-58 34z', '#e0523c') + E(76, 50, 4, 4, '#ffd43b', NO) + E(104, 43, 4, 4, '#ffd43b', NO) + E(130, 54, 4, 4, '#ffd43b', NO),
    face: m => (m === 'awake' ? E(75, 104, 15, 15, '#fff') + E(78, 105, 7, 7, INK, NO) + P('M112 106q12-10 24 0', 'none') : eyes(m)) + brows('#8d93a3', 87, 6) + P('M96 104c-4 14-2 24 12 24c6 0 8-6 2-8c-6-2-8-8-6-16z', '#9fb06c') + E(94, 122, 3, 3, INK, NO) + P('M78 134q22 14 44-2') + P('M100 139v10h9v-11z', '#fff', 'stroke-width="4"'),
    front: P('M176 196L170 84', 'none', 'stroke-width="15"') + P('M176 196L170 84', 'none', 'stroke="#a8622d" stroke-width="5"') + P('M156 88l28-2l12-44q-28 10-52 2z', '#ffc94a') + P('M164 80l-4-24M174 78l4-26', 'none', 'stroke-width="4"') + E(172, 154, 13, 12, '#b9c98a') + arm(-1, '#6b4a7d'),
  },
  lycan: {
    bg: '#7be0d6', skin: '#9a6236',
    back: P('M44 88l-22 10l16 8l-20 14l20 6l-16 16l24 4zM156 88l22 10l-16 8l20 14l-20 6l16 16l-24 4z', '#6f421f'),
    cloth: P('M10 154q40 10 90 10t90-10v80h-180z', '#4aa3ff') + P('M70 158v50M100 164v50M130 158v50', 'none', 'stroke="#fff" stroke-width="6"'),
    hat: P('M40 92L34 60l18 6l0-30l20 12l12-28l16 20l18-20l10 28l20-12l0 30l18-6l-6 32q-14-20-30-18l-10 8l-10-10l-10 12l-12-12l-10 10l-10-8q-16-2-28 18z', '#6f421f'),
    face: m => P('M48 116l12 10l4-8l10 12l8-10l18 6l18-6l8 10l10-12l4 8l12-10q2 34-22 40l-8-6l-10 12l-12-8l-12 8l-10-12l-8 6q-24-6-22-40z', '#6f421f') + eyes(m, { y: 102, gap: 24, rx: 12, ry: 14, iris: '#6f421f' }) + P('M62 86q12-3 20-9M138 86q-12-3-20-9', 'none', 'stroke-width="5"') + E(100, 114, 9, 7, '#7d4a24', NO) + P('M86 130q14 11 28 0', 'none', 'stroke-width="5"') + P('M154 60q10 14 0 18t0-18z', '#8fe6ff', 'stroke-width="4"'),
    front: E(64, 160, 14, 13, '#9a6236') + E(136, 160, 14, 13, '#9a6236'),
  },
  pacifist: {
    bg: '#ffb3a1', skin: '#e2a06e',
    back: P('M46 70c-16 34-14 72-4 104l30-20zM154 70c16 34 14 72 4 104l-30-20z', '#7d4a24'),
    cloth: P('M10 146q40 12 90 12t90-12v80h-180z', '#fff') + E(56, 184, 14, 14, '#ff7ab8', NO) + E(100, 194, 15, 15, '#3fd0c9', NO) + E(146, 180, 14, 14, '#ffc928', NO),
    hat: P('M42 88c-4-30 18-48 58-48s62 18 58 48q-24-22-58-22t-58 22z', '#7d4a24') + [[52, 66, '#ff5fa2'], [76, 50, '#fff'], [101, 45, '#ffc928'], [126, 51, '#c06bff'], [149, 67, '#ff5fa2']].map(([x, y, c]) => [0, 72, 144, 216, 288].map(a => E(+x + 8 * Math.cos(a * Math.PI / 180), +y + 8 * Math.sin(a * Math.PI / 180), 6, 6, String(c), 'stroke-width="3"')).join('') + E(+x, +y, 5, 5, '#ff9a3c', 'stroke-width="3"')).join(''),
    face: m => eyes(m, { y: 104, gap: 25 }) + cheeks('#f0786a', 122, 42) + smile(120, 11),
    front: arm(-1, '#fff') + P('M156 150l-8-34q10-6 14 4l4 16l6-18q12-2 10 10l-6 26q-4 14-14 12t-6-16z', '#e2a06e', 'stroke-width="5"') + E(100, 170, 13, 13, 'none', 'stroke-width="5"') + P('M100 157v26M100 170l-9 9M100 170l9 9', 'none', 'stroke-width="4"'),
  },
  minion: {
    bg: '#ff8a5c', skin: '#e9c09a',
    cloth: P('M10 142q40 12 90 12t90-12v88h-180z', '#5a3d5c') + P('M40 166l22 8l-10 14M150 164l-16 14l12 10', 'none', 'stroke-width="4"'),
    hat: P('M50 58l-6-50l40 34z', '#8b93a3') + P('M150 58l6-50l-40 34z', '#8b93a3') + P('M54 44l-2-20l16 14zM146 44l2-20l-16 14z', '#ffb5c5', NO) + P('M40 92C40 50 62 36 100 36s60 14 60 56l-14-20l-14 12l-14-16l-18 14l-18-14l-14 16l-14-12z', '#3b2b2b') + P('M42 62q58-32 116 0', 'none', 'stroke-width="10"') + P('M42 62q58-32 116 0', 'none', 'stroke="#e0263c" stroke-width="3"'),
    face: m => eyes(m, { y: 106, gap: 24, rx: 12, ry: 11, iris: '#c92a2a' }) + brows(INK, 90) + E(100, 118, 8, 6, '#d49a70', NO) + cheeks('#f0786a', 126, 41) + P('M78 128q22 16 44 0') + P('M108 135l5 11l6-14z', '#fff', 'stroke-width="4"'),
    front: E(72, 168, 14, 12, '#e9c09a') + E(126, 170, 14, 12, '#e9c09a') + P('M60 160l-4-8M70 156l0-9M80 158l5-8M116 160l-5-8M126 158l0-9M137 162l5-8', 'none', 'stroke-width="6"'),
  },
  sorceress: {
    bg: '#ff5f7e', ...robeHood('#a3123a', '#d9a7c7'),
    back: P('M44 90C20 60 26 26 48 6c2 26 18 40 40 46zM156 90c24-30 18-64-4-84c-2 26-18 40-40 46z', '#5c0a24'),
    hat: P('M46 96c0-36 22-56 54-56s54 20 54 56q-20-36-54-24q-34-12-54 24z', '#2b1430') + P('M100 48l10 14l-10 16l-10-16z', '#5ff06a', 'stroke-width="5"'),
    face: m => eyes(m, { y: 106, gap: 23, rx: 13, ry: 11, iris: '#35c24a' }) + brows(INK, 91) + P('M84 126q8-5 16 0q8-5 16 0q-4 13-16 13t-16-13z', '#e0263c', 'stroke-width="4"') + P('M84 126q16 5 32 0', 'none', 'stroke-width="3"'),
    front: P('M44 144q56 28 112 0l6 14q-62 30-124 0z', '#5c0a24') + E(172, 126, 17, 19, '#5ff06a') + P('M172 88c6 14 22 22 20 38q-2 16-20 16t-20-16c0-10 10-12 12-20q2 6 6 8q2-14 2-26z', '#5ff06a') + E(172, 128, 7, 8, '#eaffb0', NO) + E(166, 156, 14, 12, '#d9a7c7') + arm(-1, '#a3123a'),
  },
  cursed: {
    bg: '#9ad14b', skin: '#eab58a',
    back: P('M154 92l22 8l-16 10l20 12l-20 8l16 16l-24 4zM158 180c28 6 38-14 28-36c-6 8-14 8-20 4', '#74849c'),
    cloth: P('M100 20h100v200h-100l8-20l-8-20l8-20l-8-20l8-20l-8-20l8-20z', '#74849c', NO) + P('M10 150q40 12 90 12l6 20l-6 40h-90z', '#b5562e'),
    hat: P('M42 90C40 52 62 38 100 38l-4 14l8 12q-40-4-62 26z', '#7d4a24') + P('M156 88c14-28 16-56 10-78c-20 8-36 24-44 42l-20-12l-2 24q36-6 56 24z', '#74849c') + P('M152 66c5-13 6-24 5-33c-9 6-17 14-21 23z', '#d98a9c', NO),
    face: m => (m === 'awake' ? E(75, 104, 12, 14, INK, NO) + E(71, 99, 4.3, 4.5, '#fff', NO) + E(127, 104, 16, 14, '#fff') + E(126, 105, 10, 9, '#ffc400', NO) + E(126, 105, 5, 6, INK, NO) : eyes(m)) + P('M62 85q11-8 22-5', 'none', 'stroke-width="5"') + P('M138 87l-22 5', 'none', 'stroke-width="4"') + E(100, 116, 9, 7, INK, NO) + P('M80 129q20 11 42-1') + P('M110 130l5 13l7-15z', '#fff', 'stroke-width="4"'),
    front: arm(-1, '#b5562e') + arm(1, '#74849c') + P('M182 160l3 11l-9-6l-1 11l-8-9l-4 9l-3-12z', '#fff', 'stroke-width="4"'),
  },
  cultleader: {
    bg: '#ffd1f0', ...robeHood('#0f9b8e', '#c98a5e'),
    back: P('M60 60C64 22 82 2 100-14c18 16 36 36 40 74z', '#0f9b8e'),
    hat: P('M100 22l11 16l-11 16l-11-16z', '#ffd43b', 'stroke-width="5"') + P('M48 92q52-54 104 0', 'none', 'stroke="#ffd43b" stroke-width="6"'),
    face: m => eyes(m, { y: 104, gap: 23, rx: 15, ry: 15, iris: '#ff4db8' }) + P('M60 84q14-8 26-1M114 83q12-7 26 1', 'none', 'stroke-width="5"') + P('M82 126q18 6 36 0q-2 15-18 15t-18-15z', '#7a1626', 'stroke-width="5"'),
    front: P('M118 146l38-10l14 44l-38 12z', '#fff') + P('M126 156l22-6M129 166l22-6M132 176l14-4', 'none', 'stroke-width="4"') + E(164, 170, 14, 13, '#0f9b8e') + arm(-1, '#0f9b8e', 134, 150),
  },
  tanner: {
    bg: '#c9b18f', skin: '#d6a27c',
    cloth: P('M10 146q40 12 90 12t90-12v80h-180z', '#7a5230') + P('M54 166h26v24h-26z', '#c08040', 'stroke-width="4"') + P('M118 176h24v22h-24z', '#5a7d8c', 'stroke-width="4"') + P('M100 158v50', 'none', 'stroke-width="4"'),
    hat: P('M42 80C38 44 66 30 104 30c36 0 56 18 54 48q-58-14-116 2z', '#5f6b57') + P('M34 82q50-22 124-6l14 14q-70-18-134 6z', '#4a5444'),
    face: m => (m === 'awake' ? [76, 124].map(x => E(x, 108, 15, 15, '#fff') + E(x, 113, 7, 7, INK, NO) + P(`M${x - 15} 105h30`)).join('') + P('M66 126q10 5 20 0M114 126q10 5 20 0', 'none', 'stroke-width="3"') : eyes(m)) + P('M62 91q12-2 20-9M138 91q-12-2-20-9', 'none', 'stroke-width="5"') + E(100, 120, 9, 7, '#bd7f58') + P('M88 140q12-8 24 0') + P('M134 122q8 12 0 15t0-15z', '#8fe6ff', 'stroke-width="3.5"'),
    front: arm(-1, '#d6a27c', 152, 10) + arm(1, '#d6a27c', 152, 10),
  },
};

/** A hooded figure for players whose card is not known yet. */
const mystery = (color: string): Look => ({
  bg: color, skin: color, cloth: E(100, 104, 48, 40, '#2b1f3a'),
  back: P('M66 60C74 24 100 10 134 14c-12 10-12 26-6 46z', color),
  hat: '', face: m => m === 'awake' ? E(80, 104, 9, 12, '#fff', NO) + E(120, 104, 9, 12, '#fff', NO) : P('M70 104q10 9 20 0M110 104q10 9 20 0', 'none', 'stroke="#fff"'),
  front: arm(-1, color) + arm(1, color),
});

export function draw(role: RoleId | null, mood: Mood = 'awake', color = '#8b3fe8'): string {
  const r = role ? LOOKS[role] : mystery(color), s = r.scale || 1;
  const wrap = (g: string) => `<svg viewBox="-14 -16 232 236" aria-hidden="true"><g transform="translate(${100 - 100 * s * SLIM} ${206 - 206 * s * 1.03}) scale(${s * SLIM} ${s * 1.03})" stroke="${INK}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">${g}</g></svg>`;
  if (mood === 'ghost') {
    return wrap(`<g class="float">${P('M100 40c40 0 57 25 60 60l6 92q-12 14-23 0q-12 14-22 0q-10 14-21 0q-11 14-21 0q-10 14-22 0q-11 14-23 0l6-92c3-35 20-60 60-60z', '#f4f7ff')}${E(76, 106, 8, 10, INK, NO)}${E(124, 106, 8, 10, INK, NO)}${cheeks('#b9c8ff', 124, 40)}${E(100, 128, 7, 9, INK, NO)}${r.hat}</g>`);
  }
  return wrap(E(100, 206, 66, 9, 'rgba(26,16,34,.28)', NO) + (r.back ?? '') + E(72, 199, 20, 11, INK, NO) + E(128, 199, 20, 11, INK, NO)
    + P(body(), r.skin) + `<g clip-path="url(#mk-body)">${r.cloth ?? ''}<path fill-rule="evenodd" ${NO} fill="${INK}" opacity=".17" d="M-20-20H220V240H-20Z${body(-14, -8)}"/></g>`
    + P('M52 94q4-14 10-22', 'none', 'stroke="#fff" stroke-width="7" opacity=".5"') + P(body()) + r.face(mood) + r.hat + (r.front ?? ''));
}

export const DEFS = `<defs><clipPath id="mk-body"><path d="${body()}"/></clipPath></defs>`;
