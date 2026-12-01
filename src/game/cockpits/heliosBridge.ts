import { hex } from '../../render/color';
import type { Vec } from '../../render/mesh';
import { HELIOS_STYLE } from '../../ui/cockpit';
import { horizon } from '../../ui/cockpit/design';
import { S_ENG, S_JAM, S_PWR } from '../../ui/cockpit/sig';
import { C_DESTROYER } from '../races';
import { warmShade } from './helios';
import { block, bowTransform, buildControls, combinerFrame, face, FIRST_INSTRUMENT, F_REF, instrumentWindow,
  jewelLamp, join, onPlane, pane, plane, rect, rib, shadeTable, slab, solid, strip, stud,
  type CockpitDesign, type Instrument, type Model, type Plane } from './kit';

const IVORY = 0xe5dbc1, METAL = 0xb8af9c, GOLD = 0xc49951, GILT = 0xf3cb76, BRONZE = 0x775636;
const INK = 0x252b36, IRON = 0x535a65, SEAM = 0x34353b, BEVEL = 0xffefcd, DECK = 0x69717a;
const JEWEL_INK = hex(0xf4dfb4);
const material = { ivory: IVORY, panel: METAL, gold: GOLD, gilt: GILT, bronze: BRONZE, iron: IRON,
  dark: INK, seam: SEAM, bevel: BEVEL };
const DECK_LOW = -4.05, DECK_HIGH = -2.20;
const F = 270 / (2 * Math.tan(36 * Math.PI / 180));
const TIP = Math.atan((.5 - horizon(C_DESTROYER)) * 270 / F);
const H = bowTransform(TIP);
const beam = (m: Model, a: Vec, b: Vec, w: number, d: number, color = IVORY, trim = GOLD): void =>
  rib(m, a, b, w, d, color, trim, [METAL, BRONZE, INK], BRONZE);

function canopy(m: Model): void {
  // The coaming is well ahead of the eye. The glazing rolls back to an overhead bow
  // and around the sides, where the wing panes meet the bridge's shoulders.
  const feet = [[-15, 4], [-10, 8], [-6.4, 10.6], [0, 10.6], [6.4, 10.6], [10, 8], [15, 4]];
  const sill = feet.map(([x, z]) => H(x, z, -4.36));
  const brow = [[-9, .96, 3.1], [-2.52, 3.36, 3.7], [-1.42, 4.07, 4.15], [0, 4.42, 4.3],
    [1.42, 4.07, 4.15], [2.52, 3.36, 3.7], [9, .96, 3.1]] as Vec[];
  const knee = sill.map(([x, y, z], i): Vec => {
    const [a, b, c] = brow[i];
    return [x * .42 + a * .58, y * .51 + b * .49, z * .48 + c * .52];
  });
  const roof = brow.map(([x, y, z]): Vec => [x, y + .34, z - 1.35]);
  for (let i = 1; i < feet.length; i++) {
    const a = sill[i - 1], b = sill[i], c = knee[i], d = knee[i - 1];
    const tint = i === 1 || i === feet.length - 1 ? .045 : .023;
    pane(m, [a, b, c], 0x739da9, tint);
    pane(m, [a, c, d], 0x739da9, tint);
    pane(m, [d, c, brow[i]], 0x739da9, tint);
    pane(m, [d, brow[i], brow[i - 1]], 0x739da9, tint);
    beam(m, a, b, .072, .094, IRON);
    beam(m, brow[i - 1], brow[i], .084, .125, GOLD, GILT);
    face(m, [brow[i - 1], brow[i], roof[i], roof[i - 1]], INK);
    face(m, [a, b, H(feet[i][0], feet[i][1], DECK_LOW - .53),
      H(feet[i - 1][0], feet[i - 1][1], DECK_LOW - .53)], METAL);
  }
  for (const i of [1, 5]) {
    beam(m, sill[i], knee[i], .057, .076, GOLD, GILT);
    beam(m, knee[i], brow[i], .052, .073, GOLD, GILT);
  }
}

