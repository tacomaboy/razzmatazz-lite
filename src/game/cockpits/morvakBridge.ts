import { hex } from '../../render/color';
import type { Vec } from '../../render/mesh';
import type { Style } from '../../ui/cockpit/kit';
import { horizon } from '../../ui/cockpit/design';
import { S_ENG, S_JAM, S_PWR } from '../../ui/cockpit/sig';
import { C_DESTROYER } from '../races';
import { at, block, bowTransform, buildControls, combinerFrame, face, FIRST_INSTRUMENT, F_REF, instrumentWindow,
  jewelLamp, join, onPlane, onQuad, pane, plane, rect, rib, shadeTable, slab, solid, strip, stud, vent,
  type CockpitDesign, type Instrument, type InstrumentMetal, type Model, type Plane } from './kit';

/*
 * The Morvak destroyer's bridge (race 6, class 5): seated in the captain's chair, as the Helios bridge
 * (cockpits/heliosBridge.ts) is, but built from salvage. Nothing in the room matches anything else: the
 * canopy's port ribs are heavy riveted iron, its starboard ones slimmer gunmetal; every wing bay has its
 * transom at its own height and one sits crooked; the starboard wing was plated over with hull plate and a
 * porthole cut in it; a brace is welded across the port wing. The consoles are separate boxes of whatever
 * was to hand, each at its own height and depth, rust beside oxidised teal beside gunmetal. The scope stands
 * to starboard on a welded pole (cockpit/design.ts scopeRight), the NAV hangs from the roof on chains, and
 * the two crew chairs were never a pair.
 */

const SOOT = 0x16100c, IRON = 0x2a201b, GUNMETAL = 0x3b323a;
const RUST_DARK = 0x543020, RUST = 0x6e4228, OXIDE = 0x983f37;
const COPPER = 0xc86832, ORANGE = 0xe0743a, BRASS = 0xd89c44;
const STEEL = 0xa89682, PATCH = 0xc8bfa6, PLATE = 0x6c5e52;
const TEAL_DARK = 0x20524b, TEAL_MID = 0x2e7e72, TEAL = 0x42bdac, TEAL_HI = 0x88decb;
const HAZ_YEL = 0xe4b034, HAZ_BLK = 0x1c1612;
const CRT_DARK = 0x120a04, MONO_DARK = 0x061008;
const TINT_TEAL = 0x4f9c8e, TINT_SMOKE = 0x8c7650;

/** The Morvak seats' screen style (cockpits/morvak.ts). */
const MORVAK_STYLE: Style = {
  ramp: [0x281c12, 0x46301e, 0x664628, 0x886640],
  trim: ORANGE, glow: 0xffb040, screen: CRT_DARK, motif: 'patch', head: 'hood',
};

type Metal = InstrumentMetal & { ivory: number; bevel: number; seam: number };
const CRATE: Metal = { panel: RUST, iron: IRON, bronze: RUST_DARK, gold: COPPER, gilt: BRASS, ivory: STEEL,
  bevel: PATCH, seam: SOOT, dark: CRT_DARK };
const MONO: Metal = { panel: TEAL_MID, iron: GUNMETAL, bronze: TEAL_DARK, gold: ORANGE, gilt: TEAL_HI, ivory: TEAL_HI,
  bevel: PATCH, seam: SOOT, dark: MONO_DARK };

const DECK_LOW = -4.05, DECK_HIGH = -2.20;
const F = 270 / (2 * Math.tan(36 * Math.PI / 180));
const TIP = Math.atan((.5 - horizon(C_DESTROYER)) * 270 / F);
const H = bowTransform(TIP);
/** The 3D point `z` ahead that the rest eye sees at pixel (x, y) of the 480 x 270 view. */
const toward = (x: number, y: number, z: number): Vec => [(x - 240) / F * z, (135 - y) / F * z, z];

/** A salvage girder: iron, its pilot-facing edge striped. */
const bar = (m: Model, a: Vec, b: Vec, w: number, d: number, c = IRON, stripe = COPPER): void =>
  rib(m, a, b, w, d, c, stripe, [STEEL, RUST_DARK, SOOT], RUST_DARK);

/** Yellow and black caution stripes across a four-cornered plate. */
function hazard(m: Model, q: readonly Vec[], bands: number, lift = .007): void {
  strip(m, q, 0, 1, 0, 1, HAZ_BLK, lift * .7);
  for (let i = 0; i < bands; i++) strip(m, q, i / bands, (i + .5) / bands, .08, .92, HAZ_YEL, lift);
}

/** A pale patch welded over a plate, a copper rivet at each corner. */
function weldPatch(m: Model, q: readonly Vec[], u0: number, u1: number, v0: number, v1: number, color = PATCH): void {
  strip(m, q, u0, u1, v0, v1, color, .008);
  for (const [u, v] of [[u0 + .03, v0 + .1], [u1 - .03, v0 + .1], [u0 + .03, v1 - .1], [u1 - .03, v1 - .1]])
    stud(m, q, u, v, .02, COPPER);
}

// ---- the canopy -------------------------------------------------------------------------------------------------

/** Where the glass meets the coaming, port to starboard (across, ahead, up): the port wing sits lower, crooked. */
const FEET = [[-15.5, 3.3, -4.72], [-10.7, 7.5, -4.56], [-6.2, 10.4, -4.42], [.4, 10.9, -4.36], [6.8, 10.3, -4.30],
  [10.3, 7.8, -4.20], [15.2, 4.5, -4.08]];
