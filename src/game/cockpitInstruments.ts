import type { Vec } from '../render/mesh';
import { buildJewels } from './cockpitJewels';
import { BRONZE, cabinScale, DARK, face, GILT, GOLD, IRON, join, lecternPoint, solid, STONE, strip, type Model } from './cockpitMesh';

/**
 * The small instruments round the main screens (docs/cockpit3d.md): the painted dash's annunciator, ARM / SPC plate,
 * nav map and speed strip, each a window recessed into the metal behind a gilt bezel, its picture laid on its glass
 * pixel for pixel (game/cockpit3d.ts), as the main screens' are. Each is placed where a fighter pilot has it and
 * where nothing covers it: the annunciator on the up-front panel under the gunsight, the ARM / SPC plate on the left
 * screen housing's chin by the throttle, the nav map on the right one's by the stick, the speed strip on the right
 * screen housing's top lip (over the screen, as on the painted dash).
 *
 * The windows are laid out from the rest eye: each is the rectangle of the rest view (480 x 270 at F_REF) where its
 * picture lands, carried onto its plate's plane in 3D, so it fits its picture with a pixel to spare; its plate, bezel
 * and recess are real geometry, seen in true perspective as the head moves.
 */
export type InstrumentKind = 'ann' | 'arm' | 'nav' | 'strip';
export interface Instrument {
  kind: InstrumentKind;
  /** The picture's size (pixels at F_REF). */
  w: number; h: number;
  /** Where the picture's middle is seen from the rest eye (pixels from the rest view's middle at F_REF). */
  x: number; y: number;
}

/** The rest view's focal length: a unit of the cabin `z` ahead of the eye is F / z pixels (cockpit3d.ts F_REF). */
const F = 270 / (2 * Math.tan(40 * Math.PI / 180));

/** The instruments, in screen order (their glass faces carry screen FIRST_INSTRUMENT + i). */
export const INSTRUMENTS: readonly Instrument[] = [
  { kind: 'ann', w: 50, h: 15, x: 0, y: 56.5 },
  { kind: 'arm', w: 40, h: 15, x: -132, y: 16 },
  { kind: 'nav', w: 30, h: 30, x: 131, y: 9 },
  { kind: 'strip', w: 52, h: 5, x: 77, y: 37.5 },
];
export const FIRST_INSTRUMENT = 3;

export interface Plane { p: Vec; n: Vec }
/** A plane through three points, its normal toward the eye (the origin). */
function plane(a: Vec, b: Vec, c: Vec): Plane {
  const e = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], f = [c[0]-a[0], c[1]-a[1], c[2]-a[2]];
  let n: Vec = [e[1]*f[2]-e[2]*f[1], e[2]*f[0]-e[0]*f[2], e[0]*f[1]-e[1]*f[0]];
  const l = Math.hypot(n[0], n[1], n[2]) || 1;
  n = [n[0]/l, n[1]/l, n[2]/l];
  if (n[0]*a[0] + n[1]*a[1] + n[2]*a[2] > 0) n = [-n[0], -n[1], -n[2]];
  return { p: a, n };
}
/** The point of the plane, moved `lift` toward the eye, seen at (x, y) from the rest eye. */
export function onPlane(P: Plane, x: number, y: number, lift = 0): Vec {
  const d: Vec = [x / F, -y / F, 1], n = P.n;
  const k = (n[0]*(P.p[0] + n[0]*lift) + n[1]*(P.p[1] + n[1]*lift) + n[2]*(P.p[2] + n[2]*lift)) / (n[0]*d[0] + n[1]*d[1] + n[2]*d[2]);
  return [d[0]*k, d[1]*k, d[2]*k];
}
const rect = (P: Plane, x0: number, y0: number, x1: number, y1: number, lift: number): Vec[] =>
  [onPlane(P, x0, y0, lift), onPlane(P, x1, y0, lift), onPlane(P, x1, y1, lift), onPlane(P, x0, y1, lift)];

/**
 * An instrument's window on a plate: a gilt bezel `rim` pixels wide standing proud of the plate (its top and outer
 * edges catching the light, its lower ones in bronze shade), the recess's dark walls down to the glass, a hair proud of
 * the plate (its picture: screen `screen`), a pixel bigger than the picture all round.
 */
