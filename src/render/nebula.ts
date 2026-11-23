/**
 * Nebula gas in the flight plane, sprite-stacked.
 *
 * The sector's baked density field is sliced into thin horizontal layers around
 * z = 0. A layer keeps the texels whose density beats a threshold that grows
 * with distance from the middle layer, so each gas cloud becomes a lens: thick
 * at its dense core, feathering out at the edges, and genuinely volumetric when
 * the camera tilts into third-person. Each layer is floor-cast (constant depth
 * per screen row), depth-tested, colored from its region's emissive ramp, and
 * drawn with ordered-dither transparency so ships stay visible inside it.
 */
import type { Camera } from './camera';
import type { FrameBuffer } from './framebuffer';
import { BAYER4, clamp } from '../core/math';
import { hex } from './color';
import { worldBeat } from './worldBeat';
import { NEBULA_PALETTES, NEB_RES, NEB_W, type Sector } from '../world/sector';

/** Texels per side of a coarse patch (as a shift), and patches per side of the coarse map (one extra all round). */
const SHIFT = 4, BLOCK = 1 << SHIFT, CW = (NEB_W >> SHIFT) + 2;

export class NebulaGas {
  slices = 7;
  spacing = 11;
  /** Density threshold of the middle slice and its growth per slice away from it. */
  thr0 = 26;
  thrStep = 30;
  private ramps: Uint32Array[];
  /**
   * The densest gas in and right around each BLOCK x BLOCK patch of texels (with a ring of
   * patches outside the map). Most of a sector is empty, and a layer only keeps gas above
   * its threshold, so a row can step over a whole patch at once instead of asking every pixel.
   */
  private coarse: Uint8Array;

  constructor(private sector: Sector) {
    this.ramps = NEBULA_PALETTES.map((p) => Uint32Array.from(p.map(hex)));
    const coarse = this.coarse = new Uint8Array(CW * CW);
    const dens = sector.nebDensity;
    for (let v = 0; v < NEB_W; v++)
      for (let u = 0; u < NEB_W; u++) {
        const d = dens[v * NEB_W + u];
        if (d === 0) continue;
        // A lookup is jittered by up to a texel, so a texel also counts for the patches it borders.
        const c0 = ((u - 1) >> SHIFT) + 1, c1 = ((u + 1) >> SHIFT) + 1, r0 = ((v - 1) >> SHIFT) + 1, r1 = ((v + 1) >> SHIFT) + 1;
        for (let r = r0; r <= r1; r++)
          for (let c = c0; c <= c1; c++) if (d > coarse[r * CW + c]) coarse[r * CW + c] = d;
      }
  }