/** The overhead bow the glass rakes back to, a little to starboard of the spine. */
const BROW: Vec[] = [[-9.4, .70, 2.95], [-2.86, 3.20, 3.62], [-1.36, 3.98, 4.08], [.20, 4.40, 4.30], [1.66, 4.12, 4.20],
  [2.78, 3.52, 3.82], [8.8, 1.20, 3.28]];
/** Each wing bay's transom (how far up from the coaming at its port and starboard edges): no two match, one crooked. */
const TRANSOM = [[.36, .44], [.58, .47], [0, 0], [0, 0], [.50, .50], [.40, .40]];

function canopy(m: Model): void {
  const sill = FEET.map(([x, z, y]) => H(x, z, y));
  const roof = BROW.map(([x, y, z]): Vec => [x, y + .40, z - 1.30]);
  for (let i = 1; i < FEET.length; i++) {
    const a = sill[i - 1], b = sill[i], c = BROW[i], d = BROW[i - 1];
    const [t0, t1] = TRANSOM[i - 1], tint = i < 3 ? TINT_SMOKE : TINT_TEAL;
    if (i === 5) plated(m, a, b, c, d, t0, tint);
    else if (t0) {
      const p = at(a, d, t0), q = at(b, c, t1);
      pane(m, [a, b, q], tint, .05); pane(m, [a, q, p], tint, .05);
      pane(m, [p, q, c], tint, .035); pane(m, [p, c, d], tint, .035);
      bar(m, p, q, i < 3 ? .07 : .055, .07, i < 3 ? IRON : GUNMETAL, i < 3 ? COPPER : ORANGE);
      // Weld beads where the mismatched transom meets the rib.
      for (const e of [p, q]) block(m, e[0], e[1], e[2] + .02, .075, .075, .06, RUST, COPPER);
    } else {
      pane(m, [a, b, c], TINT_TEAL, .025); pane(m, [a, c, d], TINT_TEAL, .025);
    }
    // The coaming: a riveted sill girder, and the plating under it down to the deck.
    bar(m, a, b, .085, .10, i < 4 ? RUST_DARK : TEAL_DARK, i < 4 ? COPPER : ORANGE);
    const skirt = [a, b, H(FEET[i][0], FEET[i][1], DECK_LOW - .55), H(FEET[i - 1][0], FEET[i - 1][1], DECK_LOW - .55)];
    face(m, skirt, i < 4 ? RUST : TEAL_DARK);
    strip(m, skirt, 0, 1, .03, .12, i % 2 ? HAZ_YEL : COPPER);
    // The brow: a riveted iron girder, the roof plating behind it.
    bar(m, d, c, .10, .14, IRON, HAZ_YEL);
    const top = [d, c, roof[i], roof[i - 1]];
    face(m, top, i % 2 ? IRON : GUNMETAL);
    for (const u of [.2, .5, .8]) stud(m, top, u, .2, .045, BRASS);
  }
  // The ribs rake from the coaming out wide and forward up to the brow over the head. Port: heavy riveted iron
  // with weld collars; starboard: slimmer gunmetal.
  for (const i of [1, 2, 4, 5]) {
    const port = i < 3, w = port ? .095 : .07;
    bar(m, sill[i], BROW[i], w, port ? .11 : .085, port ? IRON : GUNMETAL, port ? COPPER : ORANGE);
    if (port) for (const t of [.25, .62]) {
      const [x, y, z] = at(sill[i], BROW[i], t);
      block(m, x, y, z + .03, .12, .1, .09, RUST, COPPER);
    }
  }
  // A brace welded across the port wing, a weld collar at each end.
  const a = at(sill[0], BROW[0], .12), b = at(sill[1], BROW[1], .30);
  bar(m, a, b, .05, .05, RUST, PATCH);
  for (const e of [a, b]) block(m, e[0], e[1], e[2] + .02, .08, .08, .07, IRON, COPPER);
}

/** The starboard wing: glass up to a heavy transom, hull plate welded over the rest with a porthole cut in it. */
function plated(m: Model, a: Vec, b: Vec, c: Vec, d: Vec, t: number, tint: number): void {
  const p = at(a, d, t), q = at(b, c, t);
  pane(m, [a, b, q], tint, .05); pane(m, [a, q, p], tint, .05);
  bar(m, p, q, .08, .08, GUNMETAL, HAZ_YEL);
  const up = [p, q, c, d];
  for (const u of [.12, .3, .5, .7, .88]) stud(m, up, u, .05, .05, BRASS);
  // The plate round the porthole: sixteen pieces from the bay's edges in to the round hole.
  const N = 16, cu = .5, cv = .45, ru = .25, rv = .27;
  const ring = (k: number, r: number): Vec => {
    const ang = k * 2 * Math.PI / N, x = Math.cos(ang), y = Math.sin(ang);
    if (r >= 2) {
      const s = .5 / Math.max(Math.abs(x), Math.abs(y));
      return onQuad(up, .5 + x * s, .5 + y * s, 0);
    }
    return onQuad(up, cu + x * ru * r, cv + y * rv * r, 0);
  };
  for (let k = 0; k < N; k++) face(m, [ring(k, 2), ring(k + 1, 2), ring(k + 1, 1), ring(k, 1)], k % 4 ? TEAL_DARK : PLATE);
  pane(m, Array.from({ length: N }, (_, k) => ring(k, 1)), TINT_TEAL, .04);
  for (let k = 0; k < N; k++) {
    rib(m, ring(k, 1), ring(k + 1, 1), .045, .06, COPPER, 0, [BRASS, RUST_DARK, COPPER], BRASS);
    if (k % 2 === 0) { const [x, y, z] = ring(k, 1.22); block(m, x, y, z - .02, .04, .04, .03, BRASS, COPPER); }
  }
}

