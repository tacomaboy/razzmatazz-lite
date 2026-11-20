/**
 * Sound: every effect is synthesized with the Web Audio API (oscillators, filtered noise,
 * envelopes), so the game ships no audio files. Game code calls `sfx(name, opts)` and never
 * touches the audio graph; the call is a no-op until the browser has allowed audio (the
 * first key or click) and in the headless tools.
 *
 * One-shots are built from two bricks, a swept oscillator and a swept band of noise, mixed
 * per effect in RECIPES. Positional effects are panned across the camera's right vector and
 * fade with distance from the pilot. Three things run continuously: the pilot's engine,
 * a bed of ambience for wherever the pilot is, and (through `sound.update`) the odd
 * background event in a port.
 */

/** Every one-shot effect the game can ask for. */
export type SfxName =
  // flight and combat (pass the source's x, y so it is panned and fades with distance)
  | 'laser' | 'cannon' | 'missile' | 'shieldHit' | 'hullHit' | 'explode' | 'rockHit' | 'rockBreak' | 'pickup' | 'mine'
  // the pilot's own ship (not positional)
  | 'lockTick' | 'lockOn' | 'lockLost' | 'boost' | 'shieldDown' | 'shieldUp' | 'hullAlarm'
  | 'warpCharge' | 'warpJump' | 'warpArrive' | 'warpFail' | 'gateJump'
  | 'dockStart' | 'dockClamp' | 'launch' | 'reentry' | 'boardCut' | 'castOff'
  // story, contracts and money
  | 'comm' | 'objective' | 'missionAccept' | 'missionDone' | 'missionFail' | 'credits' | 'scan' | 'distress'
  // interface
  | 'uiMove' | 'uiSelect' | 'uiBack' | 'uiError' | 'uiTab' | 'buy' | 'sell' | 'repair' | 'refuel' | 'door' | 'mapOpen' | 'journalOpen'
  // aboard a boarded ship
  | 'bGun' | 'bGunEnemy' | 'bHurt' | 'bKill' | 'bDoor' | 'hackKey' | 'hackFail' | 'hackOk' | 'bAlarm' | 'bLoot' | 'bMedkit' | 'bBreak' | 'bCountdown';

export interface SfxOpts {
  /** Where it happens in the sector (world units). Leave out for sounds in the pilot's own ship or the interface. */
  x?: number;
  y?: number;
  /** How big the thing is: hull length for explosions and guns, rock radius for rocks. */
  size?: number;
  /** Pitch multiplier (1 = as designed). */
  pitch?: number;
  /** Loudness multiplier (1 = as designed). */
  gain?: number;
}

export type Ambience = 'none' | 'space' | 'port' | 'bar' | 'ship';

type Wave = OscillatorType;
/** What a recipe gets: the audio context, where to send its sound, when it starts, and the caller's options. */
interface Voice { ac: AudioContext; out: AudioNode; t: number; p: number; size: number; noise: AudioBuffer }

/** A swept oscillator with an attack and an exponential tail. */
function tone(v: Voice, wave: Wave, f0: number, f1: number, dur: number, gain: number, at = 0, attack = 0.004): void {
  const { ac } = v, t = v.t + at;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = wave;
  o.frequency.setValueAtTime(Math.max(20, f0 * v.p), t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * v.p), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(v.out);
  o.start(t);
  o.stop(t + dur + 0.03);
}

/** A band of noise whose filter sweeps from f0 to f1. */
function hiss(v: Voice, kind: BiquadFilterType, f0: number, f1: number, dur: number, gain: number, at = 0, q = 0.9, attack = 0.004): void {
  const { ac } = v, t = v.t + at;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = v.noise;
  f.type = kind;
  f.Q.value = q;
  f.frequency.setValueAtTime(Math.max(30, f0), t);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(v.out);
  s.start(t, Math.random() * 1.5);
  s.stop(t + dur + 0.03);
}

