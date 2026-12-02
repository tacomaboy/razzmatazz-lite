import { hex } from '../../render/color';
import type { Vec } from '../../render/mesh';
import type { Style } from '../../ui/cockpit/kit';
import { horizon } from '../../ui/cockpit/design';
import { S_ENG, S_JAM, S_PWR } from '../../ui/cockpit/sig';
import { C_BATTLECRUISER, C_CARRIER, C_CRUISER, C_DESTROYER, C_DREADNOUGHT } from '../races';
import { bowTransform, buildControls, combinerFrame, face, FIRST_INSTRUMENT, F_REF, instrumentWindow,
  jewelLamp, join, onPlane, onQuad, pane, plane, radarDish, rib, shadeTable, slab, solid, strip,
  type CockpitDesign, type CockpitGeometry, type Instrument, type Model, type Plane } from './kit';

/**
 * The Ixara bridges (docs/cockpit3d.md): the captain's chair under a compound eye. One great central cell of
 * glass rakes back from the coaming over the head, flanked by bands of small hexagonal cells that wrap round and back;
 * the consoles are segmented chitin with hexagonal profiles and honeycomb faces; the crew pit is hexagonal, its steps
 * chevron-nosed; the ship's gold pincers reach round her head beyond the glass.
 */

// The Ixara cabin style and metals (as the fighter's: cool pearl enamel, slate-teal seams, seafoam-cyan hive glow, hive gold).
const IXARA_STYLE: Style = {
  ramp: [0x5e6c6c, 0x92a2a2, 0xc4d2d0, 0xecf4f2],
  trim: 0x5af0d0,
  glow: 0x5af0d0,
  screen: 0x08201c,
  motif: 'hex',
  head: 'dome',
};
const PEARL = 0xdceae7, ENAMEL = 0xb8ccca, SLATE = 0x728a8c, TEAL_DK = 0x3b5356;
const ABYSS = 0x162729, IRON = 0x485e60, SEAM = 0x24393b, BEVEL = 0xeef8f6;
const CYAN = 0x5af0d0, MINT = 0x9ae8d8, DIM = 0x2e7d74;
const GOLD = 0xe4b852, GOLD_LT = 0xffdc82, GOLD_DK = 0x9e7428;
const CHITIN = 0x8fa8a6, PAD = 0x2f5a5c, DECK = 0x4b6264, DECK_LT = 0x6a8282;
const material = { panel: ENAMEL, iron: IRON, bronze: SLATE, gold: PEARL, gilt: CYAN, ivory: PEARL,
  bevel: BEVEL, seam: SEAM, dark: ABYSS };

/** Ixara hardware on the human controls: slate, pearl and cyan for the gold and bronze (the gloves stay leather). */
function ixaraHardware(color: number): number {
  switch (color) {
    case 0x725035: return SLATE;
    case 0xd3a04d: return ENAMEL;
    case 0xf2c14e: return CYAN;
    case 0x2e2531: return ABYSS;
    case 0x2a201c: return 0x233739;
    case 0x4a3a32: return 0x425b5d;
    case 0x4c4448: return IRON;
    case 0x1a1618: return 0x142325;
    case 0x2e282c: return 0x293f41;
    case 0xd23a2a: return GOLD_LT;
    default: return color;
  }
}

/** Cool metal shading (the fighter's, its highlights held back: a big room under the sun would wash out): slate-teal shadow, mint-white highlights. */
function ixaraShade(color: number, level: number): number {
  let r = color & 0xff, g = (color >> 8) & 0xff, b = (color >> 16) & 0xff;
  const f = level / 0.85;
  if (f <= 1) {
    r = r * (f * 0.90 + 0.01);
    g = g * (f * 0.96 + 0.02);
    b = b * (f * 0.99 + 0.03);
  } else {
    const k = Math.min(1, (f - 1) * 0.5);
    r += (242 - r) * k;
    g += (255 - g) * k;
    b += (250 - b) * k;
  }
  r = Math.min(255, Math.max(0, Math.round(r)));
  g = Math.min(255, Math.max(0, Math.round(g)));
  b = Math.min(255, Math.max(0, Math.round(b)));
  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
}

const D = Math.PI / 180;
const F = 270 / (2 * Math.tan(36 * D));
const TIP = Math.atan((.5 - horizon(C_DESTROYER)) * 270 / F);
/** Hull-level (right, forward, up) from the rest eye to cabin coordinates. */
const H = bowTransform(TIP);
const SILL = -4.2, DECK_HIGH = -2.2, DECK_LOW = -3.95;

const chitin = (m: Model, a: Vec, b: Vec, w: number, d: number, color = ENAMEL, stripe = CYAN): void =>
  rib(m, a, b, w, d, color, stripe, [PEARL, SLATE, ABYSS], SLATE);

/** A machined hexagon facing the eye (along -z) at `c`: a proud six-sided boss, optionally with a lit core. */
function hexBoss(m: Model, c: Vec, r: number, depth: number, top: number, side: number, core = 0): void {
  const ring = (s: number, dz: number): Vec[] => Array.from({ length: 6 }, (_, i) => {
    const a = i * Math.PI / 3 + Math.PI / 6;
    return [c[0] + Math.cos(a) * r * s, c[1] + Math.sin(a) * r * s, c[2] + dz];
  });
  const back = ring(1, depth), front = ring(.76, 0), from = m.length;
  join(m, back, front, [PEARL, side, ABYSS, side, side, PEARL]);
  face(m, front, top);
  solid(m, from, [c[0], c[1], c[2] + depth * .5]);
  if (core) face(m, ring(.4, -.004), core);
}

/** A flat hexagon on a four-cornered face (u, v its middle, ru and rv its radii in the face's own measure). */
function hexOn(m: Model, q: readonly Vec[], u: number, v: number, ru: number, rv: number, lift: number, color: number): void {
  face(m, Array.from({ length: 6 }, (_, i) => {
    const a = i * Math.PI / 3;
    return onQuad(q, u + Math.cos(a) * ru, v + Math.sin(a) * rv, lift);
  }), color);
}

// ---- the compound eye -------------------------------------------------------------------------------------------

/**
 * The glass is an egg round the seat whose waist is the coaming (SILL under the eye): from there it only rakes back,
 * up and over the head. A point of it is named by its bearing and elevation from the eye (degrees, hull-level).
 */
const EGG = { fwd: 10.7, back: 4.5, side: 10.2, up: 9.4 };
type Lens = typeof EGG;
type Surface = (az: number, el: number) => Vec;

function egg(az: number, el: number, lens = EGG, waist = SILL): Vec {
  const ce = Math.cos(el * D), vx = ce * Math.sin(az * D), vf = ce * Math.cos(az * D), vu = Math.sin(el * D);
  const px = vx / lens.side, pf = vf / (vf > 0 ? lens.fwd : lens.back), pu = vu / lens.up, qu = waist / lens.up;
  const pp = px * px + pf * pf + pu * pu, pq = pu * qu;
  const d = (pq + Math.sqrt(pq * pq - pp * (qu * qu - 1))) / pp;
  return H(vx * d, vf * d, vu * d);
}
/** The coaming's elevation at a bearing: the egg's waist. */
const sillEl = (az: number, lens = EGG, waist = SILL): number => {
  const s = Math.sin(az * D), c = Math.cos(az * D);
  const r = 1 / Math.hypot(s / lens.side, c / (c > 0 ? lens.fwd : lens.back));
  return Math.atan2(waist, r) / D + .02;
};
type Bearing = readonly [az: number, el: number];
/** A rib's line through its anchors, t from 0 (at the coaming) to 1. */
const along = (path: readonly Bearing[], t: number): Bearing => {
  const k = Math.min(path.length - 2, Math.floor(t * (path.length - 1))), f = t * (path.length - 1) - k;
  const [a, b] = [path[k], path[k + 1]];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
};
const mirror = (path: readonly Bearing[]): Bearing[] => path.map(([az, el]) => [-az, el]);
const ribLine = (surface: Surface, path: readonly Bearing[], steps: number): Vec[] =>
  Array.from({ length: steps + 1 }, (_, i) => surface(...along(path, i / steps)));

// The great cell's sides and the ommatidia bands' outer ribs (port side; starboard mirrors them).
const GREAT: Bearing[] = [[-31, sillEl(-31)], [-18, 5], [-6, 37]];
const OUTER: Bearing[] = [[-63, sillEl(-63)], [-44, 11], [-21, 52]];
const BACK: Bearing[] = [[-104, sillEl(-104)], [-80, 15], [-38, 66]];

