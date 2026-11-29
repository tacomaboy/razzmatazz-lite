import type { Vec } from '../render/mesh';

/** Focal length of the kit's 480 x 270, 80 degree rest view, in pixels. */
export const F_REF = 270 / (2 * Math.tan(40 * Math.PI / 180));

export interface Face {
  points: readonly Vec[];
  center: Vec;
  normal: Vec;
  color: number;
  glass: number;
  ink: number;
  screen: number;
  /** One face of a closed solid, its normal outward: not drawn while it faces away from the eye. */
  cull?: boolean;
  /** (game/cockpit3d.ts: a still face's glow from the screens and the lamps, worked out once.) */
  spill?: number;
  lampF?: number[];
}
export type Model = Face[];

/** Make the faces from `from` on one closed solid round `c`: each normal turned outward, and culled facing away. */
export function solid(mesh: Model, from: number, c: Vec): void {
  for (let i = from; i < mesh.length; i++) {
    const f = mesh[i], n = f.normal;
    if ((f.center[0]-c[0])*n[0] + (f.center[1]-c[1])*n[1] + (f.center[2]-c[2])*n[2] < 0) f.normal = [-n[0], -n[1], -n[2]];
    f.cull = true;
  }
}
export const at = (a: Vec, b: Vec, t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export function face(mesh: Model, points: readonly Vec[], color: number, glass = 0, ink = 0, screen = -1): void {
  const [a, b, c] = points;
  const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2];
  const u = c[0] - a[0], v = c[1] - a[1], w = c[2] - a[2];
  const nx = y * w - z * v, ny = z * u - x * w, nz = x * v - y * u;
  const len = Math.hypot(nx, ny, nz) || 1;
  const center: [number, number, number] = [0, 0, 0];
  for (const p of points) for (let i = 0; i < 3; i++) center[i] += p[i] / points.length;
  mesh.push({ points, center, normal: [nx / len, ny / len, nz / len], color, glass, ink, screen });
}

export function join(mesh: Model, a: readonly Vec[], b: readonly Vec[], colors: readonly number[]): void {
  for (let i = 0; i < a.length; i++) {
    const j = (i + 1) % a.length;
    face(mesh, [a[i], a[j], b[j], b[i]], colors[i % colors.length]);
  }
}

export function block(mesh: Model, x: number, y: number, z: number, w: number, h: number, d: number, c: number, edge = c, ink = 0): void {
  const plane = (z: number): Vec[] => [[x-w,y+h,z],[x+w,y+h,z],[x+w,y-h,z],[x-w,y-h,z]];
  const a = plane(z-d), b = plane(z+d), from = mesh.length;
  face(mesh, a, c, 0, ink);
  join(mesh, a, b, [edge, c]);
  face(mesh, b, c);
  solid(mesh, from, [x, y, z]);
}

/** Rectangular extrusion with a brass cap down its cabin-facing edge. */
export function rib(mesh: Model, a: Vec, b: Vec, width: number, depth: number, c: number, stripe: number, sides: readonly number[], cap: number): void {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
  const x = -dy / len * width, y = dx / len * width;
  const ring = (p: Vec): Vec[] => [[p[0]-x,p[1]-y,p[2]-depth],[p[0]+x,p[1]+y,p[2]-depth],
    [p[0]+x,p[1]+y,p[2]+depth],[p[0]-x,p[1]-y,p[2]+depth]];
  const ra = ring(a), rb = ring(b);
  join(mesh, ra, rb, [c, ...sides]);
  face(mesh, ra, cap);
  face(mesh, rb, cap);
  if (stripe) {
    const line = (p: Vec, t: number): Vec => [p[0]+x*t,p[1]+y*t,p[2]-depth-.003];
    face(mesh, [line(a,.45),line(b,.45),line(b,.68),line(a,.68)], stripe);
  }
}

