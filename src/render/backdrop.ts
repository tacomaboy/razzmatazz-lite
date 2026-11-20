/**
 * Deep-space backdrop: a procedural nebula skybox, a starfield on the celestial
 * sphere, the sun, and world-anchored space dust.
 *
 * The sky is drawn with a "background camera" that shares the real camera's
 * orientation but never goes narrower than a 40-degree field of view. In
 * perspective views it matches the scene exactly; in orthographic views (where
 * every pixel's ray points the same way and a skybox could not exist) it still
 * shows a patch of sky. Because it follows yaw and pitch, the sky sweeps
 * continuously during view transitions. A slight positional parallax keeps it
 * alive when flying straight. The sky fills only pixels nothing else covered,
 * and never writes depth.
 */
import type { Camera } from './camera';
import type { FrameBuffer } from './framebuffer';
import { CubeMap } from './cubemap';
import { Noise3D, mulberry32 } from '../core/noise';
import { BAYER4, DEG } from '../core/math';
import { hex, mix } from './color';

const MIN_FOV = 40 * DEG;

/**
 * Perspective factor of the background camera: the real one in wide perspective
 * views, a virtual 40-degree lens in narrow or orthographic ones.
 */
export function backgroundK(cam: Camera): number {
  return (2 * cam.zoom * Math.tan(Math.max(cam.fov, MIN_FOV) / 2)) / cam.H;
}
const PARALLAX = 0.00006;

export class Backdrop {
  private dens: CubeMap;
  private hue: CubeMap;
  /** [hue palette 0..3][density level 0..15] -> packed color. */
  private lut = new Uint32Array(4 * 16);
  private starDir: Float32Array;
  private starCol: Uint32Array;
  private starMag: Uint8Array;
  private sunX: number;
  private sunY: number;
  private sunZ: number;
  private sunDisc: number;
  private sunCorona: number;
  private showSun: boolean;
  // Per-frame background camera.
  private kbg = 0;
  private shx = 0;
  private shy = 0;

  /**
   * @param seed  sky noise seed
   * @param sun   light travel direction, disc/corona colors (0xRRGGBB); black-hole sectors draw no disc
   * @param hues  four [dark, mid, bright] nebula ramps (0xRRGGBB) for this sector's sky
   */
  constructor(seed: number, sun: { travel: [number, number, number]; disc: number; corona: number; blackHole?: boolean }, hues: number[][]) {
    const n = new Noise3D(seed);
    const n2 = new Noise3D(seed + 9);
    // Galactic plane: stars and gas concentrate in a band across the sky.
    const gl = Math.hypot(0.62, -0.74, 0.25);
    const gx = 0.62 / gl, gy = -0.74 / gl, gz = 0.25 / gl;
    this.dens = new CubeMap(128, (x, y, z) => {
      const p = x * gx + y * gy + z * gz;
      const band = Math.exp(-(p * p) / 0.05);
      const f = n.fbm(x * 2.1, y * 2.1, z * 2.1, 5) * 0.5 + 0.5;
      const w = n.fbm(x * 6 + 7, y * 6 - 3, z * 6 + 1, 3) * 0.5 + 0.5;
      return Math.max(0, Math.min(1, ((f * 0.85 + w * 0.3) * (0.42 + 0.9 * band) - 0.24) * 1.3));
    });
    this.hue = new CubeMap(48, (x, y, z) => n2.fbm(x * 1.4 + 20, y * 1.4, z * 1.4, 3) * 0.75 + 0.5);

    const voidC = hex(0x05060f);
    for (let p = 0; p < 4; p++) {
      const stops = [voidC, ...hues[p % hues.length].map(hex)];
      for (let i = 0; i < 16; i++) {
        const t = (i / 15) * (stops.length - 1);
        const s = Math.min(stops.length - 2, Math.floor(t));
        this.lut[p * 16 + i] = mix(stops[s], stops[s + 1], t - s);
      }
    }

    // Stars: uniform on the sphere plus extra in the galactic band.
    const N = 9000;
    const rnd = mulberry32(seed + 3);
    this.starDir = new Float32Array(N * 3);
    this.starCol = new Uint32Array(N);
    this.starMag = new Uint8Array(N);
    const tints = [0xffffff, 0xffffff, 0xcfe0ff, 0xfff1c8, 0xffcf9a, 0xff9e86, 0xa8c4ff].map(hex);
    for (let i = 0; i < N; i++) {
      let x: number, y: number, z: number, l: number;
      for (;;) {
        x = rnd() * 2 - 1; y = rnd() * 2 - 1; z = rnd() * 2 - 1;
        l = Math.hypot(x, y, z);
        if (l > 0.05 && l <= 1) break;
      }
      x /= l; y /= l; z /= l;
      if (i % 5 < 2) {
        // Pull toward the band.
        const p = x * gx + y * gy + z * gz;
        const pull = p * 0.85;
        x -= gx * pull; y -= gy * pull; z -= gz * pull;
        l = Math.hypot(x, y, z);
        x /= l; y /= l; z /= l;
      }
      this.starDir[i * 3] = x;
      this.starDir[i * 3 + 1] = y;
      this.starDir[i * 3 + 2] = z;
      const r = rnd();
      this.starMag[i] = r < 0.02 ? 0 : r < 0.18 ? 1 : 2;
      const base = tints[Math.floor(rnd() * tints.length)];
      this.starCol[i] = this.starMag[i] === 2 ? mix(base, voidC, 0.45 + rnd() * 0.25) : base;
    }
    const [tx, ty, tz] = sun.travel;
    const sl = Math.hypot(tx, ty, tz);
    this.sunX = -tx / sl;
    this.sunY = -ty / sl;
    this.sunZ = -tz / sl;
    this.sunDisc = hex(sun.disc);
    this.sunCorona = hex(sun.corona);
    this.showSun = !sun.blackHole;
  }

