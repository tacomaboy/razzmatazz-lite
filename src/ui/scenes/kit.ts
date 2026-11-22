/**
 * Drawing kit for the port scenes: pixel helpers that work on any
 * framebuffer-shaped surface, the race palettes, and the per-race architecture
 * kits (walls, columns, beams, openings, windows, railings, lamps, signs,
 * floors, ceilings) that every set composes. A set decides WHERE things go; the
 * kit decides what a column or an arch looks like for the race that built it.
 */
import type { FrameBuffer } from '../../render/framebuffer';
import { hex, mix, shade } from '../../render/color';
import { drawText, textWidth } from '../font';
import { BAYER4 } from '../../core/math';
import { RACES } from '../../game/races';
import { humanTone } from '../skinTones';

export interface Surf { width: number; height: number; color: Uint32Array }
export interface Rect { x: number; y: number; w: number; h: number }

export const INK = hex(0x0b0c16);
export const WHITE = hex(0xeef2f6);
export const GOLD = hex(0xf2d36b);
export const HAZ = hex(0xe8b020);
export const TAU = Math.PI * 2;

export function bayer(x: number, y: number): number {
  return BAYER4[((y & 3) << 2) | (x & 3)];
}

export function put(s: Surf, x: number, y: number, c: number): void {
  x |= 0;
  y |= 0;
  if (x < 0 || y < 0 || x >= s.width || y >= s.height) return;
  s.color[y * s.width + x] = c;
}

export function get(s: Surf, x: number, y: number): number {
  x |= 0;
  y |= 0;
  if (x < 0 || y < 0 || x >= s.width || y >= s.height) return 0;
  return s.color[y * s.width + x];
}

export function rect(s: Surf, x: number, y: number, w: number, h: number, c: number): void {
  let x0 = Math.round(x), y0 = Math.round(y);
  let x1 = x0 + Math.round(w), y1 = y0 + Math.round(h);
  if (x0 < 0) x0 = 0;
  if (y0 < 0) y0 = 0;
  if (x1 > s.width) x1 = s.width;
  if (y1 > s.height) y1 = s.height;
  for (let yy = y0; yy < y1; yy++) s.color.fill(c, yy * s.width + x0, yy * s.width + x1);
}

export function frame(s: Surf, x: number, y: number, w: number, h: number, c: number): void {
  rect(s, x, y, w, 1, c);
  rect(s, x, y + h - 1, w, 1, c);
  rect(s, x, y, 1, h, c);
  rect(s, x + w - 1, y, 1, h, c);
}

/** A little 3D-ish block: ink outline, lit top row, shaded right column. */
export function box3(s: Surf, x: number, y: number, w: number, h: number, c: number): void {
  rect(s, x - 1, y - 1, w + 2, h + 2, INK);
  rect(s, x, y, w, h, c);
  rect(s, x, y, w, 1, shade(c, 1.25));
  rect(s, x + w - 1, y + 1, 1, h - 1, shade(c, 0.7));
  rect(s, x, y + h - 1, w - 1, 1, shade(c, 0.8));
}

export function line(s: Surf, x0: number, y0: number, x1: number, y1: number, c: number): void {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (let i = 0; i < 2048; i++) {
    put(s, x0, y0, c);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

export function disc(s: Surf, cx: number, cy: number, r: number, c: number): void {
  for (let y = -r; y <= r; y++) {
    const hw = Math.round(Math.sqrt(Math.max(0, r * r + 0.5 - y * y)));
    rect(s, cx - hw, cy + y, hw * 2 + 1, 1, c);
  }
}

export function ell(s: Surf, cx: number, cy: number, rx: number, ry: number, c: number): void {
  const q = ry * ry || 1;
  for (let y = -ry; y <= ry; y++) {
    const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / q)));
    rect(s, cx - hw, cy + y, hw * 2 + 1, 1, c);
  }
}

/** One-pixel ellipse outline (from angle a0 to a1, radians, 0 = right, +y down). */
export function arc(s: Surf, cx: number, cy: number, rx: number, ry: number, c: number, a0 = 0, a1 = TAU): void {
  const n = Math.max(8, Math.ceil((Math.max(rx, ry) * Math.abs(a1 - a0)) * 1.4));
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    put(s, Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), c);
  }
}

/** Upper half of an ellipse sitting on row `by` (rows by-1 and up). */
export function dome(s: Surf, cx: number, by: number, rx: number, ry: number, c: number): void {
  const q = ry * ry || 1;
  for (let y = 0; y < ry; y++) {
    const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / q)));
    rect(s, cx - hw, by - y - 1, hw * 2 + 1, 1, c);
  }
}

/** Upward-pointing triangle standing on row `by`. */
export function spike(s: Surf, cx: number, by: number, hw: number, h: number, c: number): void {
  for (let r = 0; r < h; r++) {
    const w = Math.round(hw * (1 - r / h));
    rect(s, cx - w, by - r - 1, w * 2 + 1, 1, c);
  }
}

/** Filled polygon (even-odd scanline fill); `pts` is x0,y0,x1,y1,... */
export function poly(s: Surf, pts: number[], c: number): void {
  let y0 = Infinity, y1 = -Infinity;
  for (let i = 1; i < pts.length; i += 2) { y0 = Math.min(y0, pts[i]); y1 = Math.max(y1, pts[i]); }
  y0 = Math.max(0, Math.floor(y0)); y1 = Math.min(s.height - 1, Math.ceil(y1));
  const n = pts.length >> 1, xs: number[] = [];
  for (let y = y0; y <= y1; y++) {
    const yc = y + 0.5;
    xs.length = 0;
    for (let i = 0; i < n; i++) {
      const ax = pts[i * 2], ay = pts[i * 2 + 1], bx = pts[((i + 1) % n) * 2], by = pts[((i + 1) % n) * 2 + 1];
      if ((ay <= yc && by > yc) || (by <= yc && ay > yc)) xs.push(ax + ((yc - ay) / (by - ay)) * (bx - ax));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.round(xs[k]), xb = Math.round(xs[k + 1]);
      if (xb > xa) rect(s, xa, y, xb - xa, 1, c);
    }
  }
}

/** Vertical two-colour ordered-dither gradient with a few quantised steps. */
export function dgrad(s: Surf, x: number, y: number, w: number, h: number, c0: number, c1: number, steps = 3): void {
  const pal: number[] = [];
  for (let i = 0; i <= steps; i++) pal.push(mix(c0, c1, i / steps));
  const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(s.width, Math.round(x + w)), y1 = Math.min(s.height, Math.round(y + h));
  const hh = Math.max(1, h - 1);
  for (let yy = y0; yy < y1; yy++) {
    const t = Math.min(0.999, Math.max(0, (yy - y) / hh)) * steps;
    const b = t | 0, f = t - b;
    for (let xx = x0; xx < x1; xx++) s.color[yy * s.width + xx] = bayer(xx, yy) < f ? pal[b + 1] : pal[b];
  }
}

/** Dithered blend of a rectangle toward `c` by `a` (0..1) using a 50% mix where the Bayer cell allows. */
export function wash(s: Surf, x: number, y: number, w: number, h: number, c: number, a: number): void {
  const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(s.width, Math.round(x + w)), y1 = Math.min(s.height, Math.round(y + h));
  for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
    if (bayer(xx, yy) >= a) continue;
    const i = yy * s.width + xx;
    s.color[i] = mix(s.color[i], c, 0.5);
  }
}

/** A soft dithered pool of light (or shadow, with a dark colour) centred on (cx, cy). */
export function glow(s: Surf, cx: number, cy: number, rx: number, ry: number, c: number, a: number): void {
  const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(s.width, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(cy - ry)), y1 = Math.min(s.height, Math.ceil(cy + ry));
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const dx = (x - cx) / rx, dy = (y - cy) / ry, d = dx * dx + dy * dy;
    if (d >= 1) continue;
    if (bayer(x, y) < (1 - Math.sqrt(d)) * a) {
      const i = y * s.width + x;
      s.color[i] = mix(s.color[i], c, 0.45);
    }
  }
}

/** Multiply every pixel of a region by a brightness factor (with the palette's hue-shifted shading). */
export function tint(s: Surf, x: number, y: number, w: number, h: number, f: number): void {
  const memo = new Map<number, number>();
  const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(s.width, Math.round(x + w)), y1 = Math.min(s.height, Math.round(y + h));
  for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
    const i = yy * s.width + xx, c = s.color[i];
    if (!c) continue;
    let d = memo.get(c);
    if (d === undefined) { d = shade(c, f); memo.set(c, d); }
    s.color[i] = d;
  }
}

export function txt(s: Surf, text: string, x: number, y: number, c: number): void {
  drawText(s as unknown as FrameBuffer, text, x, y, c);
}

export function ctext(s: Surf, text: string, cx: number, y: number, c: number): void {
  txt(s, text, Math.round(cx - textWidth(text) / 2), y, c);
}

