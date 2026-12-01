import { hex } from '../../render/color';
import type { Vec } from '../../render/mesh';
import { horizon } from '../../ui/cockpit/design';
import type { Style } from '../../ui/cockpit/kit';
import { S_ENG, S_JAM, S_PWR } from '../../ui/cockpit/sig';
import { C_BATTLECRUISER, C_CARRIER, C_CRUISER, C_DESTROYER, C_DREADNOUGHT } from '../races';
import { at, block, bowTransform, buildControls, combinerFrame, face, FIRST_INSTRUMENT, F_REF,
  instrumentWindow, jewelLamp, join, onPlane, onQuad, pane, plane, rib, shadeTable, strip, stud,
  type CockpitDesign, type Instrument, type Model, type Placard, type Plane } from './kit';

const RED = 0x862a40, LACQUER = 0xb95561, WINE = 0x592332;
const STEEL = 0x4a414e, EDGE = 0x8c7886, DARK = 0x241b26, INK = 0x130f18;
const COPPER = 0xc47752, AMBER = 0xf5b475, MINT = 0x92d8ce;
const metal = { panel: RED, iron: STEEL, bronze: WINE, gold: COPPER, gilt: AMBER, dark: INK };
const style: Style = {
  ramp: [0x24080c, 0x461018, 0x701c26, 0xa83434], trim: 0xff8a3a, glow: 0xffb030,
  screen: 0x180406, motif: 'chitin', head: 'antenna',
};

const F = 270 / (2 * Math.tan(Math.PI / 5));
const H = bowTransform(Math.atan((.5 - horizon(C_DESTROYER)) * 270 / F));
const atEye = (x: number, y: number, z: number): Vec => [(x - 240) * z / F, (135 - y) * z / F, z];
const px = (x: number): number => (x - 240) * F_REF / F;
const py = (y: number): number => (y - 135) * F_REF / F;

function beam(m: Model, a: Vec, b: Vec, w: number, d: number, c = RED, edge = LACQUER): void {
  rib(m, a, b, w, d, c, edge, [EDGE, DARK, WINE], INK);
}

// Split a twisted plate at its bend so each facet stays planar.
function facets(m: Model, q: readonly Vec[], c: number, tint = 0): void {
  for (const t of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]) {
    if (tint) pane(m, t, c, tint);
    else face(m, t, c);
  }
}

const rooms = {
  [C_CRUISER]: { width: 1.15, depth: 1.13, pit: -4.68, front: 11.5 },
  [C_BATTLECRUISER]: { width: 1.24, depth: 1.20, pit: -4.93, front: 13.2 },
  [C_CARRIER]: { width: 1.37, depth: 1.30, pit: -5.12, front: 14.8 },
  [C_DREADNOUGHT]: { width: 1.50, depth: 1.40, pit: -5.78, front: 17.0 },
};
type RoomClass = keyof typeof rooms;
type BridgeClass = typeof C_DESTROYER | RoomClass;

