import { hex } from '../../render/color';
import type { Vec } from '../../render/mesh';
import type { Style } from '../../ui/cockpit/kit';
import { horizon } from '../../ui/cockpit/design';
import { S_ENG, S_JAM, S_PWR } from '../../ui/cockpit/sig';
import { C_DESTROYER } from '../races';
import { block, bowTransform, buildControls, combinerFrame, face, FIRST_INSTRUMENT, F_REF, instrumentWindow,
  jewelLamp, join, onPlane, onQuad, pane, plane, rect, rib, shadeTable, slab, solid, strip,
  type CockpitDesign, type Instrument, type Model, type Plane } from './kit';

/*
 * The Dreyne destroyer's bridge: an art deco liner's wheelhouse, seen from the captain's chair. A stepped sunrise
 * canopy (clear cyan bays under gilt steps that climb toward the middle, plum fanlights over them), one horseshoe
 * desk in two stepped tiers (far in the middle, curving near at the ends), two slim stepped towers over the main
 * screens carrying the small readouts, a chronometer radar low in the middle, a fanned grand stair down into a pit
 * whose deck is a gilt sunburst, chrome triple-rail balustrades, streamlined chairs. Lacquered plum and burgundy
 * metal, cream, chrome and gilt.
 */

/** Dreyne interior style (matches STYLES[R_DREYNE] in ui/cockpit.ts). */
const DREYNE_STYLE: Style = {
  ramp: [0x200c1a, 0x38182e, 0x582844, 0x7a3a5a],
  trim: 0xf0d080,
  glow: 0xf0e2c0,
  screen: 0x160c16,
  motif: 'deco',
  head: 'round',
};

const PLUM_DK = 0x2a1224, PLUM = 0x4a2140, BURGUNDY = 0x7a2b4c, WINE = 0x5c2240, CREAM = 0xe8d8b8;
const CHROME = 0xc4c6d0, CHROME_HI = 0xf2f0f2, CHROME_DK = 0x6c6676, GOLD = 0xd8a64a, GILT = 0xf5d786;
const BRONZE = 0x825a30, SEAM = 0x2a1222, DARK = 0x1c0d18, BEVEL = 0xf7e7c6;
const GLASS = 0x59c5cb;
const material = { panel: WINE, iron: PLUM, bronze: BRONZE, gold: GOLD, gilt: GILT, ivory: CREAM,
  bevel: BEVEL, seam: SEAM, dark: DARK };
const DECK_LOW = -4.05, DECK_HIGH = -2.2;
const F = 270 / (2 * Math.tan(36 * Math.PI / 180));
const TIP = Math.atan((.5 - horizon(C_DESTROYER)) * 270 / F);
const H = bowTransform(TIP);
const ct = Math.cos(TIP), st = Math.sin(TIP);
/** A cabin point back in the ship's level frame: right, forward, up. */
const level = ([x, y, z]: Vec): Vec => [x, y * st + z * ct, y * ct - z * st];
/** Rest-view pixels (from the middle across, and down from the top) in the kit's reference pixels. */
const px = (u: number): number => u * F_REF / F, py = (v: number): number => (v - 135) * F_REF / F;

const chrome = (m: Model, a: Vec, b: Vec, w: number, d: number, stripe = 0): void =>
  rib(m, a, b, w, d, CHROME, stripe, [CHROME_HI, CHROME_DK, DARK], CHROME_DK);
const gilt = (m: Model, a: Vec, b: Vec, w: number, d: number): void =>
  rib(m, a, b, w, d, GOLD, GILT, [GILT, BRONZE, DARK], BRONZE);

/** Warm royal-plum shadow to champagne sunlight (the Dreyne cockpits' ramp). */
function dreyneShade(color: number, level: number): number {
  let r = color & 0xff, g = (color >> 8) & 0xff, b = (color >> 16) & 0xff;
  if (level <= 1) {
    const k = level * level;
    r = r * (0.14 + 0.86 * k) + 6 * (1 - k);
    g = g * (0.09 + 0.91 * k) + 2 * (1 - k);
    b = b * (0.15 + 0.85 * k) + 8 * (1 - k);
  } else {
    const k = Math.min(0.68, (level - 1) * 0.95);
    r += (255 - r) * k;
    g += (241 - g) * k;
    b += (212 - b) * k;
  }
  r = Math.min(255, Math.max(0, Math.round(r)));
  g = Math.min(255, Math.max(0, Math.round(g)));
  b = Math.min(255, Math.max(0, Math.round(b)));
  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
}

/** Control hardware in plum-ebony and champagne brass; the gloves keep their leather. */
function dreyneHardware(c: number): number {
  switch (c) {
    case 0x2a201c: return 0x341729;
    case 0x4a3a32: return 0x562742;
    case 0x4c4448: return 0x4a3142;
    case 0x2e2531: return 0x22101c;
    case 0x725035: return 0x7e582e;
    case 0xd3a04d: return 0xd8a64c;
    case 0xf2c14e: return 0xf4d688;
    default: return c;
  }
}

// ---- the canopy ----------------------------------------------------------------------------------------------------

/**
 * The glass is laid by where it is seen from the rest eye (screen slopes sx, sy): it rakes back toward the eye as it
 * rises (RAKE) and wraps back toward the sides (WRAP), so the frame's straight bars stay straight lines on the view.
 */
const Z0 = 12, RAKE = 1.2, WRAP = .16, SILL = -.2, CROWN = .80;
const G = (sx: number, sy: number): Vec => {
  const d = Z0 / (1 + RAKE * sy) / (1 + WRAP * sx * sx);
  return [sx * d, sy * d, d];
};
/** The ribs: |sx| at the sill and at the crown. Each rises inward, so the left ones read as / and the right ones as \. */
const RIBS = [[.44, .22], [.98, .62], [1.52, 1.04], [2.3, 1.7]] as const;
/**
 * The sunrise: the lacquered roof's edge over each bay, at its inner and outer rib. It climbs toward the middle across
 * each bay and steps down at every rib, a stepped arch over the glass (the race's stepped window, raked over the head).
 */
const BROWS = [[.84, .84], [.75, .63], [.55, .43], [.35, .2]] as const;
const ribAt = (k: number, sy: number): number => {
  if (k < 0) return 0;
  const [a, b] = RIBS[k];
  return a + (b - a) * (sy - SILL) / (CROWN - SILL);
};