  /** Set up the background camera for this frame. */
  begin(cam: Camera): void {
    this.kbg = backgroundK(cam);
    this.shx = -cam.tx * PARALLAX;
    this.shy = -cam.ty * PARALLAX;
  }

  /** Fill every still-empty pixel with the nebula sky. */
  drawSky(fb: FrameBuffer, cam: Camera): void {
    const W = fb.width, H = fb.height;
    const color = fb.color, depth = fb.depth;
    const kb = this.kbg, zoom = cam.zoom;
    const dens = this.dens, hue = this.hue, lut = this.lut;
    const sx = (kb * cam.rx) / zoom, sy = (kb * cam.ry) / zoom;
    for (let py = 0; py < H; py++) {
      const b = -(py + 0.5 - cam.cy) / zoom;
      const a0 = (0.5 - cam.cx) / zoom;
      let dx = cam.fx + kb * (a0 * cam.rx + b * cam.ux) + this.shx;
      let dy = cam.fy + kb * (a0 * cam.ry + b * cam.uy) + this.shy;
      const dz = cam.fz + kb * b * cam.uz;
      const brow = (py & 3) << 2;
      let idx = py * W;
      for (let px = 0; px < W; px++, idx++, dx += sx, dy += sy) {
        if (depth[idx] !== Infinity) continue;
        const th = BAYER4[brow | (px & 3)];
        const hv = hue.sample(dx, dy, dz) * (3 / 255) + th - 0.5;
        const hp = hv < 0 ? 0 : hv > 3 ? 3 : hv | 0;
        let lv = dens.sample(dx, dy, dz) * (15 / 255) + th - 0.5;
        lv = lv < 0 ? 0 : lv > 15 ? 15 : lv | 0;
        color[idx] = lut[hp * 16 + lv];
      }
    }
  }

