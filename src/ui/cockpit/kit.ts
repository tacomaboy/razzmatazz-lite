/**
 * Shared toolkit for the cockpit and bridge painters: the transparent Layer, the paint
 * context that collects live widgets, lamps and glowing pixels, and small reusable
 * pieces of hardware (bevels, fasteners, vents, hatches, gauges, switch banks, pipes).
 */
import type { FrameBuffer } from '../../render/framebuffer';
import { hex, mix } from '../../render/color';
import { drawText } from '../font';
import { isBridge, type DashPlan, type DeckPlan } from './design';

export type Motif = 'sun' | 'slit' | 'chitin' | 'rivet' | 'vine' | 'facet' | 'patch' | 'deco' | 'hex';
export type Head = 'round' | 'antenna' | 'square' | 'tendril' | 'diamond' | 'hood' | 'dome';

export interface Style {
  /** Structure ramp, dark to light (0xRRGGBB). */
  ramp: number[];
  trim: number;
  glow: number;
  screen: number;
  motif: Motif;
  /** Crew head shape. */
  head: Head;
}

export type Kind =
  | 'radar' | 'status' | 'speed' | 'target' | 'data' | 'nav'
  | 'hex' | 'wave' | 'wire' | 'schem' | 'engine' | 'shield' | 'hull' | 'comms' | 'compass' | 'gauge' | 'bars'
  | 'stick' | 'yoke' | 'throttle' | 'fan' | 'charm' | 'crew' | 'walker' | 'table' | 'steam'
  // The live dash (docs/dashboards.md): the two paged screens, the speed strip, the annunciator, the sight's
  // beat strip and missile lamp, the arm plate, a bridge station's role readout, the hauler boards.
  | 'left' | 'right' | 'strip' | 'ann' | 'sight' | 'arm' | 'role' | 'route' | 'hold' | 'holdcam' | 'board' | 'quad' | 'armrest' | 'mounts';

/** A live element: a screen or an animated prop drawn into the frame every frame. */
export interface Widget {
  /** Depth layer: 0 far (frame, hull), 1 middle (consoles), 2 near (stick, seat, chair). */
  layer: number;
  kind: Kind;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Variant / parameter (meaning depends on the kind). */
  a: number;
  b: number;
}

/** A blinking indicator light (one or a few pixels). */
export interface Lamp {
  layer: number;
  x: number;
  y: number;
  w: number;
  /** 0 glow, 1 green, 2 red, 3 amber, 4 cyan, 5 white. */
  col: number;
  per: number;
  duty: number;
  ph: number;
  /** 1 = goes red and flashes in alarm; 2 = steady on; 4 = soft pulse. */
  flags: number;
  /** The signal it shows (cockpit/sig.ts), or -1: a texture lamp (one pixel, dim, never red, ticking on eighths). */
  sig: number;
}

/** A glowing pixel whose brightness travels or pulses (veins, crystal edges, cells, sacs). */
export interface Glow {
  layer: number;
  x: number;
  y: number;
  ph: number;
  sp: number;
  /** 0 = race glow colour, 1 = trim colour, 2 = alarm-sensitive glow. */
  grp: number;
  /** The unlit colour painted into the frame (the glow is dropped if something covers it). */
  c: number;
}

/** A see-through pixel that is blended with a tint at draw time (glare, frost, scratches). */
export interface Tint {
  layer: number;
  x: number;
  y: number;
  i: number;
  c: number;
  a: number;
}

export interface WindowShape {
  inside: (x: number, y: number) => boolean;
  /** Bottom of the glass (bridges), in pixels. */
  sill: number;
  /** Frame strut centre lines (for motifs): x0,y0,x1,y1 quads. */
  struts: number[];
  /** Roof / ceiling bottom edge (pixels). */
  roof: number;
}

/** One depth layer: pixels with a replicated margin so it can shift, and its opaque runs. */
export interface DepthLayer {
  px: Uint32Array;
  /** Runs as (row, x0, x1) triples in margin coordinates. */
  runs: Int32Array;
}

export interface Built {
  /** The flattened frame (used for the fade-in). */
  px: Uint32Array;
  layers: DepthLayer[];
  widgets: Widget[];
  lamps: Lamp[];
  glows: Glow[];
  tints: Tint[];
}