function canopy(m: Model, cls: BridgeClass): void {
  const room = cls === C_DESTROYER ? undefined : rooms[cls];
  const armor = cls === C_BATTLECRUISER;
  const deckView = cls === C_CARRIER;
  const sill = [atEye(-88, 144, 3.2), atEye(16, 164, 7.6), atEye(238, 174, 12.2),
    atEye(463, 167, 8.1), atEye(552, 150, 3.3)];
  const brow = [atEye(-64, 32, 1.9), atEye(137, 7, 4.0), atEye(244, 18, 4.1),
    atEye(358, 34, 3.8), atEye(527, 61, 2.1)];
  const knee = sill.map((p, i) => at(p, brow[i], .54));
  knee[1] = atEye(76, 95, 5.85);
  knee[3] = atEye(417, 107, 5.91);
  if (room) {
    const scale = room.depth;
    const slot = deckView ? [136, 162, 169, 170, 141] : [151, 159, 174, 160, 155];
    const edge = deckView ? [-111, -2, 238, 491, 594] : [-105, 7, 238, 480, 581];
    const high = cls === C_DREADNOUGHT ? [27, -3, 5, 21, 53] : [29, 0, 11, 26, 54];
    for (let i = 0; i < sill.length; i++) {
      sill[i] = atEye(edge[i], slot[i], sill[i][2] * scale);
      // Deck-level feet spread wide, while the crowns sweep inward and back over the helm.
      const x = [-64, 146, 244, 347, 539][i];
      brow[i] = atEye(x, high[i], brow[i][2] * scale);
      knee[i] = at(sill[i], brow[i], .54);
    }
  }
  const roof = brow.map(([x, y, z]): Vec => [x, y + .62, z - 1.52]);
  for (let i = 1; i < sill.length; i++) {
    const side = i === 1 || i === 4;
    if (room && !side) {
      // The center glass is clear. Tint the edge near its seal, where the glass is visible.
      facets(m, [at(brow[i - 1], knee[i - 1], .15), at(brow[i], knee[i], .15), brow[i], brow[i - 1]],
        0x6bafac, .034);
    } else {
      const tint = side ? .056 : .024;
      facets(m, [sill[i - 1], sill[i], knee[i], knee[i - 1]], 0x6bafac, tint);
      facets(m, [knee[i - 1], knee[i], brow[i], brow[i - 1]], 0x6bafac, tint);
    }
    facets(m, [brow[i - 1], brow[i], roof[i], roof[i - 1]], DARK);
    beam(m, sill[i - 1], sill[i], armor ? .20 : .095, .11, STEEL, COPPER);
    const weight = armor ? .26 : room ? .15 * room.depth : .125;
    beam(m, brow[i - 1], brow[i], weight, armor ? .24 : .16, RED, LACQUER);
    if (armor) {
      const track = (p: Vec): Vec => [p[0], p[1] - .38, p[2] + .19];
      beam(m, track(brow[i - 1]), track(brow[i]), .085, .12, STEEL, EDGE);
      for (const u of [.23, .73]) {
        const p = at(brow[i - 1], brow[i], u);
        beam(m, p, track(p), .088, .085, WINE, COPPER);
      }
    }

    // Taper the teeth into the steel so they read as part of the armored brow.
    for (const u of [.18, .47, .76]) {
      const a = at(brow[i - 1], brow[i], u), b = at(brow[i - 1], brow[i], u + .15);
      const tip: Vec = [b[0] - .055, b[1] - .27, b[2] + .07];
      const root: Vec = [a[0] + .06, a[1] - .09, a[2] + .07];
      face(m, [[a[0], a[1] + .04, a[2] - .11], [b[0], b[1] + .03, b[2] - .11], tip, root], WINE);
      face(m, [[b[0], b[1] + .03, b[2] - .12], tip, [tip[0] + .06, tip[1] + .10, tip[2] - .04]], COPPER);
    }
  }
  for (const i of [1, 3]) {
    beam(m, sill[i], knee[i], armor ? .29 : .195, .17, WINE, LACQUER);
    beam(m, knee[i], brow[i], armor ? .22 : .118, .15, RED, COPPER);
    const a = at(sill[i], knee[i], .18), b = at(knee[i], brow[i], .20);
    beam(m, [a[0], a[1], a[2] - .08], [b[0], b[1], b[2] - .08], .053, .15, STEEL, EDGE);
    const lug = at(knee[i], brow[i], .16);
    block(m, lug[0], lug[1], lug[2] - .21, .095, .034, .03, COPPER, WINE);
  }
}

type Sign = { at: Vec; text: string };

