import type { Camera } from './camera';
import type { FrameBuffer } from './framebuffer';
import { mix } from './color';

export type Vec = readonly [number, number, number];
export interface MeshVertex { x: number; y: number; z: number; u: number; v: number }
export interface MeshTexture { width: number; height: number; color: Uint32Array }
interface ClipVertex extends MeshVertex { sx: number; sy: number; q: number; uq: number; vq: number }
const vertex = (): ClipVertex => ({ x: 0, y: 0, z: 0, u: 0, v: 0, sx: 0, sy: 0, q: 0, uq: 0, vq: 0 });
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** The id the cockpit's own pixels carry in the framebuffer (the world's instances have theirs; 65001 is a hull scene's). */
export const CABIN_ID = 65000;

/** Camera-space triangles on the same target-relative depth plane as the voxel renderer. */
export class MeshRaster {
  private poly = [vertex(), vertex(), vertex(), vertex()];
  /**
   * A picture laid pixel for pixel (ui: a screen's picture): its top-left corner on the framebuffer. With a texture
   * and a pin, texel (x - pinX, y - pinY) is the pixel's, so its lettering keeps every pixel whatever the face's
   * perspective; outside the picture the face's own colour. NaN: the texture is sampled in perspective by its UVs.
   */
  pinX = NaN; pinY = NaN;
  /** The id written with every opaque pixel. */
  id = CABIN_ID;
  /**
   * Stamp mode: when `stamp` is set, a triangle writes nothing but `stampValue` into it where it passes the depth
   * test (the combiner's glass: where the sight may be drawn).
   */
  stamp: Uint16Array | null = null;
  stampValue = 1;
  /**
   * The nearest depth an opaque pixel records (camera space, as FrameBuffer.depth): her bow is drawn with her hull and
   * tested against the world as it is, but recorded no nearer than the cabin's farthest furniture, so the cabin drawn
   * after it always stands in front of it (it is seen in the gaps: over the dash, between the screens).
   */
  minDepth = -Infinity;

  constructor(private fb: FrameBuffer, private cam: Camera) {}

  triangle(a: MeshVertex, b: MeshVertex, c: MeshVertex, color: number,
    texture?: MeshTexture, glass = 0, fade = 1): void {
    const cam = this.cam;
    if (cam.k <= 0) return;
    // Cockpit parts sit closer than the exterior's three-unit near plane.
    const near = 0.08 - 1 / cam.k;
    let n = 0;
    let prev = c;
    let pIn = c.z >= near;
    for (let i = 0; i < 3; i++) {
      const cur = i === 0 ? a : i === 1 ? b : c;
      const inside = cur.z >= near;
      if (pIn !== inside) {
        const t = (near - prev.z) / (cur.z - prev.z), p = this.poly[n++];
        p.x = prev.x + (cur.x - prev.x) * t;
        p.y = prev.y + (cur.y - prev.y) * t;
        p.z = near;
        p.u = prev.u + (cur.u - prev.u) * t;
        p.v = prev.v + (cur.v - prev.v) * t;
      }
      if (inside) {
        const p = this.poly[n++];
        p.x = cur.x; p.y = cur.y; p.z = cur.z; p.u = cur.u; p.v = cur.v;
      }
      prev = cur;
      pIn = inside;
    }
    if (n < 3) return;
    for (let i = 0; i < n; i++) {
      const p = this.poly[i], q = 1 / (1 + cam.k * p.z);
      p.q = q;
      p.sx = cam.cx + cam.zoom * p.x * q;
      p.sy = cam.cy - cam.zoom * p.y * q;
      p.uq = p.u * q;
      p.vq = p.v * q;
    }
    for (let i = 1; i < n - 1; i++) this.fill(this.poly[0], this.poly[i], this.poly[i + 1], color, texture, glass, fade);
  }

