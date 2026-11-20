/**
 * Pixel-art planets, ray-traced per pixel in software.
 *
 * Each planet is an analytic sphere: the camera ray (which works for the
 * orthographic and perspective blend alike) is intersected with it, the hit
 * normal is rotated into the planet's spinning, tilted frame and looked up in a
 * cube-mapped noise field, then colored through a precomputed palette table:
 * latitude x surface value x light level. The day/night terminator is quantized
 * with ordered dithering, the limb gets an atmosphere rim plus a halo just off
 * the disc, ocean worlds show city lights on the night side, lava worlds glow,
 * and ringed planets get a dithered ring disc that the planet shadows.
 * Results are depth-tested against the sprite stacks, so ships pass in front.
 */
import type { Camera } from './camera';
import type { FrameBuffer } from './framebuffer';
import { CubeMap } from './cubemap';
import { Noise3D, hash3i, mulberry32 } from '../core/noise';
import { BAYER4 } from '../core/math';
import { hex, mix, shade } from './color';
import { backgroundK } from './backdrop';
import type { PlanetDef } from '../world/sector';

const LAT = 64;
const VAL = 32;
const LEVELS = 6;
const LIGHT = [0.13, 0.3, 0.52, 0.74, 0.92, 1.06];

interface Planet {
  def: PlanetDef;
  tex: CubeMap;
  /** [level][lat][val] -> color. */
  lut: Uint32Array;
  /** Same index -> 1 if emissive (ignores light). */
  glow: Uint8Array;
  angle: number;
  ct: number;
  st: number;
  atmo: number;
  ringLut: Uint32Array | null;
  ringAlpha: Float32Array | null;
}

export class PlanetRenderer {
  readonly planets: Planet[] = [];
  private lx: number;
  private ly: number;
  private lz: number;
  stats = 0;

  constructor(defs: PlanetDef[], sun: [number, number, number]) {
    const l = Math.hypot(sun[0], sun[1], sun[2]);
    this.lx = -sun[0] / l;
    this.ly = -sun[1] / l;
    this.lz = -sun[2] / l;
    for (const d of defs) this.planets.push(this.build(d));
  }