/** A run of notes (an arpeggio, a chirp, a siren). */
function notes(v: Voice, wave: Wave, freqs: number[], step: number, len: number, gain: number, at = 0): void {
  freqs.forEach((f, i) => tone(v, wave, f, f, len, gain, at + i * step));
}

const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);

const RECIPES: Record<SfxName, (v: Voice) => void> = {
  // ---- flight and combat ----
  laser: (v) => {
    // Small guns sing, big ones bark.
    const k = clamp(1.25 - v.size / 420, 0.45, 1.25) * (0.94 + Math.random() * 0.12);
    tone(v, 'square', 1500 * k, 260 * k, 0.13, 0.11);
    tone(v, 'sawtooth', 2200 * k, 500 * k, 0.07, 0.06);
    hiss(v, 'highpass', 3000, 1500, 0.04, 0.05);
  },
  cannon: (v) => {
    const k = clamp(1.2 - v.size / 900, 0.5, 1.1) * (0.93 + Math.random() * 0.14);
    tone(v, 'sawtooth', 520 * k, 70 * k, 0.24, 0.16);
    tone(v, 'sine', 140 * k, 45 * k, 0.2, 0.2);
    hiss(v, 'lowpass', 1600, 200, 0.2, 0.18);
  },
  missile: (v) => {
    hiss(v, 'bandpass', 350, 2600, 0.55, 0.42, 0, 1.4, 0.03);
    tone(v, 'sawtooth', 190, 80, 0.45, 0.16);
    tone(v, 'sine', 900, 1500, 0.08, 0.06);
  },
  shieldHit: (v) => {
    const k = 0.9 + Math.random() * 0.25;
    tone(v, 'sine', 1250 * k, 900 * k, 0.16, 0.1);
    tone(v, 'sine', 1880 * k, 1500 * k, 0.12, 0.07);
    hiss(v, 'highpass', 4200, 2600, 0.06, 0.06);
  },
  hullHit: (v) => {
    hiss(v, 'lowpass', 1100, 140, 0.15, 0.24);
    tone(v, 'sine', 150, 55, 0.14, 0.22);
    tone(v, 'square', 320 + Math.random() * 120, 120, 0.05, 0.05);
  },
  explode: (v) => {
    // Longer, lower and louder the bigger the hull; a tail of crackle for the big ones.
    const s = clamp(v.size / 220, 0.25, 3), dur = clamp(0.45 + s * 0.55, 0.45, 2.4);
    hiss(v, 'lowpass', 2200 / (0.6 + s * 0.4), 60, dur, 0.5, 0, 0.7, 0.008);
    tone(v, 'sine', 120 / (0.7 + s * 0.3), 28, Math.min(1.2, dur * 0.7), 0.5);
    hiss(v, 'bandpass', 900, 300, dur * 0.5, 0.2, 0.03, 0.6);
    const pops = Math.round(2 + s * 4);
    for (let i = 0; i < pops; i++) hiss(v, 'bandpass', 600 + Math.random() * 2400, 300, 0.06 + Math.random() * 0.08, 0.14 * Math.random() + 0.04, 0.08 + Math.random() * dur * 0.8, 2);
  },
  rockHit: (v) => { hiss(v, 'bandpass', 1900, 1200, 0.06, 0.26, 0, 2.2); tone(v, 'triangle', 320, 190, 0.05, 0.1); },
  rockBreak: (v) => {
    const s = clamp(v.size / 40, 0.4, 2.5);
    hiss(v, 'lowpass', 1500 / s, 150, 0.3 + s * 0.15, 0.3);
    tone(v, 'sine', 95 / Math.sqrt(s), 40, 0.3, 0.25);
    for (let i = 0; i < 4; i++) hiss(v, 'bandpass', 1200 + Math.random() * 2000, 800, 0.05, 0.1, 0.04 + Math.random() * 0.3, 3);
  },
  pickup: (v) => notes(v, 'sine', [880, 1320], 0.06, 0.12, 0.12),
  mine: (v) => { hiss(v, 'bandpass', 2600, 1800, 0.05, 0.1, 0, 4); tone(v, 'triangle', 660, 520, 0.05, 0.05); },

  // ---- the pilot's own ship ----
  lockTick: (v) => tone(v, 'square', 1250, 1250, 0.03, 0.05),
  lockOn: (v) => { notes(v, 'square', [1650, 1650, 1650], 0.07, 0.04, 0.07); tone(v, 'square', 1650, 1650, 0.28, 0.06, 0.22); },
  lockLost: (v) => tone(v, 'triangle', 640, 300, 0.18, 0.09),
  boost: (v) => { hiss(v, 'bandpass', 280, 1700, 0.55, 0.38, 0, 1.2, 0.04); tone(v, 'sawtooth', 70, 170, 0.5, 0.16, 0, 0.05); },
  shieldDown: (v) => { tone(v, 'sawtooth', 820, 90, 0.55, 0.14); hiss(v, 'highpass', 5000, 800, 0.4, 0.08); notes(v, 'square', [440, 330], 0.14, 0.12, 0.07, 0.3); },
  shieldUp: (v) => { tone(v, 'sine', 300, 1250, 0.4, 0.1, 0, 0.05); tone(v, 'sine', 600, 2500, 0.4, 0.04, 0.02, 0.05); },
  hullAlarm: (v) => notes(v, 'square', [880, 660, 880, 660], 0.13, 0.11, 0.1),
  warpCharge: (v) => {
    const dur = 2.8;
    tone(v, 'sine', 70, 620, dur, 0.16, 0, dur * 0.8);
    tone(v, 'sawtooth', 35, 310, dur, 0.06, 0, dur * 0.85);
    hiss(v, 'bandpass', 300, 5200, dur, 0.1, 0, 3, dur * 0.85);
  },
  warpJump: (v) => {
    hiss(v, 'lowpass', 9000, 70, 1.1, 0.36, 0, 0.8, 0.01);
    tone(v, 'sine', 90, 26, 1.0, 0.36);
    tone(v, 'sawtooth', 1400, 60, 0.5, 0.12);
  },
  warpArrive: (v) => { hiss(v, 'bandpass', 180, 3400, 0.3, 0.3, 0, 1, 0.05); hiss(v, 'lowpass', 3000, 120, 0.6, 0.3, 0.25); tone(v, 'sine', 420, 70, 0.5, 0.25, 0.22); },
  warpFail: (v) => { tone(v, 'sawtooth', 430, 60, 0.4, 0.14); hiss(v, 'lowpass', 2000, 200, 0.3, 0.12); notes(v, 'square', [180, 150], 0.12, 0.1, 0.07, 0.15); },
  gateJump: (v) => {
    for (const f of [220, 277, 330, 440]) tone(v, 'sine', f, f * 3, 1.3, 0.07, 0, 0.6);
    hiss(v, 'bandpass', 400, 6000, 1.3, 0.14, 0, 2, 0.9);
    hiss(v, 'lowpass', 8000, 80, 1.0, 0.45, 1.25, 0.8, 0.01);
    tone(v, 'sine', 80, 26, 0.9, 0.45, 1.25);
  },
  dockStart: (v) => notes(v, 'sine', [660, 880], 0.11, 0.12, 0.09),
  dockClamp: (v) => { tone(v, 'sine', 130, 48, 0.2, 0.4); hiss(v, 'lowpass', 1800, 300, 0.07, 0.25); tone(v, 'triangle', 1900, 1750, 0.25, 0.04, 0.02); hiss(v, 'highpass', 5000, 3000, 0.5, 0.05, 0.12); },
  launch: (v) => { hiss(v, 'bandpass', 180, 1400, 0.8, 0.22, 0, 1, 0.3); tone(v, 'sine', 60, 130, 0.7, 0.2, 0, 0.2); tone(v, 'sine', 110, 50, 0.12, 0.25); },
  reentry: (v) => { hiss(v, 'lowpass', 300, 1400, 2.6, 0.3, 0, 0.7, 1.4); hiss(v, 'bandpass', 900, 2600, 2.6, 0.08, 0.3, 2, 1.6); tone(v, 'sine', 45, 80, 2.4, 0.2, 0, 1.2); },
  boardCut: (v) => {
    tone(v, 'sawtooth', 92, 96, 1.2, 0.1, 0, 0.1);
    hiss(v, 'highpass', 3800, 5200, 1.2, 0.12, 0, 1, 0.1);
    for (let i = 0; i < 8; i++) hiss(v, 'bandpass', 2500 + Math.random() * 3000, 2000, 0.04, 0.12, Math.random() * 1.1, 4);
    tone(v, 'sine', 120, 45, 0.25, 0.35, 1.2);
  },
  castOff: (v) => { tone(v, 'sine', 120, 50, 0.2, 0.35); hiss(v, 'highpass', 4500, 2500, 0.6, 0.12, 0.05); },

  // ---- story, contracts and money ----
  comm: (v) => notes(v, 'square', [1320, 1760, 1320], 0.05, 0.04, 0.065),
  objective: (v) => { notes(v, 'triangle', [523, 659, 784, 1047], 0.09, 0.3, 0.1); tone(v, 'sine', 2093, 2093, 0.5, 0.03, 0.27); },
  missionAccept: (v) => notes(v, 'triangle', [440, 660], 0.1, 0.18, 0.1),
  missionDone: (v) => { notes(v, 'triangle', [659, 880, 1319], 0.08, 0.25, 0.1); notes(v, 'sine', [1568, 2093], 0.07, 0.3, 0.07, 0.3); },
  missionFail: (v) => notes(v, 'triangle', [392, 311, 233], 0.16, 0.3, 0.1),
  credits: (v) => notes(v, 'sine', [1568, 2093], 0.06, 0.28, 0.08),
  scan: (v) => { tone(v, 'sine', 420, 1700, 0.3, 0.09, 0, 0.05); tone(v, 'square', 1700, 1700, 0.05, 0.05, 0.32); },
  distress: (v) => notes(v, 'square', [740, 932, 740, 932, 740, 932], 0.14, 0.1, 0.09),

  // ---- interface ----
  uiMove: (v) => tone(v, 'sine', 880, 880, 0.03, 0.045),
  uiSelect: (v) => tone(v, 'triangle', 660, 990, 0.07, 0.08),
  uiBack: (v) => tone(v, 'triangle', 520, 390, 0.07, 0.07),
  uiError: (v) => { tone(v, 'square', 165, 150, 0.16, 0.08); tone(v, 'square', 110, 100, 0.16, 0.06); },
  uiTab: (v) => { tone(v, 'sine', 740, 740, 0.035, 0.05); hiss(v, 'highpass', 5000, 5000, 0.02, 0.02); },
  buy: (v) => { notes(v, 'sine', [1047, 1568], 0.06, 0.22, 0.08); hiss(v, 'bandpass', 5000, 4000, 0.03, 0.04, 0, 5); },
  sell: (v) => { notes(v, 'sine', [1568, 1047, 2093], 0.055, 0.2, 0.07); hiss(v, 'bandpass', 5000, 4000, 0.03, 0.04, 0.11, 5); },
  repair: (v) => { for (let i = 0; i < 5; i++) hiss(v, 'bandpass', 2600, 1800, 0.035, 0.4, i * 0.07, 5); tone(v, 'triangle', 1500, 1450, 0.35, 0.07, 0.36); hiss(v, 'bandpass', 1200, 3000, 0.25, 0.2, 0.36, 2); },
  refuel: (v) => { hiss(v, 'bandpass', 500, 2200, 0.7, 0.14, 0, 2, 0.1); tone(v, 'sine', 180, 520, 0.7, 0.07, 0, 0.1); tone(v, 'sine', 120, 60, 0.1, 0.2, 0.7); },
  door: (v) => { hiss(v, 'highpass', 2600, 5200, 0.22, 0.09, 0, 1, 0.03); tone(v, 'sine', 90, 50, 0.12, 0.2, 0.2); },
  mapOpen: (v) => { tone(v, 'sine', 500, 1500, 0.12, 0.07); tone(v, 'square', 1500, 1500, 0.03, 0.04, 0.13); },
  journalOpen: (v) => { hiss(v, 'bandpass', 3200, 2200, 0.07, 0.22, 0, 1.5); hiss(v, 'bandpass', 2600, 3600, 0.08, 0.18, 0.08, 1.5); },

  // ---- aboard a boarded ship ----
  bGun: (v) => { hiss(v, 'highpass', 2400, 900, 0.06, 0.2); tone(v, 'square', 760, 180, 0.09, 0.12); },
  bGunEnemy: (v) => { hiss(v, 'bandpass', 1500, 700, 0.07, 0.3, 0, 1.5); tone(v, 'sawtooth', 470, 130, 0.1, 0.13); },
  bHurt: (v) => { tone(v, 'sine', 210, 80, 0.16, 0.25); hiss(v, 'lowpass', 900, 200, 0.12, 0.18); },
  bKill: (v) => { hiss(v, 'lowpass', 1300, 150, 0.22, 0.18); tone(v, 'triangle', 320, 70, 0.25, 0.1); },
  bDoor: (v) => { hiss(v, 'highpass', 3000, 5600, 0.18, 0.08, 0, 1, 0.02); tone(v, 'sine', 95, 55, 0.1, 0.15, 0.16); },
  hackKey: (v) => tone(v, 'sine', 1100, 1320, 0.045, 0.08),
  hackFail: (v) => notes(v, 'square', [200, 150, 110], 0.1, 0.12, 0.09),
  hackOk: (v) => notes(v, 'triangle', [880, 1175, 1760], 0.07, 0.2, 0.1),
  bAlarm: (v) => { for (let i = 0; i < 3; i++) { tone(v, 'sawtooth', 600, 820, 0.2, 0.14, i * 0.42, 0.02); tone(v, 'sawtooth', 820, 600, 0.2, 0.14, i * 0.42 + 0.2, 0.02); } },
  bLoot: (v) => notes(v, 'sine', [1319, 1760, 2093], 0.05, 0.22, 0.07),
  bMedkit: (v) => { tone(v, 'sine', 520, 1040, 0.28, 0.1, 0, 0.05); hiss(v, 'highpass', 4500, 6000, 0.2, 0.04); },
  bBreak: (v) => {
    hiss(v, 'lowpass', 1800, 90, 0.7, 0.4, 0, 0.7, 0.008);
    tone(v, 'sine', 110, 35, 0.5, 0.4);
    for (let i = 0; i < 7; i++) tone(v, 'square', 400 + Math.random() * 2400, 200 + Math.random() * 800, 0.04, 0.07, 0.05 + Math.random() * 0.7);
  },
  bCountdown: (v) => tone(v, 'sine', 1000, 1000, 0.07, 0.09),
};

