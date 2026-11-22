/**
 * A small offline Web Audio for Node, enough to render the game's music and effects to a WAV without a
 * browser: oscillators, buffer sources, gains, biquads, wave shapers, a compressor, a panner and a
 * reverb, with the AudioParam automation they use. It is an approximation (the panner is a plain
 * equal-power pan with distance fall-off, the convolver a Freeverb-style stand-in for the made impulse,
 * the compressor a simple peak follower with Chrome's make-up gain), good for hearing timing, pitch and
 * balance, not for judging the last decibel.
 *
 * The clock is driven from outside: set `currentTime` while scheduling, then `renderUntil(t)`.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const BLOCK = 128;

export class OfflineBuffer {
  readonly numberOfChannels: number;
  readonly length: number;
  readonly sampleRate: number;
  private data: Float32Array[];
  constructor(channels: number, length: number, rate: number) {
    this.numberOfChannels = channels; this.length = length; this.sampleRate = rate;
    this.data = Array.from({ length: channels }, () => new Float32Array(length));
  }
  get duration(): number { return this.length / this.sampleRate; }
  getChannelData(c: number): Float32Array { return this.data[c]; }
}

type Ev = { type: 'set' | 'lin' | 'exp' | 'target'; time: number; value: number; tau: number };

class Param {
  private events: Ev[] = [];
  private memo = new Map<number, number>();
  private base: number;
  constructor(v: number, private minV = -3.4e38, private maxV = 3.4e38) { this.base = v; }
  get value(): number { return this.events.length ? this.at(this.ctxTime) : this.base; }
  set value(v: number) { this.base = v; this.events = this.events.filter(() => false); this.memo.clear(); }
  ctxTime = 0;
  private add(e: Ev): this {
    let i = this.events.length;
    while (i > 0 && this.events[i - 1].time > e.time) i--;
    this.events.splice(i, 0, e);
    this.memo.clear();
    return this;
  }
  setValueAtTime(v: number, t: number): this { return this.add({ type: 'set', time: t, value: v, tau: 0 }); }
  linearRampToValueAtTime(v: number, t: number): this { return this.add({ type: 'lin', time: t, value: v, tau: 0 }); }
  exponentialRampToValueAtTime(v: number, t: number): this { return this.add({ type: 'exp', time: t, value: v, tau: 0 }); }
  setTargetAtTime(v: number, t: number, tau: number): this { return this.add({ type: 'target', time: t, value: v, tau: Math.max(1e-5, tau) }); }
  cancelScheduledValues(t: number): this { this.events = this.events.filter((e) => e.time < t); this.memo.clear(); return this; }
  /** The value just as event i begins, from the events before it. */
  private startOf(i: number): number {
    let v = this.memo.get(i);
    if (v === undefined) { v = i === 0 ? this.base : this.eval(this.events[i].time, i); this.memo.set(i, v); }
    return v;
  }
  /** The value at time t from the first n events. */
  private eval(t: number, n: number): number {
    const ev = this.events;
    let lo = 0, hi = n;
    while (lo < hi) { const m = (lo + hi) >> 1; if (ev[m].time <= t) lo = m + 1; else hi = m; }
    const j = lo; // the first event after t
    if (j < n && (ev[j].type === 'lin' || ev[j].type === 'exp')) {
      const t0 = j === 0 ? 0 : ev[j - 1].time;
      const v0 = j === 0 ? this.base : ev[j - 1].type === 'target' ? this.eval(ev[j - 1].time, j) : ev[j - 1].value;
      const e = ev[j], k = e.time > t0 ? (t - t0) / (e.time - t0) : 1;
      if (e.type === 'lin') return v0 + (e.value - v0) * k;
      if (v0 * e.value <= 0) return v0;
      return v0 * (e.value / v0) ** k;
    }
    if (j === 0) return this.base;
    const p = ev[j - 1];
    if (p.type !== 'target') return p.value;
    const s = this.startOf(j - 1);
    return p.value + (s - p.value) * Math.exp(-(t - p.time) / p.tau);
  }
  at(t: number): number { const v = this.events.length ? this.eval(t, this.events.length) : this.base; return v < this.minV ? this.minV : v > this.maxV ? this.maxV : v; }
  /** One block of values from time t0. */
  block(t0: number, rate: number, out: Float32Array): Float32Array {
    const ev = this.events;
    if (!ev.length || ev[ev.length - 1].time <= t0 && ev[ev.length - 1].type !== 'target') { out.fill(this.at(t0)); return out; }
    for (let i = 0; i < BLOCK; i++) out[i] = this.at(t0 + i / rate);
    return out;
  }
}