/** Margin (pixels) around each depth layer so it can shift without exposing an edge. */
export const MARGIN = 6;

export const h32 = (x: number, y: number): number => {
  let n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};

type Paint = number | ((x: number, y: number) => number);

/** Transparent raster the frame is painted on (0 = see-through). */
export class Layer {
  readonly px: Uint32Array;
  constructor(readonly w: number, readonly h: number) {
    this.px = new Uint32Array(w * h);
  }
  set(x: number, y: number, c: number): void {
    x |= 0; y |= 0;
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c;
  }
  /** Set only where the frame is already solid (never opens up the glass). */
  on(x: number, y: number, c: number): void {
    x |= 0; y |= 0;
    if (x >= 0 && y >= 0 && x < this.w && y < this.h && this.px[y * this.w + x]) this.px[y * this.w + x] = c;
  }
  get(x: number, y: number): number {
    return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.px[y * this.w + x] : 0;
  }
  rect(x0: number, y0: number, x1: number, y1: number, c: Paint, onto = false): void {
    for (let y = Math.max(0, Math.round(y0)); y < Math.min(this.h, Math.round(y1)); y++)
      for (let x = Math.max(0, Math.round(x0)); x < Math.min(this.w, Math.round(x1)); x++) {
        const i = y * this.w + x;
        if (onto && !this.px[i]) continue;
        this.px[i] = typeof c === 'number' ? c : c(x, y);
      }
  }
  disc(cx: number, cy: number, r: number, c: Paint, onto = false): void {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++)
        if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) (onto ? this.on : this.set).call(this, x, y, typeof c === 'number' ? c : c(x, y));
  }
  /** Thick line (capsule) from (x0,y0) to (x1,y1). */
  line(x0: number, y0: number, x1: number, y1: number, width: number, c: Paint, onto = false): void {
    const r = width / 2;
    const minX = Math.floor(Math.min(x0, x1) - r), maxX = Math.ceil(Math.max(x0, x1) + r);
    const minY = Math.floor(Math.min(y0, y1) - r), maxY = Math.ceil(Math.max(y0, y1) + r);
    const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1;
    for (let y = minY; y <= maxY; y++)
      for (let x = minX; x <= maxX; x++) {
        const t = Math.max(0, Math.min(1, ((x + 0.5 - x0) * dx + (y + 0.5 - y0) * dy) / l2));
        const ex = x + 0.5 - (x0 + dx * t), ey = y + 0.5 - (y0 + dy * t);
        if (ex * ex + ey * ey <= r * r) (onto ? this.on : this.set).call(this, x, y, typeof c === 'number' ? c : c(x, y));
      }
  }
  /** Fill wherever `inside` says, with a color function. */
  fill(inside: (x: number, y: number) => boolean, c: Paint, y0 = 0, y1 = this.h): void {
    for (let y = Math.max(0, y0 | 0); y < Math.min(this.h, y1); y++)
      for (let x = 0; x < this.w; x++) if (inside(x, y)) this.px[y * this.w + x] = typeof c === 'number' ? c : c(x, y);
  }
}

