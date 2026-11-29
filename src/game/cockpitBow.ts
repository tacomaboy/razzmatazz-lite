/**
 * The Helios fighter's bow as seen from her helm (docs/cockpit3d.md), finer than her hull's own nose (two coarse
 * texels of gold, a stepped block from the seat): her nose's place and size, faceted as polygons in the cabin's frame.
 *
 * A pointed arch in section, the Helios lancet again: from the ridge a gentle upper facet, a steeper lower one to the
 * shoulder, a chamfer to the flank. Each facet turns its own way, so even a high sun lays a lit and a shaded side on the
 * nose and a band at every fold. Gold metal plating: a gilt spine on the ridge, an ivory lancet inlaid round it, the
 * plates' seams across with a bevel of light aft of each, a panel line down each lower facet, a crease of light along
 * the folds, a gilt lip at the crest; her livery on the chamfers (the plum of her flanks, her orange pinstripe).
 *
 * Built in her hull's frame round the helm's eye (x to starboard, y along her nose, z up; her hull texels, scale 1),
 * then turned into the cabin's (the view tipped down by the seat's tip). Her hull's own nose (BOW_CUT) is left out of
 * her hull from the seat while this is drawn in its place (game/seat.ts drawOwn).
 */
import { face, type Model } from './cockpitMesh';
import type { Vec } from '../render/mesh';

/** The box of her hull (texels from her pivot: x0, y0, z0, x1, y1, z1) the fine bow stands in for. */
export const BOW_CUT = [-1.2, 4.6, -3.5, 1.2, 11.5, 3];

const GOLD = 0xf2c14e, GOLD_D = 0xa8762c, GOLD_L = 0xffe08a, GOLD_M = 0xe0ac3e, IVORY = 0xfff1d0;
const PLUM = 0x6a4658, ORANGE = 0xf26725, INK = 0x2a1a22;

/** The helm's tip (game/seat.ts: the horizon a third of the way down an 80 degree view). */
const TIP = Math.atan((0.5 - 0.34) * 2 * Math.tan(40 * Math.PI / 180));
const CT = Math.cos(TIP), ST = Math.sin(TIP);
/** Her frame (x, along, up) round the eye to the cabin's (x, up, forward). */
const cab = (x: number, y: number, z: number): Vec => [x, y * ST + z * CT, y * CT - z * ST];
/** A pixel's size at a cabin point, at rest at 480 x 270: lines a pixel wide wherever they are. */
const F_REF = 270 / (2 * Math.tan(40 * Math.PI / 180));
const pix = (p: Vec): number => Math.hypot(p[0], p[1], p[2]) / F_REF;