function canopy(m: Model, room?: Room): void {
  const glass = room ? (sx: number, sy: number): Vec => {
    const d = room.front / (1 + 1.42 * sy) / (1 + .24 * sx * sx);
    return [sx * d, sy * d, d];
  } : G;
  const armoured = room === BATTLECRUISER;
  const down = (p: Vec): Vec => { const [x, f] = level(p); return H(x, f, (room?.floor ?? DECK_LOW) - .3); };
  const aft = (p: Vec): Vec => glass(p[0] / p[2], 1.5);
  for (const side of [-1, 1]) {
    for (let k = 0; k < RIBS.length; k++) {
      // The bay between rib k - 1 (the middle for the first) and rib k.
      const point = (i: number, sy: number): Vec =>
        glass(side * ribAt(i, sy) * (room?.width ?? 1), sy);
      const inner = (sy: number): Vec => point(k - 1, sy), outer = (sy: number): Vec => point(k, sy);
      const lift = (room?.crown ?? 0) * (1 - k * .22);
      const bi = BROWS[k][0] + lift, bo = BROWS[k][1] + lift;
      // Flight operations get a deeper view along both shoulders, with the bow opening preserved in the middle.
      const sill = (i: number): number => room === CARRIER ? SILL - Math.min(.24, (i + 1) * .095) : SILL;
      const a = inner(sill(k - 1)), b = outer(sill(k));
      const glassBay = [a, b, outer(bo), inner(bi)];
      if (!room) pane(m, glassBay, GLASS, k ? .045 : .025);
      else {
        // The broad panes are clear except for the tint along the wrap and the reflection by each seal.
        const u = k > 1 ? 0 : .84;
        pane(m, [onQuad(glassBay, u, 0, 0), b, glassBay[2], onQuad(glassBay, u, 1, 0)], GLASS, .045);
      }
      // The brow: lacquered plum down to the glass, banded in gilt along its edge.
      const roof = [inner(bi), outer(bo), aft(outer(bo)), aft(inner(bi))];
      face(m, roof, PLUM_DK);
      strip(m, roof, 0, 1, .03, .05, GOLD, .01);
      strip(m, roof, 0, 1, .075, .088, BRONZE, .01);
      gilt(m, inner(bi), outer(bo), .05, .075);
      // The coaming under the sill, down to the pit deck: plum, its chrome speed lines.
      const wall = [a, b, down(b), down(a)];
      face(m, wall, PLUM);
      for (const v of room ? [.075] : [.06, .11, .16]) strip(m, wall, 0, 1, v, v + .022, CHROME, .01);
      chrome(m, a, b, .06, .08, GOLD);
      if (armoured) {
        const qa = inner(sill(k - 1) + .04), qb = outer(sill(k) + .04);
        rib(m, qa, qb, .10, .115, PLUM, GOLD, [CHROME_DK, PLUM_DK, DARK], BRONZE);
        strip(m, roof, 0, 1, .10, .14, CHROME_DK, .017);
      }
      // The rib: chrome with a gilt stripe on its face, a gilt boss at each end of the step it carries.
      if (k < 3) {
        const foot = room ? sill(k) - .1 : -.3, top = bo + .03;
        // The shutter track follows the rake of the chrome, leaving the aperture free of crossbars.
        if (armoured) rib(m, outer(foot), outer(top), .235, .17, PLUM, BRONZE, [CHROME_DK, PLUM_DK, DARK], BRONZE);
        chrome(m, outer(foot), outer(top), armoured ? .115 : k ? .085 : .095, armoured ? .20 : .11, GOLD);
        const step = BROWS[k + 1][0] + (room?.crown ?? 0) * (1 - (k + 1) * .22);
        for (const sy of room ? [step] : [bo, step]) {
          const [x, y, z] = outer(sy);
          block(m, x, y, z - .14, .08, .08, .03, GILT, BRONZE);
        }
      }
    }
  }
}

// ---- the horseshoe desk --------------------------------------------------------------------------------------------

interface Band { front: number; w: number; sweep: number; hi: number; deep: number; bays: number; gap: number }
const FAR: Band = { front: 10.6, w: 12, sweep: 7, hi: -2.0, deep: .9, bays: 12, gap: 4 };
const NEAR: Band = { front: 6.7, w: 7.4, sweep: 4.6, hi: -3.05, deep: .7, bays: 10, gap: 0 };

/** A point of a horseshoe band: `t` across it (-1..1), `d` back from its front, at height `h`. */
function shoe(b: Band, t: number, d: number, h: number): Vec {
  const at = (s: number): [number, number] => [s * b.w, b.front - b.sweep * (1 - Math.sqrt(1 - .9 * s * s))];
  const [x, f] = at(t), [x1, f1] = at(t + .001), [x0, f0] = at(t - .001);
  let nx = f1 - f0, nf = -(x1 - x0);
  const l = Math.hypot(nx, nf) || 1;
  nx /= l; nf /= l;
  if (nx * x + nf * f < 0) { nx = -nx; nf = -nf; }
  return H(x + nx * d, f + nf * d, h);
}

/** One tier of the horseshoe: a riser with speed lines, a sloped desk of small screens, a gilt step, a cream shelf. */
function band(m: Model, b: Band, far: boolean, floor = DECK_LOW, distant = false): void {
  const lip = b.hi - (far ? .6 : .5), desk = b.hi - .3, d1 = b.deep * .55;
  const skip = (i: number): boolean => b.gap > 0 && Math.abs(i + .5 - b.bays / 2) < b.gap / 2;
  for (let i = 0; i < b.bays; i++) {
    if (skip(i) || (distant && !far && Math.abs(i + .5 - b.bays / 2) > 1)) continue;
    const t0 = i * 2 / b.bays - 1, t1 = (i + 1) * 2 / b.bays - 1;
    const p = (t: number, d: number, h: number): Vec => shoe(b, t, d, h);
    const riser = [p(t0, 0, lip), p(t1, 0, lip), p(t1, 0, floor), p(t0, 0, floor)];
    face(m, riser, i % 2 ? PLUM : WINE);
    // (The near tier's middle bays carry the ship's name instead of speed lines.)
    if (far || Math.abs(i + .5 - b.bays / 2) > 1) for (const v of distant ? [.13] : [.10, .17, .24]) strip(m, riser, 0, 1, v, v + .03, CHROME, .008);
    else strip(m, riser, 0, 1, .02, .05, GILT, .008);
    const top = [p(t0, d1, desk), p(t1, d1, desk), p(t1, 0, lip), p(t0, 0, lip)];
    face(m, top, PLUM_DK);
    strip(m, top, 0, 1, .9, 1, CHROME_HI, .006);
    // Two small screens on the desk, each under a gilt fan.
    for (const u of distant ? [.32] : [.12, .56]) {
      strip(m, top, u, u + .32, .22, .74, DARK, .008);
      strip(m, top, u + .03, u + .29, .30, .38, (i + (u > .5 ? 1 : 0)) % 2 ? 0x7ef0dc : 0xf2c870, .012);
      if (!distant) strip(m, top, u + .03, u + .12, .60, .66, 0x7ef0dc, .012);
    }
    const step = [p(t0, d1, b.hi), p(t1, d1, b.hi), p(t1, d1, desk), p(t0, d1, desk)];
    face(m, step, GOLD);
    strip(m, step, 0, 1, 0, .25, GILT, .006);
    const shelf = [p(t0, b.deep, b.hi), p(t1, b.deep, b.hi), p(t1, d1, b.hi), p(t0, d1, b.hi)];
    face(m, shelf, CREAM);
    strip(m, shelf, 0, 1, .8, 1, GOLD, .006);
  }
  // The ends of the horseshoe close on a stepped (ziggurat) cheek.
  for (const t of [-1, 1]) {
    const edge = distant && !far ? t * 2 / b.bays : t;
    const p = (d: number, h: number): Vec => shoe(b, edge, d, h);
    face(m, [p(0, lip), p(d1, desk), p(d1, b.hi), p(b.deep, b.hi), p(b.deep, floor), p(0, floor)], WINE);
  }
  if (b.gap) for (const t of [-1, 1]) {
    // The far tier's two wings end in stepped cheeks either side of the bow's sight line.
    const e = t * b.gap / b.bays;
    const p = (d: number, h: number): Vec => shoe(b, e, d, h);
    face(m, [p(0, lip), p(d1, desk), p(d1, b.hi), p(b.deep, b.hi), p(b.deep, floor), p(0, floor)], WINE);
  }
}