  private build(def: PlanetDef): Planet {
    const n = new Noise3D(def.seed);
    let field: (x: number, y: number, z: number) => number;
    switch (def.kind) {
      case 'gas':
        field = (x, y, z) => n.fbm(x * 2.2, y * 2.2, z * 7, 4) * 0.5 + 0.5;
        break;
      case 'ocean':
        field = (x, y, z) => n.fbm(x * 1.7, y * 1.7, z * 1.7, 6) * 0.62 + 0.5;
        break;
      case 'lava':
        field = (x, y, z) => {
          const v = n.fbm(x * 2.6, y * 2.6, z * 2.6, 5);
          return Math.min(1, Math.abs(v) * 3.2);
        };
        break;
      case 'ice':
        field = (x, y, z) => n.fbm(x * 2.4, y * 2.4, z * 2.4, 5) * 0.5 + 0.5;
        break;
      case 'desert':
        // Dune bands warped by noise.
        field = (x, y, z) => {
          const w = n.fbm(x * 2, y * 2, z * 2, 4);
          return 0.5 + 0.5 * Math.sin((x * 3 + y * 1.4 + w * 2.5) * 4);
        };
        break;
      case 'toxic':
        field = (x, y, z) => {
          const w = n.fbm(x * 1.6 + 5, y * 1.6, z * 1.6, 3) * 1.6;
          return n.fbm(x * 2.4 + w, y * 2.4 - w, z * 3, 5) * 0.55 + 0.5;
        };
        break;
      case 'crystal':
        // Cellular facets: quantized noise reads as flat crystal planes.
        field = (x, y, z) => Math.floor((n.fbm(x * 2.2, y * 2.2, z * 2.2, 3) * 0.5 + 0.5) * 7) / 6;
        break;
      case 'industrial':
        field = (x, y, z) => {
          const g = Math.abs(Math.sin(x * 22)) < 0.12 || Math.abs(Math.sin(y * 22)) < 0.12 ? 0.9 : 0;
          return Math.max(g, n.fbm(x * 3, y * 3, z * 3, 4) * 0.5 + 0.45);
        };
        break;
      case 'inhabited':
        field = (x, y, z) => n.fbm(x * 1.9, y * 1.9, z * 1.9, 6) * 0.62 + 0.52;
        break;
      case 'blackhole':
        field = () => 0;
        break;
      default: {
        // Cratered rock.
        const rnd = mulberry32(def.seed);
        const craters: number[] = [];
        for (let i = 0; i < 26; i++) {
          let cx = rnd() * 2 - 1, cy = rnd() * 2 - 1, cz = rnd() * 2 - 1;
          const cl = Math.hypot(cx, cy, cz) || 1;
          cx /= cl; cy /= cl; cz /= cl;
          craters.push(cx, cy, cz, 0.08 + rnd() * 0.22);
        }
        field = (x, y, z) => {
          let v = n.fbm(x * 3, y * 3, z * 3, 4) * 0.25 + 0.55;
          for (let i = 0; i < craters.length; i += 4) {
            const d = Math.hypot(x - craters[i], y - craters[i + 1], z - craters[i + 2]) / craters[i + 3];
            if (d < 1) v -= 0.28 * (1 - d * d);
            else if (d < 1.25) v += 0.12;
          }
          return Math.max(0, Math.min(1, v));
        };
      }
    }
    const tex = new CubeMap(128, field);

    // Palette table: base color per (latitude, value), then shaded per light level.
    const base = new Uint32Array(LAT * VAL);
    const emis = new Uint8Array(LAT * VAL);
    for (let la = 0; la < LAT; la++) {
      const lat = (la + 0.5) / LAT * 2 - 1; // planet-local z in [-1, 1]
      for (let va = 0; va < VAL; va++) {
        const v = (va + 0.5) / VAL;
        let c = 0, e = 0;
        switch (def.kind) {
          case 'gas': {
            const bandsC = [0x6a4430, 0xc8925a, 0xe8c48a, 0x9a6a44, 0xf2dcb0, 0xb07a4c, 0xdcae74, 0x7a5236];
            const t = lat * 4.2 + (v - 0.5) * 1.5;
            const bi = ((Math.floor(t * 2) % bandsC.length) + bandsC.length) % bandsC.length;
            c = hex(bandsC[bi]);
            if (Math.abs(lat + 0.32) < 0.07 && v > 0.62) c = hex(0xd8583a); // storm spot belt
            break;
          }
          case 'ocean': {
            const sea = 0.52;
            const polar = Math.abs(lat) > 0.82 - (v - 0.5) * 0.3;
            if (polar) c = hex(v > 0.5 ? 0xf4fbff : 0xd8e8f4);
            else if (v < sea - 0.12) c = hex(0x163a78);
            else if (v < sea - 0.04) c = hex(0x1f5a9a);
            else if (v < sea) c = hex(0x3a8cc0);
            else if (v < sea + 0.03) c = hex(0xe0d090);
            else if (v < sea + 0.12) c = hex(Math.abs(lat) > 0.55 ? 0x5a8a50 : 0x4f9a3a);
            else if (v < sea + 0.2) c = hex(0x3a7030);
            else c = hex(0x8a7a62);
            if (!polar && v >= sea && v < sea + 0.2 && ((va * 7 + la * 3) % 11 === 0)) e = 2; // city lights (night only)
            break;
          }
          case 'lava': {
            if (v < 0.12) { c = hex(0xffd060); e = 1; }
            else if (v < 0.2) { c = hex(0xff7a2a); e = 1; }
            else if (v < 0.3) { c = hex(0xb03a24); e = 1; }
            else c = hex(v < 0.6 ? 0x3a2622 : 0x2a1e1c);
            break;
          }
          case 'ice': {
            c = hex(v < 0.35 ? 0x7aa8c8 : v < 0.5 ? 0xa8d0e4 : v < 0.7 ? 0xd8eef6 : 0xf8feff);
            if (Math.abs(lat) > 0.75) c = hex(0xffffff);
            break;
          }
          case 'desert':
            c = hex(v < 0.2 ? 0x9a6a3a : v < 0.45 ? 0xc89458 : v < 0.75 ? 0xe0b070 : 0xf0d098);
            if (Math.abs(lat) > 0.86) c = hex(0xf4ece0);
            break;
          case 'toxic':
            c = hex(v < 0.3 ? 0x3a4a1a : v < 0.45 ? 0x6a8a22 : v < 0.6 ? 0xa0c030 : v < 0.75 ? 0xd8e050 : 0x8a6a9a);
            if (v > 0.82) { c = hex(0xe8ff70); e = 1; } // glowing bloom
            break;
          case 'crystal':
            c = hex([0x2a1e4a, 0x4a2e7a, 0x6a48b0, 0x8a6ad8, 0xb090f0, 0xd8c0ff, 0x7ad8ff][Math.min(6, Math.floor(v * 7))]);
            if (v > 0.9) e = 1;
            break;
          case 'industrial':
            if (v > 0.85) { c = hex(0x5a5a62); e = 2; } // lit city grid on the night side
            else c = hex(v < 0.35 ? 0x3a3a40 : v < 0.5 ? 0x55545a : v < 0.65 ? 0x6e6a68 : 0x8a7a6a);
            if (v > 0.6 && v < 0.65) c = hex(0xb0703a); // rust smog band
            break;
          case 'inhabited': {
            const sea = 0.5;
            const polar = Math.abs(lat) > 0.86;
            if (polar) c = hex(0xf4fbff);
            else if (v < sea - 0.08) c = hex(0x1a4a8a);
            else if (v < sea) c = hex(0x3a8cc0);
            else if (v < sea + 0.1) c = hex(0x5aa840);
            else if (v < sea + 0.2) c = hex(0x8a9a5a);
            else c = hex(0xb0a890);
            if (!polar && v >= sea && (va * 5 + la * 7) % 3 === 0) e = 2; // city lights on the night side
            break;
          }
          case 'blackhole':
            c = hex(0x020204);
            break;
          default:
            c = hex(v < 0.3 ? 0x4a4644 : v < 0.45 ? 0x6e6862 : v < 0.62 ? 0x8e877e : 0xb0a89c);
        }
        base[la * VAL + va] = c;
        emis[la * VAL + va] = e;
      }
    }
    const lut = new Uint32Array(LEVELS * LAT * VAL);
    const glow = new Uint8Array(LEVELS * LAT * VAL);
    const city = hex(0xffe29a);
    for (let lv = 0; lv < LEVELS; lv++)
      for (let i = 0; i < LAT * VAL; i++) {
        const e = emis[i];
        let c = e === 1 ? base[i] : shade(base[i], LIGHT[lv]);
        if (e === 2 && lv === 0) { c = city; glow[lv * LAT * VAL + i] = 1; }
        if (e === 1) glow[lv * LAT * VAL + i] = 1;
        lut[lv * LAT * VAL + i] = c;
      }

    let ringLut: Uint32Array | null = null, ringAlpha: Float32Array | null = null;
    if (def.ring && def.kind === 'blackhole') {
      // Accretion disc: white-hot at the inner edge, cooling to deep red.
      ringLut = new Uint32Array(96);
      ringAlpha = new Float32Array(96);
      const hot = [0xfff8e8, 0xffe8b0, 0xffc070, 0xff9040, 0xe0602a, 0xa83a22, 0x5a1a18].map(hex);
      for (let i = 0; i < 96; i++) {
        const q = i / 95;
        ringLut[i] = hot[Math.min(6, Math.floor(q * 7))];
        ringAlpha[i] = 0.97 - q * 0.62;
      }
    } else if (def.ring) {
      ringLut = new Uint32Array(96);
      ringAlpha = new Float32Array(96);
      const rnd = mulberry32(def.seed + 5);
      const tones = [0x8a7a68, 0xb4a48c, 0xd8c8a8, 0xa89880, 0xcabaa0].map(hex);
      let tone = tones[0], alpha = 0.8;
      for (let i = 0; i < 96; i++) {
        if (i % 6 === 0) { tone = tones[Math.floor(rnd() * tones.length)]; alpha = 0.35 + rnd() * 0.6; }
        const q = i / 95;
        let a = alpha;
        if (q > 0.6 && q < 0.66) a = 0.05; // the big gap
        if (q < 0.04 || q > 0.97) a *= 0.4;
        ringLut[i] = tone;
        ringAlpha[i] = a;
      }
    }

    return {
      def, tex, lut, glow,
      angle: (def.seed % 7) * 0.7,
      ct: Math.cos(def.tilt),
      st: Math.sin(def.tilt),
      atmo: def.atmo >= 0 ? hex(def.atmo) : -1,
      ringLut, ringAlpha,
    };
  }

