/**
 * A hull's footprint seen from above, nose up, fitted to a box (docs/dashboards.md): the SHIP and DMG pages
 * draw the pilot's own ship with it, and the TGT page stands it in for a target whose picture is not yet
 * rendered (cockpit/picture.ts). Built from the model's surface texels once per model and size, and kept.
 */
import type { StackModel } from '../../render/stack';

export interface Footprint {
  w: number;
  h: number;
  /** 1 where the hull is, 2 on its edge (a texel of hull with open space beside it), 0 outside. */
  px: Uint8Array;
}

const cache = new Map<string, Footprint>();
const CACHE_MAX = 24;

/** The footprint of `model` fitted inside w x h, nose up. */
export function footprint(model: StackModel, w: number, h: number): Footprint {
  const key = `${model.name}:${w}x${h}`;
  const hit = cache.get(key);
  if (hit) return hit;
  // The model's extent on its floor plan, from its surface texels (x right, y nose).
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < model.count; i++) {
    const x = model.vx[i], y = model.vy[i];
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  const px = new Uint8Array(w * h);
  if (model.count > 0) {
    const sx = x1 - x0 + 1, sy = y1 - y0 + 1, k = Math.min((w - 1) / sx, (h - 1) / sy);
    const ox = (w - sx * k) / 2, oy = (h - sy * k) / 2;
    for (let i = 0; i < model.count; i++) {
      // (Nose up: model +y is screen up.)
      const cx = ox + (model.vx[i] - x0 + 0.5) * k, cy = oy + (y1 - model.vy[i] + 0.5) * k;
      const r = Math.max(0.5, k * 0.5);
      for (let yy = Math.max(0, Math.floor(cy - r)); yy <= Math.min(h - 1, Math.floor(cy + r - 1e-6)); yy++)
        for (let xx = Math.max(0, Math.floor(cx - r)); xx <= Math.min(w - 1, Math.floor(cx + r - 1e-6)); xx++) px[yy * w + xx] = 1;
    }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!px[i]) continue;
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1 || !px[i - 1] || !px[i + 1] || !px[i - w] || !px[i + w]) px[i] = 2;
      }
  }
  const fp = { w, h, px };
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
  cache.set(key, fp);
  return fp;
}
