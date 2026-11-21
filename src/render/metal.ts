/**
 * Metal finishes for the sprite stacks: GOLD and CHROME.
 *
 * A finished model keeps its own palette's light and dark (so panel lines, plating and trim still
 * read) but every plate colour is moved onto one metal ramp by its brightness. Its shade table is
 * built from the ramp too, with steeper steps than paint gets, so light runs the whole way from
 * deep shadow to near-white like it does on polished metal. The renderer adds the rest when it
 * draws one (stack.ts): a mirror term from the eye's reflected ray, and a band of light that
 * sweeps the hull every few seconds. Lights and engine glow stay as they are.
 */
import { hex, mix, SHADE_LEVELS } from './color';

export const FIN_STOCK = 0, FIN_GOLD = 1, FIN_CHROME = 2;
export const FINISH_NAMES = ['STOCK', 'GOLD', 'CHROME'];

interface Finish {
  /** Dark to bright, 0xRRGGBB. */
  ramp: number[];
  /** How far along the ramp one light level moves a colour: chrome is crisper than gold. */
  step: number;
  /** What the very brightest glints are lifted toward. */
  flare: number;
  /** Where the darkest plate colour starts on the ramp: chrome sits brighter, as polished steel does. */
  lift: number;
}

const FINISHES: Finish[] = [
  { ramp: [], step: 0, flare: 0, lift: 0 },
  // Deep amber shadows, rich yellow-gold, warm cream highlights.
  { ramp: [0x1e0c02, 0x4a2406, 0x7c460c, 0xb07614, 0xd8a024, 0xf0c444, 0xfde27e, 0xfff4d0], step: 0.12, flare: 0xfffbe8, lift: 0.22 },
  // Blue-black shadows, cool silver, near-white highlights.
  { ramp: [0x070b18, 0x1a2236, 0x3a4560, 0x68748e, 0x9aa5b8, 0xc6ced9, 0xe9eef4, 0xffffff], step: 0.15, flare: 0xffffff, lift: 0.32 },
];

/** A colour from the ramp at t (0..1), packed. */
function ramp(f: Finish, t: number): number {
  const r = f.ramp, n = r.length - 1;
  const x = Math.min(n, Math.max(0, t * n)), i = Math.min(n - 1, Math.floor(x));
  return mix(hex(r[i]), hex(r[i + 1]), x - i);
}

const lum = (c: number): number => ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.55 + (c & 255) * 0.15;

/**
 * The shade table (index = colour * SHADE_LEVELS + level) and the glint colour of each palette
 * entry for a finish; emissive entries keep their colour throughout.
 */
export function metalTables(colors: number[], emissive: number[], finish: number): { shades: Uint32Array; glint: Uint32Array } {
  const f = FINISHES[finish];
  const shades = new Uint32Array(colors.length * SHADE_LEVELS);
  const glint = new Uint32Array(colors.length);
  // Stretch the hull's own brightness range over the ramp: a model painted all in mid-greys still gets bright and dark metal.
  let lo = 255, hi = 0;
  colors.forEach((c, i) => { if (!emissive.includes(i)) { lo = Math.min(lo, lum(c)); hi = Math.max(hi, lum(c)); } });
  const span = Math.max(40, hi - lo);
  colors.forEach((c, i) => {
    if (emissive.includes(i)) {
      shades.fill(hex(c), i * SHADE_LEVELS, (i + 1) * SHADE_LEVELS);
      glint[i] = hex(c);
      return;
    }
    const t = Math.min(1, Math.max(0, (lum(c) - lo) / span));
    const base = f.lift + t * 0.5;
    for (let l = 0; l < SHADE_LEVELS; l++) shades[i * SHADE_LEVELS + l] = ramp(f, base + (l - 3.4) * f.step);
    glint[i] = mix(ramp(f, base + 0.45), hex(f.flare), 0.55);
  });
  return { shades, glint };
}