  /**
   * @param alpha  overall coverage 0..1 (ordered dither).
   * @param holeR  clear window radius (pixels) around (holeX, holeY), the player's ship.
   */
  draw(fb: FrameBuffer, cam: Camera, alpha: number, holeR: number, holeX: number, holeY: number): void {
    if (alpha <= 0.02) return;
    alpha = Math.min(1, alpha * (1 + worldBeat.bar * 0.045));
    const W = fb.width, H = fb.height;
    const color = fb.color, depth = fb.depth;
    const k = cam.k, zoom = cam.zoom;
    const dens = this.sector.nebDensity, pals = this.sector.nebPal;
    const ramps = this.ramps, coarse = this.coarse;
    const scx = holeX, scy = holeY;
    const hole2 = holeR * holeR, fade2 = (holeR * 1.9) ** 2;
    const mid = (this.slices - 1) / 2;
    const eyeZ = k > 0 ? cam.eyeZ : 1e9;

    // Slices nearest the eye first.
    const order: number[] = [];
    for (let s = 0; s < this.slices; s++) order.push(s);
    order.sort((a, b) => Math.abs(eyeZ - (a - mid) * this.spacing) - Math.abs(eyeZ - (b - mid) * this.spacing));

    for (const s of order) {
      const planeZ = (s - mid) * this.spacing;
      const thr = this.thr0 + Math.abs(s - mid) * this.thrStep;
      const core = s === Math.round(mid);
      for (let py = 0; py < H; py++) {
        const b = -(py + 0.5 - cam.cy) / zoom;
        const oz = cam.tz + b * cam.uz;
        const dz = cam.fz + k * b * cam.uz;
        if (dz > -1e-7 && dz < 1e-7) continue;
        const t = (planeZ - oz) / dz;
        const wq = 1 + k * t;
        if (wq <= cam.nearW) continue;
        let rowAlpha = alpha;
        if (k > 0) {
          const dist = t + 1 / k;
          // Thin out far layers, and layers right in front of the lens (huge texels). The
          // distances grow with the camera's own distance (big hulls pull it far back).
          const ref = Math.max(1, 0.0139 / k);
          rowAlpha *= clamp(1 - (dist - 900 * ref) / (700 * ref), 0, 1) * clamp((dist - 50 * ref) / (140 * ref), 0, 1);
          if (rowAlpha <= 0.02) continue;
        }
        const sc = wq / zoom;
        const a0 = 0.5 - cam.cx;
        let wx = (cam.tx + b * cam.ux + t * cam.fx + t * k * b * cam.ux + a0 * sc * cam.rx) / NEB_RES;
        let wy = (cam.ty + b * cam.uy + t * cam.fy + t * k * b * cam.uy + a0 * sc * cam.ry) / NEB_RES;
        const stx = (sc * cam.rx) / NEB_RES, sty = (sc * cam.ry) / NEB_RES;
        const brow = (py & 3) << 2;
        const dyc = py + 0.5 - scy;
        let idx = py * W;
        // Patches are worth stepping over only where one covers several pixels.
        const stride = (stx < 0 ? -stx : stx) < 2 && (sty < 0 ? -sty : sty) < 2;
        // No pixel of this row can pass the dither above this coverage.
        const most = rowAlpha * 0.85;
        let solidTo = 0;
        for (let px = 0; px < W; px++, idx++, wx += stx, wy += sty) {
          if (stride && px >= solidTo) {
            // How many pixels until this row leaves the patch it is in.
            const cu = Math.floor(wx / BLOCK), cv = Math.floor(wy / BLOCK);
            let m = 1e9;
            if (stx > 1e-9) m = ((cu + 1) * BLOCK - wx) / stx;
            else if (stx < -1e-9) m = (cu * BLOCK - wx) / stx;
            if (sty > 1e-9) m = Math.min(m, ((cv + 1) * BLOCK - wy) / sty);
            else if (sty < -1e-9) m = Math.min(m, (cv * BLOCK - wy) / sty);
            const n = m >= W ? W : Math.max(1, Math.ceil(m));
            if (cu < -1 || cv < -1 || cu >= CW - 1 || cv >= CW - 1 || coarse[(cv + 1) * CW + cu + 1] <= thr) {
              // Nothing for this layer in the patch: on to the first pixel past its edge.
              px += n - 1;
              idx += n - 1;
              wx += (n - 1) * stx;
              wy += (n - 1) * sty;
              continue;
            }
            solidTo = px + n;
          }
          if (depth[idx] <= t) continue;
          const th = BAYER4[brow | (px & 3)];
          if (most <= th) continue;
          // Ordered-dither jitter of the lookup softens texel edges without filtering.
          const u = Math.floor(wx + th - 0.5), v = Math.floor(wy + BAYER4[((px & 3) << 2) | (py & 3)] - 0.5);
          if (u < 0 || v < 0 || u >= NEB_W || v >= NEB_W) continue;
          const ti = v * NEB_W + u;
          const d = dens[ti];
          if (d <= thr) continue;
          let a = rowAlpha * (d < thr + 30 ? 0.5 : 0.85);
          if (holeR > 0) {
            const dxc = px + 0.5 - scx;
            const r2 = dxc * dxc + dyc * dyc;
            if (r2 < hole2) continue;
            if (r2 < fade2) a *= (r2 - hole2) / (fade2 - hole2);
          }
          if (a <= th) continue;
          const ramp = ramps[pals[ti]];
          let ci = ((d - thr) * 6) / (256 - thr) + (core ? 0.6 : 0);
          ci = ci > 5 ? 5 : ci | 0;
          color[idx] = ramp[ci];
          depth[idx] = t;
        }
      }
    }
  }
}