// ---- the consoles -------------------------------------------------------------------------------------------------

/** The colours each console box was salvaged in, top and riser. */
const BOXES = [[RUST, RUST_DARK], [TEAL_MID, TEAL_DARK], [GUNMETAL, IRON], [OXIDE, RUST_DARK], [PLATE, GUNMETAL],
  [TEAL_DARK, IRON]] as const;

/**
 * A ring of separate console boxes round the room, every box its own height, depth and metal. The far tier is
 * slimmer and stands higher on an iron girder; it leaves the ship's spine clear ahead.
 */
function consoles(m: Model, far: boolean): void {
  const bays = far ? 12 : 8, width = far ? 11.6 : 7.1;
  const front = far ? 10.0 : 6.3, sweep = far ? 4.4 : 2.8;
  const point = (t: number, z: number, h: number): Vec =>
    H(t * width, front - t * t * sweep + z, h + (far ? .04 : .25) * Math.abs(t));
  for (let i = 0; i < bays; i++) {
    if (far && (i === 5 || i === 6)) continue;
    // Each box: a gap either side, its own lift and setback.
    const t0 = i * 2 / bays - 1 + .018, t1 = (i + 1) * 2 / bays - 1 - .018;
    const mid = !far && (i === 3 || i === 4);
    const lift = mid ? -.16 : (((i * 7 + 3) % 5) - 2) * (far ? .07 : .06), back = (((i * 5 + 1) % 3) - 1) * .14;
    const high = (far ? -2.08 : -3.10) + lift, low = high - (far ? .38 : .50);
    const [top, side] = BOXES[(i * 5 + (far ? 2 : 0)) % BOXES.length];
    const a = point(t0, .62 + back, high), b = point(t1, .62 + back, high);
    const c = point(t1, back, low), d = point(t0, back, low);
    const desk = [a, b, c, d], base = far ? -4.38 : DECK_LOW;
    const riser = [d, c, point(t1, back + .2, base), point(t0, back + .2, base)];
    const from = m.length;
    face(m, desk, top);
    face(m, riser, side);
    // The box's back and cheeks, so a box set higher than its neighbour shows its end.
    const ba = point(t0, 1.0 + back, high), bb = point(t1, 1.0 + back, high);
    face(m, [ba, bb, b, a], IRON);
    face(m, [a, d, point(t0, back + .2, base), point(t0, 1.0 + back, base), ba], side);
    face(m, [b, bb, point(t1, 1.0 + back, base), point(t1, back + .2, base), c], side);
    solid(m, from, point((t0 + t1) / 2, .5 + back, (high + base) / 2));
    // The lip: a copper or orange edge, rivets along the riser's top.
    strip(m, desk, 0, 1, .90, 1, i % 2 ? ORANGE : COPPER);
    for (const u of [.1, .37, .63, .9]) stud(m, riser, u, .1, .03, BRASS);
    strip(m, riser, .48, .51, .2, .95, SOOT);
    const kind = (i + (far ? 1 : 0)) % 4;
    if (kind === 0) {
      // A small CRT, its picture bars green or amber.
      strip(m, desk, .12, .62, .18, .78, SOOT, .01);
      for (let k = 0; k < 3; k++) strip(m, desk, .17, .35 + k * .08, .28 + k * .17, .36 + k * .17, i % 2 ? 0x7af090 : 0xffb050, .014);
      vent(m, desk, .7, .9, .22, 3, .17, .07, SOOT, .01);
    } else if (kind === 1) {
      // A row of toggles over a caution stripe.
      for (let k = 0; k < 4; k++) {
        const [x, y, z] = onQuad(desk, .16 + k * .22, .40, .03);
        block(m, x, y, z, .05, .035, .035, IRON, COPPER, 0);
        block(m, x, y + .035, z - .02, .025, .025, .02, k % 2 ? TEAL_HI : ORANGE);
      }
      hazard(m, [onQuad(desk, .06, .64, 0), onQuad(desk, .94, .64, 0), onQuad(desk, .94, .80, 0), onQuad(desk, .06, .80, 0)], 6);
    } else if (kind === 2) {
      weldPatch(m, desk, .08, .46, .2, .76, i % 3 ? PATCH : TEAL_HI);
      vent(m, desk, .56, .92, .2, 4, .14, .06, SOOT, .01);
    } else {
      // Two round gauges (square bezels, a needle each) and a lit key.
      for (const u of [.22, .55]) {
        strip(m, desk, u - .12, u + .12, .2, .7, BRASS, .008);
        strip(m, desk, u - .09, u + .09, .26, .64, SOOT, .012);
        strip(m, desk, u - .01, u + .07, .42, .46, i % 2 ? TEAL_HI : ORANGE, .016);
      }
      strip(m, desk, .78, .9, .35, .55, 0x7af0b0, .012);
    }
  }
  if (far) {
    // A stub mast with a lamp at each end of the gap.
    for (const t of [-1 / 6, 1 / 6]) {
      const foot = point(t, .5, -2.1), head = point(t, .5, -1.3);
      bar(m, foot, head, .04, .04, STEEL, 0);
      block(m, ...head, .07, .05, .05, 0xffb050, COPPER);
    }
    // Join the two wings below the bow's line of sight.
    face(m, [point(-1 / 6, .3, -4.05), point(1 / 6, .3, -4.05), point(1 / 6, .3, -4.38), point(-1 / 6, .3, -4.38)], IRON);
  }
}

