/**
 * Original synthesized sound design (Web Audio) — no third-party assets.
 */
export type SoundName =
  | 'move' | 'capture' | 'castle' | 'check' | 'promote' | 'start' | 'win' | 'lose' | 'draw'
  | 'tick' | 'illegal' | 'select' | 'levelup' | 'achievement' | 'click' | 'xp';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = true;
let volume = 0.7;

export function configureSound(opts: { enabled: boolean; volume?: number }): void {
  enabled = opts.enabled;
  if (opts.volume !== undefined) volume = opts.volume;
  if (master) master.gain.value = volume;
}

function audio(): { ctx: AudioContext; out: GainNode } | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return { ctx, out: master! };
}

function tone(freq: number, start: number, dur: number, opts: { type?: OscillatorType; gain?: number; slideTo?: number } = {}) {
  const a = audio();
  if (!a) return;
  const t0 = a.ctx.currentTime + start;
  const osc = a.ctx.createOscillator();
  const g = a.ctx.createGain();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (opts.slideTo) osc.frequency.exponentialRampToValueAtTime(opts.slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.3, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(a.out);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

/** Short filtered noise burst: the "wood" of a piece landing. */
function knock(start: number, opts: { freq?: number; gain?: number; dur?: number } = {}) {
  const a = audio();
  if (!a) return;
  const dur = opts.dur ?? 0.07;
  const t0 = a.ctx.currentTime + start;
  const len = Math.floor(a.ctx.sampleRate * dur);
  const buf = a.ctx.createBuffer(1, len, a.ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = a.ctx.createBufferSource();
  src.buffer = buf;
  const filter = a.ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = opts.freq ?? 1400;
  filter.Q.value = 1.2;
  const g = a.ctx.createGain();
  g.gain.value = opts.gain ?? 0.9;
  src.connect(filter).connect(g).connect(a.out);
  src.start(t0);
  tone((opts.freq ?? 1400) / 8, start, dur * 1.4, { gain: (opts.gain ?? 0.9) * 0.35 });
}

const arpeggio = (notes: number[], step: number, dur: number, type: OscillatorType = 'triangle', gain = 0.22) =>
  notes.forEach((f, i) => tone(f, i * step, dur, { type, gain }));

export function play(name: SoundName): void {
  if (!enabled) return;
  switch (name) {
    case 'move': return knock(0, { freq: 1300, gain: 0.8 });
    case 'capture': knock(0, { freq: 900, gain: 1 }); return knock(0.035, { freq: 2200, gain: 0.5, dur: 0.05 });
    case 'castle': knock(0, { freq: 1300, gain: 0.7 }); return knock(0.11, { freq: 1100, gain: 0.7 });
    case 'check': knock(0, { freq: 1200, gain: 0.7 }); tone(880, 0.02, 0.18, { type: 'triangle', gain: 0.18 }); return tone(1175, 0.1, 0.22, { type: 'triangle', gain: 0.16 });
    case 'promote': knock(0, { freq: 1300, gain: 0.6 }); return arpeggio([523, 659, 784, 1047], 0.06, 0.25);
    case 'start': return arpeggio([392, 523, 659], 0.09, 0.3, 'sine', 0.18);
    case 'win': return arpeggio([523, 659, 784, 1047, 1319, 1568], 0.085, 0.45, 'triangle', 0.2);
    case 'lose': return arpeggio([440, 392, 330, 262], 0.16, 0.5, 'sine', 0.18);
    case 'draw': return arpeggio([440, 554, 440], 0.14, 0.4, 'sine', 0.16);
    case 'tick': return tone(1600, 0, 0.04, { type: 'square', gain: 0.05 });
    case 'illegal': return tone(180, 0, 0.12, { type: 'sawtooth', gain: 0.06, slideTo: 140 });
    case 'select': return tone(900, 0, 0.04, { type: 'sine', gain: 0.05 });
    case 'click': return tone(660, 0, 0.05, { type: 'sine', gain: 0.07 });
    case 'xp': return tone(1200 + Math.random() * 400, 0, 0.05, { type: 'sine', gain: 0.05 });
    case 'levelup': return arpeggio([523, 784, 1047, 1568, 2093], 0.07, 0.5, 'triangle', 0.2);
    case 'achievement': tone(1568, 0, 0.35, { type: 'sine', gain: 0.15 }); return tone(2093, 0.12, 0.5, { type: 'sine', gain: 0.15 });
  }
}

export function haptic(pattern: number | number[]): void {
  if (enabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.(pattern);
}