export { textWidth };

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(x: number, y: number, s: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Tiny pixel list used for actor sprites (feet / centre at the origin, +x forward). */
export class Sp {
  private px = new Int16Array(400);
  private py = new Int16Array(400);
  private pc = new Uint32Array(400);
  n = 0;
  clear(): void { this.n = 0; }
  add(dx: number, dy: number, c: number): void {
    if (this.n >= 400) return;
    this.px[this.n] = dx; this.py[this.n] = dy; this.pc[this.n] = c; this.n++;
  }
  r(dx: number, dy: number, w: number, h: number, c: number): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.add(dx + i, dy + j, c);
  }
  /** Plot the list with every pixel as a k x k block (room-scale figures), ink-outlined. */
  flushScaled(s: Surf, ox: number, oy: number, dir: number, k: number): void {
    ox = Math.round(ox); oy = Math.round(oy);
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < this.n; i++) {
      const bx = dir > 0 ? ox + this.px[i] * k : ox - this.px[i] * k - (k - 1), by = oy + this.py[i] * k;
      if (pass === 0) rect(s, bx - 1, by - 1, k + 2, k + 2, INK); else rect(s, bx, by, k, k, this.pc[i]);
    }
  }
  flush(s: Surf, ox: number, oy: number, dir: number, outline: boolean, clip?: Rect): void {
    const cx0 = Math.max(0, clip ? clip.x : 0), cy0 = Math.max(0, clip ? clip.y : 0);
    const cx1 = Math.min(s.width, clip ? clip.x + clip.w : s.width), cy1 = Math.min(s.height, clip ? clip.y + clip.h : s.height);
    const W = s.width, out = s.color;
    ox = Math.round(ox); oy = Math.round(oy);
    if (outline) {
      for (let i = 0; i < this.n; i++) {
        const bx = ox + this.px[i] * dir, by = oy + this.py[i];
        for (let k = 0; k < 4; k++) {
          const nx = bx + (k === 0 ? -1 : k === 1 ? 1 : 0), ny = by + (k === 2 ? -1 : k === 3 ? 1 : 0);
          if (nx >= cx0 && nx < cx1 && ny >= cy0 && ny < cy1) out[ny * W + nx] = INK;
        }
      }
    }
    for (let i = 0; i < this.n; i++) {
      const bx = ox + this.px[i] * dir, by = oy + this.py[i];
      if (bx >= cx0 && bx < cx1 && by >= cy0 && by < cy1) out[by * W + bx] = this.pc[i];
    }
  }
}

/** Race palette: wall tones, trim (structure), accent (emissive), light (lamps), floor. */
export interface Pal { wall: number; dark: number; lo: number; hi: number; trim: number; accent: number; light: number; floor: number; metal: number }

function mkPal(wall: number, trim: number, accent: number, light: number, floor: number, metal: number): Pal {
  const w = hex(wall);
  return { wall: w, dark: shade(w, 0.55), lo: shade(w, 0.85), hi: shade(w, 1.15), trim: hex(trim), accent: hex(accent), light: hex(light), floor: hex(floor), metal: hex(metal) };
}

export const PALS: Pal[] = [
  mkPal(0xcfc3a0, 0xd9a93a, 0xf2d36b, 0xffe9a0, 0x8a7c5e, 0xb8a888), // Helios
  mkPal(0x3a3f4a, 0x5a6070, 0xa8d8ff, 0xcfeaff, 0x23262e, 0x6a7080), // Nadir
  mkPal(0x5c1f1c, 0x8a3320, 0xff9a2a, 0xffb050, 0x3a1a14, 0x7a4a30), // Vex
  mkPal(0x7d7568, 0xb08a3a, 0x4fe0e8, 0x9ff4f8, 0x4a453c, 0x8a8478), // Ossar
  mkPal(0x4a2a6a, 0x6a3f8f, 0x5dff7a, 0xa0ffb0, 0x2a1838, 0x5a4a70), // Thyren
  mkPal(0x2f4f8f, 0x6fa0e0, 0x6ff3ff, 0xc0faff, 0x1e3058, 0x5a7ab0), // Kaelos
  mkPal(0x6a4a30, 0x8a6a40, 0xff8a30, 0xffb060, 0x3a2c1e, 0x7a7068), // Morvak
  mkPal(0x5a2848, 0xd4aa4a, 0xf2d36b, 0xffe090, 0x2e1426, 0x8a6a7a), // Dreyne
  mkPal(0xe8f0f0, 0xc8d8d8, 0x30d8c0, 0x90fff0, 0x9aa8ae, 0xb0c0c4), // Ixara
];
export const RC: number[] = [];
for (let i = 0; i < 9; i++) RC.push(hex(RACES[i] ? RACES[i].color : 0x888888));
export const SKIN = [0xe8d4a8, 0xb9c6d6, 0xc03a2a, 0x8f897d, 0x8e63c9, 0x8fe8ff, 0x7a5a3a, 0xd9b49a, 0xf4fbfb].map(hex);
/** The skin of a person of `race`: the Helios (human) vary by `seed` (theirs alone), the other races keep their one colour. */
export function skinOf(race: number, seed: number): number {
  return race === 0 ? hex(humanTone(seed)) : SKIN[race];
}
export const GOODS = [0xd04a3a, 0x4aa84a, 0xe0c040, 0x4a7ad0, 0xe08a30, 0xb060d0].map(hex);

/** Race emblems as line-segment groups (x0,y0,x1,y1) around the origin. */
const EMB: number[][] = [
  [0, -5, 0, -3, 0, 3, 0, 5, -5, 0, -3, 0, 3, 0, 5, 0, -4, -4, -3, -3, 4, -4, 3, -3, -4, 4, -3, 3, 4, 4, 3, 3, -1, -1, 1, -1, -1, 0, 1, 0, -1, 1, 1, 1],
  [-2, -4, 2, -4, 2, -4, 4, -2, 4, -2, 4, 2, 4, 2, 2, 4, 2, 4, -2, 4, -2, 4, -4, 2, -4, 2, -4, -2, -4, -2, -2, -4, -5, 5, 5, -5],
  [-5, -4, -1, 3, -4, -4, -1, 2, 5, -4, 1, 3, 4, -4, 1, 2, 0, -1, 0, 1],
  [-3, -3, 3, -3, 3, -3, 3, 3, 3, 3, -3, 3, -3, 3, -3, -3, -1, -5, 1, -5, -1, 5, 1, 5, -5, -1, -5, 1, 5, -1, 5, 1, 0, 0, 0, 0],
  [0, -4, 3, -2, 3, -2, 3, 2, 3, 2, 0, 4, 0, 4, -3, 2, -3, 2, -3, -1, -3, -1, -1, -2, -1, -2, 0, 0],
  [0, -5, 4, 0, 4, 0, 0, 5, 0, 5, -4, 0, -4, 0, 0, -5, 0, -5, 0, 5, -4, 0, 4, 0],
  [-4, -4, 4, 4, -4, 4, 4, -4, -4, -4, -4, 4, 4, -4, 4, 4],
  [0, 4, -5, -3, 0, 4, -2, -4, 0, 4, 0, -4, 0, 4, 2, -4, 0, 4, 5, -3, -5, -3, 5, -3],
  [-2, -4, 2, -4, 2, -4, 4, 0, 4, 0, 2, 4, 2, 4, -2, 4, -2, 4, -4, 0, -4, 0, -2, -4, -1, 0, 1, 0],
];

export function emblem(s: Surf, cx: number, cy: number, race: number, c: number): void {
  const e = EMB[race] ?? EMB[0];
  for (let pass = 0; pass < 2; pass++) {
    const o = pass === 0 ? 1 : 0, col = pass === 0 ? INK : c;
    for (let i = 0; i + 3 < e.length; i += 4) line(s, cx + e[i] + o, cy + e[i + 1] + o, cx + e[i + 2] + o, cy + e[i + 3] + o, col);
  }
}

/** 7x7 pictograms that make a service readable without its label. */
const ICONS: Record<string, string> = {
  market: '0011100 0100010 1111111 1010101 1011101 1010101 1111111',
  shipyard: '0001000 0011100 0011100 0111110 1111111 0101010 0100010',
  contracts: '1111100 1000110 1011101 1000001 1011101 1000001 1111111',
  repair: '0000110 0000011 0000111 0001110 0011100 1111000 1100000',
  bar: '1111111 0100010 0010100 0001000 0001000 0001000 0011100',
  launch: '0001000 0011100 0111110 1101011 0001000 0001000 0001000',
  armory: '0000000 1111111 1111111 1110100 1100000 1100000 0000000', // a pistol
};

export function icon(s: Surf, id: string, x: number, y: number, c: number): void {
  const rows = (ICONS[id] ?? ICONS.launch).split(' ');
  for (let j = 0; j < 7; j++) for (let i = 0; i < 7; i++) if (rows[j][i] === '1') put(s, x + i, y + j, c);
}

export type BlinkFn = (x: number, y: number, c: number, rate: number, ph: number, duty: number, w?: number, h?: number) => void;

/**
 * One race's architecture. Every method paints a structural element in that
 * race's idiom; sets call these instead of drawing columns or arches themselves,
 * so the same set reads as a different building for each race.
 */
export class Kit {
  readonly p: Pal;
  /** Every sign plate put up with this kit, so figures can be kept from standing over them. */
  readonly signs: Rect[] = [];
  constructor(readonly race: number) {
    this.p = PALS[race] ?? PALS[0];
  }

  /** Wall surface pixel at absolute (u, v): the race's cladding pattern. */
  wallPix(u: number, v: number): number {
    const p = this.p;
    switch (this.race) {
      case 0: { // ivory ashlar with gold pilaster lines
        const m = u % 36;
        if (m < 2) return p.trim;
        if (m === 2) return p.dark;
        if (v % 13 === 0) return p.lo;
        if ((v / 13 | 0) & 1 ? u % 18 === 9 : u % 18 === 0) return p.lo;
        return ((u >> 1) + (v >> 1)) % 9 === 0 ? p.hi : p.wall;
      }
      case 1: { // bare riveted plates
        if (u % 22 === 0 || v % 18 === 0) return p.dark;
        if ((u % 22 === 2 || u % 22 === 20) && (v % 18 === 2 || v % 18 === 16)) return p.trim;
        if (u % 22 === 1 || v % 18 === 1) return p.lo;
        return p.wall;
      }
      case 2: { // chitin ribs
        const k = (v + Math.abs((u % 20) - 10)) % 9;
        if (u % 40 === 20 && v % 9 === 4) return p.accent;
        if (k === 0) return p.dark;
        if (k === 1) return p.lo;
        if (k === 8) return p.hi;
        return p.wall;
      }
      case 3: { // big stone blocks, brass band
        const row = (v / 10) | 0, rv = v % 10, o = (u + (row & 1) * 10) % 20;
        if (v % 60 >= 56 && v % 60 < 58) return p.trim;
        if (rv === 0 || o === 0) return p.dark;
        if (rv === 1 || o === 1) return p.hi;
        if (rv === 3 && o === 3) return p.trim;
        return p.wall;
      }
      case 4: { // violet grown wall with glowing vines
        const c = (u / 18) | 0;
        const cx = c * 18 + 9 + Math.round(Math.sin(v * 0.22 + c * 1.7) * 3);
        if (u === cx) return v % 14 === 0 ? p.accent : p.trim;
        if (u === cx + 1) return p.dark;
        return (u * 3 + v * 5) % 11 === 0 ? p.lo : p.wall;
      }
      case 5: { // crystal facets
        const a = (u + v) % 26, b = (u - v + 1040) % 26;
        if (a === 13 && b === 13) return p.accent;
        if (a === 0 || b === 0) return p.trim;
        return ((((u + v) / 26) | 0) + (((u - v + 1040) / 26) | 0)) & 1 ? p.wall : p.lo;
      }
      case 6: { // patched scrap
        if (u % 14 === 0 || v % 11 === 0) return p.dark;
        if (u % 14 === 2 && v % 11 === 2) return p.trim;
        const h = hash2((u / 14) | 0, (v / 11) | 0, 7);
        return h < 0.25 ? p.lo : h < 0.45 ? p.hi : h < 0.55 ? p.trim : p.wall;
      }
      case 7: { // art-deco fans
        const k = (Math.abs((u % 24) - 12) + v) % 12;
        if (k === 0) return p.trim;
        if (k === 1 || u % 24 === 0) return p.dark;
        return p.wall;
      }
      default: { // Ixara honeycomb
        const row = (v / 6) | 0, cu = (u + (row & 1) * 5) % 10;
        if (cu === 5 && v % 6 === 3) return p.accent;
        if (v % 6 === 0 || cu === 0) return p.lo;
        return p.wall;
      }
    }
  }