// ---- the deck, the pit and its railings ----------------------------------------------------------------------------

function deckPlate(m: Model, x0: number, x1: number, z0: number, z1: number, y: number, color: number): Vec[] {
  const q = [H(x0, z1, y), H(x1, z1, y), H(x1, z0, y), H(x0, z0, y)];
  face(m, q, color);
  return q;
}

function floor(m: Model): void {
  // Tread plate in mismatched sheets, welded where they meet.
  const lines = [-15, -5.8, -2.9, -1.14, 1.14, 3.4, 6.9, 15];
  const rows = [[1.4, 15], [4.3, 15], [6.2, 12.5], [8.2, 10], [10.6, 6.4]];
  const sheets = [IRON, GUNMETAL, RUST_DARK, PLATE, TEAL_DARK];
  for (let row = 1; row < rows.length; row++) for (let i = 1; i < lines.length; i++) {
    const p = (x: number, r: number): Vec => {
      const [z, w] = rows[r];
      return H(Math.max(-w, Math.min(w, x)), z, DECK_LOW);
    };
    const q = [p(lines[i - 1], row), p(lines[i], row), p(lines[i], row - 1), p(lines[i - 1], row - 1)];
    face(m, q, sheets[(row * 3 + i) % sheets.length]);
    strip(m, q, 0, 1, 0, .03, SOOT);
    if ((row + i) % 3 === 0) weldPatch(m, q, .2, .55, .25, .7, PLATE);
  }
  for (const side of [-1, 1]) {
    const x = side * 1.2, edge = side * 9;
    const q = deckPlate(m, Math.min(x, edge), Math.max(x, edge), .12, 2.7, DECK_HIGH, GUNMETAL);
    // The upper deck's edge: caution-striped over the drop.
    hazard(m, [onQuad(q, 0, .0, 0), onQuad(q, 1, 0, 0), onQuad(q, 1, .05, 0), onQuad(q, 0, .05, 0)], 14, .006);
    const drop = [H(x, 2.7, DECK_HIGH), H(edge, 2.7, DECK_HIGH), H(edge, 2.7, DECK_LOW), H(x, 2.7, DECK_LOW)];
    face(m, drop, side < 0 ? RUST_DARK : TEAL_DARK);
    for (const u of [.15, .4, .65, .9]) stud(m, drop, u, .12, .04, BRASS);
    // Pipe railings: hazard posts, a copper handrail and a steel mid rail, a brass knob on each post.
    const rail = side < 0 ? [[1.26, 1.55], [1.30, 2.66], [2.35, 2.90], [3.45, 2.62]] : [[1.26, 1.70], [1.24, 2.62], [2.6, 2.74], [3.3, 2.38]];
    const posts = rail.map(([x, z]) => H(side * x, z, DECK_HIGH + .62));
    const mids = rail.map(([x, z]) => H(side * x, z, DECK_HIGH + .30));
    posts.forEach((p, i) => {
      const foot = H(side * rail[i][0], rail[i][1], DECK_HIGH);
      bar(m, p, foot, .042, .05, HAZ_YEL, HAZ_BLK);
      block(m, p[0], p[1] + .04, p[2], .055, .045, .05, BRASS, COPPER);
      if (i) {
        bar(m, posts[i - 1], p, .036, .044, COPPER, BRASS);
        bar(m, mids[i - 1], mids[i], .024, .03, STEEL, 0);
      }
    });
  }
  const landing = deckPlate(m, -1.2, 1.2, .12, 1.72, DECK_HIGH, IRON);
  weldPatch(m, landing, .1, .45, .2, .7, PLATE);
  // Four steps down to the pit: grating treads, caution-striped noses, I-beam stringers either side.
  const steps = 4, run = .94, rise = (DECK_HIGH - DECK_LOW) / steps;
  for (let i = 0; i < steps; i++) {
    const z = 1.72 + i * run, y = DECK_HIGH - i * rise, nose = z + run;
    const q = deckPlate(m, -1.2, 1.2, z, nose, y, GUNMETAL);
    face(m, [q[0], q[1], H(1.2, nose, y - rise), H(-1.2, nose, y - rise)], i % 2 ? RUST_DARK : IRON);
    hazard(m, [onQuad(q, 0, 0, 0), onQuad(q, 1, 0, 0), onQuad(q, 1, .2, 0), onQuad(q, 0, .2, 0)], 8, .008);
    vent(m, q, .15, .85, .4, 2, .25, .08, SOOT, .008);
  }
  for (const side of [-1, 1]) {
    const top = H(side * 1.28, 1.72, DECK_HIGH + .05), foot = H(side * 1.28, 1.72 + steps * run, DECK_LOW + .05);
    bar(m, top, foot, .05, .09, side < 0 ? RUST_DARK : GUNMETAL, side < 0 ? COPPER : ORANGE);
  }
}

