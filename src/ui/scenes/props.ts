/**
 * Props shared by the sets: views of space through glass, crates and barrels,
 * screens with live traces, pipes, counters, stools, bottles, steam and spark
 * emitters, painted people, and the passing traffic outside a window.
 */
import { hex, mix, shade } from '../../render/color';
import {
  GOODS, HAZ, INK, Sp, TAU, WHITE, bayer, box3, dgrad, disc, ell, glow, hash2, line, poly, put, rect, tint, type Rect, type Surf,
} from './kit';
import { craftSprite, loaderSprite, makeCraft, seatedSprite, walkerSprite } from './actors';
import type { Stage } from './stage';

const sp = new Sp();

/** Paint space (stars, a nebula smudge, optionally a planet limb) into r. */
export function spaceView(st: Stage, planet = true, nebula = true): (s: Surf, r: Rect) => void {
  const rnd = st.rnd;
  const nc = [0x4a1a6a, 0x1a4a6a, 0x6a2a2a, 0x2a5a4a][(rnd() * 4) | 0];
  const nxf = rnd(), nyf = rnd() * 0.6;
  const pr0 = 0.9 + rnd() * 0.5, pxf = 0.15 + rnd() * 0.7, pci = (rnd() * 4) | 0, lx = rnd() < 0.5 ? -0.6 : 0.6;
  const seed = (rnd() * 1e6) | 0;
  return (s: Surf, r: Rect): void => {
    dgrad(s, r.x, r.y, r.w, r.h, hex(0x02030a), hex(0x0c1236), 4);
    if (nebula) {
      const nx = r.x + nxf * r.w, ny = r.y + nyf * r.h;
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
        const d = Math.hypot((x - nx) / 40, (y - ny) / 12);
        if (d < 1 && bayer(x, y) < (1 - d) * 0.35) put(s, x, y, mix(s.color[y * s.width + x] ?? 0, hex(nc), 0.6));
      }
    }
    const n = ((r.w * r.h) / 60) | 0;
    for (let i = 0; i < n; i++) {
      const q = hash2(i, 1, seed);
      put(s, r.x + ((hash2(i, 2, seed) * r.w) | 0), r.y + ((hash2(i, 3, seed) * r.h) | 0), q < 0.6 ? hex(0x7080a0) : q < 0.9 ? WHITE : hex(0xffd8a0));
    }
    if (planet) {
      const pr = Math.round(r.h * pr0);
      const pcx = Math.round(r.x + r.w * pxf), pcy = r.y + r.h + Math.round(pr * 0.45);
      const pc = hex([0x3a7ac0, 0xc08a50, 0x6aa060, 0x9a5a8a][pci]);
      for (let y = Math.max(r.y, pcy - pr); y < r.y + r.h; y++) {
        for (let x = Math.max(r.x, pcx - pr); x < Math.min(r.x + r.w, pcx + pr); x++) {
          const dx = (x - pcx) / pr, dy = (y - pcy) / pr, d = dx * dx + dy * dy;
          if (d > 1) continue;
          const lit = 0.5 + 0.5 * (-dy * 0.8 + dx * lx);
          let c = lit > 0.55 ? shade(pc, 1.15) : lit > 0.3 ? pc : shade(pc, 0.6);
          if (bayer(x, y) < 0.5 && lit > 0.42 && lit < 0.55) c = pc;
          if (d > 0.9) c = mix(c, hex(0x8ac8ff), 0.5);
          put(s, x, y, c);
        }
      }
    }
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      if (((x - y * 2 + 4000) % 70) < 3 && bayer(x, y) < 0.4) put(s, x, y, mix(s.color[y * s.width + x], WHITE, 0.15));
    }
  };
}

/** Small craft crossing a window (drawn under the glass layer, clipped to `clip`). */
export function traffic(st: Stage, clip: Rect, n: number): void {
  const ar = st.ar;
  for (let i = 0; i < n; i++) {
    const c = makeCraft(ar, st.race, clip.y + 5 + ar() * Math.max(2, clip.h - 12), clip.w);
    st.anim(0, (s, t) => {
      const margin = c.len + 6, span = clip.w + margin * 2;
      const x = clip.x + ((((c.ph + c.dir * c.speed * t) % span) + span) % span) - margin;
      sp.clear();
      craftSprite(sp, c, ((t * 14 + c.ph) | 0) & 1, ((t * 1.5 + c.ph) % 1) < 0.2);
      sp.flush(s, x, c.y, c.dir, true, clip);
    });
  }
}