function consoleBand(m: Model, far: boolean): void {
  const bays = far ? 14 : 10, width = far ? 11.7 : 7.0;
  const front = far ? 10.05 : 6.30, sweep = far ? 4.30 : 2.75;
  const high = far ? -2.15 : -3.12, low = high - (far ? .54 : .52);
  const point = (i: number, z: number, h: number): Vec => {
    const t = i * 2 / bays - 1;
    const x = t * width;
    return H(x, front - t * t * sweep + z, h + (far ? .04 : .27) * Math.abs(t));
  };
  for (let i = 0; i < bays; i++) {
    // Leave a clear sight line along the ship's spine between the forward stations.
    if (far && (i === 6 || i === 7)) continue;
    const a = point(i, .65, high), b = point(i + 1, .65, high);
    const c = point(i + 1, 0, low), d = point(i, 0, low);
    const q = [a, b, c, d];
    face(m, q, IRON);
    if (far) {
      const riser = [d, c, point(i + 1, .30, -4.38), point(i, .30, -4.38)];
      face(m, riser, 0x454e5b);
      strip(m, riser, .08, .92, .19, .24, IRON);
      strip(m, riser, .036, .047, .11, .88, INK);
    } else {
      face(m, [d, c, point(i + 1, .15, DECK_LOW), point(i, .15, DECK_LOW)], METAL);
    }
    face(m, [point(i, .94, high), point(i + 1, .94, high), b, a], IVORY);
    strip(m, q, 0, 1, 0, .075, GILT);
    strip(m, q, 0, 1, .92, 1, GOLD);
    strip(m, q, .015, .027, .075, .92, SEAM);
    for (const [u, color] of [[.09, 0x84cbd1], [.51, 0xd59c4a]]) {
      strip(m, q, u, u + .34, .19, .67, INK);
      strip(m, q, u + .03, u + .31, .25, .34, color, .013);
      strip(m, q, u + .04, u + .23, .43, .50, 0x477384, .013);
      strip(m, q, u + .04, u + .14, .53, .59, color, .013);
      strip(m, q, u + .19, u + .23, .74, .84, GILT);
      strip(m, q, u + .26, u + .30, .74, .84, 0x91c8bd);
    }
    stud(m, q, .95, .55, .027, GILT);
  }
  if (far) for (const i of [3, 11]) {
    beam(m, point(i, .78, high), point(i, .78, high + .27), .052, .065, IRON, 0);
    beam(m, point(i, .78, high + .27), point(i, .78, high + .76), .023, .027, GOLD, 0);
    block(m, ...point(i, .78, high + .76), .042, .037, .032, 0xc3eee3, BRONZE);
  }
  if (far) for (const i of [6, 8]) {
    face(m, [point(i, 0, low), point(i, .65, high), point(i, .94, high), point(i, .94, -4.38),
      point(i, .30, -4.38)], BRONZE);
  }
  if (far) {
    // Join the two console wings below the bow's line of sight.
    face(m, [point(6, .30, -4.10), point(8, .30, -4.10),
      point(8, .30, -4.38), point(6, .30, -4.38)], IRON);
  }
}

function deckPlate(m: Model, x0: number, x1: number, z0: number, z1: number, y: number, color: number): Vec[] {
  const q = [H(x0, z1, y), H(x1, z1, y), H(x1, z0, y), H(x0, z0, y)];
  face(m, q, color);
  return q;
}

function floor(m: Model): void {
  const lines = [-15, -6.4, -3.8, -1.14, 1.14, 3.8, 6.4, 15];
  // Trim the foredeck to the coaming so it cannot show through the side panes.
  const rows = [[1.4, 15], [4, 15], [6, 12.5], [8, 10], [10.6, 6.4]];
  for (let row = 1; row < rows.length; row++) for (let i = 1; i < lines.length; i++) {
    const p = (x: number, r: number): Vec => {
      const [z, w] = rows[r];
      return H(Math.max(-w, Math.min(w, x)), z, DECK_LOW);
    };
    const q = [p(lines[i - 1], row), p(lines[i], row), p(lines[i], row - 1), p(lines[i - 1], row - 1)];
    face(m, q, (row + i) % 2 ? DECK : 0x92918c);
    strip(m, q, .012, .025, 0, 1, SEAM);
    strip(m, q, .026, .036, 0, 1, METAL);
    strip(m, q, 0, 1, .025, .039, SEAM);
  }
  for (const side of [-1, 1]) {
    const x = side * 1.14, edge = side * 9;
    const q = deckPlate(m, Math.min(x, edge), Math.max(x, edge), .12, 2.66, DECK_HIGH, DECK);
    strip(m, q, 0, 1, .04, .06, GOLD);
    face(m, [H(x, 2.66, DECK_HIGH), H(edge, 2.66, DECK_HIGH),
      H(edge, 2.66, DECK_LOW), H(x, 2.66, DECK_LOW)], IRON);
    const rail = [[1.21, 1.84], [1.28, 2.62], [2.57, 2.62], [3.05, 2.62], [3.37, 2.30]];
    const posts = rail.map(([x, z]) => H(side * x, z, DECK_HIGH + .58));
    posts.forEach((p, i) => {
      beam(m, p, H(side * rail[i][0], rail[i][1], DECK_HIGH), .041, .053, IVORY);
      if (i) beam(m, posts[i - 1], p, .042, .057, GOLD, GILT);
    });
  }
  const landing = deckPlate(m, -1.14, 1.14, .12, 1.72, DECK_HIGH, DECK);
  for (const u of [.08, .90]) strip(m, landing, u, u + .02, 0, 1, SEAM);
  for (let i = 0; i < 5; i++) {
    const z = 1.72 + i * .75, y = DECK_HIGH - i * .37, nose = z + .75;
    const q = deckPlate(m, -1.14, 1.14, z, nose, y, DECK);
    face(m, [q[0], q[1], H(1.14, nose, y - .37), H(-1.14, nose, y - .37)], IRON);
    strip(m, q, .03, .97, .015, .22, INK);
    strip(m, q, .05, .95, .023, .085, GOLD, .009);
    for (const u of [.13, .86]) strip(m, q, u, u + .009, .25, .98, SEAM);
    for (const u of [.075, .89]) strip(m, q, u, u + .035, .095, .16, 0xd8e7d5, .011);
  }
}