// ---- the crew stations: two chairs that were never a pair ---------------------------------------------------------

function crewChair(m: Model, side: number): void {
  const port = side < 0;
  const cx = port ? 4.75 : 4.30, cz = port ? 4.95 : 4.15, turn = port ? .50 : .36;
  const ca = Math.cos(turn), sa = Math.sin(turn);
  const P = (x: number, z: number, y: number): Vec =>
    H(side * (cx + x * ca - z * sa), cz + z * ca + x * sa, DECK_LOW + y * 1.48);
  const box = (w: number, z0: number, z1: number, y0: number, y1: number, color: number, edge = IRON): void => {
    const run = (y: number): Vec[] => [P(-w, z0, y), P(w, z0, y), P(w, z1, y), P(-w, z1, y)];
    const a = run(y1), b = run(y0), from = m.length;
    face(m, a, color);
    join(m, a, b, [edge, color, edge, color]);
    face(m, b, IRON);
    solid(m, from, P(0, (z0 + z1) / 2, (y0 + y1) / 2));
  };
  if (port) {
    // A bucket seat off a gunship: a caution-striped pedestal, a teal cushion, a tall back, a crooked headrest.
    box(.34, -.30, .36, .02, .10, HAZ_BLK, HAZ_YEL);
    box(.13, -.12, .18, .10, .58, STEEL, IRON);
    box(.50, -.33, .55, .56, .74, TEAL_MID, TEAL_DARK);
    box(.48, -.48, -.30, .70, 1.55, RUST, RUST_DARK);
    box(.40, -.42, -.30, .80, 1.42, TEAL_DARK, TEAL_MID);
    box(.26, -.52, -.36, 1.56, 1.78, RUST_DARK, COPPER);
    for (const x of [-.50, .50]) bar(m, P(x, -.25, 1.0), P(x, .5, .96), .05, .06, STEEL, COPPER);
  } else {
    // A low-backed bench seat on a single pole and a tripod foot, an orange cushion, a hazard band.
    for (const k of [0, 1, 2]) {
      const ang = k * 2.1 + .4;
      bar(m, P(0, 0, .30), P(Math.cos(ang) * .42, Math.sin(ang) * .42, .02), .035, .04, IRON, 0);
    }
    box(.08, -.08, .08, .02, .60, GUNMETAL, STEEL);
    box(.58, -.30, .50, .56, .72, ORANGE, COPPER);
    box(.58, -.44, -.28, .66, 1.25, GUNMETAL, IRON);
    box(.52, -.38, -.28, .78, 1.16, OXIDE, RUST_DARK);
    const band = [P(-.58, -.29, 1.25), P(.58, -.29, 1.25), P(.58, -.29, 1.15), P(-.58, -.29, 1.15)];
    hazard(m, band, 7, .01);
    bar(m, P(.58, -.2, .74), P(.58, .45, .74), .05, .06, COPPER, 0);
  }
}

// ---- the helm: arm consoles and their screens, the instruments, the scope ----------------------------------------

const instrument = (kind: Instrument['kind'], w: number, h: number, x: number, y: number): Instrument =>
  ({ kind, w, h, x: x * F_REF / F, y: (y - 135) * F_REF / F });
/** NAV hangs to port, ARM below it with the speed strip; the annunciator and the jewels to starboard under the scope. */
const INSTRUMENTS = [
  instrument('ann', 50, 15, 104, 149),
  instrument('arm', 40, 15, -98, 146),
  instrument('nav', 30, 30, -142, 92),
  instrument('strip', 52, 5, -97, 166),
];
const STICK: Vec = [1.33, -.88, 1.31], THROTTLE: Vec = [-1.33, -.89, 1.31];