/**
 * A band of hexagonal ommatidia between two ribs: a honeycomb two cells deep laid along the band, each cell its own
 * faintly different pane, the lattice between them a slim pearl mullion on a slate backing.
 */
function ommatidia(m: Model, surface: Surface, inner: readonly Bearing[], outer: readonly Bearing[], long: number, tint: number, opacity: number, backed = true): void {
  const p = (a: number, b: number): Vec => {
    const t = Math.max(0, Math.min(1, a / long)), s = Math.max(0, Math.min(1, b));
    const i = along(inner, t), o = along(outer, t);
    return surface(i[0] + (o[0] - i[0]) * s, i[1] + (o[1] - i[1]) * s);
  };
  const r = 1 / (2 * Math.sqrt(3)), h = .25;
  const corner = (a: number, b: number, k: number): [number, number] => [a + r * Math.cos(k * Math.PI / 3), b + h * 2 * Math.sin(k * Math.PI / 3) / Math.sqrt(3)];
  const inside = (q: [number, number]): boolean => q[0] >= -1e-6 && q[0] <= long + 1e-6 && q[1] >= -1e-6 && q[1] <= 1 + 1e-6;
  for (let j = 0; j * 1.5 * r <= long + r; j++) {
    const a = j * 1.5 * r;
    for (let b = j % 2 ? 0 : .25; b <= 1.3; b += .5) {
      // The cell's pane, clipped to the band.
      let poly = Array.from({ length: 6 }, (_, k) => corner(a, b, k));
      for (const [axis, lim, keep] of [[0, 0, 1], [0, long, -1], [1, 0, 1], [1, 1, -1]] as const) {
        const out: [number, number][] = [];
        for (let k = 0; k < poly.length; k++) {
          const u = poly[k], v = poly[(k + 1) % poly.length], du = (u[axis] - lim) * keep, dv = (v[axis] - lim) * keep;
          if (du >= 0) out.push(u);
          if (du * dv < 0) { const f = du / (du - dv); out.push([u[0] + (v[0] - u[0]) * f, u[1] + (v[1] - u[1]) * f]); }
        }
        poly = out;
      }
      if (poly.length >= 3) {
        const shade = opacity + ((j * 7 + Math.round(b * 4) * 3) % 4) * .011;
        pane(m, poly.map(q => p(...q)), tint, shade);
      }
      // Its upper three edges (the lower three are its neighbours'), clipped to the band.
      for (let k = 0; k < 3; k++) {
        let u = corner(a, b, k), v = corner(a, b, k + 1);
        if (!inside(u) && !inside(v)) continue;
        if (!inside(u)) [u, v] = [v, u];
        if (!inside(v)) {
          let lo = 0, hi = 1;
          for (let n = 0; n < 16; n++) { const f = (lo + hi) / 2; if (inside([u[0] + (v[0] - u[0]) * f, u[1] + (v[1] - u[1]) * f])) lo = f; else hi = f; }
          v = [u[0] + (v[0] - u[0]) * lo, u[1] + (v[1] - u[1]) * lo];
        }
        if (Math.hypot(v[0] - u[0], v[1] - u[1]) < .02) continue;
        if ((Math.abs(u[1]) < .01 && Math.abs(v[1]) < .01) || (Math.abs(u[1] - 1) < .01 && Math.abs(v[1] - 1) < .01)) continue;
        if (backed) mullion(m, p(...u), p(...v), 2.2, SLATE, 0);
        mullion(m, p(...u), p(...v), .9, k === 1 ? BEVEL : PEARL, .004);
      }
    }
  }
}

/** A slim flat bar from a to b turned to face the eye, `w` wide, pulled `lift` of the way toward the eye. */
function bar(m: Model, a: Vec, b: Vec, w: number, color: number, lift = 0): void {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const n = [d[1] * c[2] - d[2] * c[1], d[2] * c[0] - d[0] * c[2], d[0] * c[1] - d[1] * c[0]];
  const s = w / 2 / (Math.hypot(n[0], n[1], n[2]) || 1), k = 1 - lift;
  const off = (p: Vec, q: number): Vec => [(p[0] + n[0] * s * q) * k, (p[1] + n[1] * s * q) * k, (p[2] + n[2] * s * q) * k];
  face(m, [off(a, -1), off(b, -1), off(b, 1), off(a, 1)], color);
}
/** A bar of the lattice `px` rest-view pixels wide. */
const mullion = (m: Model, a: Vec, b: Vec, px: number, color: number, lift: number): void =>
  bar(m, a, b, px * Math.hypot(a[0] + b[0], a[1] + b[1], a[2] + b[2]) / 2 / F, color, lift);
/** A six-sided face turned to the eye at c (a cap, a lamp). */
function hexFace(m: Model, c: Vec, r: number, color: number, ink = 0): void {
  const l = Math.hypot(c[0], c[1], c[2]), n = [c[0] / l, c[1] / l, c[2] / l];
  const ul = Math.hypot(n[2], n[0]) || 1, e = [n[2] / ul, 0, -n[0] / ul];
  const v = [n[1] * e[2] - n[2] * e[1], n[2] * e[0] - n[0] * e[2], n[0] * e[1] - n[1] * e[0]];
  face(m, Array.from({ length: 6 }, (_, i): Vec => {
    const a = i * Math.PI / 3 + Math.PI / 6, x = Math.cos(a) * r, y = Math.sin(a) * r;
    return [c[0] + e[0] * x + v[0] * y, c[1] + e[1] * x + v[1] * y, c[2] + e[2] * x + v[2] * y];
  }), color, 0, ink);
}
/** A rib along a path: rib's section without its end caps or the back face no one sees. */
function beam(m: Model, path: readonly Vec[], width: number, depth: number, c: number, stripe: number, sides: readonly number[]): void {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    const x = -dy / len * width, y = dx / len * width;
    const ring = (p: Vec): Vec[] => [[p[0] - x, p[1] - y, p[2] - depth], [p[0] + x, p[1] + y, p[2] - depth],
      [p[0] + x, p[1] + y, p[2] + depth], [p[0] - x, p[1] - y, p[2] + depth]];
    const ra = ring(a), rb = ring(b);
    face(m, [ra[0], ra[1], rb[1], rb[0]], c);
    face(m, [ra[1], ra[2], rb[2], rb[1]], sides[0]);
    face(m, [ra[3], ra[0], rb[0], rb[3]], sides[1]);
    if (stripe) {
      const line = (p: Vec, q: number): Vec => [p[0] + x * q, p[1] + y * q, p[2] - depth - .003];
      face(m, [line(a, .45), line(b, .45), line(b, .68), line(a, .68)], stripe);
    }
  }
}

interface Room {
  lens: Lens;
  window: number;
  crown: number;
  floor: number;
  upper: Tier;
  lower: Tier;
}