function crewChair(m: Model, side: number): void {
  const P = (x: number, z: number, y: number): Vec =>
    H(side * (4.50 + x * .89 - z * .46), 4.54 + z * .89 + x * .46, DECK_LOW + y * 1.48);
  const box = (w: number, z0: number, z1: number, y0: number, y1: number, color: number): void => {
    const run = (y: number): Vec[] => [P(-w, z0, y), P(w, z0, y), P(w, z1, y), P(-w, z1, y)];
    const a = run(y1), b = run(y0), from = m.length;
    face(m, a, color);
    join(m, a, b, [GOLD, IRON, BRONZE, IRON]);
    face(m, b, IRON);
    solid(m, from, P(0, (z0 + z1) / 2, (y0 + y1) / 2));
  };
  box(.31, -.27, .34, .02, .13, IRON);
  box(.15, -.14, .21, .13, .60, BRONZE);
  box(.49, -.31, .54, .58, .75, 0x526582);
  const backAt = (x: number, y: number, lift = 0): Vec => P(x, -.31 - (y - .72) * .17 - lift, y);
  const back = [backAt(-.37, 1.48), backAt(.37, 1.48), backAt(.49, 1.31),
    backAt(.39, .69), backAt(-.39, .69), backAt(-.49, 1.31)];
  const cushion = back.map(([x, y, z]): Vec => [x - side * .068, y + .034, z + .119]);
  join(m, back, cushion, [METAL, GOLD, BRONZE, IRON, BRONZE, GOLD]);
  face(m, cushion, 0x526582);
  face(m, back, METAL);
  face(m, [backAt(-.30, 1.39, .01), backAt(.30, 1.39, .01), backAt(.33, .88, .01), backAt(-.33, .88, .01)], INK);
  face(m, [backAt(-.20, 1.26, .014), backAt(.20, 1.26, .014), backAt(.20, 1.21, .014), backAt(-.20, 1.21, .014)], GOLD);
  box(.18, -.50, -.33, 1.45, 1.55, BRONZE);
  box(.32, -.54, -.27, 1.53, 1.75, 0x526582);
  for (const x of [-.49, .49]) {
    beam(m, P(x, -.17, .73), P(x, -.17, 1.02), .039, .046, IRON, 0);
    beam(m, P(x, -.23, 1.02), P(x, .53, 1.02), .063, .070, METAL, GOLD);
  }
}

const instrument = (kind: Instrument['kind'], w: number, h: number, x: number, y: number): Instrument =>
  ({ kind, w, h, x: x * F_REF / F, y: (y - 135) * F_REF / F });
const INSTRUMENTS = [
  instrument('ann', 50, 15, -91, 127),
  instrument('arm', 40, 15, -89, 156),
  instrument('nav', 30, 30, 150, 145),
  instrument('strip', 52, 5, 108, 173),
];
const STICK: Vec = [1.33, -.88, 1.31], THROTTLE: Vec = [-1.33, -.89, 1.31];

function armConsoles(m: Model): Vec[] {
  const lights: Vec[] = [];
  for (const side of [-1, 1] as const) {
    const pivot = side > 0 ? STICK : THROTTLE;
    block(m, pivot[0], pivot[1] - .12, pivot[2] - .21, .127, .10, .34, IVORY, BRONZE);
    block(m, pivot[0], pivot[1] - .21, pivot[2] - .21, .14, .035, .34, INK, GOLD);
    const x = side * 1.12;
    const P = plane([x, -.84, 1.88], [x + 1, -.84, 1.88 + side * .31], [x, -1.84, 1.43]);
    // Taper the bezel toward its far edge, on the same toed-in plane as the live glass.
    const outline = (pad: number, lift: number): Vec[] =>
      [[50 - pad, 188 - pad], [152 + pad, 192 - pad], [160 + pad, 250 + pad], [48 - pad, 246 + pad]]
        .map(([u, v]) => onPlane(P, side * u * F_REF / F, (v - 135) * F_REF / F, lift));
    const glass = outline(0, 0), rim = outline(4, .025), shell = outline(7, 0);
    join(m, shell, outline(5, -.15), [IVORY, METAL, IRON, BRONZE]);
    join(m, shell, rim, [BEVEL, METAL, GOLD, IVORY]);
    join(m, rim, glass, [GOLD, BRONZE, BRONZE, GOLD]);
    face(m, glass, INK, 0, 0, side > 0 ? 1 : 0);
    block(m, side * 1.11, -1.58, 1.86, .19, .21, .23, IRON, BRONZE);
    lights.push([x, -.84, 1.88]);
  }
  return lights;
}