/** The chair's arm consoles, each carrying a main screen toed in toward the eye: a rust crate to port, a teal monitor to starboard. */
function armConsoles(m: Model): Vec[] {
  const lights: Vec[] = [];
  for (const side of [-1, 1] as const) {
    const port = side < 0, mt = port ? CRATE : MONO;
    const pivot = side > 0 ? STICK : THROTTLE;
    block(m, pivot[0], pivot[1] - .12, pivot[2] - .21, .13, .10, .34, port ? RUST_DARK : TEAL_DARK, port ? COPPER : ORANGE);
    block(m, pivot[0], pivot[1] - .21, pivot[2] - .21, .145, .035, .34, HAZ_BLK, HAZ_YEL);
    const x = side * 1.12;
    const P = plane([x, -.84, 1.88], [x + 1, -.84, 1.88 + side * .31], [x, -1.84, 1.43]);
    // Port: a square crate with bolted corners. Starboard: a monitor with clipped corners.
    const crate = [[48, 187], [156, 187], [159, 251], [45, 251]];
    const mon = [[56, 186], [146, 186], [156, 196], [160, 242], [152, 251], [52, 251], [46, 242], [48, 194]];
    const outline = (pad: number, lift: number): Vec[] => (port ? crate : mon).map(([u, v]) => {
      const cu = 102, cv = 219, du = Math.sign(u - cu), dv = Math.sign(v - cv);
      return onPlane(P, side * (u + du * pad) * F_REF / F, (v + dv * pad - 135) * F_REF / F, lift);
    });
    const glass = outline(0, 0), rim = outline(4, .025), shell = outline(8, 0);
    join(m, shell, outline(6, -.16), port ? [RUST, IRON, RUST_DARK, IRON] : [TEAL_MID, GUNMETAL, TEAL_DARK, GUNMETAL]);
    join(m, shell, rim, port ? [PATCH, RUST, COPPER, RUST] : [TEAL_HI, TEAL_MID, ORANGE, TEAL_MID, TEAL_HI, TEAL_MID, ORANGE, TEAL_MID]);
    join(m, rim, glass, [mt.gold, mt.bronze, mt.bronze, mt.gold]);
    face(m, glass, mt.dark, 0, 0, side > 0 ? 1 : 0);
    if (port) for (const k of [0, 1, 2, 3]) {
      // Bolted corner plates.
      const [x0, y0, z0] = at(shell[k], rim[k], .4);
      block(m, x0, y0, z0 - .01, .035, .035, .02, BRASS, COPPER);
    }
    block(m, side * 1.11, -1.58, 1.86, .19, .21, .23, port ? RUST_DARK : GUNMETAL, port ? COPPER : ORANGE);
    lights.push([x, -.84, 1.88]);
  }
  return lights;
}

/** A plane facing the eye at the rest view's pixel (x, y), `z` ahead, toed in by `toe` and leaning back. */
function panel(x: number, y: number, z: number, toe: number, lean = .45): Plane {
  const p = toward(x, y, z);
  return plane(p, [p[0] + 1, p[1], p[2] + toe], [p[0], p[1] - 1, p[2] - lean]);
}

function box(m: Model, P: Plane, x: number, y: number, w: number, h: number, metal: Metal, depth = .17): Vec[] {
  const front = rect(P, x - w, y - h, x + w, y + h, 0);
  slab(m, front, rect(P, x - w, y - h, x + w, y + h, -depth), metal.panel, metal, false);
  return front;
}

function helmInstruments(m: Model) {
  const [ann, arm, nav, tape] = INSTRUMENTS;
  // NAV: a salvaged monitor hung from the roof on two chains, a little crooked.
  const navP = panel(240 - 142, 92, 4.6, -.30, .2);
  const navBox = box(m, navP, nav.x, nav.y, nav.w / 2 + 6, nav.h / 2 + 6, MONO, .3);
  strip(m, navBox, 0, 1, 0, .07, ORANGE, .01);
  for (const k of [0, 1]) {
    const top = at(navBox[k], navBox[k === 0 ? 3 : 2], .02);
    let p = top;
    for (let s = 0; s < 5; s++) {
      const q: Vec = [p[0] + (k ? .05 : -.03), p[1] + .55, p[2] - .2];
      bar(m, p, q, .022, .02, s % 2 ? STEEL : GUNMETAL, 0);
      p = q;
    }
  }
  instrumentWindow(m, navP, nav, FIRST_INSTRUMENT + 2, MONO, 2);
  // ARM and the speed strip in one rust crate standing on the port console, a caution stripe along its foot.
  const armP = panel(240 - 98, 146, 4.5, -.36);
  const crate = box(m, armP, arm.x, arm.y + 12, arm.w / 2 + 9, arm.h / 2 + 20, CRATE);
  hazard(m, [onQuad(crate, 0, .9, 0), onQuad(crate, 1, .9, 0), onQuad(crate, 1, 1, 0), onQuad(crate, 0, 1, 0)], 8, .01);
  for (const [u, v] of [[.05, .05], [.95, .05], [.05, .82], [.95, .82]]) stud(m, crate, u, v, .035, BRASS);
  instrumentWindow(m, armP, arm, FIRST_INSTRUMENT + 1, CRATE, 2);
  instrumentWindow(m, armP, tape, FIRST_INSTRUMENT + 3, CRATE, 1);
  // The annunciator and the jewels in a gunmetal box under the scope, to starboard.
  const annP = panel(240 + 104, 149, 4.4, .36);
  const annBox = box(m, annP, ann.x, ann.y + 10, ann.w / 2 + 7, ann.h / 2 + 19, MONO);
  strip(m, annBox, 0, 1, 0, .05, ORANGE, .01);
  weldPatch(m, annBox, .02, .2, .86, .99, TEAL_HI);
  instrumentWindow(m, annP, ann, FIRST_INSTRUMENT, MONO, 2);
  const jewels = ([['PWR', S_PWR], ['ENG', S_ENG], ['JAM', S_JAM]] as const).map(([label, sig], i) => {
    const left = ann.x - 24 + i * 17;
    const j = jewelLamp(m, annP, { label, sig, ink: i + 5 }, left, left + 11, ann.y + 14, MONO);
    return { ...j, inkColor: hex(PATCH), bevel: hex(SOOT) };
  });

  // The scope: a round copper-ringed CRT on a welded pole, a hood over its top, the status lamps on a cross-bar.
  const radar: Vec = toward(240 + 66, 104, 5.3);
  const dish = (r: number, d: number): Vec[] => Array.from({ length: 16 }, (_, i) => {
    const a = i * Math.PI / 8, y = r * Math.sin(a);
    return [radar[0] + r * Math.cos(a), radar[1] + y, radar[2] + .30 * y - .25 * r * Math.cos(a) + d];
  });
  const ring = dish(.70, -.03), glass = dish(.64, .004);
  join(m, dish(.82, .16), ring, [COPPER, RUST_DARK, BRASS, RUST_DARK]);
  join(m, ring, glass, [IRON]);
  face(m, glass, MONO_DARK, 0, 0, 2);
  for (let i = 0; i < 16; i += 2) { const [x, y, z] = dish(.76, -.06)[i]; block(m, x, y, z, .03, .03, .02, BRASS, COPPER); }
  // The hood: three plates over the top of the ring.
  const hood = dish(.84, -.02), lip = dish(.84, -.36);
  for (let i = 3; i < 7; i++) face(m, [hood[i], hood[i + 1], lip[i + 1], lip[i]], i % 2 ? GUNMETAL : IRON);
  const foot: Vec = [radar[0] + .15, -2.9, radar[2] + .9], neck: Vec = [radar[0], radar[1] - .80, radar[2] + .35];
  bar(m, foot, neck, .07, .07, GUNMETAL, ORANGE);
  block(m, ...at(foot, neck, .5), .1, .1, .09, RUST, COPPER);
  // The lamps sit on a bar on the pole, clear of the annunciator's box below.
  const lampLights: Vec[] = [];
  const bar0: Vec = [radar[0], radar[1] - .92, radar[2] + .2];
  block(m, ...bar0, .40, .07, .05, IRON, COPPER);
  for (let i = 0; i < 4; i++) {
    const p: Vec = [bar0[0] + (i - 1.5) * .19, bar0[1], bar0[2] - .06];
    lampLights.push(p);
    block(m, ...p, .06, .045, .03, [0x1a282c, 0x2a1c10, 0x2c1212, 0x142622][i], COPPER, i + 1);
  }
  return { jewels, radarLight: radar, lampLights };
}

