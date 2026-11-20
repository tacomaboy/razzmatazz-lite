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