/** The shortest gap allowed between two plays of the same effect, in seconds (default 0.04). */
const GAP: Partial<Record<SfxName, number>> = {
  laser: 0.045, cannon: 0.06, shieldHit: 0.05, hullHit: 0.05, explode: 0.07, rockHit: 0.07, mine: 0.08, uiMove: 0.025,
  comm: 0.25, lockTick: 0.12, hullAlarm: 1, bCountdown: 0.5, bGunEnemy: 0.05, credits: 0.15, pickup: 0.06,
};
/** How loud each family sits in the mix. */
const POSITIONAL = new Set<SfxName>(['laser', 'cannon', 'missile', 'shieldHit', 'hullHit', 'explode', 'rockHit', 'rockBreak', 'pickup', 'mine']);
/** Past this distance (world units) a positional effect is not played at all. */
const EARSHOT = 3600;

class Engine {
  private ac: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private lastAt = new Map<SfxName, number>();
  private voices = 0;
  private lx = 0;
  private ly = 0;
  private rx = 1;
  private ry = 0;
  private vol = 0.7;
  private off = false;
  // continuous layers
  private eng: { osc: OscillatorNode; sub: OscillatorNode; lp: BiquadFilterNode; g: GainNode; ng: GainNode; nf: BiquadFilterNode } | null = null;
  private amb: { g: GainNode; f: BiquadFilterNode; hum: OscillatorNode; hg: GainNode; lfo: OscillatorNode; lg: GainNode } | null = null;
  private ambMode: Ambience = 'none';
  private ambClock = 0;

