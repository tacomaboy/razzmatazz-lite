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
  // An orthographic view has the same scale at every depth.
  if (k === 0 && zoom < 0.75) return;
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

/** The circle of confusion (0..255) per pixel, and the most of it in each 2x2 block (none: skip the block). */
let coc = new Uint8Array(0);
let cocMax = new Uint8Array(0);
/** The scene at half size, its three channels, and a second set to blur through. */
let hr = new Int32Array(0), hg = new Int32Array(0), hb = new Int32Array(0);
let tr = new Int32Array(0), tg = new Int32Array(0), tb = new Int32Array(0);

/**
 * How strong the focus effect is, from the camera rig's closeness: none at the default framing and
 * wider, clearly there once zoomed in, full in the chase view's close-up.
 */
export function dofStrength(closeness: number): number {
  const t = Math.min(1, Math.max(0, (closeness - 1.3) / 1.7));
  return DOF_AMOUNT * t * t * (3 - 2 * t);
}

/** How strong the depth of field is at its fullest (1 was the first tuning; the user asked for 60% less). */
const DOF_AMOUNT = 0.4;

/** Open sky blurs at most this much (of 255): the stars soften but stay stars. */
const SKY_MAX = 150;

/** A box blur of radius r along one axis of a half-size plane (n lines of len, a step apart), from `a` into `b`. */
function boxPass(a: Int32Array, b: Int32Array, lines: number, len: number, along: number, across: number, r: number): void {
  const k = 2 * r + 1;
  for (let l = 0; l < lines; l++) {
    const o = l * across;
    // Running sum over the window, the edge pixel repeated past the ends.
    let sum = a[o] * (r + 1);
    for (let i = 1; i <= r; i++) sum += a[o + Math.min(i, len - 1) * along];
    for (let i = 0; i < len; i++) {
      b[o + i * along] = (sum / k) | 0;
      sum += a[o + Math.min(i + r + 1, len - 1) * along] - a[o + Math.max(i - r, 0) * along];
    }
  }
}

/**
 * Depth of field on the scene (run before the HUD): pixels near the focus depth stay sharp, nearer and
 * farther ones are blended toward a soft copy of the scene by how far they sit from it. The soft copy is
 * the scene at half size (weighted toward its blurry pixels, so a sharp hull hardly hazes what is behind
 * it), box-blurred wider than a block, and blended in a block at a time; the blend is continuous, with no dither and no offset taps, so
 * there are no speckles or ghost copies. Open sky (no depth) counts as far, but only up to SKY_MAX.
 * Each pixel blends by its own circle of confusion, so the space beside a sharp hull blurs right up to it.
 * `focus`: depth of the sharp plane; `dead`: how far from it (depth units) things still stay sharp;
 * `radius`: the soft copy's blur, in half-size pixels. Returns false (and touches nothing) when there
 * is nothing to blur.
 */