// ---- the deck, the stair, the rails, the chairs ---------------------------------------------------------------------

const DAIS = 2.5;

function deck(m: Model): void {
  // The pit's deck: a sunburst of plum and wine plates with gilt rays, fanning from under the helm's dais.
  const c = [0, DAIS - .6], n = 10, r0 = .9, r1 = 9.2;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n - .5) * 2.7, a1 = ((i + 1) / n - .5) * 2.7;
    const at = (a: number, r: number): Vec => H(c[0] + Math.sin(a) * r, c[1] + Math.cos(a) * r, DECK_LOW);
    const q = [at(a0, r1), at(a1, r1), at(a1, r0), at(a0, r0)];
    face(m, q, i % 2 ? PLUM : WINE);
    strip(m, q, 0, .035, 0, 1, GILT, .01);
    strip(m, q, 0, 1, .55, .58, GOLD, .01);
  }
  // The helm's dais: a plum platform, its front a chrome-lined riser.
  const dais = [H(-9, DAIS, DECK_HIGH), H(9, DAIS, DECK_HIGH), H(9, -1, DECK_HIGH), H(-9, -1, DECK_HIGH)];
  face(m, dais, PLUM_DK);
  strip(m, dais, 0, 1, 0, .03, GILT, .01);
  for (const side of [-1, 1]) {
    const x0 = side * 1.3, x1 = side * 9;
    const riser = [H(x0, DAIS, DECK_HIGH), H(x1, DAIS, DECK_HIGH), H(x1, DAIS, DECK_LOW), H(x0, DAIS, DECK_LOW)];
    face(m, riser, WINE);
    for (const v of [.12, .2, .28]) strip(m, riser, 0, 1, v, v + .03, CHROME, .01);
  }
  // The grand stair: fanned, each tread wider than the one above, chrome-nosed with a gilt inlay.
  for (let i = 0; i < 5; i++) {
    const z = DAIS + i * .75, y = DECK_HIGH - i * .37, w0 = 1.3 + i * .22, w1 = 1.3 + (i + 1) * .22;
    const tread = [H(-w1, z + .75, y), H(w1, z + .75, y), H(w0, z, y), H(-w0, z, y)];
    face(m, tread, PLUM_DK);
    strip(m, tread, 0, 1, 0, .06, CHROME_HI, .009);
    strip(m, tread, 0, 1, .06, .1, DARK, .009);
    strip(m, tread, .04, .96, .45, .52, GOLD, .009);
    const riser = [H(-w1, z + .75, y), H(w1, z + .75, y), H(w1, z + .75, y - .37), H(-w1, z + .75, y - .37)];
    face(m, riser, WINE);
    strip(m, riser, .1, .9, .4, .55, 0xf2c870, .01);
  }
  // The stair's balustrades: three chrome rails on gilt posts with ball finials, curving down with the treads.
  for (const side of [-1, 1]) {
    const posts: Vec[] = [];
    for (let i = 0; i <= 3; i++) {
      const z = DAIS - .15 + i * 1.22, w = 1.38 + i * .28, foot = DECK_HIGH - Math.max(0, i * 1.22 - .15) * .37 / .75;
      const top = H(side * w, z, foot + .95);
      gilt(m, H(side * w, z, foot), top, .035, .035);
      block(m, ...top, .055, .055, .055, GILT, GOLD);
      posts.push(top);
    }
    for (let i = 1; i < posts.length; i++) for (const drop of [0, .22, .44]) {
      const a = posts[i - 1], b = posts[i];
      chrome(m, [a[0], a[1] - drop, a[2]], [b[0], b[1] - drop, b[2]], .026, .026);
    }
    // And along the dais edge to the side wall.
    const edge: Vec[] = [1.4, 3.2, 5.0].map(x => H(side * x, DAIS - .12, DECK_HIGH + .95));
    for (const p of edge.slice(1)) {
      const foot = [p[0], p[1] - .95 * ct, p[2] + .95 * st] as Vec;
      gilt(m, foot, p, .035, .035);
      block(m, ...p, .055, .055, .055, GILT, GOLD);
    }
    for (let i = 1; i < edge.length; i++) for (const drop of [0, .22, .44]) {
      const a = edge[i - 1], b = edge[i];
      chrome(m, [a[0], a[1] - drop, a[2]], [b[0], b[1] - drop, b[2]], .026, .026);
    }
  }
}

