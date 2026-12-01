import { hex, mix } from '../../render/color';
import type { Vec } from '../../render/mesh';
import { horizon } from '../../ui/cockpit/design';
import { S_ENG, S_JAM, S_PWR } from '../../ui/cockpit/sig';
import { C_DESTROYER } from '../races';
import { block, bowTransform, buildControls, combinerFrame, face, FIRST_INSTRUMENT, F_REF, instrumentWindow,
  jewelLamp, join, onPlane, pane, plane, rect, rib, shadeTable, solid, strip, stud, vent,
  type CockpitDesign, type Instrument, type Model, type Plane } from './kit';

const STEEL = 0x7e8079, EDGE = 0xa4aaa2, IRON = 0x424b4b, DARK = 0x202b2d;
const PANEL = 0x62665f, SEAM = 0x303838, OCHRE = 0xa78b4e, SAFETY = 0xe0ba54, CYAN = 0x4ad8e0;
const DECK = 0x52595a, RUBBER = 0x293b3e;
const metal = { gilt: EDGE, gold: STEEL, bronze: IRON, iron: IRON, dark: DARK, panel: PANEL };
const F = 270 / (2 * Math.tan(36 * Math.PI / 180));
const H = bowTransform(Math.atan((.5 - horizon(C_DESTROYER)) * 270 / F));
const DECK_LOW = -4.52, LANDING = -2.55;
const STICK: Vec = [1.34, -.89, 1.31], THROTTLE: Vec = [-1.34, -.89, 1.31];
const ref = (pixels: number): number => pixels * F_REF / F;
const seen = (x: number, y: number, z: number): Vec => [x * z / F, (135 - y) * z / F, z];
function beam(m: Model, a: Vec, b: Vec, w: number, d: number, color = PANEL, trim = OCHRE): void {
  const from = m.length;
  rib(m, a, b, w, d, color, trim, [EDGE, DARK, IRON], STEEL);
  // Each rail and canopy girder is closed, so its hidden sides can be culled.
  solid(m, from, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
}

function chamfer(p: Plane, x: number, y: number, w: number, h: number, c: number, lift: number): Vec[] {
  return [[-w + c, -h], [w - c, -h], [w, -h + c], [w, h - c], [w - c, h], [-w + c, h], [-w, h - c], [-w, -h + c]]
    .map(([u, v]) => onPlane(p, ref(x + u), ref(y + v - 135), lift));
}

function plate(m: Model, p: Plane, x: number, y: number, w: number, h: number, c: number, depth: number): void {
  const front = chamfer(p, x, y, w, h, c, 0);
  const edge = chamfer(p, x, y, w + 2, h + 2, c + 1, -.035);
  const back = chamfer(p, x, y + 2, w + 1, h + 1, c + 1, -depth);
  const from = m.length;
  face(m, front, PANEL);
  join(m, front, edge, [EDGE, STEEL, IRON, IRON, DARK, IRON, STEEL, EDGE]);
  join(m, edge, back, [STEEL, PANEL, IRON, IRON, DARK, IRON, PANEL, STEEL]);
  face(m, back, DARK);
  solid(m, from, onPlane(p, ref(x), ref(y - 135), -depth / 2));
}

function canopy(m: Model): void {
  // The armoured visor rolls back from the forward sill to the overhead keystone.
  const post = [[204, 137, 8.9], [179, 92, 7.8], [106, 35, 6.1], [43, 16, 5.1], [0, 12, 4.8]];
  const side = [[335, 145, 4.3], [334, 74, 3.8], [270, 6, 3.4], [128, -33, 3.2], [0, -43, 3.0]];
  const fore = seen(0, 128, 11.3);
  const chinTop = seen(38, 129, 11.3), chinBottom = seen(31, 164, 10.6);
  for (const s of [-1, 1]) {
    const row = (points: number[][]): Vec[] => points.map(([x, y, z]) => seen(x * s, y, z));
    const a = row(post), b = row(side);
    const upper = (q: Vec): Vec => [q[0] * .92, q[1] + .50, q[2] - 1.7];
    for (let i = 1; i < a.length; i++) {
      pane(m, [fore, a[i - 1], a[i]], 0x76a8a4, .026);
      pane(m, [a[i - 1], b[i - 1], a[i]], 0x719b9b, .042);
      pane(m, [a[i], b[i - 1], b[i]], 0x719b9b, .042);
      face(m, [b[i - 1], b[i], upper(b[i]), upper(b[i - 1])], DARK);
      beam(m, a[i - 1], a[i], i < 3 ? .21 : .16, .18, i === 2 ? STEEL : PANEL);
    }
    const top = seen(s * 38, 129, 11.3), bottom = seen(s * 31, 164, 10.6);
    pane(m, [fore, a[0], top], 0x76a8a4, .026);
    const shoulder = [top, seen(s * 204, 137, 10.3), seen(s * 335, 145, 9.7),
      seen(s * 324, 232, 9.7), seen(s * 194, 197, 10.3), bottom];
    for (let i = 1; i < shoulder.length - 1; i++) face(m, [shoulder[0], shoulder[i], shoulder[i + 1]], IRON);
    beam(m, b[0], a[0], .13, .14);
    beam(m, a[0], top, .12, .15, DARK, STEEL);
    beam(m, top, bottom, .105, .16, IRON, STEEL);
    beam(m, b[1], a[1], .117, .14, PANEL);
    beam(m, b[3], a[3], .108, .12, IRON, STEEL);
    for (const i of [1, 2, 3]) {
      const [x, y, z] = a[i];
      block(m, x, y, z - .17, .13, .08, .055, EDGE, IRON);
      for (const dx of [-.075, .075]) block(m, x + dx, y, z - .23, .023, .029, .017, DARK, STEEL);
    }
  }
  const mirror = ([x, y, z]: Vec): Vec => [-x, y, z];
  pane(m, [mirror(chinTop), chinTop, chinBottom, mirror(chinBottom)], 0x6e9592, .056);
  beam(m, mirror(chinTop), chinTop, .10, .14, IRON, OCHRE);
  beam(m, mirror(chinBottom), chinBottom, .10, .14, STEEL, 0);
  const p = plane(seen(0, 15, 4.65), seen(40, 15, 4.7), seen(0, 31, 4.9));
  plate(m, p, 0, 16, 25, 9, 6, .18);
  for (const x of [-17, -9, 9, 17]) block(m, ...onPlane(p, ref(x), ref(-120), .023), .039, .035, .026, EDGE, DARK);
  face(m, rect(p, ref(-4), ref(-121), ref(4), ref(-116), .008), OCHRE);
}

function consoles(m: Model, upper: boolean): void {
  const bays = upper ? 12 : 10;
  const p = (i: number, z: number, y: number): Vec => {
    const t = i * 2 / bays - 1;
    return H(t * (upper ? 10.8 : 8.4), (upper ? 9.0 : 7.45) - t * t * (upper ? 2.25 : 4.1) + z,
      y + (upper ? -.53 * t * t : .20 * Math.abs(t)));
  };
  const h = upper ? -2.48 : -3.74;
  for (let i = 0; i < bays; i++) {
    const center = i === bays / 2 || i === bays / 2 - 1;
    if (upper && center) continue;
    const top = center ? h - .46 : h;
    const a = p(i, .64, top), b = p(i + 1, .64, top);
    const c = p(i + 1, 0, top - (upper ? .34 : .46)), d = p(i, 0, top - (upper ? .34 : .46));
    const q = [a, b, c, d];
    face(m, q, center ? STEEL : IRON);
    face(m, [p(i, .90, top + .08), p(i + 1, .90, top + .08), b, a], STEEL);
    const apron = [d, c, p(i + 1, .17, DECK_LOW), p(i, .17, DECK_LOW)];
    face(m, apron, upper ? 0x53564d : PANEL);
    if (upper) {
      strip(m, apron, .051, .949, .22, .71, 0x656456, .018);
      strip(m, apron, .15, .82, .31, .42, OCHRE, .025);
      if (i % 2 === 0) vent(m, apron, .22, .79, .47, 2, .096, .036, DARK, .027);
    }
    strip(m, apron, 0, 1, .11, .19, DARK, .012);
    strip(m, q, 0, 1, .86, 1, EDGE);
    if (center) {
      strip(m, q, .06, .94, .21, .78, IRON, .012);
      strip(m, q, .12, .88, .25, .35, STEEL, .021);
      strip(m, apron, .08, .92, .36, .46, DARK, .014);
      for (const u of [.18, .80]) stud(m, q, u, .50, .047, OCHRE);
      continue;
    }
    strip(m, q, .07, .93, .14, .68, DARK, .012);
    strip(m, q, .11, .42, .25, .42, 0x55a4a8, .022);
    strip(m, q, .48, .71, .25, .42, 0x577271, .022);
    strip(m, q, .78, .87, .26, .46, OCHRE, .022);
    stud(m, q, .95, .54, .039, EDGE);
    if (!upper && (i === 1 || i === bays - 2)) vent(m, apron, .19, .74, .42, 3, .12, .048, DARK, .014);
  }
  for (const i of [bays / 2 - 1, bays / 2 + 1]) {
    const limit = upper ? DECK_LOW : h - .46;
    face(m, [p(i, .64, h), p(i, 0, h - .35), p(i, .17, limit), p(i, .90, limit)], IRON);
  }
}

function floorPanel(m: Model, x0: number, x1: number, z0: number, z1: number, y: number): Vec[] {
  const q = [H(x0, z1, y), H(x1, z1, y), H(x1, z0, y), H(x0, z0, y)];
  face(m, q, DECK);
  return q;
}

function pit(m: Model): void {
  for (const side of [-1, 1]) {
    const p = (x: number, z: number, h: number): Vec => H(side * x, z, h);
    for (const [x0, x1] of [[0, 1.46], [1.46, 5.7], [5.7, 10.5]]) {
      const q = floorPanel(m, side * x0, side * x1, 2.0, 8.6, DECK_LOW);
      strip(m, q, .01, .026, 0, 1, SEAM);
    }
    const landing = [p(1.43, 2.66, LANDING), p(3.4, 2.66, LANDING), p(7.1, 1.24, LANDING), p(1.43, .25, LANDING)];
    face(m, landing, PANEL);
    face(m, [landing[0], landing[1], p(3.4, 2.66, DECK_LOW), p(1.43, 2.66, DECK_LOW)], IRON);
    const rail = [[1.48, 1.44], [1.48, 2.53], [2.46, 2.53], [3.35, 2.53], [4.69, 2.05]];
    rail.forEach(([x, z], i) => {
      beam(m, p(x, z, LANDING - .02), p(x, z, LANDING + .51), .071, .085, IRON, 0);
      if (i) {
        const [a, b] = rail[i - 1];
        beam(m, p(a, b, LANDING + .51), p(x, z, LANDING + .51), .058, .095, STEEL);
        beam(m, p(a, b, LANDING + .24), p(x, z, LANDING + .24), .028, .041, IRON, 0);
      }
    });
    // The inner handrail follows the descent, leaving an open landing at both ends.
    const nosings = [[3.00, LANDING - .39], [4.12, LANDING - 1.02], [5.32, LANDING - 1.61]];
    nosings.forEach(([z, y], i) => {
      const at = p(1.36, z, y + .78);
      beam(m, p(1.36, z, y), at, .054, .058, IRON, 0);
      if (i) {
        const [prev, h] = nosings[i - 1];
        beam(m, p(1.36, prev, h + .78), at, .061, .075, STEEL, SAFETY);
      }
    });
    // Recessed aisle lamps mark the edge of the lowered crew deck.
    for (const z of [4.8, 6.13, 7.43]) block(m, ...p(1.70, z, DECK_LOW + .035), .10, .022, .19, 0x8bbdb1, IRON);
  }
  floorPanel(m, -1.43, 1.43, .22, 2.15, LANDING);
  for (let i = 0; i < 5; i++) {
    const z = 2.15 + i * .72, y = LANDING - i * .394;
    const q = floorPanel(m, -1.43, 1.43, z, z + .72, y);
    face(m, [q[0], q[1], H(1.43, z + .72, y - .394), H(-1.43, z + .72, y - .394)], DARK);
    strip(m, q, .04, .96, .01, .18, STEEL);
    strip(m, q, .05, .95, .19, .36, SEAM);
    for (const u of [.09, .83]) strip(m, q, u, u + .08, .025, .17, SAFETY, .012);
  }
}

function crewChair(m: Model, side: number): void {
  const p = (x: number, z: number, y: number): Vec =>
    H(side * (4.36 + x * .94 - z * .342), 4.77 + z * .94 + x * .342, DECK_LOW + y);
  const box = (w: number, z0: number, z1: number, y: number, height: number, color: number): void => {
    const ring = (h: number): Vec[] => [p(-w, z0, h), p(w, z0, h), p(w, z1, h), p(-w, z1, h)];
    const a = ring(y), b = ring(y + height);
    face(m, b, color);
    join(m, a, b, [IRON, DARK, IRON, STEEL]);
  };
  box(.41, -.30, .42, .01, .15, PANEL);
  box(.19, -.20, .24, .16, .74, IRON);
  box(.52, -.34, .62, .88, .17, RUBBER);
  const back = (x: number, y: number, d = 0): Vec => p(x, -.24 - y * .11 + d, y);
  const shell = [[-.39, 2.47], [.39, 2.47], [.69, 2.25], [.60, 1.23], [.34, .94], [-.34, .94], [-.60, 1.23], [-.69, 2.25]];
  const a = shell.map(([x, y]) => back(x, y)), b = shell.map(([x, y]) => back(x * .9, y, .17));
  face(m, a, PANEL);
  face(m, b, RUBBER);
  join(m, a, b, [EDGE, STEEL, IRON, DARK, DARK, IRON, IRON, STEEL]);
  const service = [back(-.28, 2.30, -.018), back(.28, 2.30, -.018), back(.34, 1.51, -.018), back(-.34, 1.51, -.018)];
  face(m, service, DARK);
  strip(m, service, .22, .78, .13, .22, OCHRE);
  vent(m, service, .21, .79, .42, 3, .12, .052, STEEL, .010);
  for (const u of [.14, .86]) stud(m, service, u, .83, .035, EDGE);
  // The separate padded headrest breaks the silhouette of the armoured seat back.
  beam(m, back(0, 2.40, .11), back(0, 2.73, .15), .078, .080, IRON, 0);
  const rest = [[-.23, 2.87], [.23, 2.87], [.32, 2.77], [.28, 2.59], [-.28, 2.59], [-.32, 2.77]];
  const pad = rest.map(([x, y]) => back(x, y, -.015));
  const cushion = rest.map(([x, y]) => back(x, y, .24));
  face(m, pad, RUBBER);
  face(m, cushion, RUBBER);
  join(m, pad, cushion, [STEEL, IRON, DARK, DARK, DARK, IRON]);
  for (const x of [-.61, .61]) {
    beam(m, p(x, .30, 1.04), p(x, .30, 1.40), .066, .075, IRON, 0);
    beam(m, p(x, -.17, 1.42), p(x, .57, 1.42), .088, .070, DARK, STEEL);
  }
}

function facing(x: number, y: number, z: number, toe: number, rake: number): Plane {
  const [a, b] = seen(x, y, z);
  return plane([a, b, z], [a + 1, b, z + toe], [a, b + 1, z + rake]);
}

function helm(m: Model): Vec[] {
  const lights: Vec[] = [];
  for (const side of [-1, 1]) {
    const pivot = side > 0 ? STICK : THROTTLE;
    block(m, pivot[0], pivot[1] - .16, pivot[2] - .20, .19, .15, .40, PANEL, IRON);
    block(m, pivot[0], pivot[1] - .29, pivot[2] - .19, .22, .044, .38, DARK, STEEL);
    const x = side * 104, y = 221;
    const p = facing(x, y, 1.94, -side * .34, .41);
    plate(m, p, x, y, 53, 33, 7, .24);
    const glass = chamfer(p, x, y, 46, 26, 4, .004);
    join(m, chamfer(p, x, y, 49, 29, 5, .021), glass, [STEEL, EDGE, IRON, DARK, DARK, IRON, IRON, STEEL]);
    face(m, glass, DARK, 0, 0, side > 0 ? 1 : 0);
    const top = rect(p, ref(x - 34), ref(y - 135 - 31), ref(x + 34), ref(y - 135 - 28), .009);
    strip(m, top, .06, .94, 0, 1, OCHRE);
    block(m, ...seen(x, 276, 2.27), .28, .19, .16, IRON, DARK);
    lights.push(seen(x, y, 1.94));
  }
  return lights;
}

const windows = [
  { kind: 'ann', w: 50, h: 15, x: -59, y: 119, z: 6.48 },
  { kind: 'arm', w: 40, h: 15, x: -58, y: 149, z: 5.31, ground: 0x102226 },
  { kind: 'nav', w: 30, h: 30, x: 78, y: 132, z: 6.16 },
  { kind: 'strip', w: 52, h: 5, x: 124, y: 166, z: 4.80 },
] as const;
const instruments: Instrument[] = windows.map(({ kind, w, h, x, y, ...extra }) =>
  ({ kind, w, h, x: ref(x), y: ref(y - 135), ...('ground' in extra ? { ground: extra.ground } : {}) }));

function stations(m: Model) {
  const planes = windows.map(({ x, y, z }) => facing(x, y, z, -Math.sign(x) * .27, .36));
  windows.forEach(({ x, y, w, h }, i) => {
    const p = planes[i];
    plate(m, p, x, y + (i === 1 ? 5 : 0), w / 2 + (i === 1 ? 8 : 6), h / 2 + (i === 1 ? 11 : i === 3 ? 12 : 7), 4, .26);
    instrumentWindow(m, p, instruments[i], FIRST_INSTRUMENT + i, metal, i === 3 ? 1 : 2);
  });
  const jewels = ([['PWR', S_PWR], ['ENG', S_ENG], ['JAM', S_JAM]] as const).map(([label, sig], i) => {
    const x = -78 + i * 19;
    const j = jewelLamp(m, planes[1], { label, sig, ink: 5 + i }, ref(x), ref(x + 8), ref(163 - 135), metal);
    return { ...j, inkColor: hex(0xbbd1c7), bevel: hex(DARK) };
  });

  const x = -128, y = 135, z = 5.95, p = facing(x, y, z, .30, .30);
  plate(m, p, x, y + 7, 31, 33, 10, .37);
  const scope = chamfer(p, x, y, 24, 24, 8, .003);
  join(m, chamfer(p, x, y, 27, 27, 9, .035), scope, [EDGE, STEEL, IRON, DARK, DARK, IRON, IRON, STEEL]);
  face(m, scope, DARK, 0, 0, 2);
  const lampLights: Vec[] = [];
  for (let i = 0; i < 4; i++) {
    const pt = onPlane(p, ref(x + (i - 1.5) * 10), ref(y + 31 - 135), .026);
    block(m, ...pt, .087, .040, .03, DARK, STEEL, i + 1);
    lampLights.push(pt);
  }
  return { jewels, lampLights, scope: seen(x, y, z) };
}

const sight = (x: number, y: number): Vec => [x, y, 8.1 + .19 * y];
const glass = [sight(-1.20, 1.04), sight(1.20, 1.04), sight(1.39, 1.27), sight(1.39, 3.30),
  sight(1.10, 3.55), sight(-1.10, 3.55), sight(-1.39, 3.30), sight(-1.39, 1.27)];
const projector: Vec = [0, -.18, 8.65];

function gunsight(m: Model): void {
  combinerFrame(m, glass, (x, y) => {
    const z = 8.1 / (1 - .19 * y);
    return sight(x * z, y * z);
  }, STEEL, IRON);
  for (const s of [-1, 1]) beam(m, [s * 1.13, -.36, 8.80], sight(s * 1.00, 1.04), .043, .061, IRON, EDGE);
  block(m, 0, -.26, 8.9, .76, .13, .22, IRON, STEEL);
}

const BOW_CUT = [-4, 25, -5, 4, 44, 4] as const;

function prow(): Model {
  const m: Model = [];
  // Replace the extreme forward keel with the same chisel section and hazard stripe in finer plate.
  const s = 150 / 87;
  const ribs = [[25, 3.75, 2.25, .20], [30, 2.85, 1.77, -.20], [35, 1.90, 1.25, -.47],
    [40, .91, .56, -.45], [43.4, .22, .10, -.25]];
  for (const side of [-1, 1]) {
    const section = ([z, w, top, flank]: number[]): Vec[] =>
      [[0, top], [w * .52, top - .26], [w, flank], [w * .68, flank - .70]]
        .map(([x, y]) => H(side * x * s, z * s - 27, (y - 8.4) * s));
    for (let i = 1; i < ribs.length; i++) {
      const a = section(ribs[i - 1]), b = section(ribs[i]);
      for (let j = 0; j < a.length - 1; j++) {
        const q = [a[j], a[j + 1], b[j + 1], b[j]];
        const color = [0x429da9, 0x2e818e, 0x244e56][j];
        face(m, [q[0], q[1], q[2]], color);
        face(m, [q[0], q[2], q[3]], color);
        if (j === 0) strip(m, q, 0, .31, 0, 1, SAFETY, .039);
        strip(m, q, .02, .97, .06, .085, 0x1c434b, .050);
        strip(m, q, .02, .97, .086, .109, 0x7ec1c3, .050);
      }
    }
  }
  return m;
}

const controlPaint = (color: number): number => {
  switch (color) {
    case 0xd3a04d: return STEEL;
    case 0xf2c14e: return EDGE;
    case 0x725035: return IRON;
    case 0x2e2531: return DARK;
    default: return color;
  }
};

export const ossarDestroyer: CockpitDesign = {
  style: { ramp: [0x34302a, 0x544c42, 0x786c5e, 0x9a8e7e], trim: 0xc89a4a,
    glow: CYAN, screen: 0x08181a, motif: 'rivet', head: 'square' },
  pictureSize: [78, 40],
  headReach: 1.35,
  bowCut: BOW_CUT,
  build() {
    const cabin: Model = [];
    // Draw the nearer armour first so it masks the work surfaces and deck behind it.
    const screenLights = helm(cabin);
    for (const side of [-1, 1]) crewChair(cabin, side);
    const { jewels, lampLights, scope } = stations(cabin);
    gunsight(cabin);
    consoles(cabin, false);
    consoles(cabin, true);
    canopy(cabin);
    pit(cabin);
    cabin.sort((a, b) => a.center[2] - b.center[2]);
    const placards = [
      { at: seen(0, 16, 4.60), text: 'OSSAR' },
      { at: seen(124, 157, 4.76), text: 'DRIVE' },
    ].map(p => ({ ...p, ink: hex(0xd6ddca), bevel: hex(DARK) }));
    return {
      cabin, instruments, controls: buildControls(STICK, THROTTLE, controlPaint),
      combiner: glass, projector, placards, jewels, screenLights: [...screenLights, scope], lampLights, displayOff: hex(DARK),
      statusLamps: [
        [hex(0x334f4a), hex(0x8bf6da)], [hex(0x514534), hex(0xffd15b)],
        [hex(0x593c31), hex(0xff7950)], [hex(0x344f50), hex(0x8de6e5)],
      ],
      radar: { diameter: 39, ground: hex(0x0c2426), grid: hex(0x316268), mark: hex(0x64f0ee), glass: hex(0x0e2628) },
      light: {
        shade: shadeTable((color, level) => level < 1 ? mix(hex(0x24211c), color, level)
          : mix(color, hex(0xfff4db), Math.min(1, (level - 1) * .85))),
        spill: hex(0x81e0df), sunRim: hex(0xfff2ce),
      },
      bow: prow(), bowNear: 13,
    };
  },
};

// Bigger ships fly from the destroyer bridge until each gets its own grander room.
export const ossarCruiser: CockpitDesign = ossarDestroyer;
export const ossarBattlecruiser: CockpitDesign = ossarDestroyer;
export const ossarCarrier: CockpitDesign = ossarDestroyer;
export const ossarDreadnought: CockpitDesign = ossarDestroyer;
