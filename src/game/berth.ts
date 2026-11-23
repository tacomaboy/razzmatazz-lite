/** Bounds in station texels. Columns keep the berth alongside the collar where the hull fits. */
export type DockBounds = [number, number, number, number, number, number];
export type DockXYZ = readonly [number, number, number];
export type DockAxes = readonly [number, number, number, number];

export function dockColumns(visit: (add: (x: number, y: number, z: number) => void) => void): DockBounds[] {
  const cells = new Map<number, DockBounds>();
  visit((x, y, z) => {
    const key = Math.floor(x / 4) * 65536 + Math.floor(y / 4);
    const b = cells.get(key);
    if (b) {
      b[0] = Math.min(b[0], x - 0.5); b[3] = Math.max(b[3], x + 0.5);
      b[1] = Math.min(b[1], y - 0.5); b[4] = Math.max(b[4], y + 0.5);
      b[2] = Math.min(b[2], z - 0.5); b[5] = Math.max(b[5], z + 0.5);
    } else cells.set(key, [x - 0.5, y - 0.5, z - 0.5, x + 0.5, y + 0.5, z + 0.5]);
  });
  return [...cells.values()];
}

export function berthAxes(at: DockXYZ, yaw: number): DockAxes {
  const fx = Math.cos(yaw), fy = -Math.sin(yaw);
  const side = -fy * at[0] + fx * at[1] < 0 ? -1 : 1;
  return [fx, fy, -fy * side, fx * side];
}

/** A moving part stays inside this envelope throughout its cycle, including the ends of its track. */
export function dockPartBounds(at: DockXYZ, pivot: DockXYZ, yaw: number,
  motion: { tilt?: number; axis?: string; spin?: number; sweep?: number; slide?: DockXYZ; bob?: number },
  visit: (add: (x: number, y: number, z: number) => void) => void): DockBounds {
  const b: DockBounds = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  const c = Math.cos(yaw), s = Math.sin(yaw), ca = Math.cos(motion.tilt ?? 0), sa = Math.sin(motion.tilt ?? 0);
  const turn = motion.spin || motion.sweep;
  visit((x, y, z) => {
    x -= pivot[0]; y -= pivot[1]; z -= pivot[2];
    const ly = y * ca - z * sa, lz = y * sa + z * ca;
    let rx = x * c + ly * s, ry = -x * s + ly * c, rz = lz;
    let dx = 1, dy = 1, dz = 1;
    if (turn && motion.axis === 'x') {
      const r = Math.hypot(y, z);
      rx = x * c; ry = -x * s; rz = 0;
      dx += Math.abs(s) * r; dy += Math.abs(c) * r; dz += r;
    } else if (turn) {
      const r = Math.hypot(x, ly);
      rx = ry = 0; dx += r; dy += r;
    }
    b[0] = Math.min(b[0], rx - dx); b[3] = Math.max(b[3], rx + dx);
    b[1] = Math.min(b[1], ry - dy); b[4] = Math.max(b[4], ry + dy);
    b[2] = Math.min(b[2], rz - dz); b[5] = Math.max(b[5], rz + dz);
  });
  const [sx, sy, sz] = motion.slide ?? [0, 0, 0], bob = Math.abs(motion.bob ?? 0);
  return [
    b[0] + at[0] + Math.min(0, sx), b[1] + at[1] + Math.min(0, sy), b[2] + at[2] + Math.min(0, sz) - bob,
    b[3] + at[0] + Math.max(0, sx), b[4] + at[1] + Math.max(0, sy), b[5] + at[2] + Math.max(0, sz) + bob,
  ];
}

export function berthClearance(bounds: DockBounds[], at: DockXYZ, axes: DockAxes,
  hl: number, hb: number, hh: number, flight: number, scale: number) {
  const [fx, fy, ox, oy] = axes;
  const f0 = at[0] * fx + at[1] * fy, o0 = at[0] * ox + at[1] * oy;
  let reach = 0;
  let rest = 0, lane = 0, fly = 0;
  for (const [x0, y0, z0, x1, y1, z1] of bounds) {
    fly = Math.max(fly, z1 + hh + 6 / scale - flight);
    if (z1 < at[2] - hh || z0 > flight + hh) continue;
    const fMin = fx * (fx < 0 ? x1 : x0) + fy * (fy < 0 ? y1 : y0) - f0;
    const fMax = fx * (fx < 0 ? x0 : x1) + fy * (fy < 0 ? y0 : y1) - f0;
    reach = Math.max(reach, -fMin, fMax);
    const edge = ox * (ox < 0 ? x0 : x1) + oy * (oy < 0 ? y0 : y1) - o0;
    lane = Math.max(lane, edge);
    if (z0 <= at[2] + hh && fMin <= hl && fMax >= -hl) rest = Math.max(rest, edge);
  }
  const gap = hb + 6 / scale;
  return { rest: rest + gap, lane: lane + gap, run: hl + Math.max(160 / scale, reach + 6 / scale), fly };
}

export interface BerthPose {
  x: number; y: number; z: number; h: number;
  gx: number; gy: number; ex: number; ey: number;
  bx: number; by: number;
}

/** Fly along the clear lane, then use the side thrusters to close the gap to the collar. */
export function berthGlide(p: BerthPose, k: number, leaving: boolean, out: { x: number; y: number; z: number; h: number }): void {
  const t = leaving ? k : 1 - k;
  const gx = leaving ? p.ex : p.gx, gy = leaving ? p.ey : p.gy;
  const slide = Math.hypot(p.bx - p.x, p.by - p.y);
  const run = Math.hypot(gx - p.bx, gy - p.by);
  const split = slide / (slide + run);
  if (t < split) {
    const a = t / split, e = a * a * (3 - 2 * a);
    out.x = p.x + (p.bx - p.x) * e;
    out.y = p.y + (p.by - p.y) * e;
    out.z = p.z;
  } else {
    const a = (t - split) / (1 - split), e = a * a * (3 - 2 * a);
    out.x = p.bx + (gx - p.bx) * e;
    out.y = p.by + (gy - p.by) * e;
    out.z = p.z * (1 - e);
  }
  out.h = p.h;
}