function crewChair(m: Model, side: number): void {
  // Facing in toward the bow's line, at the horseshoe's near ends.
  const turn = .32, cx = side * 5.5, cz = 6.1, k = 1.15;
  const P = (x: number, z: number, y: number): Vec =>
    H(cx + side * k * (x * Math.cos(turn) - z * Math.sin(turn)), cz + k * (z * Math.cos(turn) + side * x * Math.sin(turn)), DECK_LOW + y * k);
  // A round pedestal: a chrome column on a stepped disc.
  const ring = (r: number, y: number): Vec[] => Array.from({ length: 8 }, (_, i) => {
    const a = i * Math.PI / 4;
    return P(Math.cos(a) * r, Math.sin(a) * r, y);
  });
  join(m, ring(.42, .08), ring(.42, 0), [CHROME_DK, CHROME]);
  face(m, ring(.42, .08), GOLD);
  join(m, ring(.1, .72), ring(.1, .08), [CHROME, CHROME_HI, CHROME, CHROME_DK]);
  // The seat: a rounded cushion, burgundy, its edge piped in cream.
  const seat = (y: number, k: number): Vec[] => [[-.42, -.36], [.42, -.36], [.5, .1], [.4, .5], [-.4, .5], [-.5, .1]]
    .map(([x, z]) => P(x * k, z * k, y));
  const from = m.length;
  face(m, seat(.9, 1), BURGUNDY);
  join(m, seat(.9, 1), seat(.74, .96), [CREAM, BURGUNDY, WINE]);
  face(m, seat(.74, .96), PLUM_DK);
  solid(m, from, P(0, .07, .82));
  // The back: a tall streamlined shell, round-shouldered, with vertical channels.
  const outline = [[-.38, .92], [.38, .92], [.5, 1.3], [.44, 1.72], [.24, 1.92], [-.24, 1.92], [-.44, 1.72], [-.5, 1.3]];
  const back = outline.map(([x, y]) => P(x, -.38 - (y - .9) * .16, y));
  const shell = outline.map(([x, y]) => P(x * 1.05, -.5 - (y - .9) * .16, y));
  join(m, back, shell, [CHROME, CHROME_HI, GOLD, CHROME_HI, CHROME, CHROME_DK, CHROME, CHROME_DK]);
  face(m, shell, CREAM);
  face(m, back, BURGUNDY);
  // Gilt channels down the cream shell's back, toward the eye.
  const chan = [P(-.3, -.52, 1.0), P(.3, -.52, 1.0), P(.3, -.64, 1.72), P(-.3, -.64, 1.72)];
  for (const u of [.2, .48, .76]) strip(m, chan, u, u + .05, 0, 1, GOLD, .012);
  // Chrome armrests swept back like a car's wing.
  for (const x of [-.52, .52]) {
    chrome(m, P(x, -.3, 1.1), P(x, .42, 1.06), .05, .06, GOLD);
    chrome(m, P(x, .42, 1.06), P(x * .9, .5, .9), .04, .05);
  }
}

// ---- the capital bridges --------------------------------------------------------------------------------------------

interface Room {
  front: number;
  width: number;
  crown: number;
  floor: number;
  pit: number;
  upper: Band;
  lower: Band;
  stations: readonly (readonly [x: number, depth: number, turn: number])[];
}

const CRUISER: Room = {
  front: 16, width: 1.11, crown: .035, floor: -4.7, pit: 10.5,
  upper: { front: 13.8, w: 15.5, sweep: 7.4, hi: -2.4, deep: 1.1, bays: 12, gap: 4 },
  lower: { ...NEAR, front: 7.6, w: 9.8, hi: -3.55, sweep: 4.8 },
  stations: [[5.9, 8.1, .2], [7.2, 6.25, .48]],
};
const BATTLECRUISER: Room = {
  ...CRUISER, front: 17, width: 1.13, pit: 11.7,
  upper: { ...CRUISER.upper, front: 14.6, w: 16.5, hi: -2.2 },
  stations: [[6.6, 9.3, .24], [8.0, 6.8, .55]],
};
const CARRIER: Room = {
  front: 19.5, width: 1.22, crown: .075, floor: -5.1, pit: 13.1,
  upper: { front: 16, w: 19, sweep: 8.5, hi: -4.4, deep: 1.2, bays: 12, gap: 4 },
  lower: { ...CRUISER.lower, front: 8.1, w: 10.8, hi: -3.8, sweep: 4.9 },
  stations: [[8.1, 10.8, .23], [9.2, 7.9, .51]],
};
const DREADNOUGHT: Room = {
  front: 22.5, width: 1.28, crown: .095, floor: -5.8, pit: 15.8,
  upper: { front: 18.8, w: 23, sweep: 10.3, hi: -3.55, deep: 1.35, bays: 12, gap: 4 },
  lower: { ...CRUISER.lower, front: 8.9, w: 13.4, hi: -4.05, sweep: 5.3 },
  stations: [[8.2, 14.1, .13], [9.7, 11.5, .34], [11.5, 9.3, .55]],
};

/** Raised walkways flank a long well. Floor plates run out from the helm like the rays on its tower crowns. */
function capitalDeck(m: Model, room: Room): void {
  const { floor, pit } = room, flagship = room === DREADNOUGHT;
  const width = room.lower.w + 1;
  const at = (a: number, r: number): Vec => H(Math.sin(a) * r, DAIS + Math.cos(a) * r, floor);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10 - .5) * 2.9, b = ((i + 1) / 10 - .5) * 2.9;
    const q = [at(a, pit), at(b, pit), at(b, .2), at(a, .2)];
    face(m, q, i % 2 ? PLUM : WINE);
    strip(m, q, 0, .037, 0, 1, GOLD);
  }
  for (const side of [-1, 1]) {
    const P = (x: number, f: number, h: number): Vec => H(side * x, f, h);
    const edge = (f: number): number => 3.15 + (f - DAIS) * .32;
    const walk = flagship ? -3.65 : -3.4;
    const end = pit - .4;
    const q = [P(edge(end), end, walk), P(width, end, walk), P(width, DAIS, walk), P(edge(DAIS), DAIS, walk)];
    face(m, q, PLUM_DK);
    strip(m, q, 0, .018, 0, 1, GOLD);
    const wall = [q[0], q[3], P(edge(DAIS), DAIS, floor), P(edge(end), end, floor)];
    face(m, wall, WINE);
    strip(m, wall, 0, 1, .13, .19, BRONZE);
    const rail = (f: number, h: number): Vec => P(edge(f), f, walk + h);
    // Flat faces and a bright edge keep the far balustrade legible at this scale.
    const start = DAIS + 1.1, top = 1.12;
    for (const f of [start, (start + end) / 2, end]) {
      face(m, [P(edge(f) - .055, f, walk), P(edge(f) + .055, f, walk),
        P(edge(f) + .055, f, walk + top), P(edge(f) - .055, f, walk + top)], GOLD);
    }
    for (const h of [.67, top]) {
      const q = [rail(start, h), rail(end, h), rail(end, h - .063), rail(start, h - .063)];
      face(m, q, CHROME);
      strip(m, q, 0, 1, 0, .35, h === top ? GILT : CHROME_HI);
    }

    // The fore-and-aft stairs on either shoulder leave the center of the captain's platform clear.
    const steps = flagship ? 5 : 3, x0 = 3.15, x1 = x0 + (flagship ? 2.65 : 1.8);
    for (let i = 0; i < steps; i++) {
      const f = DAIS + i * .63, h = DECK_HIGH + (walk - DECK_HIGH) * i / steps;
      const tread = [P(x0, f + .63, h), P(x1, f + .63, h), P(x1, f, h), P(x0, f, h)];
      face(m, tread, PLUM);
      strip(m, tread, 0, 1, 0, .075, CHROME_HI);
      face(m, [tread[0], tread[1], P(x1, f + .63, h + (walk - DECK_HIGH) / steps),
        P(x0, f + .63, h + (walk - DECK_HIGH) / steps)], WINE);
    }
    if (flagship) {
      // Gilt handrails follow the rake of the captain's steps down to the wing.
      const a = P(x1, DAIS, DECK_HIGH + .63), b = P(x1, DAIS + steps * .63, walk + .63);
      gilt(m, a, b, .04, .047);
      chrome(m, P(x1, DAIS + steps * .63, walk), b, .041, .045);
    }
  }
  const half = 3.15;
  const dais = [H(-half, DAIS, DECK_HIGH), H(half, DAIS, DECK_HIGH), H(half, -1, DECK_HIGH), H(-half, -1, DECK_HIGH)];
  face(m, dais, PLUM_DK);
  strip(m, dais, 0, 1, 0, .035, GILT);
  const apron = [dais[0], dais[1], H(half, DAIS, floor), H(-half, DAIS, floor)];
  face(m, apron, WINE);
  strip(m, apron, 0, 1, .06, .1, CHROME);
}

