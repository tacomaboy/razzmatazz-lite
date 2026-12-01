import { hex, mix } from '../../render/color';
import type { Vec } from '../../render/mesh';
import { horizon } from '../../ui/cockpit/design';
import { S_ENG, S_JAM, S_PWR } from '../../ui/cockpit/sig';
import { C_BATTLECRUISER, C_CARRIER, C_CRUISER, C_DESTROYER, C_DREADNOUGHT } from '../races';
import { warmShade } from './helios';
import { block, bowTransform, buildControls, combinerFrame, face, FIRST_INSTRUMENT, F_REF,
  instrumentWindow, jewelLamp, join, lamp, onPlane, onQuad, pane, plane, radarDish, rib,
  shadeTable, solid, strip, stud, type CockpitDesign, type Instrument, type Model,
  type Placard, type Plane } from './kit';

// The Kaelos fighters' blues: dark sapphire metal with pale cut edges, cyan light.
const DARK = 0x101d37, BLUE = 0x395e9c, STEEL = 0x6586b3, EDGE = 0xb4cef4;
const IRON = 0x253c66, SEAM = 0x172944, CYAN = 0x81f1ff, AMBER = 0xffc66e;
const ALLOY = 0x8ba9d4, DECK = 0x46679c, DECK2 = 0x1b2a4a, ICE = 0xa8f6ff;
const metal = { panel: BLUE, iron: IRON, bronze: 0x304e7a, gold: STEEL, gilt: EDGE, dark: DARK };
const hardware: Readonly<Record<number, number>> = {
  0xd3a04d: STEEL, 0xf2c14e: EDGE, 0x725035: IRON, 0x2e2531: DARK,
};

const F = 270 / (2 * Math.tan(Math.PI / 5));
const H = bowTransform(Math.atan((.5 - horizon(C_DESTROYER)) * 270 / F));
/** The crew pit's floor and the captain's dais, below the eye. */
const LOW = -3.95, HIGH = -2.05;
// Compose in the destroyer's rest view (pixels from its top left); the kit's planes take F_REF pixels.
const p = (x: number, y: number, z: number): Vec => [x * z / F, (135 - y) * z / F, z];
const pin = (P: Plane, x: number, y: number, lift = 0): Vec =>
  onPlane(P, x * F_REF / F, (y - 135) * F_REF / F, lift);
const frame = (m: Model, a: Vec, b: Vec, w: number, d: number, color = BLUE, edge = EDGE): void =>
  rib(m, a, b, w, d, color, edge, [STEEL, IRON, DARK], IRON);

/** A cut crystal: an octahedron, its upper facets lit and its lower ones in shade. */
function crystal(m: Model, [x, y, z]: Vec, r: number, tall: number, top = ICE, low = STEEL): void {
  const from = m.length;
  const ring: Vec[] = [[x - r, y, z], [x, y, z - r], [x + r, y, z], [x, y, z + r]];
  const up: Vec = [x, y + tall, z], down: Vec = [x, y - tall * .6, z];
  for (let i = 0; i < 4; i++) {
    const a = ring[i], b = ring[(i + 1) % 4];
    face(m, [up, a, b], i % 2 ? top : EDGE);
    face(m, [down, b, a], i % 2 ? low : IRON);
  }
  solid(m, from, [x, y, z]);
}

function canopy(m: Model): void {
  // A faceted crown. The glass rakes up from the far coaming, over the eye, to a crown whose V comes down
  // over the gunsight. Every rib rises inward from the coaming toward the crown, like the fighters'.
  const notch = p(0, 8, 5.6), apex = p(0, -150, 3.0);
  pane(m, [p(-100, 152, 12.5), p(100, 152, 12.5), notch], 0x97cdff, .02);
  for (const side of [-1, 1]) {
    const P = (x: number, y: number, z: number): Vec => p(side * x, y, z);
    const sill = P(100, 152, 12.5), outer = P(214, 150, 9.0), wing = P(300, 128, 4.6);
    const crown = P(84, -16, 4.3), temple = P(236, -42, 2.7), eave = P(330, 40, 1.9);
    // The facets either side of the clear middle, cut on the diagonals.
    pane(m, [sill, notch, crown], 0x8ac4fb, .03);
    pane(m, [sill, crown, outer], 0x74afea, .045);
    pane(m, [outer, crown, temple], 0x6b9fd2, .055);
    pane(m, [outer, temple, wing], 0x80bbf4, .06);
    pane(m, [notch, crown, P(0, -150, 3.0)], 0x80bbf4, .04);
    // The crown's metal over the head, and the side wall the side panes wrap back to.
    face(m, [crown, temple, P(150, -200, 2.0), apex], IRON);
    face(m, [temple, eave, P(300, -120, 1.4), P(150, -200, 2.0)], DARK);
    face(m, [wing, temple, eave], BLUE);
    face(m, [wing, eave, P(330, 180, 1.9), P(300, 175, 4.6)], DARK);
    frame(m, notch, crown, .07, .12, STEEL);
    frame(m, crown, temple, .09, .14);
    frame(m, temple, eave, .1, .14, IRON, STEEL);
    frame(m, outer, crown, .1, .16);
    frame(m, sill, notch, .07, .13, STEEL);
    frame(m, wing, temple, .09, .14, BLUE);
    frame(m, outer, wing, .08, .13, IRON, STEEL);
    // Cut-gem bosses where the crown's ribs meet.
    for (const [x, y, z] of [crown, temple]) {
      block(m, x, y, z - .14, .1, .08, .03, STEEL, IRON);
      crystal(m, [x, y - .02, z - .2], .035, .05, EDGE, BLUE);
    }
  }
  block(m, notch[0], notch[1], notch[2] - .14, .1, .07, .03, STEEL, IRON);
}