export function crates(s: Surf, x: number, by: number, n: number, col: number, rnd: () => number): void {
  for (let i = 0; i < n; i++) {
    const w = 8 + ((rnd() * 4) | 0), h = 6 + ((rnd() * 3) | 0);
    const bx = x + (i % 2) * 5 + ((i / 2) | 0) * 2 - 2;
    const by0 = by - h - ((i / 2) | 0) * 7;
    box3(s, bx, by0, w, h, i % 3 === 0 ? shade(col, 0.85) : col);
    rect(s, bx + 1, by0 + (h >> 1), w - 2, 1, shade(col, 0.6));
  }
}

export function barrel(s: Surf, x: number, by: number, c: number): void {
  rect(s, x - 1, by - 8, 7, 9, INK);
  rect(s, x, by - 7, 5, 7, c);
  rect(s, x, by - 7, 1, 7, shade(c, 1.25));
  rect(s, x + 4, by - 7, 1, 7, shade(c, 0.65));
  rect(s, x, by - 5, 5, 1, shade(c, 0.6));
  rect(s, x, by - 2, 5, 1, shade(c, 0.6));
}

/** Diagonal yellow/black hazard banding. */
export function hazard(s: Surf, x: number, y: number, w: number, h: number, sz = 2): void {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) put(s, xx, yy, (((xx + yy) / sz) | 0) & 1 ? HAZ : INK);
}

/** Horizontal pipe of diameter d with flanges every `fl` px. */
export function pipeH(s: Surf, x0: number, x1: number, y: number, d: number, c: number, fl = 30): void {
  rect(s, x0, y - 1, x1 - x0, d + 2, INK);
  for (let j = 0; j < d; j++) {
    const t = j / Math.max(1, d - 1);
    rect(s, x0, y + j, x1 - x0, 1, t < 0.25 ? shade(c, 1.3) : t > 0.7 ? shade(c, 0.6) : c);
  }
  for (let x = x0 + (fl >> 1); x < x1 - 2; x += fl) { rect(s, x, y - 2, 3, d + 4, INK); rect(s, x, y - 1, 2, d + 2, shade(c, 0.8)); put(s, x, y - 1, shade(c, 1.3)); }
}

/** Vertical pipe of diameter d with flanges every `fl` px. */
export function pipeV(s: Surf, x: number, y0: number, y1: number, d: number, c: number, fl = 30): void {
  rect(s, x - 1, y0, d + 2, y1 - y0, INK);
  for (let i = 0; i < d; i++) {
    const t = i / Math.max(1, d - 1);
    rect(s, x + i, y0, 1, y1 - y0, t < 0.25 ? shade(c, 1.3) : t > 0.7 ? shade(c, 0.6) : c);
  }
  for (let y = y0 + (fl >> 1); y < y1 - 2; y += fl) { rect(s, x - 2, y, d + 4, 3, INK); rect(s, x - 1, y, d + 2, 2, shade(c, 0.8)); put(s, x - 1, y, shade(c, 1.3)); }
}

/** A counter or bench front: top slab and a shaded front. */
export function counter(s: Surf, x: number, y: number, w: number, h: number, top: number, front: number): void {
  rect(s, x - 1, y - 1, w + 2, h + 2, INK);
  rect(s, x, y, w, h, front);
  rect(s, x, y, w, 2, top);
  rect(s, x, y, w, 1, shade(top, 1.25));
  rect(s, x, y + 2, w, 1, shade(front, 0.6));
  for (let xx = x + 6; xx < x + w - 2; xx += 12) rect(s, xx, y + 4, 1, h - 5, shade(front, 0.8));
}

export function stool(s: Surf, x: number, by: number, c: number): void {
  rect(s, x - 2, by - 6, 5, 2, INK); rect(s, x - 1, by - 6, 3, 1, c);
  rect(s, x, by - 4, 1, 4, INK); rect(s, x - 1, by - 1, 3, 1, INK);
}

