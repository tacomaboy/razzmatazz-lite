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

const rooms = {
  cruiser: { width: 1.14, height: 1.10, depth: 1.12, pit: .42, frame: 1.10 },
  battlecruiser: { width: 1.18, height: 1.13, depth: 1.19, pit: .56, frame: 1.62 },
  carrier: { width: 1.24, height: 1.18, depth: 1.28, pit: .75, frame: 1.28 },
  dreadnought: { width: 1.37, height: 1.24, depth: 1.44, pit: 1.05, frame: 1.78 },
} as const;
type Capital = keyof typeof rooms;
type BridgeSize = Capital | 'destroyer';

function canopy(m: Model, size: BridgeSize, placards: { at: Vec; text: string }[]): void {
  const room = size === 'destroyer' ? undefined : rooms[size];
  const carrier = size === 'carrier', martial = size === 'battlecruiser';
  const span = room ? 1 + (room.width - 1) * .48 : 1;
  const frame = room?.frame ?? 1;
  const visor = (x: number, y: number, z: number): Vec =>
    room ? seen(x * span, y, z * room.depth) : seen(x, y, z);
  // The armoured visor rolls back from the forward sill to the overhead keystone.
  const post = [[204, 137, 8.9], [179, 92, 7.8], [106, 35, 6.1], [43, 16, 5.1], [0, 12, 4.8]];
  const side = [[335, 145, 4.3], [334, 74, 3.8], [270, 6, 3.4], [128, -33, 3.2], [0, -43, 3.0]];
  const fore = visor(0, 128, 11.3);
  const chinTop = seen(38, 129, 11.3), chinBottom = seen(31, 164, 10.6);
  for (const s of [-1, 1]) {
    const row = (points: number[][], outer: boolean): Vec[] => points.map(([x, y, z], i) => {
      if (!room) return seen(x * s, y, z);
      // The side return starts aft of the pillar and folds up into the roof.
      const drop = carrier ? (i === 0 ? (outer ? 55 : 28) : i === 1 ? 9 : 0) : 0;
      const rise = (room.height - 1) * (outer ? [0, 25, 59, 85, 102][i] : [0, 49, 68, 25, 0][i]);
      return visor(x * s, y + drop - rise, z - (i === 0 && !outer ? 2.35 : 0));
    });
    const a = row(post, false), b = row(side, true);
    const upper = (q: Vec): Vec => [q[0] * .92, q[1] + .50, q[2] - 1.7];
    for (let i = 1; i < a.length; i++) {
      if (!room) pane(m, [fore, a[i - 1], a[i]], 0x76a8a4, .026);
      pane(m, [a[i - 1], b[i - 1], a[i]], 0x719b9b, .042);
      pane(m, [a[i], b[i - 1], b[i]], 0x719b9b, .042);
      face(m, [b[i - 1], b[i], upper(b[i]), upper(b[i - 1])], DARK);
      beam(m, a[i - 1], a[i], (i < 3 ? .21 : .16) * frame, .18 * frame, i === 2 ? STEEL : PANEL);
      if (martial) {
        // The parallel guides are set inboard of the visor ribs for the blast shutters.
        const guide = ([x, y, z]: Vec): Vec => [x * .962, y - .10, z + .12];
        const lip = ([x, y, z]: Vec): Vec => [x * .979, y - .062, z + .12];
        face(m, [guide(a[i - 1]), guide(a[i]), lip(a[i]), lip(a[i - 1])], DARK);
        const track = ([x, y, z]: Vec): Vec => [x * .988, y - .040, z + .12];
        face(m, [lip(a[i - 1]), lip(a[i]), track(a[i]), track(a[i - 1])], EDGE);
      }
    }
    const top = seen(s * 38, 129, 11.3), bottom = seen(s * 31, 164, 10.6);
    if (!room) pane(m, [fore, a[0], top], 0x76a8a4, .026);
    const shoulder = [top, visor(s * 204, carrier ? 165 : 137, 10.3), visor(s * 335, carrier ? 200 : 145, 9.7),
      visor(s * 324, 232, 9.7), visor(s * 194, 203, 10.3), bottom];
    if (!room) shoulder[4] = seen(s * 194, 197, 10.3);
    for (let i = 1; i < shoulder.length - 1; i++) face(m, [shoulder[0], shoulder[i], shoulder[i + 1]], IRON);
    beam(m, b[0], a[0], .13, .14);
    beam(m, a[0], top, .12, .15, DARK, STEEL);
    beam(m, top, bottom, .105, .16, IRON, STEEL);
    const sideBrace: Vec = room ? [b[1][0], b[1][1] + b[1][2] * .26, b[1][2]] : b[1];
    beam(m, sideBrace, a[1], .117 * frame, .14, PANEL);
    beam(m, b[3], a[3], .108, .12, IRON, STEEL);
    if (size === 'dreadnought') {
      // The enamel fleet pennant bolts flat to the sloped shoulder of the visor.
      const x = s * 190;
      const p = facing(x, 87, 8.2, -s * .55, -.55);
      plate(m, p, x, 87, 13, 23, 5, .15);
      face(m, chamfer(p, x, 87, 9, 18, 3, .014), 0x54412b);
      face(m, rect(p, ref(x - 6), ref(-61), ref(x + 6), ref(-57), .021), SAFETY);
      placards.push({ at: onPlane(p, ref(x), ref(-53), .023), text: 'I' });
    }
    for (const i of [1, 2, 3]) {
      const [x, y, z] = a[i];
      block(m, x, y, z - .17, .13, .08, .055, EDGE, IRON);
      if (!room) for (const dx of [-.075, .075]) block(m, x + dx, y, z - .23, .023, .029, .017, DARK, STEEL);
    }
  }
  const mirror = ([x, y, z]: Vec): Vec => [-x, y, z];
  pane(m, [mirror(chinTop), chinTop, chinBottom, mirror(chinBottom)], 0x6e9592, .056);
  beam(m, mirror(chinTop), chinTop, .10, .14, IRON, OCHRE);
  beam(m, mirror(chinBottom), chinBottom, .10, .14, STEEL, 0);
  const p = plane(visor(0, 15, 4.65), visor(40, 15, 4.7), visor(0, 31, 4.9));
  plate(m, p, 0, 16, room ? 25 * frame : 25, room ? 9 + frame : 9, 6, .18);
  placards.push({ at: visor(0, 16, 4.60), text: size === 'dreadnought' ? 'OSSAR FLEET' : 'OSSAR' });
  const bolts = size === 'dreadnought' ? [-29, 29] : [-17, -9, 9, 17];
  for (const x of bolts) block(m, ...onPlane(p, ref(x), ref(-120), .023), .039, .035, .026, EDGE, DARK);
  // Big-ship plates sit lower; keep the trim clear of the lettering (the destroyer's stays put).
  const trim = size === 'destroyer' ? -121 : -114;
  face(m, rect(p, ref(-4), ref(trim), ref(4), ref(trim + 5), .008), OCHRE);
}