  constructor() {
    try {
      const s = JSON.parse(localStorage.getItem('razz.sound') ?? '{}') as { v?: number; off?: boolean };
      if (typeof s.v === 'number') this.vol = clamp(s.v, 0, 1);
      this.off = !!s.off;
    } catch { /* no storage: defaults */ }
  }

  get on(): boolean { return !this.off; }
  get level(): number { return this.vol; }
  get ready(): boolean { return !!this.ac && this.ac.state === 'running'; }

  /** Browsers only allow sound after a key or a click: call this from one. */
  unlock(): void {
    if (typeof AudioContext === 'undefined') return;
    if (!this.ac) {
      const ac = this.ac = new AudioContext();
      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
      this.master = ac.createGain();
      this.master.gain.value = this.off ? 0 : this.vol;
      this.master.connect(comp).connect(ac.destination);
      // Two seconds of white noise, shared by everything that hisses.
      const n = ac.sampleRate * 2, buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
      this.startLayers();
    }
    if (this.ac.state === 'suspended') void this.ac.resume();
  }

  private save(): void {
    try { localStorage.setItem('razz.sound', JSON.stringify({ v: this.vol, off: this.off })); } catch { /* ignore */ }
    if (this.master && this.ac) this.master.gain.setTargetAtTime(this.off ? 0 : this.vol, this.ac.currentTime, 0.03);
  }