function plate(m: Model, P: Plane, x: number, y: number, w: number, h: number): void {
  slab(m, rect(P, x - w, y - h, x + w, y + h, 0), rect(P, x - w, y - h, x + w, y + h, -.17),
    METAL, material);
}

function helmInstruments(m: Model) {
  const panels = [[-2.45, -.33, 5.75], [-2.36, -.97, 4.70], [4.83, -.33, 5.96], [2.30, -.84, 4.02]] as const;
  const planes = panels.map(([x, y, z]) => plane([x, y, z], [x + 1, y, z + Math.sign(x) * .36], [x, y - 1, z - .45]));
  INSTRUMENTS.forEach((ins, i) => {
    const w = ins.w / 2 + 6, h = ins.h / 2 + (i === 1 ? 12 : 6);
    plate(m, planes[i], ins.x, ins.y + (i === 1 ? 6 : 0), w, h);
    instrumentWindow(m, planes[i], ins, FIRST_INSTRUMENT + i, material, i === 3 ? 1 : 2);
  });
  const { x, y } = INSTRUMENTS[1];
  const jewels = ([['PWR', S_PWR], ['ENG', S_ENG], ['JAM', S_JAM]] as const).map(([label, sig], i) => {
    const left = x - 18 + i * 16;
    const j = jewelLamp(m, planes[1], { label, sig, ink: i + 5 }, left, left + 10, y + 12, material);
    return { ...j, inkColor: JEWEL_INK, bevel: hex(SEAM) };
  });

  // A raised scope on the starboard half of the arc leaves the stairs open straight ahead.
  const radar: Vec = [1.89, -.18, 5.10];
  const dish = (r: number, d: number): Vec[] => Array.from({ length: 16 }, (_, i) => {
    const a = i * Math.PI / 8, y = r * Math.sin(a);
    return [radar[0] + r * Math.cos(a), radar[1] + y, radar[2] + .42 * y + d];
  });
  const ring = dish(.73, -.024), glass = dish(.665, .004);
  join(m, dish(.81, .14), ring, [METAL, GOLD, IVORY, GOLD]);
  join(m, ring, glass, [BRONZE]);
  face(m, glass, INK, 0, 0, 2);
  block(m, radar[0], -1.04, 5.44, .52, .15, .21, IRON, BRONZE);
  const lampLights: Vec[] = [];
  for (let i = 0; i < 4; i++) {
    const x = radar[0] + (i - 1.5) * .17;
    const p: Vec = [x, -1.02, 5.20];
    lampLights.push(p);
    block(m, ...p, .065, .045, .032, INK, GOLD, i + 1);
  }
  return { jewels, radarLight: radar, lampLights };
}

const sight = (x: number, y: number): Vec => [x, y, 7.85 + y * .10];
const COMBINER = [sight(-1.10, 1.02), sight(1.10, 1.02), sight(1.25, 1.23), sight(1.25, 3.24),
  sight(1.02, 3.44), sight(-1.02, 3.44), sight(-1.25, 3.24), sight(-1.25, 1.23)];
const PROJECTOR: Vec = [0, -.74, 8.18];

function helmSight(m: Model): void {
  combinerFrame(m, COMBINER, (x, y) => {
    const z = 7.85 / (1 - y * .10);
    return sight(x * z, y * z);
  }, GOLD, BRONZE);
  // The glass is a free-standing combiner. Two slim brackets carry it above the forward console.
  for (const side of [-1, 1]) beam(m, [side * .76, -.71, 8.3], sight(side * .96, 1.02), .028, .045, BRONZE, GILT);
  block(m, 0, -.84, 8.42, .89, .13, .23, IRON, GOLD);
}

const BOW_CUT = [-3.0, 24, -8.5, 3.0, 42, .5] as const;
const BOW_STATIONS = [
  [24, 2.96, -.50, -2.55], [30, 2.84, -.75, -3.20], [35.8, 1.88, -1.35, -3.32],
  [39.5, 1.12, -2.02, -3.70], [41.9, .29, -2.65, -4.15],
] as const;

function fineBow(): Model {
  const m: Model = [];
  // The stock 84-texel hull's forward spine, from the first narrow station to its gold tip.
  const s = 150 / 84, y0 = 27 / s, z0 = 7.026 / s;
  const section = ([y, w, top, edge]: typeof BOW_STATIONS[number], side: number): Vec[] =>
    [[0, top], [w * .45, top * .67 + edge * .33], [w, edge]].map(([x, z]) =>
      H(side * x * s, (y - y0) * s, (z - z0) * s));
  for (const side of [-1, 1]) for (let i = 1; i < BOW_STATIONS.length; i++) {
    const a = section(BOW_STATIONS[i - 1], side), b = section(BOW_STATIONS[i], side);
    for (let k = 0; k < 2; k++) {
      // A changing cross section twists slightly, so plate each facet with two planar triangles.
      const q = [a[k], a[k + 1], b[k + 1], b[k]], color = k === 0 ? 0xe7c477 : 0xc47f39;
      face(m, [q[0], q[1], q[2]], color);
      face(m, [q[0], q[2], q[3]], color);
      strip(m, q, .018, k === 0 ? .16 : .10, .08, .98, k === 0 ? 0xffebc1 : GOLD, .094);
      strip(m, q, .04, .99, .90, .966, 0x6c4d38, .086);
      strip(m, q, .04, .99, .966, .99, GILT, .092);
    }
  }
  return m;
}


