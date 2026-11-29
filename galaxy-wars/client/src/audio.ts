// Procedural audio: every sound effect and the music are synthesized with Web Audio — no files.
import { settings } from './settings';
import { on } from './state';

type Sfx =
  | 'laser1' | 'laser2' | 'laser3' | 'npcLaser' | 'hit' | 'shieldHit' | 'crit' | 'hurt'
  | 'rocket' | 'boom' | 'bigBoom' | 'pickup' | 'coin' | 'tap' | 'levelUp' | 'streak'
  | 'error' | 'boost' | 'jump' | 'lock' | 'mission'
  | 'gatling' | 'rail' | 'beam' | 'launch' | 'flare' | 'shieldUp' | 'repair' | 'toggleOn' | 'toggleOff' | 'pd' | 'cloak';

let ctx: AudioContext | null = null;
let master: GainNode, sfxBus: GainNode, musicBus: GainNode, comp: DynamicsCompressorNode;
let noise: AudioBuffer;
const lastPlayed = new Map<string, number>();

function init() {
  if (ctx) return;
  const AC = window.AudioContext || (window as any).webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  master = ctx.createGain();
  master.gain.value = 0.9;
  sfxBus = ctx.createGain();
  musicBus = ctx.createGain();
  sfxBus.connect(comp);
  musicBus.connect(comp);
  comp.connect(master).connect(ctx.destination);
  applyVolumes();
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  music.start();
}

function applyVolumes() {
  if (!ctx) return;
  sfxBus.gain.setTargetAtTime(settings.sfx * 0.7, ctx.currentTime, 0.05);
  musicBus.gain.setTargetAtTime(settings.music * 0.35, ctx.currentTime, 0.2);
}
on('settings', applyVolumes);

/** Browsers require a user gesture before audio can start. */
export function unlockAudio() {
  init();
  if (ctx?.state === 'suspended') ctx.resume();
}
['pointerdown', 'keydown', 'touchend'].forEach((ev) => window.addEventListener(ev, unlockAudio, { passive: true }));
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend();
  else ctx.resume();
});

// ---------------------------------------------------------------- building blocks

function env(g: GainNode, t: number, a: number, peak: number, d: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}

function tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, when = 0, dest: AudioNode = sfxBus) {
  const t = ctx!.currentTime + when;
  const o = ctx!.createOscillator();
  const g = ctx!.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  env(g, t, 0.005, vol, dur);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noiseBurst(dur: number, vol: number, filter: BiquadFilterType, f0: number, f1: number, when = 0, q = 1) {
  const t = ctx!.currentTime + when;
  const src = ctx!.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const bq = ctx!.createBiquadFilter();
  bq.type = filter;
  bq.Q.value = q;
  bq.frequency.setValueAtTime(f0, t);
  bq.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  const g = ctx!.createGain();
  env(g, t, 0.01, vol, dur);
  src.connect(bq).connect(g).connect(sfxBus);
  src.start(t, Math.random());
  src.stop(t + dur + 0.05);
}

// ---------------------------------------------------------------- heavier layers for explosions

let shaper: WaveShaperNode | null = null;
/** Soft-clip distortion bus: adds grit and perceived loudness to explosions. */
function grit(): AudioNode {
  if (!shaper) {
    shaper = ctx!.createWaveShaper();
    const n = 1024;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * 3.2);
    }
    shaper.curve = curve;
    shaper.oversample = '2x';
    shaper.connect(sfxBus);
  }
  return shaper;
}

/** Sub-bass "thump": pitch-dropping sine through distortion — the punch of an explosion. */
function thump(f0: number, f1: number, dur: number, vol: number, when = 0) {
  const t = ctx!.currentTime + when;
  const o = ctx!.createOscillator();
  const g = ctx!.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.7);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(vol * 0.5, t + dur * 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(grit());
  o.start(t);
  o.stop(t + dur + 0.05);
}