export function buildBow(): Model {
  const mesh: Model = [];
  // Stations along the nose: where it comes out from under the glare shield, and its crest, where her hull steps down
  // to the tip (past it the nose falls more steeply than the line of sight: the tip is not seen from the seat).
  const Y0 = 0.72, Y1 = 3.5;
  // The section (x, z): ridge, the upper fold, the shoulder, the flank.
  const R = -0.55, Mx = 0.3, Mz = -0.7, Sx = 0.66, Sz = -0.96, Ex = 1.0, Ez = -1.3;
  const seams = [1.32, 2.05, 2.75];
  const lift = (p: Vec, n: Vec, d: number): Vec => [p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d];
  /** A facet from (x0, z0) to (x1, z1) in section, between stations a and b, with its outward normal. */
  const facet = (s: number, x0: number, z0: number, x1: number, z1: number, a: number, b: number, color: number): void => {
    face(mesh, [cab(s * x0, a, z0), cab(s * x1, a, z1), cab(s * x1, b, z1), cab(s * x0, b, z0)], color);
  };
  /** Its outward normal (her frame). */
  const normal = (s: number, x0: number, z0: number, x1: number, z1: number): Vec => {
    // (Every facet falls outward from the ridge: its normal is up and out.)
    const l = Math.hypot(x1 - x0, z1 - z0);
    return [s * (z0 - z1) / l, 0, (x1 - x0) / l];
  };
  /**
   * A strip on a facet: across it (from u0 to u1 of the way from its inner edge to its outer) between stations a and b,
   * a hair proud of it.
   */
  const strip = (s: number, x0: number, z0: number, x1: number, z1: number, u0: number, u1: number, a: number, b: number, color: number, up = 0.004, u0End = u0, u1End = u1): void => {
    const n = normal(s, x0, z0, x1, z1), P = (u: number, y: number): Vec => {
      const x = s * (x0 + (x1 - x0) * u), z = z0 + (z1 - z0) * u;
      return cab(...(lift([x, y, z], n, up) as [number, number, number]));
    };
    face(mesh, [P(u0, a), P(u1, a), P(u1End, b), P(u0End, b)], color);
  };
  /** A line across a facet at station y, a pixel or so wide however foreshortened (its width along the nose). */
  const across = (y: number, x: number, z: number): number => {
    const p = cab(x, y, z), w = pix(p);
    // (Seen end on, a band along the nose is foreshortened by the sight line's slope to it.)
    const k = Math.hypot(p[0], p[1], p[2]) / Math.max(0.05, Math.abs(p[1]) + 0.25 * p[2]);
    return 1.25 * w * Math.min(6, k);
  };
  // Convert pixel width to a fraction of the facet measured perpendicular to its projected edge.
  const alongEdge = (x: number, z: number, otherX: number, otherZ: number, y: number, pixels: number): number => {
    const p = cab(x, y, z), q = cab(otherX, y, otherZ), end = cab(x, y === Y0 ? Y1 : Y0, z);
    const dx = end[0] * p[2] / end[2] - p[0], dy = end[1] * p[2] / end[2] - p[1];
    const acrossX = q[0] * p[2] / q[2] - p[0], acrossY = q[1] * p[2] / q[2] - p[1];
    const span = Math.abs(dx * acrossY - dy * acrossX) / Math.hypot(dx, dy);
    const width = pixels * pix(p) * p[2] / Math.hypot(...p);
    return width * p[2] / (span * q[2] + width * (p[2] - q[2]));
  };
  const sections: [number, number, number, number, number][] = [
    // x0, z0, x1, z1, colour
    [0, R, Mx, Mz, GOLD], [Mx, Mz, Sx, Sz, GOLD_M], [Sx, Sz, Ex, Ez, PLUM],
  ];
  for (const s of [-1, 1]) {
    for (const [x0, z0, x1, z1, color] of sections) {
      facet(s, x0, z0, x1, z1, Y0, Y1, color);
      const chamfer = color === PLUM, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      // The plates' seams across, dark gilt (on the chamfer a darker plum), with a bevel of light aft of each.
      for (const y of seams) {
        const w = across(y, s * mx, mz);
        strip(s, x0, z0, x1, z1, 0, 1, y - w / 2, y + w / 2, chamfer ? INK : GOLD_D);
        strip(s, x0, z0, x1, z1, 0, 1, y - w * 1.5, y - w / 2, chamfer ? 0x8a6274 : GOLD_L);
      }
      // The crest's lip.
      const lw = across(Y1, s * mx, mz);
      strip(s, x0, z0, x1, z1, 0, 1, Y1 - lw, Y1, chamfer ? ORANGE : GOLD_L);
    }
    // A crease of light along the upper fold and the shoulder.
    for (const [x, z, xn, zn] of [[Mx, Mz, Sx, Sz], [Sx, Sz, Ex, Ez]] as const) {
      const w = pix(cab(x, 2, z)) * 1.1, len = Math.hypot(xn - x, zn - z);
      strip(s, x, z, xn, zn, 0, Math.min(0.5, w * 2.2 / len), Y0, Y1, GOLD_L);
    }
    // A panel line down each lower facet.
    strip(s, Mx, Mz, Sx, Sz, 0.55, 0.55 + 0.05, Y0, Y1 - 0.2, GOLD_D);
    // The shoulder line sits on the gold facet so the chamfer has room for both orange and plum.
    const shoulder = (y: number): number => 1 - alongEdge(Sx, Sz, Mx, Mz, y, 1.6);
    const orange = (y: number): number => alongEdge(Sx, Sz, Ex, Ez, y, 2.1);
    const flank = (y: number): number => 1 - alongEdge(Ex, Ez, Sx, Sz, y, 1.5);
    strip(s, Mx, Mz, Sx, Sz, shoulder(Y0), 1, Y0, Y1, INK, .008, shoulder(Y1), 1);
    strip(s, Sx, Sz, Ex, Ez, 0, orange(Y0), Y0, Y1, ORANGE, .008, 0, orange(Y1));
    strip(s, Sx, Sz, Ex, Ez, flank(Y0), 1, Y0, Y1, INK, .008, flank(Y1), 1);
    // The gilt spine on the ridge: its two halves, one each side (the light takes each its own way).
    strip(s, 0, R, Mx, Mz, 0, 0.07, Y0, Y1, s < 0 ? GOLD_L : GOLD_D, 0.006);
    // The ivory lancet inlaid round it: upright to 40% of the way, then closing to its point; under a gilt bead.
    const L0 = 1.55, L1 = 3.2, n = 6;
    const half = (k: number): number => (k < 0.4 ? 0.12 : 0.12 * Math.max(0, 1 - ((k - 0.4) / 0.6) ** 1.6)) / Mx;
    for (let i = 0; i < n; i++) {
      const ka = i / n, kb = (i + 1) / n, ya = L0 + (L1 - L0) * ka, yb = L0 + (L1 - L0) * kb;
      const bead = pix(cab(0, (ya + yb) / 2, R)) * 1.2 / Mx;
      strip(s, 0, R, Mx, Mz, 0.07, half(ka) + bead, ya, yb, GOLD_L, 0.004);
      if (half(ka) > 0.08) strip(s, 0, R, Mx, Mz, 0.07, half(ka), ya, yb, IVORY, 0.005);
    }
  }
  return mesh;
}
