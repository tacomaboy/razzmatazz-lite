import { hex } from '../../render/color';
import type { Vec } from '../../render/mesh';
import { horizon } from '../../ui/cockpit/design';
import type { Style } from '../../ui/cockpit/kit';
import { S_ENG, S_JAM, S_PWR } from '../../ui/cockpit/sig';
import { C_DESTROYER } from '../races';
import { warmShade } from './helios';
import { block, bowTransform, buildControls, combinerFrame, face, FIRST_INSTRUMENT, F_REF, instrumentWindow,
  jewelLamp, join, onPlane, onQuad, pane, plane, rib, shadeTable, solid, strip, stud,
  type CockpitDesign, type Instrument, type Model, type Placard, type Plane } from './kit';

const PALE = 0xb8b4cc, STEEL = 0x78798e, SHELL = 0x565969, DARK = 0x262833;
const SEAL = 0x171923, LIP = 0xa0a2b9, VIOLET = 0x7663a1, WARN = 0xd1aa68;
const DECK = 0x62677b, ICE = 0xb8d4f0;
const metal = { panel: STEEL, iron: DARK, bronze: SHELL, gold: LIP, gilt: PALE,
  ivory: PALE, bevel: PALE, seam: SEAL, dark: SEAL };
const style: Style = { ramp: [0x101018, 0x1e1e28, 0x30303e, 0x4c4c5e], trim: 0x8a8aa6,
  glow: ICE, screen: 0x080a12, motif: 'slit', head: 'round' };
const F = 270 / (2 * Math.tan(36 * Math.PI / 180)), K = F_REF / F;
const H = bowTransform(Math.atan((.5 - horizon(C_DESTROYER)) * 270 / F));
const atPixel = (x: number, y: number, z: number): Vec => [x * z / F, (135 - y) * z / F, z];
const glassAt = (p: Plane, x: number, y: number, lift = 0): Vec => onPlane(p, x * K, (y - 135) * K, lift);