/** Rumbling debris tail: lowpassed noise with a slowly closing filter, through distortion. */
function rumble(dur: number, vol: number, f0: number, when = 0) {
  const t = ctx!.currentTime + when;
  const src = ctx!.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const lp = ctx!.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 0.7;
  lp.frequency.setValueAtTime(f0, t);
  lp.frequency.exponentialRampToValueAtTime(60, t + dur);
  const g = ctx!.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(lp).connect(g).connect(grit());
  src.start(t, Math.random());
  src.stop(t + dur + 0.05);
}

const THROTTLE: Partial<Record<Sfx, number>> = { gatling: 40, rail: 60, beam: 80, launch: 60,  hit: 40, shieldHit: 60, npcLaser: 50, laser1: 30, laser2: 30, laser3: 30, coin: 40, pickup: 80, tap: 30 };

export function sfx(name: Sfx, vol = 1) {
  if (!ctx || ctx.state !== 'running' || settings.sfx <= 0) return;
  const now = performance.now();
  const gap = THROTTLE[name] ?? 0;
  if (gap && now - (lastPlayed.get(name) ?? 0) < gap) return;
  lastPlayed.set(name, now);
  const v = vol;
  switch (name) {
    case 'laser1':
      tone('square', 1400, 260, 0.12, 0.09 * v);
      tone('sine', 2200, 600, 0.08, 0.05 * v);
      break;
    case 'laser2':
      tone('sawtooth', 1100, 180, 0.14, 0.08 * v);
      tone('square', 1650, 400, 0.1, 0.05 * v);
      break;
    case 'laser3':
      tone('sawtooth', 900, 120, 0.18, 0.08 * v);
      tone('sine', 2600, 900, 0.16, 0.07 * v);
      break;
    case 'npcLaser':
      tone('sawtooth', 520, 140, 0.14, 0.05 * v);
      break;
    case 'hit':
      noiseBurst(0.07, 0.12 * v, 'bandpass', 2400, 900, 0, 2);
      break;
    case 'shieldHit':
      tone('sine', 1300, 900, 0.12, 0.05 * v);
      noiseBurst(0.05, 0.05 * v, 'highpass', 4000, 3000);
      break;
    case 'crit':
      noiseBurst(0.09, 0.16 * v, 'bandpass', 3200, 1200, 0, 2);
      tone('triangle', 1800, 2600, 0.12, 0.08 * v);
      break;
    case 'hurt':
      noiseBurst(0.12, 0.16 * v, 'lowpass', 1600, 300);
      tone('square', 180, 90, 0.1, 0.05 * v);
      break;
    case 'rocket':
      noiseBurst(0.4, 0.12 * v, 'bandpass', 500, 2400, 0, 1.5);
      tone('sawtooth', 120, 260, 0.35, 0.04 * v);
      break;
    case 'boom':
      // crack transient + sub thump + debris rumble
      noiseBurst(0.06, 0.35 * v, 'highpass', 2500, 1200);
      thump(140, 38, 0.55, 0.55 * v);
      rumble(0.9, 0.42 * v, 1600);
      break;
    case 'bigBoom':
      noiseBurst(0.08, 0.45 * v, 'highpass', 2200, 900);
      thump(110, 26, 1.1, 0.75 * v);
      thump(55, 24, 1.4, 0.45 * v, 0.03);
      rumble(1.8, 0.55 * v, 1400);
      rumble(1.2, 0.25 * v, 500, 0.25);
      break;
    case 'pickup': {
      // energy cell absorbed: rising filtered sweep + low hum, no bright plinks
      const t = ctx!.currentTime;
      const o = ctx!.createOscillator();
      const bp = ctx!.createBiquadFilter();
      const g = ctx!.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(140, t);
      o.frequency.exponentialRampToValueAtTime(520, t + 0.32);
      bp.type = 'bandpass';
      bp.Q.value = 6;
      bp.frequency.setValueAtTime(400, t);
      bp.frequency.exponentialRampToValueAtTime(2400, t + 0.32);
      env(g, t, 0.02, 0.16 * v, 0.38);
      o.connect(bp).connect(g).connect(sfxBus);
      o.start(t);
      o.stop(t + 0.45);
      tone('sine', 90, 180, 0.35, 0.12 * v);
      noiseBurst(0.3, 0.05 * v, 'bandpass', 1500, 5000, 0.05, 4);
      break;
    }
    case 'coin':
      // soft energy tick as loot streams into the ship
      tone('sine', 420, 760, 0.07, 0.05 * v);
      noiseBurst(0.04, 0.025 * v, 'bandpass', 2600, 3200, 0, 6);
      break;
    case 'tap':
      tone('sine', 900, 600, 0.04, 0.04 * v);
      break;
    case 'lock':
      tone('square', 1200, 1200, 0.04, 0.035 * v);
      tone('square', 1600, 1600, 0.05, 0.035 * v, 0.05);
      break;
    case 'levelUp':
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, 0.35, 0.1 * v, i * 0.09));
      [262, 392].forEach((f) => tone('sawtooth', f, f, 0.9, 0.04 * v, 0.36));
      break;
    case 'streak':
      [660, 880, 1320].forEach((f, i) => tone('square', f, f, 0.09, 0.05 * v, i * 0.06));
      break;
    case 'mission':
      [784, 988, 1175, 1568].forEach((f, i) => tone('triangle', f, f, 0.2, 0.08 * v, i * 0.07));
      break;
    case 'gatling':
      for (let i = 0; i < 5; i++) noiseBurst(0.035, 0.09 * v, 'bandpass', 1800, 900, i * 0.045, 3);
      break;
    case 'rail':
      tone('sawtooth', 2400, 200, 0.22, 0.08 * v);
      noiseBurst(0.18, 0.1 * v, 'highpass', 5000, 2000);
      break;
    case 'beam':
      tone('sine', 520, 480, 0.5, 0.05 * v);
      tone('sawtooth', 1040, 960, 0.5, 0.02 * v);
      break;
    case 'launch':
      noiseBurst(0.35, 0.14 * v, 'bandpass', 700, 2600, 0, 1.5);
      tone('square', 180, 420, 0.25, 0.04 * v);
      break;
    case 'flare':
      for (let i = 0; i < 4; i++) noiseBurst(0.12, 0.08 * v, 'highpass', 3500, 6000, i * 0.06);
      break;
    case 'shieldUp':
      tone('sine', 400, 1400, 0.4, 0.09 * v);
      tone('triangle', 800, 2000, 0.35, 0.05 * v, 0.05);
      break;
    case 'repair':
      [523, 659, 784].forEach((f, i) => tone('sine', f, f * 1.02, 0.3, 0.06 * v, i * 0.08));
      break;
    case 'pd':
      // point-defense burst + small interception pop
      for (let i = 0; i < 3; i++) noiseBurst(0.03, 0.08 * v, 'bandpass', 3200, 1800, i * 0.035, 4);
      thump(220, 70, 0.18, 0.18 * v, 0.1);
      break;
    case 'cloak':
      tone('sine', 900, 120, 0.6, 0.08 * v);
      noiseBurst(0.6, 0.05 * v, 'bandpass', 4000, 300, 0, 3);
      break;
    case 'toggleOn':
      tone('square', 660, 990, 0.08, 0.05 * v);
      break;
    case 'toggleOff':
      tone('square', 880, 440, 0.08, 0.04 * v);
      break;
    case 'error':
      tone('square', 160, 120, 0.15, 0.06 * v);
      break;
    case 'boost':
      noiseBurst(0.6, 0.12 * v, 'bandpass', 300, 3000, 0, 2);
      tone('sawtooth', 80, 220, 0.5, 0.04 * v);
      break;
    case 'jump':
      tone('sine', 200, 2400, 0.9, 0.12 * v);
      noiseBurst(0.9, 0.1 * v, 'bandpass', 400, 6000, 0, 3);
      break;
  }
}