function canopy(m: Model, cls: number, room?: Room): void {
  // The carrier's waist drops around the launch-deck sightlines and rises back to the nose.
  const waist = (az: number): number => SILL * (room ? room.lens.fwd / EGG.fwd : 1) - (cls === C_CARRIER ? 1.7 * Math.sin(az * D) ** 2 : 0);
  const sillAt = (az: number): number => sillEl(az, room?.lens, waist(az));
  const surface: Surface = room ? (az, el) => egg(az, el, room.lens, waist(az)) : egg;
  const spread = (path: readonly Bearing[]): readonly Bearing[] => room ? path.map(([az, el], i) => {
    const flare = path === GREAT || i === 0 ? 1 : path === OUTER ? .83 : .94;
    const wide = az * flare * (1 + (room.window - 1) * Math.max(0, 1 - Math.abs(az) / 134));
    return [wide, i === 0 ? sillAt(wide) : el + room.crown * i / 2];
  }) : path;
  const main = spread(GREAT), flank = spread(OUTER), aft = spread(BACK);
  const armour = cls === C_BATTLECRUISER;
  for (const side of [-1, 1]) {
    const great = side < 0 ? main : mirror(main), outer = side < 0 ? flank : mirror(flank);
    const back = side < 0 ? aft : mirror(aft);
    ommatidia(m, surface, great, outer, room ? 2.2 : 2.6, 0x4fb8a8, .04, !room);
    ommatidia(m, surface, outer, back, room ? 1.5 : 2.4, 0x469e94, .055, false);
    // The great cell's frame: heavy pearl chitin inlaid with hive gold; the bands' ribs slate with a cyan line.
    beam(m, ribLine(surface, great, 5), .15 * (armour ? 2.35 : 1), armour ? .29 : .16, PEARL, GOLD, [BEVEL, SLATE]);
    beam(m, ribLine(surface, outer, 5), .11, .13, ENAMEL, CYAN, [PEARL, SLATE]);
    beam(m, ribLine(surface, back, 3), .075, .095, SLATE, CYAN, [ENAMEL, IRON]);
    if (cls === C_CRUISER) {
      // A bigger room, more ribs: one between the great cell and the first band, one between the bands.
      const between = (a: readonly Bearing[], b: readonly Bearing[]): Bearing[] => a.map(([az, el], i): Bearing => [(az + b[i][0]) / 2, (el + b[i][1]) / 2]);
      beam(m, ribLine(surface, between(great, outer), 5), .09, .11, ENAMEL, CYAN, [PEARL, SLATE]);
      beam(m, ribLine(surface, between(outer, back), 4), .09, .11, ENAMEL, CYAN, [PEARL, SLATE]);
    }
    if (armour) {
      // Twin tracks follow the sweep of the glass. The dark channel is where the shutter travels.
      const track = great.map(([az, el]): Bearing => [az + side * 3.6, el]);
      const slide = ribLine(surface, track, 5);
      beam(m, slide, .20, .21, IRON, 0xb75447, [SLATE, ABYSS]);
      for (const p of slide.slice(1, -1)) hexFace(m, [p[0] * .96, p[1] * .96, p[2] * .96], .095, GOLD);
    }
    // Machined hexagon nodes where the great cell's sides turn, and gold feet where they meet the coaming.
    for (const [b, r, top, core] of [[great[1], .085, PEARL, GOLD_LT], [great[0], .11, SLATE, GOLD], [outer[0], .11, SLATE, CYAN],
      [outer[1], .07, ENAMEL, CYAN]] as const) {
      const [x, y, z] = surface(...b);
      hexBoss(m, [x * .98, y * .98, z * .98], r, .07, top, TEAL_DK, core);
    }
  }
  // The great cell's glass, faintly tinted: one fan from the middle of its foot.
  const g = [...main, ...mirror(main).reverse()];
  const cell = [surface(...g[0]), ...[0, 1, 2].map(i => surface(...along(main, .5 + i / 4))), ...[2, 1, 0].map(i => surface(...along(mirror(main), .5 + i / 4))), surface(...g[5])];
  const foot = surface(0, sillAt(0));
  for (let i = 0; i + 1 < cell.length; i++) pane(m, [foot, cell[i], cell[i + 1]], 0x62d4be, .028);
  // The brow over the head, out of sight but closing the frame.
  const [az, el] = main[2];
  beam(m, [surface(az, el), surface(0, el + 2), surface(-az, el)], .1, .12, PEARL, GOLD, [BEVEL, SLATE]);
  for (const s of [-1, 1]) chitin(m, surface(-s * flank[2][0], flank[2][1]), surface(-s * az, el), .07, .09);

  // The coaming: a chitin lip along the egg's waist, and the hull wall under it down past the pit floor.
  const sill = Array.from({ length: 11 }, (_, i) => -108 + i * 216 / 10);
  for (let i = 1; i < sill.length; i++) {
    const a = surface(sill[i - 1], sillAt(sill[i - 1])), b = surface(sill[i], sillAt(sill[i]));
    beam(m, [a, b], .07, .09, SLATE, i % 2 ? CYAN : GOLD, [PEARL, IRON]);
    const down = (p: Vec, k: number): Vec => {
      // (Straight down in the hull's frame: along her up, tipped into the view.)
      const s = Math.sin(TIP), c = Math.cos(TIP);
      return [p[0], p[1] - k * c, p[2] + k * s];
    };
    const wall = room ? Math.max(waist(sill[i - 1]), waist(sill[i])) - room.floor + 2.5 : DECK_LOW - SILL + .6;
    face(m, [a, b, down(b, wall), down(a, wall)], i % 2 ? SLATE : TEAL_DK);
  }
}

// ---- the console tiers ----------------------------------------------------------------------------------------------

interface Tier { bays: number; width: number; front: number; sweep: number; high: number; rise: number; deck: number; drop: number }
/** The upper tier, far, slim and dipping to a chevron ahead; the lower tier, near and heavier. */
const FAR: Tier = { bays: 12, width: 11.4, front: 9.55, sweep: 4.6, high: -3.62, rise: 1.15, deck: .62, drop: .40 };
const NEAR: Tier = { bays: 8, width: 4.9, front: 5.75, sweep: 2.15, high: -3.12, rise: .25, deck: .86, drop: .52 };

function carrierLamps(m: Model, q: readonly Vec[]): void {
  strip(m, q, .025, .975, .10, .92, ABYSS, .011);
  strip(m, q, .03, .97, .49, .53, SLATE, .014);
  for (let i = 0; i < 5; i++) {
    const u = .12 + i * .19;
    hexOn(m, q, u, .31, .065, .14, .018, i === 3 ? GOLD : GOLD_LT);
    hexOn(m, q, u, .72, .065, .14, .018, i === 1 || i === 4 ? DIM : MINT);
  }
}

const COMBAT_RED = 0xff5141;
function tier(m: Model, c: Tier, far: boolean, cls = C_DESTROYER, floor = DECK_LOW): void {
  const point = (i: number, z: number, h: number): Vec => {
    const t = i * 2 / c.bays - 1;
    return H(t * c.width, c.front - t * t * c.sweep + z, h + c.rise * Math.abs(t) ** 1.25);
  };
  const glow = [CYAN, MINT, GOLD_LT, DIM, CYAN, ABYSS];
  for (let i = 0; i < c.bays; i++) {
    const top = c.high, back = c.deck + .2;
    const centre = !far && Math.abs(i + .5 - c.bays / 2) < 1;
    // The helm end of the bridge has a suspended band over the pit's central aisle.
    const base = centre && cls !== C_DESTROYER ? c.high - c.drop - .29 : floor;
    // The hexagonal profile: a lip, the raked display deck, a chamfered nose and a riser drawn in under it.
    const lip = [point(i, back + .22, top), point(i + 1, back + .22, top), point(i + 1, back, top), point(i, back, top)];
    const deck = [point(i, back, top), point(i + 1, back, top), point(i + 1, .1, top - c.drop), point(i, .1, top - c.drop)];
    const nose = [point(i, .1, top - c.drop), point(i + 1, .1, top - c.drop), point(i + 1, 0, top - c.drop - .2), point(i, 0, top - c.drop - .2)];
    const riser = [point(i, 0, top - c.drop - .2), point(i + 1, 0, top - c.drop - .2), point(i + 1, .32, base), point(i, .32, base)];
    face(m, lip, PEARL);
    face(m, deck, i % 2 ? 0x4f6a6c : 0x5f7a7b);
    face(m, nose, ENAMEL);
    face(m, riser, far ? TEAL_DK : IRON);
    strip(m, nose, .03, .97, .35, .62, i === c.bays / 2 - 1 || i === c.bays / 2 ? GOLD : CYAN, .005);
    strip(m, lip, 0, .02, 0, 1, SEAM);
    strip(m, deck, 0, .016, 0, 1, SEAM);
    strip(m, riser, .06, .94, .12, .2, SEAM);
    if (!far) strip(m, riser, .08, .92, .3, .36, CYAN, .008);
    // (The near tier's middle two bays carry the speed tape instead.)
    if (centre) continue;
    if (cls === C_CARRIER && far) {
      carrierLamps(m, deck);
      continue;
    }
    if (cls === C_BATTLECRUISER) {
      strip(m, nose, .12, .88, .05, .33, 0x6d2f31, .009);
      for (const u of [.23, .5, .77]) hexOn(m, deck, u, .29, .067, .17, .014, COMBAT_RED);
    }
    // A honeycomb display: a dark well and its cells in two staggered rows.
    strip(m, deck, .07, .93, .14, .88, ABYSS);
    const cells: [number, number][] = far ? [[.24, .38], [.5, .38], [.76, .38], [.37, .7], [.63, .7]]
      : [[.2, .34], [.4, .34], [.6, .34], [.8, .34], [.3, .68], [.5, .68], [.7, .68]];
    const ru = far ? .085 : .065, rv = far ? .2 : .17;
    cells.forEach(([u, v], k) => hexOn(m, deck, u, v, ru, rv, .009, cls === C_BATTLECRUISER && k % 3 === 1 ? COMBAT_RED : glow[(i * 3 + k * 5) % glow.length]));
  }
  if (!far) for (let i = 1; i < c.bays; i++) {
    // Gold machined hexagons on the noses where the segments meet.
    const [x, y, z] = point(i, .04, c.high - c.drop - .1);
    hexBoss(m, [x, y, z - .02], .06, .04, GOLD, GOLD_DK);
  }
  if (far && cls === C_DESTROYER) {
    // The two crew stations' boards: a lit screen in the bays in front of each empty chair.
    for (const i of [3, 8]) {
      const q = [point(i, c.deck + .2, c.high), point(i + 1, c.deck + .2, c.high), point(i + 1, .1, c.high - c.drop), point(i, .1, c.high - c.drop)];
      const screen = [onQuad(q, .14, .2, .012), onQuad(q, .86, .2, .012), onQuad(q, .86, .82, .012), onQuad(q, .14, .82, .012)];
      face(m, screen, 0x0c2a26);
      for (const v of [.32, .48, .64]) face(m, [onQuad(q, .2, v, .016), onQuad(q, .2 + (v * 7 % .5) + .2, v, .016),
        onQuad(q, .2 + (v * 7 % .5) + .2, v + .07, .016), onQuad(q, .2, v + .07, .016)], v === .48 ? GOLD_LT : CYAN);
    }
  }
}