/** A shelf of glowing bottles. */
export function bottles(s: Surf, x: number, y: number, w: number, rnd: () => number, shelf: number): void {
  rect(s, x, y, w, 1, shelf);
  rect(s, x, y + 1, w, 1, shade(shelf, 0.6));
  for (let xx = x + 1; xx < x + w - 1; xx += 2 + ((rnd() * 2) | 0)) {
    const c = GOODS[(rnd() * GOODS.length) | 0], hh = 2 + ((rnd() * 3) | 0);
    rect(s, xx, y - hh, 1, hh, c);
    put(s, xx, y - hh - 1, shade(c, 0.6));
    if (rnd() < 0.4) put(s, xx, y - hh, shade(c, 1.5));
  }
}

/** A screen: dark glass in a frame, with a live trace drawn per frame. */
export function screen(st: Stage, r: Rect, kind: 'trace' | 'bars' | 'scan' | 'text' | 'map' | 'radar', c: number, frameC?: number): void {
  const s = st.bg;
  rect(s, r.x - 1, r.y - 1, r.w + 2, r.h + 2, frameC ?? INK);
  rect(s, r.x, r.y, r.w, r.h, mix(hex(0x041014), c, 0.08));
  const ph = st.rnd() * 9, dim = shade(c, 0.45);
  if (kind === 'map') for (let i = 0; i < 6; i++) put(s, r.x + 1 + ((st.rnd() * (r.w - 2)) | 0), r.y + 1 + ((st.rnd() * (r.h - 2)) | 0), dim);
  if (kind === 'text') for (let y = r.y + 1; y < r.y + r.h - 1; y += 2) rect(s, r.x + 1, y, 2 + ((st.rnd() * (r.w - 4)) | 0), 1, dim);
  st.anim(0, (o, t) => {
    switch (kind) {
      case 'trace': {
        const mid = r.y + (r.h >> 1);
        for (let i = 0; i < r.w; i++) {
          const v = Math.sin((i + t * 18 + ph * 10) * 0.35) * 0.6 + Math.sin((i * 0.9 - t * 7 + ph) * 0.8) * 0.4;
          put(o, r.x + i, mid + Math.round(v * (r.h * 0.4)), i === (((t * 30) | 0) % r.w) ? WHITE : c);
        }
        break;
      }
      case 'bars': {
        const fr = (t * 5 + ph) | 0;
        for (let i = 0; i < r.w; i += 2) {
          const h = 1 + ((hash2(fr, i, 11) * (r.h - 1)) | 0);
          rect(o, r.x + i, r.y + r.h - h, 1, h, c);
        }
        break;
      }
      case 'scan': {
        const yy = r.y + (((t * 10 + ph) | 0) % Math.max(1, r.h));
        rect(o, r.x, yy, r.w, 1, c);
        break;
      }
      case 'text': {
        const k = ((t * 2 + ph) | 0) % Math.max(1, r.h >> 1);
        rect(o, r.x + 1, r.y + 1 + k * 2, Math.max(2, r.w - 4 - ((hash2(k, 1, ph) * 6) | 0)), 1, c);
        if (((t * 3) | 0) & 1) put(o, r.x + r.w - 2, r.y + r.h - 2, c);
        break;
      }
      case 'map': {
        const k = (t * 1.3 + ph) % 1;
        const cx = r.x + (r.w >> 1), cy = r.y + (r.h >> 1);
        const rr = Math.round(k * Math.min(r.w, r.h) * 0.5);
        for (let a = 0; a < 16; a++) put(o, cx + Math.round(Math.cos((a / 16) * TAU) * rr), cy + Math.round(Math.sin((a / 16) * TAU) * rr * 0.7), c);
        break;
      }
      default: {
        const a = t * 1.5 + ph, cx = r.x + (r.w >> 1), cy = r.y + (r.h >> 1), rr = Math.min(r.w, r.h) >> 1;
        for (let i = 1; i < rr; i++) put(o, cx + Math.round(Math.cos(a) * i), cy + Math.round(Math.sin(a) * i), c);
        break;
      }
    }
  });
}

