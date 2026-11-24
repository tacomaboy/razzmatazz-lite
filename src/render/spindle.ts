/**
 * The Spindle in space (world/spindle.ts, docs/trench-plan.md): the vast ancient hull lying in GRAXIS's ring,
 * drawn with the planets through their background camera (planets.ts), so it sits in the ring with the same
 * parallax and depth as the gas giant and the ring's dust.
 *
 * One analytic shape per pixel, no march: a long flattened ellipsoid cut flat along its back. The back is
 * a deck of old plating with the Seam a dark cut down it (lamps along its rims) and the Bellows' well at its
 * north end; the flanks are ribbed, with rows of lights. The lights pulse on the beat. While the ward is up a
 * shimmer of lattice lies over the whole hull (a larger shell, dithered, brightest at its rim); once the
 * Bellows is hit it is gone.
 */
import type { Camera } from './camera';
import type { FrameBuffer } from './framebuffer';
import { hex, mix, shade } from './color';
import { BAYER4 } from '../core/math';
import { hash3i } from '../core/noise';
import { worldBeat } from './worldBeat';
import type { SpindleFrame } from '../world/spindle';

/** The ward's shell round the hull: its half-sizes over the hull's. */
const WARD_L = 1.06, WARD_W = 1.9, WARD_H = 2.8;
/** Where the Seam runs along the deck (fractions of the half-length), its half-width (of the beam), the well. */
const SEAM_A0 = -0.82, SEAM_A1 = 0.62, SEAM_HW = 0.085, WELL_A = 0.72, WELL_R = 0.2;

const METAL_D = hex(0x1c1a22), METAL_L = hex(0x9a9286), PATINA = hex(0x4a6a62);
const CUT = hex(0x07060c), RIM = hex(0xc8a030), LAMP = hex(0xffb050), TEAL = hex(0x3ab8c8), CORE = hex(0xff8a3a);
const WARD = hex(0x6ff3ff);

export class SpindleArt {
  /** 1 while the ward is up (the shimmer), 0 once it has fallen. */
  ward = 1;
  ms = 0;
  constructor(private f: SpindleFrame, private lx: number, private ly: number, private lz: number) {}