// ---- the deck, the pit and the crew -------------------------------------------------------------------------------

const flat = (x: number, f: number, u: number): Vec => H(x, f, u);

function deck(m: Model): void {
  // The pit floor: a dark bed tiled with hexagonal plates.
  face(m, [flat(-11, 1.6, DECK_LOW - .02), flat(11, 1.6, DECK_LOW - .02), flat(11, 11, DECK_LOW - .02), flat(-11, 11, DECK_LOW - .02)].reverse(), SEAM);
  const r = 1.05, dx = r * 1.5, dz = r * Math.sqrt(3);
  for (let col = -6; col <= 6; col++) for (let row = 0; row < 6; row++) {
    const x = col * dx, f = 2.3 + row * dz + (col & 1 ? dz / 2 : 0);
    if (Math.abs(x) > 10 || f > 10.4 - (x * x) / 30) continue;
    face(m, Array.from({ length: 6 }, (_, i) => {
      const a = -i * Math.PI / 3;
      return flat(x + Math.cos(a) * r * .93, f + Math.sin(a) * r * .93, DECK_LOW);
    }), (col + row) % 3 ? DECK : DECK_LT);
  }

  // The captain's dais: its front steps out in a half hexagon either side of the stair.
  const W = .72;
  for (const side of [-1, 1]) {
    const S = (x: number, f: number, u = DECK_HIGH): Vec => flat(side * x, f, u);
    const plate = [S(W, .1), S(9, .1), S(9, 1.95), S(W, 1.95)];
    face(m, side < 0 ? plate : [...plate].reverse(), DECK);
    const bay = [S(W, 1.95), S(4.1, 1.95), S(3.3, 2.75), S(1.3, 2.75)];
    face(m, side < 0 ? bay : [...bay].reverse(), DECK_LT);
    strip(m, plate, 0, 1, .9, .94, SEAM);
    // Its edge drops to the pit floor, a cyan glow line under the lip.
    const edge = [[9, 1.95], [4.1, 1.95], [3.3, 2.75], [1.3, 2.75], [W, 1.95]];
    for (let i = 1; i < edge.length; i++) {
      const [x0, f0] = edge[i - 1], [x1, f1] = edge[i];
      const q = [S(x0, f0), S(x1, f1), S(x1, f1, DECK_LOW), S(x0, f0, DECK_LOW)];
      face(m, q, i % 2 ? IRON : SLATE);
      strip(m, q, 0, 1, 0, .07, PEARL, .004);
      strip(m, q, 0, 1, .12, .16, CYAN, .006);
    }
    // The railing: down the stair's side, then round the bay; hexagonal posts, a pearl handrail with a cyan line.
    const tread = (f: number): number => DECK_HIGH - Math.min(4, Math.floor((f - 1.95) / .72) + 1) * (DECK_HIGH - DECK_LOW) / 4;
    const posts: [number, number, number][] = [[W + .07, 4.5, tread(4.5)], [W + .07, 3.2, tread(3.2)],
      [W + .07, 1.95, DECK_HIGH], [1.3, 2.68, DECK_HIGH], [3.28, 2.68, DECK_HIGH], [4.06, 1.98, DECK_HIGH], [5.6, 1.98, DECK_HIGH]];
    const tops = posts.map(([x, f, u]) => S(x, f, u + .62)), mids = posts.map(([x, f, u]) => S(x, f, u + .3));
    posts.forEach(([x, f, u], i) => {
      bar(m, S(x, f, u), tops[i], .06, SLATE);
      if (i) {
        bar(m, tops[i - 1], tops[i], .075, PEARL, .002);
        bar(m, tops[i - 1], tops[i], .026, CYAN, .004);
        bar(m, mids[i - 1], mids[i], .03, SLATE);
      }
      hexFace(m, [tops[i][0] * .994, tops[i][1] * .994, tops[i][2] * .994], .055, i % 2 ? GOLD : PEARL);
    });
  }

  // The landing and four chevron-nosed steps down into the pit, each nose lit.
  const landing = [flat(-W, .1, DECK_HIGH), flat(W, .1, DECK_HIGH), flat(W, 1.95, DECK_HIGH), flat(0, 2.15, DECK_HIGH), flat(-W, 1.95, DECK_HIGH)];
  face(m, landing.slice().reverse(), DECK_LT);
  const steps = 4, run = .72, rise = (DECK_HIGH - DECK_LOW) / steps;
  for (let i = 0; i < steps; i++) {
    const f0 = 1.95 + i * run, f1 = f0 + run, u = DECK_HIGH - (i + 1) * rise, top = u + rise;
    face(m, [flat(-W, f0, u), flat(0, f0 + .2, u), flat(0, f1 + .2, u), flat(-W, f1, u)].reverse(), i % 2 ? 0x31464a : 0x3a5054);
    face(m, [flat(0, f0 + .2, u), flat(W, f0, u), flat(W, f1, u), flat(0, f1 + .2, u)].reverse(), i % 2 ? 0x31464a : 0x3a5054);
    for (const s of [-1, 1]) {
      // The riser under the nose above, in two faces meeting at the chevron's point.
      const q = [flat(s * W, f0, top), flat(0, f0 + .2, top), flat(0, f0 + .2, u), flat(s * W, f0, u)];
      face(m, q, ABYSS);
      strip(m, q, .02, .98, 0, .3, CYAN, .006);
      strip(m, q, .02, .98, .3, .36, PEARL, .006);
    }
    // The stair's cheeks, slate chitin.
    for (const s of [-1, 1]) face(m, [flat(s * W, f0, top), flat(s * W, f1, u), flat(s * W, f1, DECK_LOW), flat(s * W, f0, DECK_LOW)], SLATE);
  }
}

