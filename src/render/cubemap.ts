/**
 * Cube map of scalar values (0..255) for functions on the sphere: the nebula
 * skybox and planet surfaces. Lookups take an unnormalized direction (the major
 * axis divides it out), so callers never need a square root.
 */
export class CubeMap {
  readonly data: Uint8Array;

  /** `fn` receives a unit direction and returns a value in [0, 1]. */
  constructor(readonly size: number, fn: (x: number, y: number, z: number) => number) {
    this.data = new Uint8Array(6 * size * size);
    const d = [0, 0, 0];
    for (let face = 0; face < 6; face++) {
      const a = face >> 1, s = face & 1 ? -1 : 1;
      const b = a === 0 ? 1 : 0, c = a === 2 ? 1 : 2;
      for (let j = 0; j < size; j++)
        for (let i = 0; i < size; i++) {
          d[a] = s;
          d[b] = ((i + 0.5) / size) * 2 - 1;
          d[c] = ((j + 0.5) / size) * 2 - 1;
          const l = Math.hypot(d[0], d[1], d[2]);
          const v = fn(d[0] / l, d[1] / l, d[2] / l);
          this.data[(face * size + j) * size + i] = Math.max(0, Math.min(255, Math.round(v * 255)));
        }
    }
  }

  /** Nearest-texel lookup. */
  sample(x: number, y: number, z: number): number {
    const ax = x < 0 ? -x : x, ay = y < 0 ? -y : y, az = z < 0 ? -z : z;
    const n = this.size;
    let face: number, u: number, v: number;
    if (ax >= ay && ax >= az) { face = x > 0 ? 0 : 1; u = y / ax; v = z / ax; }
    else if (ay >= az) { face = y > 0 ? 2 : 3; u = x / ay; v = z / ay; }
    else { face = z > 0 ? 4 : 5; u = x / az; v = y / az; }
    let i = ((u + 1) * 0.5 * n) | 0, j = ((v + 1) * 0.5 * n) | 0;
    if (i >= n) i = n - 1;
    if (j >= n) j = n - 1;
    return this.data[(face * n + j) * n + i];
  }

  /** Bilinear lookup within a face (smooth values for close-up planets). */
  sampleSmooth(x: number, y: number, z: number): number {
    const ax = x < 0 ? -x : x, ay = y < 0 ? -y : y, az = z < 0 ? -z : z;
    const n = this.size;
    let face: number, u: number, v: number;
    if (ax >= ay && ax >= az) { face = x > 0 ? 0 : 1; u = y / ax; v = z / ax; }
    else if (ay >= az) { face = y > 0 ? 2 : 3; u = x / ay; v = z / ay; }
    else { face = z > 0 ? 4 : 5; u = x / az; v = y / az; }
    let fu = (u + 1) * 0.5 * n - 0.5, fv = (v + 1) * 0.5 * n - 0.5;
    if (fu < 0) fu = 0; else if (fu > n - 1.001) fu = n - 1.001;
    if (fv < 0) fv = 0; else if (fv > n - 1.001) fv = n - 1.001;
    const i = fu | 0, j = fv | 0, tu = fu - i, tv = fv - j;
    const base = face * n * n, d = this.data;
    const r0 = j * n + i, r1 = r0 + n;
    const a = d[base + r0] + (d[base + r0 + 1] - d[base + r0]) * tu;
    const b = d[base + r1] + (d[base + r1 + 1] - d[base + r1]) * tu;
    return a + (b - a) * tv;
  }
}