  /** Stars and the sun, on sky pixels only. */
  drawStars(fb: FrameBuffer, cam: Camera, time: number): void {
    const W = fb.width, H = fb.height;
    const color = fb.color, depth = fb.depth;
    const f = cam.zoom / this.kbg;
    const dirs = this.starDir, cols = this.starCol, mags = this.starMag;
    const N = cols.length;
    const put = (x: number, y: number, c: number) => {
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      const i = y * W + x;
      if (depth[i] === Infinity) color[i] = c;
    };
    for (let i = 0; i < N; i++) {
      const x = dirs[i * 3] + this.shx, y = dirs[i * 3 + 1] + this.shy, z = dirs[i * 3 + 2];
      const zc = x * cam.fx + y * cam.fy + z * cam.fz;
      if (zc <= 0.05) continue;
      const px = Math.floor(cam.cx + (f * (x * cam.rx + y * cam.ry)) / zc);
      const py = Math.floor(cam.cy - (f * (x * cam.ux + y * cam.uy + z * cam.uz)) / zc);
      if (px < -2 || py < -2 || px > W + 1 || py > H + 1) continue;
      const m = mags[i];
      const c = cols[i];
      if (m === 0) {
        // Bright star: a crisp plus with a twinkling halo.
        put(px, py, c);
        const tw = Math.sin(time * 3 + i) > -0.2;
        const g = mix(c, 0xff0a0a14, 0.5);
        if (tw) { put(px - 1, py, g); put(px + 1, py, g); put(px, py - 1, g); put(px, py + 1, g); }
      } else if (m === 1) {
        put(px, py, Math.sin(time * 2.3 + i * 1.7) > 0.85 ? mix(c, 0xff0a0a14, 0.4) : c);
      } else {
        put(px, py, c);
      }
    }
    // The sun: disc + dithered corona.
    const zc = this.sunX * cam.fx + this.sunY * cam.fy + this.sunZ * cam.fz;
    if (this.showSun && zc > 0.05) {
      const sx = cam.cx + (f * ((this.sunX + this.shx) * cam.rx + (this.sunY + this.shy) * cam.ry)) / zc;
      const sy = cam.cy - (f * ((this.sunX + this.shx) * cam.ux + (this.sunY + this.shy) * cam.uy + this.sunZ * cam.uz)) / zc;
      const core = this.sunDisc, rim = mix(this.sunDisc, this.sunCorona, 0.4), glow = this.sunCorona, haze = mix(this.sunCorona, 0xff0a0a14, 0.6);
      const R = 18;
      for (let y = Math.floor(sy - R); y <= sy + R; y++)
        for (let x = Math.floor(sx - R); x <= sx + R; x++) {
          const d = Math.hypot(x + 0.5 - sx, y + 0.5 - sy);
          if (d > R) continue;
          const th = BAYER4[((y & 3) << 2) | (x & 3)];
          let c = -1;
          if (d < 4.5) c = core;
          else if (d < 6) c = rim;
          else if (d < 10 && th < (10 - d) / 4) c = glow;
          else if (th < ((R - d) / (R - 6)) * 0.45) c = haze;
          if (c !== -1) put(x, y, c);
        }
    }
  }
}

/** Specks of dust around the camera target: world-anchored, so they stream past and show speed. */
export class SpaceDust {
  private pts: Float32Array;
  private readonly bx = 760;
  private readonly by = 760;
  private readonly bz = 300;

  constructor(seed: number, count = 420) {
    const rnd = mulberry32(seed);
    this.pts = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.pts[i * 3] = rnd() * this.bx;
      this.pts[i * 3 + 1] = rnd() * this.by;
      this.pts[i * 3 + 2] = rnd() * this.bz;
    }
  }

  draw(fb: FrameBuffer, cam: Camera): void {
    const W = fb.width, H = fb.height;
    const color = fb.color, depth = fb.depth;
    const { bx, by, bz } = this;
    const c0 = hex(0x8a93b8), c1 = hex(0x4a5070);
    const ox = cam.tx - bx / 2, oy = cam.ty - by / 2, oz = -bz / 2;
    for (let i = 0; i < this.pts.length; i += 3) {
      const x = ox + ((((this.pts[i] - ox) % bx) + bx) % bx);
      const y = oy + ((((this.pts[i + 1] - oy) % by) + by) % by);
      const z = oz + this.pts[i + 2];
      const dx = x - cam.tx, dy = y - cam.ty, dz = z - cam.tz;
      const zc = dx * cam.fx + dy * cam.fy + dz * cam.fz;
      const w = 1 + cam.k * zc;
      if (w < cam.nearW * 4) continue;
      const iw = 1 / w;
      const px = Math.floor(cam.cx + cam.zoom * (dx * cam.rx + dy * cam.ry) * iw);
      const py = Math.floor(cam.cy - cam.zoom * (dx * cam.ux + dy * cam.uy + dz * cam.uz) * iw);
      if (px < 0 || py < 0 || px >= W || py >= H) continue;
      const idx = py * W + px;
      if (zc < depth[idx]) {
        color[idx] = iw > 1.4 ? c0 : c1;
        depth[idx] = zc;
      }
    }
  }
}