  /** Sound on or off; returns the new state. */
  toggle(): boolean { this.off = !this.off; this.save(); return !this.off; }
  /** Step the volume; returns the new level 0..1. */
  volume(delta: number): number { this.vol = clamp(Math.round((this.vol + delta) * 10) / 10, 0, 1); this.off = false; this.save(); return this.vol; }

  /** Where the pilot is and which way the screen's right-hand side points (for panning). */
  listener(x: number, y: number, rx: number, ry: number): void {
    this.lx = x; this.ly = y;
    const l = Math.hypot(rx, ry) || 1;
    this.rx = rx / l; this.ry = ry / l;
  }

  play(name: SfxName, o: SfxOpts = {}): void {
    const ac = this.ac, master = this.master;
    if (!ac || !master || !this.noise || this.off || ac.state !== 'running') return;
    const now = ac.currentTime;
    if (now - (this.lastAt.get(name) ?? -1) < (GAP[name] ?? 0.04)) return;
    let gain = o.gain ?? 1, pan = 0;
    if (o.x !== undefined && o.y !== undefined) {
      const dx = o.x - this.lx, dy = o.y - this.ly, d = Math.hypot(dx, dy);
      if (d > EARSHOT) return;
      gain *= 1 / (1 + (d / 520) ** 2);
      if (gain < 0.012) return;
      pan = clamp((dx * this.rx + dy * this.ry) / 700, -0.85, 0.85);
    } else if (POSITIONAL.has(name)) gain *= 0.9;
    // Under a pile-up, the quiet ones go first.
    if (this.voices > 26 && gain < 0.3) return;
    if (this.voices > 44) return;
    this.lastAt.set(name, now);
    const g = ac.createGain();
    g.gain.value = gain;
    let out: AudioNode = g;
    if (pan !== 0 && ac.createStereoPanner) {
      const p = ac.createStereoPanner();
      p.pan.value = pan;
      g.connect(p);
      out = p;
    }
    out.connect(master);
    this.voices++;
    const v: Voice = { ac, out: g, t: now + 0.002, p: o.pitch ?? 1, size: o.size ?? 20, noise: this.noise };
    RECIPES[name](v);
    // Free the voice's bus once its longest part has rung out.
    window.setTimeout(() => { this.voices--; try { out.disconnect(); if (out !== g) g.disconnect(); } catch { /* gone */ } }, 3200);
  }