function consoleArc(m: Model, upper: boolean, cls: BridgeClass, signs: Sign[]): void {
  const room = cls === C_DESTROYER ? undefined : rooms[cls];
  const armor = cls === C_BATTLECRUISER;
  const board = upper && cls === C_CARRIER;
  const third = upper && cls === C_DREADNOUGHT;
  const count = upper ? 12 : 10;
  const base = (i: number, depth: number, lift: number): Vec => {
    const u = i * 2 / count - 1;
    const w = upper ? 11.7 : 8.15;
    const z = (upper ? 10.3 : 6.85) - (upper ? 4.6 : 3.2) * u * u + u * .68 + depth;
    // The port tier hooks down at its tip, leaving a notch to see the outer bow blade.
    const hook = u < 0 ? Math.max(0, 1 - Math.abs(u + .15) / .31) : 0;
    const y = (upper ? -2.33 : -3.01) + (upper ? .63 : .34) * Math.abs(u) - .24 * u - hook * (upper ? 1.7 : .70);
    if (!room) return H(w * u, z, y + lift);
    const out = cls === C_CARRIER ? Math.min(1, Math.abs(u) * 1.5) * (upper ? 1.35 : .68) : 0;
    return H(w * u * room.width, z * room.depth, (y + lift) * room.depth - out);
  };
  for (let i = 0; i < count; i++) {
    if (upper && (i === 5 || i === 6)) continue; // Clear the blade and the stair landing ahead.
    if (!upper && (i === 4 || i === 5)) continue;
    const height = board ? .53 : upper ? .32 : .61;
    const q = [base(i, .58, height), base(i + 1, .58, height), base(i + 1, 0, 0), base(i, 0, 0)];
    face(m, q, i < count / 2 ? STEEL : 0x584250);
    const top = [base(i, .97, height - .08), base(i + 1, .97, height - .08), q[1], q[0]];
    face(m, top, upper ? RED : WINE);
    strip(m, top, .04, .96, .72, .96, LACQUER);
    strip(m, q, .03, .97, .03, .12, upper ? COPPER : LACQUER);
    strip(m, q, .012, .032, .15, .98, INK);
    const skirt = [q[3], q[2], base(i + 1, .23, upper ? -1.57 : -.88), base(i, .23, upper ? -1.57 : -.88)];
    face(m, skirt, upper ? WINE : STEEL);
    strip(m, skirt, .05, .94, .06, .14, upper ? RED : EDGE);
    if (i % 2 === 0) strip(m, skirt, .62, .93, .28, .39, INK);
    if (board) {
      recoveryLamps(m, q, i);
      if (i === 2 || i === 9) signs.push({ at: onQuad(skirt, .48, .44, .016), text: i === 2 ? 'LAUNCH' : 'RECOVER' });
      continue;
    }
    strip(m, q, .13, .8, .25, .81, INK);
    if (third && i !== 4 && i !== 7) {
      const end = (p: Vec): Vec => [p[0] * 1.30, p[1] + 1.90, p[2] * 1.27];
      const rail = [end(q[0]), end(q[1]), end(q[2]), end(q[3])];
      face(m, rail, WINE);
      face(m, [rail[3], rail[2], q[1], q[0]], DARK);
      strip(m, rail, .02, .98, .04, .19, COPPER);
      strip(m, rail, .09, .95, .30, .81, INK);
      strip(m, rail, .18, .67, .43, .58, i % 2 ? COPPER : MINT, .015);
      strip(m, rail, .19, .52, .68, .77, RED, .015);
    }
    face(m, [[.17, .35], [.68, .35], [.74, .48], [.23, .48]].map(([u, v]) => onQuad(q, u, v, .016)),
      armor ? 0xff434b : i % 3 ? AMBER : MINT);
    strip(m, q, .25, .61, .63, .74, armor ? 0xd1263e : RED, .015);
    if (!room || i % 2 === 0) stud(m, q, .91, .57, .033, COPPER);
  }
  for (const i of upper ? [5, 7] : [4, 6]) {
    face(m, [base(i, 0, 0), base(i, .58, upper ? .32 : .61),
      base(i, .97, upper ? .24 : .53), base(i, .46, -.85)], RED);
  }
}

// Flights share a long annunciator panel on each wing of the upper tier.
function recoveryLamps(m: Model, q: readonly Vec[], bay: number): void {
  strip(m, q, .045, .955, .20, .93, INK);
  for (let j = 0; j < 6; j++) {
    const u = .08 + j * .145;
    strip(m, q, u, u + .103, .32, .49, (bay + j) % 4 ? MINT : 0x315c65, .018);
    strip(m, q, u, u + .103, .64, .81, (bay + j) % 3 ? AMBER : 0x893043, .018);
  }
}

const PIT = -3.92, LANDING = -2.16;
function deck(m: Model, a: number, b: number, near: number, far: number, h: number, color: number): Vec[] {
  const q = [H(a, far, h), H(b, far, h), H(b, near, h), H(a, near, h)];
  face(m, q, color);
  return q;
}

function crewPit(m: Model): void {
  const well = deck(m, -7.65, 7.65, 3.8, 8.7, PIT, DARK);
  for (const u of [.28, .43, .57, .72]) strip(m, well, u, u + .005, .01, 1, EDGE);
  for (const v of [.31, .66]) strip(m, well, .13, .87, v, v + .008, INK);
  for (const s of [-1, 1]) {
    const x0 = s * 1.22, x1 = s * 7.1;
    const q = deck(m, Math.min(x0, x1), Math.max(x0, x1), 1.2, 3.3, LANDING, STEEL);
    strip(m, q, .02, .98, .025, .058, COPPER);
    face(m, [H(x0, 3.3, LANDING), H(x1, 3.3, LANDING), H(x1, 3.3, PIT), H(x0, 3.3, PIT)], WINE);
    const points = [[1.30, 2.45], [1.53, 3.29], [2.34, 3.29], [3.10, 3.19]];
    const rail = points.map(([x, z], i) => H(s * (x + .12), z + .16, LANDING + (i === 3 ? .39 : .57)));
    rail.forEach((top, i) => {
      const [x, z] = points[i];
      const foot = H(s * x, z, LANDING);
      beam(m, foot, top, .051, .069, STEEL, COPPER);
      block(m, ...foot, .092, .036, .10, WINE, RED);
      if (i) beam(m, rail[i - 1], top, .047, .054, RED, AMBER);
    });
  }
  const approach = deck(m, -1.22, 1.22, .9, 1.95, LANDING, STEEL);
  for (const u of [.12, .84]) {
    strip(m, approach, u, u + .047, .06, .98, INK);
    strip(m, approach, u + .045, u + .064, .06, .98, EDGE);
  }
  strip(m, approach, .17, .83, .25, .31, WINE);
  for (let i = 0; i < 5; i++) {
    const z = 1.95 + .79 * i, nose = z + .79, y = LANDING - i * .352;
    const q = deck(m, -1.22, 1.22, z, nose, y, i % 2 ? 0x5f4f5b : STEEL);
    face(m, [q[0], q[1], H(1.22, nose, y - .352), H(-1.22, nose, y - .352)], DARK);
    strip(m, q, .02, .98, .025, .116, WINE);
    for (const u of [.085, .84]) {
      face(m, [[u, .09], [u + .067, .09], [u + .048, .28], [u - .019, .28]]
        .map(([a, b]) => onQuad(q, a, b, .012)), AMBER);
    }
    for (const v of [.38, .50]) strip(m, q, .25, .75, v, v + .034, INK);
  }
}