/** Everything a painter needs: the layer, palette, and registries for live parts. */
export class Ctx {
  readonly L: Layer;
  readonly R: number[];
  readonly TRIM: number;
  readonly GLOW: number;
  readonly SCREEN: number;
  readonly INK = hex(0x07080e);
  readonly widgets: Widget[] = [];
  readonly lamps: Lamp[] = [];
  readonly glows: Glow[] = [];
  readonly tints: Tint[] = [];
  /** The depth layer being painted (new widgets, lamps and glows join it). */
  cur = 0;
  win!: WindowShape;
  /** Chamfer distance (pixels, capped at 63) from every pixel to the nearest glass pixel. */
  dist: Uint8Array = new Uint8Array(0);
  readonly bridge: boolean;
  /** This race and hull's dash (small craft) or bridge (frigate and up): cockpit/design.ts. */
  dash: DashPlan | null = null;
  deck: DeckPlan | null = null;
  /** Narrow screens get fewer, bigger parts. */
  readonly narrow: boolean;
  private shim: FrameBuffer;
  constructor(readonly st: Style, readonly race: number, readonly cls: number, readonly W: number, readonly H: number) {
    this.L = new Layer(W, H);
    this.R = st.ramp.map(hex);
    this.TRIM = hex(st.trim);
    this.GLOW = hex(st.glow);
    this.SCREEN = hex(st.screen);
    this.bridge = isBridge(cls);
    this.narrow = W < 340;
    this.shim = { width: W, height: H, color: this.L.px } as unknown as FrameBuffer;
  }
  /** Seeded random in [0,1) for this race/class. */
  rnd(a: number, b = 0): number {
    return h32(a + this.race * 977 + this.cls * 31, b + 4001);
  }
  /** Static small text on the frame. */
  text(s: string, x: number, y: number, c: number): void {
    drawText(this.shim, s, x, y, c);
  }
  widget(kind: Kind, x: number, y: number, w: number, h: number, a = 0, b = 0): void {
    this.widgets.push({ layer: this.cur, kind, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), a, b });
  }
  lamp(x: number, y: number, col: number, per: number, duty: number, ph: number, flags = 0, w = 1, sig = -1): void {
    this.lamps.push({ layer: this.cur, x: Math.round(x), y: Math.round(y), w, col, per, duty, ph, flags, sig });
  }
  /** A lamp that shows a signal (cockpit/sig.ts): its colour and rhythm are the signal's. */
  slamp(x: number, y: number, sig: number, w = 1): void {
    this.lamp(x, y, 0, 1, 0, 0, 0, w, sig);
  }
  /** The unlit colour of a glow group. */
  dark(grp: number): number {
    return mix(this.R[0], grp === 1 ? this.TRIM : this.GLOW, 0.22);
  }
  glow(x: number, y: number, ph: number, sp: number, grp = 0): void {
    x = Math.round(x); y = Math.round(y);
    const c = this.dark(grp);
    this.L.on(x, y, c);
    this.glows.push({ layer: this.cur, x, y, ph, sp, grp, c });
  }
  /** A faint see-through tint at a pixel of the far layer. */
  tint(x: number, y: number, c: number, a: number): void {
    x = Math.round(x); y = Math.round(y);
    if (x >= 0 && y >= 0 && x < this.W && y < this.H) this.tints.push({ layer: 0, x, y, i: y * this.W + x, c, a });
  }
  /** A lamp with a hashed rhythm: varied period and duty so panels never strobe in step. */
  rlamp(x: number, y: number, col: number, seed: number, flags = 0, w = 1): void {
    const r1 = h32(seed, 1), r2 = h32(seed, 2), r3 = h32(seed, 3);
    this.lamp(x, y, col, 0.9 + r1 * 5.5, flags & 2 ? 1 : 0.15 + r2 * 0.75, r3, flags, w);
  }
  /** A screen: dark bezel, glass, and a registered live widget. */
  screen(kind: Kind, x: number, y: number, w: number, h: number, a = 0, b = 0): void {
    const { L, R } = this;
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    L.rect(x - 1, y - 1, x + w + 1, y + h + 1, R[0]);
    L.rect(x - 1, y - 1, x + w + 1, y, mix(R[0], R[3], 0.35));
    L.rect(x - 1, y - 1, x, y + h + 1, mix(R[0], R[3], 0.2));
    L.rect(x - 1, y + h, x + w + 1, y + h + 1, mix(R[0], hex(0x000000), 0.4));
    L.rect(x, y, x + w, y + h, (xx, yy) => (((xx + yy) & 3) === 0 && h > 6 ? mix(this.SCREEN, this.GLOW, 0.05) : this.SCREEN));
    this.widget(kind, x, y, w, h, a, b);
  }

  /**
   * One of the dash's live screens (the paged left and right screens, the speed strip: docs/dashboards.md) set
   * in the race's own bezel: a gilt lancet arch, a bolted plate, a chitin rim, an armoured visor, a veined lens,
   * a crystal octagon, a junked television or a mono monitor, a deco cameo over piano keys, a hexagon in comb.
   * `side`: 0 the left screen, 1 the right (a Morvak dash's two are never the same set).
   */
  dashScreen(kind: Kind, x: number, y: number, w: number, h: number, side: number): void {
    const { L, R, TRIM, GLOW, SCREEN } = this;
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    const x1 = x + w, y1 = y + h, ink = this.INK, strip = kind === 'strip';
    const frame = (m: number, c: number | ((xx: number, yy: number) => number)) => L.rect(x - m, y - m, x1 + m, y1 + m, c);
    switch (this.st.motif) {
      case 'sun': { // gilt, a lancet arch over the glass, a sun boss at its apex
        frame(2, (xx, yy) => (yy === y - 2 || xx === x - 2 ? mix(TRIM, 0xffffffff, 0.3) : TRIM));
        if (!strip && w > 20) {
          const ah = Math.min(5, Math.max(3, Math.round(w * 0.06)));
          for (let i = 0; i <= w + 3; i++) {
            const u = Math.abs((i - (w + 3) / 2) / ((w + 3) / 2)), top = Math.round(y - 2 - ah * (1 - Math.sqrt(u)));
            L.rect(x - 2 + i, top, x - 1 + i, y - 2, (_xx, yy) => (yy === top ? TRIM : mix(R[0], TRIM, 0.15)));
          }
          L.disc(x + w / 2, y - 2 - ah, 1.6, mix(TRIM, 0xffffffff, 0.4));
        }
        break;
      }
      case 'slit': { // a bolted plate, frosted at the glass's corners
        frame(3, (_xx, yy) => (yy === y - 3 ? mix(R[1], R[3], 0.5) : yy === y1 + 2 ? R[0] : R[1]));
        for (const [bx, by] of [[x - 2, y - 2], [x1 + 1, y - 2], [x - 2, y1 + 1], [x1 + 1, y1 + 1], [x + (w >> 1), y - 2], [x + (w >> 1), y1 + 1]]) { L.set(bx, by, R[3]); }
        break;
      }
      case 'chitin': { // a ridged chitin rim, two hooks at the top
        frame(2, (xx, yy) => (((xx + yy) >> 1) % 3 === 0 ? R[3] : R[2]));
        if (!strip) for (const [hx, s] of [[x - 2, -1], [x1 + 1, 1]] as const) { L.line(hx, y - 1, hx + s * 3, y - 5, 1.6, R[3]); L.set(hx + s * 3, y - 6, mix(R[3], 0xffffffff, 0.3)); }
        break;
      }
      case 'rivet': { // an armoured visor: a heavy frame, its brow striped and riveted
        frame(3, R[0]);
        if (!strip) {
          L.rect(x - 3, y - 6, x1 + 3, y - 2, (xx, yy) => (yy === y - 6 ? R[3] : ((xx + yy) >> 1) & 1 ? hex(0xf2c14e) : hex(0x1a1a1a)));
          for (let rx = x; rx < x1; rx += 6) L.set(rx, y1 + 1, R[3]);
        }
        break;
      }
      case 'vine': { // a lens of grown stuff, a vein glowing round it
        L.fill((xx, yy) => {
          const dx = Math.max(0, Math.max(x - xx, xx - (x1 - 1))), dy = Math.max(0, Math.max(y - yy, yy - (y1 - 1)));
          const cx = Math.min(Math.max(xx, x + 3), x1 - 4), cy = Math.min(Math.max(yy, y + 3), y1 - 4);
          return (dx > 0 || dy > 0 || Math.hypot(xx - cx, yy - cy) > 3.2) && Math.hypot(xx - cx, yy - cy) <= 5.6;
        }, (xx, yy) => ((xx * 3 + yy) % 7 === 0 ? mix(R[2], TRIM, 0.5) : R[1]), y - 4, y1 + 4);
        for (let k = 0; k < (w + h) * 2; k += 5) {
          const p = k % (2 * (w + h));
          const [gx, gy] = p < w ? [x + p, y - 2] : p < w + h ? [x1 + 1, y + p - w] : p < 2 * w + h ? [x1 - (p - w - h), y1 + 1] : [x - 2, y1 - (p - 2 * w - h)];
          this.glow(gx, gy, k * 0.21, 1.4, 0);
        }
        break;
      }
      case 'facet': { // a crystal octagon, its corner facets lit
        L.fill((xx, yy) => {
          const dx = Math.min(xx - (x - 3), x1 + 2 - xx), dy = Math.min(yy - (y - 3), y1 + 2 - yy);
          return dx >= 0 && dy >= 0 && dx + dy >= 3;
        }, (xx, yy) => ((xx + yy) % 5 === 0 ? mix(R[3], 0xffffffff, 0.4) : mix(R[2], R[3], 0.5)), y - 3, y1 + 3);
        for (const [cx, cy] of [[x - 1, y - 1], [x1, y - 1], [x - 1, y1], [x1, y1]]) L.set(cx, cy, mix(GLOW, 0xffffffff, 0.5));
        break;
      }
      case 'patch': {
        if (side === 0) { // a junked television: a brown cabinet, rounded, its knobs below
          L.fill((xx, yy) => {
            const cx = Math.min(Math.max(xx, x), x1 - 1), cy = Math.min(Math.max(yy, y), y1 - 1);
            return Math.hypot(xx - cx, yy - cy) <= 3.5;
          }, (xx, yy) => ((xx + yy * 3) % 9 === 0 ? hex(0x4a2e18) : hex(0x6a4424)), y - 4, y1 + 4);
          if (!strip) for (const kx of [x1 - 5, x1 - 11]) { L.disc(kx, y1 + 2, 1.6, hex(0x1a1410)); L.set(kx, y1 + 1, hex(0xc8c0a0)); }
        } else { // a grey mono monitor, a strip of tape on it
          frame(2, (_xx, yy) => (yy === y - 2 ? hex(0x9a9a92) : hex(0x6e6e68)));
          if (!strip) L.rect(x + 2, y1 + 1, x + 10, y1 + 2, hex(0xd8d0a8));
        }
        break;
      }
      case 'deco': { // a stepped gilt cameo frame, piano keys under it
        frame(2, (xx, yy) => ((xx === x - 2 || xx === x1 + 1) && (yy < y + 2 || yy > y1 - 3) ? mix(R[0], TRIM, 0.2) : TRIM));
        L.rect(x - 1, y - 1, x1 + 1, y, mix(TRIM, 0xffffffff, 0.35));
        if (!strip) for (let kx = x; kx < x1; kx++) { const k = (kx - x) % 4; L.set(kx, y1 + 2, k === 3 ? hex(0x14080e) : hex(0xf0e8d8)); L.set(kx, y1 + 3, k === 3 ? hex(0x14080e) : hex(0xd8ccb8)); }
        break;
      }
      default: { // white enamel, a hexagon's ends, cells round it
        L.fill((xx, yy) => {
          const half = (y1 - y + 4) / 2, k = Math.abs(yy + 0.5 - (y + y1) / 2) / half;
          const e = Math.round(k * 4);
          return xx >= x - 4 + e && xx < x1 + 4 - e;
        }, (xx, yy) => ((xx + yy) % 6 === 0 ? mix(R[3], TRIM, 0.3) : R[3]), y - 2, y1 + 2);
        break;
      }
    }
    // The glass (its picture is drawn live).
    L.rect(x, y, x1, y1, (xx, yy) => (((xx + yy) & 3) === 0 ? mix(SCREEN, GLOW, 0.05) : SCREEN));
    L.rect(x, y, x1, y + 1, mix(SCREEN, 0xff000000, 0.4));
    void ink;
    this.widget(kind, x, y, w, h, side, 0);
  }
}

