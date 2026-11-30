import { hex } from '../../render/color';
import type { Vec } from '../../render/mesh';
import { S_ENG, S_JAM, S_PWR } from '../../ui/cockpit/sig';
import type { Style } from '../../ui/cockpit/kit';
import { at, block, bowTransform, buildControls, combinerFrame, face, FIRST_INSTRUMENT, F_REF,
  instrumentWindow, jewelLamp, join, lamp, onPlane, onQuad, pane, plane, radarDish, rect, rib, ribPath,
  screenHousing, shadeTable, slab, strip, stud, vent, type CockpitDesign, type Instrument,
  type Model, type Plane } from './kit';

const RED = 0x862a40, RED_L = 0xb95561, RED_D = 0x592332;
const STEEL = 0x4a414e, STEEL_L = 0x8c7886, DARK = 0x241b26, INK = 0x130f18;
const COPPER = 0xc47752, AMBER = 0xf5b475;
const metal = { panel: RED, iron: STEEL, bronze: RED_D, gold: COPPER, gilt: AMBER,
  ivory: STEEL_L, bevel: RED_L, seam: INK, dark: DARK };

const style: Style = {
  ramp: [0x24080c, 0x461018, 0x701c26, 0xa83434], trim: 0xff8a3a, glow: 0xffb030,
  screen: 0x180406, motif: 'chitin', head: 'antenna',
};
const pictureSize = [88, 42] as const;

type Point = readonly [x: number, y: number, depth: number];
interface Seat {
  cls: number;
  frame: number;
  deck: readonly Point[];
  portClaw: readonly Point[];
  rightClaw: readonly Point[];
  screen: readonly [x: number, top: number, bottom: number, depth: number, toe: number];
  radar: Point;
  rack: Point;
  controls: readonly [stick: Point, throttle: Point];
  label: string;
  fittings: (m: Model) => void;
  bow: { eye: readonly [y: number, z: number, scale: number]; stations: readonly BowStation[] };
}
type BowStation = readonly [y: number, port: number, inner: number, crown: number];

const p = (x: number, y: number, z: number): Vec => [(x - 240) * z / F_REF, (135 - y) * z / F_REF, z];
const pt = ([x, y, z]: Point): Vec => p(x, y, z);
const beam = (m: Model, a: Vec, b: Vec, w: number, d: number, c = RED, edge = RED_L): void =>
  rib(m, a, b, w, d, c, edge, [STEEL_L, DARK, RED_D], INK);
const depth = ([x, y, z]: Vec, d: number): Vec => [x, y, z + d];

/** Triangular panes avoid twisted quads where the raked canopy wraps in 3D. */
function quadPane(m: Model, a: Vec, b: Vec, c: Vec, d: Vec, tint: number, opacity: number): void {
  pane(m, [a, b, c], tint, opacity);
  pane(m, [a, c, d], tint, opacity);
}

/** Chitin spurs along the cabin-facing underside of a canopy brow segment. */
function chitinTeeth(m: Model, a: Vec, b: Vec, count: number, drop: number): void {
  for (let k = 0; k < count; k++) {
    const q0 = at(a, b, (k + .12) / count), q1 = at(a, b, (k + .88) / count), mid = at(q0, q1, .5);
    const tip: Vec = [mid[0], mid[1] - drop, mid[2] - .02];
    face(m, [q0, mid, tip], RED);
    face(m, [mid, q1, tip], COPPER);
  }
}

/**
 * Raked wrap-around canopy: the main struts start wide at the outer corners of the dash coaming and sweep
 * forward-and-up (inward on screen) to a pointed Vex blade crown ahead of the pilot, while overhead ribs
 * and skylights slope down from above the pilot's head to meet the brow and angled side panes wrap aft.
 */