abstract class Node0 {
  inputs = new Set<Node0>();
  outs = new Set<Node0>();
  out: [Float32Array, Float32Array] = [new Float32Array(BLOCK), new Float32Array(BLOCK)];
  private done = -1;
  silent = true;
  readonly id: number;
  constructor(public ctx: OfflineCtx) { this.id = ctx.nextId++; }
  connect<T>(d: T): T { const n = d as unknown as Node0; if (n instanceof Node0) { n.inputs.add(this); this.outs.add(n); } return d; }
  disconnect(): void { for (const o of this.outs) o.inputs.delete(this); this.outs.clear(); }
  /** The summed input for this block, and whether it is all silence. */
  protected mix(b: number): [Float32Array, Float32Array, boolean] {
    const L = this.ctx.scratchL(this), R = this.ctx.scratchR(this);
    L.fill(0); R.fill(0);
    let quiet = true;
    for (const i of this.inputs) {
      i.pull(b);
      if (i.silent) continue;
      quiet = false;
      for (let k = 0; k < BLOCK; k++) { L[k] += i.out[0][k]; R[k] += i.out[1][k]; }
    }
    return [L, R, quiet];
  }
  pull(b: number): void { if (this.done === b) return; this.done = b; this.process(b, b * BLOCK / this.ctx.sampleRate); }
  protected abstract process(b: number, t0: number): void;
  /** Still making sound, or still able to (kept in the graph while true). */
  alive(): boolean { return true; }
}

class GainN extends Node0 {
  gain = new Param(1);
  private g = new Float32Array(BLOCK);
  protected process(b: number, t0: number): void {
    const [L, R, quiet] = this.mix(b);
    this.silent = quiet;
    if (quiet) return;
    const g = this.gain.block(t0, this.ctx.sampleRate, this.g);
    for (let k = 0; k < BLOCK; k++) { this.out[0][k] = L[k] * g[k]; this.out[1][k] = R[k] * g[k]; }
  }
}

class Source extends Node0 {
  protected t1 = -1;
  protected t2 = Infinity;
  start(t = 0, ..._rest: number[]): void { this.t1 = t; }
  stop(t = 0): void { this.t2 = t; }
  protected live(t0: number): boolean { return this.t1 >= 0 && t0 + BLOCK / this.ctx.sampleRate > this.t1 && t0 < this.t2; }
  alive(): boolean { return this.t2 > this.ctx.currentTime - 0.1; }
}

const blep = (t: number, dt: number): number => {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
};

class Osc extends Source {
  type: OscillatorType = 'sine';
  frequency = new Param(440);
  detune = new Param(0);
  private ph = 0;
  private tri = 0;
  private f = new Float32Array(BLOCK);
  private d = new Float32Array(BLOCK);
  protected process(_b: number, t0: number): void {
    if (!this.live(t0)) { this.silent = true; return; }
    this.silent = false;
    const rate = this.ctx.sampleRate, f = this.frequency.block(t0, rate, this.f), d = this.detune.block(t0, rate, this.d);
    const o = this.out[0];
    for (let k = 0; k < BLOCK; k++) {
      const t = t0 + k / rate;
      if (t < this.t1 || t >= this.t2) { o[k] = 0; continue; }
      const dt = Math.min(0.5, Math.abs(f[k] * (d[k] ? 2 ** (d[k] / 1200) : 1)) / rate);
      const p = this.ph;
      let v: number;
      switch (this.type) {
        case 'sine': v = Math.sin(2 * Math.PI * p); break;
        case 'sawtooth': v = 2 * p - 1 - blep(p, dt); break;
        case 'square': v = (p < 0.5 ? 1 : -1) + blep(p, dt) - blep((p + 0.5) % 1, dt); break;
        default: { const sq = (p < 0.5 ? 1 : -1) + blep(p, dt) - blep((p + 0.5) % 1, dt); this.tri = dt * 4 * sq + (1 - dt * 0.05) * this.tri; v = this.tri; }
      }
      o[k] = v;
      this.ph = (p + dt) % 1;
    }
    this.out[1].set(o);
  }
}