type BridgeSize = typeof C_DESTROYER | typeof C_CRUISER | typeof C_BATTLECRUISER
  | typeof C_CARRIER | typeof C_DREADNOUGHT;

interface Room {
  width: number;
  depth: number;
  floor: number;
  crown: number;
  sill: number;
}

const ROOMS: Readonly<Partial<Record<BridgeSize, Room>>> = {
  [C_CRUISER]: { width: 1.20, depth: 1.24, floor: -4.55, crown: 123, sill: 145 },
  [C_BATTLECRUISER]: { width: 1.29, depth: 1.34, floor: -4.95, crown: 130, sill: 145 },
  [C_CARRIER]: { width: 1.43, depth: 1.49, floor: -5.45, crown: 141, sill: 172 },
  [C_DREADNOUGHT]: { width: 1.62, depth: 1.68, floor: -6.2, crown: 153, sill: 138 },
};

const RED = 0xff634f;

// A folded rail only needs the two faces turned toward the helm.
function pitRail(m: Model, a: Vec, b: Vec, w: number): void {
  const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy) || 1;
  const edge = ([x, y, z]: Vec, offset: number, depth: number): Vec =>
    [x - dy * offset / length, y + dx * offset / length, z + depth];
  const aa = edge(a, 0, -w), bb = edge(b, 0, -w);
  face(m, [edge(a, -w, 0), edge(b, -w, 0), bb, aa], STEEL);
  face(m, [aa, bb, edge(b, w, 0), edge(a, w, 0)], ALLOY);
}

function grandCanopy(m: Model, room: Room, size: BridgeSize): void {
  // The crown is overhead and aft of the sill. The side mullions sweep toward
  // the bow as they descend, then the glass folds back round the outer decks.
  const armoured = size === C_BATTLECRUISER, flagship = size === C_DREADNOUGHT;
  const notch = p(0, 8, 5.6), roof = p(0, -96, 2.35);
  for (const side of [-1, 1]) {
    const P = (x: number, y: number, z: number): Vec => p(side * x, y, z);
    const crown = P(room.crown, -20, 4.0), temple = P(room.crown + 78, 17, 3.3);
    const eave = P(303, 69, 2.2), sill = P(room.crown + 4, room.sill, 10.1 * room.depth);
    const wing = P(277, room.sill + 24, 5.9 * room.depth);
    const shoulder = P(175, -105, 1.85);
    // Keep the clear forward view open between the tinted side facets.
    pane(m, [crown, temple, sill], 0x6eade9, .042);
    pane(m, [temple, wing, sill], 0x83c0f3, .048);
    pane(m, [temple, eave, wing], 0x6b9fd2, .052);
    face(m, [notch, roof, crown], IRON);
    face(m, [roof, shoulder, crown], BLUE);
    face(m, [crown, shoulder, temple], IRON);
    face(m, [temple, shoulder, eave], DARK);
    face(m, [eave, wing, P(330, 260, 2.2)], IRON);
    frame(m, notch, crown, armoured ? .15 : .095, .15, STEEL);
    frame(m, crown, temple, armoured ? .18 : .11, .17, BLUE);
    frame(m, temple, eave, .16, .17, IRON);
    frame(m, temple, sill, armoured ? .22 : .115, .19, BLUE, 0);
    const sillDepth = 10.1 * room.depth - .21;
    // The bright cut edge keeps the folded mullion legible in shadow.
    face(m, [P(room.crown + 78, 17, 3.09), P(room.crown + 80, 17, 3.09),
      P(room.crown + 5, room.sill, sillDepth), P(room.crown + 3, room.sill, sillDepth)], ALLOY);
    frame(m, sill, wing, armoured ? .19 : .09, .15, IRON);
    crystal(m, P(room.crown + 78, 17, 3.06), .08, .12);

    if (armoured) {
      const a = P(room.crown + 64, 23, 3.45), b = P(room.crown - 8, room.sill - 12, 12);
      frame(m, a, b, .10, .095, DARK, STEEL);
      for (const t of [.16, .35, .56, .78]) {
        const [x, y, z] = a.map((v, i) => v + (b[i] - v) * t) as [number, number, number];
        block(m, x, y, z - .1, .15, .078, .075, IRON, ALLOY);
      }
    }
    if (flagship) {
      // Enamelled metal standards follow the rake of the shoulder.
      const banner = [P(172, 2, 3.72), P(194, 12, 3.6), P(177, 72, 6.2),
        P(161, 82, 7), P(153, 66, 6.2)];
      const inset = [P(174, 9, 3.9), P(189, 16, 3.8), P(174, 68, 6.13),
        P(163, 76, 6.65), P(157, 64, 6.04)];
      join(m, banner, inset, [EDGE, ALLOY, STEEL, EDGE, STEEL]);
      face(m, inset, 0x28477f);
      face(m, [P(174, 22, 4.15), P(181, 36, 4.55), P(167, 55, 5.25), P(164, 38, 4.63)], EDGE);
      frame(m, banner[0], banner[1], .045, .075, STEEL);
    }
  }
  crystal(m, p(0, 7, 5.39), .083, .1);
}

type Shape = (i: number, d: number, h: number) => Vec;

