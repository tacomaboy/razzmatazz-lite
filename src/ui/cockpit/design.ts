/**
 * Every race's own cockpit and bridge (docs/views-3d.md, Review): the shape of the glass, the dash's pods
 * and where the readouts sit on them, the bridge's stations, and where the horizon stands.
 *
 * The languages are the ship redesign's (tools/models/ships/REDESIGN.md): Helios lancet arches over gilt
 * lecterns, Nadir pressure-module panes over bolted canisters, Vex a raked asymmetric blade with one hooked
 * claw of instruments, Ossar a heavy visor with a chin window between two armoured blocks, Thyren a single
 * organic lens over swelling lobes, Kaelos a faceted crown over crystal shards, Morvak salvaged mismatched
 * windows over junk boxes, Dreyne a stepped deco sunrise over two slim towers and a clock, Ixara a compound
 * eye over honeycomb clusters.
 *
 * Scaled by hull: a fighter's canopy wraps up over the head with the thinnest frame; a hauler's cab has a
 * roof, an overhead panel and heavier posts; a frigate's bridge has two stations, a dreadnought's command
 * deck five. On every design the dash or sill is lowest in the middle, where the ship's own bow and forward
 * turrets are.
 */
import type { Kind } from './kit';

/** A shuttle and a freighter seat a co-pilot beside the pilot. */
export const copilot = (cls: number): boolean => cls === 1 || cls === 3;

/** A bridge whose scope is on the right (Vex, Morvak): its side consoles' screens are the other way round (cockpit/pages.ts). */
export const scopeRight = (race: number): boolean => race === 2 || race === 6;

/** A frigate and up get a bridge. */
export const isBridge = (cls: number): boolean => cls >= 4;

/** Where the horizon stands, as a fraction of the screen's height: the interior is painted to it and the seat pitched to it. */
export function horizon(cls: number): number {
  return isBridge(cls) ? 0.3 : 0.34;
}

type Pred = (x: number, y: number) => boolean;

/** The glass, in pixels: inside its outline and off its bars. */
export interface Glazing {
  out: Pred;
  /** Bars across the glass: x0, y0, x1, y1, width, in pixels. */
  bars: number[];
  /** The top of the highest glass (pixels; may be above the screen). */
  roof: number;
}

/** A console body standing in front of the glass. */
export interface Pod { inside: Pred; x0: number; y0: number; x1: number; y1: number }
export interface Slot { kind: Kind; x: number; y: number; w: number; h: number }

export interface DashPlan {
  /** The foot of the glass at column x (pixels). */
  lip: (x: number) => number;
  pods: Pod[];
  /** Screens, in pixels. */
  slots: Slot[];
  radar: { cx: number; cy: number; r: number };
  /** Annunciator panels and switch banks: x, y, columns. */
  ann: number[];
  sw: number[];
}

export interface Station { x0: number; x1: number; y0: number; y1: number; kind: Kind; crew: boolean }

export interface DeckPlan {
  sill: number;
  stations: Station[];
  /** Body of the whole console arrangement (for the shape of its sides in depth). */
  solid: Pred;
  /** Top of the near side consoles (fraction of H), whether the radar is on the left, and whether the pit has rails. */
  sideTop: number;
  radarLeft: boolean;
  rails: boolean;
  /** A carrier's well of glass looking down on her flight deck (x0, x1, its foot), between the wings. */
  well: number[] | null;
  /** The foot of the glass at column x (the sill, or the well's foot). */
  foot: (x: number) => number;
}

// ---- shapes -----------------------------------------------------------------------------------------

function polyIn(x: number, y: number, p: number[]): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], yi = p[i + 1], xj = p[j], yj = p[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Distance from a point to a segment. */
function segD(x: number, y: number, x0: number, y0: number, x1: number, y1: number): number {
  const dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / l));
  return Math.hypot(x - x0 - t * dx, y - y0 - t * dy);
}

/** Inside a pointy-topped hexagon of circumradius r. */
function hexIn(dx: number, dy: number, r: number): boolean {
  dx = Math.abs(dx); dy = Math.abs(dy);
  return dx <= r * 0.866 && dx * 0.5 + dy * 0.866 <= r * 0.866;
}

/** Inside a rounded rectangle. */
function rrIn(x: number, y: number, x0: number, y0: number, x1: number, y1: number, r: number): boolean {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.max(x0 + r, Math.min(x1 - r, x)), cy = Math.max(y0 + r, Math.min(y1 - r, y));
  return Math.hypot(x - cx, y - cy) <= r;
}

/** A pointed (lancet) arch's top over a span, `apex` at the middle, `drop` lower at the springing. */
function lancet(x: number, a0: number, a1: number, apex: number, drop: number): number {
  const k = Math.abs(x - (a0 + a1) / 2) / ((a1 - a0) / 2);
  return k > 1 ? Infinity : apex + drop * (1 - Math.sqrt(Math.max(0, 1 - k)));
}

/** The cells of a honeycomb (pointy-topped, circumradius r, one cell centred on cx, cy): is (x, y) in a cell's glass? */
function comb(x: number, y: number, cx: number, cy: number, r: number, wall: number, keep: (cx: number, cy: number) => boolean = () => true): boolean {
  const hs = r * 1.732, vs = r * 1.5;
  const row = Math.round((y - cy) / vs);
  for (let dr = -1; dr <= 1; dr++) {
    const rr = row + dr, off = rr & 1 ? hs / 2 : 0;
    const col = Math.round((x - cx - off) / hs);
    for (let dc = -1; dc <= 1; dc++) {
      const ccx = cx + off + (col + dc) * hs, ccy = cy + rr * vs;
      if (hexIn(x - ccx, y - ccy, r - wall)) return keep(ccx, ccy);
    }
  }
  return false;
}

const poly = (W: number, H: number, f: number[]): number[] => f.map((v, i) => (i & 1 ? v * H : v * W));

// ---- the glass --------------------------------------------------------------------------------------