class BufSrc extends Source {
  buffer: OfflineBuffer | null = null;
  loop = false;
  playbackRate = new Param(1);
  private pos = 0;
  private len = Infinity;
  private r = new Float32Array(BLOCK);
  start(t = 0, offset = 0, duration?: number): void { this.t1 = t; this.pos = offset * (this.buffer?.sampleRate ?? 1); if (duration !== undefined) this.len = duration * (this.buffer?.sampleRate ?? 1); this.endPos = this.pos + this.len; }
  private endPos = Infinity;
  protected process(_b: number, t0: number): void {
    const buf = this.buffer;
    if (!buf || !this.live(t0)) { this.silent = true; return; }
    this.silent = false;
    const rate = this.ctx.sampleRate, r = this.playbackRate.block(t0, rate, this.r), step = buf.sampleRate / rate;
    const c0 = buf.getChannelData(0), c1 = buf.getChannelData(Math.min(1, buf.numberOfChannels - 1)), n = buf.length;
    for (let k = 0; k < BLOCK; k++) {
      const t = t0 + k / rate;
      if (t < this.t1 || t >= this.t2) { this.out[0][k] = this.out[1][k] = 0; continue; }
      let p = this.pos;
      if (this.loop) p %= n;
      if (p >= n - 1 || p >= this.endPos) { this.out[0][k] = this.out[1][k] = 0; this.t2 = Math.min(this.t2, t); continue; }
      const i = Math.floor(p), fr = p - i;
      this.out[0][k] = c0[i] + (c0[i + 1] - c0[i]) * fr;
      this.out[1][k] = c1[i] + (c1[i + 1] - c1[i]) * fr;
      this.pos += r[k] * step;
    }
  }
}