/** A raised or sunken plate: light top/left edge, dark bottom/right edge. */
export function bevel(L: Layer, x0: number, y0: number, x1: number, y1: number, base: Paint, hi: number, lo: number, raised = true, onto = false): void {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  L.rect(x0, y0, x1, y1, base, onto);
  const a = raised ? hi : lo, b = raised ? lo : hi;
  L.rect(x0, y0, x1, y0 + 1, a, onto);
  L.rect(x0, y0, x0 + 1, y1, a, onto);
  L.rect(x0, y1 - 1, x1, y1, b, onto);
  L.rect(x1 - 1, y0, x1, y1, b, onto);
}

/** Four fasteners (screws or rivets) at a rectangle's corners. */
export function fasteners(L: Layer, x0: number, y0: number, x1: number, y1: number, lit: number, dark: number, inset = 2): void {
  for (const [x, y] of [[x0 + inset, y0 + inset], [x1 - inset - 1, y0 + inset], [x0 + inset, y1 - inset - 1], [x1 - inset - 1, y1 - inset - 1]]) {
    L.on(x, y, lit);
    L.on(x + 1, y + 1, dark);
  }
}

/** A vent grille: dark slots with lit lands between them. */
export function vent(L: Layer, x: number, y: number, w: number, h: number, dark: number, lit: number, vertical = false): void {
  L.rect(x, y, x + w, y + h, dark, true);
  if (vertical) for (let i = 1; i < w - 1; i += 2) L.rect(x + i, y + 1, x + i + 1, y + h - 1, lit, true);
  else for (let j = 1; j < h - 1; j += 2) L.rect(x + 1, y + j, x + w - 1, y + j + 1, lit, true);
}