/** Rising puffs of steam (or smoke) from (x, y). */
export function steam(st: Stage, x: number, y: number, h: number, c: number, rate = 1, z: 0 | 1 | 2 = 2): void {
  const ph = st.rnd() * 10;
  st.anim(z, (s, t) => {
    for (let k = 0; k < 6; k++) {
      const q = ((t * 0.35 * rate + k / 6 + ph) % 1);
      const yy = y - q * h, r = 1 + Math.round(q * 4);
      const xx = x + Math.sin(q * 5 + k + ph) * (2 + q * 4);
      const a = 0.65 * (1 - q);
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        if (i * i + j * j > r * r) continue;
        const px = Math.round(xx + i), py = Math.round(yy + j);
        if (bayer(px, py) < a && px >= 0 && py >= 0 && px < s.width && py < s.height) s.color[py * s.width + px] = mix(s.color[py * s.width + px], c, 0.6);
      }
    }
  });
}

/** A welding point: flashes and a short fall of sparks. */
export function sparks(st: Stage, x: number, y: number, fall: number, c = hex(0xffd070), z: 0 | 1 | 2 = 2): void {
  const ph = st.rnd() * 20;
  st.anim(z, (s, t) => {
    const cyc = (t * 0.5 + ph) % 1;
    if (cyc > 0.55) return;
    const fr = (t * 14 + ph) | 0;
    if ((fr & 3) !== 0) {
      put(s, x, y, WHITE); put(s, x - 1, y, c); put(s, x + 1, y, c); put(s, x, y - 1, c);
      if ((fr & 7) === 1) { glowPix(s, x, y, 3, c); }
    }
    for (let k = 0; k < 5; k++) {
      const q = ((t * 1.6 + k * 0.21 + ph) % 1);
      const sx = x + Math.round((hash2(k, (t * 1.6 + k * 0.21 + ph) | 0, 4) - 0.5) * 10 * q);
      put(s, sx, y + Math.round(q * q * fall), k & 1 ? c : hex(0xff8030));
    }
  });
}

function glowPix(s: Surf, x: number, y: number, r: number, c: number): void {
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    if (i * i + j * j > r * r || bayer(x + i, y + j) > 0.5) continue;
    const px = x + i, py = y + j;
    if (px >= 0 && py >= 0 && px < s.width && py < s.height) s.color[py * s.width + px] = mix(s.color[py * s.width + px], c, 0.5);
  }
}

/** A painted (static) standing person. */
export function figure(s: Surf, x: number, by: number, race: number, skin: number, garb = 0, dir = 1, t = 0): void {
  sp.clear();
  walkerSprite(sp, race, 0, t, skin, garb);
  sp.flush(s, x, by, dir, true);
}

/** A painted seated person. */
export function sitter(s: Surf, x: number, by: number, race: number, skin: number, dir = 1): void {
  sp.clear();
  seatedSprite(sp, race, skin, 0);
  sp.flush(s, x, by, dir, true);
}

/** A cylindrical tank (vertical), lit on the left. */
export function tankV(s: Surf, x: number, y0: number, w: number, h: number, c: number): void {
  rect(s, x - 1, y0 + 2, w + 2, h - 2, INK);
  ell(s, x + (w >> 1), y0 + 3, w >> 1, 3, INK);
  for (let i = 0; i < w; i++) {
    const t = i / Math.max(1, w - 1);
    rect(s, x + i, y0 + 3, 1, h - 3, t < 0.2 ? shade(c, 1.35) : t < 0.35 ? shade(c, 1.15) : t > 0.8 ? shade(c, 0.6) : c);
  }
  ell(s, x + (w >> 1), y0 + 3, (w >> 1) - 1, 2, shade(c, 1.2));
  for (let y = y0 + 10; y < y0 + h - 4; y += 12) rect(s, x, y, w, 1, shade(c, 0.7));
}