/** One faceted console tier: a sloped desk up to a lit crest, a back facet, a chamfered nose and a riser to the deck. */
function tier(m: Model, far: boolean, room?: Room, size: BridgeSize = C_DESTROYER, third = false): void {
  const bays = third ? 8 : far ? 10 : 8;
  const width = (third ? 12.9 : far ? 11.4 : 7.2) * (room?.width ?? 1);
  const front = (third ? 15.3 : far ? 10.7 : 7.3) * (room?.depth ?? 1);
  const sweep = (third ? 4.7 : far ? 4.4 : 3.7) * (room?.depth ?? 1);
  const high = third ? -.27 : far ? -1.95 : -2.9;
  const deep = third ? .7 : far ? .5 : .72, gap = far && !third ? [4, 5] : third ? [2, 3, 4, 5] : [3, 4];
  const carrier = size === C_CARRIER, martial = size === C_BATTLECRUISER;
  const point: Shape = (i, d, h) => {
    const t = i * 2 / bays - 1, a = Math.abs(t);
    // A V at the prow, bending back round to the stations at either end.
    const drop = room ? (carrier && far ? 1.12 : far ? .32 : .38) * a * a : 0;
    return H(t * width, front - sweep * (.55 * a + .45 * t * t) + d, high + h + .12 * a - drop);
  };
  const base = room ? (third ? -2.86 : far ? -2.24 : -1.05) : LOW - high;
  const ring = (i: number): Vec[] => [point(i, deep, -.12), point(i, deep * .7, .06), point(i, 0, -.2),
    point(i, -.1, -.42), point(i, .1, base), point(i, deep, base)];
  for (let i = 0; i < bays; i++) {
    // The middle is open: the stairs and the bow are seen through it.
    if (gap.includes(i)) continue;
    const a = ring(i), b = ring(i + 1);
    const [back, crest, lip, nose, foot] = [0, 1, 2, 3, 4].map(k => [a[k], b[k]]);
    const desk = [crest[0], crest[1], lip[1], lip[0]];
    const chamfer = [lip[0], lip[1], nose[1], nose[0]];
    face(m, desk, i % 2 ? BLUE : 0x34558f);
    face(m, [back[0], back[1], crest[1], crest[0]], IRON);
    face(m, chamfer, STEEL);
    const riser = [nose[0], nose[1], foot[1], foot[0]];
    face(m, riser, far ? DARK : IRON);
    if (room && i % 2 === 0) {
      const panel = [onQuad(riser, .13, .26, .012), onQuad(riser, .89, .26, .012),
        onQuad(riser, .83, .73, .012), onQuad(riser, .07, .73, .012)];
      face(m, panel, third ? BLUE : far ? IRON : SEAM);
      strip(m, panel, .04, .96, .06, .2, third ? ALLOY : STEEL, .02);
      if (!far) stud(m, riser, .94, .3, .033, EDGE);
    }
    strip(m, desk, 0, 1, 0, .07, EDGE);
    strip(m, chamfer, 0, 1, 0, .2, ALLOY);
    strip(m, desk, .012, .024, .08, .98, SEAM);
    if (far && carrier) {
      // The launch and recovery lanes share one continuous board on each wing.
      const board = [point(i, .48, .56), point(i + 1, .48, .56), lip[1], lip[0]];
      face(m, board, DARK);
      strip(m, board, 0, 1, 0, .12, STEEL);
      strip(m, board, 0, 1, .87, 1, ALLOY);
      for (const u of [.1, .33, .56, .79]) {
        strip(m, board, u, u + .13, .25, .42, ICE, .024);
        strip(m, board, u, u + .13, .56, .73, i % 2 ? AMBER : 0x79f3be, .024);
      }
      continue;
    }
    if (martial) {
      strip(m, chamfer, .09, .91, .47, .86, SEAM);
      for (const u of [.13, .39, .65]) strip(m, chamfer, u, u + .18, .56, .76, RED, .022);
    }
    if (third) {
      strip(m, desk, .06, .94, .23, .7, DARK);
      strip(m, desk, .13, .87, .37, .45, ICE, .018);
      continue;
    }
    // Two cut-cornered screens and a diamond lamp on each bay.
    const displays = [[.08, far ? 0x5e9fc2 : CYAN], [.52, i < gap[0] ? CYAN : AMBER]];
    for (const [u, glow] of room && far ? displays.slice(0, 1) : displays) {
      const hexa = (a: number, b: number, v0: number, v1: number, lift: number): Vec[] => {
        const c = (b - a) * .14, mid = (v0 + v1) / 2;
        return [onQuad(desk, a + c, v0, lift), onQuad(desk, b - c, v0, lift), onQuad(desk, b, mid, lift),
          onQuad(desk, b - c, v1, lift), onQuad(desk, a + c, v1, lift), onQuad(desk, a, mid, lift)];
      };
      face(m, hexa(u, u + .36, .2, .7, .01), DARK);
      strip(m, desk, u + .07, u + .29, .36, .44, glow, .016);
      if (!far) strip(m, desk, u + .07, u + .17, .52, .57, 0x477aa4, .016);
      const v = .84, du = .03, dv = .07;
      face(m, [onQuad(desk, u + .18, v - dv, .014), onQuad(desk, u + .18 + du, v, .014),
        onQuad(desk, u + .18, v + dv, .014), onQuad(desk, u + .18 - du, v, .014)], i % 2 ? glow : EDGE);
    }
    if (!far) stud(m, chamfer, .5, .55, .03, EDGE);
  }
  // Cap the open ends with faceted plates.
  for (const i of [gap[0], gap[gap.length - 1] + 1]) face(m, ring(i), STEEL);
  if (far && !third && !carrier) for (const i of [2, 8]) {
    // Ice crystals stand on the far tier like the crown's points.
    const [x, y, z] = point(i, deep * .7, .06);
    frame(m, [x, y, z], [x, y + .3, z], .025, .03, IRON, STEEL);
    crystal(m, [x, y + .5, z], .14, .3);
  }
}