/** A wing workstation. The plot is visible from the helm over the streamlined chair's shoulder. */
function station(m: Model, room: Room, x: number, f: number, turn: number, tactical = false): void {
  const ops = room === CARRIER;
  const walk = tactical ? room.floor + 1.6 : room === DREADNOUGHT ? -3.65 : -3.4;
  const side = Math.sign(x), c = Math.cos(turn), s = Math.sin(turn);
  // The tactical desk stands on a plinth so it clears the helm and reads from the eye.
  if (tactical) block(m, x, f + .9, room.floor + .8, 1.15, 1.2, .8, WINE, GOLD);
  if (tactical) block(m, x, f + .9, walk + 2.3, .12, .12, .12, 0xff3b30, 0xff6757);
  const P = (u: number, z: number, h: number): Vec => H(x + c * u - side * s * z, f + side * s * u + c * z, walk + h);
  const w = tactical ? 1.04 : .98, rise = tactical ? 1.1 : 1.3;
  const chair = (u: number, z: number, h: number): Vec =>
    P(u + (tactical ? .53 : .27) * side, z, h * (tactical ? .81 : 1));
  const shell = [[-.43, .74], [.43, .74], [.49, 1.29], [.38, 1.64], [.22, 1.79], [-.22, 1.79], [-.38, 1.64], [-.49, 1.29]];
  const back = shell.map(([u, h]) => chair(u, -.37 - (h - .74) * .21, h));
  const front = shell.map(([u, h]) => chair(u * .94, -.24 - (h - .74) * .21, h));
  join(m, back, front, [CHROME_DK, CHROME, CHROME_HI, GOLD, GILT, GOLD, CHROME_HI, CHROME]);
  face(m, back, tactical ? BURGUNDY : CREAM);
  face(m, front, BURGUNDY);
  const trim = [chair(-.29, -.44, .97), chair(.29, -.44, .97), chair(.29, -.56, 1.52), chair(-.29, -.56, 1.52)];
  for (const u of [.2, .48, .76]) strip(m, trim, u, u + .046, 0, 1, GOLD);
  const seat = [chair(-.41, .46, .75), chair(.41, .46, .75), front[1], front[0]];
  face(m, seat, BURGUNDY);
  chrome(m, chair(0, .06, 0), chair(0, .06, .73), .10, .11);
  for (const u of [-.45, .45]) face(m, [chair(u, -.23, 1.02), chair(u, .41, 1), chair(u, .41, .92), chair(u, -.23, .94)], CHROME);

  const q = [P(-w, 1.88, rise), P(w, 1.88, rise), P(w, .92, rise - .35), P(-w, .92, rise - .35)];
  const panel = [q[3], q[2], P(w, .92, .15), P(-w, .92, .15)];
  face(m, panel, WINE);
  strip(m, panel, 0, 1, .03, .095, CHROME);
  face(m, q, PLUM_DK);
  strip(m, q, 0, 1, 0, .07, GILT);
  strip(m, q, .07, .93, .16, .75, DARK);
  for (const v of [.29, .48, .67]) strip(m, q, .13, .87, v, v + .034, tactical ? 0x795342 : 0x59b9aa, .013);
  if (tactical) {
    // Amber vector traces and red contacts stay lit on the night side.
    const trace = (u: number, v: number, e: number, t: number, color: number): void =>
      face(m, [onQuad(q, u, v, .018), onQuad(q, e, v, .018),
        onQuad(q, e, t, .018), onQuad(q, u, t, .018)], DARK, 0, color);
    trace(.47, .18, .51, .73, 0xffb96c);
    trace(.2, .35, .33, .47, 0xff6757);
    trace(.61, .49, .74, .63, 0xff6757);
  }
  if (ops) {
    const u = side * (w - .1);
    chrome(m, P(u, 1.81, rise), P(u, 1.81, rise + .5), .036, .036);
    chrome(m, P(u, 1.81, rise + .5), P(u - .23 * side, 1.81, rise + .5), .034, .036);
    chrome(m, P(u - .23 * side, 1.81, rise + .5), P(u - .23 * side, 1.81, rise + .36), .034, .036);
    block(m, ...P(u - .15 * side, 1.77, rise + .32), .14, .11, .054, PLUM_DK, GILT);
  }
}

/** Armoured lamps, flight board, or a third height of command consoles over the same stepped desk. */
function upperFittings(m: Model, room: Room): { at: Vec; text: string }[] {
  const b = room.upper, labels: { at: Vec; text: string }[] = [];
  for (const side of [-1, 1]) {
    if (room === CRUISER) continue;
    const ledge = (a: number, e: number, d: number, h: number): Vec[] =>
      [shoe(b, side * a, d + .1, h), shoe(b, side * e, d + .1, h),
        shoe(b, side * e, d, b.hi), shoe(b, side * a, d, b.hi)];
    if (room === BATTLECRUISER) {
      for (const t of [.32, .395, .47, .545, .62, .695, .77, .845, .92]) {
        const q = ledge(t, t + .04, b.deep * .8, b.hi + .25);
        face(m, q, DARK);
        strip(m, q, .1, .9, .11, .76, 0xff504f, .012);
        strip(m, q, .16, .84, .17, .31, 0xffa16b, .02);
      }
    } else if (room === CARRIER) {
      for (let i = 0; i < 3; i++) {
        const a = .34 + i * .19, e = a + .19;
        const q = ledge(a, e, b.deep, b.hi + .89);
        face(m, q, PLUM_DK);
        strip(m, q, 0, 1, 0, .06, GILT);
        strip(m, q, 0, 1, .92, 1, CHROME);
        for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
          const u = .09 + col * .29, v = .22 + row * .22;
          const color = [0x82e5c3, 0xf7ce72, 0x529fbe][(row + Number((i + col) % 5 === 0)) % 3];
          strip(m, q, u, u + .20, v, v + .12, color, .014);
        }
        if (i === 2) {
          labels.push({ at: onQuad(q, .12, 2.3, .012), text: side < 0 ? 'LAUNCH' : 'RECOVER' });
        }
      }
    } else {
      const crown = { ...b, front: b.front + 1.25, w: b.w * 1.08, hi: b.hi + 1.18, deep: .82, gap: 4 };
      for (let i = 0; i < 4; i++) {
        const a = .34 + i * .165, e = a + .165;
        const P = (t: number, d: number, h: number): Vec => shoe(crown, side * t, d, h);
        const q = [P(a, 0, crown.hi), P(e, 0, crown.hi), P(e, 0, b.hi), P(a, 0, b.hi)];
        face(m, q, WINE);
        strip(m, q, 0, 1, 0, .12, GILT);
        strip(m, q, .09, .91, .29, .4, 0x68b9b2);
        face(m, [P(a, .82, crown.hi), P(e, .82, crown.hi), q[1], q[0]], CREAM);
      }

      // A hard enamel pennant below the window shoulder, with a fan of stamped brass rays.
      const P = (u: number, h: number): Vec => shoe(b, side * (.63 + u), .14, b.hi + h);
      const q = [P(-.085, 2.35), P(.085, 2.35), P(.085, 1.38), P(-.085, 1.38)];
      face(m, q, WINE);
      face(m, [q[3], q[2], P(0, .86)], BURGUNDY);
      strip(m, q, 0, 1, .04, .12, GILT);
      strip(m, q, 0, 1, .84, .91, GOLD);
      for (const u of [-.049, 0, .049]) face(m, [P(u - .013, 1.68), P(u + .013, 1.68), P(0, 1.39)], GOLD);
      labels.push({ at: P(0, 1.94), text: side < 0 ? 'ROYAL' : 'FLEET' });
    }
  }
  return labels;
}