// ---- the gunsight -------------------------------------------------------------------------------------------------

const sight = (x: number, y: number): Vec => [x, y, 7.85 + y * .10];
/** A salvaged pane cut down to fit, its top corners clipped off unevenly (wider to starboard), as the fighter's is. */
const COMBINER = [sight(-1.12, 1.02), sight(1.12, 1.02), sight(1.27, 1.24), sight(1.27, 3.16), sight(.96, 3.46),
  sight(-.80, 3.46), sight(-1.27, 3.00), sight(-1.27, 1.22)];
const PROJECTOR: Vec = [0, -.74, 8.18];

function helmSight(m: Model): void {
  combinerFrame(m, COMBINER, (x, y) => {
    const z = 7.85 / (1 - y * .10);
    return sight(x * z, y * z);
  }, COPPER, RUST_DARK);
  // A heavy post to port, a slim strut to starboard (never a matched pair), on a caution-striped projector box.
  bar(m, [-.80, -.71, 8.3], sight(-1.0, 1.02), .045, .05, IRON, COPPER);
  bar(m, [.70, -.71, 8.3], sight(.92, 1.02), .022, .03, STEEL, 0);
  block(m, 0, -.84, 8.42, .92, .13, .23, GUNMETAL, ORANGE);
  const front: Vec[] = [[-.92, -.72, 8.18], [.92, -.72, 8.18], [.92, -.96, 8.18], [-.92, -.96, 8.18]];
  hazard(m, front, 10, .01);
}

// ---- the bow --------------------------------------------------------------------------------------------------------

/*
 * Her bow from the bridge (public/models/morvak_destroyer.json, 84 texels to 150 units): the deck ahead ends in a
 * raised teal prow block, and two salvage claws reach on past it, the starboard one the longer. Hull texels from the
 * pivot; the eye stands 15.12 forward of it and 5.94 up.
 */
const BOW_CUT = [-15.5, 25.5, -8.5, 16.5, 43.5, .6] as const;
const S = 150 / 84, EY = 15.12, EZ = 5.935;
const hull = (x: number, y: number, z: number): Vec => H(x * S, (y - EY) * S, (z - EZ) * S);

/** A chamfered box of hull plate between two stations (x0..x1 across, y0..y1 along, its top z1 and bottom z0). */
function hullBox(m: Model, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number,
  top: number, flank: number, chamfer: number): Vec[] {
  const c = Math.min(.7, (x1 - x0) * .2);
  const ring = (y: number): Vec[] => [hull(x0, y, z0), hull(x1, y, z0), hull(x1, y, z1 - c), hull(x1 - c, y, z1),
    hull(x0 + c, y, z1), hull(x0, y, z1 - c)];
  const a = ring(y0), b = ring(y1);
  join(m, a, b, [SOOT, flank, chamfer, top, chamfer, flank]);
  face(m, b, flank);
  return [a[4], a[3], b[3], b[4]];
}