/** A bank of floodlight light: a dithered cone from (x, y) down to row `by`, spreading to half-width hw. */
export function cone(s: Surf, x: number, y: number, by: number, hw: number, c: number, a = 0.3): void {
  for (let yy = Math.max(0, Math.round(y)); yy < Math.min(s.height, by); yy++) {
    const t = (yy - y) / Math.max(1, by - y), w = 1 + t * hw;
    for (let xx = Math.round(x - w); xx <= Math.round(x + w); xx++) {
      if (xx < 0 || xx >= s.width) continue;
      const e = 1 - Math.abs(xx - x) / w;
      if (bayer(xx, yy) < a * e * (1 - t * 0.5)) s.color[yy * s.width + xx] = mix(s.color[yy * s.width + xx], c, 0.4);
    }
  }
}

/** A small parked fighter seen side-on at scale k (1 = ~22 px long), nose to +x. */
export function fighter(s: Surf, cx: number, by: number, k: number, hull: number, dir = 1): void {
  const L = Math.round(22 * k), Hh = Math.max(3, Math.round(5 * k));
  const x0 = cx - (L >> 1);
  const X = (x: number): number => (dir > 0 ? x0 + x : x0 + L - 1 - x);
  for (let i = 0; i < L; i++) {
    const t = i / L;
    const top = Math.round(Hh * (t < 0.2 ? 0.6 : t > 0.75 ? 1 - (t - 0.75) * 3 : 1));
    rect(s, X(i), by - 2 - top - 1, 1, top + 2, INK);
    rect(s, X(i), by - 2 - top, 1, top, hull);
    put(s, X(i), by - 2 - top, shade(hull, 1.3));
    put(s, X(i), by - 3, shade(hull, 0.6));
  }
  // canopy, fin, wing
  const ci = Math.round(L * 0.6);
  rect(s, X(ci) - (dir > 0 ? 0 : 2), by - 3 - Hh - Math.round(k * 2), 3, Math.round(k * 2) + 1, hex(0x6ac8ff));
  const fi = Math.round(L * 0.12);
  line(s, X(fi), by - 2 - Hh, X(fi) + dir * Math.round(-2 * k), by - 2 - Hh - Math.round(5 * k), INK);
  line(s, X(fi) + dir, by - 2 - Hh, X(fi) + dir - dir * Math.round(2 * k), by - 2 - Hh - Math.round(4 * k), shade(hull, 0.8));
  rect(s, X(Math.round(L * 0.3)) - (dir > 0 ? 0 : Math.round(L * 0.35)), by - 3 - Math.round(Hh * 0.4), Math.round(L * 0.35), 1, shade(hull, 0.7));
  // gear
  rect(s, X(Math.round(L * 0.25)), by - 2, 1, 2, INK); rect(s, X(Math.round(L * 0.75)), by - 2, 1, 2, INK);
  put(s, X(0) - dir, by - 2 - (Hh >> 1), hex(0x5a8ad8));
}

/**
 * A service bay sunk into the floor: hazard-striped rim, the far wall face
 * (`depth` tall) with a ladder, a darker tiled pit floor, the inner side wall
 * the viewer at vx can see, and rim lights.
 */
export function sunkenBay(st: Stage, pr: Rect, depth: number, vx: number): void {
  const s = st.bg, p = st.p, k = st.kit, H = st.H;
  const f0 = pr.y + depth;
  for (let y = pr.y; y < f0; y++) rect(s, pr.x, y, pr.w, 1, shade(p.metal, 0.42 + ((y - pr.y) / depth) * 0.18));
  for (let x = pr.x + 10; x < pr.x + pr.w - 4; x += 18) { rect(s, x, pr.y + 1, 1, depth - 1, shade(p.metal, 0.3)); rect(s, x + 1, pr.y + 1, 1, depth - 1, shade(p.metal, 0.62)); }
  const lx = pr.x + Math.round(pr.w * 0.12);
  for (let y = pr.y + 1; y < f0; y += 3) rect(s, lx, y, 5, 1, shade(p.metal, 0.9));
  rect(s, lx, pr.y, 1, depth, INK); rect(s, lx + 4, pr.y, 1, depth, INK);
  k.floor(s, pr.x, pr.x + pr.w, f0, H, vx, f0 - (H - f0) * 1.3, 1.4, 0.2);
  tint(s, pr.x, f0, pr.w, H - f0, 0.62);
  rect(s, pr.x, f0, pr.w, 1, INK);
  const right = vx < pr.x + pr.w / 2;
  for (let y = pr.y; y < H; y++) {
    const ww = Math.round(((y - pr.y) / Math.max(1, H - pr.y)) * depth * 0.9);
    const ex = right ? pr.x + pr.w - 1 : pr.x;
    for (let i = 0; i <= ww; i++) put(s, right ? ex - i : ex + i, y, i === ww ? INK : shade(p.metal, 0.5 + (i / Math.max(1, ww)) * 0.12));
    put(s, right ? pr.x : pr.x + pr.w - 1, y, INK);
  }
  hazard(s, pr.x, pr.y - 3, pr.w, 3, 2);
  for (let y = pr.y; y < H; y++) { put(s, pr.x - 1, y, (y >> 1) & 1 ? HAZ : INK); put(s, pr.x + pr.w, y, (y >> 1) & 1 ? HAZ : INK); }
  for (let x = pr.x + 6; x < pr.x + pr.w - 6; x += 12) { put(s, x, pr.y - 5, shade(hex(0xffd060), 0.5)); st.blink(x, pr.y - 5, hex(0xffd060), 1.2, x / pr.w, 0.3); }
}