function floor(m: Model, room?: Room, flagship = false): void {
  const low = room?.floor ?? LOW, depth = room?.depth ?? 1;
  // The pit's deck is cut in diamonds: each plate split on alternate diagonals in two tones.
  const lines = room ? [-13, -1.4, 1.4, 13] : [-13, -8.6, -5.6, -3.4, -1.15, 1.15, 3.4, 5.6, 8.6, 13];
  const rows = [[1.2, 13], [3.4, 13], [5.0, 13], [6.6, 12.5], [8.2, 11], [9.4, 9], [10.2, 6.5]];
  for (let r = 1; r < rows.length; r++) for (let i = 1; i < lines.length; i++) {
    const at = (x: number, k: number): Vec => {
      const [z, w] = rows[k];
      return H(Math.max(-w, Math.min(w, x)) * (room?.width ?? 1), k > 2 ? z * depth : z, low);
    };
    const a = at(lines[i - 1], r), b = at(lines[i], r), c = at(lines[i], r - 1), d = at(lines[i - 1], r - 1);
    const flip = (r + i) % 2 === 0;
    if (room) {
      const panel = [a, b, c, d];
      face(m, panel, flip ? 0x355580 : 0x2f4a73);
      if (i === 2) strip(m, panel, .04, .96, 0, .045, STEEL, .009);
    } else {
      face(m, flip ? [a, b, c] : [a, b, d], DECK);
      face(m, flip ? [a, c, d] : [b, c, d], DECK2);
      strip(m, [a, b, c, d], 0, 1, 0, .03, r % 2 ? 0x5b86b8 : SEAM, .008);
    }
  }
  // The dais the captain's chair stands on, its edge raked back from the stairs in a V.
  for (const side of [-1, 1]) {
    const P = (x: number, z: number, y = HIGH): Vec => H(side * x, z, y);
    const top = [P(.72, .1), P(9, .1), P(9, 1.7), P(3.4, 2.25), P(.72, 2.55)];
    face(m, top, DECK);
    const edge = [P(.72, 2.55), P(3.4, 2.25), P(3.4, 2.25, low), P(.72, 2.55, low)];
    face(m, edge, IRON);
    face(m, [P(3.4, 2.25), P(9, 1.7), P(9, 1.7, low), P(3.4, 2.25, low)], DARK);
    strip(m, edge, 0, 1, 0, .06, EDGE);
    strip(m, edge, .04, .96, .1, .13, CYAN, .01);
    // A railing along the dais edge and down the stairs: posts with crystal finials, a handrail, and
    // a zigzag of braces between them.
    const rail = [[.8, 2.5], [2.3, 2.37], [3.35, 2.2], [5.4, 1.96]];
    const tops = rail.map(([x, z]) => P(x, z, HIGH + .34));
    tops.forEach((top, i) => {
      const [x, z] = rail[i], foot = P(x, z);
      if (room) {
        pitRail(m, foot, top, .036);
        if (i) pitRail(m, tops[i - 1], top, .049);
        return;
      }
      frame(m, foot, top, .032, .045, STEEL, EDGE);
      crystal(m, [top[0], top[1] + .04, top[2]], .045, .07);
      if (!i) return;
      frame(m, tops[i - 1], top, .04, .055, BLUE, EDGE);
      frame(m, P(rail[i - 1][0], rail[i - 1][1], HIGH + .04), P(x, z, HIGH + .27), .018, .022, IRON, STEEL);
    });
  }
  const landing = [H(-.72, 2.55, HIGH), H(.72, 2.55, HIGH), H(.72, .1, HIGH), H(-.72, .1, HIGH)];
  face(m, landing, DECK2);
  strip(m, landing, .06, .09, 0, 1, CYAN, .008);
  strip(m, landing, .91, .94, 0, 1, CYAN, .008);
  // Four steps down to the pit, each tread cut to a point at its nose.
  const drop = (HIGH - low) / 4, run = .85 * depth;
  for (let i = 0; i < 4; i++) {
    const z = 2.55 + i * run, y = HIGH - (i + 1) * drop, w = .72 + i * .07, d = run, tip = .24;
    const tread = [H(-w, z, y), H(w, z, y), H(w, z + d, y), H(0, z + d + tip, y), H(-w, z + d, y)];
    if (room) {
      // The low tread lights are visible on descent even as the deck falls out of sight.
      const step = [H(-w, z, y + drop), H(w, z, y + drop), H(w, z, y), H(-w, z, y)];
      strip(m, step, .11, .89, .4, .47, ALLOY);
    }
    face(m, tread, i % 2 ? DECK2 : DECK);
    // The riser under the previous tread's point, in two facets.
    const top = (x: number, k: number): Vec => H(x, z + (x ? 0 : tip), y + drop * k);
    face(m, [top(-w, 1), top(0, 1), top(0, 0), top(-w, 0)], IRON);
    face(m, [top(0, 1), top(w, 1), top(w, 0), top(0, 0)], DARK);
    const q = [tread[0], tread[1], tread[2], tread[4]];
    strip(m, q, .04, .1, .1, .9, SEAM);
    strip(m, q, .9, .96, .1, .9, SEAM);
    // A pale cut edge along both faces of the nose.
    for (const s of [-1, 1]) {
      const a = H(s * w, z + d, y + .01), b = H(0, z + d + tip, y + .01);
      face(m, [a, b, H(0, z + d + tip - .13, y + .01), H(s * w, z + d - .13, y + .01)], EDGE);
    }
    for (const u of [.08, .92]) {
      const [x, yy, zz] = onQuad(q, u, .82, .012);
      face(m, [[x - .04, yy, zz], [x, yy + .006, zz + .07], [x + .04, yy, zz], [x, yy - .006, zz - .07]], CYAN);
    }
  }
  // Handrails down both sides of the stairs, a post on every tread.
  for (const side of [-1, 1]) {
    const posts = [0, 1, 2, 3].map(i => {
      const x = side * (.8 + i * .07), z = 2.85 + i * run, y = HIGH - (i + 1) * drop;
      const foot = H(x, z, y), top = H(x, z, y + .78);
      if (room) pitRail(m, foot, top, .03);
      else frame(m, foot, top, .026, .035, STEEL, EDGE);
      return top;
    });
    for (let i = 1; i < posts.length; i++) {
      if (room) pitRail(m, posts[i - 1], posts[i], .043);
      else frame(m, posts[i - 1], posts[i], .032, .042, BLUE, EDGE);
    }
    for (const at of [posts[0], posts[3]]) crystal(m, [at[0], at[1] + .04, at[2]], .045, .07);
    if (room) {
      // The stair rail continues on the pit deck, leaving the foredeck sightline open.
      const rails = [6, 7.65, 9.1].map((z, i) => {
        const x = side * (1.13 + i * .74), at = z * depth;
        const foot = H(x, at, low), top = H(x, at, low + .8);
        pitRail(m, foot, top, .055);
        return top;
      });
      pitRail(m, posts[3], rails[0], .048);
      for (let i = 1; i < rails.length; i++) pitRail(m, rails[i - 1], rails[i], .068);
    }
    if (flagship) {
      // Two short side flights from the high captain's landing to the crew aisles.
      for (let i = 0; i < 5; i++) {
        const z = 2.49 + i * 1.28, y = HIGH - (i + 1) * (HIGH - low) / 5;
        const x = 1.33 + .04 * i, w = .37;
        const tread = [H(side * (x - w), z, y), H(side * (x + w), z, y),
          H(side * (x + w), z + 1.28, y), H(side * (x - w), z + 1.28, y)];
        face(m, tread, BLUE);
        strip(m, tread, 0, 1, .86, 1, EDGE);
        face(m, [tread[2], tread[3], H(side * (x - w), z + 1.28, y - .83),
          H(side * (x + w), z + 1.28, y - .83)], IRON);
      }
    }
  }
}