/** Hazard stripes (diagonal) in a box. */
export function hazard(L: Layer, x: number, y: number, w: number, h: number, a: number, b: number, period = 4): void {
  L.rect(x, y, x + w, y + h, (xx, yy) => (((xx + yy) % (period * 2) < period) ? a : b), true);
}

/** A conduit: a thick line with a highlight along its top and clamps along its length. */
export function conduit(L: Layer, pts: number[], width: number, base: number, hi: number, lo: number, clamp: number | null = null): void {
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const x0 = pts[i], y0 = pts[i + 1], x1 = pts[i + 2], y1 = pts[i + 3];
    L.line(x0, y0 + 0.5, x1, y1 + 0.5, width, lo, true);
    L.line(x0, y0, x1, y1, width, base, true);
    L.line(x0, y0 - width * 0.25, x1, y1 - width * 0.25, Math.max(1, width * 0.3), hi, true);
    if (clamp !== null) {
      const n = Math.max(1, Math.floor(Math.hypot(x1 - x0, y1 - y0) / 14));
      for (let k = 0; k <= n; k++) {
        const t = k / n, cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t;
        L.rect(cx - 1, cy - width / 2 - 1, cx + 1, cy + width / 2 + 1, clamp, true);
      }
    }
  }
}

/** A round dial face: rim, face, and tick marks (the needle is a live widget). */
export function dial(ctx: Ctx, cx: number, cy: number, r: number, face: number, rim: number, tick: number): void {
  const { L } = ctx;
  L.disc(cx, cy, r + 1, rim);
  L.disc(cx, cy, r, face);
  for (let k = 0; k <= 8; k++) {
    const a = Math.PI * 0.8 + (k / 8) * Math.PI * 1.4;
    L.set(cx + Math.cos(a) * (r - 1), cy + Math.sin(a) * (r - 1), tick);
  }
  L.set(cx - r * 0.6, cy - r * 0.6, mix(face, hex(0xffffff), 0.3));
}