type BridgeSize = 'destroyer' | 'cruiser' | 'battlecruiser' | 'carrier' | 'dreadnought';
type LargeBridge = Exclude<BridgeSize, 'destroyer'>;

const ROOMS = {
  cruiser:       { width: 13.8, reach: 13.1, pit: -4.65, brow: 4.6, frame: .083 },
  battlecruiser: { width: 14.8, reach: 14.4, pit: -5.40, brow: 4.8, frame: .154 },
  carrier:       { width: 16.1, reach: 15.4, pit: -5.25, brow: 4.9, frame: .098 },
  dreadnought:   { width: 17.4, reach: 17.1, pit: -6.05, brow: 5.3, frame: .124 },
};

function grandCanopy(m: Model, size: LargeBridge): void {
  const { width, reach, pit, brow, frame } = ROOMS[size];
  const carrier = size === 'carrier', armor = size === 'battlecruiser';
  for (const side of [-1, 1]) {
    const sill = [H(0, reach, pit + .4), H(side * width * .78, reach - 1.65, pit + (carrier ? -.18 : .38)),
      H(side * (width + 2), reach * .49, pit + (carrier ? -.62 : .15))];
    const crown: Vec[] = [[0, brow, 6.05], [side * (carrier ? 3.20 : size === 'dreadnought' ? 3.18 : 2.76), brow - .48, 5.20],
      [side * (width - 1.6), 1.42, 3.38]];
    const knee = sill.map(([x, y, z], i): Vec => {
      const [a, b, c] = crown[i];
      return [x * .51 + a * .49, y * .47 + b * .53, z * .51 + c * .49];
    });
    // The front is clear. The shoulder glass rolls back around the pilot.
    pane(m, [sill[1], sill[2], knee[2]], 0x739da9, .035);
    pane(m, [sill[1], knee[2], knee[1]], 0x739da9, .035);
    pane(m, [knee[1], knee[2], crown[2]], 0x739da9, .026);
    pane(m, [knee[1], crown[2], crown[1]], 0x739da9, .026);
    for (let i = 1; i < sill.length; i++) {
      beam(m, sill[i - 1], sill[i], frame * 1.35, .16, IRON, GOLD);
      beam(m, crown[i - 1], crown[i], frame, .16, GOLD, GILT);
      const roof = ([x, y, z]: Vec): Vec => [x, y + .58, z - 1.80];
      face(m, [crown[i - 1], crown[i], roof(crown[i]), roof(crown[i - 1])], INK);
    }
    face(m, [sill[1], sill[2], H(side * (width + 2), reach * .49, pit - .46),
      H(side * width * .78, reach - 1.65, pit - .46)], METAL);
    beam(m, sill[1], knee[1], frame, .15, GOLD, GILT);
    beam(m, knee[1], crown[1], frame * .86, .14, GOLD, GILT);
    if (armor) {
      const runner = ([x, y, z]: Vec): Vec => [x + side * .39, y + .11, z - .08];
      beam(m, runner(sill[1]), runner(knee[1]), .17, .21, IRON, BRONZE);
      beam(m, runner(knee[1]), runner(crown[1]), .14, .19, IRON, BRONZE);
      beam(m, runner(sill[0]), runner(sill[1]), .16, .18, IRON, BRONZE);
      for (const u of [.24, .58, .86]) {
        const a = runner(knee[1]), b = runner(crown[1]);
        const p: Vec = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
        block(m, ...p, .14, .075, .11, METAL, BRONZE);
      }
    }
  }
}

function flightBoard(m: Model, q: Vec[], side: number): void {
  strip(m, q, .025, .975, .12, .87, GOLD);
  strip(m, q, .035, .965, .18, .82, INK, .012);
  for (let i = 0; i < 7; i++) {
    const u = .07 + i * .125, order = side < 0 ? i : 6 - i;
    strip(m, q, u, u + .085, .28, .43, order < 5 ? 0x8cdad2 : GILT, .018);
    strip(m, q, u, u + .085, .56, .71, order < 4 ? BEVEL : 0xe2a352, .018);
  }
}