function consoles(m: Model, upper: boolean, size: BridgeSize): void {
  const room = size === 'destroyer' ? undefined : rooms[size];
  const carrier = size === 'carrier', martial = size === 'battlecruiser';
  const bays = upper ? 12 : 10;
  const p = (i: number, z: number, y: number): Vec => {
    const t = i * 2 / bays - 1;
    const x = t * (upper ? 10.8 : 8.4);
    const back = (upper ? 9.0 : 7.45) - t * t * (upper ? 2.25 : 4.1);
    const h = y + (upper ? -.53 * t * t : .20 * Math.abs(t));
    return room ? H(x * room.width, back * room.depth + z, h - room.pit - (carrier ? .57 * Math.abs(t) : 0))
      : H(x, back + z, h);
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
      if (!room && i % 2 === 0) vent(m, apron, .22, .79, .47, 2, .096, .036, DARK, .027);
    }
    strip(m, apron, 0, 1, .11, .19, DARK, .012);
    strip(m, q, 0, 1, .86, 1, EDGE);
    if (center) {
      strip(m, q, .06, .94, .21, .78, IRON, .012);
      strip(m, q, .12, .88, .25, .35, STEEL, .021);
      strip(m, apron, .08, .92, .36, .46, DARK, .014);
      if (!room) for (const u of [.18, .80]) stud(m, q, u, .50, .047, OCHRE);
      continue;
    }
    strip(m, q, .07, .93, .14, .68, DARK, .012);
    strip(m, q, .11, .42, .25, .42, martial ? 0x8e3834 : 0x55a4a8, .022);
    strip(m, q, .48, .71, .25, .42, 0x577271, .022);
    strip(m, q, .78, .87, .26, .46, martial ? 0xff6a49 : OCHRE, .022);
    if (!room) stud(m, q, .95, .54, .039, EDGE);
    if (!room && !upper && (i === 1 || i === bays - 2)) vent(m, apron, .19, .74, .42, 3, .12, .048, DARK, .014);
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

function pit(m: Model, size: BridgeSize): void {
  const room = size === 'destroyer' ? undefined : rooms[size];
  const deep = DECK_LOW - (room?.pit ?? 0), run = room?.depth ?? 1;
  const step = (LANDING - deep) / 5;
  for (const side of [-1, 1]) {
    const p = (x: number, z: number, h: number): Vec => H(side * x, z, h);
    for (const [x0, x1] of [[0, 1.46], [1.46, 5.7], [5.7, 10.5]]) {
      const width = room?.width ?? 1;
      const q = floorPanel(m, side * x0 * width, side * x1 * width, 2.0, 8.6 * run, deep);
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
    const nosings = room
      ? [[2.53, LANDING], [3.00, LANDING - step], [4.12, LANDING - step * 2.6],
        [5.32, LANDING - step * 4.1], [7.28, deep]]
      : [[3.00, LANDING - .39], [4.12, LANDING - 1.02], [5.32, LANDING - 1.61]];
    nosings.forEach(([z, y], i) => {
      if (room) z = 2.53 + (z - 2.53) * run;
      const at = p(1.36, z, y + .78);
      beam(m, p(1.36, z, y), at, .054, .058, IRON, 0);
      if (i) {
        const [prev, h] = nosings[i - 1];
        beam(m, p(1.36, room ? 2.53 + (prev - 2.53) * run : prev, h + .78), at, .061, .075, STEEL, SAFETY);
      }
    });
    // Recessed aisle lamps mark the edge of the lowered crew deck.
    for (const z of [4.8, 6.13, 7.43]) block(m, ...p(1.70, z * run, deep + .035), .10, .022, .19, 0x8bbdb1, IRON);
  }
  floorPanel(m, -1.43, 1.43, .22, 2.15, LANDING);
  for (let i = 0; i < 5; i++) {
    const tread = .72 * run, drop = room ? step : .394;
    const z = 2.15 + i * tread, y = LANDING - i * drop;
    const q = floorPanel(m, -1.43, 1.43, z, z + tread, y);
    face(m, [q[0], q[1], H(1.43, z + tread, y - drop), H(-1.43, z + tread, y - drop)], DARK);
    strip(m, q, .04, .96, .01, .18, STEEL);
    strip(m, q, .05, .95, .19, .36, SEAM);
    for (const u of [.09, .83]) strip(m, q, u, u + .08, .025, .17, SAFETY, .012);
  }
}

type CrewSeat = { x: number; z: number; floor: number; yaw: number; scale: number };

function crewChair(m: Model, side: number, seat?: CrewSeat): void {
  const cos = seat ? Math.cos(seat.yaw) : .94, sin = seat ? Math.sin(seat.yaw) : .342;
  const p = (x: number, z: number, y: number): Vec => seat
    ? H(side * (seat.x + (x * cos - z * sin) * seat.scale), seat.z + (z * cos + x * sin) * seat.scale,
      seat.floor + y * seat.scale)
    : H(side * (4.36 + x * .94 - z * .342), 4.77 + z * .94 + x * .342, DECK_LOW + y);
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
  if (seat) {
    // Crew seats are far enough away to use a single inset panel for the padding and trim.
    const pad = [back(-.29, 2.37, -.018), back(.29, 2.37, -.018), back(.38, 1.48, -.018), back(-.38, 1.48, -.018)];
    face(m, pad, DARK);
    strip(m, pad, .11, .89, .18, .29, OCHRE);
    return;
  }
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

function crew(m: Model, size: Capital): void {
  const room = rooms[size];
  const floor = DECK_LOW - room.pit;
  const seats = [
    { x: 5.61, z: 5.85, floor: floor + .57, yaw: .31, scale: .92 },
    { x: 5.96, z: 4.98, floor: floor + .47, yaw: .74, scale: .84 },
  ];
  if (size === 'dreadnought') seats.push({ x: 7.10, z: 8.52, floor: floor + 1.22, yaw: .48, scale: .93 });
  for (const side of [-1, 1]) for (const seat of seats) {
    crewChair(m, side, seat);
    const cos = Math.cos(seat.yaw), sin = Math.sin(seat.yaw);
    const p = (x: number, z: number, y: number): Vec =>
      H(side * (seat.x + x * cos - z * sin), seat.z + z * cos + x * sin, seat.floor + y * seat.scale);
    // Riser fronts show that the outboard stations sit on the deck above the pit.
    const riser = (floor - seat.floor) / seat.scale;
    face(m, [p(-.84, -.60, riser), p(.84, -.60, riser), p(.84, -.60, 0), p(-.84, -.60, 0)], IRON);
    face(m, [p(-.84, -.60, 0), p(.84, -.60, 0), p(.84, 1.94, 0), p(-.84, 1.94, 0)], PANEL);
    const q = [p(-.74, 1.65, 2.50), p(.74, 1.65, 2.50), p(.74, .85, 1.83), p(-.74, .85, 1.83)];
    face(m, q, IRON);
    face(m, [q[3], q[2], p(.69, .96, 1.53), p(-.69, .96, 1.53)], PANEL);
    strip(m, q, .03, .97, .82, .95, EDGE, .018);
    strip(m, q, .12, .88, .12, .65, DARK, .020);
    strip(m, q, .19, .47, .19, .46, 0x66b2b5, .031);
    strip(m, q, .59, .82, .28, .43, OCHRE, .031);
    if (size === 'carrier') {
      // The handset hangs from the outboard lip where the deck controller can reach it.
      beam(m, p(.65, 1.17, 1.98), p(.65, 1.17, 2.39), .047, .065, STEEL, 0);
      beam(m, p(.65, 1.17, 2.39), p(.82, 1.17, 2.34), .097, .073, RUBBER, EDGE);
    }
  }
}

function tactical(m: Model): void {
  const floor = DECK_LOW - rooms.battlecruiser.pit;
  // Set the station to port so the pilot can see the bow over the stairs.
  const z = 7.92, offset = -2.85;
  const p = (x: number, d: number, y: number): Vec => H(x + offset, z + d, floor + y - .19);
  const q = [p(-1.13, 1.16, 2.51), p(1.13, 1.16, 2.51), p(.97, .17, 1.82), p(-.97, .17, 1.82)];
  face(m, q, IRON);
  face(m, [q[3], q[2], p(.80, .40, 1.41), p(-.80, .40, 1.41)], STEEL);
  strip(m, q, .07, .93, .06, .76, 0x202b2d, .018);
  strip(m, q, .14, .86, .13, .57, 0x477674, .030);
  strip(m, q, .17, .83, .32, .38, 0x7dbbaf, .041);
  strip(m, q, .48, .52, .16, .53, 0x7dbbaf, .041);
  for (const u of [.11, .22, .67, .78]) strip(m, q, u, u + .08, .65, .73, 0xff694b, .035);
  crewChair(m, -1, { x: .09 - offset, z, floor, yaw: .08, scale: .76 });
}

function flightBoard(m: Model, placards: { at: Vec; text: string }[]): void {
  for (const side of [-1, 1]) {
    const p = (x: number, y: number, z: number): Vec => seen(side * x, y, z);
    const q = [p(164, 127, 9.5), p(229, 139, 8.1), p(233, 157, 7.8), p(165, 145, 9.1)];
    face(m, q, IRON);
    face(m, [q[0], q[1], p(227, 136, 8.5), p(164, 124, 9.9)], STEEL);
    strip(m, q, .025, .975, .12, .85, 0x162b2b, .016);
    for (let i = 0; i < 9; i++) {
      const u = .05 + i * .103;
      strip(m, q, u, u + .077, .23, .44, i === 4 ? SAFETY : 0x79c6b4, .030);
      strip(m, q, u, u + .077, .55, .73, i % 3 === 0 ? 0xd8904e : 0x437c77, .030);
    }
    strip(m, q, .02, .98, .9, 1, EDGE);
    const sign = [p(183, 124, 8.6), p(219, 130, 8.1), p(220, 139, 8.0), p(183, 133, 8.5)];
    face(m, sign, DARK);
    strip(m, sign, .02, .98, .02, .16, OCHRE);
    placards.push({ at: p(201, 131, 7.99), text: side < 0 ? 'LAUNCH' : 'RECOVERY' });
  }
}

function flagship(m: Model): void {
  // Keep the sightline open between the two banks of the flag deck.
  for (const s of [-1, 1]) {
    const p = (x: number, y: number, z: number): Vec => seen(x * s, y, z);
    const ribs = [[155, 112, 13.7], [175, 110, 13.3], [201, 115, 12.6], [233, 126, 11.4], [277, 139, 10.6]];
    for (let i = 1; i < ribs.length; i++) {
      const [x0, y0, z0] = ribs[i - 1], [x1, y1, z1] = ribs[i];
      const q = [p(x0, y0, z0), p(x1, y1, z1), p(x1, y1 + 13, z1 - .94), p(x0, y0 + 13, z0 - .94)];
      face(m, q, IRON);
      const fascia = [q[3], q[2], p(x1, y1 + 27, z1 - .74), p(x0, y0 + 27, z0 - .74)];
      face(m, fascia, PANEL);
      strip(m, fascia, .04, .96, .10, .28, OCHRE, .014);
      strip(m, q, 0, 1, .87, 1, EDGE);
      strip(m, q, .08, .92, .13, .77, DARK, .012);
      strip(m, q, .18, .62, .25, .48, 0x80aaa1, .024);
      strip(m, q, .72, .86, .25, .48, SAFETY, .024);
    }
    for (let i = 0; i < 3; i++) {
      const inner = 1.36 + i * .26, y = LANDING + .45 - i * .15;
      const nose = 2.72 + i * .11;
      const q = floorPanel(m, s * inner, s * (inner + .26), .36, nose, y);
      face(m, [q[0], q[1], H(s * (inner + .26), nose, y - .15), H(s * inner, nose, y - .15)], IRON);
      strip(m, q, .11, .91, .02, .18, SAFETY);
    }
  }
  const q = floorPanel(m, -1.36, 1.36, .22, 2.55, LANDING + .45);
  face(m, [q[0], q[1], H(1.36, 2.55, LANDING), H(-1.36, 2.55, LANDING)], IRON);
  strip(m, q, .01, .99, .02, .10, EDGE);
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

function bridge(size: BridgeSize): CockpitDesign {
  return {
    style: { ramp: [0x34302a, 0x544c42, 0x786c5e, 0x9a8e7e], trim: 0xc89a4a,
      glow: CYAN, screen: 0x08181a, motif: 'rivet', head: 'square' },
    pictureSize: [78, 40],
    headReach: 1.35,
    bowCut: BOW_CUT,
    build() {
      const cabin: Model = [];
      // Draw the nearer armour first so it masks the work surfaces and deck behind it.
      const screenLights = helm(cabin);
      if (size === 'destroyer') for (const side of [-1, 1]) crewChair(cabin, side);
      else crew(cabin, size);
      const { jewels, lampLights, scope } = stations(cabin);
      gunsight(cabin);
      const signs: { at: Vec; text: string }[] = [];
      consoles(cabin, false, size);
      consoles(cabin, true, size);
      canopy(cabin, size, signs);
      pit(cabin, size);
      if (size === 'battlecruiser') tactical(cabin);
      if (size === 'carrier') flightBoard(cabin, signs);
      if (size === 'dreadnought') flagship(cabin);
      cabin.sort((a, b) => a.center[2] - b.center[2]);
      signs.push({ at: seen(124, 157, 4.76), text: 'DRIVE' });
      const placards = signs.map(p => ({ ...p, ink: hex(0xd6ddca), bevel: hex(DARK) }));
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
}

export const ossarDestroyer = bridge('destroyer');
export const ossarCruiser = bridge('cruiser');
export const ossarBattlecruiser = bridge('battlecruiser');
export const ossarCarrier = bridge('carrier');
export const ossarDreadnought = bridge('dreadnought');