  // ---- continuous layers ---------------------------------------------------------------

  private startLayers(): void {
    const ac = this.ac!, master = this.master!, noise = this.noise!;
    // The pilot's engine: a low saw and its sub through a filter, with a band of exhaust noise.
    const osc = ac.createOscillator(), sub = ac.createOscillator(), lp = ac.createBiquadFilter(), g = ac.createGain();
    osc.type = 'sawtooth'; sub.type = 'sine'; lp.type = 'lowpass'; lp.frequency.value = 200; g.gain.value = 0;
    osc.connect(lp); sub.connect(lp); lp.connect(g).connect(master);
    const ns = ac.createBufferSource(), nf = ac.createBiquadFilter(), ng = ac.createGain();
    ns.buffer = noise; ns.loop = true; nf.type = 'bandpass'; nf.Q.value = 0.8; nf.frequency.value = 400; ng.gain.value = 0;
    ns.connect(nf).connect(ng).connect(master);
    osc.start(); sub.start(); ns.start();
    this.eng = { osc, sub, lp, g, ng, nf };
    // Ambience: filtered noise that breathes on a slow LFO, and a hum under it.
    const as = ac.createBufferSource(), f = ac.createBiquadFilter(), ag = ac.createGain();
    as.buffer = noise; as.loop = true; f.type = 'lowpass'; f.frequency.value = 300; ag.gain.value = 0;
    const lfo = ac.createOscillator(), lg = ac.createGain();
    lfo.frequency.value = 0.13; lg.gain.value = 0;
    lfo.connect(lg).connect(ag.gain);
    const hum = ac.createOscillator(), hg = ac.createGain();
    hum.type = 'sine'; hum.frequency.value = 55; hg.gain.value = 0;
    as.connect(f).connect(ag).connect(master);
    hum.connect(hg).connect(master);
    as.start(1); lfo.start(); hum.start();
    this.amb = { g: ag, f, hum, hg, lfo, lg };
    this.applyAmbience();
  }