interface CrewLayout {
  x: number;
  z: number;
  floor: number;
  turn: number;
  role?: 'deck' | 'tactical';
}

function crewStation(m: Model, s: number, layout?: CrewLayout): void {
  const { x: bx, z: cz, floor, turn, role } = layout ??
    { x: s < 0 ? 3.68 : 3.91, z: s < 0 ? 4.48 : 5.08, floor: PIT, turn: .51 };
  const forward = layout ? Math.sqrt(1 - turn * turn) : .86;
  const P = (x: number, y: number, z: number): Vec =>
    H(s * (bx + forward * x - turn * z), cz + turn * x + forward * z, floor + y);
  const cap = (z: number, top: number, toe: number): Vec[] => [
    P(-.43, top, z - toe), P(.32, top + .12, z - toe), P(.66, top - .27, z - toe * .8),
    P(.43, .62, z), P(-.47, .62, z), P(-.63, top - .29, z - toe * .78),
  ];
  const front = cap(-.30, 2.32, .33), back = cap(-.53, 2.32, .42);
  join(m, front, back, [EDGE, LACQUER, RED, WINE, STEEL, RED]);
  face(m, back, WINE);
  face(m, front, DARK);
  if (layout) {
    const plate = [P(-.32, 2.12, -.92), P(.27, 2.21, -.96), P(.34, 1.34, -.76), P(-.32, 1.29, -.76)];
    face(m, plate, STEEL);
    strip(m, plate, .08, .93, .12, .29, role === 'tactical' ? 0xe65154 : LACQUER);
    strip(m, plate, .15, .84, .37, .72, INK);
    strip(m, plate, .24, .68, .53, .64, COPPER, .014);
  } else {
    const pad = front.map((p, i): Vec => {
      const [x, y, z] = at(p, P(0, 1.38, -.32), .19);
      return [x - s * .054, y, z + .09 + (i === 0 || i === 1 ? .055 : 0)];
    });
    join(m, front, pad, [LACQUER, RED, WINE]);
    facets(m, [pad[0], pad[1], pad[4], pad[5]], 0x3f333e);
    facets(m, [pad[1], pad[2], pad[3], pad[4]], 0x352a34);
    const plate = [P(-.31, 2.16, -.91), P(.23, 2.24, -.93), P(.31, 1.11, -.69), P(-.35, 1.13, -.69)];
    face(m, plate, STEEL);
    strip(m, plate, .11, .88, .10, .22, RED);
    strip(m, plate, .28, .72, .24, .29, EDGE);
    strip(m, plate, .13, .18, .24, .89, WINE);
    strip(m, plate, .82, .87, .24, .89, WINE);
    strip(m, plate, .18, .78, .19, .87, DARK);
    for (const u of [.29, .48, .67]) strip(m, plate, u, u + .047, .55, .67, COPPER, .012);
  }
  beam(m, P(0, .05, -.03), P(0, .76, -.04), .148, .17, STEEL, 0);
  const seat = [P(-.46, .79, -.31), P(.46, .79, -.31), P(.40, .88, .51), P(-.40, .88, .51)];
  join(m, seat, seat.map(([x, y, z]): Vec => [x, y - .15, z]), [WINE, STEEL, RED, STEEL]);
  face(m, seat, DARK);
  for (const x of [-.51, .48]) {
    if (layout) {
      const arm = [P(x, 1.15, -.22), P(x, 1.06, .46), P(x, .91, .46), P(x, .70, -.24)];
      face(m, arm, WINE);
      strip(m, arm, .04, .98, .025, .24, COPPER);
    } else {
      beam(m, P(x, .70, -.24), P(x, 1.15, -.22), .046, .056, STEEL, 0);
      beam(m, P(x, 1.15, -.22), P(x, 1.06, .46), .053, .064, RED, COPPER);
    }
  }
  const top = role === 'tactical' ? 2.32 : 1.96;
  const keys = [P(-.77, top, 1.29), P(.78, top, 1.29), P(.63, 1.64, .57), P(-.70, 1.64, .57)];
  face(m, keys, STEEL);
  join(m, keys, keys.map(([x, y, z]): Vec => [x, y - .14, z]), [WINE, RED, RED, STEEL]);
  strip(m, keys, .04, .96, .82, .92, COPPER);
  if (layout) beam(m, P(.08, .08, .89), P(.08, 1.70, 1.02), .12, .15, STEEL, 0);
  if (role === 'tactical') {
    strip(m, keys, .07, .93, .10, .76, INK);
    for (const u of [.21, .43, .65]) strip(m, keys, u, u + .018, .15, .71, 0x664555, .016);
    strip(m, keys, .09, .91, .38, .42, 0x664555, .018);
    face(m, [[.41, .63], [.58, .23], [.69, .56], [.56, .49]].map(([u, v]) => onQuad(keys, u, v, .025)), MINT);
    return;
  }
  if (role === 'deck') {
    const hook = [P(.70, 1.66, .63), P(.85, 1.66, .69), P(.85, 1.92, .71), P(.74, 2.02, .72)];
    for (let i = 1; i < hook.length; i++) beam(m, hook[i - 1], hook[i], .026, .034, STEEL, COPPER);
    block(m, ...P(.73, 1.90, .70), .067, .09, .04, DARK, EDGE);
  }
  for (const u of [.08, .62]) {
    strip(m, keys, u, u + .29, .20, .67, INK);
    strip(m, keys, u + .03, u + .24, .28, .42, u < .1 ? MINT : AMBER, .013);
  }
}