interface Station {
  x: number;
  z: number;
  yaw: number;
  scale: number;
}

function crewStation(m: Model, side: number, low = LOW,
  station?: Station, detail?: 'flight' | 'tactical'): void {
  // A shard-backed chair: one pressed shell cut to a point, a separate blue seat and a crystal head boss.
  const sin = station ? Math.sin(station.yaw) : .43, cos = station ? Math.cos(station.yaw) : .9;
  const scale = station?.scale ?? 1.15, ox = station?.x ?? 7, oz = station?.z ?? 6.4;
  const P = (x: number, z: number, y: number): Vec =>
    H(side * (ox + scale * (x * cos - z * sin)), oz + scale * (z * cos + x * sin), low + scale * y);
  const back = (w: number, height: number, depth: number): Vec[] =>
    [[0, 1.85], [.34, 1.62], [.53, 1.29], [.38, .72], [-.38, .72], [-.53, 1.29], [-.34, 1.62]]
      .map(([x, y]) => P(x * w, -.38 - (y - .72) * .27 + depth, .72 + (y - .72) * height));
  const height = detail === 'tactical' ? .68 : 1;
  const outer = back(1, height, 0), inlay = back(.75, height * .84, -.026);
  const inner = back(.88, height * .92, .12);
  join(m, outer, inner, [STEEL, EDGE, BLUE, IRON, IRON, BLUE, STEEL]);
  join(m, outer, inlay, [EDGE, STEEL, BLUE, IRON, BLUE, STEEL, EDGE]);
  face(m, inlay, station ? IRON : STEEL);
  // A diamond inlaid in the back of the shell, toward the helm.
  face(m, [[0, 1.5], [.15, 1.22], [0, .94], [-.15, 1.22]].map(([x, y]) =>
    P(x, -.43 - (y - .72) * .27, .72 + (y - .72) * .84 * height)), station ? ALLOY : EDGE);
  face(m, inner, DECK);
  crystal(m, P(0, -.7, detail === 'tactical' ? 1.25 : 1.5), .07, .1);
  block(m, ...P(0, .07, .27), .17, .23, .18, IRON, STEEL);
  const cushion = (w: number, y: number): Vec[] =>
    [[-w, -.33], [w, -.33], [w, .31], [w * .67, .53], [-w * .67, .53], [-w, .31]]
      .map(([x, z]) => P(x, z, y));
  const seat = cushion(.45, .73), base = cushion(.39, .58);
  face(m, seat, BLUE);
  join(m, seat, base, [IRON, BLUE, STEEL, BLUE, STEEL, BLUE]);
  for (const x of [-.50, .50]) {
    if (station) {
      const arm = [P(x, -.2, 1.04), P(x, .43, 1.04), P(x, .31, .89), P(x, -.12, .67)];
      face(m, arm, BLUE);
      strip(m, arm, 0, 1, 0, .12, EDGE);
    } else {
      frame(m, P(x, .15, .63), P(x, -.04, 1.03), .04, .045, BLUE);
      frame(m, P(x, -.20, 1.03), P(x, .43, 1.03), .057, .066, STEEL, EDGE);
    }
  }
  // The station's own desk in front of the chair: a cut-cornered pedestal with its top sloped to the seat.
  const desk = (w: number, y0: number, y1: number): Vec[] =>
    [[-w, .95], [w, .95], [w * 1.1, 1.25], [w * .8, 1.55], [-w * .8, 1.55], [-w * 1.1, 1.25]]
      .map(([x, z]) => P(x, z, y0 + (z - .95) / .6 * (y1 - y0)));
  const top = detail === 'tactical' ? desk(.75, 1.04, 1.52) : desk(.62, 1.02, 1.3);
  const from = m.length;
  join(m, top, desk(.5, 0, 0), [STEEL, IRON, DARK, DARK, DARK, IRON]);
  solid(m, from, P(0, 1.25, .5));
  face(m, top, BLUE);
  const q = [top[5], top[2], top[1], top[0]];
  face(m, [onQuad(q, .12, .15, .01), onQuad(q, .88, .15, .01), onQuad(q, .94, .5, .01),
    onQuad(q, .88, .85, .01), onQuad(q, .12, .85, .01), onQuad(q, .06, .5, .01)], DARK);
  if (detail !== 'tactical') {
    strip(m, q, .2, .8, .4, .5, CYAN, .016);
    strip(m, q, .2, .45, .62, .7, AMBER, .016);
  }
  if (detail === 'flight') {
    // The headset hangs from a bright hook beside the deck controller's display.
    const a = P(.65, 1.16, 1.01), b = P(.65, 1.16, 1.48), c = P(.84, 1.16, 1.48);
    frame(m, a, b, .023, .035, IRON);
    frame(m, b, c, .024, .034, ALLOY);
    block(m, ...P(.82, 1.16, 1.4), .065, .07, .04, DARK, ICE);
  }
  if (detail === 'tactical') {
    for (const u of [.34, .51, .68]) strip(m, q, u, u + .025, .24, .79, STEEL, .018);
    for (const v of [.31, .72]) strip(m, q, .19, .81, v, v + .05, CYAN, .018);
    face(m, [onQuad(q, .57, .45, .023), onQuad(q, .63, .53, .023),
      onQuad(q, .57, .61, .023), onQuad(q, .52, .53, .023)], RED);
  }
}