/** A cockpit's glass (fighter .. freighter): `t` 0 for a fighter's canopy, 1 for a freighter's cab. */
export function cockpitGlazing(race: number, cls: number, W: number, H: number): Glazing {
  const t = cls / 3, S = Math.min(W, H * 1.65);
  const bw = Math.max(1.5, (0.006 + 0.007 * t) * S);
  const X = (u: number) => u * W, Y = (v: number) => v * H;
  // The roof (Per-hull): a fighter's canopy wraps over the head; a shuttle's light roof; a transport's cab
  // low and heavy; a freighter's flight deck tall, with eyebrow windows over a transom.
  const r0 = [-0.05, 0.03, 0.12, -0.01][cls] ?? 0.08;
  const bars: number[] = [];
  const bar = (u0: number, v0: number, u1: number, v1: number, k = 1) => bars.push(X(u0), Y(v0), X(u1), Y(v1), bw * k);
  let out: Pred;
  switch (race) {
    case 0: { // Helios: lancets (a fighter: one great pointed arch, with two traceried ribs)
      if (cls === 0) {
        out = (x, y) => y > lancet(x, X(-0.02), X(1.02), Y(-0.12), Y(0.5));
        bar(0.22, 1.1, 0.29, 0.32, 0.8); bar(0.29, 0.32, 0.44, 0.0, 0.8);
        bar(0.78, 1.1, 0.71, 0.32, 0.8); bar(0.71, 0.32, 0.56, 0.0, 0.8);
      } else {
        const g = X(0.007 + 0.006 * t);
        const spans = [[0.02, 0.27, r0 + 0.13], [0.27, 0.73, r0], [0.73, 0.98, r0 + 0.13]];
        out = (x, y) => spans.some(([a, b, ap]) => x > X(a) + g && x < X(b) - g && y > lancet(x, X(a) + g, X(b) - g, Y(ap), Y(0.13)));
        bar(0.02, 0.52, 0.27, 0.52, 0.8); bar(0.73, 0.52, 0.98, 0.52, 0.8);
      }
      break;
    }
    case 1: { // Nadir: pressure-module panes with rounded corners
      const rad = Y(cls === 0 ? 0.1 : 0.06);
      if (cls === 0) {
        out = (x, y) => rrIn(x, y, X(0.03), Y(r0 + 0.04), X(0.97), Y(1.3), rad);
        bar(0.3, 0.0, 0.3, 1.1); bar(0.7, 0.0, 0.7, 1.1); bar(0.03, 0.15, 0.3, 0.15); bar(0.7, 0.15, 0.97, 0.15);
      } else {
        const panes = [[0.03, 0.29, r0 + 0.08], [0.31, 0.69, r0], [0.71, 0.97, r0 + 0.08]];
        out = (x, y) => panes.some(([a, b, top]) => rrIn(x, y, X(a), Y(top), X(b), Y(1.3), rad));
      }
      break;
    }
    case 2: { // Vex: a raked blade, high on the left, toothed along its top, with slanted pillars
      const r = cls === 0 ? -0.04 : r0;
      const top = (x: number) => { const u = x / W; return Y(r + 0.22 * Math.max(0, u - 0.3) / 0.7 + (u < 0.3 ? (0.3 - u) * 0.25 : 0)) + ((u * 17) % 1 < 0.3 ? Y(0.022) : 0); };
      out = (x, y) => y > top(x) && x > X(0.012) + Math.max(0, Y(0.5) - y) * 0.12;
      bar(0.63, 1.1, 0.76, 0.05, 1.3);
      bar(0.09, 1.1, 0.16, 0.05);
      if (cls > 0) bar(0.76, 0.24 + r, 1.0, 0.36 + r, 0.8);
      break;
    }
    case 3: { // Ossar: an armoured visor and a chin window under it, chamfered
      const c = Y(0.05);
      const vt = Y(r0 + 0.07), vb = Y(0.63), ct = Y(0.68);
      out = (x, y) => {
        if (y > vt && y < vb && x > X(0.05) && x < X(0.95)) return x - X(0.05) + (y - vt) > c && X(0.95) - x + (y - vt) > c && x - X(0.05) + (vb - y) > c * 0.5 && X(0.95) - x + (vb - y) > c * 0.5;
        return y > ct && x > X(0.34) && x < X(0.66) && x - X(0.34) + (y - ct) > c * 0.6 && X(0.66) - x + (y - ct) > c * 0.6;
      };
      bar(0.31, 0.0, 0.31, 0.63, 1.6); bar(0.69, 0.0, 0.69, 0.63, 1.6);
      break;
    }
    case 4: { // Thyren: one organic lens, ribbed
      const rv = cls === 0 ? 0.68 : 0.62 - 0.05 * t;
      out = (x, y) => ((x / W - 0.5) / 0.53) ** 2 + ((y / H - 0.64) / rv) ** 2 < 1;
      const rib = (s: number) => {
        const p = [0.2, 1.1, 0.235, 0.62, 0.32, 0.27, 0.45, 0.0];
        const n = cls === 0 ? 6 : 8;
        for (let i = 0; i + 2 < n; i += 2) bar(0.5 + (p[i] - 0.5) * s, p[i + 1], 0.5 + (p[i + 2] - 0.5) * s, p[i + 3], 1.2);
      };
      rib(1); rib(-1);
      break;
    }
    case 5: { // Kaelos: a faceted crown: an octagon with a V of facets at the top and diagonal facets either side
      const top = Y(r0), shoulder = Y(r0 + 0.3);
      const outline = poly(W, H, [0, r0 + 0.3, 0.17, r0, 0.83, r0, 1, r0 + 0.3, 1, 1.3, 0, 1.3]);
      out = (x, y) => y > top && y > shoulder - (Math.min(x, W - x) / (W * 0.17)) * (shoulder - top) && polyIn(x, y, outline);
      bar(0.31, r0, 0.5, r0 + 0.16, 0.8); bar(0.69, r0, 0.5, r0 + 0.16, 0.8);
      bar(0.31, r0, 0.13, 0.74, 0.8); bar(0.69, r0, 0.87, 0.74, 0.8);
      bar(0.0, 0.5, 0.13, 0.74, 0.8); bar(1.0, 0.5, 0.87, 0.74, 0.8);
      break;
    }
    case 6: { // Morvak: a salvaged pane set crooked, a porthole and a small side light, braces welded across
      const r = cls === 0 ? -0.04 : r0;
      const main = poly(W, H, [0.19, 0.1 + r, 0.8, 0.14 + r, 0.83, 1.3, 0.17, 1.3]);
      const pr = Y(0.1);
      out = (x, y) => polyIn(x, y, main) || Math.hypot(x - X(0.085), y - Y(0.42)) < pr || (x > X(0.865) && x < X(0.955) && y > Y(0.24) && y < Y(0.62));
      bar(0.34, 0.0, 0.34, 0.42, 1.7); bar(0.66, 0.1 + r, 0.8, 0.42);
      if (cls > 0) bar(0.19, 0.3, 0.34, 0.3, 1.2);
      break;
    }
    case 7: { // Dreyne: a stepped deco sunrise, gilt rays fanning from under the dash
      const step = (x: number) => { const d = Math.abs(x / W - 0.5); return d < 0.13 ? 0 : d < 0.26 ? 1 : d < 0.38 ? 2 : 3; };
      out = (x, y) => x > X(0.03) && x < X(0.97) && y > Y(r0 + 0.04 + 0.045 * step(x));
      for (const [u, v] of [[0.2, -0.05], [0.8, -0.05], [0.03, 0.3], [0.97, 0.3]]) bar(0.5, 1.15, u, v, 0.7);
      break;
    }
    default: { // Ixara: a compound eye, a great central cell among small ones
      const cr = Y(0.4), cx = X(0.5), cy = Y(0.55), r = Y(cls === 0 ? 0.15 : 0.16), wall = Math.max(1.5, bw * 0.7);
      const clear = (ccx: number, ccy: number) => !hexIn(ccx - cx, ccy - cy, cr + r * 0.9);
      out = (x, y) => {
        if (((x / W - 0.5) / 0.52) ** 2 + ((y / H - 0.6) / (0.64 - 0.04 * t)) ** 2 > 1) return false;
        if (hexIn(x - cx, y - cy, cr)) return hexIn(x - cx, y - cy, cr - wall);
        return comb(x, y, cx, cy, r, wall, clear);
      };
      break;
    }
  }
  // The hull's own frame over the race's glass (Per-hull).
  if (cls === 1) { bar(0.115, 1.1, 0.165, r0, 1.9); bar(0.885, 1.1, 0.835, r0, 1.9); } // a courier's door posts: side windows for the pair of seats
  if (cls === 2) bar(-0.1, 0.215, 1.1, 0.215, 2.6); // a cab's roof beam: a strip of skylight over it
  if (cls === 3) {
    bar(-0.1, 0.13, 1.1, 0.13, 2.2); // the transom under the eyebrow windows
    for (const u of [0.2, 0.4, 0.6, 0.8]) bar(u, r0, u + (u - 0.5) * 0.05, 0.13, 1.1);
    bar(0.075, 1.1, 0.105, 0.13, 1.7); bar(0.925, 1.1, 0.895, 0.13, 1.7); // side windows either side of the wide glass
  }
  return { out, bars, roof: Y(r0) };
}

