/**
 * Ink outline pass: a one-pixel dark border on background pixels that touch a
 * nearer sprite stack, the pixel-art trick that keeps silhouettes readable
 * against busy planets and nebulae.
 */
import type { Camera } from './camera';
import type { FrameBuffer } from './framebuffer';
import { PAL, hex } from './color';

const INK = hex(PAL.ink);

export function outlinePass(fb: FrameBuffer, cam: Camera): void {
  const W = fb.width, H = fb.height;
  const color = fb.color, depth = fb.depth, ids = fb.ids;
  const k = cam.k, zoom = cam.zoom;
  for (let y = 1; y < H - 1; y++) {
    let idx = y * W + 1;
    for (let x = 1; x < W - 1; x++, idx++) {
      const my = ids[idx];
      const md = depth[idx];
      let n = -1;
      if (ids[idx - 1] !== my && ids[idx - 1] !== 0 && depth[idx - 1] < md - 2) n = idx - 1;
      else if (ids[idx + 1] !== my && ids[idx + 1] !== 0 && depth[idx + 1] < md - 2) n = idx + 1;
      else if (ids[idx - W] !== my && ids[idx - W] !== 0 && depth[idx - W] < md - 2) n = idx - W;
      else if (ids[idx + W] !== my && ids[idx + W] !== 0 && depth[idx + W] < md - 2) n = idx + W;
      if (n < 0) continue;
      // Skip outlines on far-away (tiny) objects so they don't turn into ink blobs.
      if (zoom / (1 + k * depth[n]) < 0.75) continue;
      color[idx] = INK;
      // Mark as drawn so the sky pass leaves the outline alone.
      if (md === Infinity) depth[idx] = depth[n] + 1;
    }
  }
}

// ---- depth of field ----------------------------------------------------------------------------

/** 4x4 ordered-dither thresholds (0..255): the blur radius steps are dithered so a gradient reads as pixel art, not bands. */
const BAYER = new Int32Array([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v * 16 + 8)));
/** Clears each channel's low bit, so that a shifted sum of two pixels does not carry into the next channel. */
const LO = 0xfefefefe;
/** The circle of confusion (0..255) per 2x2 block of pixels, and a copy of the colours to read from while writing. */
let coc = new Uint8Array(0);
let copy = new Uint32Array(0);
const lvl = new Int32Array(256);

/**
 * How strong the focus effect is, from the camera rig's closeness: none at the default framing and
 * wider, clearly there once zoomed in, full in the chase view's close-up.
 */
export function dofStrength(closeness: number): number {
  const t = Math.min(1, Math.max(0, (closeness - 1.3) / 1.7));
  return t * t * (3 - 2 * t);
}

/**
 * Depth of field on the scene (run before the HUD): pixels near the focus depth stay sharp, nearer and
 * farther ones blur by how far they sit from it. Empty sky (no depth) counts as far. The blur is four
 * taps on a diamond, up to `maxR` pixels out; a tap that lands on something sharper than the pixel is
 * swapped for the pixel itself, so the ship never smears into the space behind it.
 * The circle of confusion is worked out per 2x2 block, taking the sharpest of its four pixels (a hull's
 * edge keeps a thin sharp rim, and the pass is cheaper).
 * `focus`: depth of the sharp plane; `dead`: how far from it (depth units) things still stay sharp.
 * Returns false (and touches nothing) when there is nothing to blur.
 */
export function depthOfField(fb: FrameBuffer, focus: number, dead: number, strength: number, maxR = 3): boolean {
  if (strength < 0.05) return false;
  const W = fb.width, H = fb.height, hw = (W + 1) >> 1, hh = (H + 1) >> 1;
  if (coc.length !== hw * hh) coc = new Uint8Array(hw * hh);
  if (copy.length !== W * H) copy = new Uint32Array(W * H);
  const depth = fb.depth, color = fb.color, cc = coc, cp = copy, lv = lvl, by4 = BAYER;
  const inv = 255 / (dead * 2.5);
  let any = false;
  for (let by = 0, b = 0; by < hh; by++) {
    const r0 = by * 2 * W, r1 = by * 2 + 1 < H ? r0 + W : r0;
    for (let bx = 0; bx < hw; bx++, b++) {
      const x0 = bx * 2, x1 = x0 + 1 < W ? x0 + 1 : x0;
      // (Open sky has no depth, which is Infinity: as far as it gets.)
      const dz = Math.min(Math.abs(depth[r0 + x0] - focus), Math.abs(depth[r0 + x1] - focus), Math.abs(depth[r1 + x0] - focus), Math.abs(depth[r1 + x1] - focus));
      const c = (dz - dead) * inv;
      if (c > 0) { cc[b] = c >= 255 ? 255 : c; any = true; } else cc[b] = 0;
    }
  }
  if (!any) return false;
  cp.set(color);
  // Radius per circle of confusion, in 1/256 pixels, so the dither can round it with an integer add.
  const reach = (maxR * strength * 256) / 255;
  for (let c = 0; c < 256; c++) lv[c] = (c * reach) | 0;
  for (let y = 0; y < H; y++) {
    const bay = (y & 3) << 2, row = (y >> 1) * hw;
    for (let x = 0, i = y * W; x < W; x++, i++) {
      const c = cc[row + (x >> 1)];
      if (c === 0) continue;
      const r = (lv[c] + by4[bay | (x & 3)]) >> 8;
      if (r === 0) continue;
      const xl = x >= r ? x - r : 0, xr = x + r < W ? x + r : W - 1;
      const yu = y >= r ? y - r : 0, yd = y + r < H ? y + r : H - 1;
      const ru = (yu >> 1) * hw, rd = (yd >> 1) * hw, cu = yu * W, cd = yd * W;
      const keep = c - 40;
      const me = cp[i];
      const p = cc[ru + (xl >> 1)] < keep ? me : cp[cu + xl];
      const q = cc[ru + (xr >> 1)] < keep ? me : cp[cu + xr];
      const s = cc[rd + (xl >> 1)] < keep ? me : cp[cd + xl];
      const t = cc[rd + (xr >> 1)] < keep ? me : cp[cd + xr];
      // The four taps, then half of that and half the pixel itself: soft, not a smear. (Each average is of all four channels at once.)
      const pq = (p & q) + (((p ^ q) & LO) >>> 1), st = (s & t) + (((s ^ t) & LO) >>> 1);
      const taps = (pq & st) + (((pq ^ st) & LO) >>> 1);
      color[i] = (taps & me) + (((taps ^ me) & LO) >>> 1);
    }
  }
  return true;
}