export function depthOfField(fb: FrameBuffer, focus: number, dead: number, strength: number, radius = 2): boolean {
  if (strength < 0.05) return false;
  const W = fb.width, H = fb.height, hw = (W + 1) >> 1, hh = (H + 1) >> 1, n = hw * hh;
  if (cocMax.length !== n || coc.length !== W * H) {
    coc = new Uint8Array(W * H);
    cocMax = new Uint8Array(n);
    hr = new Int32Array(n); hg = new Int32Array(n); hb = new Int32Array(n);
    tr = new Int32Array(n); tg = new Int32Array(n); tb = new Int32Array(n);
  }
  const depth = fb.depth, color = fb.color, cc = coc, cm = cocMax;
  // The sharp zone grows with the focus distance, as a lens's does: everything out to 2.5 times as far as the
  // ship stays sharp (a station she is passing, a ship alongside; a band of a ship's length or so blurred
  // them), and the blur builds over the next four times that, so only the far scenery softens.
  const near = Math.max(dead, focus * 1.5), inv = 255 / Math.max(dead * 2.5, focus * 4);
  let any = false;
  for (let by = 0, b = 0; by < hh; by++) {
    const r0 = by * 2 * W, r1 = by * 2 + 1 < H ? r0 + W : r0;
    for (let bx = 0; bx < hw; bx++, b++) {
      const x0 = bx * 2, x1 = x0 + 1 < W ? x0 + 1 : x0;
      const i0 = r0 + x0, i1 = r0 + x1, i2 = r1 + x0, i3 = r1 + x1;
      // (Each pixel's blur from its distance off the focus, 0..255; open sky's Infinity comes out 255.)
      let c0 = ((depth[i0] > focus ? depth[i0] - focus : focus - depth[i0]) - near) * inv; c0 = c0 <= 0 ? 0 : c0 >= 255 ? 255 : c0;
      let c1 = ((depth[i1] > focus ? depth[i1] - focus : focus - depth[i1]) - near) * inv; c1 = c1 <= 0 ? 0 : c1 >= 255 ? 255 : c1;
      let c2 = ((depth[i2] > focus ? depth[i2] - focus : focus - depth[i2]) - near) * inv; c2 = c2 <= 0 ? 0 : c2 >= 255 ? 255 : c2;
      let c3 = ((depth[i3] > focus ? depth[i3] - focus : focus - depth[i3]) - near) * inv; c3 = c3 <= 0 ? 0 : c3 >= 255 ? 255 : c3;
      cc[i0] = c0; cc[i1] = c1; cc[i2] = c2; cc[i3] = c3;
      let c = c0 > c1 ? c0 : c1; if (c2 > c) c = c2; if (c3 > c) c = c3;
      cm[b] = c;
      if (c > 0) any = true;
      // The half-size copy, each pixel weighted by how blurry it is (and a little for all).
      const w0 = c0 + 8, w1 = c1 + 8, w2 = c2 + 8, w3 = c3 + 8, ws = w0 + w1 + w2 + w3;
      const p0 = color[i0], p1 = color[i1], p2 = color[i2], p3 = color[i3];
      hr[b] = ((p0 & 255) * w0 + (p1 & 255) * w1 + (p2 & 255) * w2 + (p3 & 255) * w3) / ws | 0;
      hg[b] = (((p0 >> 8) & 255) * w0 + ((p1 >> 8) & 255) * w1 + ((p2 >> 8) & 255) * w2 + ((p3 >> 8) & 255) * w3) / ws | 0;
      hb[b] = (((p0 >> 16) & 255) * w0 + ((p1 >> 16) & 255) * w1 + ((p2 >> 16) & 255) * w2 + ((p3 >> 16) & 255) * w3) / ws | 0;
    }
  }
  if (!any) return false;
  // Blur the half-size copy: across, then down (into the second set, and back).
  for (const [a, t] of [[hr, tr], [hg, tg], [hb, tb]] as const) {
    boxPass(a, t, hh, hw, 1, hw, radius);
    boxPass(t, a, hw, hh, hw, 1, radius);
  }
  // Blend each pixel toward the soft copy by its own blur (in 1/256ths: integer sums), so the blur runs
  // right up to a sharp hull's edge. The soft copy is blurred wider than a block, so reading it a block at
  // a time shows no blocks.
  const k = (strength * 256) / 255, sky = Math.round(SKY_MAX * k);
  for (let by = 0, b = 0; by < hh; by++) {
    const r0 = by * 2 * W, rows = by * 2 + 1 < H ? 2 : 1;
    for (let bx = 0; bx < hw; bx++, b++) {
      if (cm[b] * k < 6) continue;
      const sr = hr[b], sg = hg[b], sb = hb[b], cols = bx * 2 + 1 < W ? 2 : 1;
      for (let ry = 0; ry < rows; ry++)
        for (let rx = 0, i = r0 + ry * W + bx * 2; rx < cols; rx++, i++) {
          const w = (cc[i] * k) | 0;
          if (w < 6) continue;
          const ww = depth[i] === Infinity && w > sky ? sky : w;
          const p = color[i], pr = p & 255, pg = (p >> 8) & 255, pb = (p >> 16) & 255;
          color[i] = 0xff000000 | ((pb + (((sb - pb) * ww) >> 8)) << 16) | ((pg + (((sg - pg) * ww) >> 8)) << 8) | (pr + (((sr - pr) * ww) >> 8));
        }
    }
  }
  return true;
}