class Biquad extends Node0 {
  type: BiquadFilterType = 'lowpass';
  frequency = new Param(350);
  Q = new Param(1);
  gain = new Param(0);
  detune = new Param(0);
  private z = [0, 0, 0, 0, 0, 0, 0, 0];
  protected process(b: number, t0: number): void {
    const [L, R, quiet] = this.mix(b);
    const rate = this.ctx.sampleRate;
    if (quiet && Math.abs(this.z[0]) + Math.abs(this.z[2]) < 1e-7) { this.silent = true; return; }
    this.silent = false;
    // Coefficients once a block (2.7 ms), from the Audio EQ cookbook as the Web Audio spec uses it.
    const f = Math.min(rate / 2 - 1, Math.max(10, this.frequency.at(t0))), Q = this.Q.at(t0), G = this.gain.at(t0);
    const w = 2 * Math.PI * f / rate, cw = Math.cos(w), sw = Math.sin(w), A = 10 ** (G / 40);
    let b0 = 0, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
    const qlin = (q: number): number => sw / (2 * 10 ** (q / 20));
    switch (this.type) {
      case 'lowpass': { const al = qlin(Q); b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; break; }
      case 'highpass': { const al = qlin(Q); b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; break; }
      case 'bandpass': { const al = sw / (2 * Math.max(1e-4, Q)); b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; break; }
      case 'highshelf': { const al = sw / 2 * Math.SQRT2, sa = 2 * Math.sqrt(A) * al;
        b0 = A * ((A + 1) + (A - 1) * cw + sa); b1 = -2 * A * ((A - 1) + (A + 1) * cw); b2 = A * ((A + 1) + (A - 1) * cw - sa);
        a0 = (A + 1) - (A - 1) * cw + sa; a1 = 2 * ((A - 1) - (A + 1) * cw); a2 = (A + 1) - (A - 1) * cw - sa; break; }
      case 'lowshelf': { const al = sw / 2 * Math.SQRT2, sa = 2 * Math.sqrt(A) * al;
        b0 = A * ((A + 1) - (A - 1) * cw + sa); b1 = 2 * A * ((A - 1) - (A + 1) * cw); b2 = A * ((A + 1) - (A - 1) * cw - sa);
        a0 = (A + 1) + (A - 1) * cw + sa; a1 = -2 * ((A - 1) + (A + 1) * cw); a2 = (A + 1) + (A - 1) * cw - sa; break; }
      case 'peaking': { const al = sw / (2 * Math.max(1e-4, Q)); b0 = 1 + al * A; b1 = -2 * cw; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cw; a2 = 1 - al / A; break; }
      default: { const al = sw / (2 * Math.max(1e-4, Q)); b0 = 1; b1 = -2 * cw; b2 = 1; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; }
    }
    b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
    const z = this.z;
    for (let c = 0; c < 2; c++) {
      const x = c ? R : L, y = this.out[c], o = c * 4;
      let x1 = z[o], x2 = z[o + 1], y1 = z[o + 2], y2 = z[o + 3];
      for (let k = 0; k < BLOCK; k++) {
        const v = b0 * x[k] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
        x2 = x1; x1 = x[k]; y2 = y1; y1 = Math.abs(v) < 1e-20 ? 0 : v;
        y[k] = y1;
      }
      z[o] = x1; z[o + 1] = x2; z[o + 2] = y1; z[o + 3] = y2;
    }
  }
}

class Shaper extends Node0 {
  curve: Float32Array | null = null;
  oversample: OverSampleType = 'none';
  protected process(b: number): void {
    const [L, R, quiet] = this.mix(b);
    this.silent = quiet;
    if (quiet) return;
    const c = this.curve;
    for (let ch = 0; ch < 2; ch++) {
      const x = ch ? R : L, y = this.out[ch];
      for (let k = 0; k < BLOCK; k++) {
        if (!c) { y[k] = x[k]; continue; }
        const p = (Math.max(-1, Math.min(1, x[k])) + 1) / 2 * (c.length - 1), i = Math.floor(p), f = p - i;
        y[k] = i >= c.length - 1 ? c[c.length - 1] : c[i] + (c[i + 1] - c[i]) * f;
      }
    }
  }
}

class Comp extends Node0 {
  threshold = new Param(-24);
  knee = new Param(30);
  ratio = new Param(12);
  attack = new Param(0.003);
  release = new Param(0.25);
  reduction = 0;
  private env = 0;
  /** Chrome looks 256 frames ahead: the audio is delayed that much behind its detector, so attacks are caught. */
  private dl = [new Float32Array(256), new Float32Array(256)];
  private di = 0;
  /** The gain the curve gives a level (dB in, dB out), soft knee. */
  private curveDb(x: number): number {
    const T = this.threshold.value, K = this.knee.value, Rt = this.ratio.value;
    if (x < T - K / 2) return x;
    if (x > T + K / 2 || K <= 0) return T + (x - T) / Rt;
    const d = x - T + K / 2;
    return x + (1 / Rt - 1) * d * d / (2 * K);
  }
  protected process(b: number): void {
    const [L, R] = this.mix(b);
    this.silent = false;
    const rate = this.ctx.sampleRate;
    const at = Math.exp(-1 / (Math.max(0.001, this.attack.value) * rate)), rl = Math.exp(-1 / (Math.max(0.01, this.release.value) * rate));
    // Chrome's make-up: the gain that brings a full-scale signal back up, to the power 0.6.
    const makeup = (1 / 10 ** (this.curveDb(0) / 20)) ** 0.6;
    for (let k = 0; k < BLOCK; k++) {
      const x = Math.max(Math.abs(L[k]), Math.abs(R[k]));
      this.env = x > this.env ? at * this.env + (1 - at) * x : rl * this.env + (1 - rl) * x;
      const db = 20 * Math.log10(this.env + 1e-9), g = 10 ** ((this.curveDb(db) - db) / 20) * makeup;
      const i = this.di, l = this.dl[0][i], r = this.dl[1][i];
      this.dl[0][i] = L[k]; this.dl[1][i] = R[k]; this.di = (i + 1) % 256;
      this.out[0][k] = l * g; this.out[1][k] = r * g;
    }
  }
}

