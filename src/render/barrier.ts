/**
 * Two warnings drawn into the frame:
 *
 * - The sector's edge is a barrier field. Near it, a patch of glowing grid shows on the wall around
 *   the point nearest the pilot (on the plane beyond the edge when the camera looks straight down,
 *   where a wall would be seen edge-on), brighter the closer she is; touching it sends a ripple out
 *   from where she hit.
 * - With her shields down the screen's borders glow red, fading inward, throbbing on the beat.
 */
import type { Camera } from './camera';
import type { FrameBuffer } from './framebuffer';

/** The grid starts to show this far from the edge (world units). */
const SHOW = 650;
/**
 * The patch's radius and the grid's cell on screen (pixels): laid out in world units to match the
 * zoom, so it reads the same from any view, and the lines stay put on the wall as the pilot slides.
 */
const PATCH_PX = 140, CELL_PX = 16;
/** How long a ripple runs (seconds), and how far it spreads in that time (patch radii). */
const RIPPLE_T = 1.1, RIPPLE_REACH = 1.9;

export interface EdgeHit { x: number; y: number; t: number; power: number }

const P = { sx: 0, sy: 0, zc: 0, scale: 0 };

function project(cam: Camera, x: number, y: number, z: number): boolean {
  const dx = x - cam.tx, dy = y - cam.ty, dz = z - cam.tz;
  const zc = dx * cam.fx + dy * cam.fy + dz * cam.fz;
  const w = 1 + cam.k * zc;
  if (w < cam.nearW) return false;
  const iw = 1 / w;
  P.sx = cam.cx + cam.zoom * (dx * cam.rx + dy * cam.ry + dz * cam.rz) * iw;
  P.sy = cam.cy - cam.zoom * (dx * cam.ux + dy * cam.uy + dz * cam.uz) * iw;
  P.zc = zc;
  P.scale = cam.zoom * iw;
  return true;
}

/** Add light (0xAABBGGRR) to a pixel, scaled by `a`, behind anything nearer than `zc`. */
function glow(fb: FrameBuffer, x: number, y: number, zc: number, r: number, g: number, b: number, a: number): void {
  const xi = x | 0, yi = y | 0;
  if (xi < 0 || yi < 0 || xi >= fb.width || yi >= fb.height) return;
  const i = yi * fb.width + xi;
  if (zc >= fb.depth[i]) return;
  const c = fb.color[i];
  const cr = Math.min(255, (c & 255) + r * a);
  const cg = Math.min(255, ((c >>> 8) & 255) + g * a);
  const cb = Math.min(255, ((c >>> 16) & 255) + b * a);
  fb.color[i] = (0xff000000 | (cb << 16) | (cg << 8) | cr) >>> 0;
}

/**
 * The barrier grid near the pilot (at px, py) for a square sector `size` across. `top` (0..1) is
 * how far the camera looks straight down: 0 draws the grid on the wall, 1 on the plane beyond it.
 */