/** A bank of toggle switches with status lamps above some of them. */
export function switchBank(ctx: Ctx, x: number, y: number, cols: number, rows: number, pitch: number, seed: number, body: number, lever: number, lampCol = 1, lamps = true): void {
  const { L, R } = ctx;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const sx = x + c * pitch, sy = y + r * (pitch + 3), up = h32(c + seed, r) > 0.5;
      L.rect(sx, sy + 2, sx + 3, sy + 5, R[0]);
      L.rect(sx, sy + 2, sx + 3, sy + 3, body);
      L.rect(sx + 1, up ? sy : sy + 2, sx + 2, up ? sy + 3 : sy + 5, lever);
      if (lamps && h32(c + seed * 3, r + 9) > 0.45) ctx.rlamp(sx + 1, sy - 1, h32(c, r + seed) > 0.8 ? 3 : lampCol, seed * 131 + r * 17 + c, 0);
    }
}

/** A keypad of tiny keys. */
export function keypad(ctx: Ctx, x: number, y: number, cols: number, rows: number, key: number, back: number): void {
  const { L } = ctx;
  L.rect(x - 1, y - 1, x + cols * 3 + 1, y + rows * 3 + 1, back);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) L.rect(x + c * 3, y + r * 3, x + c * 3 + 2, y + r * 3 + 2, h32(c, r + x) > 0.85 ? ctx.GLOW : key);
}

/**
 * The annunciator (docs/dashboards.md): HUL SHD FUL MSL LCK COM in `cols` columns (four cells when `four`),
 * each cell lit whole by its signal (drawn live: cockpit/screens.ts drawAnn); painted here, its frame.
 */