function window(mesh: Model, P: Plane, ins: Instrument, screen: number, rim = 2, proud = .012): void {
  const x0 = ins.x - ins.w / 2 - 1, x1 = ins.x + ins.w / 2 + 1, y0 = ins.y - ins.h / 2 - 1, y1 = ins.y + ins.h / 2 + 1;
  const outer = rect(P, x0 - rim, y0 - rim, x1 + rim, y1 + rim, proud), inner = rect(P, x0, y0, x1, y1, proud);
  const glass = rect(P, x0, y0, x1, y1, .002);
  // The bezel: top, right, bottom, left.
  const tone = [GILT, BRONZE, BRONZE, GOLD];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    face(mesh, [outer[i], outer[j], inner[j], inner[i]], tone[i]);
  }
  // (Its outer walls down to the plate, and the recess's walls down to the glass.)
  join(mesh, rect(P, x0 - rim, y0 - rim, x1 + rim, y1 + rim, 0), outer, [GOLD, BRONZE, IRON, GOLD]);
  join(mesh, inner, glass, [DARK, IRON, IRON, DARK]);
  face(mesh, glass, DARK, 0, 0, screen);
}

/** A closed slab between two quads (front toward the eye), lit as metal, with a gilt bead and a bevel along its top. */
function slab(mesh: Model, front: Vec[], back: Vec[], color: number, bead = true): void {
  const from = mesh.length;
  face(mesh, front, color);
  join(mesh, front, back, [GOLD, STONE, IRON, STONE]);
  face(mesh, back, BRONZE);
  const c = [0, 0, 0];
  for (const p of [...front, ...back]) for (let i = 0; i < 3; i++) c[i] += p[i] / 8;
  solid(mesh, from, [c[0], c[1], c[2]]);
  if (bead) {
    strip(mesh, front, 0, 1, 0, .06, GILT, .003);
    strip(mesh, front, 0, 1, .06, .1, GOLD, .003);
  }
}

/** The plane of a main screen housing's face (cabin frame, final units), `d` off its front (game/cockpitMesh.ts lecternPoint). */
function housingPlane(side: number, d: number): Plane {
  const q = (u: number, v: number): Vec => cabinScale(lecternPoint(side, u, v, d));
  return plane(q(0, 0), q(1, 0), q(0, 1));
}

/**
 * A hood over a main screen housing's outboard half: the housing's face carried up past its top lip (the same tilt and
 * toe-in), a slab standing on the dash with its foot inside the housing; the instrument's window in it with `pad` pixels
 * of plate round the bezel, more under it (its foot is behind the housing's lip).
 */
function hood(mesh: Model, side: number, ins: Instrument, pad = 3, foot = 10): Plane {
  const P = housingPlane(side, -.06), B = housingPlane(side, .30);
  const x0 = ins.x - ins.w / 2 - 3 - pad, x1 = ins.x + ins.w / 2 + 3 + pad, y0 = ins.y - ins.h / 2 - 3 - pad, y1 = ins.y + ins.h / 2 + 3 + foot;
  slab(mesh, rect(P, x0, y0, x1, y1, 0), rect(B, x0, y0, x1, y1, 0), STONE);
  return P;
}

/** The right housing's top lip: a raised plate along it (as SHIP's and TACT's placards are) carrying the speed strip. */
export function lipPlate(mesh: Model, side: number, u0: number, u1: number): Plane {
  const q = (u: number, v: number, d: number): Vec => cabinScale(lecternPoint(side, u, v, d));
  const front = [q(u0, -.86, -.215), q(u1, -.86, -.215), q(u1, -.62, -.215), q(u0, -.62, -.215)];
  const back = [q(u0, -.86, -.15), q(u1, -.86, -.15), q(u1, -.62, -.15), q(u0, -.62, -.15)];
  slab(mesh, front, back, BRONZE, false);
  return plane(front[0], front[1], front[2]);
}

/** The up-front panel's face (game/cockpitMesh.ts UFP): the annunciator's plane. */
export const UFP = { y0: -.395, y1: -.66, z: 1.52, lean: .22, hw: .262 };
const ufpPlane = (): Plane => plane([-1, UFP.y0, UFP.z], [1, UFP.y0, UFP.z], [1, UFP.y1, UFP.z - (UFP.y0 - UFP.y1) * UFP.lean]);

/** The instruments' plates, bezels and glass, added to the cabin (final units: after the furniture's scale). */
export function buildInstruments(mesh: Model): void {
  const planes: Plane[] = [ufpPlane(), hood(mesh, -1, INSTRUMENTS[1]), hood(mesh, 1, INSTRUMENTS[2]), lipPlate(mesh, 1, -.80, .12)];
  INSTRUMENTS.forEach((ins, i) => window(mesh, planes[i], ins, FIRST_INSTRUMENT + i, ins.kind === 'strip' ? 1 : 2));
  buildJewels(mesh);
}