function grandPit(m: Model, cls: RoomClass, signs: Sign[]): void {
  const { width, pit, front } = rooms[cls];
  const flagship = cls === C_DREADNOUGHT;
  const flight = cls === C_CARRIER;
  for (const side of [-1, 1]) {
    const z = side < 0 ? 0 : .55;
    const turn = side < 0 ? .47 : .60;
    const role = flight ? 'deck' : undefined;
    const outer = { x: 5.03 + z, z: 4.82 + z, floor: -3.58, turn, role } as const;
    crewStation(m, side, outer);
    crewStation(m, side, { x: 2.18 + z, z: 7.48 + z, floor: pit + .38, turn: .28, role });
    if (flagship) crewStation(m, side, { x: 6.77, z: 11.22 + z, floor: pit + .9, turn: .38 });

    const podX = side * outer.x, podZ = outer.z;
    const pod = deck(m, podX - 1.17, podX + 1.17, podZ - .95, podZ + 1.26, outer.floor, STEEL);
    face(m, [pod[3], pod[2], H(podX + 1.17, podZ - .95, pit),
      H(podX - 1.17, podZ - .95, pit)], WINE);
    strip(m, pod, .05, .95, .88, .96, COPPER);

    const x = side * 2.18, wall = side * 7.3 * width;
    const apron = deck(m, Math.min(x, wall), Math.max(x, wall), 1.35, 3.55, LANDING, STEEL);
    strip(m, apron, .02, .98, .028, .061, COPPER);
    face(m, [H(x, 3.55, LANDING), H(wall, 3.55, LANDING), H(wall, 3.55, pit), H(x, 3.55, pit)], WINE);

    // Descend with the pit so the railing leads the eye toward the launch deck or bow.
    const rail = [[1.40, 4.32, LANDING - .7], [1.60, 6.16, LANDING - 1.23],
      [1.78, front - 2.0, pit + .32]];
    const cap = rail.map(([x, z, h]) => H(side * x, z, h + .69));
    for (let i = 0; i < rail.length; i++) {
      const [x, z, h] = rail[i];
      beam(m, H(side * (x + .18), z - .12, h), cap[i], .064, .056, STEEL, COPPER);
      if (i) beam(m, cap[i - 1], cap[i], .060, .064, WINE, AMBER);
    }
    if (flagship) {
      for (let i = 0; i < 3; i++) {
        const a = side * (1.20 + i * .32), b = a + side * .32;
        const h = LANDING - .23 * i;
        const step = deck(m, Math.min(a, b), Math.max(a, b), 1.84, 4.25 - .25 * i, h, STEEL);
        strip(m, step, .04, .96, .02, .14, COPPER);
        face(m, [step[0], step[1], H(Math.max(a, b), 4.25 - .25 * i, h - .23),
          H(Math.min(a, b), 4.25 - .25 * i, h - .23)], WINE);
      }
      banner(m, side, signs);
    }
  }

  const steps = flagship ? 7 : 6, rise = (LANDING - pit) / steps;
  const landing = deck(m, -1.20, 1.20, .90, 1.95, LANDING, STEEL);
  strip(m, landing, .26, .74, .20, .34, WINE);
  for (let i = 0; i < steps; i++) {
    // Short treads at the helm open into a long landing in the lower well.
    const depth = (n: number): number => 1.95 + (front - 4.05) * (n / steps) ** 1.52;
    const z = depth(i), nose = depth(i + 1), h = LANDING - rise * i;
    const w = 1.20 + .085 * i;
    const q = deck(m, -w, w, z, nose, h, i % 2 ? 0x574854 : STEEL);
    face(m, [q[0], q[1], H(w, nose, h - rise), H(-w, nose, h - rise)], WINE);
    strip(m, q, .025, .975, .03, .17, INK);
    for (const u of [.055, .89]) strip(m, q, u, u + .055, .12, .43, AMBER);
    strip(m, q, .28, .72, .51, .57, DARK);
  }
  if (cls === C_BATTLECRUISER) {
    crewStation(m, 1, { x: 1.45, z: 9.26, floor: pit + .03, turn: -.22, role: 'tactical' });
  }

  const well = deck(m, -7.65 * width, 7.65 * width, 3.6, front, pit, DARK);
  for (const u of [.26, .38, .62, .74]) strip(m, well, u, u + .004, .02, .99, STEEL);
  for (const v of [.22, .48, .73]) strip(m, well, .05, .95, v, v + .008, INK);
}

