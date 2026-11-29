import { hex, shade } from '../../render/color';
import type { Vec } from '../../render/mesh';
import { S_ENG, S_JAM, S_PWR } from '../../ui/cockpit/sig';
import type { Style } from '../../ui/cockpit/kit';
import { at, block, bowTransform, buildControls, combinerFrame, face, FIRST_INSTRUMENT, F_REF,
  instrumentWindow, jewelLamp, join, lamp, onPlane, onQuad, pane, plane, radarDish, rect, rib,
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
  roof: readonly Point[];
  port: Point;
  post: readonly [Point, Point];
  return?: readonly [Point, Point];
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
const corner = (m: Model, q: Vec[], color: number): void => {
  slab(m, q, q.map(v => depth(v, .12)), color, metal, false);
};

function canopy(m: Model, seat: Seat): void {
  const { roof, frame, post } = seat;
  const back = ([x, y, z]: Vec): Vec => [x * .77, y + .27, z - .57];
  const roofSkin = ([x, y, z]: Vec): Vec => [x * 1.23, y + 1.45, z - .04];
  for (let j = 1; j < roof.length; j++) {
    const [x0, y0, z0] = roof[j - 1], [x1, y1, z1] = roof[j];
    const a = p(x0, y0, z0), b = p(x1, y1, z1);
    const liner = [a, b, back(b), back(a)];
    face(m, [liner[3], liner[2], roofSkin(liner[2]), roofSkin(liner[3])], DARK);
    if (frame > .06) {
      const q = [at(a, b, .09), at(a, b, .91), at(back(a), back(b), .91), at(back(a), back(b), .09)];
      strip(m, q, 0, 1, .52, .83, RED_D);
      strip(m, q, 0, 1, .50, .54, RED_L);
    }
    face(m, liner, STEEL);
    beam(m, a, b, frame, .083);
    beam(m, back(a), back(b), frame * .6, .055, RED_D, 0);
    // Rectangular teeth belong to the glazing channel. The roof liner is continuous sheet metal.
    const count = Math.round((x1 - x0) / 31);
    for (let i = 0; i < count; i++) {
      const u = (i + .5) / count;
      const v = at(a, b, u);
      const q = [v, at(a, b, u + .20 / count)];
      const end = (w: Vec): Vec => [w[0] - .025, w[1] - frame * 2.05, w[2] - .04];
      const tooth = [q[0], q[1], end(q[1]), end(q[0])];
      corner(m, tooth, RED_D);
      stud(m, liner, u, .23, .021, STEEL_L);
      if (j === roof.length - 1) strip(m, liner, u - .08, u - .07, .18, .88, INK);
    }
  }
  const left = pt(seat.port), leftTop = pt(roof[0]), a = pt(post[0]), b = pt(post[1]);
  // The port post closes against the outer skin above the side light.
  const shoulder = ([x, y, w]: Vec): Vec => [x - 1.8, y + .29, w - .24];
  const shell = [leftTop, left, shoulder(left), shoulder(leftTop)];
  face(m, shell, STEEL);
  const above = ([x, y, w]: Vec): Vec => [x, y + 2, w];
  face(m, [leftTop, shell[3], above(shell[3]), above(leftTop)], DARK);
  // Close the end of the header where its lining meets the side skin.
  const lining = back(leftTop), crown = roofSkin(lining);
  face(m, [leftTop, lining, crown], STEEL);
  face(m, [leftTop, crown, above(leftTop)], DARK);
  beam(m, leftTop, left, frame * .94, .114, RED_D);
  beam(m, a, b, frame * 1.18, .12);
  const base = (v: Vec): Vec => [v[0], v[1] + .04, v[2] - .11];
  for (const v of [left, b]) block(m, ...base(v), frame * 1.12, .045, .064, STEEL, RED_D);
  for (const t of [.16, .44, .72]) {
    const [x, y, z] = at(a, b, t);
    block(m, x, y, z - .126, .014, .019, .009, STEEL_L, DARK);
  }
  if (seat.return) {
    const [u, v] = seat.return.map(pt);
    beam(m, u, v, frame * .66, .09, STEEL, RED_L);
    pane(m, [a, pt(roof[roof.length - 1]), v, u], 0x7293a9, .08);
  }
  pane(m, [p(12, 43, 2.54), p(91, 25, 2.54), p(50, 194, 2.54), p(-24, 197, 2.54)], 0x5a7a91, .065);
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
  // A grab rail on the header and an interlock bank at the cargo operator's elbow.
  const a = p(56, 46, 2.75), b = p(173, 39, 2.91);
  beam(m, a, b, .035, .045, DARK, STEEL_L);
  for (const v of [a, b]) {
    const [x, y, z] = v;
    block(m, x, y + .074, z + .05, .033, .068, .052, RED_D, STEEL);
  }
  const P = plate(m, [402, 254, 1.38], 103, 24, -.13, -.045, DARK);
  const panel = rect(P, 115, 111, 209, 128, .008);
  strip(m, panel, .02, .97, .13, .22, RED_L);
  for (let i = 0; i < 7; i++) {
    const u = 120 + i * 12;
    face(m, rect(P, u, 119, u + 9, 125, .010), INK);
    face(m, rect(P, u + 1, 120, u + 8, 124, .014), i < 4 ? 0x71a58e : i === 4 ? COPPER : STEEL);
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
  // The shorter prong sits closer to the centerline and has a dark spine.
  const span = stations[stations.length - 1][0] - ey;
  const nose = [
    [ey + 1.06, -.72, 2.44, stations[0][3] + .12],
    [ey + span * .51, -.19, 2.34, stations[0][3] - .15],
    [ey + span * .76, .54, 2.02, stations[stations.length - 1][3] - .14],
    [ey + span * .88, 1.36, 1.41, stations[stations.length - 1][3] - .6],
  ] as const;
  for (let i = 1; i < nose.length; i++) {
    const a = section(nose[i - 1]), b = section(nose[i]);
    for (let j = 0; j < 3; j++) {
      const q = [a[j], a[j + 1], b[j + 1], b[j]], c = [0xa5314c, 0x452330, 0xbe3f52][j];
      face(m, [q[0], q[1], q[2]], c);
      face(m, [q[0], q[2], q[3]], c);
      strip(m, q, 0, 1, .62, .69, 0x3d2230, .022);
      strip(m, q, 0, 1, .69, .76, j === 1 ? 0x814151 : 0xd05a62, .022);
      if (j === 1) strip(m, q, .75, .82, 0, 1, 0xb34b59, .024);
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
  const tag = plate(cabin, [rx + 17, ry + (seat.fittings === cargoFittings ? 53 : 61), rz - .1], 66, 14, -.14, -.08, RED_D);
  const at = onPlane(tag, rx - 223, ry - (seat.fittings === cargoFittings ? 82 : 74), .009);
  const [stick, throttle] = seat.controls;
  seat.fittings(cabin);
  // The grips and gloves sit on independent side ledges inside the claw.
  for (const [x, y, z] of seat.controls) {
    const q = [p(x - 37, y + 3, z + .24), p(x + 36, y + 5, z + .24),
      p(x + 40, y + 37, z - .14), p(x - 39, y + 36, z - .14)];
    face(cabin, [q[0], q[1], q[2]], STEEL);
    face(cabin, [q[0], q[2], q[3]], RED_D);
    beam(cabin, q[1], q[2], .019, .034, RED, RED_L);
  }
  return {
    cabin, bow: bow(seat), bowNear: 3.25, ...sight(cabin, 1.71), instruments, jewels,
    controls: buildControls(pt(stick), pt(throttle), c => {
      if (c === 0xd3a04d || c === 0xf2c14e) return STEEL_L;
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
    light: { shade: shadeTable(shade), spill: hex(0xc86352), sunRim: hex(0xffdccb) },
  };
}

export const vexFighter: CockpitDesign = {
  style, pictureSize, bowCut: [-7, 5.5, -3, 3.5, 11, 3],
  build: () => build({
    roof: [[43, 11, 2.84], [135, -1, 3.24], [505, 54, 3.07]],
    port: [13, 168, 2.34], post: [[356, 32, 3.13], [316, 213, 2.62]], frame: .035,
    deck: [[-40, 184, 2.29], [123, 198, 2.06], [211, 213, 1.99], [319, 217, 2.16], [517, 188, 2.46]],
    portClaw: [[-28, 129, 2.39], [101, 129, 1.95], [181, 155, 1.84], [209, 225, 1.65], [170, 302, 1.34], [-34, 288, 1.16]],
    rightClaw: [[502, 144, 2.04], [402, 150, 1.74], [360, 169, 1.72], [341, 220, 1.43], [368, 291, 1.24], [507, 300, 1.16]],
    screen: [91, 163, 225, 1.59, .103], radar: [176, 186, 1.76], rack: [403, 177, 1.53],
    controls: [[307, 259, .98], [230, 260, 1.05]], label: 'FLIGHT', fittings: fighterFittings,
    bow: { eye: [5, 1.914, 1], stations: [[5.5, -6.5, -3.6, .97], [7.15, -5.25, -2.85, 1.03],
      [8.55, -4.47, -2.55, 1.10], [9.7, -3.68, -1.65, .94], [10.55, -2.52, -2.07, .58]] },
  }),
};

export const vexShuttle: CockpitDesign = {
  style, pictureSize, bowCut: [-7.5, 6.15, -3.5, 3.5, 12, 3.5],
  build: () => build({
    roof: [[22, 24, 3.32], [128, 12, 3.78], [528, 66, 3.54]],
    port: [-4, 177, 2.90], post: [[361, 43, 3.64], [314, 215, 3.13]],
    return: [[357, 76, 3.60], [505, 114, 3.17]], frame: .046,
    deck: [[-42, 175, 2.78], [146, 192, 2.51], [202, 212, 2.14], [332, 212, 2.49], [501, 184, 2.71]],
    portClaw: [[-34, 133, 2.59], [113, 131, 2.05], [186, 157, 1.93], [203, 223, 1.77], [164, 299, 1.48], [-32, 292, 1.49]],
    rightClaw: [[510, 155, 2.17], [427, 156, 1.97], [368, 174, 1.87], [333, 236, 1.47], [385, 301, 1.42], [517, 296, 1.87]],
    screen: [85, 167, 228, 1.67, .117], radar: [171, 191, 1.83], rack: [383, 185, 1.64],
    controls: [[299, 259, 1.04], [228, 259, 1.07]], label: 'COURIER', fittings: shuttleFittings,
    bow: { eye: [5.6, 1.463, 1], stations: [[6.4, -6.55, -3.9, .51], [8.1, -6.2, -3.7, .58],
      [9.55, -5.08, -2.61, .58], [10.65, -4.29, -2.08, .52], [11.55, -3.48, -2.78, .37]] },
  }),
};

export const vexTransport: CockpitDesign = {
  style, pictureSize, bowCut: [-10, 8.5, -4, 3.5, 16.3, 4],
  build: () => build({
    roof: [[42, 53, 2.94], [135, 36, 3.48], [517, 91, 3.41]],
    port: [3, 176, 2.64], post: [[365, 68, 3.42], [316, 213, 2.93]],
    return: [[350, 101, 3.33], [517, 134, 2.96]], frame: .087,
    deck: [[-43, 172, 2.69], [106, 185, 2.48], [208, 215, 2.24], [340, 215, 2.32], [520, 181, 2.80]],
    portClaw: [[-38, 125, 2.54], [111, 132, 2.09], [190, 156, 1.92], [212, 220, 1.75], [171, 315, 1.28], [-34, 291, 1.39]],
    rightClaw: [[528, 135, 2.39], [444, 152, 2.11], [364, 173, 1.92], [331, 237, 1.69], [359, 308, 1.49], [543, 311, 1.42]],
    screen: [91, 159, 225, 1.73, .126], radar: [180, 192, 1.81], rack: [411, 174, 1.66],
    controls: [[311, 257, 1.06], [233, 260, 1.10]], label: 'LOAD OPS', fittings: cargoFittings,
    bow: { eye: [8, 1.629, 16 / 15], stations: [[8.5, -9.65, -6.72, .06], [10.2, -8.46, -6.2, .09],
      [12.3, -7.53, -5.09, .13], [13.85, -6.02, -3.37, .16], [15.03, -4.76, -3.11, .08], [15.85, -4.21, -3.74, -.13]] },
  }),
};