function canopy(m: Model, seat: Seat): void {
  const { cls, frame: w } = seat;
  const glass = 0x5698a2, sideGlass = 0x5c8a9b, skyGlass = 0x4c7f92, glint = 0xa4dad8;
  const base = p(240, 214, 3.04);

  // Main converging forward arch: port shoulder sits a touch higher for Vex's asymmetric blade silhouette.
  const l0 = p(40 + cls * 8, 152, 2.98), l1 = p(64 + cls * 14, 96, 2.82), l2 = p(136 + cls * 10, 36 + cls * 3, 2.50);
  const r0 = p(442 - cls * 8, 158, 2.98), r1 = p(416 - cls * 14, 102, 2.82), r2 = p(342 - cls * 10, 42 + cls * 3, 2.50);
  const apex = p(232 + cls * 3, 13 + cls * 4, 2.36);

  // Forward windscreen panes fanned from the coaming base, plus subtle reflection streaks on the raked glass.
  const arch = [l0, l1, l2, apex, r2, r1, r0];
  for (let i = 1; i < arch.length; i++) {
    const upper = i === 3 || i === 4;
    pane(m, [arch[i - 1], arch[i], base], glass, upper ? .042 : .055);
  }
  const dropY = ([x, y, z]: Vec, dy: number): Vec => [x, y - dy, z];
  pane(m, [at(l2, apex, .16), at(l2, apex, .86), dropY(at(l2, apex, .84), .03), dropY(at(l2, apex, .18), .03)], glint, .20);
  pane(m, [at(apex, r2, .14), at(apex, r2, .84), dropY(at(apex, r2, .82), .03), dropY(at(apex, r2, .16), .03)], glint, .18);

  // Main converging A-pillars and pointed canopy brow.
  ribPath(m, [l0, l1, l2, apex], w, .062, RED, COPPER, [STEEL_L, DARK, RED_D], INK);
  ribPath(m, [r0, r1, r2, apex], w, .062, RED, COPPER, [STEEL_L, DARK, RED_D], INK);
  for (const j of [l1, l2, apex, r2, r1])
    block(m, j[0], j[1], j[2] - .068, w * .48, w * .44, .022, COPPER, RED_D);

  // Chitin-toothed brow collar on the fighter and transport, plus a dorsal sensor pod at the crown.
  if (cls !== 1) {
    chitinTeeth(m, l2, apex, 3, cls === 0 ? .068 : .082);
    chitinTeeth(m, apex, r2, 3, cls === 0 ? .068 : .082);
  }
  block(m, apex[0], apex[1] + .02, apex[2] - .06, w * .85, w * .65, .04, RED_D, COPPER);

  // Overhead canopy ribs and raked skylight glass sloping down from above the pilot's head to the brow.
  const ol = p(172 + cls * 6, -32, 1.46), oc = p(235 + cls * 2, -36, 1.40), or = p(302 - cls * 6, -32, 1.46);
  quadPane(m, ol, oc, apex, l2, skyGlass, .12);
  quadPane(m, oc, or, r2, apex, skyGlass, .12);
  pane(m, [at(ol, l2, .50), at(oc, apex, .56), at(oc, apex, .63), at(ol, l2, .57)], glint, .19);
  pane(m, [at(oc, apex, .62), at(or, r2, .56), at(or, r2, .63), at(oc, apex, .69)], glint, .16);
  beam(m, ol, l2, w * .78, .048, RED_D, COPPER);
  beam(m, oc, apex, w * .90, .054, RED, RED_L);
  beam(m, or, r2, w * .78, .048, RED_D, COPPER);

  // Wrap-around side panes angling back past the pilot's shoulders, tailored by hull class.
  const lw = p(-52, 158, 1.82), rw = p(532, 164, 1.82);
  beam(m, lw, l0, w * 1.1, .065, RED_D, COPPER);
  beam(m, rw, r0, w * 1.1, .065, RED_D, COPPER);

  if (cls === 0) {
    // Fighter: open bubble wrap with upward-sweeping shoulder bars and full overhead side glass.
    const lu = p(-48, 42, 1.88), ru = p(528, 50, 1.88);
    const lo = p(48, -28, 1.54), ro = p(432, -28, 1.54);
    quadPane(m, lw, l0, l1, lu, sideGlass, .075);
    quadPane(m, lu, l1, l2, lo, skyGlass, .095);
    quadPane(m, lo, l2, ol, p(110, -30, 1.50), skyGlass, .10);
    quadPane(m, r0, rw, ru, r1, sideGlass, .075);
    quadPane(m, r1, ru, ro, r2, skyGlass, .095);
    quadPane(m, r2, ro, p(370, -30, 1.50), or, skyGlass, .10);
    beam(m, lu, l1, w * .76, .048, RED, COPPER);
    beam(m, ru, r1, w * .76, .048, RED, COPPER);
  } else if (cls === 1) {
    // Shuttle: courier wrap-around quarter posts, upward-sloping side brows and outer skylight panes.
    const lq0 = p(10, 146, 2.40), lq1 = p(64, 54, 2.16), lu = p(-48, 78, 1.70), lo = p(96, -28, 1.52);
    const rq0 = p(470, 152, 2.40), rq1 = p(416, 60, 2.16), ru = p(528, 84, 1.70), ro = p(384, -28, 1.52);
    quadPane(m, lq0, l0, l1, at(lq0, lq1, .52), sideGlass, .075);
    quadPane(m, at(lq0, lq1, .52), l1, l2, lq1, sideGlass, .08);
    quadPane(m, lw, lq0, lq1, lu, sideGlass, .09);
    quadPane(m, lo, ol, l2, lq1, skyGlass, .105);
    quadPane(m, r0, rq0, at(rq0, rq1, .52), r1, sideGlass, .075);
    quadPane(m, r1, at(rq0, rq1, .52), rq1, r2, sideGlass, .08);
    quadPane(m, rq0, rw, ru, rq1, sideGlass, .09);
    quadPane(m, or, ro, rq1, r2, skyGlass, .105);
    beam(m, lq0, lq1, w * .85, .052, RED_D, COPPER);
    beam(m, rq0, rq1, w * .85, .052, RED_D, COPPER);
    beam(m, lu, lq1, w * .82, .050, RED_D, RED_L);
    beam(m, lq1, l2, w * .88, .054, RED, COPPER);
    beam(m, l1, at(lq0, lq1, .52), w * .65, .042, STEEL, COPPER);
    beam(m, rq1, ru, w * .82, .050, RED_D, RED_L);
    beam(m, r2, rq1, w * .88, .054, RED, COPPER);
    beam(m, at(rq0, rq1, .52), r1, w * .65, .042, STEEL, COPPER);
    beam(m, lo, lq1, w * .72, .046, RED_D, COPPER);
    beam(m, ro, rq1, w * .72, .046, RED_D, COPPER);
  } else {
    // Transport: heavy raked cab with twin eyebrow skylights, sloped armoured outer ceiling and split side glass.
    const ls = p(48, 66, 2.08), lu = p(-48, 92, 1.66), lm = p(-48, 126, 1.74), lo = p(-36, -24, 1.48);
    const rs = p(432, 72, 2.08), ru = p(528, 98, 1.66), rm = p(528, 132, 1.74), ro = p(516, -24, 1.48);
    quadPane(m, lw, l0, l1, lm, sideGlass, .085);
    quadPane(m, lm, l1, l2, ls, sideGlass, .08);
    pane(m, [lm, ls, lu], sideGlass, .09);
    quadPane(m, r0, rw, rm, r1, sideGlass, .085);
    quadPane(m, r1, rm, rs, r2, sideGlass, .08);
    pane(m, [rm, ru, rs], sideGlass, .09);
    // Sloped armoured ceiling plates flanking the twin overhead skylights.
    const roofL = [lo, ol, l2, ls], roofR = [or, ro, rs, r2];
    face(m, [roofL[0], roofL[1], roofL[2]], RED_D);
    face(m, [roofL[0], roofL[2], roofL[3]], RED_D);
    strip(m, roofL, .06, .94, .82, .92, STEEL, .008);
    face(m, [roofR[0], roofR[1], roofR[2]], RED_D);
    face(m, [roofR[0], roofR[2], roofR[3]], RED_D);
    strip(m, roofR, .06, .94, .82, .92, STEEL, .008);
    beam(m, lu, ls, w * .90, .056, RED_D, COPPER);
    beam(m, ls, l2, w * .95, .058, RED, RED_L);
    beam(m, lm, l1, w * .72, .046, STEEL, COPPER);
    beam(m, rs, ru, w * .90, .056, RED_D, COPPER);
    beam(m, r2, rs, w * .95, .058, RED, RED_L);
    beam(m, r1, rm, w * .72, .046, STEEL, COPPER);
    for (const j of [ls, rs]) block(m, j[0], j[1], j[2] - .062, w * .46, w * .42, .022, COPPER, RED_D);
  }
}