  /** Clad a rectangle with the race wall, darkening toward its top by `shadeTop` (0..1) and overall by `f`. */
  wall(s: Surf, x0: number, y0: number, w: number, h: number, shadeTop: number, f = 1): void {
    const memo = new Map<number, number>();
    const dk = (c: number, k: number): number => {
      const key = c * 4 + k;
      let d = memo.get(key);
      if (d === undefined) { d = shade(c, k === 0 ? f : f * 0.72); memo.set(key, d); }
      return d;
    };
    x0 = Math.round(x0); y0 = Math.round(y0);
    for (let y = Math.max(0, y0); y < Math.min(s.height, y0 + h); y++) {
      const t = 1 - (y - y0) / Math.max(1, h);
      for (let x = Math.max(0, x0); x < Math.min(s.width, x0 + w); x++) {
        const c = this.wallPix(x, y);
        s.color[y * s.width + x] = dk(c, bayer(x, y) < t * shadeTop ? 1 : 0);
      }
    }
  }

  /**
   * Inside test for the race's opening outline in a w x h box (arch, door,
   * window, alcove). `door` keeps the bottom edge straight.
   */
  inside(x: number, y: number, w: number, h: number, door = false): boolean {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    const fx = x + 0.5, fy = y + 0.5;
    switch (this.race) {
      case 0: { // round arch
        const ry = Math.min(w * 0.5, h * 0.5);
        if (fy >= ry) return true;
        const dx = (fx - w / 2) / (w / 2), dy = (fy - ry) / ry;
        return dx * dx + dy * dy <= 1;
      }
      case 1: { // rectangle with chamfered corners
        const c = Math.max(1, Math.round(Math.min(w, h) * 0.22));
        if (x + y < c || w - 1 - x + y < c) return false;
        if (!door && (x + h - 1 - y < c || w - 1 - x + h - 1 - y < c)) return false;
        return true;
      }
      case 2: { // leaning, asymmetric lancet
        const ht = Math.min(h * 0.6, w * 1.1), ax = w * 0.64;
        if (fy >= ht) {
          if (door) return true;
          const k = (fy - ht) / Math.max(1, h - ht);
          return fx > k * k * w * 0.18;
        }
        const t = Math.sqrt(fy / ht);
        return fx >= ax - ax * t && fx <= ax + (w - ax) * t;
      }
      case 3: { // heavy trapezoid
        const inset = Math.round((1 - fy / h) * w * 0.1);
        return x >= inset && x < w - inset;
      }
      case 4: { // grown oval / egg
        const cy = h * 0.5;
        const dx = (fx - w / 2) / (w / 2);
        if (door && fy > cy) return Math.abs(dx) <= 1 - 0.04 * Math.sin(fy * 0.6);
        const dy = (fy - cy) / (fy < cy ? cy : h - cy);
        return dx * dx + dy * dy <= 1 + 0.08 * Math.sin(fy * 0.7 + fx * 0.2);
      }
      case 5: { // crystal: pointed gable top, pointed foot
        const g = Math.min(w * 0.55, h * 0.35);
        const hw = w / 2, d = Math.abs(fx - hw);
        if (fy < g && d > hw * (fy / g)) return false;
        const g2 = Math.min(w * 0.3, h * 0.18);
        if (!door && fy > h - g2 && d > hw * ((h - fy) / g2)) return false;
        return true;
      }
      case 6: { // wonky scrap cut with a chopped corner
        const l = (hash2(0, y >> 2, w + h) * 3) | 0, r = (hash2(1, y >> 2, w + h) * 3) | 0;
        const t = (hash2(x >> 2, 2, w + h) * 3) | 0;
        if (x < l || x >= w - r || y < t) return false;
        if (x + y < Math.min(w, h) * 0.28) return false;
        return true;
      }
      case 7: { // stepped deco crown
        const sh = Math.max(2, Math.round(h * 0.09));
        for (let k = 0; k < 3; k++) if (fy < (k + 1) * sh && Math.abs(fx - w / 2) > w / 2 - (3 - k) * w * 0.11) return false;
        return true;
      }
      default: { // hexagon, pointed at the sides
        const dy = Math.abs(fy - h / 2) / (h / 2);
        if (door && fy > h / 2) return true;
        return Math.abs(fx - w / 2) <= w / 2 - Math.min(w, h) * 0.3 * dy;
      }
    }
  }