class Pan extends Node0 {
  panningModel = 'HRTF'; distanceModel = 'inverse'; refDistance = 1; rolloffFactor = 1; maxDistance = 10000;
  positionX = new Param(0); positionY = new Param(0); positionZ = new Param(0);
  protected process(b: number): void {
    const [L, R, quiet] = this.mix(b);
    this.silent = quiet;
    if (quiet) return;
    const x = this.positionX.value, y = this.positionY.value, z = this.positionZ.value, d = Math.max(this.refDistance, Math.min(this.maxDistance, Math.hypot(x, y, z)));
    const g = this.refDistance / (this.refDistance + this.rolloffFactor * (d - this.refDistance));
    const az = Math.atan2(x, -z), p = Math.max(-1, Math.min(1, Math.sin(az))), a = (p + 1) * Math.PI / 4;
    const gl = Math.cos(a) * g, gr = Math.sin(a) * g;
    for (let k = 0; k < BLOCK; k++) { const m = (L[k] + R[k]) / 2; this.out[0][k] = m * gl * Math.SQRT2; this.out[1][k] = m * gr * Math.SQRT2; }
  }
}

/** A Freeverb-style reverb standing in for the convolver (it ignores the impulse, but keeps its length). */
class Verb extends Node0 {
  buffer: OfflineBuffer | null = null;
  normalize = true;
  private combs: { d: Float32Array; i: number; lp: number }[][] = [];
  private aps: { d: Float32Array; i: number }[][] = [];
  constructor(ctx: OfflineCtx) {
    super(ctx);
    const sc = ctx.sampleRate / 44100;
    for (let c = 0; c < 2; c++) {
      this.combs.push([1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617].map((n) => ({ d: new Float32Array(Math.round((n + c * 23) * sc)), i: 0, lp: 0 })));
      this.aps.push([556, 441, 341, 225].map((n) => ({ d: new Float32Array(Math.round((n + c * 23) * sc)), i: 0 })));
    }
  }
  protected process(b: number): void {
    const [L, R] = this.mix(b);
    this.silent = false;
    const fb = 0.84, damp = 0.35;
    for (let c = 0; c < 2; c++) {
      const x = c ? R : L, y = this.out[c];
      for (let k = 0; k < BLOCK; k++) {
        const inp = x[k] * 0.03;
        let s = 0;
        for (const cb of this.combs[c]) {
          const o = cb.d[cb.i];
          cb.lp = o * (1 - damp) + cb.lp * damp;
          cb.d[cb.i] = inp + cb.lp * fb;
          cb.i = (cb.i + 1) % cb.d.length;
          s += o;
        }
        for (const ap of this.aps[c]) { const o = ap.d[ap.i]; ap.d[ap.i] = s + o * 0.5; ap.i = (ap.i + 1) % ap.d.length; s = o - s; }
        y[k] = s;
      }
    }
  }
}

class Dest extends Node0 {
  protected process(b: number): void {
    const [L, R, quiet] = this.mix(b);
    this.silent = quiet;
    this.out[0].set(L); this.out[1].set(R);
  }
}