/**
 * A box-shaped hall seen along its length (one-point perspective): far wall
 * rect, vanishing point, and the depth mapping shared by floor, ceiling and
 * side walls. Depth z is 1 at the bottom screen edge and zf at the far wall.
 */
export class Hall {
  readonly zf: number;
  readonly Fh: number;
  readonly Ch: number;
  readonly Wl: number;
  constructor(readonly vx: number, readonly vy: number, readonly far: Rect, readonly H: number) {
    this.Fh = H - vy;
    this.zf = this.Fh / Math.max(1, far.y + far.h - vy);
    this.Ch = this.zf * (vy - far.y);
    this.Wl = this.zf * (vx - far.x);
  }
  floorY(z: number): number { return this.vy + this.Fh / z; }
  ceilY(z: number): number { return this.vy - this.Ch / z; }
  /** Screen x of lateral position u (near-plane pixels, 0 = centre line) at depth z. */
  px(u: number, z: number): number { return this.vx + u / z; }
  /** Screen y of a point `up` near-plane pixels above the floor at depth z. */
  py(up: number, z: number): number { return this.vy + (this.Fh - up) / z; }
  /** Depth of floor row y. */
  zAt(y: number): number { return this.Fh / Math.max(0.5, y - this.vy); }

  /** Paint ceiling, side walls, floor and far wall with the race kit, darkening with depth. */
  paint(st: Stage, wallF = 0.8, ceilF = 0.75, floorF = 1): void {
    const s = st.bg, k = st.kit, W = s.width, H = this.H;
    const { vx, vy, far } = this;
    const fx0 = far.x, fx1 = far.x + far.w, ft = far.y, fb = far.y + far.h;
    const memo = new Map<number, number>();
    const sh = (c: number, f: number): number => {
      const key = c * 64 + Math.round(f * 40);
      let d = memo.get(key);
      if (d === undefined) { d = shade(c, f); memo.set(key, d); }
      return d;
    };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let c: number, z: number, base: number;
      const left = x < fx0, right = x >= fx1;
      if (left || right) {
        const zw = this.Wl / Math.max(0.5, left ? vx - x : x - vx);
        const yt = vy - this.Ch / zw, yb = vy + this.Fh / zw;
        if (y < yt) { z = this.Ch / Math.max(0.5, vy - y); c = k.ceilPix(Math.round((x - vx) * z), Math.round(z * 60)); base = ceilF; }
        else if (y >= yb) { z = this.Fh / Math.max(0.5, y - vy); c = k.floorPix(Math.round((x - vx) * z), Math.round(z * 60)); base = floorF; }
        else { z = zw; c = k.wallPix(Math.round(z * 60) + (left ? 0 : 500), Math.round((y - vy) * z + 200)); base = wallF * (left ? 1 : 0.88); }
      } else if (y < ft) { z = this.Ch / Math.max(0.5, vy - y); c = k.ceilPix(Math.round((x - vx) * z), Math.round(z * 60)); base = ceilF; }
      else if (y >= fb) { z = this.Fh / Math.max(0.5, y - vy); c = k.floorPix(Math.round((x - vx) * z), Math.round(z * 60)); base = floorF; }
      else { z = this.zf; c = k.wallPix(x, y); base = wallF * 0.95; }
      const fog = Math.min(0.45, (z - 1) / Math.max(1, this.zf - 1) * 0.45);
      const f = base * (1 - fog) + (bayer(x, y) - 0.5) * 0.12;
      s.color[y * W + x] = sh(c, Math.max(0.2, f));
    }
    // corner lines
    const edge = shade(st.p.dark, 0.7);
    for (const [ex, ey] of [[fx0, ft], [fx1, ft], [fx0, fb], [fx1, fb]]) {
      const tx = ex < vx ? -10 : W + 10, ty = vy + ((ey - vy) * (tx - vx)) / (ex - vx);
      line(s, ex, ey, tx, ty, edge);
    }
    rect(s, fx0, ft, far.w, 1, edge); rect(s, fx0, fb, far.w, 1, edge);
    rect(s, fx0, ft, 1, far.h, edge); rect(s, fx1 - 1, ft, 1, far.h, edge);
  }

  /** A quad on the floor between lateral u0..u1 and depths z0..z1. */
  floorQuad(s: Surf, u0: number, u1: number, z0: number, z1: number, c: number): void {
    poly(s, [this.px(u0, z0), this.floorY(z0), this.px(u1, z0), this.floorY(z0), this.px(u1, z1), this.floorY(z1), this.px(u0, z1), this.floorY(z1)], c);
  }

  /** A quad on the ceiling between lateral u0..u1 and depths z0..z1. */
  ceilQuad(s: Surf, u0: number, u1: number, z0: number, z1: number, c: number): void {
    poly(s, [this.px(u0, z0), this.ceilY(z0), this.px(u1, z0), this.ceilY(z0), this.px(u1, z1), this.ceilY(z1), this.px(u0, z1), this.ceilY(z1)], c);
  }

  /** Text painted flat on the floor, reading toward the viewer, centred on lateral u at depth z (cell = world px per font pixel). */
  floorText(s: Surf, text: string, u: number, z: number, cell: number, c: number): void {
    const w = text.length * 4 - 1;
    const zs = cell / 60;
    for (let n = 0; n < text.length; n++) {
      const bits = GLYPHS[text[n]] ?? 0;
      for (let r = 0; r < 5; r++) for (let q = 0; q < 3; q++) {
        if (!((bits >> (14 - r * 3 - q)) & 1)) continue;
        const u0 = u + (n * 4 + q - w / 2) * cell, za = z + (4 - r) * zs, zb = za + zs;
        this.floorQuad(s, u0, u0 + cell, za, zb, c);
      }
    }
  }
}