/** An empty crew chair: a hexagonal pedestal and seat, a tall carapace back with two feelers, angled toward the bow. */
function crewChair(m: Model, side: number, x = 6.2, cf = 6, angle = 20, floor = DECK_LOW, full = true): void {
  const yaw = side * angle * D, cx = side * x;
  const P = (x: number, z: number, y: number): Vec => {
    const X = side * x, c = Math.cos(yaw), s = Math.sin(yaw);
    return flat(cx + X * c - z * s, cf + X * s + z * c, floor + y);
  };
  const prism = (rx: number, rz: number, z: number, y0: number, y1: number, top: number, sides: number[]): void => {
    const ring = (y: number): Vec[] => Array.from({ length: 6 }, (_, i) => {
      const a = i * Math.PI / 3 + Math.PI / 6;
      return P(Math.cos(a) * rx, z + Math.sin(a) * rz, y);
    });
    const a = ring(y1), b = ring(y0), from = m.length;
    face(m, a, top);
    join(m, a, b, sides);
    face(m, b, IRON);
    solid(m, from, P(0, z, (y0 + y1) / 2));
  };
  if (full) {
    prism(.42, .4, 0, 0, .1, SLATE, [IRON, SLATE, TEAL_DK]);
    prism(.13, .13, 0, .1, .78, IRON, [SLATE, IRON, TEAL_DK]);
  } else {
    bar(m, P(0, 0, .05), P(0, 0, .78), .23, IRON);
  }
  prism(.5, .46, .02, .78, .96, PAD, [PEARL, ENAMEL, SLATE, ENAMEL, PEARL, CHITIN]);
  // The back: an elongated hexagon of pearl chitin, raked, with a dark padded inlay.
  const backAt = (x: number, y: number, lift = 0): Vec => P(x, -.46 - (y - .95) * .2 - lift, y);
  const shell = [backAt(0, 2.42), backAt(.42, 2.12), backAt(.48, 1.42), backAt(.3, .97), backAt(-.3, .97), backAt(-.48, 1.42), backAt(-.42, 2.12)];
  const rear = shell.map(([x, y, z]): Vec => {
    const [bx, by, bz] = P(0, -.1, 0), [ox, oy, oz] = P(0, 0, 0);
    return [x + (bx - ox), y + (by - oy), z + (bz - oz)];
  });
  const from = m.length;
  face(m, shell, PEARL);
  join(m, shell, rear, [PEARL, SLATE, IRON, ABYSS, IRON, SLATE, PEARL]);
  face(m, rear, SLATE);
  solid(m, from, P(0, -.51, 1.6));
  // From the helm the crew chairs are seen from behind: a pearl carapace plate down the back, a gold seam on it.
  const plate = [[0, 2.24], [.3, 2.02], [.33, 1.42], [0, 1.1], [-.33, 1.42], [-.3, 2.02]].map(([x, y]) => backAt(x, y, .112));
  face(m, side > 0 ? plate : plate.slice().reverse(), ENAMEL);
  face(m, [backAt(-.03, 2.16, .118), backAt(.03, 2.16, .118), backAt(.03, 1.16, .118), backAt(-.03, 1.16, .118)], GOLD);
  const pad = [backAt(0, 2.25, -.012), backAt(.32, 2.04, -.012), backAt(.36, 1.46, -.012), backAt(.22, 1.08, -.012),
    backAt(-.22, 1.08, -.012), backAt(-.36, 1.46, -.012), backAt(-.32, 2.04, -.012)];
  face(m, pad.map(([x, y, z]) => [x, y, z] as Vec), PAD);
  face(m, [backAt(-.05, 2.12, -.02), backAt(.05, 2.12, -.02), backAt(.05, 1.2, -.02), backAt(-.05, 1.2, -.02)], CYAN);
  // Two feelers off the crown, lit at their tips.
  for (const s of [-1, 1]) {
    const a = backAt(s * .2, 2.3, .03), b = backAt(s * .42, 2.72, .1);
    if (full) {
      chitin(m, a, b, .018, .02, SLATE, 0);
      const [x, y, z] = b;
      hexBoss(m, [x, y, z], .035, .03, CYAN, SLATE);
    } else {
      bar(m, a, b, .047, SLATE);
      hexFace(m, b, .041, CYAN);
    }
  }
  // Arms: slim chitin rails on hexagonal posts.
  for (const x of [-.5, .5]) {
    if (full) {
      chitin(m, P(x, -.05, .96), P(x, -.05, 1.22), .022, .026, SLATE, 0);
      chitin(m, P(x, -.38, 1.22), P(x, .42, 1.22), .04, .045, ENAMEL, CYAN);
    } else {
      bar(m, P(x, -.05, .96), P(x, -.05, 1.22), .045, SLATE);
      bar(m, P(x, -.38, 1.22), P(x, .42, 1.22), .08, ENAMEL);
    }
  }
}

// ---- the helm: arm screens, instruments, radar, sight ----------------------------------------------------------

const instrument = (kind: Instrument['kind'], w: number, h: number, x: number, y: number): Instrument =>
  ({ kind, w, h, x: x * F_REF / F, y: (y - 135) * F_REF / F });
// Ixara put the scope and the chart to port, the board and the arming plate to starboard, the speed under the sight.
const INSTRUMENTS = [
  instrument('ann', 50, 15, 104, 121),
  instrument('arm', 40, 15, 101, 148),
  instrument('nav', 30, 30, -124, 112),
  instrument('strip', 52, 5, 0, 175),
];
const STICK: Vec = [1.33, -.88, 1.31], THROTTLE: Vec = [-1.33, -.89, 1.31];

/** A six-sided prism along the view (z), for the chair's arms. */
function armPod(m: Model, x: number, y: number, z: number, rx: number, ry: number, d: number): void {
  const ring = (dz: number): Vec[] => Array.from({ length: 6 }, (_, i) => {
    const a = i * Math.PI / 3 + Math.PI / 6;
    return [x + Math.cos(a) * rx, y + Math.sin(a) * ry, z + dz];
  });
  const a = ring(-d), b = ring(d), from = m.length;
  face(m, a, PEARL);
  join(m, a, b, [ENAMEL, PEARL, ENAMEL, SLATE, IRON, SLATE]);
  face(m, b, SLATE);
  solid(m, from, [x, y, z]);
}

function armConsoles(m: Model): Vec[] {
  const lights: Vec[] = [];
  for (const side of [-1, 1] as const) {
    const pivot = side > 0 ? STICK : THROTTLE;
    armPod(m, pivot[0], pivot[1] - .13, pivot[2] - .2, .14, .1, .34);
    const x = side * 1.12;
    const P = plane([x, -.84, 1.88], [x + 1, -.84, 1.88 + side * .31], [x, -1.84, 1.43]);
    // A hexagonal bezel, pointed at its ends, on the toed-in plane of the live glass.
    const outline = (pad: number, lift: number): Vec[] =>
      [[60 - pad * .6, 186 - pad], [148 + pad * .6, 190 - pad], [166 + pad, 219], [156 + pad * .6, 250 + pad],
        [54 - pad * .6, 246 + pad], [42 - pad, 216]]
        .map(([u, v]) => onPlane(P, side * u * F_REF / F, (v - 135) * F_REF / F, lift));
    const glass = outline(0, 0), rim = outline(4, .025), shell = outline(8, 0);
    const ordered = (q: Vec[]): Vec[] => side > 0 ? q : [...q].reverse();
    join(m, ordered(shell), ordered(outline(6, -.16)), [PEARL, ENAMEL, SLATE, IRON, SLATE, ENAMEL]);
    join(m, ordered(shell), ordered(rim), [BEVEL, PEARL, ENAMEL, SLATE, ENAMEL, PEARL]);
    join(m, ordered(rim), ordered(glass), [SLATE, TEAL_DK, ABYSS, ABYSS, TEAL_DK, SLATE]);
    face(m, ordered(glass), ABYSS, 0, 0, side > 0 ? 1 : 0);
    // A gold machined hexagon at the bezel's outer point.
    const [hx, hy, hz] = onPlane(P, side * 167 * F_REF / F, (219 - 135) * F_REF / F, .03);
    hexBoss(m, [hx, hy, hz], .028, .02, GOLD, GOLD_DK);
    lights.push([x, -.84, 1.88]);
  }
  return lights;
}

/** A carapace panel for instruments: a hexagon on the plane, proud of a slate back. */
function carapace(m: Model, P: Plane, pts: readonly [number, number][]): void {
  const front = pts.map(([x, y]) => onPlane(P, x, y, 0)), back = pts.map(([x, y]) => onPlane(P, x, y, -.16));
  slab(m, front, back, ENAMEL, material, false);
  // A bevel round its face, pearl with cyan on the top and bottom edges.
  const mx = pts.reduce((s, q) => s + q[0], 0) / pts.length, my = pts.reduce((s, q) => s + q[1], 0) / pts.length;
  const inner = pts.map(([x, y]) => onPlane(P, x * .97 + mx * .03, y * .97 + my * .03, .004));
  for (let i = 0; i < front.length; i++) {
    const j = (i + 1) % front.length;
    face(m, [front[i], front[j], inner[j], inner[i]], i % 3 ? PEARL : CYAN);
  }
}
/** A hexagon round a box of instrument pixels (x0..x1, y0..y1, at F_REF), pointed at its ends by `tip`. */
const hexAround = (x0: number, y0: number, x1: number, y1: number, tip: number): [number, number][] =>
  [[x0, y0], [x1, y0], [x1 + tip, (y0 + y1) / 2], [x1, y1], [x0, y1], [x0 - tip, (y0 + y1) / 2]];