function grandRoom(m: Model, room: Room, size: BridgeSize, placards: Placard[]): void {
  const flagship = size === C_DREADNOUGHT, carrier = size === C_CARRIER;
  grandCanopy(m, room, size);
  tier(m, false, room, size);
  const d = room.depth;
  for (const side of [-1, 1]) {
    const stations = [
      { x: 6.7 * d, z: 8.05 * d, yaw: .16, scale: 1.51 * d },
      { x: 7.28 * d, z: 6.65 * d, yaw: .54, scale: 1.37 * d },
    ];
    if (flagship) {
      stations.push({ x: 5.93 * d, z: 9.5 * d, yaw: .26, scale: 1.63 * d });
      // A folded toe plate closes the underside of the deck at the wraparound.
      const a = H(side * 8.8, 10.25, -3.05), b = H(side * 13.3, 10.8, -3.48);
      const c = H(side * 13.3, 11.2, room.floor), e = H(side * 8.8, 10.65, room.floor);
      face(m, [a, b, c], IRON);
      face(m, [a, c, e], DARK);
      strip(m, [a, b, c, e], 0, 1, 0, .07, STEEL, .015);
    }
    for (const station of stations) crewStation(m, side, room.floor, station, carrier ? 'flight' : undefined);
    if (carrier) placards.push({ at: H(side * 7.75, 12.64, -2.24),
      text: side < 0 ? 'LAUNCH' : 'RECOVERY', ink: hex(ICE), bevel: hex(SEAM) });
    if (flagship) placards.push({ at: H(side * 13, 21.95, -.95),
      text: side < 0 ? 'KAELOS' : 'FLAG DECK', ink: hex(EDGE), bevel: hex(SEAM) });
  }
  if (size === C_BATTLECRUISER) {
    crewStation(m, 1, room.floor, { x: 1.24, z: 9.8, yaw: -.08, scale: 1.44 }, 'tactical');
  }
  tier(m, true, room, size);
  if (flagship) tier(m, true, room, size, true);
  floor(m, room, flagship);
}

function gemstone(P: Plane, x: number, y: number, w: number, h: number, cut: number, lift: number): Vec[] {
  return [[-w + cut, -h], [w - cut, -h], [w, -h + cut], [w, h - cut],
    [w - cut, h], [-w + cut, h], [-w, h - cut], [-w, -h + cut]]
    .map(([u, v]) => pin(P, x + u, y + v, lift));
}