/**
 * What each warship's bridge is (Per-hull): how far its walls close in on the window (each side, a fraction
 * of the width), how low its ceiling comes, armour bands across the glass (fractions of the height: centre,
 * thickness), and the gauge of its window bars.
 */
export interface BridgeHull { inset: number; ceil: number; armour: number[]; heavy: number }
export const BRIDGE_HULLS: BridgeHull[] = [
  { inset: 0.09, ceil: 0.15, armour: [], heavy: 1.2 }, // frigate: a compact combat bridge, low and close
  { inset: 0.2, ceil: 0.05, armour: [], heavy: 1.4 }, // destroyer: a narrow attack bridge, tall glass between splayed walls
  { inset: 0, ceil: 0.07, armour: [], heavy: 1 }, // cruiser: the full command bridge
  { inset: 0.025, ceil: 0.1, armour: [0.255, 0.05, 0.47, 0.045], heavy: 1.6 }, // battlecruiser: armoured, slit glazing
  { inset: 0, ceil: 0.06, armour: [], heavy: 1 }, // carrier: a flight-control bridge, a well of glass looking down on the deck
  { inset: 0, ceil: 0.02, armour: [], heavy: 1.1 }, // dreadnought: the flagship command deck, the tallest glass
];
export const bridgeHull = (cls: number): BridgeHull => BRIDGE_HULLS[Math.max(0, Math.min(5, cls - 4))];

/** A bridge's window (frigate .. dreadnought): the race's window wall set in the hull's opening. */
export function bridgeGlazing(race: number, cls: number, W: number, H: number, sill: number): Glazing {
  const h = bridgeHull(cls), ox = Math.round(W * h.inset), Wi = W - ox * 2;
  const g = raceBridge(race, cls, Wi, H, h.ceil, h.heavy);
  const bars = g.bars.map((v, i) => (i % 5 === 0 || i % 5 === 2 ? v + ox : v));
  const bw = Math.max(2, 0.009 * Math.min(W, H * 1.6));
  for (let i = 0; i < h.armour.length; i += 2) bars.push(-W * 0.1, h.armour[i] * H, W * 1.1, h.armour[i] * H, Math.max(bw * 2, h.armour[i + 1] * H));
  void sill;
  return { out: (x, y) => x >= ox && x < ox + Wi && g.out(x - ox, y), bars, roof: g.roof };
}

