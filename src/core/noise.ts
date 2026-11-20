/**
 * Deterministic randomness for procedural content: a seeded PRNG, integer
 * lattice hashes, 2D gradient noise (plain, periodic, fBm, ridged) and 3D value
 * noise for seamless spherical textures.
 */

/** Seeded PRNG. Returns a function producing floats in [0,1). Classic mulberry32 using Math.imul. */
export function mulberry32(seed: number): () => number {
  return function() {
    seed |= 0;
    seed = (seed + 0x9e3779b9) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic integer-lattice hash -> float in [0,1). Use Math.imul based mixing (e.g. xxhash/murmur-style finalizer) of x, y, seed (all treated as 32-bit ints via |0). */
export function hash2i(x: number, y: number, seed: number): number {
  let h = (seed | 0) ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Same for 3 ints. */
export function hash3i(x: number, y: number, z: number, seed: number): number {
  let h = (seed | 0) ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(z | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

export class Noise2D {
  private perm: Uint8Array;
  private gx: Float64Array;
  private gy: Float64Array;

  constructor(seed: number) {
    const rng = mulberry32(seed);
    this.perm = new Uint8Array(512);
    for (let i = 0; i < 256; ++i) this.perm[i] = i;
    for (let i = 255; i > 0; --i) {
      const j = Math.floor(rng() * (i + 1));
      [this.perm[i], this.perm[j]] = [this.perm[j], this.perm[i]];
    }
    for (let i = 0; i < 256; ++i) this.perm[i + 256] = this.perm[i];

    // Precomputed gradients at 45 degree steps
    const angles = [0, Math.PI/4, Math.PI/2, 3*Math.PI/4, Math.PI, 5*Math.PI/4, 3*Math.PI/2, 7*Math.PI/4];
    this.gx = new Float64Array(8);
    this.gy = new Float64Array(8);
    for (let i = 0; i < 8; ++i) {
      this.gx[i] = Math.cos(angles[i]);
      this.gy[i] = Math.sin(angles[i]);
    }
  }

  private fade(t: number): number {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  perlin(x: number, y: number): number {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;

    x -= Math.floor(x);
    y -= Math.floor(y);

    const u = this.fade(x);
    const v = this.fade(y);

    const a = this.perm[X] + Y;
    const b = this.perm[X + 1] + Y;

    const g1 = (this.gx[this.perm[a] & 7] * x + this.gy[this.perm[a] & 7] * y);
    const g2 = (this.gx[this.perm[b] & 7] * (x - 1) + this.gy[this.perm[b] & 7] * y);
    const g3 = (this.gx[this.perm[a + 1] & 7] * x + this.gy[this.perm[a + 1] & 7] * (y - 1));
    const g4 = (this.gx[this.perm[b + 1] & 7] * (x - 1) + this.gy[this.perm[b + 1] & 7] * (y - 1));

    const l1 = g1 + u * (g2 - g1);
    const l2 = g3 + u * (g4 - g3);

    return (l1 + v * (l2 - l1)) * 1.414;
  }

  perlinPeriodic(x: number, y: number, px: number, py: number): number {
    const fx = Math.floor(x), fy = Math.floor(y);
    const xf = x - fx, yf = y - fy;
    const ix0 = ((fx % px) + px) % px;
    const iy0 = ((fy % py) + py) % py;
    const ix1 = ix0 + 1 >= px ? 0 : ix0 + 1;
    const iy1 = iy0 + 1 >= py ? 0 : iy0 + 1;
    const p = this.perm;
    const X0 = ix0 & 255, X1 = ix1 & 255, Y0 = iy0 & 255, Y1 = iy1 & 255;
    const h00 = p[p[X0] + Y0] & 7, h10 = p[p[X1] + Y0] & 7;
    const h01 = p[p[X0] + Y1] & 7, h11 = p[p[X1] + Y1] & 7;
    const gx = this.gx, gy = this.gy;

    const g1 = gx[h00] * xf + gy[h00] * yf;
    const g2 = gx[h10] * (xf - 1) + gy[h10] * yf;
    const g3 = gx[h01] * xf + gy[h01] * (yf - 1);
    const g4 = gx[h11] * (xf - 1) + gy[h11] * (yf - 1);

    const u = this.fade(xf);
    const v = this.fade(yf);
    const l1 = g1 + u * (g2 - g1);
    const l2 = g3 + u * (g4 - g3);
    return (l1 + v * (l2 - l1)) * 1.414;
  }

  fbm(x: number, y: number, octaves: number, lacunarity = 2, gain = 0.5): number {
    let amplitude = 1;
    let frequency = 1;
    let sum = 0;
    let ampSum = 0;

    for (let i = 0; i < octaves; ++i) {
      sum += this.perlin(x * frequency, y * frequency) * amplitude;
      ampSum += amplitude;
      amplitude *= gain;
      frequency *= lacunarity;
    }

    return sum / ampSum;
  }

  fbmPeriodic(x: number, y: number, octaves: number, px: number, py: number, gain = 0.5): number {
    let amplitude = 1;
    let frequency = 1;
    let sum = 0;
    let ampSum = 0;

    for (let i = 0; i < octaves; ++i) {
      sum += this.perlinPeriodic(x * frequency, y * frequency, px * frequency, py * frequency) * amplitude;
      ampSum += amplitude;
      amplitude *= gain;
      frequency *= 2;
    }

    return sum / ampSum;
  }

  ridged(x: number, y: number, octaves: number, lacunarity = 2, gain = 0.5): number {
    let amplitude = 1;
    let frequency = 1;
    let sum = 0;
    let ampSum = 0;

    for (let i = 0; i < octaves; ++i) {
      const n = Math.abs(this.perlin(x * frequency, y * frequency));
      sum += (1 - n) * (1 - n) * amplitude;
      ampSum += amplitude;
      amplitude *= gain;
      frequency *= lacunarity;
    }

    return sum / ampSum;
  }
}

/** 3D value noise (quintic-smoothed lattice of hashed values), for seamless spherical textures. */
export class Noise3D {
  constructor(private readonly seed: number) {}

  private lattice(x: number, y: number, z: number): number {
    return hash3i(x, y, z, this.seed) * 2 - 1;
  }

  /** Smooth value noise in about [-1, 1]. */
  value(x: number, y: number, z: number): number {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
    const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const w = zf * zf * zf * (zf * (zf * 6 - 15) + 10);
    const c000 = this.lattice(xi, yi, zi), c100 = this.lattice(xi + 1, yi, zi);
    const c010 = this.lattice(xi, yi + 1, zi), c110 = this.lattice(xi + 1, yi + 1, zi);
    const c001 = this.lattice(xi, yi, zi + 1), c101 = this.lattice(xi + 1, yi, zi + 1);
    const c011 = this.lattice(xi, yi + 1, zi + 1), c111 = this.lattice(xi + 1, yi + 1, zi + 1);
    const x00 = c000 + (c100 - c000) * u, x10 = c010 + (c110 - c010) * u;
    const x01 = c001 + (c101 - c001) * u, x11 = c011 + (c111 - c011) * u;
    const y0 = x00 + (x10 - x00) * v, y1 = x01 + (x11 - x01) * v;
    return y0 + (y1 - y0) * w;
  }

  /** Fractal sum of value noise, normalized to about [-1, 1]. */
  fbm(x: number, y: number, z: number, octaves: number, gain = 0.5): number {
    let amp = 1, freq = 1, sum = 0, norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += this.value(x * freq, y * freq, z * freq) * amp;
      norm += amp;
      amp *= gain;
      freq *= 2.03;
    }
    return sum / norm;
  }
}
