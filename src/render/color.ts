/**
 * Packed colors for the software framebuffer.
 * The framebuffer is a Uint32Array view over ImageData bytes (RGBA in memory),
 * which on little-endian machines means a packed value of 0xAABBGGRR.
 */

export function rgb(r: number, g: number, b: number): number {
  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
}

/** 0xRRGGBB (the way colors are written in the palette tables) -> packed. */
export function hex(h: number): number {
  return rgb((h >> 16) & 255, (h >> 8) & 255, h & 255);
}

export function red(c: number): number {
  return c & 255;
}
export function green(c: number): number {
  return (c >> 8) & 255;
}
export function blue(c: number): number {
  return (c >> 16) & 255;
}

/** Linear blend of two packed colors, t in [0,1]. */
export function mix(a: number, b: number, t: number): number {
  const ar = a & 255, ag = (a >> 8) & 255, ab = (a >> 16) & 255;
  const br = b & 255, bg = (b >> 8) & 255, bb = (b >> 16) & 255;
  return rgb(
    (ar + (br - ar) * t) | 0,
    (ag + (bg - ag) * t) | 0,
    (ab + (bb - ab) * t) | 0,
  );
}

/**
 * Pixel-art style shade: scale brightness and hue-shift shadows toward cool
 * blue/violet and highlights toward warm yellow, instead of plain darkening.
 */
export function shade(c: number, f: number): number {
  let r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255;
  if (f < 1) {
    const k = 1 - f;
    r = r * f + 18 * k;
    g = g * f + 14 * k;
    b = b * f + 40 * k;
  } else {
    const k = f - 1;
    r = r + (255 - r) * k * 0.9;
    g = g + (245 - g) * k * 0.75;
    b = b + (200 - b) * k * 0.35;
  }
  return rgb(r > 255 ? 255 : r | 0, g > 255 ? 255 : g | 0, b > 255 ? 255 : b | 0);
}

/** Number of discrete light levels a lit voxel can take. */
export const SHADE_LEVELS = 6;
const LEVEL_FACTORS = [0.5, 0.64, 0.78, 0.9, 1.0, 1.12];

/** Build `SHADE_LEVELS` shaded variants for each base color (index = color*LEVELS + level). */
export function buildShadeTable(base: ArrayLike<number>, emissive?: ArrayLike<boolean>): Uint32Array {
  const out = new Uint32Array(base.length * SHADE_LEVELS);
  for (let i = 0; i < base.length; i++) {
    for (let l = 0; l < SHADE_LEVELS; l++) {
      out[i * SHADE_LEVELS + l] = emissive && emissive[i] ? base[i] : shade(base[i], LEVEL_FACTORS[l]);
    }
  }
  return out;
}

/** Darken a packed color in place-friendly form (used by the deferred pass). */
export function darken(c: number, f: number): number {
  const r = (c & 255) * f + 10 * (1 - f);
  const g = ((c >> 8) & 255) * f + 12 * (1 - f);
  const b = ((c >> 16) & 255) * f + 34 * (1 - f);
  return (0xff000000 | ((b | 0) << 16) | ((g | 0) << 8) | (r | 0)) >>> 0;
}

/** Named UI/world colors (0xRRGGBB). */
export const PAL = {
  void: 0x05060f,
  ink: 0x0b0c16,
  gold: 0xf2d36b,
  white: 0xeef2f6,
  cyan: 0x6ff3ff,
  alert: 0xff5d5d,
  panel: 0x1a1d2b,
};