function helmInstruments(m: Model) {
  const [ann, arm, nav, speed] = INSTRUMENTS;
  // Starboard: the board and the arming plate stacked on one carapace, the signal jewels under them.
  const right = plane([2.62, -.30, 5.6], [3.62, -.30, 5.95], [2.62, -1.3, 5.2]);
  carapace(m, right, hexAround(ann.x - ann.w / 2 - 7, ann.y - ann.h / 2 - 7, ann.x + ann.w / 2 + 7, arm.y + arm.h / 2 + 22, 9));
  instrumentWindow(m, right, ann, FIRST_INSTRUMENT, material, 2);
  instrumentWindow(m, right, arm, FIRST_INSTRUMENT + 1, material, 2);
  const jewels = ([['PWR', S_PWR], ['ENG', S_ENG], ['JAM', S_JAM]] as const).map(([label, sig], i) => {
    const left = arm.x - 18 + i * 16;
    const j = jewelLamp(m, right, { label, sig, ink: i + 5 }, left, left + 10, arm.y + 13, material);
    return { ...j, inkColor: hex(0xffe8a6), bevel: hex(0x14282a) };
  });
  // Port: the chart on its own carapace, toed in.
  const left = plane([-3.3, -.42, 5.6], [-2.3, -.42, 5.95], [-3.3, -1.42, 5.2]);
  carapace(m, left, hexAround(nav.x - nav.w / 2 - 6, nav.y - nav.h / 2 - 6, nav.x + nav.w / 2 + 6, nav.y + nav.h / 2 + 10, 8));
  instrumentWindow(m, left, nav, FIRST_INSTRUMENT + 2, material, 2);
  // Their stalks: chitin columns down into the near tier.
  for (const [P, x] of [[right, ann.x], [left, nav.x]] as const) {
    const a = onPlane(P, x, (x > 0 ? arm.y + arm.h / 2 + 18 : nav.y + nav.h / 2 + 8), -.08);
    const b: Vec = [a[0] * 1.02, a[1] - .7, a[2] + .1];
    chitin(m, a, b, .07, .07, SLATE, CYAN);
  }

  // The speed tape set in the near tier's deck under the sight (on a plane laid across the deck's curve, just proud of it).
  const on = (x: number, z: number, h: number): Vec => {
    const t = x / NEAR.width;
    return H(x, NEAR.front - t * t * NEAR.sweep + z, h + NEAR.rise * Math.abs(t) ** 1.25 + .05);
  };
  const back = NEAR.deck + .2;
  const pod = plane(on(-1.1, back, NEAR.high), on(1.1, back, NEAR.high), on(0, .1 - (1.1 / NEAR.width) ** 2 * NEAR.sweep, NEAR.high - NEAR.drop));
  carapace(m, pod, hexAround(speed.x - speed.w / 2 - 6, speed.y - speed.h / 2 - 4, speed.x + speed.w / 2 + 6, speed.y + speed.h / 2 + 4, 8));
  instrumentWindow(m, pod, speed, FIRST_INSTRUMENT + 3, material, 1);

  // The scope to port in a machined hexagonal bezel (round glass inside), its four status lamps in a row beneath.
  const radar: Vec = [-1.65, -.25, 4.95];
  const ring = (r: number, d: number, hexness: number): Vec[] => Array.from({ length: 12 }, (_, i) => {
    const a = i * Math.PI / 6, k = 1 + hexness * (i % 2 === 0 ? .08 : -.03), y = r * k * Math.sin(a);
    return [radar[0] + r * k * Math.cos(a), radar[1] + y, radar[2] + .42 * y + d];
  });
  const glassR = .66;
  radarDish(m, ring(.84, .12, 1), ring(.77, -.02, .8), ring(glassR + .05, .0, 0),
    [[radar[0] - glassR, radar[1] + glassR, radar[2] + .42 * glassR], [radar[0] + glassR, radar[1] + glassR, radar[2] + .42 * glassR],
      [radar[0] + glassR, radar[1] - glassR, radar[2] - .42 * glassR], [radar[0] - glassR, radar[1] - glassR, radar[2] - .42 * glassR]],
    [SLATE, PEARL, ENAMEL, CYAN], [PEARL, BEVEL, ENAMEL, SLATE]);
  const lampLights: Vec[] = [];
  for (let i = 0; i < 4; i++) {
    const p: Vec = [radar[0] + (i - 1.5) * .2, radar[1] - .98, radar[2] - .3];
    lampLights.push(p);
    hexBoss(m, [p[0], p[1], p[2] - .01], .062, .04, ABYSS, SLATE);
    const ring6 = Array.from({ length: 6 }, (_, k): Vec => {
      const a = k * Math.PI / 3 + Math.PI / 6;
      return [p[0] + Math.cos(a) * .03, p[1] + Math.sin(a) * .03, p[2] - .016];
    });
    face(m, ring6, ABYSS, 0, i + 1);
  }
  // The scope's stalk and its lamp sill.
  chitin(m, [radar[0], radar[1] - .86, radar[2] + .2], [radar[0], radar[1] - 1.5, radar[2] + .5], .1, .08, SLATE, CYAN);
  return { jewels, radarLight: radar, lampLights };
}

// The holo sight: a hexagonal combiner held up from the pod by a single curved chitin stalk.
const sight = (x: number, y: number): Vec => [x, y, 7.85 + y * .10];
const COMBINER = [sight(-1.02, 1.0), sight(1.02, 1.0), sight(1.42, 2.22), sight(1.02, 3.44), sight(-1.02, 3.44), sight(-1.42, 2.22)];
const PROJECTOR: Vec = [0, -.62, 8.1];

function helmSight(m: Model): void {
  combinerFrame(m, COMBINER, (x, y) => {
    const z = 7.85 / (1 - y * .10);
    return sight(x * z, y * z);
  }, PEARL, SLATE);
  for (const s of [-1, 1]) {
    // Two slim arms from the pod sweep up to the glass's foot corners; a gold hexagon at each side point.
    chitin(m, [s * .5, -.6, 8.05], [s * .85, .4, 8.0], .03, .04, PEARL, CYAN);
    chitin(m, [s * .85, .4, 8.0], sight(s * .98, 1.0), .028, .035, PEARL, CYAN);
    const [x, y, z] = sight(s * 1.44, 2.22);
    hexBoss(m, [x, y, z - .03], .07, .05, GOLD, GOLD_DK);
  }
  // The pod: a hexagonal prism lying across the near tier.
  const ring = (dz: number): Vec[] => Array.from({ length: 6 }, (_, i) => {
    const a = i * Math.PI / 3;
    return [Math.cos(a) * 1.05, -.92 + Math.sin(a) * .3, 8.25 + dz];
  });
  const a = ring(-.3), b = ring(.3), from = m.length;
  face(m, a, ENAMEL);
  join(m, a, b, [SLATE, PEARL, ENAMEL, SLATE, IRON, TEAL_DK]);
  face(m, b, SLATE);
  solid(m, from, [0, -.92, 8.25]);
}

// ---- the bow ----------------------------------------------------------------------------------------------------

/** Her hull from the eye: the voxel hull's texels (from its pivot) scaled to world units, from the bridge's rest eye. */
const S = 150 / 84, EYE_Y = 27 / S, EYE_Z = 15.062 / S;
const B = (x: number, y: number, z: number): Vec => H(x * S, (y - EYE_Y) * S, (z - EYE_Z) * S);
const BOW_CUT = [-14.5, 16.5, -4.5, 14.5, 43, 6] as const;
const HULL_MINT = 0x9ae8d8, HULL_MINT_LT = 0xc9f8ee, HULL_TEAL = 0x479f99, HULL_DEEP = 0x245358, HULL_GLOW = 0xd8ffaf;
const FANG = 0xf2c258, FANG_LT = 0xffe49a, FANG_DK = 0xa87928;

/** A tube of sections (each a ring of hull points) plated facet by facet; the facets twist so little they stay whole. */
function loft(m: Model, rings: readonly Vec[][], colors: readonly number[]): void {
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1], b = rings[i];
    const from = m.length, c = [0, 0, 0];
    for (const q of [...a, ...b]) for (let j = 0; j < 3; j++) c[j] += q[j] / (a.length + b.length);
    for (let k = 0; k + 1 < a.length; k++) face(m, [a[k], a[k + 1], b[k + 1], b[k]], colors[k % colors.length]);
    // (Each segment a closed solid seen from outside: its far side is never drawn.)
    solid(m, from, [c[0], c[1], c[2]]);
  }
}