function capitalRoom(m: Model, room: Room): { at: Vec; text: string }[] {
  canopy(m, room);
  band(m, room.upper, true, room.floor, true);
  band(m, room.lower, false, room.lower.hi - 1.08, true);
  capitalDeck(m, room);
  for (const side of [-1, 1]) for (const [x, f, turn] of room.stations) station(m, room, side * x, f, turn);
  if (room === BATTLECRUISER) station(m, room, -2.5, 9, .95, true);
  const placards = upperFittings(m, room);
  // Draw the near metalwork first so it can mask pixels behind it.
  m.sort((a, b) => a.center[2] - b.center[2]);
  return placards;
}

// ---- the helm ------------------------------------------------------------------------------------------------------

const instrument = (kind: Instrument['kind'], w: number, h: number, x: number, y: number): Instrument =>
  ({ kind, w, h, x: px(x), y: py(y) });
/** The two towers' readouts: the annunciator and ARM / SPC on the port tower, NAV and the speed strip on the starboard. */
const TOWER_U = 98;
const INSTRUMENTS = [
  instrument('ann', 50, 15, -TOWER_U, 133),
  instrument('arm', 40, 15, -TOWER_U, 155),
  instrument('nav', 30, 30, TOWER_U, 143),
  instrument('strip', 52, 5, TOWER_U, 172),
];
const STICK: Vec = [1.33, -.88, 1.31], THROTTLE: Vec = [-1.33, -.89, 1.31];

/** The near screens' toed-in plane on each side, the towers rising from it. */
const screenPlane = (side: number): Plane => {
  const x = side * 1.12;
  return plane([x, -.84, 1.88], [x + 1, -.84, 1.88 + side * .31], [x, -1.84, 1.43]);
};

function screens(m: Model): Vec[] {
  const lights: Vec[] = [];
  for (const side of [-1, 1] as const) {
    const pivot = side > 0 ? STICK : THROTTLE;
    // The chair's arm under the hand: burgundy leather, a chrome rail and a gilt end cap.
    block(m, pivot[0], pivot[1] - .12, pivot[2] - .21, .127, .10, .34, BURGUNDY, CHROME);
    block(m, pivot[0], pivot[1] - .21, pivot[2] - .21, .14, .03, .34, CHROME_DK, GILT);
    block(m, pivot[0], pivot[1] - .14, pivot[2] + .15, .132, .09, .03, GOLD, GILT);
    const P = screenPlane(side);
    // A chamfered glass in a stepped deco bezel: chrome, then gilt, then plum down to the glass.
    const outline = (pad: number, lift: number): Vec[] =>
      [[56 - pad, 188 - pad], [146 + pad, 190 - pad], [156 + pad, 198 - pad], [160 + pad, 244 + pad],
        [152 + pad, 250 + pad], [54 - pad, 247 + pad], [46 - pad, 240 + pad], [48 - pad, 196 - pad]]
        .map(([u, v]) => onPlane(P, px(side * u), py(v), lift));
    const glass = outline(0, 0), inner = outline(2, .012), mid = outline(4, .03), shell = outline(7, .012);
    join(m, outline(7, -.15), shell, [CHROME, CHROME_HI, CHROME, CHROME_DK, CHROME_DK, CHROME, CHROME_HI, CHROME]);
    join(m, shell, mid, [CHROME_HI, CHROME, CHROME, CHROME_DK, CHROME_DK, CHROME_DK, CHROME, CHROME_HI]);
    join(m, mid, inner, [GILT, GOLD, GOLD, BRONZE, BRONZE, BRONZE, GOLD, GILT]);
    join(m, inner, glass, [DARK, PLUM, PLUM, PLUM_DK, PLUM_DK, PLUM_DK, PLUM, DARK]);
    face(m, glass, DARK, 0, 0, side > 0 ? 1 : 0);
    block(m, side * 1.11, -1.58, 1.86, .19, .21, .23, WINE, GOLD);
    lights.push([side * 1.12, -.84, 1.88]);
    tower(m, side, P);
  }
  return lights;
}

/** A slim stepped tower over a screen, on its plane, crowned by a gilt ziggurat with a sunburst. */
function tower(m: Model, side: number, P: Plane): void {
  const u0 = TOWER_U - 34, u1 = TOWER_U + 34;
  const r = (a: number, b: number, v0: number, v1: number, lift: number): Vec[] => {
    const q = rect(P, px(side * a), py(v0), px(side * b), py(v1), lift);
    return side > 0 ? q : [q[1], q[0], q[3], q[2]];
  };
  slab(m, r(u0, u1, 117, 183, 0), r(u0, u1, 117, 183, -.2), WINE, material, false);
  const front = r(u0, u1, 117, 183, 0);
  // Chrome speed lines down its outboard edge, a gilt seam inboard.
  for (const u of [.04, .08]) strip(m, front, side > 0 ? 1 - u - .015 : u, side > 0 ? 1 - u : u + .015, .05, .97, CHROME_HI, .006);
  strip(m, front, side > 0 ? .02 : .965, side > 0 ? .035 : .98, .05, .97, GOLD, .006);
  // The crown: three receding steps, the middle one gilt, and a sunburst fan of gilt and bronze over the top step.
  const tiers = [[u0 + 3, u1 - 3, 108, 117], [u0 + 11, u1 - 11, 100, 108], [u0 + 19, u1 - 19, 93, 100]];
  tiers.forEach(([a, b, v0, v1], i) => {
    slab(m, r(a, b, v0, v1, .02 * (i + 1)), r(a, b, v0, v1, -.18), i % 2 ? GOLD : WINE, material);
  });
  const n = 9, R = 17, at = (a: number, rad: number): Vec =>
    onPlane(P, px(side * (TOWER_U + Math.cos(a) * rad)), py(93 - Math.sin(a) * rad), .07);
  for (let k = 0; k < n; k++) {
    const a0 = Math.PI * k / n, a1 = Math.PI * (k + 1) / n;
    face(m, [at(a0, 3), at(a0, R), at(a1, R), at(a1, 3)], [GILT, GOLD, BRONZE][k % 3]);
  }
  face(m, Array.from({ length: 7 }, (_, i) => at(Math.PI * i / 6, 3.5)).map(p => [p[0], p[1], p[2] - .004] as Vec), GILT);
}