function dashboard(m: Model, seat: Seat): void {
  for (let i = 1; i < seat.deck.length; i++) {
    const a = pt(seat.deck[i - 1]), b = pt(seat.deck[i]);
    const front = ([x, y, z]: Vec): Vec => [x * .84, y - .43, z - .39];
    const lip = [a, b, front(b), front(a)];
    face(m, lip, i % 2 ? STEEL : RED_D);
    beam(m, a, b, .030, .040, DARK, RED_L);
    strip(m, lip, .04, .96, .14, .20, RED);
    strip(m, lip, .04, .96, .20, .23, INK);
    stud(m, lip, .12, .32, .014, STEEL_L);
    stud(m, lip, .89, .32, .014, STEEL_L);
    const drop = ([x, y, z]: Vec): Vec => [x, y - .8, z + .01];
    face(m, [front(a), front(b), drop(front(b)), drop(front(a))], DARK);
  }
  for (const hull of [seat.portClaw, seat.rightClaw]) {
    // The claw is broken into folds where its sides change direction, like the skin of the hull.
    const [a, b, c, d, e, f] = hull.map(([x, y, z]) => p(x, y, 1.88 + z * .37));
    const cheek = [c, d, e, f];
    face(m, [a, b, f], RED);
    face(m, [b, c, f], RED_D);
    face(m, [f, c, e], STEEL);
    face(m, [c, d, e], RED_D);
    beam(m, a, b, .034, .06, RED_D);
    beam(m, b, c, .026, .05, RED_D);
    beam(m, c, d, .026, .05, RED_D);
    const inset = [.20, .37, .75, .89].map((u, i) => onQuad(cheek, u, i === 0 || i === 3 ? .35 : .65, .024));
    face(m, [inset[0], inset[1], inset[2]], DARK);
    face(m, [inset[0], inset[2], inset[3]], DARK);
    vent(m, cheek, .62, .88, .69, 4, .047, .025, INK, .025);
  }
}