function grandConsoles(m: Model, size: LargeBridge, side: number, placards: { at: Vec; text: string }[]): void {
  const { width, reach, pit } = ROOMS[size];
  const carrier = size === 'carrier', armor = size === 'battlecruiser', flagship = size === 'dreadnought';
  for (let tier = 0; tier < (flagship ? 3 : 2); tier++) {
    const bays = tier === 1 && carrier ? 3 : 5;
    const point = (i: number, top: boolean, back = 0): Vec => {
      const t = i / bays;
      const x = side * (1.85 + tier * .45 + t * (width * (tier === 0 ? .68 : .91) - 2.0));
      const z = reach * (tier === 0 ? .76 : tier === 1 ? .91 : .99) - t * t * reach * (tier === 0 ? .17 : .29);
      const y = tier === 0 ? -1.30 : tier === 1 ? 1.35 : 2.90;
      return [x, y - t * (tier === 0 ? .83 : carrier ? 2.00 : tier === 2 ? -.48 : .78) - (top ? 0 : tier === 1 && carrier ? .82 : .59),
        z + (top ? .68 : 0) + back];
    };
    for (let i = 0; i < bays; i++) {
      const a = point(i, true), b = point(i + 1, true), c = point(i + 1, false), d = point(i, false);
      const q = side < 0 ? [b, a, d, c] : [a, b, c, d];
      const leg = ([x, y, z]: Vec): Vec => [x, Math.min(y - .28, H(x, z, pit)[1]), z + .35];
      const riser = [d, c, leg(c), leg(d)];
      face(m, riser, tier === 2 ? BRONZE : tier === 1 ? IRON : METAL);
      strip(m, riser, .03, .97, .13, .20, tier === 2 ? GOLD : METAL);
      strip(m, riser, .035, .06, .22, .94, SEAM);
      face(m, q, tier === 2 ? BRONZE : IRON);
      face(m, [point(i, true, .46), point(i + 1, true, .46), b, a], IVORY);
      strip(m, q, 0, 1, 0, .12, GILT);
      strip(m, q, 0, 1, .88, 1, GOLD);
      strip(m, q, .015, .035, .12, .88, SEAM);
      if (carrier && tier === 1) {
        flightBoard(m, q, side);
      } else {
        strip(m, q, .11, .76, .24, .70, INK);
        strip(m, q, .16, .68, .32, .46, armor ? 0xf45342 : tier === 2 ? GILT : 0x84cbd1, .012);
        strip(m, q, .16, .48, .55, .63, armor ? 0xbb4937 : 0x6f9da4, .012);
        strip(m, q, .83, .90, .29, .57, armor ? 0xff8162 : GILT);
      }

      if (i === 0) face(m, [a, d, leg(d), point(i, true, .46)], BRONZE);
    }
    if (tier === 1) {
      const [x, y, z] = point(2, true, .24);
      beam(m, [x, y, z], [x, y + .92, z + .10], .042, .054, GOLD, GILT);
      block(m, x, y + .92, z + .10, .055, .048, .04, armor ? 0xff8162 : 0xbce7db, BRONZE);
    }
  }
  if (carrier) {
    const z = reach * .68, x = side * reach * .75;
    const sign: Vec[] = [[x - .98, -.62, z], [x + .98, -.62, z], [x + .98, -1.28, z], [x - .98, -1.28, z]];
    face(m, sign, BRONZE);
    strip(m, sign, .02, .98, .04, .14, GOLD);
    placards.push({ at: [x, -.93, z - .02], text: side < 0 ? 'LAUNCH' : 'RECOVER' });
  }
  if (flagship) {
    const x = side * 5.06, z = reach - 2.60;
    const banner: Vec[] = [[x - .91, 3.76, z], [x + .91, 3.76, z], [x + .72, 1.42, z - .41], [x - .72, 1.42, z - .41]];
    face(m, banner, 0x793f3c);
    strip(m, banner, 0, 1, 0, .10, GILT);
    strip(m, banner, .08, .92, .85, .93, GOLD);
    face(m, [[x, 3.30, z - .091], [x + .45, 2.74, z - .19], [x, 2.16, z - .29],
      [x - .45, 2.74, z - .19]], GILT);
    beam(m, [x - 1.02, 3.76, z], [x + 1.02, 3.76, z], .080, .087, GOLD, GILT);
    for (const u of [-.82, .82]) beam(m, [x + u, 2.76, z + .66], [x + u, 3.76, z], .043, .052, BRONZE, GOLD);
  }
}

