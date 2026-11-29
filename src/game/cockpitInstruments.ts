import type { Vec } from '../render/mesh';
import { F_REF, face, join, solid, strip, type Model } from './cockpitMesh';

/** Live pictures, positioned from the rest eye and pinned to their glass. */
export type InstrumentKind = 'ann' | 'arm' | 'nav' | 'strip';
export interface Instrument {
  kind: InstrumentKind;
  /** The picture's size (pixels at F_REF). */
  w: number; h: number;
  /** Optional ground colour for the ARM plate, RGB. */
  ground?: number;
  /** Where the picture's middle is seen from the rest eye (pixels from the rest view's middle at F_REF). */
  x: number; y: number;
}

export const FIRST_INSTRUMENT = 3;

export interface Plane { p: Vec; n: Vec }
/** A plane through three points, its normal toward the eye (the origin). */
export function plane(a: Vec, b: Vec, c: Vec): Plane {
  const e = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], f = [c[0]-a[0], c[1]-a[1], c[2]-a[2]];
  let n: Vec = [e[1]*f[2]-e[2]*f[1], e[2]*f[0]-e[0]*f[2], e[0]*f[1]-e[1]*f[0]];
  const l = Math.hypot(n[0], n[1], n[2]) || 1;
  n = [n[0]/l, n[1]/l, n[2]/l];
  if (n[0]*a[0] + n[1]*a[1] + n[2]*a[2] > 0) n = [-n[0], -n[1], -n[2]];
  return { p: a, n };
}
/** The point of the plane, moved `lift` toward the eye, seen at (x, y) from the rest eye. */
export function onPlane(P: Plane, x: number, y: number, lift = 0): Vec {
  const d: Vec = [x / F_REF, -y / F_REF, 1], n = P.n;
  const k = (n[0]*(P.p[0] + n[0]*lift) + n[1]*(P.p[1] + n[1]*lift) + n[2]*(P.p[2] + n[2]*lift)) / (n[0]*d[0] + n[1]*d[1] + n[2]*d[2]);
  return [d[0]*k, d[1]*k, d[2]*k];
}
export const rect = (P: Plane, x0: number, y0: number, x1: number, y1: number, lift: number): Vec[] =>
  [onPlane(P, x0, y0, lift), onPlane(P, x1, y0, lift), onPlane(P, x1, y1, lift), onPlane(P, x0, y1, lift)];

/**
 * An instrument's window on a plate: a gilt bezel `rim` pixels wide standing proud of the plate (its top and outer
 * edges catching the light, its lower ones in bronze shade), the recess's dark walls down to the glass, a hair proud of
 * the plate (its picture: screen `screen`), a pixel bigger than the picture all round.
 */
export function instrumentWindow(mesh: Model, P: Plane, ins: Instrument, screen: number, m: InstrumentMetal, rim = 2, proud = .012): void {
  const x0 = ins.x - ins.w / 2 - 1, x1 = ins.x + ins.w / 2 + 1, y0 = ins.y - ins.h / 2 - 1, y1 = ins.y + ins.h / 2 + 1;
  const outer = rect(P, x0 - rim, y0 - rim, x1 + rim, y1 + rim, proud), inner = rect(P, x0, y0, x1, y1, proud);
  const glass = rect(P, x0, y0, x1, y1, .002);
  // The bezel: top, right, bottom, left.
  const tone = [m.gilt, m.bronze, m.bronze, m.gold];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    face(mesh, [outer[i], outer[j], inner[j], inner[i]], tone[i]);
  }
  // (Its outer walls down to the plate, and the recess's walls down to the glass.)
  join(mesh, rect(P, x0 - rim, y0 - rim, x1 + rim, y1 + rim, 0), outer, [m.gold, m.bronze, m.iron, m.gold]);
  join(mesh, inner, glass, [m.dark, m.iron, m.iron, m.dark]);
  face(mesh, glass, m.dark, 0, 0, screen);
}

/** A closed slab between two quads (front toward the eye), lit as metal, with a gilt bead and a bevel along its top. */
export function slab(mesh: Model, front: Vec[], back: Vec[], color: number, m: InstrumentMetal, bead = true): void {
  const from = mesh.length;
  face(mesh, front, color);
  join(mesh, front, back, [m.gold, m.panel, m.iron, m.panel]);
  face(mesh, back, m.bronze);
  const c = [0, 0, 0];
  for (const p of [...front, ...back]) for (let i = 0; i < 3; i++) c[i] += p[i] / 8;
  solid(mesh, from, [c[0], c[1], c[2]]);
  if (bead) {
    strip(mesh, front, 0, 1, 0, .06, m.gilt, .003);
    strip(mesh, front, 0, 1, .06, .1, m.gold, .003);
  }
}

export interface InstrumentMetal {
  gilt: number; gold: number; bronze: number; iron: number; dark: number; panel: number;
}