function fighterFittings(m: Model): void {
  const P = plate(m, [24, 172, 1.94], 44, 46, .21, -.11, DARK);
  const q = rect(P, -237, 20, -202, 56, .006);
  strip(m, q, .04, .94, .05, .14, STEEL_L);
  vent(m, q, .07, .90, .18, 5, .135, .071, INK, .009);
  for (const v of [.13, .85]) stud(m, q, .91, v, .012, STEEL_L);
}

function shuttleFittings(m: Model): void {
  // The courier's second operator gets a shallow wing console and a padded shoulder rest.
  const top = [p(432, 156, 1.89), p(539, 139, 1.93), p(525, 205, 1.52), p(443, 191, 1.62)];
  face(m, [top[0], top[1], top[2]], STEEL);
  face(m, [top[0], top[2], top[3]], STEEL);
  beam(m, top[0], top[1], .036, .067, DARK);
  beam(m, top[3], top[2], .035, .073, RED_D);
  const fascia = [top[3], top[2], p(524, 235, 1.56), p(445, 222, 1.65)];
  face(m, fascia, RED_D);
  vent(m, fascia, .10, .57, .27, 3, .17, .10, INK, .010);
  for (let i = 0; i < 3; i++) {
    const [x, y, z] = onQuad(top, .30 + i * .11, .51, .04);
    block(m, x, y, z, .021, .028, .020, STEEL_L, DARK);
    block(m, x, y + .019, z - .019, .013, .009, .007, i === 0 ? 0x73b6b7 : COPPER, STEEL);
  }
  const q = [p(439, 252, 1.24), p(462, 219, 1.27), p(503, 218, 1.30),
    p(530, 242, 1.29), p(543, 306, 1.27), p(429, 309, 1.19)];
  const P = plane(q[0], q[1], q[2]);
  const shape = q.map(([x, y, z]) => onPlane(P, F_REF * x / z, -F_REF * y / z));
  face(m, shape, DARK);
  join(m, shape, shape.map(v => depth(v, .14)), [STEEL, RED_D, DARK]);
  const pad = rect(P, 220, 95, 267, 150, .011);
  beam(m, shape[1], shape[2], .016, .020, STEEL_L, RED_L);
  face(m, pad, 0x514651);
  strip(m, pad, .12, .17, .07, .82, 0x72606b);
}