  /**
   * The pilot's engine: `throttle` 0..1.5 (boost above 1), `length` the hull length (big
   * ships rumble lower). Call every frame; pass a throttle of -1 to silence it (in port).
   */
  engine(throttle: number, length: number): void {
    const e = this.eng, ac = this.ac;
    if (!e || !ac) return;
    const t = ac.currentTime;
    if (throttle < 0) { e.g.gain.setTargetAtTime(0, t, 0.08); e.ng.gain.setTargetAtTime(0, t, 0.08); return; }
    const th = clamp(throttle, 0, 1.5);
    const base = clamp(78 - Math.log2(Math.max(20, length) / 20) * 8, 30, 78);
    e.osc.frequency.setTargetAtTime(base * (1 + th * 0.55), t, 0.12);
    e.sub.frequency.setTargetAtTime(base * 0.5 * (1 + th * 0.55), t, 0.12);
    e.lp.frequency.setTargetAtTime(160 + th * 520, t, 0.1);
    e.g.gain.setTargetAtTime(0.018 + th * 0.05, t, 0.1);
    e.nf.frequency.setTargetAtTime(350 + th * 1300, t, 0.1);
    e.ng.gain.setTargetAtTime(0.004 + th * th * 0.035, t, 0.1);
  }

  /** The bed of sound for where the pilot is. */
  ambience(mode: Ambience): void {
    if (mode === this.ambMode) return;
    this.ambMode = mode;
    this.ambClock = 1.5;
    this.applyAmbience();
  }