function helmInstruments(m: Model) {
  const planes = [screenPlane(-1), screenPlane(-1), screenPlane(1), screenPlane(1)];
  INSTRUMENTS.forEach((ins, i) =>
    instrumentWindow(m, planes[i], ins, FIRST_INSTRUMENT + i, material, i === 3 ? 1 : 2));
  const { x, y } = INSTRUMENTS[1];
  const jewels = ([['PWR', S_PWR], ['ENG', S_ENG], ['JAM', S_JAM]] as const).map(([label, sig], i) => {
    const left = x - px(24) + i * px(22);
    const j = jewelLamp(m, planes[1], { label, sig, ink: i + 5 }, left, left + px(10), y + px(17), material);
    return { ...j, inkColor: hex(0xf2dbb0), bevel: hex(SEAM) };
  });

  // The chronometer: a twelve-sided binnacle low in the middle, gilt hour ticks round its glass, on a fluted column.
  const radar: Vec = [0, -1.27, 2.3];
  const n = 12, tilt = .4;
  const ringAt = (r: number, d: number): Vec[] => Array.from({ length: n }, (_, i) => {
    const a = (i + .5) * Math.PI * 2 / n, y = r * Math.cos(a);
    return [radar[0] + r * Math.sin(a), radar[1] + y, radar[2] + tilt * y + d];
  });
  const R = 19.5 / F * radar[2];
  const outer = ringAt(R * 1.34, .1), rim = ringAt(R * 1.26, -.02), bevel = ringAt(R * 1.15, -.03), glass = ringAt(R * 1.09, .002);
  join(m, outer, rim, [GOLD, GILT, GOLD, BRONZE, BRONZE, BRONZE]);
  join(m, rim, bevel, [GILT, GOLD, BRONZE, BRONZE, GOLD, GILT]);
  join(m, bevel, glass, [DARK]);
  face(m, glass, DARK, 0, 0, 2);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, major = i % 3 === 0, w = major ? .012 : .007;
    const ux = Math.sin(a), uy = Math.cos(a);
    const pt = (r: number, s: number): Vec => {
      const dx = ux * r - uy * s, dy = uy * r + ux * s;
      return [radar[0] + dx, radar[1] + dy, radar[2] + tilt * dy - .035];
    };
    face(m, [pt(R * 1.16, -w), pt(R * 1.16, w), pt(R * 1.25, w), pt(R * 1.25, -w)], major ? CHROME_HI : GILT);
  }
  // The column under it, fluted chrome, down to the dais.
  const col = (y: number, z: number): Vec[] => [[-.09, y, z - .03], [.09, y, z - .03], [.09, y, z + .1], [-.09, y, z + .1]];
  const from = m.length;
  join(m, col(radar[1] - R * 1.3, radar[2] - R * .5), col(-2.6, 2.0), [CHROME, CHROME_HI, CHROME, CHROME_DK]);
  solid(m, from, [0, -1.9, 2.2]);
  // Four status jewels on a gilt bar under the dial.
  const lampLights: Vec[] = [];
  for (let i = 0; i < 4; i++) {
    const p: Vec = [(i - 1.5) * .085, radar[1] - R * 1.38, radar[2] - R * .55];
    lampLights.push(p);
    block(m, ...p, .03, .022, .016, DARK, GOLD, i + 1);
  }
  return { jewels, radarLight: radar, lampLights };
}

// ---- the gunsight ---------------------------------------------------------------------------------------------------

const sight = (x: number, y: number): Vec => [x, y, 7.85 + y * .10];
/** A sunrise lunette: a flat foot, upright sides, a half-round top. */
const COMBINER = [sight(-1.12, 1.02), sight(1.12, 1.02), sight(1.27, 1.2), sight(1.27, 2.62),
  ...[25, 55, 90, 125, 155].map(a => sight(1.27 * Math.cos(a * Math.PI / 180), 2.62 + .84 * Math.sin(a * Math.PI / 180))),
  sight(-1.27, 2.62), sight(-1.27, 1.2)];
const PROJECTOR: Vec = [0, -.74, 8.18];

function helmSight(m: Model): void {
  combinerFrame(m, COMBINER, (x, y) => {
    const z = 7.85 / (1 - y * .10);
    return sight(x * z, y * z);
  }, GOLD, BRONZE);
  for (const side of [-1, 1]) chrome(m, [side * .7, -.72, 8.3], sight(side * .98, 1.02), .03, .045, GOLD);
  // The projector: a stepped plinth.
  block(m, 0, -.84, 8.42, .89, .13, .23, WINE, GOLD);
  block(m, 0, -.66, 8.5, .55, .05, .16, GOLD, GILT);
}

// ---- her bow -------------------------------------------------------------------------------------------------------

/** The coarse nose the fine one replaces, in hull texels from the pivot. */
const BOW_CUT = [-8, 19, -7, 8, 44, 4] as const;
/** The stock 84-texel hull's forward stations: nose texel, half beam, deck and chine heights, from the pivot. */
const BOW_STATIONS = [
  [19, 7.0, -.3, -4.2], [25, 6.7, -.4, -4.3], [30, 6.4, -1.0, -4.4], [33, 6.2, -1.4, -4.4],
  [36.5, 5.8, -1.6, -4.0], [39, 5.0, -2.1, -3.8], [41.2, 3.9, -2.5, -3.9], [42.6, 1.6, -2.9, -3.9],
] as const;
/** Her forward promenade: a glazed tier on the deck, its front rounded (nose texel, half width). */
const TIER = [[19, 3.6], [27.2, 3.6], [28.6, 2.9], [29.5, 1.6]] as const, TIER_TOP = 1.5;
const CREAM_H = 0xf0e2c0, CREAM_SH = 0xd8c7a2, GOLD_H = 0xd6a248, GILT_H = 0xffdf8e, RED_H = 0x912c4a, PLUM_H = 0x4f3446;