function cargoFittings(m: Model): void {
  // A grab rail mounted on the port canopy brow and an interlock bank inboard of the stick.
  const a = p(64, 62, 2.02), b = p(146, 45, 2.36);
  beam(m, a, b, .022, .030, DARK, STEEL_L);
  for (const v of [a, b]) {
    const [x, y, z] = v;
    block(m, x, y + .032, z + .05, .022, .032, .042, RED_D, COPPER);
  }
  const P = plate(m, [358, 255, 1.38], 96, 22, -.13, -.045, DARK);
  const panel = rect(P, 73, 112, 161, 128, .008);
  strip(m, panel, .02, .97, .13, .22, RED_L);
  for (let i = 0; i < 7; i++) {
    const u = 78 + i * 11.5;
    face(m, rect(P, u, 119, u + 8.5, 125, .010), INK);
    face(m, rect(P, u + 1, 120, u + 7.5, 124, .014), i < 4 ? 0x71a58e : i === 4 ? COPPER : STEEL);
  }
  for (const u of [.04, .95]) stud(m, panel, u, .40, .012, STEEL_L);
}

function screens(m: Model, seat: Seat): Vec[] {
  const [x, y0, y1, z, toe] = seat.screen;
  return [y0, y1].map((y, i) => {
    const c = p(x + i * 4, y, z);
    const glass = (u: number, v: number, d: number): Vec =>
      [c[0] - u * .47 + v * .035, c[1] - v * .46 + u * .035,
        z + (d + .13) * .38 - u * toe - v * .092];
    screenHousing(m, glass, i === 0 ? 0 : 1, [.94, .58], metal);
    return c;
  });
}

function scope(m: Model, [x, y, z]: Point): { light: Vec; lamps: Vec[] } {
  const P = plane(p(x, y, z), p(x + 20, y, z + .055), p(x, y + 20, z - .085));
  const point = (u: number, v: number, d: number): Vec => onPlane(P, x - 240 + u, y - 135 + v, d);
  const ring = (r: number, d: number): Vec[] => Array.from({ length: 12 }, (_, i) => {
    const a = i * Math.PI / 6;
    return point(r * Math.cos(a), r * Math.sin(a), d);
  });
  const glass = [point(-21, -21, 0), point(21, -21, 0), point(21, 21, 0), point(-21, 21, 0)];
  radarDish(m, ring(28, -.11), ring(25, .035), ring(20.5, .005), glass,
    [RED, STEEL, DARK], [COPPER, STEEL_L, RED_D, STEEL]);
  const lamps = [-15, -5, 5, 15].map((d, i) => {
    const v = point(d, 26, .036);
    lamp(m, v, [.016, .011, .010], DARK, STEEL, i + 1);
    return v;
  });
  return { light: point(0, 0, .03), lamps };
}

function plate(m: Model, [x, y, z]: Point, w: number, h: number, toe: number, tilt: number, color = STEEL): Plane {
  const P = plane(p(x, y, z), p(x + 40, y, z + toe), p(x, y + 30, z + tilt));
  const bounds = [x - 240 - w / 2, y - 135 - h / 2, x - 240 + w / 2, y - 135 + h / 2] as const;
  const q = rect(P, ...bounds, 0);
  slab(m, q, rect(P, ...bounds, -.14), color, metal);
  return P;
}

function sight(m: Model, z: number): { combiner: Vec[]; projector: Vec } {
  const foot = .025, lean = .12;
  const glass = (x: number, y: number): Vec => [x, y, z + (y - foot) * lean];
  const g = [glass(-.35, foot), glass(.36, foot), glass(.431, .21), glass(.43, .54),
    glass(.29, .77), glass(-.30, .80), glass(-.45, .61), glass(-.46, .22)];
  combinerFrame(m, g, (x, y) => {
    const d = (z - foot * lean) / (1 - y * lean);
    return glass(x * d, y * d);
  }, STEEL_L, RED_D);
  block(m, 0, -.42, z + .13, .235, .093, .16, DARK, RED_D);
  block(m, 0, -.324, z + .09, .145, .014, .111, STEEL, COPPER);
  for (const s of [-1, 1]) {
    beam(m, glass(s * .35, foot), [s * .21, -.34, z + .07], .014, .027, STEEL, COPPER);
    beam(m, [s * .20, -.49, z + .27], [s * .38, -.97, 1.99], .029, .045, DARK, RED_D);
  }
  return { combiner: g, projector: [0, -.376, z - .031] };
}

const tip = Math.atan(.32 * Math.tan(40 * Math.PI / 180));
const cab = bowTransform(tip);