export function annunciator(ctx: Ctx, x: number, y: number, cols: number, four: boolean): void {
  const { L, R } = ctx;
  const n = four ? 4 : 6, rows = Math.ceil(n / cols), cw = 17, chh = 8;
  L.rect(x - 1, y - 1, x + cols * cw, y + rows * chh, R[0]);
  for (let i = 0; i < n; i++) {
    const cx = x + (i % cols) * cw, cy = y + Math.floor(i / cols) * chh;
    L.rect(cx, cy, cx + cw - 1, cy + chh - 1, mix(ctx.SCREEN, R[1], 0.3));
  }
  ctx.widget('ann', x, y, cols * cw - 1, rows * chh - 1, four ? 4 : 6, cols);
}

/** Scuffs and chipped paint on a plate: light scratches and dark chips at corners. */
export function wear(L: Layer, x0: number, y0: number, x1: number, y1: number, amount: number, seed: number, light: number, chip: number): void {
  const n = Math.round(amount * ((x1 - x0) * (y1 - y0)) / 90);
  for (let k = 0; k < n; k++) {
    const sx = x0 + 1 + h32(seed + k, 5) * (x1 - x0 - 5), sy = y0 + 1 + h32(seed + k, 6) * (y1 - y0 - 3);
    const len = 2 + Math.floor(h32(seed + k, 7) * 4), dy = h32(seed + k, 8) > 0.5 ? 1 : 0;
    for (let i = 0; i < len; i++) L.on(sx + i, sy + (dy ? i >> 1 : 0), light);
  }
  for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x1 - 1, y0, -1, 1], [x0, y1 - 1, 1, -1], [x1 - 1, y1 - 1, -1, -1]])
    if (h32(seed, cx * 7 + cy) < amount * 1.4) {
      L.on(cx, cy, chip);
      L.on(cx + sx, cy, chip);
      if (h32(seed, cy) > 0.5) L.on(cx, cy + sy, chip);
    }
}

/** Is the whole rectangle (corners, edge midpoints, centre) solid frame? */
export function solidRect(L: Layer, x0: number, y0: number, x1: number, y1: number): boolean {
  const xm = (x0 + x1) >> 1, ym = (y0 + y1) >> 1;
  for (const [x, y] of [[x0, y0], [x1 - 1, y0], [x0, y1 - 1], [x1 - 1, y1 - 1], [xm, y0], [xm, y1 - 1], [x0, ym], [x1 - 1, ym], [xm, ym]]) if (!L.get(x, y)) return false;
  return true;
}

/** A round instrument's bezel (the radar's) in the race's shape: a ring, a plate, a hexagon, a diamond or a spiked ring. */
export function bezel(ctx: Ctx, cx: number, cy: number, r: number): void {
  const { L, R, TRIM, st } = ctx;
  const rim = (_x: number, y: number) => (y < cy - r * 0.4 ? mix(R[0], R[3], 0.3) : R[0]);
  const shape = (k: number) => (x: number, y: number): boolean => {
    const dx = Math.abs(x + 0.5 - cx), dy = Math.abs(y + 0.5 - cy), q = r + k;
    switch (st.motif) {
      case 'slit': case 'rivet': case 'patch': return dx <= q && dy <= q;
      case 'hex': return dx <= q && dx * 0.5 + dy * 0.866 <= q;
      case 'facet': return dx + dy <= q * 1.35;
      default: return dx * dx + dy * dy <= q * q;
    }
  };
  const outer = shape(4), inner = shape(2);
  L.fill((x, y) => outer(x, y) && !inner(x, y), rim, Math.floor(cy - r - 6), Math.ceil(cy + r + 7));
  L.fill((x, y) => inner(x, y), mix(R[0], hex(0x000000), 0.4), Math.floor(cy - r - 4), Math.ceil(cy + r + 5));
  if (st.motif === 'rivet' || st.motif === 'patch') for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) L.set(cx + sx * (r + 2), cy + sy * (r + 2), R[3]);
  if (st.motif === 'chitin') for (let a = 0; a < 6; a++) { const ang = a * 1.047 + 0.5; L.line(cx + Math.cos(ang) * (r + 3), cy + Math.sin(ang) * (r + 3), cx + Math.cos(ang) * (r + 7), cy + Math.sin(ang) * (r + 7), 2, R[3]); }
  if (st.motif === 'sun' || st.motif === 'deco') for (let a = 0; a < 24; a++) L.on(cx + Math.cos(a * 0.2618) * (r + 3), cy + Math.sin(a * 0.2618) * (r + 3), TRIM);
}