function casing(m: Model, shell: Vec[], rim: Vec[], back: Vec[]): void {
  const from = m.length;
  join(m, shell, back, [BLUE, STEEL, IRON, BLUE]);
  face(m, back, IRON);
  // The open bezel faces the helm. The individual facets break up the lighting on the trim.
  join(m, shell, rim, [EDGE, ALLOY, STEEL, BLUE, IRON, STEEL, ALLOY, STEEL]);
  const center: [number, number, number] = [0, 0, 0];
  for (const ring of [shell, back]) for (const v of ring)
    for (let i = 0; i < 3; i++) center[i] += v[i] / (2 * ring.length);
  solid(m, from, center);
}

const STICK: Vec = [1.33, -.88, 1.31], THROTTLE: Vec = [-1.33, -.89, 1.31];

function captain(m: Model): Vec[] {
  return [-1, 1].map(side => {
    const pivot = side < 0 ? THROTTLE : STICK;
    const [x, y, z] = pivot;
    const arm: Vec = [x, y - .15, z - .05];
    frame(m, [x, y - .27, .62], arm, .13, .11, BLUE, STEEL);
    block(m, ...arm, .145, .057, .30, IRON, ALLOY);
    const center = p(side * 98, 220, 2.0);
    const P = plane(center, [center[0] + 1, center[1], center[2] + side * .40],
      [center[0], center[1] - 1, center[2] - .51]);
    const shape = (w: number, h: number, cut: number, lift: number): Vec[] =>
      gemstone(P, side * 98, 220, w, h, cut, lift);
    const glass = shape(47, 27, 5, .006), rim = shape(50, 30, 6, .032);
    casing(m, shape(55, 33, 9, 0), rim, shape(52, 30, 7, -.21));
    join(m, rim, glass, [IRON, BLUE, DARK, IRON]);
    face(m, glass, DARK, 0, 0, side < 0 ? 0 : 1);
    const heel = p(side * 103, 284, 1.77);
    frame(m, heel, pin(P, side * 104, 256, -.36), .16, .12, IRON, STEEL);
    return center;
  });
}

const instrument = (kind: Instrument['kind'], w: number, h: number, x: number, y: number): Instrument =>
  ({ kind, w, h, x: x * F_REF / F, y: (y - 135) * F_REF / F });
const READOUTS = [
  instrument('ann', 50, 15, 69, 143),
  instrument('arm', 40, 15, -136, 152),
  instrument('nav', 30, 30, 136, 152),
  instrument('strip', 52, 5, 99, 178),
];

/** A cut-cornered plate for a small instrument: its bevel rises to a face just behind the window's glass. */
function pod(m: Model, P: Plane, x: number, y: number, w: number, h: number, cut: number): void {
  const rim = gemstone(P, x, y, w - 2, h - 2, Math.max(cut - 2, 1), -.004);
  casing(m, gemstone(P, x, y, w, h, cut, -.03), rim, gemstone(P, x, y, w - 1, h - 1, cut, -.23));
  face(m, rim, BLUE);
}

function instruments(m: Model) {
  const panel = (x: number, y: number, z: number, toe: number): Plane => {
    const c = p(x, y, z);
    return plane(c, [c[0] + 1, c[1], z + toe], [c[0], c[1] - 1, z - .48]);
  };
  const planes = [panel(69, 143, 5.55, .32), panel(-136, 152, 3.95, -.46),
    panel(136, 152, 4.09, .47), panel(99, 178, 2.85, .38)];
  READOUTS.forEach((ins, i) => {
    const x = ins.x * F / F_REF, y = 135 + ins.y * F / F_REF;
    pod(m, planes[i], x, y, ins.w / 2 + 9, ins.h / 2 + 7, 6);
    instrumentWindow(m, planes[i], ins, FIRST_INSTRUMENT + i, metal, i === 3 ? 1 : 2, .03);
    // A faceted stalk carries each raised readout down to the tiers.
    if (i < 3) {
      const foot = pin(planes[i], x, y + ins.h / 2 + 6, -.15), [fx, fy, fz] = foot;
      frame(m, foot, [fx, fy - .55, fz + .2], .07, .08, IRON, STEEL);
    }
  });

  const jewelsAt = panel(-94, 177, 2.90, -.38);
  pod(m, jewelsAt, -94, 177, 33, 9, 5);
  const jewels = ([['PWR', S_PWR], ['ENG', S_ENG], ['JAM', S_JAM]] as const).map(([label, sig], i) => {
    const left = (-118 + i * 20) * F_REF / F, y = (177 - 135) * F_REF / F;
    const j = jewelLamp(m, jewelsAt, { label, sig, ink: i + 5 }, left, left + 10, y, metal);
    return { ...j, inkColor: hex(0xe3f5ff), bevel: hex(SEAM) };
  });

  const radar = panel(-62, 142, 4.98, -.30);
  const diamond = (w: number, h: number, lift: number): Vec[] =>
    [[0, -h], [w, 0], [0, h], [-w, 0]].map(([x, y]) => pin(radar, x - 62, y + 142, lift));
  const ring = (r: number, lift: number): Vec[] =>
    Array.from({ length: 16 }, (_, i) => {
      const angle = i * Math.PI / 8;
      return pin(radar, -62 + r * Math.cos(angle), 142 + r * Math.sin(angle), lift);
    });
  const crest = diamond(43, 39, 0);
  join(m, crest, diamond(44, 40, -.20), [STEEL, BLUE, IRON, ALLOY]);
  face(m, crest, IRON);
  radarDish(m, ring(27.5, .024), ring(25, .052), ring(22.8, .071), ring(22.8, .085),
    [STEEL, IRON, ALLOY], [EDGE, BLUE, IRON]);
  frame(m, p(-63, 196, 5.10), pin(radar, -62, 176, -.25), .12, .13, IRON, STEEL);
  const lampLights = [-98, -91, -33, -26].map((x, i) => {
    const at = pin(radar, x, 142, .13);
    lamp(m, at, [.046, .036, .021], DARK, STEEL, i + 1);
    return at;
  });
  return { jewels, radarLight: radar.p, lampLights };
}