  /**
   * Draw it through the background camera: the eye at (ex, ey, ez), kb its perspective factor, `bg` the
   * depth band the background bodies write (behind every scene pixel).
   */
  draw(fb: FrameBuffer, cam: Camera, kb: number, ex: number, ey: number, ez: number, bg: number): void {
    const t0 = performance.now();
    const f = this.f, W = fb.width, H = fb.height, zoom = cam.zoom;
    const ward = this.ward;
    // Screen bounds: the corners of the box round the ward's shell (or the hull's, with no ward).
    const sL = f.L * (ward > 0 ? WARD_L : 1), sW = f.W * (ward > 0 ? WARD_W : 1), sH = f.H * (ward > 0 ? WARD_H : 1);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, full = false;
    for (let c = 0; c < 8; c++) {
      const a = c & 1 ? sL : -sL, b = c & 2 ? sW : -sW, n = c & 4 ? sH : -sH;
      const vx = f.cx + f.ux * a + f.vx * b + f.nx * n - ex, vy = f.cy + f.uy * a + f.vy * b + f.ny * n - ey, vz = f.cz + f.uz * a + f.vz * b + f.nz * n - ez;
      const zf = vx * cam.fx + vy * cam.fy + vz * cam.fz;
      if (zf <= 1) { full = true; break; }
      const sx = cam.cx + (zoom * (vx * cam.rx + vy * cam.ry + vz * cam.rz)) / (kb * zf);
      const sy = cam.cy - (zoom * (vx * cam.ux + vy * cam.uy + vz * cam.uz)) / (kb * zf);
      if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
    }
    if (full) { x0 = 0; y0 = 0; x1 = W; y1 = H; }
    const px0 = Math.max(0, Math.floor(x0)), px1 = Math.min(W - 1, Math.ceil(x1));
    const py0 = Math.max(0, Math.floor(y0)), py1 = Math.min(H - 1, Math.ceil(y1));
    if (px1 < px0 || py1 < py0) { this.ms = performance.now() - t0; return; }

    // Everything in the hull's own frame (along u, across v, up n), the eye relative to its middle.
    const ox = ex - f.cx, oy = ey - f.cy, oz = ez - f.cz;
    const ou = ox * f.ux + oy * f.uy + oz * f.uz, ov = ox * f.vx + oy * f.vy + oz * f.vz, on = ox * f.nx + oy * f.ny + oz * f.nz;
    const loc = (x: number, y: number, z: number): [number, number, number] => [x * f.ux + y * f.uy + z * f.uz, x * f.vx + y * f.vy + z * f.vz, x * f.nx + y * f.ny + z * f.nz];
    const [Fu, Fv, Fn] = loc(cam.fx, cam.fy, cam.fz);
    const [Ru, Rv, Rn] = loc(cam.rx, cam.ry, cam.rz);
    const [Uu, Uv, Un] = loc(cam.ux, cam.uy, cam.uz);
    const [Lu, Lv, Ln] = loc(this.lx, this.ly, this.lz);
    const iL = 1 / f.L, iW = 1 / f.W, iH = 1 / f.H;
    const deck = f.deck, L = f.L, BW = f.W;
    // The eye in the unit sphere's space (hull, and the ward's shell).
    const hu = ou * iL, hv = ov * iW, hn = on * iH;
    const Ch = hu * hu + hv * hv + hn * hn - 1;
    const wu = hu / WARD_L, wv = hv / WARD_W, wn = hn / WARD_H;
    const Cw = wu * wu + wv * wv + wn * wn - 1;
    const kick = worldBeat.kick, bar = worldBeat.bar;
    const lamp = mix(LAMP, hex(0xffffff), kick * 0.7), teal = mix(TEAL, hex(0xd8ffff), kick);
    // (Deck lamps: half of them blink on the beat, the rest hold.)
    const beatOn = kick > 0.35;
    const color = fb.color, depth = fb.depth;
    const deckLight = Math.max(0, Ln);
    // (No even wash over it, which dithers into a grid of dots: the rim glows, the lattice lines pulse on the bar.)
    const wardDens = 0, lineDens = ward * (0.12 + 0.18 * bar);
    const wardCol = mix(WARD, hex(0xffffff), kick * 0.4);
    // (Blended by halves and quarters with shifts: half the pixel and half the ward; a quarter and three quarters.)
    const wardHalf = (wardCol & 0xfefefe) >>> 1, wardQuarter3 = ((wardCol & 0xfcfcfc) >>> 2) * 3;
    // The deck's metal in light, and the flanks' bands (by how they face the sun).
    const deckBase = mix(METAL_D, METAL_L, 0.25 + 0.55 * deckLight);
    // The deck's outline: the ellipse the cut leaves, (u/L)^2 + (v/W)^2 <= 1 - (deck/H)^2.
    const deckE = 1 - (deck * iH) * (deck * iH);
    const wellCore = mix(CORE, hex(0xffe0a0), kick * 0.6), lampDim = shade(LAMP, 0.45);

    /** The deck's colour where a ray meets it at (u, v), t out (pix: world units a pixel spans there). */
    const shadeDeck = (hu2: number, hv2: number, pix: number): number => {
      const fa = hu2 * iL, fv = hv2 * iW;
      const wd = (fa - WELL_A) * L, wellD = Math.sqrt(wd * wd + hv2 * hv2) / BW;
      // The Bellows' well: dark, the core glowing amber at its middle.
      if (wellD < WELL_R) return wellD < WELL_R * 0.28 ? wellCore : CUT;
      // The Seam: a dark cut, teal lamps along its rims.
      if (fa > SEAM_A0 && fa < SEAM_A1 && Math.abs(fv) < SEAM_HW) return Math.abs(fv) > SEAM_HW - Math.max(0.012, pix * iW * 0.7) ? teal : CUT;
      // Old plating: panels, patina; hazard rims round the cut and the well.
      const h = hash3i(Math.floor(hu2 / (L * 0.028)), Math.floor(hv2 / (BW * 0.11)), 7, 4051);
      let c = shade(deckBase, 0.84 + 0.28 * h);
      if (h > 0.9) c = mix(c, PATINA, 0.5);
      const edge = Math.abs(fv) - SEAM_HW;
      if (fa > SEAM_A0 - 0.01 && fa < SEAM_A1 && edge < Math.max(0.03, pix * iW) && edge > 0) return RIM;
      if (wellD < WELL_R + Math.max(0.035, pix * iW)) return RIM;
      // Rows of lamps along the deck either side of the Seam (half blink on the beat).
      const lr = Math.abs(Math.abs(fv) - 0.4) * BW, sp = L * 0.06, lamps = Math.max(6, pix * 0.6);
      if (lr < lamps) {
        const lu = ((hu2 % sp) + sp) % sp;
        if (Math.min(lu, sp - lu) < lamps) return (Math.floor(hu2 / sp) & 1) && !beatOn ? lampDim : lamp;
      }
      return c;
    };
    /** A flank's colour: banded light, ribs round the hull, a row of teal lights along its waist. */
    const shadeFlank = (hu2: number, hn2: number, pix: number, nu: number, nv: number, nn: number): number => {
      const ndl = (nu * Lu + nv * Lv + nn * Ln) / Math.sqrt(nu * nu + nv * nv + nn * nn);
      const lev = Math.max(0, Math.min(4, Math.floor((ndl * 0.6 + 0.45) * 5)));
      let c = flankBands[lev];
      const rib = L * 0.045, ru2 = ((hu2 % rib) + rib) % rib;
      if (ru2 < Math.max(rib * 0.12, pix)) c = shade(c, 0.6);
      else if (hash3i(Math.floor(hu2 / (L * 0.02)), Math.floor(hn2 / (f.H * 0.25)), 3, 811) > 0.86) c = shade(c, 1.12);
      if (Math.abs(hn2) < Math.max(f.H * 0.05, pix * 0.6)) {
        const sp = L * 0.03, lu = ((hu2 % sp) + sp) % sp;
        if (Math.min(lu, sp - lu) < Math.max(4, pix * 0.6)) c = teal;
      }
      return c;
    };
    const flankBands = [0, 1, 2, 3, 4].map((lev) => mix(METAL_D, METAL_L, 0.08 + lev * 0.15));
    const dua = kb * Ru, dva = kb * Rv, dna = kb * Rn;

    // Where each pixel meets the hull (its outline and depth) is worked out per pixel; its colour once per 2x2
    // block for each surface met there (the costly part), so the outline stays sharp and details step by two.
    for (let by = py0 & ~1; by <= py1; by += 2) {
      for (let bx = px0 & ~1; bx <= px1; bx += 2) {
        let cDeck = -1, cFlank = -1, onLine = -1;
        for (let q = 0; q < 4; q++) {
          const px = bx + (q & 1), py = by + (q >> 1);
          if (px < px0 || px > px1 || py < py0 || py > py1) continue;
          const b = -(py + 0.5 - cam.cy) / zoom, a = (px + 0.5 - cam.cx) / zoom;
          const Du = Fu + kb * b * Uu + a * dua, Dv = Fv + kb * b * Uv + a * dva, Dn = Fn + kb * b * Un + a * dna;
          const idx = py * W + px;
          // The ward's shell first: a cheap miss for most pixels round the hull (it holds the hull).
          let wt = Infinity, wcos = 0;
          {
            const su = Du * iL / WARD_L, sv = Dv * iW / WARD_W, sn = Dn * iH / WARD_H;
            const A = su * su + sv * sv + sn * sn, B = wu * su + wv * sv + wn * sn, disc = B * B - A * Cw;
            if (disc < 0) continue;
            if (ward > 0) {
              const t = (-B - Math.sqrt(disc)) / A;
              if (t > 0) { wt = t; wcos = Math.sqrt(disc / A); }
            }
          }
          // The hull: the ellipsoid cut flat at the deck. The deck first (a plane and an ellipse: most of the hull
          // seen from above), then the flanks.
          let t = -1, surf = 0, nu = 0, nv = 0, nn = 0;
          if (Dn < 0 && on > deck) {
            const tp = (deck - on) / Dn, qu = (ou + Du * tp) * iL, qv = (ov + Dv * tp) * iW;
            if (qu * qu + qv * qv <= deckE) { t = tp; surf = 1; }
          }
          if (surf === 0) {
            const su = Du * iL, sv = Dv * iW, sn = Dn * iH;
            const A = su * su + sv * sv + sn * sn, B = hu * su + hv * sv + hn * sn, disc = B * B - A * Ch;
            if (disc >= 0) {
              const r = Math.sqrt(disc), t1 = (-B - r) / A, t2 = (-B + r) / A;
              if (t1 > 0) {
                if (on + Dn * t1 <= deck) { t = t1; surf = 2; nu = (hu + su * t1) * iL; nv = (hv + sv * t1) * iW; nn = (hn + sn * t1) * iH; }
                else if (Dn < 0 && on <= deck) { const tp = (deck - on) / Dn; if (tp <= t2) { t = tp; surf = 1; } }
              }
            }
          }
          if (surf !== 0 && bg + t < depth[idx]) {
            const pix = (t * kb) / zoom;
            if (surf === 1) { if (cDeck < 0) cDeck = shadeDeck(ou + Du * t, ov + Dv * t, pix); color[idx] = cDeck; }
            else { if (cFlank < 0) cFlank = shadeFlank(ou + Du * t, on + Dn * t, pix, nu, nv, nn); color[idx] = cFlank; }
            depth[idx] = bg + t;
          }
          // The ward: a shimmer over it, dithered, brighter toward its rim, and a lattice on the shell (only
          // worked out where the dither leaves it the deciding say).
          if (wt < Infinity && bg + wt < depth[idx] + 1) {
            const rim = 1 - Math.min(1, wcos);
            const base = wardDens + rim * rim * rim * 0.45 * ward, bay = BAYER4[((py & 3) << 2) | (px & 3)];
            if (bay < base) color[idx] = (((color[idx] & 0xfefefe) >>> 1) + wardHalf) | 0xff000000;
            else if (bay < base + lineDens) {
              // (A diamond lattice laid over the shell, lines along and round it: once a block.)
              if (onLine < 0) {
                const lu = (ou + Du * wt) * iL * 9, ang = ((ov + Dv * wt) * iW / WARD_W + (on + Dn * wt) * iH / WARD_H) * 2;
                const g1 = lu + ang + 0.5, g2 = lu - ang + 0.5;
                onLine = g1 - Math.floor(g1) < 0.6 && g1 - Math.floor(g1) > 0.4 || g2 - Math.floor(g2) < 0.6 && g2 - Math.floor(g2) > 0.4 ? 1 : 0;
              }
              if (onLine) color[idx] = (((color[idx] & 0xfcfcfc) >>> 2) + wardQuarter3) | 0xff000000;
            }
          }
        }
      }
    }
    this.ms = performance.now() - t0;
  }
}
