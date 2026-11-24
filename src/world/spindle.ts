/**
 * The Spindle as it lies in GRAXIS's ring (docs/trench-plan.md): where the vast hull is in space, for the
 * planet renderer that draws it (render/planets.ts) and the world that offers the way down onto it (the ENTER
 * prompt fires over it, and the waypoint points at it).
 *
 * The hull lies along a chord of the ring, in its (tilted) plane, on the side the sun lights, longer than the
 * ring is wide: a long flattened ellipsoid, cut flat along its back (the deck the Seam is cut down), its ends
 * reaching out to the ring's outer edge.
 */
import { SECTORS, type PlanetDef } from './sector';

/** The hull in the ring: its middle, its axes (along it, across it, up out of the ring) and half-sizes. */
export interface SpindleFrame {
  /** The middle of the hull. */
  cx: number; cy: number; cz: number;
  /** Along the hull (toward the well at the Seam's far end), across it, and up (the ring's axis). */
  ux: number; uy: number; uz: number;
  vx: number; vy: number; vz: number;
  nx: number; ny: number; nz: number;
  /** Half its length, half its beam, half its height; and the deck's height above the middle. */
  L: number; W: number; H: number; deck: number;
}

/** Which planet's ring it lies in, and where round the ring (radians: the lit north-west side). */
export const SPINDLE_PLANET = 'GRAXIS';
const ANGLE = 2.35;

let cached: SpindleFrame | null | undefined;

/** The Spindle's frame in ORIGIN REACH's space (null if GRAXIS or its ring is missing). */
export function spindleFrame(): SpindleFrame | null {
  if (cached !== undefined) return cached;
  const g = SECTORS[0]?.planets.find((p) => p.name === SPINDLE_PLANET);
  if (!g || !g.ring) return (cached = null);
  // The ring's plane: the planet's axis (z tilted about x, as planets.ts draws it) and two directions in it.
  const ct = Math.cos(g.tilt), st = Math.sin(g.tilt);
  const e2y = ct, e2z = st;
  const nx = 0, ny = -st, nz = ct;
  const rm = (g.ring.inner + g.ring.outer) / 2, wr = g.ring.outer - g.ring.inner;
  const c = Math.cos(ANGLE), s = Math.sin(ANGLE);
  // The middle at the ring's middle radius; along the tangent; across it, the radial direction.
  const L = Math.sqrt(g.ring.outer * g.ring.outer - rm * rm) * 0.96;
  const W = wr * 0.21, H = W * 0.55;
  cached = {
    cx: g.x + rm * c, cy: g.y + rm * s * e2y, cz: g.z + rm * s * e2z,
    ux: s, uy: -c * e2y, uz: -c * e2z,
    vx: c, vy: s * e2y, vz: s * e2z,
    nx, ny, nz,
    L, W, H, deck: H * 0.45,
  };
  return cached;
}

/** The Spindle's frame if these are ORIGIN REACH's planets (the ones whose ring it lies in), else null. */
export function spindleAmong(defs: readonly PlanetDef[]): SpindleFrame | null {
  const g = SECTORS[0]?.planets.find((p) => p.name === SPINDLE_PLANET);
  return g && defs.includes(g) ? spindleFrame() : null;
}

/** How far off the hull's outline (on the flight plane, seen from straight above) the way down is offered. */
export const SPINDLE_MARGIN = 220;

/**
 * Whether a point on the flight plane is over the Spindle: inside its outline seen from straight above (the
 * top-down view, where the hull lies right under the ship), widened by SPINDLE_MARGIN.
 */
export function overSpindle(x: number, y: number): boolean {
  const f = spindleFrame();
  if (!f) return false;
  // (The ring's tilt is slight: the outline is the hull's length and beam laid flat.)
  const dx = x - f.cx, dy = y - f.cy;
  const ul = Math.hypot(f.ux, f.uy), vl = Math.hypot(f.vx, f.vy);
  const a = (dx * f.ux + dy * f.uy) / ul / (f.L * ul + SPINDLE_MARGIN);
  const b = (dx * f.vx + dy * f.vy) / vl / (f.W * vl + SPINDLE_MARGIN);
  return a * a + b * b <= 1;
}