export class OfflineCtx {
  readonly sampleRate: number;
  currentTime = 0;
  state = 'running';
  outputLatency = 0;
  baseLatency = 0;
  readonly destination: Dest;
  private blocks = 0;
  private scratch = new Map<Node0, [Float32Array, Float32Array]>();
  nextId = 0;
  private pinned = Infinity;
  /** Keep every node made so far in the graph for good (the buses), whatever the pruning finds. */
  pin(): void { this.pinned = this.nextId; }
  readonly left: number[] = [];
  readonly right: number[] = [];
  constructor(rate = 44100) { this.sampleRate = rate; this.destination = new Dest(this); }
  scratchL(n: Node0): Float32Array { let s = this.scratch.get(n); if (!s) { s = [new Float32Array(BLOCK), new Float32Array(BLOCK)]; this.scratch.set(n, s); } return s[0]; }
  scratchR(n: Node0): Float32Array { return this.scratch.get(n)![1]; }
  createGain(): GainN { return new GainN(this); }
  createOscillator(): Osc { return new Osc(this); }
  createBufferSource(): BufSrc { return new BufSrc(this); }
  createBiquadFilter(): Biquad { return new Biquad(this); }
  createWaveShaper(): Shaper { return new Shaper(this); }
  createDynamicsCompressor(): Comp { return new Comp(this); }
  createPanner(): Pan { return new Pan(this); }
  createConvolver(): Verb { return new Verb(this); }
  createBuffer(c: number, n: number, r: number): OfflineBuffer { return new OfflineBuffer(c, n, r); }
  resume(): Promise<void> { return Promise.resolve(); }
  /** Render on to audio time t; the clock reads that time after. */
  renderUntil(t: number): void {
    while ((this.blocks + 1) * BLOCK / this.sampleRate <= t) {
      const t0 = this.blocks * BLOCK / this.sampleRate;
      this.currentTime = t0;
      this.destination.pull(this.blocks);
      const o = this.destination.out;
      for (let k = 0; k < BLOCK; k++) { this.left.push(o[0][k]); this.right.push(o[1][k]); }
      this.blocks++;
      // Every so often, drop the sources that have finished (and what only they fed) from the graph.
      if (this.blocks % 64 === 0) this.prune(t0);
    }
    this.currentTime = t;
  }
  private prune(t: number): void {
    const seen = new Set<Node0>();
    const walk = (n: Node0): void => {
      if (seen.has(n)) return;
      seen.add(n);
      for (const i of [...n.inputs]) {
        if (i instanceof Source && !i.alive() && (i as unknown as { t2: number }).t2 < t - 0.2) { n.inputs.delete(i); continue; }
        walk(i);
        // (The graph built before pin() stays: the buses that later voices join.)
        if (!(i instanceof Source) && i.inputs.size === 0 && i.id >= this.pinned) n.inputs.delete(i);
      }
    };
    walk(this.destination);
  }
}

/** Read a WAV file (16/24/32-bit PCM or 32-bit float) into a buffer. */
export function readWav(path: string): OfflineBuffer {
  const b = readFileSync(path);
  let o = 12, fmt = 0, data: [number, number] = [0, 0];
  while (o < b.length) {
    const id = b.toString('ascii', o, o + 4), n = b.readUInt32LE(o + 4);
    if (id === 'fmt ') fmt = o + 8;
    if (id === 'data') { data = [o + 8, Math.min(n, b.length - o - 8)]; break; }
    o += 8 + n + (n & 1);
  }
  const ch = b.readUInt16LE(fmt + 2), rate = b.readUInt32LE(fmt + 4), bits = b.readUInt16LE(fmt + 14), fl = b.readUInt16LE(fmt) === 3;
  const bps = bits / 8, n = Math.floor(data[1] / bps / ch), buf = new OfflineBuffer(ch, n, rate);
  for (let c = 0; c < ch; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < n; i++) {
      const q = data[0] + (i * ch + c) * bps;
      d[i] = fl ? b.readFloatLE(q) : bits === 16 ? b.readInt16LE(q) / 32768 : bits === 24 ? b.readIntLE(q, 3) / 8388608 : b.readInt32LE(q) / 2147483648;
    }
  }
  return buf;
}

/** Write stereo float samples as a 16-bit WAV. */
export function writeWav(path: string, L: ArrayLike<number>, R: ArrayLike<number>, rate: number): void {
  const n = L.length, b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 4, 28);
  b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4);
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4);
  }
  writeFileSync(path, b);
}