function grandDeck(m: Model, size: LargeBridge): void {
  const { width, reach, pit } = ROOMS[size];
  const flagship = size === 'dreadnought';
  const aisle = flagship ? 1.32 : 1.14;
  const landing = flagship ? 2.44 : 2.17;
  const count = flagship ? 7 : 5, tread = flagship ? 1.12 : 1.04;
  const drop = (DECK_HIGH - pit) / count;

  // Long deck plates and inset seams make the distance down the pit legible.
  const deckEnd = reach * .80;
  for (let i = 0; i < 4; i++) {
    const z0 = 2 + i * (deckEnd - 2) / 4, z1 = 2 + (i + 1) * (deckEnd - 2) / 4;
    const w = width * (i < 2 ? 1 : .78);
    const q = deckPlate(m, -w, w, z0, z1, pit, i % 2 ? DECK : 0x74797f);
    strip(m, q, 0, 1, .02, .05, SEAM);
    for (const u of [.35, .48, .52, .65]) strip(m, q, u, u + .006, 0, 1, u === .48 || u === .52 ? GOLD : SEAM);
  }
  deckPlate(m, -9, 9, .12, landing, DECK_HIGH, DECK);
  for (let i = 0; i < count; i++) {
    const z = landing + i * tread, y = DECK_HIGH - i * drop, end = z + tread;
    const q = deckPlate(m, -aisle, aisle, z, end, y, DECK);
    face(m, [q[0], q[1], H(aisle, end, y - drop), H(-aisle, end, y - drop)], IRON);
    strip(m, q, .03, .97, .025, .16, INK);
    strip(m, q, .06, .94, .027, .081, GILT, .011);
  }
  for (const side of [-1, 1]) {
    const x = side * aisle;
    const railAt = (i: number, offset: number): Vec => H(x, landing + i * tread, DECK_HIGH - i * drop + offset);
    beam(m, railAt(0, .70), railAt(count, .70), .063, .085, GOLD, GILT);
    for (let i = 0; i < count; i += 2) beam(m, railAt(i, .70), railAt(i, 0), .052, .065, IVORY, GOLD);
    const end = landing + count * tread;
    beam(m, railAt(count, .70), H(x * 1.44, end + .80, pit + .70), .063, .085, GOLD, GILT);
    beam(m, H(x * 1.44, end + .80, pit + .70), H(x * 1.44, end + .80, pit), .052, .065, IVORY);
    beam(m, H(x, landing, DECK_HIGH + .59), H(side * 5.3, landing, DECK_HIGH + .59), .048, .063, GOLD, GILT);
    beam(m, H(side * 5.3, landing, DECK_HIGH + .59), H(side * 5.3, landing, DECK_HIGH), .045, .054, IVORY);
    if (flagship) {
      const cheek = [H(side * 2.1, landing, DECK_HIGH), H(x, landing, DECK_HIGH),
        H(x, landing, DECK_HIGH - .92), H(side * 2.1, landing, DECK_HIGH - .92)];
      face(m, cheek, METAL);
      strip(m, cheek, .02, .98, .06, .16, GILT);
      // The helm stays at its original height. The side catwalks step down from its dais.
      for (let i = 0; i < 3; i++) {
        const a = side * (aisle + .51 * i), b = a + side * .51, y = DECK_HIGH - (.31 * i);
        const q = deckPlate(m, Math.min(a, b), Math.max(a, b), landing, landing + 1.18, y, METAL);
        strip(m, q, side < 0 ? .03 : .89, side < 0 ? .11 : .97, .03, .97, GOLD);
        face(m, [H(b, landing, y), H(b, landing + 1.18, y), H(b, landing + 1.18, y - .31),
          H(b, landing, y - .31)], IRON);
      }
    }
  }
}

function station(m: Model, x: number, z: number, level: number, angle: number, kind: 'crew' | 'deck' | 'plot',
  placards: { at: Vec; text: string }[], label?: string): void {
  const c = Math.cos(angle), s = Math.sin(angle);
  const p = (u: number, v: number, y: number): Vec => H(x + u * c + v * s, z + v * c - u * s, level + y);
  const front = (w: number, v: number, y: number): [Vec, Vec] => [p(-w, v, y), p(w, v, y)];
  const q = [...front(.76, 1.75, 1.86), ...front(.70, 1.02, 1.12).reverse()];
  face(m, q, IRON);
  face(m, [q[3], q[2], p(.57, 1.43, .07), p(-.57, 1.43, .07)], METAL);
  face(m, [q[1], q[2], p(.57, 1.43, .07), p(.64, 2.04, .07)], BRONZE);
  face(m, [...front(.76, 2.00, 1.86), q[1], q[0]], IVORY);
  strip(m, q, .015, .985, 0, .12, GILT);
  strip(m, q, .11, .89, .18, .84, INK);
  strip(m, q, .18, .82, .28, .43, kind === 'plot' ? 0xff714e : 0x8cdbd6, .012);
  strip(m, q, .18, .57, .53, .65, GILT, .012);
  if (kind === 'plot') {
    for (const u of [.29, .47, .65]) strip(m, q, u, u + .03, .25, .76, 0xb85842, .016);
    strip(m, q, .28, .66, .64, .74, 0xf4bd87, .018);
  }
  if (kind === 'deck') {
    const hook = [p(.77, 1.69, 1.67), p(.89, 1.62, 1.95), p(1.04, 1.62, 1.95), p(1.13, 1.62, 1.70)];
    for (let i = 1; i < hook.length; i++) beam(m, hook[i - 1], hook[i], .048, .055, GOLD, GILT);
    block(m, ...hook[0], .074, .12, .054, INK, IRON);
    block(m, ...hook[3], .079, .12, .054, INK, IRON);
  }
  if (label) placards.push({ at: p(0, 1.66, 1.69), text: label });

  // Empty chairs face their boards. Their gold backs distinguish them from the console fronts.
  const back = [p(-.32, -.33, 1.57), p(.32, -.33, 1.57), p(.46, -.27, 1.38),
    p(.35, -.10, .58), p(-.35, -.10, .58), p(-.46, -.27, 1.38)];
  const rim = back.map(([a, b, d]): Vec => [a, b + .015, d + .12]);
  join(m, back, rim, [GOLD, BRONZE, IRON]);
  face(m, rim, 0x526582);
  face(m, back, IVORY);
  const chair = [back[0], back[1], back[3], back[4]];
  strip(m, chair, .08, .92, .07, .88, 0x38485b);
  strip(m, chair, .22, .78, .21, .28, GOLD, .012);
  face(m, [...front(.37, -.09, .59), ...front(.34, .55, .59).reverse()], 0x526582);
  face(m, [...front(.19, .18, .59), ...front(.30, .18, .04).reverse()], IRON);
  block(m, ...p(0, -.35, 1.65), .24, .12, .12, 0x526582, BRONZE);
  for (const u of [-.44, .44]) beam(m, p(u, -.05, .95), p(u, .53, .95), .047, .062, METAL, GOLD);
}