  update(dt: number): void {
    for (const p of this.planets) p.angle += p.def.spin * dt;
  }

  /** Depth band for background bodies: behind every scene pixel, in front of the sky. */
  static readonly BG_DEPTH = 1e6;

  /**
   * Planets are background bodies seen through the background camera (see
   * backdrop.ts): true perspective from a virtual eye, so even orthographic views
   * show them as discs with parallax rather than walls of surface.
   */
  draw(fb: FrameBuffer, cam: Camera): void {
    this.stats = 0;
    const kb = backgroundK(cam);
    const E = 1 / kb;
    const ex = cam.tx - cam.fx * E, ey = cam.ty - cam.fy * E, ez = cam.tz - cam.fz * E;
    const order = this.planets
      .map((p) => ({ p, d: Math.hypot(p.def.x - ex, p.def.y - ey, p.def.z - ez) }))
      .sort((u, v) => v.d - u.d);
    for (const o of order) this.drawPlanet(fb, cam, o.p, kb, ex, ey, ez);
  }

  private drawPlanet(fb: FrameBuffer, cam: Camera, p: Planet, kb: number, ex: number, ey: number, ez: number): void {
    const d = p.def;
    const W = fb.width, H = fb.height;
    const R = d.r, R2 = R * R;
    const halo = p.atmo !== -1 ? R * 1.045 : R;
    const halo2 = halo * halo;
    const ext = d.ring ? d.ring.outer : halo;
    const zoom = cam.zoom;
    const BG = PlanetRenderer.BG_DEPTH;

    // Screen bounds from the bounding cube seen by the background camera.
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    let full = false;
    for (let c = 0; c < 8; c++) {
      const vx = d.x + (c & 1 ? ext : -ext) - ex, vy = d.y + (c & 2 ? ext : -ext) - ey, vz = d.z + (c & 4 ? ext : -ext) - ez;
      const zf = vx * cam.fx + vy * cam.fy + vz * cam.fz;
      if (zf <= 1) { full = true; break; }
      const sx = cam.cx + (zoom * (vx * cam.rx + vy * cam.ry)) / (kb * zf);
      const sy = cam.cy - (zoom * (vx * cam.ux + vy * cam.uy + vz * cam.uz)) / (kb * zf);
      if (sx < x0) x0 = sx;
      if (sx > x1) x1 = sx;
      if (sy < y0) y0 = sy;
      if (sy > y1) y1 = sy;
    }
    if (full) { x0 = 0; y0 = 0; x1 = W; y1 = H; }
    const px0 = Math.max(0, Math.floor(x0)), px1 = Math.min(W - 1, Math.ceil(x1));
    const py0 = Math.max(0, Math.floor(y0)), py1 = Math.min(H - 1, Math.ceil(y1));
    if (px1 < px0 || py1 < py0) return;

    const color = fb.color, depth = fb.depth;
    const lx = this.lx, ly = this.ly, lz = this.lz;
    const ct = p.ct, st = p.st, ca = Math.cos(p.angle), sa = Math.sin(p.angle);
    const tex = p.tex, lut = p.lut;
    // The ray origin is the virtual eye, relative to the planet centre.
    const ox = ex - d.x, oy = ey - d.y, oz = ez - d.z;
    const C = ox * ox + oy * oy + oz * oz - R2;
    // Ring plane normal = planet axis (z tilted about x).
    const ax = 0, ay = -st, az = ct;
    const ring = d.ring, ringLut = p.ringLut, ringAlpha = p.ringAlpha;
    const rIn = ring ? ring.inner : 0, rOut = ring ? ring.outer : 0;
    const rIn2 = rIn * rIn, rOut2 = rOut * rOut;
    const oDotN = ox * ax + oy * ay + oz * az;
    const atmo = p.atmo;
    const haloC = atmo !== -1 ? mix(atmo, 0xff100818, 0.3) : 0;
    const bh = d.kind === 'blackhole';
    const bhCore = hex(0x030305), bhRim = hex(0xffd8a0);
    const bhHalo = [hex(0xfff6e0), hex(0xffd890), hex(0xff9a48), hex(0xc04a2a), hex(0x5a1a1a)];
    const spinPhase = p.angle * 9;
    let shaded = 0;

    for (let py = py0; py <= py1; py++) {
      const b = -(py + 0.5 - cam.cy) / zoom;
      const drx = cam.fx + kb * b * cam.ux, dry = cam.fy + kb * b * cam.uy, drz = cam.fz + kb * b * cam.uz;
      const brow = (py & 3) << 2;
      for (let px = px0; px <= px1; px++) {
        const a = (px + 0.5 - cam.cx) / zoom;
        const Dx = drx + kb * a * cam.rx, Dy = dry + kb * a * cam.ry, Dz = drz;
        const A = Dx * Dx + Dy * Dy + Dz * Dz;
        const B = Dx * ox + Dy * oy + Dz * oz;
        const disc = B * B - A * C;
        const idx = py * W + px;
        const th = BAYER4[brow | (px & 3)];
        let tHit = Infinity;

        if (disc >= 0) {
          const t = (-B - Math.sqrt(disc)) / A;
          if (t > 0 && BG + t < depth[idx]) {
            tHit = t;
            const nx = (ox + Dx * t) / R, ny = (oy + Dy * t) / R, nz = (oz + Dz * t) / R;
            // Into the planet's tilted, spinning frame.
            const ty = ny * ct + nz * st, tz = -ny * st + nz * ct;
            const mx = nx * ca + ty * sa, my = -nx * sa + ty * ca;
            const val = tex.sampleSmooth(mx, my, tz);
            let la = ((tz + 1) * 0.5 * LAT) | 0;
            if (la >= LAT) la = LAT - 1;
            let va = (val * (VAL / 256)) | 0;
            if (va >= VAL) va = VAL - 1;
            const ndl = nx * lx + ny * ly + nz * lz;
            let lv = ((ndl * 0.62 + 0.42) * LEVELS + (th - 0.5) * 0.9) | 0;
            if (lv < 0) lv = 0; else if (lv >= LEVELS) lv = LEVELS - 1;
            let c = bh ? bhCore : lut[(lv * LAT + la) * VAL + va];
            if (bh) {
              // Photon rim hugging the event horizon.
              const vdn = -(Dx * nx + Dy * ny + Dz * nz) / Math.sqrt(A);
              if (vdn < 0.18 && (0.18 - vdn) * 7 > th) c = bhRim;
            }
            if (atmo !== -1) {
              // Limb: how grazing the view ray is.
              const vdn = -(Dx * nx + Dy * ny + Dz * nz) / Math.sqrt(A);
              if (vdn < 0.32 && ndl > -0.35) {
                const s = (1 - vdn / 0.32) * (ndl > 0.1 ? 0.75 : 0.45);
                if (s > th) c = mix(c, atmo, 0.55);
              }
            }
            color[idx] = c;
            depth[idx] = BG + t;
            shaded++;
          }
        } else if (bh) {
          // Gravitational lensing: the far side of the disc arcs over and under the horizon.
          const tc = -B / A;
          if (tc > 0) {
            const cxp = ox + Dx * tc, cyp = oy + Dy * tc, czp = oz + Dz * tc;
            const dmin = Math.sqrt(cxp * cxp + cyp * cyp + czp * czp);
            if (dmin < R * 1.9 && BG + tc < depth[idx]) {
              const f = 1 - (dmin - R) / (R * 0.9);
              if (f * f * 1.3 > th) {
                color[idx] = bhHalo[dmin < R * 1.06 ? 0 : f > 0.75 ? 1 : f > 0.5 ? 2 : f > 0.25 ? 3 : 4];
                depth[idx] = BG + tc;
              }
            }
          }
        } else if (atmo !== -1) {
          // Thin atmospheric halo just outside the disc (lit side).
          const tc = -B / A;
          const cxp = ox + Dx * tc, cyp = oy + Dy * tc, czp = oz + Dz * tc;
          const d2 = cxp * cxp + cyp * cyp + czp * czp;
          if (tc > 0 && d2 < halo2 && BG + tc < depth[idx]) {
            const ndl = (cxp * lx + cyp * ly + czp * lz) / R;
            const s = (1 - (Math.sqrt(d2) - R) / (halo - R)) * (ndl + 0.35);
            if (s > th + 0.15) {
              color[idx] = haloC;
              depth[idx] = BG + tc;
            }
          }
        }

        if (ring) {
          const dn = Dx * ax + Dy * ay + Dz * az;
          if (dn > 1e-7 || dn < -1e-7) {
            const t = -oDotN / dn;
            if (t > 0 && t < tHit && BG + t < depth[idx]) {
              const qx = ox + Dx * t, qy = oy + Dy * t, qz = oz + Dz * t;
              const r2 = qx * qx + qy * qy + qz * qz;
              if (r2 >= rIn2 && r2 <= rOut2) {
                const q = ((Math.sqrt(r2) - rIn) / (rOut - rIn)) * 95;
                const qi = q | 0;
                if (ringAlpha![qi] > th) {
                  let c = ringLut![qi];
                  if (bh) {
                    // Swirling accretion streaks: emissive, never shadowed.
                    const theta = Math.atan2(qy * ct + qz * st, qx);
                    if (Math.sin(theta * 5 + q * 0.35 - spinPhase) > 0.55) c = shade(c, 1.12);
                  } else {
                    // Planet shadow on the ring.
                    const bb = qx * lx + qy * ly + qz * lz;
                    const cc = r2 - R2;
                    if (bb < 0 && bb * bb - cc > 0) c = shade(c, 0.32);
                    else if (hash3i(qi, 0, 0, d.seed) > 0.5) c = shade(c, 0.9);
                  }
                  color[idx] = c;
                  depth[idx] = BG + t;
                  shaded++;
                }
              }
            }
          }
        }
      }
    }
    this.stats += shaded;
  }
}