/** The race's window wall, `W` wide, its ceiling at `ceil` of the height and its bars `heavy` times their gauge. */
function raceBridge(race: number, cls: number, W: number, H: number, ceil: number, heavy: number): Glazing {
  const k = cls - 4, t = k / 5, S = Math.min(W, H * 1.6);
  const bw = Math.max(2, (0.007 + 0.004 * t) * S) * heavy;
  const X = (u: number) => u * W, Y = (v: number) => v * H;
  const bars: number[] = [];
  const bar = (u0: number, v0: number, u1: number, v1: number, w = 1) => bars.push(X(u0), Y(v0), X(u1), Y(v1), bw * w);
  let out: Pred;
  switch (race) {
    case 0: { // Helios: a row of lancets, the middle one tallest
      const g = X(0.006 + 0.003 * t);
      const spans = k === 0 ? [[0.03, 0.3, 0.08], [0.3, 0.7, 0], [0.7, 0.97, 0.08]]
        : [[0.03, 0.17, 0.11], [0.17, 0.34, 0.05], [0.34, 0.66, 0], [0.66, 0.83, 0.05], [0.83, 0.97, 0.11]];
      out = (x, y) => spans.some(([a, b, ap]) => x > X(a) + g && x < X(b) - g && y > lancet(x, X(a) + g, X(b) - g, Y(ceil + ap), Y(0.1)));
      if (k > 0) { bar(0.03, 0.3, 0.17, 0.3, 0.7); bar(0.83, 0.3, 0.97, 0.3, 0.7); }
      break;
    }
    case 1: { // Nadir: one long pressure-module window, rounded, with two posts (four on the big hulls)
      out = (x, y) => rrIn(x, y, X(0.04), Y(ceil + 0.06), X(0.96), Y(1.3), Y(0.07));
      bar(0.22, 0, 0.22, 1.1, 1.3); bar(0.78, 0, 0.78, 1.1, 1.3);
      if (k >= 3) { bar(0.09, 0, 0.09, 1.1); bar(0.91, 0, 0.91, 1.1); }
      break;
    }
    case 2: { // Vex: raked high on the left, toothed, its posts leaning
      const top = (x: number) => { const u = x / W; return Y(ceil + 0.17 * u) + ((u * 13) % 1 < 0.28 ? Y(0.025) : 0); };
      out = (x, y) => y > top(x) && x > X(0.02) + Math.max(0, Y(0.5) - y) * 0.15 && x < X(0.985);
      bar(0.27, 1.1, 0.35, 0, 1.3); bar(0.71, 1.1, 0.8, 0, 1.1);
      if (k >= 3) bar(0.88, 1.1, 0.95, 0.2);
      break;
    }
    case 3: { // Ossar: a heavy grid, chamfered, with a transom above the horizon
      const c = Y(0.05), vt = Y(ceil + 0.03);
      out = (x, y) => y > vt && x > X(0.04) && x < X(0.96) && x - X(0.04) + (y - vt) > c && X(0.96) - x + (y - vt) > c;
      for (const u of k === 0 ? [0.3, 0.7] : [0.2, 0.38, 0.62, 0.8]) bar(u, 0, u, 1.1, 1.6);
      bar(0.04, 0.2, 0.96, 0.2, 1.2);
      break;
    }
    case 4: { // Thyren: a great lens, two ribs grown across it
      out = (x, y) => ((x / W - 0.5) / 0.5) ** 2 + ((y / H - 0.78) / (0.73 - ceil)) ** 2 < 1;
      for (const s of [1, -1]) {
        const p = [0.24, 1.1, 0.27, 0.55, 0.36, 0.2, 0.47, 0.0];
        for (let i = 0; i + 2 < p.length; i += 2) bar(0.5 + (p[i] - 0.5) * s, p[i + 1], 0.5 + (p[i + 2] - 0.5) * s, p[i + 3], 1.2);
      }
      break;
    }
    case 5: { // Kaelos: a zigzag crown of facets
      const top = (x: number) => { const q = (x / W) * 5; return Y(ceil + 0.07 * Math.abs((q % 1) * 2 - 1)); };
      out = (x, y) => y > top(x) && x > X(0.02) && x < X(0.98);
      bar(0.2, ceil, 0.06, 0.62, 0.8); bar(0.2, ceil, 0.34, 0.62, 0.8);
      bar(0.8, ceil, 0.94, 0.62, 0.8); bar(0.8, ceil, 0.66, 0.62, 0.8);
      bar(0.02, 0.2, 0.2, ceil, 0.7); bar(0.98, 0.2, 0.8, ceil, 0.7);
      break;
    }
    case 6: { // Morvak: three windows that never matched: a braced slab, a crooked main pane, a porthole
      const main = poly(W, H, [0.31, ceil, 0.73, ceil + 0.03, 0.75, 1.3, 0.31, 1.3]);
      const pr = Y(0.16);
      out = (x, y) => polyIn(x, y, main) || (x > X(0.03) && x < X(0.29) && y > Y(0.17)) || Math.hypot(x - X(0.87), y - Y(0.42)) < pr || (x > X(0.79) && x < X(0.96) && y > Y(ceil + 0.02) && y < Y(0.2));
      bar(0.03, 0.17, 0.29, 0.6, 1.0); bar(0.52, ceil, 0.52, 0.18, 1.6);
      break;
    }
    case 7: { // Dreyne: a wide stepped window, rays fanning up from under the floor
      const step = (x: number) => { const d = Math.abs(x / W - 0.5); return d < 0.14 ? 0 : d < 0.27 ? 1 : d < 0.4 ? 2 : 3; };
      out = (x, y) => x > X(0.03) && x < X(0.97) && y > Y(ceil + 0.035 * step(x));
      for (const [u, v] of [[0.3, 0], [0.7, 0], [0.1, 0.1], [0.9, 0.1]]) bar(0.5, 1.5, u, v, 0.9);
      break;
    }
    default: { // Ixara: a honeycomb, a great central cell
      const cr = Y(0.33), cx = X(0.5), cy = Y(0.42), r = Y(0.15 - 0.01 * t), wall = Math.max(2, bw * 0.7);
      const clear = (ccx: number, ccy: number) => !hexIn(ccx - cx, ccy - cy, cr + r * 0.9);
      out = (x, y) => {
        if (y < Y(ceil) || x < X(0.02) || x > X(0.98)) return false;
        if (hexIn(x - cx, y - cy, cr)) return hexIn(x - cx, y - cy, cr - wall);
        return comb(x, y, cx, cy, r, wall, clear);
      };
      break;
    }
  }
  return { out, bars, roof: Y(ceil) };
}