/** The port sickle's exposed foredeck, measured in hull cells from the pivot. */
function bow(seat: Seat): Model {
  const m: Model = [];
  const { eye: [ey, ez, scale], stations } = seat.bow;
  const hull = (x: number, y: number, z: number): Vec => cab(x * scale, (y - ey) * scale, z * scale - ez);
  const section = ([y, l, r, z]: BowStation): Vec[] => [
    hull(l, y, z - .35), hull(l + (r - l) * .22, y, z),
    hull(l + (r - l) * .69, y, z + .09), hull(r, y, z - .47),
  ];
  for (let i = 1; i < stations.length; i++) {
    const a = section(stations[i - 1]), b = section(stations[i]);
    for (let j = 0; j < 3; j++) {
      const q = [a[j], a[j + 1], b[j + 1], b[j]];
      const c = [0x512536, 0xe24d61, 0xb3324f][j];
      // A tapered bend twists the quads, so split the surface at each bend.
      face(m, [q[0], q[1], q[2]], c);
      face(m, [q[0], q[2], q[3]], c);
      strip(m, q, 0, 1, .72, .80, 0x5a2335, .018);
      strip(m, q, 0, 1, .80, .88, 0xff6b73, .018);
      if (j === 1) strip(m, q, .12, .19, 0, 1, 0xff8d8b, .022);
    }
    const lower = ([x, y, z]: Vec): Vec => [x, y - .38, z + .05];
    face(m, [a[3], b[3], lower(b[3])], 0x902b43);
    face(m, [a[3], lower(b[3]), lower(a[3])], 0x902b43);
  }
  // The shorter prong sits closer to the centerline and emerges from under the glare shield.
  const span = stations[stations.length - 1][0] - ey, lift = seat.cls === 0 ? .24 : 0;
  const nose = [
    [ey + .42, -.92, 2.60, stations[0][3] + .16 + lift],
    [ey + 1.06, -.72, 2.44, stations[0][3] + .12 + lift],
    [ey + span * .51, -.19, 2.34, stations[0][3] - .15 + lift],
    [ey + span * .76, .54, 2.02, stations[stations.length - 1][3] - .14 + lift],
    [ey + span * .88, 1.36, 1.41, stations[stations.length - 1][3] - .52 + lift],
  ] as const;
  for (let i = 1; i < nose.length; i++) {
    const a = section(nose[i - 1]), b = section(nose[i]);
    for (let j = 0; j < 3; j++) {
      const q = [a[j], a[j + 1], b[j + 1], b[j]], c = [0xa8334e, 0x6b283a, 0xc24255][j];
      face(m, [q[0], q[1], q[2]], c);
      face(m, [q[0], q[2], q[3]], c);
      strip(m, q, 0, 1, .62, .69, 0x3d2230, .022);
      strip(m, q, 0, 1, .69, .76, j === 1 ? 0x9c4858 : 0xdc626a, .022);
      if (j === 1) strip(m, q, .75, .82, 0, 1, 0xc45260, .024);
    }
  }
  return m;
}

function status(m: Model, seat: Seat): Instrument[] {
  const [x, y, z] = seat.rack;
  // One folded shell ties the raised ARM hood and the lower map rack into the starboard claw.
  const P = plane(p(x, y, z + .19), p(x + 40, y, z + .08), p(x, y + 30, z + .10));
  const atRack = (u: number, v: number, lift = 0): Vec => onPlane(P, x - 240 + u, y - 135 + v, lift);
  const hood = [[-76, -39], [-34, -43], [-13, -23], [-49, 2], [-71, -7]]
    .map(([u, v]) => atRack(u, v, .024));
  const q = [atRack(-47, -23), atRack(26, -23), atRack(48, 1), atRack(55, 64), atRack(-37, 72), atRack(-52, 14)];
  for (const [skin, color] of [[hood, RED_D], [q, STEEL]] as const) {
    face(m, skin, color);
    join(m, skin, skin.map(v => depth(v, .12)), [RED_D, DARK, STEEL]);
  }
  beam(m, hood[0], hood[1], .018, .036, RED_D);
  beam(m, q[0], q[1], .016, .033, RED_D);
  beam(m, q[1], q[2], .016, .033, RED_D);
  const edge = [q[2], q[3], atRack(46, 64), atRack(39, 1)];
  vent(m, edge, .20, .75, .25, 4, .10, .042, INK, .008);

  const sights: readonly [Instrument['kind'], number, number, Point, number, number][] = [
    ['arm', 40, 15, [x - 49, y - 28, z - .11], -.072, -.07],
    ['nav', 30, 30, [x, y, z], -.12, -.09],
    ['ann', 50, 15, [x + 6, y + 32, z - .025], -.12, -.07],
    ['strip', 52, 5, [seat.screen[0] + 2, (seat.screen[1] + seat.screen[2]) / 2 + 3, seat.screen[3] - .13], .10, -.04],
  ];
  return sights.map(([kind, w, h, pos, toe, tilt], i) => {
    const P = plate(m, pos, w + 10, h + 9, toe, tilt, i === 3 ? RED_D : STEEL);
    const ins: Instrument = { kind, w, h, x: pos[0] - 240, y: pos[1] - 135 };
    instrumentWindow(m, P, ins, FIRST_INSTRUMENT + i, metal, i === 3 ? 1 : 2);
    return ins;
  });
}

