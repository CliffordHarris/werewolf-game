// Small synthesized sounds, so there are no audio files to load.
let ctx: AudioContext | undefined;
let on = localStorage.getItem('mk-sound') !== 'off';
export const soundOn = () => on;
export function setSound(v: boolean) { on = v; try { localStorage.setItem('mk-sound', v ? 'on' : 'off'); } catch { /* private mode */ } }

function tone(type: OscillatorType, points: [number, number][], vol: number, vibrato = 0, delay = 0) {
  ctx ??= new AudioContext();
  void ctx.resume();
  const t = ctx.currentTime + delay, end = points.at(-1)![0], o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(points[0][1], t);
  points.slice(1).forEach(([at, f]) => o.frequency.exponentialRampToValueAtTime(f, t + at));
  if (vibrato) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.5; lg.gain.value = vibrato; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + end); }
  g.gain.setValueAtTime(.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + Math.min(.12, end / 4));
  g.gain.exponentialRampToValueAtTime(.0001, t + end);
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + end + .05);
}
const SOUNDS = {
  howl: () => { tone('triangle', [[0, 220], [.5, 520], [1.5, 560], [2.6, 240]], .22, 9); tone('sine', [[0, 180], [.7, 390], [1.7, 420], [2.8, 200]], .12, 7, .35); },
  rooster: () => { ([[0, .16, 620], [.2, .16, 780], [.4, .2, 700], [.64, .75, 980]] as const).forEach(([d, len, f]) => tone('sawtooth', [[0, f * .8], [len * .3, f], [len, f * .7]], .07, 14, d)); },
  bell: () => { [523, 1046, 1570, 2200].forEach((f, i) => tone('sine', [[0, f], [1.8 - i * .3, f]], .16 / (i + 1))); },
  cheer: () => { [392, 494, 587, 784].forEach((f, i) => tone('triangle', [[0, f], [.5, f]], .14, 0, i * .13)); },
};
export function sound(name: keyof typeof SOUNDS) { if (on) try { SOUNDS[name](); } catch { /* audio is a bonus */ } }