function fineBow(): Model {
  const m: Model = [];
  // The prow block: teal plate in bands with dark seams, a glowing slot across it.
  for (let k = 0; k < 4; k++) {
    const y0 = 25.6 + k * 1.6, y1 = y0 + 1.48;
    const top = hullBox(m, -5.5, 5.5, y0, y1, -1.5, .5, k % 2 ? TEAL : TEAL_MID, TEAL_DARK, TEAL_MID);
    strip(m, top, .08, .92, .3, .4, k === 1 ? 0xffc56f : TEAL_DARK, .02);
    if (k === 2) { strip(m, top, .05, .2, .2, .8, PATCH, .02); strip(m, top, .3, .7, .6, .7, HAZ_YEL, .02); }
  }
  // The claws: port short and broad, starboard long and thin, orange and oxide plate, a running light at each tip.
  const claws = [[-14.5, -4.5, 31.8, 37.0, -2.5, -.5], [7.5, 15, 25.6, 42.2, -2.5, -.5]] as const;
  for (const [x0, x1, y0, y1, z0, z1] of claws) {
    const n = 4, len = (y1 - y0) / n;
    for (let k = 0; k < n; k++) {
      const narrow = x0 > 0 ? k * .9 : 0;
      hullBox(m, x0 + narrow, x1 - narrow * .4, y0 + k * len, y0 + (k + 1) * len - .12, z0, z1,
        k % 2 ? OXIDE : ORANGE, RUST_DARK, RUST);
    }
    const tipX = x0 > 0 ? (x0 + 3.6 + x1 - 1.4) / 2 : (x0 + x1) / 2;
    const [x, y, z] = hull(tipX, y1 + .02, z1 - .6);
    block(m, x, y, z, .55, .4, .1, 0xffc56f, TEAL_DARK);
  }
  return m;
}

// ---- light --------------------------------------------------------------------------------------------------------

/** Shade toward warm umber under 1, toward warm white over it (the Morvak seats' salvageShade). */
function salvageShade(c: number, f: number): number {
  if (f === 1) return (c | 0xff000000) >>> 0;
  let r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255;
  if (f < 1) {
    r = Math.round(r * (f ** .82));
    g = Math.round(g * f);
    b = Math.round(b * (f ** 1.28));
    const s = .14 * (1 - f);
    r += (44 - r) * s;
    g += (28 - g) * s;
    b += (18 - b) * s;
  } else {
    const s = Math.min(1, (f - 1) * .82);
    r += (255 - r) * s;
    g += (238 - g) * s;
    b += (208 - b) * s;
  }
  r = Math.min(255, Math.max(0, Math.round(r)));
  g = Math.min(255, Math.max(0, Math.round(g)));
  b = Math.min(255, Math.max(0, Math.round(b)));
  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
}

export const morvakDestroyer: CockpitDesign = {
  style: MORVAK_STYLE,
  pictureSize: [78, 40],
  headReach: 1.35,
  bowCut: BOW_CUT,
  build() {
    const cabin: Model = [];
    canopy(cabin);
    consoles(cabin, true);
    consoles(cabin, false);
    floor(cabin);
    for (const side of [-1, 1]) crewChair(cabin, side);
    const screenLights = armConsoles(cabin);
    const { jewels, radarLight, lampLights } = helmInstruments(cabin);
    helmSight(cabin);
    // The ship's name on a riveted plate bolted under the far consoles' gap, clear of the boxes either side.
    const nameP = plane(H(-1, 9.6, -4.0), H(1, 9.6, -4.0), H(0, 9.0, -4.5));
    const nameplate = rect(nameP, -9, 23, 25, 33, .006);
    face(cabin, nameplate, IRON);
    strip(cabin, nameplate, 0, 1, 0, .14, HAZ_YEL);
    for (const u of [.04, .96]) stud(cabin, nameplate, u, .55, .03, BRASS);
    const placards = [{ at: onPlane(nameP, 7, 28.5, .012), text: 'MORVAK' }]
      .map(p => ({ ...p, ink: hex(HAZ_YEL), bevel: hex(SOOT) }));
    return {
      cabin, instruments: INSTRUMENTS, controls: buildControls(STICK, THROTTLE, salvageHardware),
      combiner: COMBINER, projector: PROJECTOR, placards, jewels,
      screenLights: [...screenLights, radarLight], lampLights,
      statusLamps: [
        [hex(0x1a282c), hex(0x64eaec)], [hex(0x2a1c10), hex(0xffb444)],
        [hex(0x2c1212), hex(0xf05242)], [hex(0x142622), hex(0x7af090)],
      ],
      displayOff: hex(SOOT),
      radar: { diameter: 39, ground: hex(MONO_DARK), grid: hex(0x3c7e68), mark: hex(ORANGE), glass: hex(0x08130e) },
      light: { shade: shadeTable(salvageShade), spill: hex(0xffb070), sunRim: hex(0xffe6ba) },
      bow: fineBow(), bowNear: 13,
    };
  },
};

/** The stick's and throttle's hardware in salvage metal (the gloves and sleeves are left as they are). */
function salvageHardware(c: number): number {
  if (c === 0xf2c14e) return ORANGE;
  if (c === 0xd3a04d) return COPPER;
  if (c === 0x725035) return RUST_DARK;
  if (c === 0x2e2531) return GUNMETAL;
  return c;
}

// Bigger ships fly from the destroyer bridge until each gets its own grander room.
export const morvakCruiser: CockpitDesign = morvakDestroyer;
export const morvakBattlecruiser: CockpitDesign = morvakDestroyer;
export const morvakCarrier: CockpitDesign = morvakDestroyer;
export const morvakDreadnought: CockpitDesign = morvakDestroyer;
