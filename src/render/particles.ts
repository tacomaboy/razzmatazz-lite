/**
 * Particle pool (struct-of-arrays, no per-frame allocation) and laser-beam lines,
 * splatted into the software framebuffer with the shared camera projection.
 */
import type { Camera } from './camera';
import type { FrameBuffer } from './framebuffer';
import { mix } from './color';
import { worldBeat } from './worldBeat';

export class Particles {
  private x: Float32Array;
  private y: Float32Array;
  private z: Float32Array;
  private vx: Float32Array;
  private vy: Float32Array;
  private vz: Float32Array;
  private age: Float32Array;
  private life: Float32Array;
  private size: Float32Array;
  private gravity: Float32Array;
  private drag: Float32Array;
  private ramps: Uint32Array[];
  private exhaust: Uint8Array;
  private n: number;

  constructor(capacity: number = 4096) {
    this.x = new Float32Array(capacity);
    this.y = new Float32Array(capacity);
    this.z = new Float32Array(capacity);
    this.vx = new Float32Array(capacity);
    this.vy = new Float32Array(capacity);
    this.vz = new Float32Array(capacity);
    this.age = new Float32Array(capacity);
    this.life = new Float32Array(capacity);
    this.size = new Float32Array(capacity);
    this.gravity = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);
    this.ramps = new Array<Uint32Array>(capacity);
    this.exhaust = new Uint8Array(capacity);
    this.n = 0;
  }

  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, ramp: Uint32Array, gravity: number = 0, drag: number = 0, exhaust = false): void {
    if (this.n >= this.x.length) return;
    const i = this.n++;
    this.x[i] = x;
    this.y[i] = y;
    this.z[i] = z;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.vz[i] = vz;
    this.age[i] = 0;
    this.life[i] = life;
    this.size[i] = size;
    this.gravity[i] = gravity;
    this.drag[i] = drag;
    this.ramps[i] = ramp;
    this.exhaust[i] = exhaust ? 1 : 0;
  }

  update(dt: number, groundZ: (x: number, y: number) => number, onSplash?: (x: number, y: number) => void): void {
    const { x, y, z, vx, vy, vz, age, life, gravity, drag, n } = this;
    let live = 0;

    for (let i = 0; i < n; ++i) {
      age[i] += dt;
      if (age[i] >= life[i]) continue;

      const g = gravity[i];
      vz[i] -= g * dt;
      if (g > 0) {
        const ground = groundZ(x[i], y[i]);
        if (z[i] <= ground) {
          if (ground <= 0.01) {
            // water
            if (onSplash) onSplash(x[i], y[i]);
            continue;
          } else {
            z[i] = ground;
            vz[i] = -vz[i] * 0.3;
            vx[i] *= 0.6;
            vy[i] *= 0.6;
          }
        }
      }

      const d = drag[i];
      if (d > 0) {
        const exp = Math.exp(-d * dt);
        vx[i] *= exp;
        vy[i] *= exp;
        vz[i] *= exp;
      }

      x[i] += vx[i] * dt;
      y[i] += vy[i] * dt;
      z[i] += vz[i] * dt;

      this.ramps[live] = this.ramps[i];
      this.exhaust[live] = this.exhaust[i];
      this.x[live] = x[i];
      this.y[live] = y[i];
      this.z[live] = z[i];
      this.vx[live] = vx[i];
      this.vy[live] = vy[i];
      this.vz[live] = vz[i];
      this.age[live] = age[i];
      this.life[live] = life[i];
      this.size[live] = this.size[i];
      this.gravity[live] = g;
      this.drag[live] = d;

      ++live;
    }

    this.n = live;
  }

  draw(fb: FrameBuffer, cam: Camera): void {
    const { x, y, z, age, life, size, ramps, exhaust, n } = this;
    const pulse = worldBeat.kick * 0.13;
    const { width, height, color, depth } = fb;
    const { tx, ty, tz, fx, fy, fz, rx, ry, rz, ux, uy, uz, cx, cy, zoom, nearW } = cam;

    for (let i = 0; i < n; ++i) {
      const dx = x[i] - tx;
      const dy = y[i] - ty;
      const dz = z[i] - tz;
      const zc = dx * fx + dy * fy + dz * fz;
      const w = 1 + cam.k * zc;
      if (w < nearW) continue;

      const iw = 1 / w;
      const sx = cx + zoom * (dx * rx + dy * ry + dz * rz) * iw;
      const sy = cy - zoom * (dx * ux + dy * uy + dz * uz) * iw;

      const ramp = ramps[i];
      const idx = Math.min(ramp.length - 1, Math.floor(age[i] / life[i] * ramp.length));
      const c = pulse > 0 && exhaust[i] ? mix(ramp[idx], 0xffffffff, pulse) : ramp[idx];

      const half = Math.min(12, 0.5 * size[i] * zoom * iw);
      let x0 = Math.floor(sx - half + 0.5);
      let x1 = Math.floor(sx + half + 0.5);
      if (x1 <= x0) x1 = x0 + 1;
      let y0 = Math.floor(sy - half + 0.5);
      let y1 = Math.floor(sy + half + 0.5);
      if (y1 <= y0) y1 = y0 + 1;

      const clipX0 = Math.max(0, x0);
      const clipX1 = Math.min(width, x1);
      const clipY0 = Math.max(0, y0);
      const clipY1 = Math.min(height, y1);

      for (let y = clipY0; y < clipY1; ++y) {
        const row = y * width;
        for (let x = clipX0; x < clipX1; ++x) {
          const idx = row + x;
          if (zc < depth[idx]) {
            depth[idx] = zc;
            color[idx] = c;
          }
        }
      }
    }
  }

  get count(): number {
    return this.n;
  }

  clear(): void {
    this.n = 0;
  }
}