function beam(m: Model, a: Vec, b: Vec, w: number, d: number, color = STEEL, trim = LIP): void {
  const from = m.length;
  rib(m, a, b, w, d, color, trim, [SHELL, DARK, SEAL], DARK);
  solid(m, from, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
}

// Two short facets ease each corner into the straight runs of a pressure seal.
function rounded(u: number, v: number, r: number, s: number): number[][] {
  return [[-u + r, -v], [u - r, -v], [u - r * .29, -v + s * .29], [u, -v + s],
    [u, v - s], [u - r * .29, v - s * .29], [u - r, v], [-u + r, v],
    [-u + r * .29, v - s * .29], [-u, v - s], [-u, -v + s], [-u + r * .29, -v + s * .29]];
}

function canopy(m: Model): void {
  // All the pressure panes rake toward an overhead ring. Shorter wing panes turn back beside the crew.
  const sill: Vec[] = [[-19, -.93, 3.6], [-14, -.38, 7.2], [-8.2, -.08, 10.7],
    [8.2, -.08, 10.7], [14, -.38, 7.2], [19, -.93, 3.6]];
  const brow = sill.map(([x, y, z]): Vec => [x * .25, 2.73 + y * .25, 1.33 + z * .25]);
  for (let i = 1; i < sill.length; i++) {
    const q = [brow[i - 1], brow[i], sill[i], sill[i - 1]];
    const center = i === 3;
    const map = (outline: number[][], lift: number): Vec[] => {
      if (center) {
        // The crown of the central ring rises over the sight line.
        const [u, v] = outline[0];
        outline.splice(1, 0, [u * .57, v - .047], [0, v - .068], [-u * .57, v - .047]);
      }
      return outline.map(([u, v]) => onQuad(q, .5 + u, .5 + v, lift));
    };
    const outside = map(rounded(.5, .5, 0, 0), 0);
    const seating = map(rounded(.485, .474, center ? .063 : .095, .108), .069);
    const seal = map(rounded(.477, .453, center ? .064 : .10, .091), .104);
    const inside = map(rounded(.471, .441, center ? .063 : .10, .088), .052);
    join(m, outside, seating, [SHELL, STEEL, STEEL, DECK, SHELL, STEEL]);
    join(m, seating, seal, [LIP, PALE, LIP, STEEL]);
    join(m, seal, inside, [SEAL, DARK]);
    pane(m, inside, 0x9e9ad1, center ? .027 : .051);
    const crown = outside.slice(0, center ? 5 : 2);
    for (let j = 1; j < crown.length; j++) {
      const rise = ([x, y, z]: Vec): Vec => [x, y + .51, z - 1.6];
      face(m, [crown[j - 1], rise(crown[j - 1]), rise(crown[j]), crown[j]], DARK);
    }
    face(m, [q[3], q[2], [q[2][0], q[2][1] - 2.35, q[2][2]], [q[3][0], q[3][1] - 2.35, q[3][2]]], SHELL);
    if (i < sill.length - 1) {
      // Back the joint with a frame and bolt the pane clamps to its lower section.
      beam(m, sill[i], brow[i], center || i === 2 ? .093 : .075, .099, SHELL);
      for (const t of (i === 2 || center) ? [.17, .31, .67, .78] : [.25]) {
        const p = onQuad(q, .991, 1 - t, .14);
        block(m, ...p, .065, .050, .047, LIP, DARK);
      }
    }
  }
}

const PIT = -4.25, LANDING = -2.34;

function consoles(m: Model): void {
  for (const upper of [true, false]) {
    const bays = upper ? 10 : 8;
    const point = (i: number, d: number, h: number): Vec => {
      const t = i * 2 / bays - 1;
      return H(t * (upper ? 13.3 : 8.0), (upper ? 10.4 : 6.95) - (upper ? 4.8 : 2.67) * t * t + d, h);
    };
    const lip = upper ? -2.84 : -3.39;
    for (let i = 0; i < bays; i++) {
      const central = i === bays / 2 || i === bays / 2 - 1;
      const h = upper && central ? lip - .7 : lip;
      const a = point(i, .84, h), b = point(i + 1, .84, h);
      const c = point(i + 1, 0, h - (upper ? .31 : .46)), d = point(i, 0, h - (upper ? .31 : .46));
      const q = [a, b, c, d];
      const cap = [point(i, 1.10, h - .09), point(i + 1, 1.10, h - .09), b, a];
      face(m, cap, STEEL);
      face(m, q, DARK);
      const skirting = [d, c, point(i + 1, .08, PIT), point(i, .08, PIT)];
      face(m, skirting, upper ? SHELL : DECK);
      strip(m, skirting, .02, .98, .15, .25, upper ? VIOLET : SHELL);
      if (!upper) strip(m, skirting, .035, .054, .25, .97, SEAL);
      strip(m, q, 0, 1, 0, .101, LIP);
      strip(m, q, 0, 1, .87, 1, VIOLET);
      strip(m, q, .025, .049, .10, .87, SEAL);
      const inset = (u: number, v: number): Vec => onQuad(q, u, v, .014);
      face(m, [[.14, .18], [.81, .18], [.88, .3], [.88, .65],
        [.82, .77], [.13, .77], [.08, .64], [.08, .31]].map(([u, v]) => inset(u, v)), SEAL);
      strip(m, q, .18, upper ? .72 : .51, .35, .48, upper ? 0x739fb8 : 0x8994b1, .025);
      strip(m, q, .18, .39, .57, .66, 0x526385, .025);
      for (const u of [.64, .77]) strip(m, q, u, u + .035, .56, .68, u === .77 ? WARN : ICE, .025);
      stud(m, q, .94, .54, .033, LIP);
      if (upper && (i === bays / 2 - 2 || i === bays / 2 + 1)) {
        const j = i < bays / 2 ? i + 1 : i;
        face(m, [point(j, 1.10, h - .09), point(j, .84, h), point(j, 0, h - .31),
          point(j, 0, PIT), point(j, .91, PIT)], SHELL);
      }
    }
  }
}

function deck(m: Model, a: number, b: number, z: number, end: number, h: number, color: number): Vec[] {
  const q = [H(a, end, h), H(b, end, h), H(b, z, h), H(a, z, h)];
  face(m, q, color);
  return q;
}

function crewPit(m: Model): void {
  // Stop the floor plates at the stair stringers, where the treads already cover the pit.
  for (const side of [-1, 1]) {
    const a = side * 1.25, b = side * 11;
    const q = deck(m, Math.min(a, b), Math.max(a, b), 2.50, 7.0, PIT, DECK);
    for (const u of [.24, .52, .75]) strip(m, q, u, u + .005, 0, 1, SEAL);
    strip(m, q, 0, 1, .013, .032, SEAL);
  }
  deck(m, -8, 8, 7.0, 10.1, PIT, DECK);
  deck(m, -1.25, 1.25, 5.67, 7.0, PIT, DECK);
  const landing = deck(m, -3.3, 3.3, .08, 1.72, LANDING, SHELL);
  for (const u of [.33, .67]) {
    strip(m, landing, u, u + .008, 0, .99, SEAL);
    strip(m, landing, u + .008, u + .011, 0, .99, STEEL);
  }
  for (const side of [-1, 1]) {
    const edge = side * 1.25, wall = side * 10;
    const q = deck(m, Math.min(edge, wall), Math.max(edge, wall), 1.72, 2.82, LANDING, SHELL);
    strip(m, q, 0, 1, .035, .063, VIOLET);
    face(m, [H(edge, 2.82, LANDING), H(wall, 2.82, LANDING), H(wall, 2.82, PIT), H(edge, 2.82, PIT)], DARK);
    const path = [[1.25, 1.82], [1.25, 2.55], [1.57, 2.78], [2.63, 2.78], [4.35, 2.51]];
    let last: Vec | undefined;
    for (const [x, z] of path) {
      const base = H(side * x, z, LANDING), top = H(side * x, z, LANDING + .5);
      beam(m, base, top, .049, .062, LIP, 0);
      block(m, ...base, .11, .043, .13, SHELL, LIP);
      if (last) beam(m, last, top, .039, .072, DARK, PALE);
      last = top;
    }
    last = undefined;
    for (const i of [1, 2, 4]) {
      const z = 2.20 + i * .79, h = LANDING - i * .382;
      const base = H(side * 1.29, z, h), top = H(side * 1.29, z, h + .84);
      beam(m, base, top, .037, .058, STEEL, LIP);
      if (last) beam(m, last, top, .041, .069, LIP, PALE);
      last = top;
    }
  }
  for (let i = 0; i < 5; i++) {
    const z = 1.72 + i * .79, h = LANDING - i * .382;
    const q = deck(m, -1.25, 1.25, z, z + .79, h, i % 2 ? DECK : STEEL);
    face(m, [q[0], q[1], H(1.25, z + .79, h - .382), H(-1.25, z + .79, h - .382)], DARK);
    strip(m, q, .04, .96, .018, .19, SEAL);
    for (const u of [.07, .89]) strip(m, q, u, u + .045, .045, .12, ICE, .014);
    strip(m, q, .17, .83, .048, .089, i === 0 ? WARN : LIP, .012);
  }
}

function crewStation(m: Model, side: number): void {
  const P = (x: number, z: number, y: number): Vec =>
    H(side * (4.95 + x * .44 - z * .898), 5.02 + z * .44 + x * .898, PIT + .22 + y);
  const shell = (w: number, d: number, z: number, h: number, lift: number, color: number): void => {
    const ring = (y: number): Vec[] => rounded(w, d, w * .22, d * .24).map(([x, u]) => P(x, z + u, y));
    const bottom = ring(h), top = ring(h + lift), from = m.length;
    join(m, bottom, top, [SHELL, STEEL, DARK]);
    face(m, top, color);
    solid(m, from, P(0, z, h + lift * .5));
  };
  shell(.52, .48, 0, .01, .10, DARK);
  const support = [P(-.23, .24, .75), P(.23, .24, .75), P(.23, -.24, .75), P(-.23, -.24, .75)];
  join(m, support, support.map(([x, y, z]): Vec => [x, y - .61, z - .16]), [STEEL, DARK, SHELL]);
  shell(.60, .53, .05, .75, .19, 0x6c627d);
  // A single padded back wraps into shoulder bolsters. Its rear has a recessed pressure shell.
  const back = (w: number, h: number, inset: number): Vec[] =>
    rounded(w, h, .16, .24).map(([x, y]) => P(x, -.42 - y * .22 + inset, 1.90 + y));
  join(m, back(.57, .77, -.14), back(.64, .83, 0), [DARK, LIP, STEEL, SHELL]);
  const rear = back(.57, .77, -.14);
  join(m, rear, back(.43, .62, -.16), [STEEL, DARK, SHELL]);
  face(m, back(.43, .62, -.16), 0x474757);
  join(m, back(.64, .83, 0), back(.54, .71, .16), [0x82759a, SHELL, VIOLET]);
  face(m, back(.54, .71, .16), 0x514861);
  const band = (x: number, y: number): Vec => P(x, -.42 - y * .22 + .175, 1.90 + y);
  face(m, [band(-.43, .38), band(.43, .38), band(.45, .29), band(-.45, .29)], 0x9283ac);
  for (const x of [-.36, .36]) {
    face(m, [band(x - .035, .20), band(x + .035, .20), band(x + .035, -.57), band(x - .035, -.57)], 0x6e5f88);
  }
  for (const x of [-.54, .54]) {
    beam(m, P(x, -.09, .9), P(x, -.09, 1.22), .054, .061, SHELL, 0);
    beam(m, P(x, -.16, 1.22), P(x, .43, 1.22), .077, .08, DARK);
  }
  shell(.85, .45, 1.65, 0, 1.52, DARK);
  const desk = (x: number, z: number, y: number): Vec =>
    H(side * (5.26 + x + z * .27), 5.95 + z, PIT + y);
  const q = [desk(-.98, .8, 2.47), desk(.98, .8, 2.47), desk(.98, 0, 1.96), desk(-.98, 0, 1.96)];
  const housing = [desk(-.98, .97, 2.37), desk(.98, .97, 2.37), desk(.98, .18, 1.63), desk(-.98, .18, 1.63)];
  join(m, q, housing, [LIP, STEEL, VIOLET, SHELL]);
  face(m, q, DARK);
  strip(m, q, .04, .96, .06, .17, LIP);
  strip(m, q, .13, .73, .25, .73, SEAL);
  strip(m, q, .20, .63, .34, .43, 0x778eaa, .019);
  strip(m, q, .20, .52, .53, .61, ICE, .019);
  for (const v of [.36, .51, .66]) strip(m, q, .78, .87, v, v + .054, WARN);
  stud(m, q, .91, .44, .035, LIP);
}


function panel(x: number, y: number, z: number, toe: number, rake: number): Plane {
  const p = atPixel(x, y, z);
  return plane(p, [p[0] + 1, p[1], z + toe], [p[0], p[1] + 1, z + rake]);
}

const STICK: Vec = [1.32, -.89, 1.34], THROTTLE: Vec = [-1.32, -.89, 1.34];
const hardware: Readonly<Record<number, number>> = {
  0xd3a04d: STEEL, 0xf2c14e: PALE, 0x725035: SHELL, 0x2e2531: DARK,
};

function chairArms(m: Model, placards: Placard[]): Vec[] {
  const lights: Vec[] = [];
  for (const side of [-1, 1]) {
    const pivot = side > 0 ? STICK : THROTTLE;
    block(m, pivot[0], pivot[1] - .15, pivot[2] - .21, .15, .12, .34, DARK, SHELL);
    block(m, pivot[0], pivot[1] - .25, pivot[2] - .21, .16, .039, .34, STEEL, VIOLET);
    const x = side * 96, y = 215;
    const P = panel(x, y, 1.86, -side * .30, .42);
    const rim = (w: number, h: number, d: number): Vec[] =>
      rounded(w, h, 10, 9).map(([u, v]) => glassAt(P, x + u, y + v * (1 + side * u * .056 / w), d));
    const shell = rim(58, 37, -.095), lip = rim(55, 33, .023), gasket = rim(51, 29, .019), glass = rim(48, 27, 0);
    join(m, rim(56, 35, -.26), shell, [DARK, SHELL, VIOLET, STEEL]);
    join(m, shell, lip, [STEEL, PALE, LIP, STEEL]);
    join(m, lip, gasket, [VIOLET, SHELL, STEEL, DARK]);
    join(m, gasket, glass, [DARK, SEAL]);
    face(m, glass, SEAL, 0, 0, side > 0 ? 1 : 0);
    for (const u of [-42, 42]) {
      const p = glassAt(P, x + u, 183, .028);
      block(m, ...p, .012, .009, .009, PALE, DARK);
    }
    block(m, side * 1.24, -1.59, 2.01, .22, .26, .21, DARK, SHELL);
    placards.push({ at: glassAt(P, x - 10, 180, .035), text: side < 0 ? 'SHIP' : 'TACT', ink: hex(PALE), bevel: hex(SEAL) });
    lights.push(atPixel(x, y, 1.86));
  }
  return lights;
}

const instrument = (kind: Instrument['kind'], w: number, h: number, x: number, y: number): Instrument =>
  ({ kind, w, h, x: x * K, y: (y - 135) * K });
const INSTRUMENTS = [
  instrument('ann', 50, 15, 0, 153),
  instrument('arm', 40, 15, -135, 153),
  instrument('nav', 30, 30, 142, 143),
  instrument('strip', 52, 5, 71, 159),
];

function helmInstruments(m: Model, placards: Placard[]) {
  const planes = [panel(0, 153, 6.27, 0, .27), panel(-135, 153, 4.68, .30, .48),
    panel(142, 143, 5.75, -.30, .45), panel(71, 159, 5.52, -.20, .42)];
  INSTRUMENTS.forEach((ins, i) => {
    // The annunciator's hood grows a band on top for its placard, the speed strip's one for the jewels.
    const P = planes[i], w = ins.w * .5 + (i === 3 ? 5 : 8), h = ins.h * .5 + (i === 0 ? 10 : 7);
    const y = ins.y + (i === 3 ? -5 : i === 0 ? -3 : 0);
    const rim = (a: number, b: number, d: number): Vec[] =>
      rounded(a, b, 4, 4).map(([u, v]) => onPlane(P, ins.x + u, y + v, d));
    const extra = i === 3 ? 6 : 0;
    join(m, rim(w + 1, h + extra + 1, -.21), rim(w, h + extra, 0), [SHELL, LIP, DARK, VIOLET]);
    face(m, rim(w, h + extra, 0), SHELL);
    instrumentWindow(m, P, ins, FIRST_INSTRUMENT + i, metal, i === 3 ? 1 : 2);
  });
  const { x, y } = INSTRUMENTS[3];
  const jewels = ([['PWR', S_PWR], ['ENG', S_ENG], ['JAM', S_JAM]] as const).map(([label, sig], i) => {
    const left = x - 23 + i * 16;
    const j = jewelLamp(m, planes[3], { label, sig, ink: i + 5 }, left, left + 11, y - 13, metal);
    return { ...j, inkColor: hex(ICE), bevel: hex(SEAL) };
  });

  const P = panel(-72, 140, 5.15, .25, .42);
  const ring = (r: number, d: number): Vec[] => Array.from({ length: 20 }, (_, i) => {
    const a = i * Math.PI / 10;
    return glassAt(P, -72 + r * Math.cos(a), 140 + r * Math.sin(a), d);
  });
  join(m, ring(29, -.24), ring(27, .045), [SHELL, STEEL, DARK]);
  join(m, ring(27, .045), ring(24.7, .067), [LIP, PALE, STEEL]);
  join(m, ring(24.7, .067), ring(22.8, 0), [SEAL, VIOLET, DARK]);
  face(m, ring(22.8, 0), SEAL, 0, 0, 2);
  const p = glassAt(P, -72, 140);
  block(m, p[0], p[1] - .85, p[2], .56, .29, .21, SHELL, DARK);
  const lampLights: Vec[] = [];
  for (let i = 0; i < 4; i++) {
    const lamp = glassAt(P, -87 + i * 8, 166, .08);
    lampLights.push(lamp);
    block(m, ...lamp, .076, .032, .023, DARK, LIP, i + 1);
  }
  placards.push({ at: glassAt(planes[0], 0, 138, .06), text: 'ATTACK', ink: hex(ICE), bevel: hex(SEAL) });
  return { jewels, radarLight: p, lampLights };
}

const SIGHT = panel(0, 81, 7.9, 0, .09);
const COMBINER = rounded(32, 29, 9, 7).map(([x, y]) => glassAt(SIGHT, x, 84 - y));
const PROJECTOR = atPixel(0, 131, 7.6);

function helmSight(m: Model): void {
  combinerFrame(m, COMBINER, (x, y) => onPlane(SIGHT, x * F_REF, -y * F_REF, 0), LIP, SHELL);
  for (const side of [-1, 1]) {
    beam(m, atPixel(side * 19, 144, 7.9), atPixel(side * 24, 113, 7.9), .034, .049, SHELL, LIP);
  }
  const p = atPixel(0, 141, 7.9);
  block(m, ...p, .83, .16, .27, DARK, STEEL);
}

const BOW_CUT = [-6, 37.5, .4, 6, 43.5, 8] as const;
const BOW_SECTIONS = [
  [37.5, 5.9, 4.4, .53], [38.1, 5.9, 5.08, 2.29], [40.25, 5.5, 4.95, 2.35],
  [41.75, 4.65, 4.15, 2.1], [43.38, 3.1, 3.83, 1.23],
] as const;

function fineBow(): Model {
  const m: Model = [], scale = 150 / 87;
  const section = ([z, w, top, edge]: typeof BOW_SECTIONS[number], side: number): Vec[] =>
    [[0, top], [w * .62, top - .16], [w, edge], [w * .92, .45]].map(([x, y]) =>
      H(side * x * scale, z * scale - 27, (y - 9.03) * scale));
  // The stock destroyer's blunt pressure cap has a light violet belt around the nose.
  for (const side of [-1, 1]) for (let i = 1; i < BOW_SECTIONS.length; i++) {
    const a = section(BOW_SECTIONS[i - 1], side), b = section(BOW_SECTIONS[i], side);
    for (let j = 0; j < 3; j++) {
      const q = [a[j], a[j + 1], b[j + 1], b[j]], color = [PALE, 0x986ee2, SHELL][j];
      face(m, [q[0], q[1], q[2]], color);
      face(m, [q[0], q[2], q[3]], color);
      strip(m, q, .05, .99, .79, .834, DARK, .11);
      strip(m, q, .05, .99, .834, .875, j === 1 ? 0xc295fc : LIP, .12);
    }
  }
  // Close the pressure cap across the end of the stock hull.
  const a = section(BOW_SECTIONS[BOW_SECTIONS.length - 1], -1);
  const b = section(BOW_SECTIONS[BOW_SECTIONS.length - 1], 1);
  face(m, [...a, b[3], b[2], b[1]], SHELL);
  return m;
}

export const nadirDestroyer: CockpitDesign = {
  style, pictureSize: [78, 40], headReach: 1.35, bowCut: BOW_CUT,
  build() {
    const cabin: Model = [], placards: Placard[] = [];
    canopy(cabin);
    consoles(cabin);
    crewPit(cabin);
    for (const side of [-1, 1]) crewStation(cabin, side);
    const lights = chairArms(cabin, placards);
    const { jewels, radarLight, lampLights } = helmInstruments(cabin, placards);
    helmSight(cabin);
    // Draw the near furniture first so it masks the deck and the far coaming in the depth buffer.
    cabin.sort((a, b) => a.center[2] - b.center[2]);
    return {
      cabin, placards, jewels, instruments: INSTRUMENTS, controls: buildControls(STICK, THROTTLE, c => hardware[c] ?? c),
      combiner: COMBINER, projector: PROJECTOR, screenLights: [...lights, radarLight], lampLights,
      statusLamps: [
        [hex(0x34445a), hex(0xaee5ff)], [hex(0x61553d), hex(0xffd480)],
        [hex(0x663945), hex(0xff806e)], [hex(0x484c68), hex(0xb2acff)],
      ],
      displayOff: hex(SEAL),
      radar: { diameter: 39, ground: hex(0x111525), grid: hex(0x515e84), mark: hex(ICE), glass: hex(0x141827) },
      light: { shade: shadeTable(warmShade), spill: hex(0xaac6f3), sunRim: hex(0xffefd8) },
      bow: fineBow(), bowNear: 13,
    };
  },
};

// Bigger ships fly from the destroyer bridge until each gets its own grander room.
export const nadirCruiser: CockpitDesign = nadirDestroyer;
export const nadirBattlecruiser: CockpitDesign = nadirDestroyer;
export const nadirCarrier: CockpitDesign = nadirDestroyer;
export const nadirDreadnought: CockpitDesign = nadirDestroyer;