  private fill(a: ClipVertex, b: ClipVertex, c: ClipVertex, color: number,
    tex: MeshTexture | undefined, glass: number, fade: number): void {
    if (a.sy > b.sy) { const p = a; a = b; b = p; }
    if (b.sy > c.sy) { const p = b; b = c; c = p; }
    if (a.sy > b.sy) { const p = a; a = b; b = p; }
    const abx = b.sx - a.sx, acx = c.sx - a.sx;
    const aby = b.sy - a.sy, acy = c.sy - a.sy;
    const area = abx * acy - acx * aby;
    if (Math.abs(area) < 1e-6) return;
    const fb = this.fb, w = fb.width;
    if (Math.max(a.sx, b.sx, c.sx) < .5 || Math.min(a.sx, b.sx, c.sx) >= w - .5) return;
    const y0 = Math.max(0, Math.ceil(a.sy - .5));
    const y1 = Math.min(fb.height, Math.ceil(c.sy - .5));
    if (y1 <= y0) return;
    // Interpolate inverse perspective and UV over pixel-center spans. The right and
    // bottom edges are exclusive, so a pair of transparent triangles blends once.
    const qx = ((b.q-a.q)*acy - (c.q-a.q)*aby) / area;
    const qy = (abx*(c.q-a.q) - acx*(b.q-a.q)) / area;
    const pinned = !!tex && this.pinX === this.pinX;
    const uv = !!tex && !pinned;
    const ux = uv ? ((b.uq-a.uq)*acy - (c.uq-a.uq)*aby) / area : 0;
    const uy = uv ? (abx*(c.uq-a.uq) - acx*(b.uq-a.uq)) / area : 0;
    const vx = uv ? ((b.vq-a.vq)*acy - (c.vq-a.vq)*aby) / area : 0;
    const vy = uv ? (abx*(c.vq-a.vq) - acx*(b.vq-a.vq)) / area : 0;
    const long = acx / acy, upper = abx / aby, lower = (c.sx-b.sx) / (c.sy-b.sy);
    const invK = 1 / this.cam.k;
    const dc = fb.depth, out = fb.color, ids = fb.ids, id = this.id, stamp = this.stamp, sv = this.stampValue;
    const px = this.pinX | 0, py = this.pinY | 0, zmin = this.minDepth;
    for (let y = y0; y < y1; y++) {
      const h = y + .5 - a.sy;
      const longX = a.sx + long * h;
      const shortX = y + .5 < b.sy ? a.sx + upper * h : b.sx + lower * (y + .5 - b.sy);
      const x0 = Math.max(0, Math.ceil(Math.min(longX, shortX) - .5));
      const x1 = Math.min(w, Math.ceil(Math.max(longX, shortX) - .5));
      const s = x0 + .5 - a.sx;
      let q = a.q + s*qx + h*qy;
      let i = y*w + x0;
      if (stamp) {
        for (let x = x0; x < x1; x++, i++, q += qx) if (q * (dc[i] + invK) > invK) stamp[i] = sv;
        continue;
      }
      if (!tex && !glass && fade === 1) {
        for (let x = x0; x < x1; x++, i++, q += qx) {
          if (q * (dc[i] + invK) > invK) {
            const d = (1/q - 1) * invK;
            dc[i] = d > zmin ? d : zmin; out[i] = color; ids[i] = id;
          }
        }
        continue;
      }
      if (pinned) {
        // (The picture's own pixels: texel = pixel - pin. Outside it, the face's colour.)
        const tw = tex!.width, th = tex!.height, tc = tex!.color, ty = y - py;
        const row = ty >= 0 && ty < th ? ty * tw : -1;
        for (let x = x0; x < x1; x++, i++, q += qx) {
          if (fade < 1 && BAYER[((y & 3) << 2) | (x & 3)] >= fade * 16) continue;
          if (q * (dc[i] + invK) <= invK) continue;
          const tx = x - px;
          const ink = row >= 0 && tx >= 0 && tx < tw ? tc[row + tx] || color : color;
          if (!ink) continue;
          dc[i] = (1/q - 1) * invK; out[i] = ink; ids[i] = id;
        }
        continue;
      }

      let u = a.uq + s*ux + h*uy, v = a.vq + s*vx + h*vy;
      for (let x = x0; x < x1; x++, i++, q += qx, u += ux, v += vx) {
        if (fade < 1 && BAYER[((y & 3) << 2) | (x & 3)] >= fade * 16) continue;
        if (q * (dc[i] + invK) <= invK) continue;
        let ink = color;
        if (tex) {
          const tx = Math.max(0, Math.min(tex.width - 1, Math.floor(u/q * tex.width)));
          const ty = Math.max(0, Math.min(tex.height - 1, Math.floor(v/q * tex.height)));
          ink = tex.color[ty * tex.width + tx] || color;
          if (!ink) continue;
        }
        if (glass) out[i] = mix(out[i], ink, glass);
        else { const d = (1/q - 1) * invK; dc[i] = d > zmin ? d : zmin; out[i] = ink; ids[i] = id; }
      }
    }
  }
}