function banner(m: Model, side: number, signs: Sign[]): void {
  const x = side < 0 ? 42 : 441, y = side < 0 ? 68 : 74;
  const P = displayPlane(x, y, 6.25, side * .55, .55);
  const shape = [[x - 33, y - 13], [x + 35, y - 19], [x + 26, y + 10], [x + 5, y + 20], [x - 30, y + 14]];
  casing(m, P, shape, WINE, .15);
  const p = (x: number, y: number): Vec => onPlane(P, px(x), py(y), -.015);
  face(m, [p(x - 32, y - 12), p(x + 32, y - 17), p(x + 26, y - 11), p(x - 30, y - 6)], COPPER);
  face(m, [p(x - 20, y + 10), p(x + 23, y + 5), p(x + 8, y + 16)], RED);
  beam(m, p(x + (side < 0 ? 22 : -22), y - 13),
    atEye(x + (side < 0 ? 35 : -38), side < 0 ? 23 : 40, 4.68), .070, .085, WINE, COPPER);
  signs.push({ at: p(x - (side < 0 ? 9 : 3), y + 1), text: side < 0 ? 'COMMAND' : 'VEX' });
}

const STICK: Vec = [1.33, -.88, 1.31], THROTTLE: Vec = [-1.33, -.89, 1.31];

function displayPlane(x: number, y: number, z: number, toe: number, rake: number): Plane {
  return plane(atEye(x, y, z), atEye(x + 44, y, z + toe), atEye(x, y + 32, z - rake));
}

function casing(m: Model, P: Plane, outline: readonly number[][], color: number, thickness: number): void {
  const ring = (lift: number): Vec[] => outline.map(([x, y]) => onPlane(P, px(x), py(y), lift));
  const front = ring(-.026), back = ring(-thickness);
  join(m, front, back, [COPPER, RED, WINE, STEEL]);
  face(m, front, color);
}

function chairArms(m: Model): Vec[] {
  return ([-1, 1] as const).map(s => {
    const pivot = s < 0 ? THROTTLE : STICK;
    block(m, pivot[0], pivot[1] - .14, pivot[2] - .22, .147, .112, .36, RED, WINE);
    block(m, pivot[0], pivot[1] - .24, pivot[2] - .21, .162, .034, .36, STEEL, COPPER);
    const x = s < 0 ? 136 : 344;
    const stalk: Vec = [s * 1.04, -1.34, 1.97];
    beam(m, [s * .80, -1.87, 1.74], stalk, .148, .16, WINE, COPPER);
    block(m, s * .80, -1.88, 1.73, .23, .058, .25, STEEL, RED);
    const P = displayPlane(x, 217, s < 0 ? 1.91 : 2.05, -s * .105, .24);
    const ring = (pad: number, lift: number): Vec[] => [
      [-48 - pad, -28 - pad], [(s < 0 ? 31 : 42) + pad, (s < 0 ? -32 : -28) - pad], [56 + pad, -17 - pad],
      [53 + pad, (s < 0 ? 25 : 16) + pad], [(s < 0 ? 37 : 24) + pad, 34 + pad], [-43 - pad, 34 + pad],
      [-54 - pad, 23 + pad], [-54 - pad, -17 - pad],
    ].map(([u, y]) => onPlane(P, px(x + s * u), py(216 + y), lift));
    const outer = ring(7, 0), bevel = ring(3, .045), glass = ring(0, .017);
    join(m, outer, ring(5, -.23), [RED, WINE, STEEL, DARK]);
    join(m, outer, bevel, [LACQUER, STEEL, COPPER, RED]);
    join(m, bevel, glass, [COPPER, WINE, STEEL, DARK]);
    face(m, glass, INK, 0, 0, s < 0 ? 0 : 1);
    const edge = [outer[5], outer[4], bevel[4], bevel[5]];
    for (const u of [.08, .91]) stud(m, edge, u, .5, .026, AMBER);
    return P.p;
  });
}