function gunsight(m: Model) {
  const P = plane(p(0, 109, 7.7), p(60, 109, 7.7), p(0, 48, 8.1));
  const combiner = [[-18, 112], [18, 112], [31, 96], [31, 68],
    [16, 53], [0, 49], [-16, 53], [-31, 68], [-31, 96]].map(([x, y]) => pin(P, x, y));
  combinerFrame(m, combiner, (x, y) => pin(P, x * F, 135 - y * F), STEEL, IRON);
  // The sight hangs from the crown's V like a pendant, its projector under its foot, so the bow shows below.
  const projector = p(0, 121, 7.9);
  for (const side of [-1, 1]) {
    frame(m, p(side * 9, 12, 5.65), pin(P, side * 17, 53), .022, .03, IRON, EDGE);
    frame(m, pin(P, side * 14, 112), p(side * 10, 118, 7.95), .02, .03, IRON, EDGE);
  }
  const base = plane(projector, p(20, 121, 7.9), p(0, 131, 7.8));
  pod(m, base, 0, 122, 15, 4, 3);
  crystal(m, p(0, 129, 7.75), .07, .1);
  return { combiner, projector };
}

const BOW_CUT = [-3.7, 22, -10, 3.7, 44, 12] as const;

function fineBow(): Model {
  const m: Model = [];
  // The center tine of the stock trident, with a bright spine over two blue facets.
  const scale = 150 / 87, eyeZ = 10.0;
  const stations = [[22, 3.65, 1.3, -.8], [27, 3.18, 1.2, -.7], [33, 2.26, .3, -1.4],
    [39, 1.10, -.75, -2.0], [43.4, .08, -2.20, -2.29]];
  const section = ([y, w, top, shoulder]: number[], side: number): Vec[] =>
    [[0, top], [w * .27, top - .19], [w, shoulder], [w * .68, shoulder - .91]]
      .map(([x, z]) => H(side * x * scale, y * scale - 27, z * scale - eyeZ));
  for (const side of [-1, 1]) for (let i = 1; i < stations.length; i++) {
    const a = section(stations[i - 1], side), b = section(stations[i], side);
    for (let k = 0; k < 3; k++) {
      const q = [a[k], a[k + 1], b[k + 1], b[k]], color = [0xd8ecff, 0x8ab4ff, 0x4d72bb][k];
      face(m, [q[0], q[1], q[2]], color);
      face(m, [q[0], q[2], q[3]], color);
      if (k < 2) {
        strip(m, q, .04, .96, .88, .93, k ? STEEL : BLUE, .057);
        strip(m, q, .04, .96, .93, .96, EDGE, .062);
      }
    }
  }
  return m;
}

const design = (size: BridgeSize): CockpitDesign => ({
  style: {
    ramp: [0x142240, 0x23406e, 0x3e64a6, 0x7eaaf4], trim: 0xd8ecff,
    glow: 0x6ff3ff, screen: 0x061226, motif: 'facet', head: 'diamond',
  },
  pictureSize: [78, 40],
  headReach: 1.35,
  bowCut: BOW_CUT,
  build() {
    const cabin: Model = [];
    // The race's name is engraved on the dais's riser at the head of the stairs.
    const placards: Placard[] = [{ at: H(-.2, 2.53, HIGH - .1), text: 'KAELOS', ink: hex(EDGE), bevel: hex(SEAM) }];
    const room = ROOMS[size];
    if (!room) {
      canopy(cabin);
      floor(cabin);
      tier(cabin, true);
      tier(cabin, false);
      for (const side of [-1, 1]) crewStation(cabin, side);
    }
    const screenLights = captain(cabin);
    const { jewels, radarLight, lampLights } = instruments(cabin);
    const { combiner, projector } = gunsight(cabin);
    // Put the close opaque furniture in depth before drawing the larger deck behind it.
    if (room) grandRoom(cabin, room, size, placards);
    return {
      cabin, instruments: READOUTS, jewels, combiner, projector, placards,
      controls: buildControls(STICK, THROTTLE, c => hardware[c] ?? c),
      screenLights: [...screenLights, radarLight], lampLights,
      statusLamps: [
        [hex(0x36576e), hex(0x84eaff)], [hex(0x485a77), hex(0xabffdc)],
        [hex(0x503e63), hex(0xff8b6a)], [hex(0x515479), hex(0xffde88)],
      ],
      displayOff: hex(DARK),
      radar: { diameter: 37, ground: hex(0x091831), grid: hex(0x436694), mark: hex(CYAN), glass: hex(0x0b1c34) },
      light: { shade: shadeTable(warmShade), spill: hex(0x7edfff), sunRim: mix(hex(EDGE), hex(0xffe7c1), .68) },
      bow: fineBow(), bowNear: 12,
    };
  },
});

export const kaelosDestroyer = design(C_DESTROYER);
export const kaelosCruiser = design(C_CRUISER);
export const kaelosBattlecruiser = design(C_BATTLECRUISER);
export const kaelosCarrier = design(C_CARRIER);
export const kaelosDreadnought = design(C_DREADNOUGHT);