function fineBow(): Model {
  const m: Model = [];
  // The teardrop's round prow (tools/models/ships/v2/dreyne.py): a cream deck under a glazed promenade tier, burgundy
  // flanks under a gold speed line, a burgundy collar and a gilt bulb at the nose.
  const s = 150 / 84, y0 = 27 / s, z0 = 7.026 / s;
  const T = (x: number, y: number, z: number): Vec => H(x * s, (y - y0) * s, (z - z0) * s);
  // (A facet twists a little between unlike stations; drawn whole, it is lit by its first corner's plane.)
  const quad = (q: Vec[], color: number): void => face(m, q, color);
  const prof = [[0, 0], [.4, .03], [.66, .12], [.86, .4], [1, .75], [.92, 1]];
  const section = ([y, w, top, chine]: typeof BOW_STATIONS[number], side: number): Vec[] =>
    prof.map(([u, k]) => T(side * u * w, y, top + (chine - top) * k));
  for (const side of [-1, 1]) for (let i = 1; i < BOW_STATIONS.length; i++) {
    const a = section(BOW_STATIONS[i - 1], side), b = section(BOW_STATIONS[i], side), y = BOW_STATIONS[i][0];
    const collar = y > 36 && y <= 39, prow = y > 39;
    // (Only the deck and shoulders: the flanks under them face away from the bridge, and the tier covers the deck's
    // middle aft of its front.)
    for (let k = i <= 2 ? 1 : 0; k < 3; k++) {
      const q = [a[k], a[k + 1], b[k + 1], b[k]];
      quad(q, prow ? (k < 2 ? GILT_H : GOLD_H) : collar ? (k < 3 ? RED_H : PLUM_H)
        : k < 2 ? CREAM_H : k === 2 ? CREAM_SH : k === 3 ? RED_H : PLUM_H);
      if (k === 0 && y > 30) strip(m, q, 0, .1, 0, 1, prow ? 0xfff2d6 : GOLD_H, .06);
      if (k === 2 && !prow) { strip(m, q, 0, 1, .55, .72, GILT_H, .06); strip(m, q, 0, 1, .72, 1, RED_H, .06); }
      if (!prow && !collar && k < 3 && (i === 3 || i === 4)) strip(m, q, 0, 1, 0, .08, 0x5e4438, .06);
    }
  }
  // The promenade: a cream roof with a gilt rail, glass all round under it, a burgundy band at its foot.
  const base = (y: number): number => y < 26 ? -.35 : -.6;
  for (const side of [-1, 1]) for (let i = 1; i < TIER.length; i++) {
    const [ya, wa] = TIER[i - 1], [yb, wb] = TIER[i];
    const roofIn = [T(0, ya, TIER_TOP), T(side * wa, ya, TIER_TOP), T(side * wb, yb, TIER_TOP), T(0, yb, TIER_TOP)];
    quad(roofIn, i === 1 ? CREAM_H : GOLD_H);
    strip(m, roofIn, 0, .05, 0, 1, GILT_H, .05);
    strip(m, roofIn, .88, 1, 0, 1, GILT_H, .05);
    if (i === 1) {
      // Gold speed lines down the roof, plating seams across it, a row of skylights.
      for (const u of [.24, .33]) strip(m, roofIn, u, u + .04, 0, 1, GOLD_H, .05);
      for (const v of [.25, .5, .75]) { strip(m, roofIn, .05, .88, v, v + .012, 0x5e4438, .05); strip(m, roofIn, .05, .88, v + .012, v + .022, 0xfff2d6, .05); }
      for (let v = .06; v < .95; v += .125) strip(m, roofIn, .55, .72, v, v + .07, 0x2f6f7a, .05);
    }
    const wall = [T(side * wa, ya, TIER_TOP), T(side * wb, yb, TIER_TOP), T(side * wb, yb, base(yb)), T(side * wa, ya, base(ya))];
    quad(wall, CREAM_SH);
    strip(m, wall, 0, 1, .16, .62, 0x59c5cb, .05);
    strip(m, wall, 0, 1, .74, 1, RED_H, .05);
    if (i === 1) for (let u = .1; u < 1; u += .14) strip(m, wall, u, u + .025, .16, .62, PLUM_H, .06);
  }
  const [yf, wf] = TIER[TIER.length - 1];
  const front = [T(-wf, yf, TIER_TOP), T(wf, yf, TIER_TOP), T(wf, yf, base(yf)), T(-wf, yf, base(yf))];
  quad(front, CREAM_SH);
  strip(m, front, 0, 1, .16, .62, 0x59c5cb, .05);
  strip(m, front, 0, 1, .74, 1, RED_H, .05);
  return m;
}

function dreyneBridge(room?: Room): CockpitDesign {
  return {
    style: DREYNE_STYLE,
    pictureSize: [78, 40],
    headReach: 1.35,
    bowCut: BOW_CUT,
    build() {
      const cabin: Model = [];
      const roomPlacards = room ? capitalRoom(cabin, room) : [];
      if (!room) {
        canopy(cabin);
        band(cabin, FAR, true);
        band(cabin, NEAR, false);
        deck(cabin);
        for (const side of [-1, 1]) crewChair(cabin, side);
      }
      const screenLights = screens(cabin);
      const { jewels, radarLight, lampLights } = helmInstruments(cabin);
      helmSight(cabin);
      const near = room?.lower ?? NEAR, lip = near.hi - .5;
      const nearMid = plane(shoe(near, -.1, 0, lip), shoe(near, .1, 0, lip), shoe(near, 0, 0, room?.floor ?? DECK_LOW));
      const placards = [
        { at: onPlane(nearMid, 0, py(178), .012), text: 'DREYNE' }, ...roomPlacards,
      ].map(p => ({ ...p, ink: hex(0xf2d998), bevel: hex(0x23101b) }));
      return {
        cabin, instruments: INSTRUMENTS, controls: buildControls(STICK, THROTTLE, dreyneHardware),
        combiner: COMBINER, projector: PROJECTOR, placards, jewels,
        screenLights: [...screenLights, radarLight], lampLights,
        statusLamps: [
          [hex(0x4b2a3c), hex(0x7ef0dc)], [hex(0x563c28), hex(0xffdc84)],
          [hex(0x582632), hex(0xff6a58)], [hex(0x4c4254), hex(0xf6e4b8)],
        ],
        displayOff: hex(DARK),
        radar: { diameter: 39, ground: hex(0x1e0e1e), grid: hex(0x8e6b48), mark: hex(0xf5df9e), glass: hex(0x160c16) },
        light: { shade: shadeTable(dreyneShade), spill: hex(0xf2dec0), sunRim: hex(0xffebb8) },
        bow: fineBow(), bowNear: 13,
      };
    },
  };
}

export const dreyneDestroyer = dreyneBridge();
export const dreyneCruiser = dreyneBridge(CRUISER);
export const dreyneBattlecruiser = dreyneBridge(BATTLECRUISER);
export const dreyneCarrier = dreyneBridge(CARRIER);
export const dreyneDreadnought = dreyneBridge(DREADNOUGHT);