const instruments: readonly Instrument[] = [
  { kind: 'ann', w: 50, h: 15, x: px(103), y: py(122.5) },
  { kind: 'arm', w: 40, h: 15, x: px(155), y: py(151), ground: 0x1e1018 },
  { kind: 'nav', w: 30, h: 30, x: px(446), y: py(112) },
  { kind: 'strip', w: 52, h: 5, x: px(349), y: py(174) },
];

function liveStations(m: Model) {
  const planes = [
    displayPlane(103, 122.5, 4.78, .21, .40),
    displayPlane(155, 151, 4.96, .19, .43),
    displayPlane(446, 112, 3.13, -.17, .20),
    displayPlane(349, 174, 2.93, -.16, .29),
  ];
  const shapes = [
    [[68, 111.5], [128, 108.5], [137, 114.5], [137, 131.5], [121, 139.5], [65, 138.5], [61, 121.5]],
    [[123, 140], [173, 137], [188, 145], [186, 173], [169, 183], [124, 181], [118, 151]],
    [[424, 85], [460, 91], [467, 99], [468, 126], [457, 136], [424, 135], [419, 101]],
    [[315, 169], [328, 165], [379, 167], [386, 173], [376, 183], [315, 180]],
  ];
  instruments.forEach((ins, i) => {
    const P = planes[i];
    casing(m, P, shapes[i], i === 1 ? WINE : STEEL, .19);
    instrumentWindow(m, P, ins, FIRST_INSTRUMENT + i, metal, i === 3 ? 1 : 2);
    if (i === 0) beam(m, onPlane(P, px(101), py(136), -.15), atEye(100, 158, 7.18), .14, .15, RED, COPPER);
    if (i === 2) beam(m, onPlane(P, px(462), py(125), -.17), atEye(478, 168, 6.35), .105, .12, WINE, LACQUER);
    if (i === 3) beam(m, onPlane(P, px(366), py(177), -.14), atEye(369, 207, 2.72), .076, .094, STEEL, COPPER);
  });
  const jewels = ([['PWR', S_PWR], ['ENG', S_ENG], ['JAM', S_JAM]] as const).map(([label, sig], i) => {
    const x = px(133 + 16 * i);
    const j = jewelLamp(m, planes[1], { label, sig, ink: i + 5 }, x, x + 10, py(163), metal);
    return { ...j, inkColor: hex(0xf3c7a5), bevel: hex(INK) };
  });

  const scope = displayPlane(337, 112, 4.51, -.20, .26);
  const ring = (r: number, lift: number): Vec[] => Array.from({ length: 12 }, (_, i) => {
    const a = i * Math.PI / 6;
    return onPlane(scope, px(337 + r * Math.cos(a)), py(112 + r * Math.sin(a)), lift);
  });
  const glass = ring(24, .012), bezel = ring(27, .055);
  join(m, ring(31, -.16), bezel, [STEEL, RED, WINE, LACQUER]);
  join(m, bezel, glass, [WINE, COPPER, STEEL]);
  face(m, glass, INK, 0, 0, 2);
  casing(m, scope, [[314, 135], [360, 135], [356, 151], [318, 151]], RED, .20);
  beam(m, onPlane(scope, px(338), py(146), -.31), atEye(336, 160, 7.62), .19, .16, WINE, COPPER);
  const lamps = Array.from({ length: 4 }, (_, i) => {
    const p = onPlane(scope, px(323 + 9 * i), py(145), .025);
    block(m, ...p, .084, .055, .032, DARK, COPPER, i + 1);
    return p;
  });
  return { jewels, lamps, scope: scope.p };
}

function sight(m: Model): { combiner: Vec[]; projector: Vec } {
  const z = 8.16, rake = .17;
  const P = plane([0, 0, z], [1, 0, z], [0, 1, z + rake]);
  const g = [[-26, -20], [24, -20], [32, -31], [30, -65], [12, -83], [-19, -78], [-33, -60], [-34, -33]]
    .map(([x, y]) => onPlane(P, x * F_REF / F, y * F_REF / F));
  combinerFrame(m, g, (x, y) => onPlane(P, x * F_REF, -y * F_REF), EDGE, COPPER);
  for (const s of [-1, 1]) {
    beam(m, [s * .64, -.64, 8.48], g[s < 0 ? 0 : 1], .041, .057, WINE, COPPER);
  }
  block(m, 0, -.71, 8.44, .76, .12, .26, STEEL, RED);
  return { combiner: g, projector: [0, -.64, 8.10] };
}