/** A point of a four-cornered face (u along its first edge, v down its second), `lift` off it toward the eye's side. */
export function onQuad(q: readonly Vec[], u: number, v: number, lift: number): Vec {
  const a = at(q[0], q[1], u), b = at(q[3], q[2], u), p = at(a, b, v);
  const e1 = [q[1][0]-q[0][0], q[1][1]-q[0][1], q[1][2]-q[0][2]], e2 = [q[3][0]-q[0][0], q[3][1]-q[0][1], q[3][2]-q[0][2]];
  let n = [e1[1]*e2[2]-e1[2]*e2[1], e1[2]*e2[0]-e1[0]*e2[2], e1[0]*e2[1]-e1[1]*e2[0]];
  const l = Math.hypot(n[0], n[1], n[2]) || 1;
  n = n.map(c => c / l);
  // (Toward the eye, at the origin.)
  if (n[0]*p[0] + n[1]*p[1] + n[2]*p[2] > 0) n = n.map(c => -c);
  return [p[0] + n[0]*lift, p[1] + n[1]*lift, p[2] + n[2]*lift];
}
/** A strip on a four-cornered face, u0..u1 along it and v0..v1 down it. */
export function strip(mesh: Model, q: readonly Vec[], u0: number, u1: number, v0: number, v1: number, color: number, lift = .006): void {
  face(mesh, [onQuad(q,u0,v0,lift), onQuad(q,u1,v0,lift), onQuad(q,u1,v1,lift), onQuad(q,u0,v1,lift)], color);
}
/** A gilt stud on a face (a small proud block, its top lit). */
export function stud(mesh: Model, q: readonly Vec[], u: number, v: number, r: number, color: number): void {
  // (One small proud square: from the seat a stud is a pixel or two.)
  const e = Math.hypot(q[1][0]-q[0][0], q[1][1]-q[0][1], q[1][2]-q[0][2]), f = Math.hypot(q[3][0]-q[0][0], q[3][1]-q[0][1], q[3][2]-q[0][2]);
  const du = r / e, dv = r / f;
  face(mesh, [onQuad(q,u-du,v-dv,.01), onQuad(q,u+du,v-dv,.01), onQuad(q,u+du,v+dv,.01), onQuad(q,u-du,v+dv,.01)], color);
}


/** Follow a canopy's edge, keeping each segment's stripe on the pilot-facing side. */
export function ribPath(mesh: Model, path: readonly Vec[], width: number, depth: number, color: number,
  stripe: number, sides: readonly number[], cap: number): void {
  for (let i = 1; i < path.length; i++) rib(mesh, path[i - 1], path[i], width, depth, color, stripe, sides, cap);
}

export function pane(mesh: Model, points: readonly Vec[], tint: number, opacity: number): void {
  face(mesh, points, tint, opacity);
}

export function vent(mesh: Model, quad: readonly Vec[], u0: number, u1: number, v: number, count: number,
  step: number, height: number, color: number, lift: number): void {
  for (let i = 0; i < count; i++) {
    const row = v + i * step;
    strip(mesh, quad, u0, u1, row, row + height, color, lift);
  }
}

export function lamp(mesh: Model, at: Vec, size: Vec, color: number, edge: number, ink: number): void {
  block(mesh, ...at, ...size, color, edge, ink);
}

/** A screen's lip, bevel and recessed glass on the same sloped, toed-in coordinate system. */
export function screenHousing(mesh: Model, p: (u: number, v: number, depth: number) => Vec,
  screen: 0 | 1, size: readonly [number, number], m: HousingMetal, addPlacard?: () => void): void {
  const rim = (w: number, h: number, d: number): Vec[] => [
    p(-w+.12,-h,d),p(w-.12,-h,d),p(w,-h+.13,d),p(w,h-.13,d),
    p(w-.12,h,d),p(-w+.12,h,d),p(-w,h-.13,d),p(-w,-h+.13,d),
  ];
  // The screen's glass (half across, half down the slope), and the rings round it.
  const [SW, SH] = size;
  const back = rim(SW+.18,SH+.21,.43), outer = rim(SW+.16,SH+.18,-.05), bevel = rim(SW+.08,SH+.09,-.18);
  join(mesh, outer, back, [m.panel, m.iron, m.bronze]);
  // The housing's sides: a seam down the middle of each and a gilt bead along its front edge.
  for (let k = 0; k < 8; k++) {
    const q = [outer[k], outer[(k+1)%8], back[(k+1)%8], back[k]];
    strip(mesh, q, 0, 1, .02, .07, k % 2 ? m.gold : m.bevel, .005);
    if (k % 2 === 0) {
      strip(mesh, q, .48, .52, .1, 1, m.seam, .005);
    }
  }
  join(mesh, outer, bevel, [m.ivory, m.gold, m.panel]);
  const inner = [
    p(-SW,-SH,-.18),p(SW,-SH,-.18),p(SW,-SH,-.18),p(SW,SH,-.18),
    p(SW,SH,-.18),p(-SW,SH,-.18),p(-SW,SH,-.18),p(-SW,-SH,-.18),
  ];
  // Long rim faces share the inset edge with the four small corner facets.
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    face(mesh, i % 2 ? [bevel[i], bevel[j], inner[i]] : [bevel[i], bevel[j], inner[j], inner[i]], i === 0 ? m.gold : m.bronze);
  }
  addPlacard?.();
  const glass = (d: number): Vec[] => {
    const l = screen === 1 ? -SW : SW, r = -l;
    return [p(l,-SH,d),p(r,-SH,d),p(r,SH,d),p(l,SH,d)];
  };
  join(mesh, glass(-.18), glass(-.13), [m.dark, m.iron]);
  face(mesh, glass(-.13), m.dark, 0, 0, screen);
}