/** Warm umber cabin shade keeps the human brown leather gloves warm and rich rather than cool grey-blue. */
function warmShade(c: number, f: number): number {
  if (f === 1) return (c | 0xff000000) >>> 0;
  let r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255;
  if (f < 1) {
    const s = .12 * (1 - f);
    r = Math.round(r * f ** .8) + (52 - Math.round(r * f ** .8)) * s;
    g = Math.round(g * f) + (34 - Math.round(g * f)) * s;
    b = Math.round(b * f ** 1.3) + (20 - Math.round(b * f ** 1.3)) * s;
  } else {
    const s = Math.min(1, (f - 1) * .85);
    r += (255 - r) * s;
    g += (244 - g) * s;
    b += (222 - b) * s;
  }
  return (0xff000000 | (Math.min(255, Math.max(0, Math.round(b))) << 16) |
    (Math.min(255, Math.max(0, Math.round(g))) << 8) | Math.min(255, Math.max(0, Math.round(r)))) >>> 0;
}

function build(seat: Seat): ReturnType<CockpitDesign['build']> {
  const cabin: Model = [];
  canopy(cabin, seat);
  dashboard(cabin, seat);
  const screenLights = screens(cabin, seat);
  const radar = scope(cabin, seat.radar);
  const instruments = status(cabin, seat);
  const x = seat.screen[0] - 2, y = seat.screen[1] - 40;
  const bank = plate(cabin, [x, y, seat.screen[3] - .015], 82, 15, .10, -.045, RED_D);
  const jewels = ([['PWR', S_PWR], ['ENG', S_ENG], ['JAM', S_JAM]] as const).map(([label, sig], i) => {
    const u = x - 240 - 32 + i * 25;
    return { ...jewelLamp(cabin, bank, { label, sig, ink: 5 + i }, u, u + 11, y - 135, metal),
      inkColor: hex(AMBER), bevel: hex(INK) };
  });
  const [rx, ry, rz] = seat.rack;
  const tag = plate(cabin, [rx + 6, ry + (seat.fittings === cargoFittings ? 53 : 60), rz - .1], 66, 14, -.14, -.08, RED_D);
  const at = onPlane(tag, rx - 234, ry - (seat.fittings === cargoFittings ? 82 : 75), .009);
  const [stick, throttle] = seat.controls;
  seat.fittings(cabin);
  // The grips and gloves sit on independent side ledges in the lower corners, clear of the screens.
  for (const [x, y, z] of seat.controls) {
    const q = [p(x - 35, y + 3, z + .24), p(x + 35, y + 5, z + .24),
      p(x + 38, y + 37, z - .14), p(x - 37, y + 36, z - .14)];
    face(cabin, [q[0], q[1], q[2]], STEEL);
    face(cabin, [q[0], q[2], q[3]], RED_D);
    beam(cabin, q[1], q[2], .019, .034, RED, RED_L);
  }
  return {
    cabin, bow: bow(seat), bowNear: 2.65, ...sight(cabin, 1.71), instruments, jewels,
    controls: buildControls(pt(stick), pt(throttle), c => {
      if (c === 0xd3a04d) return COPPER;
      if (c === 0xf2c14e) return AMBER;
      return c === 0x725035 ? RED_D : c;
    }),
    placards: [{ at, text: seat.label, ink: hex(0xe7aaa0), bevel: hex(INK) }],
    screenLights: [...screenLights, radar.light], lampLights: radar.lamps,
    statusLamps: [
      [hex(RED_D), hex(0x8af5e4)], [hex(DARK), hex(0xffc269)],
      [hex(RED_D), hex(0xff7263)], [hex(DARK), hex(0x9dffa0)],
    ],
    displayOff: hex(INK),
    radar: { diameter: 39, ground: hex(0x211219), grid: hex(0x9c5346), mark: hex(0xffbd78), glass: hex(0x211219) },
    light: { shade: shadeTable(warmShade), spill: hex(0xc86352), sunRim: hex(0xffdccb) },
  };
}