function grandRoom(m: Model, size: LargeBridge, placards: { at: Vec; text: string }[]): void {
  const { reach, pit } = ROOMS[size];
  const carrier = size === 'carrier', flagship = size === 'dreadnought';
  grandCanopy(m, size);
  grandDeck(m, size);
  for (const side of [-1, 1]) {
    grandConsoles(m, size, side, placards);
    const kind = carrier ? 'deck' : 'crew';
    station(m, side * reach * .61, reach * .65, pit, side * -.31, kind, placards);
    station(m, side * reach * .65, reach * .52, pit, side * -.55, kind, placards);
    if (flagship) station(m, side * 1.78, reach * .62, pit, side * -.25, 'crew', placards);
  }
  if (size === 'battlecruiser') {
    station(m, -.72, reach * .52, pit, .34, 'plot', placards, 'TACTICAL');
  } else {
    const z = reach * .65, y = pit + .59;
    const badge = [H(-.79, z + .15, y), H(.79, z + .15, y), H(.73, z, y - .42), H(-.73, z, y - .42)];
    face(m, badge, BRONZE);
    strip(m, badge, .018, .982, .04, .14, GOLD);
    placards.push({ at: H(0, z + .06, y - .22), text: 'HELIOS' });
  }
}

function heliosBridge(size: BridgeSize): CockpitDesign {
  return {
    style: HELIOS_STYLE,
    pictureSize: [78, 40],
    headReach: 1.35,
    bowCut: BOW_CUT,
    build() {
      const cabin: Model = [];
      const signs: { at: Vec; text: string }[] = [];
      if (size === 'destroyer') {
        canopy(cabin);
        consoleBand(cabin, true);
        consoleBand(cabin, false);
        floor(cabin);
        for (const side of [-1, 1]) crewChair(cabin, side);
      } else grandRoom(cabin, size, signs);
      const screenLights = armConsoles(cabin);
      const { jewels, radarLight, lampLights } = helmInstruments(cabin);
      helmSight(cabin);
      if (size === 'destroyer') signs.push({
        at: onPlane(plane(H(-1, 9.97, -4.01), H(1, 9.97, -4.01), H(0, 9.32, -4.50)), -4, 28, .012),
        text: 'HELIOS',
      });
      const placards = signs.map(p => ({ ...p, ink: hex(BEVEL), bevel: hex(SEAM) }));
      return {
        cabin, instruments: INSTRUMENTS, controls: buildControls(STICK, THROTTLE),
        combiner: COMBINER, projector: PROJECTOR, placards, jewels,
        screenLights: [...screenLights, radarLight], lampLights,
        statusLamps: [
          [hex(0x355354), hex(0x9edec8)], [hex(0x735334), hex(0xffd580)],
          [hex(0x754535), hex(0xff7f59)], [hex(0x45615b), hex(0x9edec8)],
        ],
        displayOff: hex(INK),
        radar: { diameter: 39, ground: hex(0x21170c), grid: hex(0x865d38), mark: hex(0xffc66b), glass: hex(0x24180a) },
        light: { shade: shadeTable(warmShade), spill: hex(0xffcc85), sunRim: hex(0xffefd0) },
        bow: fineBow(), bowNear: 13,
      };
    },
  };
}

export const heliosDestroyer = heliosBridge('destroyer');
export const heliosCruiser = heliosBridge('cruiser');
export const heliosBattlecruiser = heliosBridge('battlecruiser');
export const heliosCarrier = heliosBridge('carrier');
export const heliosDreadnought = heliosBridge('dreadnought');