function fineBow(): Model {
  const m: Model = [];
  // The spine from the bridge's foot to the head: a teal ridge.
  const spine = [16.5, 22, 27.2].map(y => [[-2, -1.6], [-2, 1], [-1.1, 1.85], [0, 2.1], [1.1, 1.85], [2, 1], [2, -1.6]]
    .map(([x, z]) => B(x, y, z)));
  loft(m, spine, [HULL_DEEP, HULL_TEAL, HULL_MINT, HULL_MINT, HULL_TEAL, HULL_DEEP]);
  // The head: a mint carapace, broad and faceted, its glowing eye cells at the shoulders.
  const head = ([[26.6, 2.2, 2.6], [28.6, 5.4, 3.4], [31.2, 6.3, 4.0], [33.6, 6.2, 3.7], [35.2, 3.2, 2.6]] as const)
    .map(([y, w, top]) => [[-w * .82, -2.6], [-w, top - 1.4], [-w * .55, top - .3], [0, top], [w * .55, top - .3], [w, top - 1.4], [w * .82, -2.6]]
      .map(([x, z]) => B(x, y, z)));
  loft(m, head, [HULL_DEEP, HULL_TEAL, HULL_MINT, HULL_MINT_LT, HULL_MINT, HULL_TEAL]);
  face(m, head[4], HULL_DEEP);
  for (const s of [-1, 1]) {
    // A seam ring and the lit cells either side.
    const at3 = (y: number, x: number, z: number): Vec => B(s * x, y, z);
    for (const [y, x] of [[30.6, 4.6], [32.6, 4.4]] as const) {
      face(m, Array.from({ length: 6 }, (_, i) => {
        const a = i * Math.PI / 3;
        return at3(y + Math.sin(a) * .8, x + Math.cos(a) * .7, 3.72 - Math.abs(Math.cos(a)) * .2);
      }).reverse().map(p => p), HULL_GLOW);
    }
  }
  // The pincers: great curved gold blades sweeping out and round to meet ahead of her head.
  const arc: [number, number, number, number][] = [
    [4.5, 17.5, 2.2, 3.0], [8.6, 21.5, 2.2, 3.1], [11.1, 25.5, 1.9, 3.0], [11.9, 29.5, 1.9, 3.0], [11.8, 33.5, 2.0, 2.9],
    [8.7, 37.5, 1.8, 2.6], [4.4, 41.5, .9, 2.0],
  ];
  for (const s of [-1, 1]) {
    const rings = arc.map(([x, y, w, top]) => [[x + w, -1], [x + w, top - .8], [x + w * .35, top], [x - w * .35, top], [x - w, top - .8], [x - w, -1]]
      .map(([px, z]) => B(s * px, y, z)));
    loft(m, s > 0 ? rings : rings.map(r => [...r].reverse()), [FANG_DK, FANG, FANG_LT, FANG, FANG_DK]);
    face(m, rings[rings.length - 1], FANG_DK);
  }
  return m;
}

// ---- the larger bridges -----------------------------------------------------------------------------------------

const ROOMS: Partial<Record<number, Room>> = {
  [C_CRUISER]: {
    lens: { fwd: 13.6, back: 5.8, side: 14.2, up: 11.8 }, window: 1.42, crown: 4, floor: -5.05,
    upper: { ...FAR, bays: 14, width: 15.6, front: 12.6, sweep: 5.6, high: -4.25, rise: 1.4 },
    lower: { ...NEAR, bays: 10, width: 7.4, sweep: 2, rise: .42 },
  },
  [C_BATTLECRUISER]: {
    lens: { fwd: 13.7, back: 5.8, side: 12.9, up: 12 }, window: 1.34, crown: 6, floor: -6.25,
    upper: { ...FAR, width: 14.4, front: 12.5, sweep: 5.3, high: -4.62, rise: 1.48 },
    lower: { ...NEAR, width: 6.4, sweep: 1.8, rise: .44 },
  },
  [C_CARRIER]: {
    lens: { fwd: 15.1, back: 6.3, side: 14.5, up: 12.5 }, window: 1.48, crown: 8, floor: -6,
    upper: { ...FAR, width: 15.5, front: 13.1, sweep: 6, high: -4.88, rise: .48, deck: 1.26, drop: .61 },
    lower: { ...NEAR, width: 6.8, sweep: 1.7, rise: .32 },
  },
  [C_DREADNOUGHT]: {
    lens: { fwd: 18.2, back: 7.5, side: 16.2, up: 14.8 }, window: 1.61, crown: 11, floor: -7.3,
    upper: { ...FAR, width: 16.8, front: 14, sweep: 6.1, high: -5.25, rise: 1.45, deck: .9 },
    lower: { ...NEAR, width: 7.3, sweep: 1.6, rise: .5 },
  },
};
const COMMAND: Tier = { ...FAR, bays: 8, width: 17, front: 16, sweep: 5.6, high: -6.2, rise: 3.4, deck: .86 };

function fleetDeck(m: Model, room: Room, cls: number): void {
  const { floor, upper } = room;
  const flag = cls === C_DREADNOUGHT;
  const reach = upper.front - .6, width = upper.width - 1;
  const outline = (z: number): Vec[] => [
    H(-width, 2, z), H(-width, reach * .66, z), H(-width * .48, reach, z),
    H(width * .48, reach, z), H(width, reach * .66, z), H(width, 2, z),
  ];
  face(m, outline(floor), DECK);
  // Large hexagonal access plates on the pit floor keep its joints readable from the helm.
  for (let col = -3; col <= 3; col++) for (let row = 0; row < 4; row++) {
    const x = col * 2.55, f = 3 + row * 2.65 + (col & 1 ? 1.32 : 0);
    if (f > reach - Math.abs(x) * .28 - .65) continue;
    face(m, Array.from({ length: 6 }, (_, i) => {
      const a = -i * Math.PI / 3;
      return H(x + 1.64 * Math.cos(a), f + 1.46 * Math.sin(a), floor + .013);
    }), (col + row) % 3 ? TEAL_DK : DECK_LT);
  }

  const tip = flag ? 2.46 : 1.96;
  const podium = [[-.9, .2], [-1.12, tip - .54], [-.48, tip], [.48, tip], [1.12, tip - .54], [.9, .2]];
  const rim = podium.map(([x, f]) => H(x, f, DECK_HIGH));
  const base = podium.map(([x, f]) => H(x, f, floor));
  face(m, rim, flag ? TEAL_DK : DECK_LT);
  join(m, rim, base, [IRON, SLATE, IRON, SLATE, IRON, IRON]);
  for (let i = 0; i < 5; i++) bar(m, rim[i], rim[i + 1], flag ? .07 : .044, flag ? GOLD : CYAN, .004);

  for (const s of [-1, 1]) {
    const p = (x: number, f: number, u: number): Vec => H(s * x, f, u);
    // An outboard catwalk joins the feet of the station platforms and closes the hull below the glass.
    const walk = cls === C_CARRIER ? -5.18 : flag ? -5.48 : -4.96;
    const outer = [p(5.2, 5.1, walk), p(width, 5.1, walk), p(width, reach * .77, walk), p(5.2, reach * .93, walk)];
    face(m, outer, TEAL_DK);
    const edge = [outer[0], outer[3], p(5.2, reach * .93, walk - .26), p(5.2, 5.1, walk - .26)];
    face(m, edge, SLATE);
    strip(m, edge, .04, .96, .14, .30, flag ? GOLD_DK : DIM, .006);
    const start = flag ? 2.25 : 1.95, end = flag ? 6.6 : 5.8;
    const steps = flag ? 6 : 4;
    const alongDeck = (i: number): number => start + (end - start) * i / steps;
    const high = (i: number): number => DECK_HIGH + (floor - DECK_HIGH) * i / steps;
    for (let i = 0; i < steps; i++) {
      const f = alongDeck(i), next = alongDeck(i + 1), u = high(i + 1);
      const left = flag ? .72 : .82, right = flag ? 1.47 : 1.52;
      const rise = [p(left, f, high(i)), p(right, f + .19, high(i)), p(right, f + .19, u), p(left, f, u)];
      const tread = [rise[3], rise[2], p(right, next + .19, u), p(left, next, u)];
      face(m, tread, i % 2 ? DECK : DECK_LT);
      face(m, rise, ABYSS);
      strip(m, rise, .04, .96, .1, .24, flag ? GOLD_LT : CYAN, .009);
    }
    // The handrail carries on alongside the pit after the stairs reach the deck.
    const bare = cls === C_BATTLECRUISER || cls === C_CARRIER;
    const rail: [number, number, number][] = bare ? [] : [[1.57, start, DECK_HIGH], [1.57, end, floor], [2.07, end + 1.4, floor],
      [3.15, upper.front - 2, floor], ...(cls === C_CRUISER ? [[4.6, upper.front - 1.1, floor], [6.4, upper.front - .5, floor]] as [number, number, number][] : [])];
    const tops = rail.map(([x, f, u]) => p(x, f, u + .69));
    for (let i = 0; i < rail.length; i++) {
      bar(m, p(rail[i][0], rail[i][1], rail[i][2]), tops[i], .07, SLATE);
      if (i) {
        bar(m, tops[i - 1], tops[i], .092, PEARL, .002);
        bar(m, tops[i - 1], tops[i], .032, flag ? GOLD : CYAN, .005);
      }
      hexFace(m, tops[i], .069, GOLD);
    }
  }
}