// ---------------------------------------------------------------- generative music

const CHORDS_CALM = [
  [57, 60, 64, 69], // Am
  [53, 57, 60, 65], // F
  [48, 52, 55, 60], // C
  [55, 59, 62, 67], // G
];
const CHORDS_DARK = [
  [50, 53, 57, 62], // Dm
  [46, 50, 53, 58], // Bb
  [45, 49, 52, 57], // A
  [50, 53, 57, 62],
];
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export const music = {
  intensity: 0,
  dark: false,
  started: false,
  bar: 0,
  next: 0,
  timer: 0,
  combatBus: null as GainNode | null,
  padBus: null as GainNode | null,
  start() {
    if (this.started || !ctx) return;
    this.started = true;
    this.padBus = ctx.createGain();
    this.padBus.gain.value = 0.9;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1400;
    this.padBus.connect(lp).connect(musicBus);
    this.combatBus = ctx.createGain();
    this.combatBus.gain.value = 0;
    this.combatBus.connect(musicBus);
    this.next = ctx.currentTime + 0.2;
    this.timer = window.setInterval(() => this.schedule(), 200);
  },
  setState(intensity: number, dark: boolean) {
    this.dark = dark;
    this.intensity += (intensity - this.intensity) * 0.15;
    if (this.combatBus && ctx) this.combatBus.gain.setTargetAtTime(this.intensity * 0.8, ctx.currentTime, 0.6);
  },
  schedule() {
    if (!ctx || ctx.state !== 'running') return;
    const barLen = this.dark ? 3.2 : 4;
    while (this.next < ctx.currentTime + 0.6) {
      const chords = this.dark ? CHORDS_DARK : CHORDS_CALM;
      const chord = chords[this.bar % chords.length];
      this.pad(chord, this.next, barLen);
      this.combat(chord, this.next, barLen);
      this.next += barLen;
      this.bar++;
    }
  },
  pad(chord: number[], t: number, len: number) {
    for (const n of chord.slice(0, 3)) {
      for (const det of [-6, 6]) {
        const o = ctx!.createOscillator();
        const g = ctx!.createGain();
        o.type = 'sawtooth';
        o.frequency.value = midi(n - 12);
        o.detune.value = det;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.03, t + len * 0.35);
        g.gain.linearRampToValueAtTime(0.0001, t + len + 0.6);
        o.connect(g).connect(this.padBus!);
        o.start(t);
        o.stop(t + len + 0.7);
      }
    }
    // soft bell on the downbeat
    const o = ctx!.createOscillator();
    const g = ctx!.createGain();
    o.type = 'sine';
    o.frequency.value = midi(chord[3] + 12);
    env(g, t, 0.01, 0.025, 2.2);
    o.connect(g).connect(this.padBus!);
    o.start(t);
    o.stop(t + 2.4);
  },
  combat(chord: number[], t: number, len: number) {
    if (this.intensity < 0.05) return;
    const steps = 16;
    const step = len / steps;
    for (let i = 0; i < steps; i++) {
      const st = t + i * step;
      // arpeggio pluck
      const n = chord[[0, 1, 2, 3, 2, 1][i % 6]] + 12;
      const o = ctx!.createOscillator();
      const g = ctx!.createGain();
      o.type = 'triangle';
      o.frequency.value = midi(n);
      env(g, st, 0.004, 0.05, step * 0.9);
      o.connect(g).connect(this.combatBus!);
      o.start(st);
      o.stop(st + step + 0.05);
      // bass pulse on 8ths
      if (i % 2 === 0) {
        const b = ctx!.createOscillator();
        const bg = ctx!.createGain();
        b.type = 'square';
        b.frequency.value = midi(chord[0] - 24);
        env(bg, st, 0.004, 0.06, step * 1.4);
        const lp = ctx!.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 500;
        b.connect(lp).connect(bg).connect(this.combatBus!);
        b.start(st);
        b.stop(st + step * 2);
      }
      // kick on beats
      if (i % 4 === 0) {
        const k = ctx!.createOscillator();
        const kg = ctx!.createGain();
        k.frequency.setValueAtTime(150, st);
        k.frequency.exponentialRampToValueAtTime(40, st + 0.15);
        env(kg, st, 0.002, 0.25, 0.18);
        k.connect(kg).connect(this.combatBus!);
        k.start(st);
        k.stop(st + 0.25);
      }
    }
  },
};