export const vexFighter: CockpitDesign = {
  style, pictureSize, bowCut: [-7, 5.5, -3, 3.5, 11, 3],
  build: () => build({
    cls: 0, frame: .044,
    deck: [[-40, 184, 2.29], [140, 198, 2.06], [220, 213, 1.99], [312, 216, 2.16], [517, 188, 2.46]],
    portClaw: [[-28, 130, 1.95], [144, 130, 1.65], [214, 158, 1.55], [234, 225, 1.38], [190, 302, 1.12], [-34, 288, .98]],
    rightClaw: [[506, 144, 1.90], [398, 150, 1.64], [330, 169, 1.56], [308, 222, 1.30], [344, 294, 1.12], [510, 300, .98]],
    screen: [124, 163, 224, 1.59, .103], radar: [202, 192, 1.75], rack: [358, 177, 1.53],
    controls: [[454, 265, .92], [16, 270, .93]], label: 'FLIGHT', fittings: fighterFittings,
    bow: { eye: [5, 1.914, 1], stations: [[5.5, -6.5, -3.6, .97], [7.15, -5.25, -2.85, 1.03],
      [8.55, -4.47, -2.55, 1.10], [9.7, -3.68, -1.65, .94], [10.55, -2.52, -2.07, .58]] },
  }),
};

export const vexShuttle: CockpitDesign = {
  style, pictureSize, bowCut: [-7.5, 6.15, -3.5, 3.5, 12, 3.5],
  build: () => build({
    cls: 1, frame: .052,
    deck: [[-42, 176, 2.52], [148, 192, 2.34], [214, 212, 2.08], [322, 212, 2.32], [506, 184, 2.55]],
    portClaw: [[-34, 133, 2.00], [146, 132, 1.72], [214, 159, 1.60], [232, 224, 1.44], [188, 300, 1.18], [-32, 292, 1.15]],
    rightClaw: [[512, 154, 1.95], [412, 155, 1.74], [334, 174, 1.62], [306, 234, 1.34], [352, 301, 1.22], [518, 298, 1.42]],
    screen: [124, 165, 226, 1.64, .112], radar: [202, 195, 1.79], rack: [356, 182, 1.59],
    controls: [[454, 265, .92], [16, 270, .93]], label: 'COURIER', fittings: shuttleFittings,
    bow: { eye: [5.6, 1.463, 1], stations: [[6.4, -6.55, -3.9, .51], [8.1, -6.2, -3.7, .58],
      [9.55, -5.08, -2.61, .58], [10.65, -4.29, -2.08, .52], [11.55, -3.48, -2.78, .37]] },
  }),
};

export const vexTransport: CockpitDesign = {
  style, pictureSize, bowCut: [-10, 8.5, -4, 3.5, 16.3, 4],
  build: () => build({
    cls: 2, frame: .064,
    deck: [[-43, 174, 2.54], [142, 188, 2.36], [216, 215, 2.16], [326, 215, 2.26], [520, 182, 2.58]],
    portClaw: [[-38, 128, 2.02], [146, 131, 1.74], [216, 157, 1.62], [234, 222, 1.46], [190, 312, 1.14], [-34, 291, 1.12]],
    rightClaw: [[524, 140, 1.98], [418, 152, 1.78], [332, 172, 1.64], [305, 235, 1.44], [340, 308, 1.24], [536, 310, 1.18]],
    screen: [124, 161, 223, 1.66, .118], radar: [202, 194, 1.80], rack: [358, 176, 1.60],
    controls: [[454, 265, .92], [16, 270, .93]], label: 'LOAD OPS', fittings: cargoFittings,
    bow: { eye: [8, 1.629, 16 / 15], stations: [[8.5, -9.65, -6.72, .06], [10.2, -8.46, -6.2, .09],
      [12.3, -7.53, -5.09, .13], [13.85, -6.02, -3.37, .16], [15.03, -4.76, -3.11, .08], [15.85, -4.21, -3.74, -.13]] },
  }),
};