function station(m: Model, x: number, f: number, angle: number, floor: number, cls: number, tactical = false): Vec {
  const a = angle * D, c = Math.cos(a), s = Math.sin(a);
  const p = (u: number, v: number, y: number): Vec => H(x + u * c - v * s, f + u * s + v * c, floor + y);
  const w = tactical ? 1.29 : .72;
  const q = [p(-w, 1.45, 2.18), p(w, 1.45, 2.18), p(w, .83, 1.61), p(-w, .83, 1.61)];
  const nose = [q[3], q[2], p(w * .8, .93, 1.34), p(-w * .8, .93, 1.34)];
  face(m, [nose[3], nose[2], p(w * .44, 1.18, 0), p(-w * .44, 1.18, 0)], IRON);
  const shell = [p(-w * .8, 1.58, 2.30), p(w * .8, 1.58, 2.30), q[1], q[2], q[3], q[0]];
  face(m, shell, PEARL);
  face(m, nose, cls === C_BATTLECRUISER ? 0xa34a41 : ENAMEL);
  strip(m, q, .045, .955, .09, .94, ABYSS, .015);
  if (tactical) {
    for (const v of [.32, .65]) strip(m, q, .16, .84, v, v + .027, DIM, .022);
    for (const u of [.27, .5, .73]) strip(m, q, u, u + .015, .17, .85, DIM, .022);
    for (const [u, v] of [[.22, .62], [.44, .35], [.64, .54], [.78, .33]]) hexOn(m, q, u, v, .045, .105, .03, u < .5 ? COMBAT_RED : CYAN);
  } else {
    for (const u of [.23, .5, .77]) hexOn(m, q, u, .5, .10, .25, .022, cls === C_BATTLECRUISER ? COMBAT_RED : CYAN);
  }
  if (cls === C_CARRIER) {
    // The headset hangs from the raised hook beside the deck controller's board.
    const hooks = [p(w, 1.1, 1.65), p(w, 1.1, 2.34), p(w - .22, 1.1, 2.4)];
    beam(m, hooks, .033, .028, SLATE, 0, [PEARL, IRON]);
    hexFace(m, p(w - .18, 1.04, 2.24), .13, GOLD_LT);
    hexFace(m, p(w - .18, 1.02, 2.19), .09, ABYSS);
  }
  return p(0, .79, 1.53);
}

function fleetStations(m: Model, room: Room, cls: number): { at: Vec; text: string }[] {
  const labels: { at: Vec; text: string }[] = [];
  const flag = cls === C_DREADNOUGHT, carrier = cls === C_CARRIER;
  const positions = flag ? [[8.65, 9.8, 13], [9.65, 9.05, 26], [10.9, 8.7, 39]]
    : carrier ? [[7.7, 8.55, 17], [9.5, 8.25, 39]]
      : cls === C_CRUISER ? [[5.9, 9.6, 10], [8.1, 8.4, 30]] : [[6.95, 7.75, 12], [8.15, 7.05, 35]];
  const stationDeck = flag ? -5.22 : carrier ? -5.12 : cls === C_CRUISER ? -4.15 : -4.9;

  for (const s of [-1, 1]) {
    for (const [x, f, yaw] of positions) {
      const floor = stationDeck + (f === positions[0][1] ? 0 : .3);
      if (floor > room.floor) {
        const r = 1.1;
        const top = Array.from({ length: 6 }, (_, i) => H(s * x + r * Math.cos(i * D * 60), f + .2 + r * Math.sin(i * D * 60), floor));
        face(m, top, DECK_LT);
        join(m, top, top.map(([px, y, z]) => [px, y - (floor - room.floor) * Math.cos(TIP), z + (floor - room.floor) * Math.sin(TIP)]),
          [SLATE, IRON, TEAL_DK]);
      }
      crewChair(m, s, x, f, yaw, floor, false);
      station(m, s * x, f, s * yaw, floor, cls);
    }
    if (flag) labels.push(flagPlate(m, s));
  }

  if (cls === C_BATTLECRUISER) {
    // Offset the chair from the sight's projector so its carapace and the plot are both visible.
    const f = 9.5, floor = room.floor + .12;
    crewChair(m, 1, 2.19, f + .15, 7, floor);
    labels.push({ at: station(m, 1.7, f, 0, floor, cls, true), text: 'WEAPONS' });
  }
  return labels;
}

/** The flagship's crest is enamel and inlay on a swept chitin pennant. */
function flagPlate(m: Model, s: number): { at: Vec; text: string } {
  const p = (x: number, y: number): Vec => H(s * (x + 2.5), 13.5 - .39 * (x - 10) + .27 * (y + 3), y + .64);
  const q = [p(9.8, -2), p(12.0, -1.75), p(12.2, -3.09), p(10, -3.34)];
  const end = p(11.2, -3.95);
  beam(m, [H(s * 14, 12, -4.6), end], .065, .08, SLATE, GOLD, [PEARL, IRON]);
  face(m, [q[0], q[1], q[2], end, q[3]], GOLD);
  const inside = [onQuad(q, .04, .08, .02), onQuad(q, .96, .08, .02), onQuad(q, .96, .97, .02), onQuad(q, .51, 1.44, .02), onQuad(q, .04, .97, .02)];
  face(m, inside, 0x174d4d);
  hexOn(m, q, .5, .47, .178, .31, .034, GOLD_LT);
  hexOn(m, q, .5, .47, .11, .20, .042, TEAL_DK);
  for (const u of [.27, .73]) hexOn(m, q, u, .66, .061, .105, .037, CYAN);
  return { at: onQuad(q, .5, 1.05, .04), text: s < 0 ? 'HIVE' : 'COMMAND' };
}

// ---- the design ---------------------------------------------------------------------------------------------------

const STATUS_LAMPS: CockpitGeometry['statusLamps'] = [
  [hex(0x284e4c), hex(0x6affdf)],
  [hex(0x4c4428), hex(0xffdc78)],
  [hex(0x4e2d2c), hex(0xff8264)],
  [hex(0x2c4a58), hex(0x9ae8ff)],
];

function bridge(cls: number): CockpitDesign {
  return {
    style: IXARA_STYLE,
    pictureSize: [80, 42],
    headReach: 1.35,
    bowCut: BOW_CUT,
    build() {
      const cabin: Model = [];
      const room = ROOMS[cls];
      canopy(cabin, cls, room);
      tier(cabin, room?.upper ?? FAR, true, cls, room?.floor);
      tier(cabin, room?.lower ?? NEAR, false, cls, room?.floor);
      let crewPlacards: { at: Vec; text: string }[] = [];
      if (room) {
        if (cls === C_DREADNOUGHT) tier(cabin, COMMAND, true, cls, room.floor);
        fleetDeck(cabin, room, cls);
        crewPlacards = fleetStations(cabin, room, cls);
      } else {
        deck(cabin);
        for (const side of [-1, 1]) crewChair(cabin, side);
      }
      const screenLights = armConsoles(cabin);
      const { jewels, radarLight, lampLights } = helmInstruments(cabin);
      helmSight(cabin);
      const nose = (i: number, t: Tier): Vec => {
        const u = i * 2 / t.bays - 1;
        return H(u * t.width, t.front - u * u * t.sweep + .05, t.high - t.drop - .1 + t.rise * Math.abs(u) ** 1.25);
      };
      // Painting the near metal first saves writes where the stations and tiers overlap.
      if (room) cabin.sort((a, b) => a.center[2] - b.center[2]);
      const placards = [
        { at: nose((room?.lower ?? NEAR).bays / 2, room?.lower ?? NEAR), text: cls === C_CARRIER ? 'FLIGHT OPS' : 'IXARA' },
        ...crewPlacards,
      ].map(p => ({ ...p, ink: hex(0x14282a), bevel: hex(0xffe8a0) }));
      return {
        cabin, instruments: INSTRUMENTS, controls: buildControls(STICK, THROTTLE, ixaraHardware),
        combiner: COMBINER, projector: PROJECTOR, placards, jewels,
        screenLights: [...screenLights, radarLight], lampLights,
        statusLamps: STATUS_LAMPS,
        displayOff: hex(ABYSS),
        radar: { diameter: 41, ground: hex(0x071a18), grid: hex(0x2e7d74), mark: hex(0x7affdf), glass: hex(0x09221f) },
        light: { shade: shadeTable(ixaraShade), spill: hex(0x66ecd2), sunRim: hex(0xfff6dc) },
        bow: fineBow(), bowNear: 9,
      };
    },
  };
}

export const ixaraDestroyer = bridge(C_DESTROYER);
export const ixaraCruiser = bridge(C_CRUISER);
export const ixaraBattlecruiser = bridge(C_BATTLECRUISER);
export const ixaraCarrier = bridge(C_CARRIER);
export const ixaraDreadnought = bridge(C_DREADNOUGHT);