/** Is (x, y) glass: inside the outline, above the foot, off every bar? */
export function glassTest(g: Glazing, foot: (x: number) => number): Pred {
  return (x, y) => {
    if (y >= foot(x) - 2 || y <= g.roof || !g.out(x, y)) return false;
    const b = g.bars;
    for (let i = 0; i < b.length; i += 5) if (segD(x, y, b[i], b[i + 1], b[i + 2], b[i + 3]) < b[i + 4] / 2) return false;
    return true;
  };
}

// ---- the dash ---------------------------------------------------------------------------------------

/** The dash of a fighter .. freighter: its foot of glass, its pods and where each readout is. */
export function dashPlan(race: number, cls: number, Wf: number, H: number, narrow: boolean): DashPlan {
  // A two-seat hull's pilot has the left of the panel; the right is the co-pilot's (Per-hull: cockpit/hull.ts).
  const W = copilot(cls) ? Math.round(Wf * 0.85) : Wf;
  const X = (u: number) => Math.round(u * W), Y = (v: number) => Math.round(v * H);
  const sw = Math.round(Math.max(52, W * 0.15)), sh = Math.round(H * 0.097), ns = Math.round(Math.min(W * 0.15, H * 0.16));
  const rr = Math.min(H * 0.075, W * 0.062);
  // Haulers sit a little higher over a longer nose: their dash is a little higher too.
  const up = cls >= 2 ? 0.015 : 0;
  const pods: Pod[] = [], slots: Slot[] = [], ann: number[] = [], sw2: number[] = [];
  const P = (f: number[]) => { const p = poly(W, H, f.map((v, i) => (i & 1 ? v - up : v))); let x0 = W, y0 = H, x1 = 0, y1 = 0; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); } pods.push({ inside: (x, y) => polyIn(x + 0.5, y + 0.5, p), x0, y0, x1, y1 }); };
  const E = (cu: number, cv: number, ru: number, rv: number) => pods.push({ inside: (x, y) => ((x + 0.5 - cu * W) / (ru * W)) ** 2 + ((y + 0.5 - (cv - up) * H) / (rv * H)) ** 2 < 1, x0: (cu - ru) * W, y0: (cv - up - rv) * H, x1: (cu + ru) * W, y1: Math.min(H, (cv - up + rv) * H) });
  const R = (u0: number, v0: number, u1: number, v1: number, rad = 0) => pods.push({ inside: (x, y) => rrIn(x + 0.5, y + 0.5, u0 * W, (v0 - up) * H, u1 * W, (v1 - up) * H + (rad ? rad : 0), rad), x0: u0 * W, y0: (v0 - up) * H, x1: u1 * W, y1: v1 * H });
  const screen = (kind: Kind, x: number, y: number, w: number, h: number) => slots.push({ kind, x: Math.round(x), y: Math.round(y - up * H), w: Math.round(w), h: Math.round(h) });
  // The live dash (docs/dashboards.md): the left screen (SHIP, DMG, WPN) LH tall, the annunciator under it;
  // the right screen (TGT, COM, CRG) under the speed strip, the pair as tall as the left. `wide`: the right
  // one takes in the column at its `side` the shield and hull gauges had.
  const LH = Math.round(H * 0.17), SH = Math.max(4, Math.round(H * 0.02));
  const status = (x: number, y: number, w = sw, annun = true) => { screen('left', x, y, w, LH); if (annun) ann.push(Math.round(x), Math.round(y + LH + 5 - up * H), narrow ? 2 : 3); };
  const flight = (x: number, y: number, side: 1 | -1, w = sw, wide = !narrow) => {
    const ex = wide ? 5 + Math.round(sh * 0.55) : 0, x0 = side > 0 ? x : x - ex;
    screen('strip', x0, y, w + ex, SH);
    screen('right', x0, y + SH + 2, w + ex, LH - SH - 2);
  };
  /** The row under a screen (its annunciator, the nav), and the size a square there may be before the frame's foot. */
  const under = (y: number) => y + LH + 5;
  const fit = (y: number, s: number) => Math.max(12, Math.min(s, Math.round(H - 3 - (y - up * H))));
  const nav = (x: number, y: number, s = ns) => screen('nav', x, y, s, s);
  let lip: (x: number) => number;
  let radar = { cx: W / 2, cy: Y(0.93), r: rr };
  const q = (x: number) => ((x / W - 0.5) * 2) ** 2;
  switch (race) {
    case 0: { // Helios: two gilt lecterns leaning in, a low altar between them with the sun-dish radar
      lip = (x) => Y(0.8 - up - 0.1 * Math.max(0, Math.abs(x / W - 0.5) - 0.2) / 0.3);
      P([0, 0.64, 0.3, 0.69, 0.33, 1.02, 0, 1.02]); P([1, 0.64, 0.7, 0.69, 0.67, 1.02, 1, 1.02]);
      P([0.41, 0.865, 0.59, 0.865, 0.62, 1.02, 0.38, 1.02]);
      // (The screens in from the frame's edges, so a lean of the head does not take them off it.)
      status(X(0.045), Y(0.705), sw * 0.95); nav(X(0.045) + sw * 0.95 + 5, Y(0.705), Math.min(ns, X(0.3) - X(0.045) - Math.round(sw * 0.95) - 6));
      flight(X(0.955) - sw * 0.95, Y(0.705), -1, sw * 0.95);
      sw2.push(X(0.72), Y(0.88), narrow ? 4 : 7);
      radar = { cx: W / 2, cy: Y(0.94 - up), r: Math.min(rr, H * 0.062) };
      break;
    }
    case 1: { // Nadir: two bolted canisters and a radar puck standing on a bare sill
      lip = () => Y(0.84 - up);
      R(0.02, 0.6, 0.27, 1.05, H * 0.04); R(0.73, 0.6, 0.98, 1.05, H * 0.04); R(0.43, 0.87, 0.57, 1.05, H * 0.03);
      // (The left screen on the left canister, the nav beside it, the annunciator under them.)
      status(X(0.04), Y(0.64), sw);
      nav(X(0.04) + sw + 4, Y(0.64), Math.max(16, Math.min(ns, X(0.265) - X(0.04) - sw - 4)));
      flight(X(0.75), Y(0.64), 1, X(0.14));
      sw2.push(X(0.75), Y(0.84), narrow ? 4 : 8);
      radar = { cx: W / 2, cy: Y(0.95 - up), r: Math.min(rr, H * 0.055) };
      break;
    }
    case 2: { // Vex: one hooked claw on the left carries everything; the right side drops away to a small claw with the map
      lip = (x) => Y((x < W * 0.5 ? 0.8 : 0.84) - up);
      P([0, 0.55, 0.19, 0.59, 0.38, 0.73, 0.45, 0.86, 0.41, 1.02, 0, 1.02]);
      P([0.79, 1.02, 0.83, 0.77, 0.97, 0.66, 1, 0.64, 1, 1.02]);
      // (Both screens on the claw, one over the other: the scope beside them.)
      status(X(0.04), Y(0.61), sw * 0.9, false);
      flight(X(0.04), under(Y(0.61)), 1, sw * 0.9, false);
      radar = { cx: X(0.04) + sw * 0.9 + 8 + rr, cy: Y(0.78 - up), r: rr };
      { const ny = Y(0.76), s = Math.max(12, Math.min(ns, X(0.14), Math.round(H - 21 - ny + up * H))); nav(X(0.845), ny, s);
        // (The annunciator's four cells, two by two, on the small claw under the map: the map as big as leaves them room.)
        ann.push(X(0.845), Math.round(ny + s + 3 - up * H), -2); }
      sw2.push(X(0.94), Y(0.93), 2);
      break;
    }
    case 3: { // Ossar: two armoured blocks either side of the chin window
      lip = (x) => (Math.abs(x / W - 0.5) < 0.17 ? Y(0.88 - up) : Y(0.66 - up));
      P([0, 0.62, 0.28, 0.62, 0.32, 0.66, 0.32, 1.02, 0, 1.02]); P([1, 0.62, 0.72, 0.62, 0.68, 0.66, 0.68, 1.02, 1, 1.02]);
      status(X(0.035), Y(0.66), sw * 0.95);
      radar = { cx: X(0.035) + sw * 0.95 + 8 + rr, cy: Y(0.66 - up) + rr + 1, r: rr };
      flight(X(0.71), Y(0.66), 1, sw * 0.95, false); screen('compass', X(0.71), under(Y(0.66)), sw * 0.95, 7);
      nav(X(0.975) - ns, Y(0.66) + sh * 0.62 + 6 + Math.round(sh * 0.38), Math.min(ns, Y(0.32) - sh - 4));
      sw2.push(X(0.025), Y(0.92), narrow ? 4 : 8);
      break;
    }
    case 4: { // Thyren: two swelling lobes and a bud between them; the membrane between sags lowest in the middle
      lip = (x) => Y(0.82 - up - 0.06 * q(x));
      E(0.15, 0.87, 0.17, 0.27); E(0.85, 0.87, 0.17, 0.27); E(0.5, 0.99, 0.08, 0.1);
      status(X(0.045), Y(0.68), sw * 0.95);
      // (The right screen out on the right lobe, where it swells to hold it.)
      flight(X(0.745), Y(0.68), 1, sw * 0.95);
      { const ny = under(Y(0.68)), s = fit(ny, Math.min(ns, Y(0.22))), rx = X(0.745) + sw * 0.95 + (narrow ? 0 : 5 + Math.round(sh * 0.55)); nav(rx - s, ny, s); }
      radar = { cx: W / 2, cy: Y(0.95 - up), r: Math.min(rr, H * 0.05) };
      break;
    }
    case 5: { // Kaelos: two crystal shards and a diamond between them; the dash is a V, lowest in the middle
      lip = (x) => Y(0.83 - up - 0.36 * Math.abs(x / W - 0.5));
      P([0, 0.58, 0.12, 0.62, 0.3, 0.74, 0.36, 0.86, 0.3, 1.02, 0, 1.02]); P([1, 0.58, 0.88, 0.62, 0.7, 0.74, 0.64, 0.86, 0.7, 1.02, 1, 1.02]);
      P([0.5, 0.86, 0.565, 0.94, 0.5, 1.02, 0.435, 0.94]);
      const kl = X(narrow ? 0.02 : 0.04);
      status(kl, Y(0.665), sw * 0.9, false); ann.push(kl + 4, Math.round(under(Y(0.665)) - up * H), narrow ? 2 : 3); nav(X(0.2), Y(0.755), Math.min(ns, X(0.1), cls === 0 ? Y(0.885) - 3 - Y(0.755) : ns));
      flight(X(narrow ? 0.98 : 0.96) - sw * 0.9, Y(0.665), -1, sw * 0.9);
      radar = { cx: W / 2, cy: Y(0.945 - up), r: Math.min(rr, H * 0.05) };
      sw2.push(X(0.72), Y(0.82), 4);
      break;
    }
    case 6: { // Morvak: a crate, a tilted box, a radar on a pole and a big lopsided block on the right
      lip = (x) => Y(0.79 - up + 0.03 * (x / W - 0.5) * 2);
      R(0, 0.58, 0.215, 1.02); P([0.22, 0.73, 0.37, 0.7, 0.38, 1.02, 0.22, 1.02]);
      P([0.7, 0.67, 0.86, 0.66, 0.86, 0.63, 1, 0.63, 1, 1.02, 0.7, 1.02]); R(0.617, 0.83, 0.627, 1.02);
      // (A television on the crate, a mono monitor on the tilted box.)
      status(X(0.03), Y(0.615), X(0.175));
      // (The monitor's top no higher than the pod it stands on reaches into the glass.)
      flight(X(0.232), Y(0.735) + Math.round(H * 0.02), 1, X(0.13), false);
      nav(X(0.715), Y(0.71)); screen('shield', X(0.715) + ns + 5, Y(0.67), sh * 0.55, sh * 0.55); screen('hull', X(0.715) + ns + 5, Y(0.67) + sh * 0.62, sh * 0.55, sh * 0.38);
      radar = { cx: X(0.622), cy: Y(0.8 - up), r: Math.min(rr, H * 0.06) };
      break;
    }
    case 7: { // Dreyne: two slim stepped towers, a clock low in the middle, the dash a long low sweep
      lip = (x) => Y(0.79 - up - 0.05 * q(x) ** 2);
      P([0.1, 0.69, 0.13, 0.69, 0.13, 0.66, 0.27, 0.66, 0.27, 0.69, 0.3, 0.69, 0.3, 1.02, 0.1, 1.02]);
      P([0.7, 0.69, 0.73, 0.69, 0.73, 0.66, 0.87, 0.66, 0.87, 0.69, 0.9, 0.69, 0.9, 1.02, 0.7, 1.02]);
      E(0.5, 0.97, 0.075, 0.12);
      // (The annunciator under the left screen on its tower; the nav and the shield ring under the right one on its.)
      // (A shuttle's ROUTE panel and a freighter's quadrant stand under the left tower: their annunciator goes left of it.)
      const twoSeat = cls === 1 || cls === 3;
      status(X(0.12), Y(0.71), X(0.16), !twoSeat);
      if (twoSeat) ann.push(Math.max(4, X(0.1) - 36), Math.round(under(Y(0.71)) - up * H), narrow ? 2 : 3);
      flight(X(0.72), Y(0.71), 1, X(0.16), false);
      { const ny = under(Y(0.71)), s = fit(ny, ns); nav(X(0.72), ny, s); screen('shield', X(0.72) + s + 5, ny, Math.min(s, Math.round(sh * 0.8)), Math.min(s, Math.round(sh * 0.8))); }
      sw2.push(X(0.915), Y(0.82), 2);
      radar = { cx: W / 2, cy: Y(0.955 - up), r: Math.min(rr, H * 0.06) };
      break;
    }
    default: { // Ixara: two honeycomb clusters, low in the middle
      lip = (x) => Y(0.82 - up - 0.08 * q(x));
      const r = H * 0.105, hs = r * 1.732;
      const cell = (cx: number, cy: number) => pods.push({ inside: (x, y) => hexIn(x + 0.5 - cx, y + 0.5 - cy, r), x0: cx - hs / 2, y0: cy - r, x1: cx + hs / 2, y1: cy + r });
      for (const s of [-1, 1]) {
        const ex = s < 0 ? 0 : W;
        for (const [k, row] of [[0, 0], [1, 0], [2, 0], [0.5, 1], [1.5, 1], [0, 2], [1, 2]]) cell(ex - s * (hs * 0.45 + k * hs), H * (0.71 - up) + row * r * 1.5);
      }
      status(X(0.035), Y(0.68), sw * 0.95, false);
      flight(X(0.965) - sw * 0.95, Y(0.68), -1, sw * 0.95);
      // (The nav under the left screen, and left of it the annunciator's four cells in a column; where the column is
      // too tall for the room under the screen, the cells two by two under it, and the nav right of them if a
      // shuttle's ROUTE panel or a freighter's quadrant leaves it room.)
      {
        const ny = under(Y(0.68)), s = fit(ny, Math.min(ns, Y(0.2))), nx = X(0.02) + hs * 0.5, ay = Math.round(ny - up * H);
        if (ay + 32 <= H - 2) { nav(nx, ny, s); ann.push(nx - 20, ay, -1); }
        else {
          const ax = X(0.035), n2 = ax + 37, room = (cls === 1 || cls === 3 ? Math.round(Wf * 0.15) - 3 : W - 4) - n2;
          ann.push(ax, ay, -2);
          if (room >= 12) nav(n2, ny, Math.min(s, room));
        }
      }
      radar = { cx: W - hs * 1.4, cy: Y(0.92 - up), r: Math.min(rr, r * 0.8) };
      break;
    }
  }
  const raceLip = lip;
  return { lip: W === Wf ? lip : (x) => raceLip((x * W) / Wf), pods, slots, radar, ann, sw: sw2 };
}