const BOW_CUT = [-25, 23, -8.5, 9, 43.5, 2.5] as const;
const BLADE = [[23, -24, -18, -2], [28, -21.5, -15.8, -2.6], [33, -20, -14.25, -2.4],
  [37, -15.6, -11.2, -2.9], [41.5, -11.5, -7.85, -3.1], [42.5, -8.45, -8.35, -3.4]];
const KEEL = [[23, -3.4, 6.5, -.7], [28, -2.4, 5.6, -.95], [33, -1.2, 4.1, -1.45],
  [37, -.25, 3, -2.3], [40, 1.3, 2.1, -3.25]];

function fineBow(): Model {
  const m: Model = [];
  const scale = 150 / 87;
  const P = (x: number, y: number, z: number): Vec => H(x * scale, y * scale - 27, z * scale - 7.35);
  // Follow the two separate tips of the 87-cell hull, including the port blade's inward hook.
  for (const blade of [BLADE, KEEL]) {
    const sections = blade.map(([y, l, r, top]) => [
      P(l, y, top - .86), P(l + (r - l) * .34, y, top), P(r, y, top - .72),
    ]);
    for (let i = 1; i < sections.length; i++) for (let j = 0; j < 2; j++) {
      const q = [sections[i - 1][j], sections[i - 1][j + 1], sections[i][j + 1], sections[i][j]];
      facets(m, q, j ? 0xd63c58 : 0x922e49);
      strip(m, q, .06, .96, .77, .82, WINE, .052);
      strip(m, q, .06, .96, .83, .89, 0xff827a, .061);
      if (j === 1) strip(m, q, .10, .25, .0, 1, 0xffa889, .069);
    }
  }
  return m;
}

function warmShade(c: number, light: number): number {
  const r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255;
  const warm = Math.min(1, Math.max(0, (light - 1) * .83));
  const shade = Math.min(1, light);
  const channel = (value: number, power: number, umber: number, white: number): number => {
    const low = value * shade ** power;
    return Math.round(low + (umber - low) * .11 * (1 - shade) + (white - value) * warm);
  };
  return (0xff000000 | channel(b, 1.22, 22, 226) << 16 |
    channel(g, 1.02, 33, 245) << 8 | channel(r, .79, 52, 255)) >>> 0;
}

function bridge(cls: BridgeClass): CockpitDesign {
  return { style, pictureSize: [78, 40], headReach: 1.35, bowCut: BOW_CUT, build: () => buildBridge(cls) };
}

function buildBridge(cls: BridgeClass): ReturnType<CockpitDesign['build']> {
  const cabin: Model = [];
  // Put the near furniture in the depth buffer first, before the large panels behind it.
  const screens = chairArms(cabin), stations = liveStations(cabin), gunsight = sight(cabin);
  const signs: Sign[] = [];
  if (cls === C_DESTROYER) {
    crewPit(cabin);
    for (const side of [-1, 1]) crewStation(cabin, side);
  } else grandPit(cabin, cls, signs);
  consoleArc(cabin, false, cls, signs);
  consoleArc(cabin, true, cls, signs);
  canopy(cabin, cls);
  const placards: Placard[] = [
    ...signs,
    { at: onPlane(displayPlane(103, 122.5, 4.78, .21, .40), px(92), py(133.5), -.022), text: 'VEX' },
    { at: atEye(348, 185, 2.07), text: 'HELM' },
  ].map(p => ({ ...p, ink: hex(AMBER), bevel: hex(INK) }));
  return {
    cabin, instruments, controls: buildControls(STICK, THROTTLE, c => c === 0xf2c14e ? AMBER : c === 0xd3a04d ? COPPER : c === 0x725035 ? WINE : c),
    ...gunsight, placards, jewels: stations.jewels, screenLights: [...screens, stations.scope],
    lampLights: stations.lamps,
    statusLamps: [
      [hex(0x395359), hex(0x9adbd4)], [hex(WINE), hex(AMBER)],
      [hex(WINE), hex(0xff746a)], [hex(0x475957), hex(MINT)],
    ],
    displayOff: hex(INK),
    radar: { diameter: 39, ground: hex(0x1a0811), grid: hex(0x793b49), mark: hex(0xffa168), glass: hex(0x1b0c16) },
    light: { shade: shadeTable(warmShade), spill: hex(0xcb7256), sunRim: hex(0xffdccb) },
    bow: fineBow(), bowNear: 13,
  };
}

export const vexDestroyer = bridge(C_DESTROYER);
export const vexCruiser = bridge(C_CRUISER);
export const vexBattlecruiser = bridge(C_BATTLECRUISER);
export const vexCarrier = bridge(C_CARRIER);
export const vexDreadnought = bridge(C_DREADNOUGHT);