/** A beam's halo over open space: farther than anything drawn (planets' backdrop is 1e6), nearer than the sky. */
const HALO_DEPTH = 1e7;

export function drawBeam(fb: FrameBuffer, cam: Camera, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, core: number, glow: number, thick: boolean): void {
  const { width, height, color, depth } = fb;
  const { tx, ty, tz, fx, fy, fz, rx, ry, rz, ux, uy, uz, cx, cy, zoom, nearW } = cam;

  let dx0 = x0 - tx;
  let dy0 = y0 - ty;
  let dz0 = z0 - tz;
  let zc0 = dx0 * fx + dy0 * fy + dz0 * fz;
  let w0 = 1 + cam.k * zc0;
  if (w0 < nearW) return;

  let dx1 = x1 - tx;
  let dy1 = y1 - ty;
  let dz1 = z1 - tz;
  let zc1 = dx1 * fx + dy1 * fy + dz1 * fz;
  let w1 = 1 + cam.k * zc1;
  if (w1 < nearW) return;

  const iw0 = 1 / w0;
  const sx0 = cx + zoom * (dx0 * rx + dy0 * ry + dz0 * rz) * iw0;
  const sy0 = cy - zoom * (dx0 * ux + dy0 * uy + dz0 * uz) * iw0;

  const iw1 = 1 / w1;
  const sx1 = cx + zoom * (dx1 * rx + dy1 * ry + dz1 * rz) * iw1;
  const sy1 = cy - zoom * (dx1 * ux + dy1 * uy + dz1 * uz) * iw1;

  const dxScreen = Math.abs(sx1 - sx0);
  const dyScreen = Math.abs(sy1 - sy0);
  const steps = Math.max(1, Math.ceil(Math.max(dxScreen, dyScreen)));

  // Pass 0 lays the glow halo (no depth write), pass 1 the core on top of it.
  for (let pass = thick ? 0 : 1; pass < 2; pass++) {
    for (let s = 0; s <= steps; ++s) {
      const t = s / steps;
      const x = Math.floor(sx0 + (sx1 - sx0) * t);
      const y = Math.floor(sy0 + (sy1 - sy0) * t);
      const zc = zc0 + (zc1 - zc0) * t;
      if (x < 0 || x >= width || y < 0 || y >= height) continue;
      if (pass === 1) {
        const idx = y * width + x;
        if (zc < depth[idx]) {
          depth[idx] = zc;
          color[idx] = core;
        }
        continue;
      }
      for (let dy = -1; dy <= 1; ++dy) {
        for (let dx = -1; dx <= 1; ++dx) {
          if ((dx === 0) === (dy === 0)) continue; // 4-neighbourhood only
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          const nidx = ny * width + nx;
          if (zc < depth[nidx]) {
            color[nidx] = glow;
            // (Over open space the sky is painted later wherever nothing was drawn: a far depth keeps it off the halo,
            // as post.ts's outlines do. Anything really there, a planet's backdrop included, still draws over it.)
            if (depth[nidx] === Infinity) depth[nidx] = HALO_DEPTH;
          }
        }
      }
    }
  }
}

export function projectPoint(cam: Camera, x: number, y: number, z: number, out: { sx: number; sy: number; zc: number; scale: number }): boolean {
  const { tx, ty, tz, fx, fy, fz, rx, ry, rz, ux, uy, uz, cx, cy, zoom, nearW } = cam;
  const dx = x - tx;
  const dy = y - ty;
  const dz = z - tz;
  const zc = dx * fx + dy * fy + dz * fz;
  const w = 1 + cam.k * zc;
  if (w < nearW) return false;

  const iw = 1 / w;
  out.sx = cx + zoom * (dx * rx + dy * ry + dz * rz) * iw;
  out.sy = cy - zoom * (dx * ux + dy * uy + dz * uz) * iw;
  out.zc = zc;
  out.scale = zoom * iw;

  return true;
}