  private applyAmbience(): void {
    const a = this.amb, ac = this.ac;
    if (!a || !ac) return;
    const t = ac.currentTime;
    // [noise gain, noise cutoff, LFO depth, LFO rate, hum gain, hum pitch]
    const M: Record<Ambience, number[]> = {
      none: [0, 300, 0, 0.1, 0, 55],
      space: [0.006, 220, 0.003, 0.07, 0.006, 41],
      port: [0.03, 520, 0.012, 0.11, 0.012, 60],
      bar: [0.045, 900, 0.02, 0.23, 0.006, 60],
      ship: [0.022, 380, 0.008, 0.09, 0.03, 49],
    };
    const m = M[this.ambMode];
    a.g.gain.setTargetAtTime(m[0], t, 0.4);
    a.f.frequency.setTargetAtTime(m[1], t, 0.4);
    a.lg.gain.setTargetAtTime(m[2], t, 0.4);
    a.lfo.frequency.setTargetAtTime(m[3], t, 0.4);
    a.hg.gain.setTargetAtTime(m[4], t, 0.4);
    a.hum.frequency.setTargetAtTime(m[5], t, 0.4);
  }

  /** Once a frame: the odd background event of the place (a glass in the bar, a clank across the hall). */
  update(dt: number): void {
    if (!this.ready || this.off || this.ambMode === 'none' || this.ambMode === 'space') return;
    this.ambClock -= dt;
    if (this.ambClock > 0) return;
    const ac = this.ac!, v: Voice = { ac, out: this.master!, t: ac.currentTime + 0.01, p: 1, size: 20, noise: this.noise! };
    if (this.ambMode === 'bar') {
      this.ambClock = 1.2 + Math.random() * 3.5;
      if (Math.random() < 0.6) { const f = 2200 + Math.random() * 1800; tone(v, 'sine', f, f * 0.98, 0.25, 0.012); tone(v, 'sine', f * 1.5, f * 1.5, 0.12, 0.006); }
      else hiss(v, 'bandpass', 500 + Math.random() * 500, 300, 0.25, 0.02, 0, 3, 0.08);
    } else if (this.ambMode === 'port') {
      this.ambClock = 2.5 + Math.random() * 5;
      if (Math.random() < 0.5) { tone(v, 'sine', 140, 70, 0.2, 0.03); hiss(v, 'lowpass', 900, 300, 0.12, 0.02); }
      else notes(v, 'sine', [784, 988], 0.22, 0.4, 0.008);
    } else {
      this.ambClock = 3 + Math.random() * 6;
      hiss(v, 'bandpass', 2400, 1200, 0.5, 0.012, 0, 2, 0.2);
    }
  }
}

/** The one sound engine. In the headless tools it exists but never opens an audio context. */
export const sound = new Engine();

/** Ask for a sound. Safe to call from anywhere, any number of times a frame. */
export function sfx(name: SfxName, o?: SfxOpts): void {
  sound.play(name, o);
}

/**
 * Debug: render one effect offline and report how loud and how long it is (peak and RMS,
 * 0..1, before the master volume), so the mix can be checked without ears.
 */
export async function measure(name: SfxName, size = 20): Promise<{ peak: number; rms: number; seconds: number }> {
  const rate = 44100, oc = new OfflineAudioContext(1, rate * 4, rate);
  const n = rate * 2, buf = oc.createBuffer(1, n, rate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  RECIPES[name]({ ac: oc as unknown as AudioContext, out: oc.destination, t: 0.01, p: 1, size, noise: buf });
  const out = (await oc.startRendering()).getChannelData(0);
  let peak = 0, sum = 0, last = 0;
  for (let i = 0; i < out.length; i++) {
    const a = Math.abs(out[i]);
    if (a > peak) peak = a;
    sum += a * a;
    if (a > 0.003) last = i;
  }
  return { peak, rms: Math.sqrt(sum / Math.max(1, last)), seconds: last / rate };
}