const GLYPHS: Record<string, number> = {
  '0': 0b111101101101111, '1': 0b010110010010111, '2': 0b110001010100111, '3': 0b110001010001110, '4': 0b101101111001001,
  '5': 0b111100110001110, '6': 0b011100111101111, '7': 0b111001010010010, '8': 0b111101111101111, '9': 0b111101111001110,
};

/** A hover-loader shuttling crates back and forth between x0 and x1 on row y. */
export function loaderRun(st: Stage, y: number, x0: number, x1: number, crate: number): void {
  const a = Math.min(x0, x1), b = Math.max(x0, x1), span = Math.max(10, b - a), ph = st.rnd() * 100;
  st.anim(1, (s, t) => {
    const q = (t * 8 + ph) % (2 * span), dir = q < span ? 1 : -1, x = q < span ? a + q : b - (q - span);
    sp.clear();
    loaderSprite(sp, st.p, dir > 0 ? 1 : 0, crate, ((t * 2) % 1) < 0.5);
    sp.flush(s, x, y, dir, true);
  }, y);
}

/** Soft elliptical drop shadow under something resting on the floor. */
export function shadow(s: Surf, cx: number, cy: number, rx: number, ry: number): void {
  glow(s, cx, cy, rx, ry, INK, 0.7);
}

export { disc };