export interface HousingMetal {
  panel: number; iron: number; bronze: number; gold: number; ivory: number; bevel: number; seam: number; dark: number;
}

export function radarDish(mesh: Model, rim: readonly Vec[], ring: readonly Vec[], inside: readonly Vec[],
  glass: readonly Vec[], outerMetal: readonly number[], innerMetal: readonly number[]): void {
  join(mesh, rim, ring, outerMetal);
  join(mesh, ring, inside, innerMetal);
  face(mesh, glass, 0, 0, 0, 2);
}

/** A mitered frame around a convex combiner, its widths in rest-view pixels. */
export function combinerFrame(mesh: Model, g: readonly Vec[], onGlass: (x: number, y: number) => Vec,
  color: number, foot: number): void {
  const n = g.length;
  // Offset the frame in projected pixels, then put its mitered corners back on the glass plane.
  const projected = g.map(([x, y, z]) => [160.9 * x / z, 160.9 * y / z]);
  const edges = projected.map(([x, y], i) => {
    const [bx, by] = projected[(i + 1) % n];
    const dx = bx - x, dy = by - y, length = Math.hypot(dx, dy);
    return { x: dy / length, y: -dx / length, width: i === 0 ? 3 : 2 };
  });
  const outer = projected.map(([x, y], i): Vec => {
    const a = edges[(i + n - 1) % n], b = edges[i];
    const dot = a.x * b.x + a.y * b.y;
    const alongA = (a.width - dot * b.width) / (1 - dot * dot);
    const alongB = (b.width - dot * a.width) / (1 - dot * dot);
    const sx = (x + alongA * a.x + alongB * b.x) / 160.9;
    const sy = (y + alongA * a.y + alongB * b.y) / 160.9;
    return onGlass(sx, sy);
  });
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    face(mesh, [g[i], g[j], outer[j], outer[i]], i === 0 ? foot : color);
  }
}

/** Convert coordinates relative to the hull's rest eye (right, nose, up) to cabin coordinates. */
export function bowTransform(tip: number): (x: number, y: number, z: number) => Vec {
  const ct = Math.cos(tip), st = Math.sin(tip);
  return (x, y, z) => [x, y * st + z * ct, y * ct - z * st];
}

/** Memoize the banded lighting ramp per paint colour. The shade receives packed framebuffer colours. */
export function shadeTable(shade: (color: number, level: number) => number): typeof shade {
  const colors = new Map<number, number[]>();
  return (color, level) => {
    let ramp = colors.get(color);
    if (!ramp) { ramp = []; colors.set(color, ramp); }
    const i = Math.round(level * 12);
    return ramp[i] ??= shade(color, level);
  };
}

/** A hull's own facets and livery, in right/nose/up coordinates relative to the rest eye.
 * Facets follow a cross-section from x0/z0 to x1/z1, along stations a through b. For a tapered hull,
 * use face() and bowTransform() directly with its station vertices.
 */
export function bowPlating(mesh: Model, cab: (x: number, y: number, z: number) => Vec) {
  const lift = (p: Vec, n: Vec, d: number): [number, number, number] => [p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d];
  /** A facet from (x0, z0) to (x1, z1) in section, between stations a and b, in the design's hull frame. */
  const facet = (s: number, x0: number, z0: number, x1: number, z1: number, a: number, b: number, color: number): void => {
    face(mesh, [cab(s * x0, a, z0), cab(s * x1, a, z1), cab(s * x1, b, z1), cab(s * x0, b, z0)], color);
  };
  /** Its outward normal (hull frame). */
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
      return cab(...lift([x, y, z], n, up));
    };
    face(mesh, [P(u0, a), P(u1, a), P(u1End, b), P(u0End, b)], color);
  };
  return { facet, strip };
}

/** An engraved plate's metal. Pair it with a Placard at its center for the live lettering. */
export function placardPlate(mesh: Model, front: readonly Vec[], back: readonly Vec[], color: number, edge: number): void {
  join(mesh, front, back, [edge]);
  face(mesh, front, color);
}

/** A console shell shaped by its top and bottom outlines, ready for trim, vents and lamps. */
export function consoleShell(mesh: Model, top: readonly Vec[], bottom: readonly Vec[],
  color: number, sides: readonly number[]): void {
  face(mesh, top, color);
  join(mesh, top, bottom, sides);
}