export function drawBarrier(fb: FrameBuffer, cam: Camera, size: number, px: number, py: number, now: number, hit: EdgeHit | null, top: number): void {
  // The four walls: a point on each nearest the pilot, the direction along it and the way out.
  const walls = [
    { d: px, ox: 0, oy: py, ax: 0, ay: 1, nx: -1, ny: 0 },
    { d: size - px, ox: size, oy: py, ax: 0, ay: 1, nx: 1, ny: 0 },
    { d: py, ox: px, oy: 0, ax: 1, ay: 0, nx: 0, ny: -1 },
    { d: size - py, ox: px, oy: size, ax: 1, ay: 0, nx: 0, ny: 1 },
  ];
  const age = hit ? now - hit.t : 1e9;
  for (const w of walls) {
    // Did the last hit land on this wall?
    const onWall = !!hit && age >= 0 && age < RIPPLE_T && Math.abs((hit.x - w.ox) * w.nx + (hit.y - w.oy) * w.ny) < 1;
    if (w.d > SHOW && !onWall) continue;
    // Size everything to the screen at the wall point nearest the pilot.
    if (!project(cam, w.ox, w.oy, 0)) continue;
    const ppu = Math.max(0.02, P.scale);
    const patch = PATCH_PX / ppu;
    const cell = 2 ** Math.round(Math.log2(CELL_PX / ppu));
    const near = Math.max(0, 1 - Math.max(0, w.d) / SHOW) ** 2;
    const uHit = onWall && hit ? (hit.x - w.ox) * w.ax + (hit.y - w.oy) * w.ay : 0;
    const power = onWall && hit ? hit.power : 0;
    const f = age / RIPPLE_T;
    const ringR = f * patch * RIPPLE_REACH, ringW = 5 / ppu;
    const ringA = onWall ? (1 - f) ** 1.5 * power : 0;
    const flash = onWall ? Math.max(0, 1 - age / 0.3) * power : 0, flashR = 26 / ppu;
    // How bright the grid is at (u, v) on the patch.
    const light = (u: number, v: number): number => {
      const r = Math.hypot(u, v);
      let a = r < patch ? near * (1 - r / patch) ** 2 * 0.6 : 0;
      if (ringA > 0) {
        const rh = Math.hypot(u - uHit, v);
        a += ringA * Math.exp(-(((rh - ringR) / ringW) ** 2)) * 1.3 + flash * Math.exp(-rh / flashR) * 1.3;
      }
      return a;
    };
    const along = w.ox * w.ax + w.oy * w.ay;
    const reach = Math.min(patch * 2.2, Math.max(patch, ringA > 0 ? ringR + ringW * 3 + Math.abs(uHit) : 0));
    const u0 = Math.ceil((along - reach) / cell) * cell - along;
    // On the wall (a vertical plane, v = height) and on the plane beyond the edge (v = outward).
    for (const surf of [0, 1]) {
      const k = surf === 0 ? 1 - top : top;
      if (k < 0.05) continue;
      const vMin = surf === 0 ? -reach * 0.5 : 0, vMax = surf === 0 ? reach * 0.5 : reach;
      const at = (u: number, v: number): boolean =>
        surf === 0
          ? project(cam, w.ox + w.ax * u, w.oy + w.ay * u, v)
          : project(cam, w.ox + w.ax * u + w.nx * v, w.oy + w.ay * u + w.ny * v, 0);
      // About a pixel a step.
      const step = 0.9 / ppu;
      const dot = (u: number, v: number, m: number): void => {
        const a = light(u, v) * k * m;
        if (a < 0.02 || !at(u, v)) return;
        glow(fb, P.sx, P.sy, P.zc - 2, 70, 170, 255, a);
      };
      // Lines across (constant u) and along (constant v), with a brighter knot where they cross.
      const v0 = Math.ceil(vMin / cell) * cell;
      for (let u = u0; u <= reach; u += cell) {
        for (let v = vMin; v <= vMax; v += step) dot(u, v, 1);
        for (let v = v0; v <= vMax; v += cell) {
          const a = light(u, v) * k;
          if (a >= 0.02 && at(u, v)) for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) glow(fb, P.sx + ox, P.sy + oy, P.zc - 2, 120, 200, 255, a * 0.7);
        }
      }
      for (let v = v0; v <= vMax; v += cell) for (let u = -reach; u <= reach; u += step) dot(u, v, 1);
      // The impact: a flash where she hit and a ring of light running out from it across the wall.
      if (ringA > 0.02) {
        for (const r of [ringR, ringR - 1 / ppu]) {
          if (r <= 0) continue;
          const n = Math.max(24, Math.ceil(2 * Math.PI * r * ppu));
          for (let i = 0; i < n; i++) {
            const th = (i / n) * 2 * Math.PI, u = uHit + Math.cos(th) * r, v = Math.sin(th) * r;
            if (v < vMin || v > vMax) continue;
            if (at(u, v)) glow(fb, P.sx, P.sy, P.zc - 2, 150, 225, 255, ringA * k * 0.9);
          }
        }
        for (let r = 0; flash > 0.02 && r < flashR; r += 0.9 / ppu) {
          const n = Math.max(6, Math.ceil(2 * Math.PI * r * ppu)), a = flash * k * (1 - r / flashR) ** 2 * 0.9;
          for (let i = 0; i < n; i++) {
            const th = (i / n) * 2 * Math.PI, u = uHit + Math.cos(th) * r, v = Math.sin(th) * r;
            if (v >= vMin && v <= vMax && at(u, v)) glow(fb, P.sx, P.sy, P.zc - 2, 200, 240, 255, a);
          }
        }
      }
    }
  }
}

/** Red borders, fading inward: `k` (0..1) is how strongly. */
export function drawShieldAlarm(fb: FrameBuffer, k: number): void {
  if (k <= 0.005) return;
  const W = fb.width, H = fb.height, c = fb.color;
  const band = Math.max(8, Math.round(Math.min(W, H) * 0.17));
  const R = 255, G = 34, B = 30;
  for (let y = 0; y < H; y++) {
    const dy = Math.min(y, H - 1 - y);
    const inRows = dy < band;
    for (let x = 0; x < W; x++) {
      const dx = Math.min(x, W - 1 - x);
      if (!inRows && dx >= band) { x = W - 1 - band; continue; }
      const d = Math.min(dx, dy);
      if (d >= band) continue;
      const f = 1 - d / band, a = k * f * f * 0.7;
      const i = y * W + x, p = c[i];
      const r = p & 255, g = (p >>> 8) & 255, b = (p >>> 16) & 255;
      c[i] = (0xff000000 | ((b + (B - b) * a) << 16) | ((g + (G - g) * a) << 8) | (r + (R - r) * a)) >>> 0;
    }
  }
}