  /**
   * Frame an opening of this race's shape: `fill` paints the inside (it may
   * paint the whole rect; everything outside the shape is restored), then the
   * frame and the race's ornament go on top.
   */
  opening(s: Surf, r: Rect, fill: ((s: Surf, r: Rect) => void) | null, thick = 2, door = false, ornament = true): void {
    const x0 = Math.round(r.x), y0 = Math.round(r.y), w = Math.round(r.w), h = Math.round(r.h);
    const save = new Uint32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) save[y * w + x] = get(s, x0 + x, y0 + y);
    if (fill) fill(s, { x: x0, y: y0, w, h });
    const p = this.p, t = thick;
    const hi = shade(p.trim, 1.25), lo = shade(p.trim, 0.7);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const sx = x0 + x, sy = y0 + y;
      if (sx < 0 || sy < 0 || sx >= s.width || sy >= s.height) continue;
      if (!this.inside(x, y, w, h, door)) { s.color[sy * s.width + sx] = save[y * w + x]; continue; }
      const inner = this.inside(x - t, y - t, w - 2 * t, door ? h - t : h - 2 * t, door);
      if (inner) continue;
      const edge = !this.inside(x - 1, y, w, h, door) || !this.inside(x + 1, y, w, h, door) || !this.inside(x, y - 1, w, h, door) || (!door && !this.inside(x, y + 1, w, h, door));
      const inEdge = this.inside(x - t - 1, y - t, w - 2 * t, door ? h - t : h - 2 * t, door) !== this.inside(x - t + 1, y - t, w - 2 * t, door ? h - t : h - 2 * t, door);
      s.color[sy * s.width + sx] = edge ? INK : inEdge && x > w / 2 ? hi : x < w / 3 && !inEdge ? hi : x > (w * 2) / 3 ? lo : p.trim;
    }
    if (ornament) this.ornament(s, { x: x0, y: y0, w, h }, door);
  }

  /** The race's decoration around an opening (keystone, bolts, spikes, lintel, vines, shard, patches, fan, cells). */
  ornament(s: Surf, r: Rect, door: boolean): void {
    const p = this.p, cx = r.x + (r.w >> 1), big = r.w >= 20;
    switch (this.race) {
      case 0: {
        rect(s, cx - 2, r.y - 1, 5, 5, INK); rect(s, cx - 1, r.y, 3, 4, p.accent); put(s, cx, r.y, WHITE);
        if (big) for (let k = -2; k <= 2; k++) { const a = -Math.PI / 2 + k * 0.42; line(s, cx + Math.cos(a) * 5, r.y - 2 + Math.sin(a) * 3, cx + Math.cos(a) * 9, r.y - 2 + Math.sin(a) * 6, p.trim); }
        break;
      }
      case 1: {
        const c = Math.max(1, Math.round(Math.min(r.w, r.h) * 0.22));
        for (const [bx, by] of [[r.x + c + 1, r.y + 1], [r.x + r.w - c - 2, r.y + 1], [r.x + 1, r.y + c + 1], [r.x + r.w - 2, r.y + c + 1]]) put(s, bx, by, p.accent);
        if (door) rect(s, r.x + 2, r.y + r.h - 1, r.w - 4, 1, shade(p.accent, 0.8));
        break;
      }
      case 2: {
        const ax = r.x + Math.round(r.w * 0.64);
        spike(s, ax, r.y + 1, 2, 6, INK); spike(s, ax, r.y + 1, 1, 5, p.trim);
        if (big) { spike(s, ax - 7, r.y + 5, 1, 5, INK); spike(s, ax - 7, r.y + 5, 1, 4, p.trim); }
        for (let k = 0; k < 3; k++) { const dx = r.x + 2 + ((hash2(k, r.x, r.y) * (r.w - 4)) | 0); rect(s, dx, r.y + (r.h >> 2) + k * 3, 1, 2 + k, p.accent); }
        break;
      }
      case 3: {
        rect(s, r.x - 4, r.y - 5, r.w + 8, 6, INK);
        rect(s, r.x - 3, r.y - 4, r.w + 6, 4, p.wall);
        rect(s, r.x - 3, r.y - 4, r.w + 6, 1, p.hi);
        rect(s, r.x - 3, r.y - 1, r.w + 6, 1, p.trim);
        for (let x = r.x - 1; x < r.x + r.w + 2; x += 5) put(s, x, r.y - 2, p.trim);
        break;
      }
      case 4: {
        for (let x = r.x - 2; x < r.x + r.w + 2; x++) {
          const yy = r.y + Math.round(2 + Math.sin((x - r.x) * 0.35) * 1.5 + Math.abs(x - cx) * 0.15);
          put(s, x, yy, shade(p.accent, 0.55));
          if (hash2(x, 3, r.y) < 0.12) rect(s, x, yy + 1, 1, 2 + ((hash2(x, 4, r.y) * 4) | 0), shade(p.accent, 0.45));
        }
        disc(s, cx, r.y + 1, 1, p.accent);
        break;
      }
      case 5: {
        const y = r.y - 6;
        put(s, cx, y - 2, p.light); rect(s, cx - 1, y - 1, 3, 1, p.accent); rect(s, cx - 2, y, 5, 1, p.trim); rect(s, cx - 1, y + 1, 3, 1, p.accent); put(s, cx, y + 2, p.light);
        break;
      }
      case 6: {
        const n = big ? 3 : 2;
        for (let k = 0; k < n; k++) {
          const px = r.x - 2 + ((hash2(k, 9, r.x) * (r.w - 2)) | 0), py = r.y - 1 + ((hash2(k, 8, r.y) * (r.h - 6)) | 0);
          const pc = [hex(0x8a6a40), hex(0x5a6a6a), hex(0x9a5030)][k % 3];
          rect(s, px - 1, py - 1, 7, 6, INK); rect(s, px, py, 5, 4, pc); put(s, px + 1, py + 1, shade(pc, 1.3)); put(s, px + 3, py + 2, shade(pc, 1.3));
        }
        break;
      }
      case 7: {
        for (let k = -3; k <= 3; k++) line(s, cx, r.y - 1, cx + k * 3, r.y - 6 + Math.abs(k), k & 1 ? p.trim : shade(p.trim, 0.7));
        rect(s, cx - 1, r.y - 3, 3, 2, p.accent);
        break;
      }
      default: {
        const yv = r.y + (r.h >> 1);
        put(s, r.x, yv, p.accent); put(s, r.x + r.w - 1, yv, p.accent);
        put(s, r.x + Math.round(Math.min(r.w, r.h) * 0.3), r.y, p.accent); put(s, r.x + r.w - 1 - Math.round(Math.min(r.w, r.h) * 0.3), r.y, p.accent);
        break;
      }
    }
  }

  /**
   * Window: frame of the race's shape around `view` (which paints what is
   * outside), mullions in the race's pattern on the `glass` surface (they stay in
   * front of things moving past outside). Mullions skip the `clear` rect.
   */
  window(s: Surf, glass: Surf, r: Rect, view: (s: Surf, r: Rect) => void, clear?: Rect | null, thick = 3): void {
    this.opening(s, r, view, thick, false, true);
    const p = this.p, t = thick;
    const iw = r.w - 2 * t, ih = r.h - 2 * t, ix = r.x + t, iy = r.y + t;
    const mc = p.trim, mh = shade(p.trim, 1.2), ml = shade(p.trim, 0.6);
    const m = (x: number, y: number, c: number): void => {
      if (!this.inside(x - ix, y - iy, iw, ih)) return;
      if (clear && x >= clear.x && x < clear.x + clear.w && y >= clear.y && y < clear.y + clear.h) return;
      put(glass, x, y, c);
    };
    const vbar = (x: number, w: number): void => { for (let y = iy; y < iy + ih; y++) for (let i = 0; i < w; i++) m(x + i, y, i === 0 ? mh : i === w - 1 ? ml : mc); };
    const hbar = (y: number, h: number): void => { for (let x = ix; x < ix + iw; x++) for (let i = 0; i < h; i++) m(x, y + i, i === 0 ? mh : i === h - 1 ? ml : mc); };
    const segs = (x0: number, y0: number, x1: number, y1: number, c: number): void => {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0;
      for (let i = 0; i <= n; i++) { const xx = Math.round(x0 + ((x1 - x0) * i) / Math.max(1, n)), yy = Math.round(y0 + ((y1 - y0) * i) / Math.max(1, n)); m(xx, yy, c); m(xx + 1, yy, ml); }
    };
    const cx = ix + iw / 2;
    switch (this.race) {
      case 0: { // sunburst fan in the arch, slim verticals below
        const ry = Math.min(iw * 0.5, ih * 0.5), cy = iy + ry;
        for (let k = 1; k < 6; k++) { const a = Math.PI + (k * Math.PI) / 6; segs(cx, cy, cx + Math.cos(a) * iw, cy + Math.sin(a) * iw, mc); }
        hbar(Math.round(cy), 2);
        const nv = Math.max(1, Math.round(iw / 50));
        for (let k = 1; k <= nv; k++) vbar(Math.round(ix + (iw * k) / (nv + 1)), 2);
        for (let a = Math.PI; a <= TAU; a += 0.04) m(Math.round(cx + Math.cos(a) * ry * 0.35), Math.round(cy + Math.sin(a) * ry * 0.35), mh);
        break;
      }
      case 1: { // slits: heavy horizontal slats
        const gap = Math.max(7, Math.round(ih / 4));
        for (let y = iy + gap; y < iy + ih - 3; y += gap) hbar(y, 3);
        break;
      }
      case 2: { // irregular resin web
        for (let k = 0; k < 5; k++) {
          const ax = ix + hash2(k, 1, r.x) * iw, ay = iy + hash2(k, 2, r.y) * ih;
          const bx = ix + hash2(k, 3, r.x) * iw, by = iy + hash2(k, 4, r.y) * ih;
          segs(ax, ay, bx, by, k & 1 ? shade(p.accent, 0.6) : mc);
        }
        break;
      }
      case 3: { // heavy grid
        const nv = Math.max(1, Math.round(iw / 40)), nh = Math.max(1, Math.round(ih / 26));
        for (let k = 1; k <= nv; k++) vbar(Math.round(ix + (iw * k) / (nv + 1)) - 2, 4);
        for (let k = 1; k <= nh; k++) hbar(Math.round(iy + (ih * k) / (nh + 1)) - 1, 3);
        break;
      }
      case 4: { // branching veins
        for (let k = 0; k < 3; k++) {
          let x = ix + iw * (0.2 + k * 0.3), y = iy + ih;
          for (let st = 0; st < ih * 1.2; st++) {
            x += Math.sin(st * 0.12 + k * 2) * 0.8; y -= 1;
            m(Math.round(x), Math.round(y), mc); m(Math.round(x) + 1, Math.round(y), ml);
            if (st % 17 === 9) segs(x, y, x + (k - 1 || 1) * 8, y - 6, shade(p.accent, 0.5));
          }
        }
        break;
      }
      case 5: { // diagonal facet lattice
        const step = Math.max(18, Math.round(iw / 4));
        for (let o = -ih; o < iw + ih; o += step) { segs(ix + o, iy, ix + o + ih * 0.6, iy + ih, mc); segs(ix + o + ih * 0.6, iy, ix + o, iy + ih, shade(p.accent, 0.7)); }
        break;
      }
      case 6: { // one crooked cross bar and taped cracks
        vbar(Math.round(ix + iw * 0.42), 3);
        segs(ix, iy + ih * 0.55, ix + iw, iy + ih * 0.48, mc);
        segs(ix, iy + ih * 0.55 + 1, ix + iw, iy + ih * 0.48 + 1, mc);
        for (let k = 0; k < 2; k++) { const tx = ix + iw * (0.15 + k * 0.6), ty = iy + ih * 0.25; segs(tx - 4, ty - 3, tx + 4, ty + 3, hex(0xc8b890)); segs(tx - 4, ty + 3, tx + 4, ty - 3, hex(0xc8b890)); }
        break;
      }
      case 7: { // deco fan from the sill
        const by = iy + ih;
        for (let k = 1; k < 8; k++) { const a = Math.PI + (k * Math.PI) / 8; segs(cx, by, cx + Math.cos(a) * iw, by + Math.sin(a) * iw, k & 1 ? mc : p.accent); }
        break;
      }
      default: { // honeycomb
        const hw = 14, hh = 12;
        for (let y = iy; y < iy + ih; y++) for (let x = ix; x < ix + iw; x++) {
          const row = Math.floor((y - iy) / hh), u = (x - ix + (row & 1) * (hw >> 1)) % hw, v = (y - iy) % hh;
          if (v === 0 || (u === 0 && v < hh)) m(x, y, v === 0 ? mc : ml);
        }
        break;
      }
    }
  }

  /** A load-bearing pier from y0 (top) to y1 (floor), `w` wide at x. */
  column(s: Surf, x: number, y0: number, y1: number, w: number, blink?: BlinkFn): void {
    const p = this.p;
    x = Math.round(x); y0 = Math.round(y0); y1 = Math.round(y1);
    const h = y1 - y0;
    switch (this.race) {
      case 0: { // fluted ivory column, gold capital and plinth
        rect(s, x - 1, y0, w + 2, h, INK);
        for (let i = 0; i < w; i++) rect(s, x + i, y0, 1, h, i === 0 ? p.hi : i === w - 1 ? p.dark : i % 3 === 2 ? p.lo : p.wall);
        for (const [yy, hh] of [[y0, 4], [y1 - 4, 4]]) {
          rect(s, x - 3, yy - 1, w + 6, hh + 2, INK);
          rect(s, x - 2, yy, w + 4, hh, p.trim);
          rect(s, x - 2, yy, w + 4, 1, shade(p.trim, 1.3));
          rect(s, x - 2, yy + hh - 1, w + 4, 1, shade(p.trim, 0.7));
        }
        put(s, x - 2, y0 + 4, p.trim); put(s, x + w + 1, y0 + 4, p.trim);
        break;
      }
      case 1: { // I-beam with bolts and a pale edge light
        rect(s, x - 1, y0, w + 2, h, INK);
        rect(s, x, y0, w, h, p.lo);
        rect(s, x + 2, y0, w - 4, h, shade(p.wall, 0.7));
        rect(s, x, y0, 1, h, p.trim);
        rect(s, x + w - 1, y0, 1, h, p.dark);
        for (let y = y0 + 4; y < y1 - 2; y += 9) { put(s, x + 1, y, p.trim); put(s, x + w - 2, y, p.trim); }
        rect(s, x + (w >> 1), y0 + 3, 1, h - 6, shade(p.accent, 0.75));
        if (blink) blink(x + (w >> 1), y0 + 3, p.accent, 0.2, x * 0.01, 0.97, 1, Math.max(1, h - 6));
        break;
      }
      case 2: { // bowed chitin rib with spurs
        for (let y = y0; y < y1; y++) {
          const t = (y - y0) / Math.max(1, h);
          const bow = Math.round(Math.sin(t * Math.PI) * w * 0.45);
          const ww = Math.max(2, Math.round(w * (0.55 + 0.45 * t)));
          const xx = x + bow + ((w - ww) >> 1);
          rect(s, xx - 1, y, ww + 2, 1, INK);
          const band = (y - y0) % 7;
          rect(s, xx, y, ww, 1, band === 0 ? p.dark : band === 1 ? p.hi : p.trim);
          put(s, xx + ww - 1, y, p.dark);
          if ((y - y0) % 16 === 8) { for (let k = 1; k <= 4; k++) put(s, xx + ww + k, y - (k >> 1), k === 4 ? p.light : p.trim); }
        }
        break;
      }
      case 3: { // massive square stone pier, brass bands, hazard skirt
        const ww = Math.round(w * 1.4), xx = x - ((ww - w) >> 1);
        rect(s, xx - 1, y0, ww + 2, h, INK);
        for (let y = y0; y < y1; y++) for (let i = 0; i < ww; i++) {
          const rv = (y - y0) % 9, o = (i + (((y - y0) / 9) & 1) * (ww >> 1)) % ww;
          put(s, xx + i, y, rv === 0 || o === 0 ? p.dark : i === 0 || rv === 1 ? p.hi : i === ww - 1 ? p.lo : p.wall);
        }
        for (const yy of [y0 + Math.round(h * 0.3), y0 + Math.round(h * 0.65)]) {
          rect(s, xx - 1, yy, ww + 2, 3, p.trim);
          rect(s, xx - 1, yy, ww + 2, 1, shade(p.trim, 1.3));
          for (let i = xx + 1; i < xx + ww; i += 3) put(s, i, yy + 1, shade(p.trim, 0.6));
        }
        for (let y = y1 - 6; y < y1; y++) for (let i = 0; i < ww; i++) put(s, xx + i, y, ((i + y) >> 1) & 1 ? HAZ : INK);
        break;
      }
      case 4: { // twisting grown trunk with pods
        for (let y = y0; y < y1; y++) {
          const t = (y - y0) / Math.max(1, h);
          const flare = t < 0.12 ? (0.12 - t) * w * 3 : t > 0.88 ? (t - 0.88) * w * 3 : 0;
          const ww = Math.round(w * 0.7 + flare);
          const off = Math.round(Math.sin(y * 0.09) * 2);
          const xx = x + ((w - ww) >> 1) + off;
          rect(s, xx - 1, y, ww + 2, 1, INK);
          rect(s, xx, y, ww, 1, p.trim);
          put(s, xx + 1, y, shade(p.trim, 1.3));
          put(s, xx + ww - 2, y, p.dark);
          const sx = xx + Math.round((ww - 1) * (0.5 + 0.5 * Math.sin(y * 0.18)));
          put(s, sx, y, shade(p.trim, 0.65));
        }
        for (let k = 0; k < Math.floor(h / 30); k++) {
          const py = y0 + 14 + k * 30 + ((hash2(x, k, 2) * 8) | 0), px = x + (k & 1 ? w : -1);
          disc(s, px, py, 2, INK); disc(s, px, py, 1, p.accent); put(s, px, py - 1, p.light);
          if (blink) blink(px, py, p.light, 0.4, hash2(x, k, 5), 0.5);
        }
        break;
      }
      case 5: { // faceted crystal prism with a floating shard
        rect(s, x - 1, y0, w + 2, h, INK);
        const a = Math.max(1, Math.round(w * 0.3)), b = Math.max(1, Math.round(w * 0.45));
        rect(s, x, y0, a, h, p.hi);
        rect(s, x + a, y0, b, h, p.wall);
        rect(s, x + a + b, y0, w - a - b, h, p.dark);
        rect(s, x + a, y0, 1, h, p.accent);
        for (let y = y0 + 6; y < y1; y += 19) line(s, x, y, x + w - 1, y + 4, shade(p.trim, 1.2));
        const sy = y0 - 9;
        spike(s, x + (w >> 1), sy + 4, 2, 5, INK); spike(s, x + (w >> 1), sy + 4, 1, 4, p.accent);
        put(s, x + (w >> 1), sy + 5, p.accent); put(s, x + (w >> 1), sy + 6, p.trim);
        break;
      }
      case 6: { // scrap lattice girder with patches and a cable
        rect(s, x - 1, y0, w + 2, h, INK);
        rect(s, x, y0, w, h, shade(p.wall, 0.6));
        rect(s, x, y0, 2, h, p.metal); rect(s, x + w - 2, y0, 2, h, shade(p.metal, 0.7));
        for (let y = y0; y < y1 - 6; y += 8) { line(s, x + 2, y, x + w - 3, y + 7, shade(p.metal, 0.85)); line(s, x + w - 3, y, x + 2, y + 7, shade(p.metal, 0.6)); }
        for (let k = 0; k < Math.floor(h / 26); k++) {
          const py = y0 + 6 + k * 26 + ((hash2(x, k, 1) * 10) | 0), pc = [p.trim, hex(0x5a6a6a), hex(0x9a5030)][k % 3];
          rect(s, x - 1, py - 1, w + 2, 8, INK); rect(s, x, py, w, 6, pc); put(s, x + 1, py + 1, shade(pc, 1.4)); put(s, x + w - 2, py + 4, shade(pc, 1.4));
        }
        for (let y = y0; y < y1; y++) put(s, x + w + 1 + Math.round(Math.sin(y * 0.3) * 1), y, hex(0x2a2a2a));
        break;
      }
      case 7: { // deco pilaster: lacquer shaft, gilt flutes, stepped capital
        rect(s, x - 1, y0, w + 2, h, INK);
        rect(s, x, y0, w, h, p.dark);
        for (let i = 2; i < w - 1; i += 3) rect(s, x + i, y0 + 8, 1, h - 16, p.trim);
        for (let k = 0; k < 3; k++) {
          const ww = w + 2 + k * 2;
          rect(s, x - 1 - k, y0 + 6 - k * 2, ww, 2, k & 1 ? p.wall : p.trim);
          rect(s, x - 1 - k, y1 - 8 + k * 2, ww, 2, k & 1 ? p.wall : p.trim);
        }
        break;
      }
      default: { // stacked identical hex modules
        const mh = Math.max(8, Math.round(w * 0.8));
        rect(s, x, y0, w, h, INK);
        for (let y = y0; y < y1; y += mh) {
          for (let j = 0; j < mh && y + j < y1; j++) {
            const d = Math.abs(j - mh / 2) / (mh / 2);
            const inset = Math.round(d * w * 0.25);
            rect(s, x + inset, y + j, w - 2 * inset, 1, j === 0 || j === mh - 1 ? p.lo : p.wall);
            put(s, x + inset, y + j, p.hi);
          }
          disc(s, x + (w >> 1), y + (mh >> 1), 1, p.accent);
        }
        break;
      }
    }
  }

  /** A horizontal structural member (lintel, girder, cornice) from x0 to x1, top at y, h tall. */
  beam(s: Surf, x0: number, x1: number, y: number, h: number): void {
    const p = this.p, w = x1 - x0;
    x0 = Math.round(x0); y = Math.round(y);
    rect(s, x0, y - 1, w, h + 2, INK);
    switch (this.race) {
      case 0: // entablature with dentils
        rect(s, x0, y, w, h, p.wall); rect(s, x0, y, w, 1, p.hi); rect(s, x0, y + h - 2, w, 2, p.trim);
        for (let x = x0 + 1; x < x1; x += 4) rect(s, x, y + h - 4, 2, 2, p.lo);
        break;
      case 1: // plain girder with bolts
        rect(s, x0, y, w, h, p.lo); rect(s, x0, y, w, 1, p.trim); rect(s, x0, y + h - 1, w, 1, p.dark);
        for (let x = x0 + 3; x < x1; x += 9) put(s, x, y + (h >> 1), p.trim);
        break;
      case 2: // sagging chitin rib
        for (let x = x0; x < x1; x++) {
          const sag = Math.round(Math.sin(((x - x0) / Math.max(1, w)) * Math.PI) * 2);
          rect(s, x, y - 1 + sag, 1, h + 2, INK);
          rect(s, x, y + sag, 1, h, (x - x0) % 9 === 0 ? p.dark : p.trim);
          put(s, x, y + sag, p.hi);
          if ((x - x0) % 23 === 11) { put(s, x, y + sag + h, p.trim); put(s, x, y + sag + h + 1, p.accent); }
        }
        break;
      case 3: // riveted stone lintel with brass edge
        rect(s, x0, y, w, h, p.wall); rect(s, x0, y, w, 1, p.hi);
        rect(s, x0, y + h - 2, w, 2, p.trim);
        for (let x = x0 + 9; x < x1; x += 18) rect(s, x, y, 1, h - 2, p.dark);
        for (let x = x0 + 2; x < x1; x += 4) put(s, x, y + h - 2, shade(p.trim, 1.3));
        break;
      case 4: // sinuous branch
        for (let x = x0; x < x1; x++) {
          const o = Math.round(Math.sin(x * 0.07) * 2);
          rect(s, x, y + o, 1, h, p.trim); put(s, x, y + o, shade(p.trim, 1.3)); put(s, x, y + o + h - 1, p.dark);
          if (hash2(x, 1, y) < 0.05) rect(s, x, y + o + h, 1, 2 + ((hash2(x, 2, y) * 6) | 0), shade(p.accent, 0.6));
        }
        break;
      case 5: // crystal bar with facet glints
        rect(s, x0, y, w, h, p.wall); rect(s, x0, y, w, Math.max(1, h >> 1), p.hi); rect(s, x0, y + h - 1, w, 1, p.dark);
        for (let x = x0 + 5; x < x1; x += 13) { line(s, x, y, x + 3, y + h - 1, p.accent); }
        break;
      case 6: // mismatched patched girder
        for (let x = x0; x < x1; x += 11) {
          const c = [p.metal, p.trim, hex(0x5a6a6a), hex(0x8a5030)][(hash2(x, y, 3) * 4) | 0];
          const dy = (hash2(x, y, 4) * 2) | 0;
          rect(s, x, y + dy, Math.min(12, x1 - x), h - dy, c); put(s, x + 1, y + dy + 1, shade(c, 1.4)); rect(s, x, y + dy, 1, h - dy, INK);
        }
        break;
      case 7: // stepped gilt cornice
        rect(s, x0, y, w, h, p.dark);
        rect(s, x0, y, w, 2, p.trim); rect(s, x0, y + h - 2, w, 1, p.trim);
        for (let x = x0 + 2; x < x1; x += 6) rect(s, x, y + 3, 1, h - 6, shade(p.trim, 0.7));
        break;
      default: // row of hex cells
        rect(s, x0, y, w, h, p.lo);
        for (let x = x0; x < x1; x += 8) { rect(s, x + 1, y + 1, 6, h - 2, p.wall); put(s, x + 4, y + (h >> 1), p.accent); }
        break;
    }
  }

  /** Railing with its foot on row y and `h` tall, from x0 to x1. */
  railing(s: Surf, x0: number, x1: number, y: number, h: number): void {
    const p = this.p, top = y - h;
    x0 = Math.round(x0); x1 = Math.round(x1); y = Math.round(y);
    switch (this.race) {
      case 0: { // balustrade
        rect(s, x0, top - 1, x1 - x0, 3, INK); rect(s, x0, top, x1 - x0, 1, p.hi);
        rect(s, x0, y - 1, x1 - x0, 2, p.trim);
        for (let x = x0 + 1; x < x1 - 1; x += 3) for (let yy = top + 1; yy < y - 1; yy++) {
          const t = (yy - top) / h, ww = t > 0.3 && t < 0.75 ? 2 : 1;
          rect(s, x, yy, ww, 1, ww > 1 ? p.wall : p.lo);
        }
        break;
      }
      case 1: // thin tube rails, sparse posts, pale toe light
        rect(s, x0, top, x1 - x0, 1, p.trim); rect(s, x0, top + 1, x1 - x0, 1, INK);
        rect(s, x0, top + (h >> 1), x1 - x0, 1, p.lo);
        for (let x = x0; x < x1; x += 12) rect(s, x, top, 1, h, p.trim);
        rect(s, x0, y - 1, x1 - x0, 1, shade(p.accent, 0.7));
        break;
      case 2: // bone posts with hooks
        rect(s, x0, top, x1 - x0, 1, p.trim);
        for (let x = x0; x < x1; x++) if (((x - x0) % 7) === 3) { put(s, x, top - 1, p.trim); put(s, x + 1, top - 2, p.light); }
        for (let x = x0 + 2; x < x1; x += 7) for (let yy = top; yy < y; yy++) put(s, x + Math.round(Math.sin((yy - top) * 0.5) * 0.6), yy, (yy & 1) ? p.trim : p.dark);
        break;
      case 3: // solid plate parapet with hazard top
        rect(s, x0, top - 1, x1 - x0, h + 1, INK);
        rect(s, x0, top + 2, x1 - x0, h - 2, p.lo);
        for (let x = x0; x < x1; x++) for (let yy = top; yy < top + 2; yy++) put(s, x, yy, ((x + yy) >> 1) & 1 ? HAZ : INK);
        for (let x = x0 + 2; x < x1; x += 6) put(s, x, top + 3, p.trim);
        break;
      case 4: // vine rail
        for (let x = x0; x < x1; x++) {
          const yy = top + Math.round(Math.sin(x * 0.25) * 1.5);
          put(s, x, yy, p.trim); put(s, x, yy + 1, p.dark);
          if (x % 9 === 0) for (let k = yy + 2; k < y; k++) put(s, x + Math.round(Math.sin(k * 0.6)), k, p.trim);
          if (x % 13 === 6) put(s, x, yy - 1, p.accent);
        }
        break;
      case 5: // glass panels with cyan top edge
        for (let x = x0; x < x1; x++) for (let yy = top; yy < y; yy++) if (bayer(x, yy) < 0.25) put(s, x, yy, mix(get(s, x, yy), p.accent, 0.5));
        rect(s, x0, top, x1 - x0, 1, p.accent);
        for (let x = x0; x < x1; x += 16) { rect(s, x, top - 2, 1, h + 2, p.trim); put(s, x, top - 3, p.light); }
        break;
      case 6: { // pipe top, mesh here, plate there
        rect(s, x0, top, x1 - x0, 2, p.metal); rect(s, x0, top + 2, x1 - x0, 1, INK);
        for (let x = x0; x < x1; x += 14) {
          const kind = (hash2(x, y, 9) * 3) | 0, ww = Math.min(14, x1 - x);
          if (kind === 0) for (let yy = top + 3; yy < y; yy++) for (let i = 0; i < ww; i++) { if (((i + yy) & 3) === 0 || ((i - yy) & 3) === 0) put(s, x + i, yy, shade(p.metal, 0.7)); }
          else if (kind === 1) { rect(s, x, top + 3, ww - 1, h - 3, [p.trim, hex(0x5a6a6a)][(hash2(x, 2, 2) * 2) | 0]); put(s, x + 1, top + 4, p.hi); }
          rect(s, x, top, 1, h, INK);
        }
        break;
      }
      case 7: // gilt scrolls
        rect(s, x0, top - 1, x1 - x0, 2, p.dark); rect(s, x0, top, x1 - x0, 1, p.trim);
        rect(s, x0, y - 1, x1 - x0, 1, p.trim);
        for (let x = x0 + 4; x < x1 - 3; x += 8) { arc(s, x, top + (h >> 1), 2, Math.max(1, (h >> 1) - 2), p.trim); put(s, x, top + (h >> 1), p.accent); }
        break;
      default: // hex mesh
        rect(s, x0, top, x1 - x0, 1, p.wall);
        for (let x = x0; x < x1; x++) for (let yy = top + 1; yy < y; yy++) {
          const row = ((yy - top) / 3) | 0, u = (x + (row & 1) * 2) % 4;
          if ((yy - top) % 3 === 0 || u === 0) put(s, x, yy, p.lo);
        }
        break;
    }
  }

  /** A light fixture hung (or mounted) at (x, y); its glow is baked and its flame/flicker is a blink. */
  lamp(s: Surf, x: number, y: number, blink: BlinkFn, drop = 6): void {
    const p = this.p, l = p.light;
    x = Math.round(x); y = Math.round(y);
    const by = y + drop;
    switch (this.race) {
      case 0: // sun disc with rays
        rect(s, x, y, 1, drop, p.trim);
        glow(s, x, by + 3, 14, 10, l, 0.5);
        for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; line(s, x + Math.cos(a) * 3, by + 3 + Math.sin(a) * 3, x + Math.cos(a) * 5, by + 3 + Math.sin(a) * 5, p.trim); }
        disc(s, x, by + 3, 2, l); put(s, x, by + 3, WHITE);
        blink(x - 1, by + 2, WHITE, 0.3, x * 0.07, 0.9, 3, 3);
        break;
      case 1: // pale strip panel
        rect(s, x - 6, y - 1, 13, 4, INK); rect(s, x - 5, y, 11, 2, p.light);
        glow(s, x, y + 6, 16, 8, l, 0.35);
        break;
      case 2: // amber resin globe with a drip
        rect(s, x, y, 1, drop, p.dark);
        glow(s, x, by + 3, 12, 9, l, 0.45);
        disc(s, x, by + 3, 3, INK); disc(s, x, by + 3, 2, p.accent); put(s, x - 1, by + 2, l);
        rect(s, x, by + 6, 1, 2, p.accent);
        blink(x - 1, by + 3, l, 0.7, x * 0.13, 0.6, 2, 1);
        break;
      case 3: // caged industrial bulb
        rect(s, x, y, 1, drop, p.dark);
        glow(s, x, by + 4, 14, 10, l, 0.45);
        rect(s, x - 3, by, 7, 1, p.trim);
        rect(s, x - 2, by + 1, 5, 4, l); put(s, x, by + 2, WHITE);
        for (let k = -2; k <= 2; k += 2) rect(s, x + k, by + 1, 1, 4, INK);
        rect(s, x - 2, by + 5, 5, 1, p.trim);
        break;
      case 4: // glowing seed pod on a vine
        for (let k = 0; k < drop; k++) put(s, x + Math.round(Math.sin(k * 0.8)), y + k, p.trim);
        glow(s, x, by + 3, 12, 10, p.accent, 0.45);
        ell(s, x, by + 3, 2, 3, INK); ell(s, x, by + 3, 1, 2, p.accent); put(s, x, by + 2, l);
        blink(x, by + 3, l, 0.35, x * 0.11, 0.5);
        break;
      case 5: // floating shard with cyan light
        glow(s, x, by, 12, 10, p.accent, 0.45);
        put(s, x, by - 3, l); rect(s, x - 1, by - 2, 3, 2, p.accent); rect(s, x - 1, by, 3, 1, p.trim); put(s, x, by + 1, p.accent); put(s, x, by + 2, p.trim);
        blink(x, by - 2, WHITE, 0.5, x * 0.05, 0.3);
        break;
      case 6: // bare bulb on a cable under a scrap shade
        line(s, x, y, x + 1, by, hex(0x1a1a1a));
        glow(s, x + 1, by + 4, 14, 11, l, 0.45);
        rect(s, x - 2, by, 7, 2, p.metal); put(s, x - 2, by + 1, INK); put(s, x + 4, by + 1, INK);
        rect(s, x, by + 2, 3, 2, l);
        blink(x, by + 2, WHITE, 3.1, x * 0.21, 0.85, 3, 2);
        break;
      case 7: { // chandelier
        rect(s, x, y, 1, drop, p.trim);
        glow(s, x, by + 4, 16, 10, l, 0.5);
        rect(s, x - 5, by + 3, 11, 1, p.trim); rect(s, x - 3, by + 5, 7, 1, p.trim);
        for (let k = -5; k <= 5; k += 2) put(s, x + k, by + 2, l);
        for (let k = -3; k <= 3; k += 2) put(s, x + k, by + 6, p.accent);
        put(s, x, by + 8, p.accent);
        blink(x - 5, by + 2, WHITE, 0.9, x * 0.03, 0.3, 11, 1);
        break;
      }
      default: // teal hex cell
        glow(s, x, y + 4, 12, 8, p.accent, 0.4);
        rect(s, x - 3, y + 1, 7, 6, INK); rect(s, x - 2, y + 2, 5, 4, p.accent); put(s, x - 3, y + 3, p.wall); put(s, x + 3, y + 3, p.wall); put(s, x, y + 3, l);
        break;
    }
  }

  /** A sign plate centred at cx with its top at y: race frame, text, and optional service pictogram. */
  sign(s: Surf, cx: number, y: number, text: string, c: number, id?: string): Rect {
    const p = this.p;
    const tw = textWidth(text), iw = id ? 9 : 0;
    const w = tw + 6 + iw, h = 9;
    const x = Math.round(cx - w / 2);
    y = Math.round(y);
    this.signs.push({ x: x - 4, y: y - 4, w: w + 8, h: h + 6 });
    const bg = mix(INK, c, 0.08);
    switch (this.race) {
      case 0: // gold frame with a pediment
        rect(s, x - 1, y - 1, w + 2, h + 2, INK); rect(s, x, y, w, h, p.trim); rect(s, x + 1, y + 1, w - 2, h - 2, bg);
        spike(s, Math.round(cx), y - 1, 4, 3, INK); spike(s, Math.round(cx), y - 1, 3, 2, p.trim);
        break;
      case 1: // bare plate, bolts, pale underline
        rect(s, x - 1, y - 1, w + 2, h + 2, INK); rect(s, x, y, w, h, bg); frame(s, x, y, w, h, p.trim);
        put(s, x + 1, y + 1, p.accent); put(s, x + w - 2, y + 1, p.accent);
        rect(s, x + 2, y + h, w - 4, 1, shade(p.accent, 0.7));
        break;
      case 2: // chamfered plate with spurs
        rect(s, x - 1, y, w + 2, h, INK); rect(s, x, y - 1, w, h + 2, INK); rect(s, x, y, w, h, shade(p.trim, 0.8)); rect(s, x + 1, y + 1, w - 2, h - 2, bg);
        line(s, x - 1, y + 2, x - 4, y - 1, p.trim); line(s, x + w, y + h - 3, x + w + 3, y + h, p.trim);
        break;
      case 3: // thick brass frame with rivets
        rect(s, x - 2, y - 2, w + 4, h + 4, INK); rect(s, x - 1, y - 1, w + 2, h + 2, p.trim); rect(s, x + 1, y + 1, w - 2, h - 2, bg);
        put(s, x - 1, y - 1, shade(p.trim, 1.4)); put(s, x + w, y - 1, shade(p.trim, 1.4)); put(s, x - 1, y + h, shade(p.trim, 0.6)); put(s, x + w, y + h, shade(p.trim, 0.6));
        break;
      case 4: // capsule with a vine
        rect(s, x, y - 1, w, h + 2, INK); rect(s, x - 1, y, w + 2, h, INK); rect(s, x, y, w, h, p.trim); rect(s, x + 1, y + 1, w - 2, h - 2, bg);
        for (let k = 0; k < w; k++) if ((k * 7) % 5 < 2) put(s, x + k, y - 2 + ((k >> 2) & 1), p.accent);
        break;
      case 5: // pointed ends
        rect(s, x, y, w, h, INK); rect(s, x + 1, y + 1, w - 2, h - 2, bg);
        for (let k = 0; k < 5; k++) { put(s, x - 1 - (k < 3 ? k : 4 - k), y + 2 + k, p.accent); put(s, x + w + (k < 3 ? k : 4 - k), y + 2 + k, p.accent); }
        rect(s, x, y, w, 1, p.accent); rect(s, x, y + h - 1, w, 1, p.trim);
        break;
      case 6: // crooked hand-made board on wires
        rect(s, x - 1, y - 1, w + 2, h + 2, INK); rect(s, x, y, w, h, shade(p.trim, 0.55));
        rect(s, x + 1, y + 1, w - 2, h - 2, bg);
        line(s, x + 2, y - 1, x + 5, y - 6, hex(0x2a2a2a)); line(s, x + w - 3, y - 1, x + w - 6, y - 6, hex(0x2a2a2a));
        put(s, x + w - 1, y + h, shade(p.trim, 0.55));
        break;
      case 7: // stepped crest
        rect(s, x - 1, y - 1, w + 2, h + 2, INK); rect(s, x, y, w, h, p.dark); frame(s, x, y, w, h, p.trim);
        rect(s, Math.round(cx) - 5, y - 3, 11, 3, INK); rect(s, Math.round(cx) - 4, y - 2, 9, 2, p.trim); rect(s, Math.round(cx) - 2, y - 4, 5, 2, p.trim);
        break;
      default: // pointed hex ends
        rect(s, x, y, w, h, INK); rect(s, x + 1, y + 1, w - 2, h - 2, bg);
        for (let k = 0; k < 9; k++) { const d = 3 - Math.abs(k - 4) * 0.75; rect(s, x - Math.round(d), y + k, Math.round(d), 1, p.wall); rect(s, x + w, y + k, Math.round(d), 1, p.wall); }
        rect(s, x, y, w, 1, p.wall); rect(s, x, y + h - 1, w, 1, p.wall);
        break;
    }
    if (id) icon(s, id, x + 2, y + 1, c);
    txt(s, text, x + 3 + iw, y + 2, c);
    return { x, y, w, h };
  }

  /** A closed door filling an opening: leaves in the race's material. */
  door(s: Surf, r: Rect): void {
    const p = this.p;
    const fill = (s2: Surf, q: Rect): void => {
      const mid = q.x + (q.w >> 1);
      switch (this.race) {
        case 0: dgrad(s2, q.x, q.y, q.w, q.h, p.trim, shade(p.trim, 0.6), 3); rect(s2, mid, q.y, 1, q.h, INK); for (let y = q.y + 4; y < q.y + q.h; y += 6) rect(s2, q.x + 2, y, q.w - 4, 1, shade(p.trim, 1.2)); break;
        case 1: rect(s2, q.x, q.y, q.w, q.h, p.lo); rect(s2, mid, q.y, 1, q.h, INK); for (let y = q.y + 3; y < q.y + q.h; y += 4) rect(s2, q.x + 1, y, q.w - 2, 1, p.dark); break;
        case 2: dgrad(s2, q.x, q.y, q.w, q.h, shade(p.accent, 0.5), p.dark, 3); for (let x = q.x; x < q.x + q.w; x += 4) rect(s2, x, q.y, 1, q.h, p.dark); break;
        case 3: for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) put(s2, x, y, ((x + y) >> 2) & 1 ? HAZ : INK); rect(s2, q.x + 2, q.y + 2, q.w - 4, q.h - 4, p.metal); break;
        case 4: dgrad(s2, q.x, q.y, q.w, q.h, p.trim, p.dark, 3); for (let y = q.y; y < q.y + q.h; y++) put(s2, mid + Math.round(Math.sin(y * 0.4)), y, p.accent); break;
        case 5: dgrad(s2, q.x, q.y, q.w, q.h, p.hi, p.dark, 3); line(s2, q.x, q.y + q.h, mid, q.y, p.accent); line(s2, q.x + q.w, q.y + q.h, mid, q.y, p.accent); break;
        case 6: for (let y = q.y; y < q.y + q.h; y += 5) rect(s2, q.x, y, q.w, 5, [p.metal, p.trim, hex(0x5a6a6a)][((y - q.y) / 5) % 3 | 0]); rect(s2, mid - 1, q.y, 2, q.h, INK); break;
        case 7: rect(s2, q.x, q.y, q.w, q.h, p.dark); for (let k = 0; k < 4; k++) frame(s2, q.x + 2 + k * 2, q.y + 2 + k * 2, q.w - 4 - k * 4, q.h - 3 - k * 2, k & 1 ? p.wall : p.trim); break;
        default: rect(s2, q.x, q.y, q.w, q.h, p.lo); for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) { const row = ((y - q.y) / 5) | 0; if ((y - q.y) % 5 === 0 || (x + (row & 1) * 3) % 6 === 0) put(s2, x, y, p.hi); } break;
      }
    };
    this.opening(s, r, fill, 2, true, true);
  }

  /** Floor pixel at plane coords (u across, v depth; one unit is one pixel at the front edge). */
  floorPix(u: number, v: number): number {
    const p = this.p, f = p.floor;
    switch (this.race) {
      case 0: { // ivory marble squares, gold joints, a sunburst medallion
        const a = Math.floor(u / 24), b = Math.floor(v / 24);
        const mu = ((u % 24) + 24) % 24, mv = ((v % 24) + 24) % 24;
        if (mu < 1 || mv < 1) return p.trim;
        const r = Math.hypot(u, (v - 150) * 1.6);
        if (r < 34) { const ang = Math.atan2(v - 150, u); return r < 8 ? p.accent : r > 31 ? p.trim : (Math.floor(ang * 8 / Math.PI) & 1) ? shade(p.trim, 0.85) : shade(f, 1.35); }
        return (a + b) & 1 ? shade(f, 1.35) : shade(f, 1.2);
      }
      case 1: { // deck grating plates
        const mu = ((u % 32) + 32) % 32, mv = ((v % 32) + 32) % 32;
        if (mu < 2 || mv < 2) return shade(f, 0.6);
        if ((mu & 3) === 2 && (mv & 3) === 2) return shade(f, 0.75);
        return mu < 4 || mv < 4 ? shade(f, 1.25) : f;
      }
      case 2: { // amber resin hexes
        const row = Math.floor(v / 14), uu = u + (row & 1) * 9, mu = ((uu % 18) + 18) % 18, mv = ((v % 14) + 14) % 14;
        if (mv < 1 || mu < 1) return INK;
        return hash2(Math.floor(uu / 18), row, 3) < 0.2 ? shade(p.accent, 0.5) : mv < 3 ? shade(f, 1.3) : f;
      }
      case 3: { // stone flags with brass strips
        const row = Math.floor(v / 20), uu = u + (row & 1) * 16, mu = ((uu % 32) + 32) % 32, mv = ((v % 20) + 20) % 20;
        if (row % 4 === 0 && mv < 2) return p.trim;
        if (mu < 1 || mv < 1) return shade(f, 0.6);
        return hash2(Math.floor(uu / 32), row, 5) < 0.3 ? shade(f, 1.1) : f;
      }
      case 4: { // grown membrane cells with glowing veins
        const cu = Math.floor(u / 20), cv = Math.floor(v / 16);
        const ox = (hash2(cu, cv, 1) - 0.5) * 8, oy = (hash2(cu, cv, 2) - 0.5) * 6;
        const du = ((u - ox) % 20 + 20) % 20, dv = ((v - oy) % 16 + 16) % 16;
        if (du < 1 || dv < 1) return hash2(cu, cv, 3) < 0.25 ? shade(p.accent, 0.6) : p.dark;
        return dv < 3 ? shade(f, 1.3) : f;
      }
      case 5: { // diagonal crystal tiles
        const a = Math.floor((u + v) / 20), b = Math.floor((u - v) / 20);
        const ma = (((u + v) % 20) + 20) % 20, mb = (((u - v) % 20) + 20) % 20;
        if (ma < 1 || mb < 1) return shade(p.accent, 0.55);
        return (a + b) & 1 ? shade(f, 1.15) : f;
      }
      case 6: { // mismatched scrap plates
        const cu = Math.floor(u / 26), cv = Math.floor(v / 18);
        const mu = ((u % 26) + 26) % 26, mv = ((v % 18) + 18) % 18;
        if (mu < 1 || mv < 1) return INK;
        if ((mu === 2 || mu === 23) && (mv === 2 || mv === 15)) return shade(p.metal, 1.2);
        const h = hash2(cu, cv, 6);
        return h < 0.3 ? shade(f, 1.3) : h < 0.5 ? mix(f, hex(0x6a3a1a), 0.4) : h < 0.6 ? shade(p.metal, 0.6) : f;
      }
      case 7: { // checkerboard marble with gilt bands
        const a = Math.floor(u / 16), b = Math.floor(v / 16);
        if (((v % 96) + 96) % 96 < 2) return p.trim;
        return (a + b) & 1 ? shade(p.wall, 0.75) : hex(0x1a0c16);
      }
      default: { // small white hex tiles with teal cells
        const row = Math.floor(v / 10), uu = u + (row & 1) * 6, mu = ((uu % 12) + 12) % 12, mv = ((v % 10) + 10) % 10;
        if (mv < 1 || mu < 1) return shade(f, 0.8);
        return hash2(Math.floor(uu / 12), row, 8) < 0.06 ? p.accent : shade(f, 1.3);
      }
    }
  }

  /**
   * Perspective floor from row y0 to y1 between x0 and x1, vanishing at (vx, vy)
   * (vy above y0). `scale` sets the tile size, `fog` how much the far rows darken.
   */
  floor(s: Surf, x0: number, x1: number, y0: number, y1: number, vx: number, vy: number, scale = 1, fog = 0.35): void {
    const H = y1 - vy;
    const memo = new Map<number, number>();
    for (let y = Math.max(0, Math.round(y0)); y < Math.min(s.height, Math.round(y1)); y++) {
      const z = H / Math.max(0.5, y - vy);
      const v = z * 40 * scale;
      const lvl = Math.min(3, Math.floor((1 - Math.min(1, (y - y0) / Math.max(1, (y1 - y0) * 0.6))) * fog * 8 + bayer(0, y) * 0.99));
      for (let x = Math.max(0, Math.round(x0)); x < Math.min(s.width, Math.round(x1)); x++) {
        const u = (x - vx) * z * scale;
        let c = this.floorPix(Math.round(u), Math.round(v));
        if (lvl > 0 && bayer(x, y) < 0.5 + lvl * 0.15) {
          const key = c * 4 + lvl;
          let d = memo.get(key);
          if (d === undefined) { d = shade(c, 1 - lvl * 0.12); memo.set(key, d); }
          c = d;
        }
        s.color[y * s.width + x] = c;
      }
    }
  }

  /** Ceiling pixel at plane coords (u across, v depth): coffers, ducts, ribs, beams, membrane, facets, tarps, deco, honeycomb. */
  ceilPix(u: number, v: number): number {
    const p = this.p, d = p.dark;
    const mu = (m: number): number => ((u % m) + m) % m, mv = (m: number): number => ((v % m) + m) % m;
    switch (this.race) {
      case 0: { const a = mu(28), b = mv(28); if (a < 2 || b < 2) return p.lo; if (a < 4 || b < 4) return p.trim; return a > 10 && a < 18 && b > 10 && b < 18 ? shade(p.wall, 0.8) : shade(p.wall, 0.65); }
      case 1: { const a = mu(18); if (mv(60) < 4) return p.lo; return a < 5 ? (a === 1 ? p.trim : shade(p.metal, 0.6)) : d; }
      case 2: { const b = mv(22); return b < 4 ? (b === 0 ? p.hi : p.trim) : b < 6 ? INK : shade(d, 0.8); }
      case 3: { const a = mu(40), b = mv(30); if (b < 5) return b === 0 ? p.hi : p.lo; if (a < 4) return p.trim; return shade(p.wall, 0.45); }
      case 4: { const w = Math.sin(u * 0.08 + Math.sin(v * 0.05) * 2); return Math.abs(w) < 0.12 ? p.accent : w > 0 ? p.trim : d; }
      case 5: { const a = mu(30), b = mv(30); return a + b < 30 ? (Math.abs(a - b) < 2 ? shade(p.accent, 0.55) : p.lo) : d; }
      case 6: { const h = hash2(Math.floor(u / 30), Math.floor(v / 22), 4); if (mu(30) < 1 || mv(22) < 1) return INK; return h < 0.3 ? hex(0x5a5a3a) : h < 0.5 ? hex(0x6a3a2a) : h < 0.7 ? shade(p.metal, 0.6) : d; }
      case 7: { const a = mu(36), b = mv(36); if (a < 2 || b < 2) return p.trim; const k = Math.min(a, b, 36 - a, 36 - b); return k < 6 ? p.dark : k < 8 ? shade(p.trim, 0.6) : hex(0x1a0c16); }
      default: { const row = Math.floor(v / 12), a = (u + (row & 1) * 7) % 14; if (mv(12) < 1 || ((a + 14) % 14) < 1) return p.lo; return shade(p.wall, 0.8); }
    }
  }

  /** Perspective ceiling from row y0 down to y1 (y1 above vy), vanishing at (vx, vy). */
  ceiling(s: Surf, x0: number, x1: number, y0: number, y1: number, vx: number, vy: number, scale = 1): void {
    const H = vy - y0;
    const memo = new Map<number, number>();
    for (let y = Math.max(0, Math.round(y0)); y < Math.min(s.height, Math.round(y1)); y++) {
      const z = H / Math.max(0.5, vy - y);
      const v = z * 40 * scale, dk = Math.min(1, (y - y0) / Math.max(1, y1 - y0));
      for (let x = Math.max(0, Math.round(x0)); x < Math.min(s.width, Math.round(x1)); x++) {
        let c = this.ceilPix(Math.round((x - vx) * z * scale), Math.round(v));
        if (bayer(x, y) < dk * 0.7) {
          let d = memo.get(c);
          if (d === undefined) { d = shade(c, 0.75); memo.set(c, d); }
          c = d;
        }
        s.color[y * s.width + x] = c;
      }
    }
  }

  /** A hanging banner in race colours, top at y, with the race emblem. */
  banner(s: Surf, cx: number, y: number, w: number, h: number, c: number): void {
    const x = Math.round(cx - w / 2);
    rect(s, x - 2, y - 1, w + 4, 2, this.p.trim);
    for (let yy = y + 1; yy < y + h; yy++) {
      const sw = Math.round(Math.sin(yy * 0.15) * 0.6);
      rect(s, x + sw - 1, yy, w + 2, 1, INK);
      rect(s, x + sw, yy, w, 1, (yy & 7) === 0 ? shade(c, 0.85) : c);
      put(s, x + sw, yy, shade(c, 1.2));
    }
    const tip = this.race === 4 || this.race === 0 ? 'round' : this.race === 1 || this.race === 8 ? 'flat' : 'v';
    for (let k = 0; k < (w >> 1) + 1; k++) {
      const d = tip === 'v' ? k : tip === 'round' ? Math.round(Math.sqrt(Math.max(0, (w / 2) ** 2 - ((w / 2) - k) ** 2)) * 0.6) : 0;
      rect(s, x + k, y + h, 1, d, c); rect(s, x + w - 1 - k, y + h, 1, d, c);
    }
    emblem(s, Math.round(cx), y + Math.min(9, h >> 1), this.race, this.p.light);
  }
}