// ---- the bridge -------------------------------------------------------------------------------------

/**
 * The bridge of a frigate .. dreadnought: its sill, its stations in the race's arrangement, laid out as the
 * hull's bridge is (Per-hull): a frigate's two close together; a destroyer's at its walls round an attack
 * console; a cruiser's full row; a battlecruiser's in two wings round the gunnery station; a carrier's in
 * two wings either side of the well of glass over her flight deck; a dreadnought's in two tiers round a plot table.
 */
export function deckPlan(race: number, cls: number, W: number, H: number): DeckPlan {
  const k = Math.max(0, Math.min(5, cls - 4));
  const sill = Math.round(H * [0.665, 0.67, 0.675, 0.68, 0.62, 0.6][k]);
  const s = sill / H;
  const st: Station[] = [];
  const add = (u0: number, u1: number, v0: number, v1: number, kind: Kind = 'hex') => st.push({ x0: Math.round(u0 * W), x1: Math.round(u1 * W), y0: Math.round(v0 * H), y1: Math.round(v1 * H), kind, crew: true });
  let sideTop = 0.78, radarLeft = true, rails = false;
  // Evenly along a span, each station's top and depth given by where it is.
  const along = (u0: number, u1: number, m: number, top: (u: number, i: number) => number, depth: (u: number) => number, gap = 0.012) => {
    const w = (u1 - u0 - gap * (m - 1)) / m;
    for (let i = 0; i < m; i++) { const a = u0 + i * (w + gap), c = a + w / 2; add(a, a + w, top(c, i), top(c, i) + depth(c)); }
  };
  /** The race's stations, m of them over u0..u1, `dv` nearer down the deck, their depth scaled by z. */
  const row = (u0: number, u1: number, m: number, dv = 0, z = 1) => {
    const b = s + dv;
    switch (race) {
      case 0: // Helios: two raised galleries, the aisle to the window open between them
        if (u0 < 0.4 && u1 > 0.6 && m > 1) {
          const g = (u1 - u0) * 0.36;
          along(u0, u0 + g, Math.ceil(m / 2), () => b + 0.03, () => 0.075 * z);
          along(u1 - g, u1, Math.floor(m / 2), () => b + 0.03, () => 0.075 * z);
        } else along(u0, u1, m, () => b + 0.03, () => 0.075 * z);
        sideTop = 0.8; rails = true;
        break;
      case 1: // Nadir: one straight row
        along(u0, u1, m, () => b + 0.045, () => 0.075 * z, 0.006);
        sideTop = 0.79; rails = true;
        break;
      case 2: // Vex: an arc swept to the left: the stations there nearer and bigger
        along(u0, u1, m, (u) => b + 0.03 + 0.07 * (1 - u), (u) => (0.06 + 0.04 * (1 - u)) * z, 0.02);
        sideTop = 0.8; radarLeft = false;
        break;
      case 3: { // Ossar: heavy blocks of two
        const n2 = Math.ceil(m / 2), w = Math.min(0.1, (u1 - u0) / (n2 * 2) - 0.006);
        for (let i = 0; i < n2; i++) {
          const c = n2 === 1 ? (u0 + u1) / 2 : u0 + w + 0.004 + ((u1 - u0 - 2 * w - 0.008) * i) / (n2 - 1), two = i * 2 + 1 < m;
          if (two) { add(c - w - 0.004, c - 0.004, b + 0.04, b + 0.04 + 0.08 * z); add(c + 0.004, c + w + 0.004, b + 0.04, b + 0.04 + 0.08 * z); } else add(c - w / 2, c + w / 2, b + 0.04, b + 0.04 + 0.08 * z);
        }
        sideTop = 0.76; rails = true;
        break;
      }
      case 4: // Thyren: round pods, staggered
        along(u0, u1, m, (u) => b + 0.03 + (Math.round(u * 10) % 2 ? 0.03 : 0), () => 0.08 * z, 0.03);
        sideTop = 0.82;
        break;
      case 5: // Kaelos: a V pointing at the window: the middle stations far, the ends near
        along(u0, u1, m, (u) => b + 0.025 + 0.08 * Math.abs(u - 0.5) * 2, (u) => (0.06 + 0.03 * Math.abs(u - 0.5) * 2) * z, 0.02);
        sideTop = 0.81;
        break;
      case 6: { // Morvak: whatever was to hand, at whatever height
        let u = u0 + 0.01;
        const span = u1 - u0 - 0.02;
        for (let i = 0; i < m; i++) {
          const w = (span / m) * (0.7 + 0.5 * ((i * 7 + cls) % 3) / 2), v = b + 0.03 + 0.03 * ((i * 5 + cls) % 3) / 2;
          add(u, Math.min(u1 - 0.005, u + w), v, v + (0.07 + 0.02 * (i % 2)) * z);
          u += w + 0.015;
        }
        sideTop = 0.77; radarLeft = false;
        break;
      }
      case 7: // Dreyne: one horseshoe desk, far in the middle and curving near at the ends
        along(u0, u1, m, (u) => b + 0.03 + 0.09 * ((u - 0.5) * 2) ** 2, () => 0.075 * z, 0.004);
        sideTop = 0.8; rails = true;
        break;
      default: // Ixara: hexagonal cells in two rows, honeycombed
        along(u0, u1, m, (u) => b + 0.03 + (Math.round(u * 8) % 2 ? 0.045 : 0), () => 0.08 * z, 0.025);
        sideTop = 0.8;
        break;
    }
  };
  let well: number[] | null = null;
  switch (k) {
    case 0: row(0.2, 0.8, 2); rails = false; break; // frigate: two stations close in
    case 1: // destroyer: one station at each wall, the attack console between them
      row(0.03, 0.29, 1, 0.02); row(0.71, 0.97, 1, 0.02); rails = false;
      add(0.39, 0.61, s + 0.07, s + 0.15, 'target');
      break;
    case 2: row(0.08, 0.92, 3); break; // cruiser: the full row
    case 3: // battlecruiser: two wings, the gunnery station forward in the middle
      row(0.02, 0.33, 2); row(0.67, 0.98, 2);
      add(0.37, 0.63, s + 0.075, s + 0.165, 'target');
      break;
    case 4: // carrier: two wings either side of the well
      row(0.02, 0.29, 2); row(0.71, 0.98, 2); rails = false;
      well = [Math.round(W * 0.32), Math.round(W * 0.68), Math.round(H * 0.86)];
      break;
    default: // dreadnought: the far tier, five, and the upper tier's two either side of the plot table
      row(0.06, 0.94, 5, -0.005, 0.8); rails = false;
      add(0.24, 0.33, 0.755, 0.815); add(0.67, 0.76, 0.755, 0.815);
      break;
  }
  st[0].kind = 'status';
  // (The speed on the last of the row along the window, where it is in plain view.)
  for (let i = st.length - 1; i > 0; i--) if (st[i].kind === 'hex' && st[i].y0 < sill + H * 0.07) { st[i].kind = 'speed'; break; }
  const solid: Pred = (x, y) => st.some((q) => x >= q.x0 - 2 && x < q.x1 + 2 && y >= q.y0 && y < q.y1 + 4);
  const w = well;
  const foot = w ? (x: number) => (x > w[0] && x < w[1] ? w[2] : sill) : () => sill;
  return { sill, stations: st, solid, sideTop, radarLeft, rails, well, foot };
}
