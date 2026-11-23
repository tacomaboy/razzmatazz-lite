/**
 * The ground of a planet surface (docs/planet-plan.md 1.3): it stands in for the backdrop, the sun's
 * disc, the planets and the nebula gas while World.surface is set.
 *
 * The heightfield (world/surface.ts) is quantized into flat height bands, each a horizontal plane at
 * its own z. Per pixel the camera ray is intersected with the band planes from the top down; the
 * first whose band mask is set at the hit wins. Where the ray passes a higher band's edge on the way
 * down to a lower one it has struck the cliff between them, drawn in the band's darker wall colour
 * for a terraced pixel-art look. That is at most five plane tests and one tile fetch per pixel, with
 * no ray march and no noise at runtime: the tiles, the city streets and the cloud mask are baked
 * when the surface is entered. Rays are stepped across the screen (they are linear in the pixel), and
 * pixels a sprite already covers are skipped (the ground never rises to the flight plane).
 */
import type { Camera } from './camera';
import type { FrameBuffer } from './framebuffer';
import { hex, mix, shade } from './color';
import { BAYER4 } from '../core/math';
import { Noise2D } from '../core/noise';
import { BANDS, BAND_Z, CELL, CELLS, SURFACE_SPAN, Surface, type SurfaceDef, type Weather } from '../world/surface';
import type { PlanetKind } from '../world/sector';

/** Ground colours per kind, lowest band first (band 0 is the sea on garden and ocean worlds). */
const GROUND: Partial<Record<PlanetKind, number[]>> = {
  inhabited: [0x2a6aa8, 0x6aa850, 0x4f8f3e, 0x37743a, 0x9a9890],
  ocean: [0x1e5c98, 0xd8c890, 0x58a860, 0x2f7c48, 0xa09a8c],
  desert: [0xe0d2a8, 0xdcae68, 0xc89052, 0xa86a42, 0x8a4c32],
  industrial: [0xff7a30, 0x6c645e, 0x8a5c40, 0x7c7674, 0x4c4648],
  crystal: [0x2c2454, 0x4c4280, 0x6e62a8, 0x9484d0, 0xc4b4ff],
  rock: [0x4e4a46, 0x6e6862, 0x8a847c, 0xa49e94, 0xc8c2b8],
};
/** Bands drawn unlit (molten slag channels; the crystal planet's glowing peaks). */
const GLOWS: Partial<Record<PlanetKind, number[]>> = { industrial: [0], crystal: [4] };
/** Bands that grow trees (dark clumps), per kind. */
const WOODS: Partial<Record<PlanetKind, number[]>> = { inhabited: [2, 3], ocean: [2, 3] };
/** Cloud colour and cover per weather. */
const WEATHER: Record<Weather, { col: number; cover: number }> = {
  clear: { col: 0xf4f8ff, cover: 0.18 }, haze: { col: 0xf0ece0, cover: 0.26 }, storm: { col: 0xb8c0cc, cover: 0.46 },
  spores: { col: 0xd8c8ff, cover: 0.3 }, ash: { col: 0x8a8480, cover: 0.38 }, snow: { col: 0xffffff, cover: 0.4 },
};

/** Ground tiles: TILE texels square, TEX world units a texel; city ground at CITY_TEX. */
const TILE = 128, TEX = 2, CITY_TEX = 4;
const CL = 128, CTEX = 48;
/** The low cloud deck (between the ground and the ships) and the high thin one above them. */
export const CLOUD_LOW = -250, CLOUD_HIGH = 300;
/** Haze starts this far behind the target plane and is total at FOG_END. */
const FOG_START = 1400, FOG_END = 9000;
const FAR = 40000;
const INV_CELL = 1 / CELL, INV_TEX = 1 / TEX, INV_CITY_TEX = 1 / CITY_TEX, INV_CTEX = 1 / CTEX;
/** Added to texture coordinates so integer truncation floors them (a multiple of every tile's period). */
const OFF = 3145728;
/** What the ground pass may cost a frame (ms; the plan budgets about 2 on a mid phone). */
const BUDGET_MS = 2;
const ray = { ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: 0 };
/** A ship's shadow is offset at most this much per unit of height (see shadow). */
const SHADOW_SLOPE = 0.34;

/** The cell under a world point, mirroring past the bounds so the ground runs on to the horizon. */
function cellOf(x: number, y: number): number {
  const N = CELLS, P = N * 2;
  let u = Math.floor(x * INV_CELL) % P, v = Math.floor(y * INV_CELL) % P;
  if (u < 0) u += P;
  if (v < 0) v += P;
  if (u >= N) u = P - 1 - u;
  if (v >= N) v = P - 1 - v;
  return v * N + u;
}

export class TerrainRenderer {
  /** Lit tiles per cell key (band * 4 + tone class, 3 being city ground), TILE x TILE colours. */
  private readonly tiles: Uint32Array[] = [];
  /** Per cell: its band (high bits) and tile (low two): see the constructor. */
  private readonly cells: Uint8Array;
  /** Each band's cliff colour, sunlit and shaded. */
  private readonly wallLit: number[] = [];
  private readonly wallDark: number[] = [];
  private readonly cloud: Uint8Array;
  private readonly cloudCol: number;
  private readonly cloudDark: number;
  private readonly cloudCut: number;
  readonly haze: number;
  private readonly zenith: number;
  private readonly sunDir: [number, number, number];
  private readonly sea: boolean;
  /** Last frame's rays: the first pixel's, and the steps across and down (shadows rebuild ground points from them). */
  private readonly rays = new Float64Array(18);
  /** Colour by 2x2 blocks (a slow device: see draw), and the pass's running cost. */
  coarse = false;
  private avg = 0;
  /** Milliseconds the last frame's ground and sky took (the gallery's frame-time run reads them). */
  ms = 0;
  skyMs = 0;

  constructor(readonly surface: Surface, sunTravel: [number, number, number], light = 1) {
    const def = surface.def;
    const pal = GROUND[def.kind] ?? GROUND.rock!;
    const glow = GLOWS[def.kind] ?? [];
    const woods = WOODS[def.kind] ?? [];
    this.sea = def.sea;
    const L = sunTravel, ll = Math.hypot(L[0], L[1], L[2]) || 1;
    const lx = L[0] / ll, ly = L[1] / ll, lz = L[2] / ll;
    this.sunDir = [-lx, -ly, -lz];
    const top = Math.max(0.55, Math.min(1.05, -lz * 1.15)) * light;
    const n = new Noise2D(def.seed + 77);
    const P = TILE / 16;
    for (let b = 0; b < BANDS; b++) {
      const base = hex(pal[b]);
      const unlit = glow.includes(b), wood = woods.includes(b), water = this.sea && b === 0;
      for (let tc = 0; tc < 3; tc++) {
        const t = new Uint32Array(TILE * TILE);
        const tone = [0.92, 1, 1.07][tc];
        for (let v = 0; v < TILE; v++)
          for (let u = 0; u < TILE; u++) {
            const f = n.fbmPeriodic(u / 16 + b * 3.1, v / 16 + tc * 1.7, 4, P, P) * 0.5 + 0.5;
            // Flat light bands (no dithering on the lighting): a few shades of the ground colour.
            const q = f < 0.36 ? 0.86 : f < 0.5 ? 0.95 : f < 0.66 ? 1.0 : 1.07;
            // (Glowing bands: their own light, the noise's facets, and a scatter of bright glints.)
            let c = unlit ? shade(base, ((u * 7 + v * 13) % 89 === 0 ? 1.35 : q * 0.94) * (0.97 + tc * 0.03)) : shade(base, q * tone * top);
            if (water) {
              // Long swell lines and the odd glint.
              // (Whole waves across the tile both ways, so the swell tiles without a seam.)
              const s = Math.sin(((u * 10 + v * 4) / TILE) * Math.PI * 2 + f * 6);
              c = shade(base, (s > 0.92 ? 1.18 : s < -0.6 ? 0.9 : 1) * top);
              if (((u * 7 + v * 13) % 211) === 0) c = shade(base, 1.4);
            } else if (wood) {
              // Woods: dark crowns in clumps, a lit edge on the sun's side.
              const g = n.fbmPeriodic(u / 8 + 40, v / 8 - 8, 2, TILE / 8, TILE / 8) * 0.5 + 0.5;
              if (g > 0.6) c = shade(base, (g > 0.68 ? 0.66 : 0.78) * top);
            }
            t[v * TILE + u] = c;
          }
        this.tiles.push(t);
      }
      // (Slot 3 of each band's four is city ground: filled in below.)
      this.tiles.push(this.tiles[0]);
      this.wallLit.push(unlit ? shade(base, 0.8) : shade(base, 0.72 * light));
      this.wallDark.push(unlit ? shade(base, 0.6) : shade(base, 0.5 * light));
    }
    const city = this.cityTile(top);
    for (let b = 0; b < BANDS; b++) this.tiles[b * 4 + 3] = city;
    // One byte a cell (the pass is bound by memory, not arithmetic): the band in the high bits, and
    // which of its tiles in the low two (three tones of ground; 3 is city ground).
    const N = CELLS;
    this.cells = new Uint8Array(N * N);
    for (let i = 0; i < N * N; i++) {
      const raw = surface.band[i], b = raw & 0x7f, tone = surface.tone[i];
      this.cells[i] = (b << 2) | (raw & Surface.PAVED ? 3 : tone < 100 ? 0 : tone > 156 ? 2 : 1);
    }
    // Clouds: a tiling noise mask, thresholded by the weather's cover.
    const w = WEATHER[def.weather];
    this.cloud = new Uint8Array(CL * CL);
    const cn = new Noise2D(def.seed + 91);
    for (let v = 0; v < CL; v++)
      for (let u = 0; u < CL; u++) this.cloud[v * CL + u] = Math.round((cn.fbmPeriodic(u / 32, v / 32, 4, 4, 4) * 0.5 + 0.5) * 255);
    const sorted = Uint8Array.from(this.cloud).sort();
    this.cloudCut = sorted[Math.floor((1 - w.cover) * (sorted.length - 1))];
    this.cloudCol = shade(hex(w.col), Math.min(1.08, top + 0.05));
    this.cloudDark = shade(hex(w.col), 0.8 * top);
    const atmo = def.atmo >= 0 ? hex(def.atmo) : hex(0x101018);
    this.haze = mix(atmo, hex(0xffffff), 0.3);
    this.zenith = shade(atmo, 0.6);
  }

  /** City ground: blocks of roofs between dark streets, a lamp at every crossing (lit, so it reads from high up). */
  private cityTile(top: number): Uint32Array {
    const t = new Uint32Array(TILE * TILE);
    const street = hex(0x3a3a44), lamp = hex(0xffe8a0), roofs = [0x8a8a90, 0x9c968c, 0x76808a, 0xa8a49c, 0x6e8a6a].map((c) => shade(hex(c), top));
    for (let v = 0; v < TILE; v++)
      for (let u = 0; u < TILE; u++) {
        const su = u % 8 === 0, sv = v % 8 === 0;
        let c: number;
        if (su && sv) c = lamp;
        else if (su || sv) c = street;
        else {
          const blk = (((u >> 3) * 7 + (v >> 3) * 11) ^ ((u >> 4) * 3)) % 5;
          const edge = u % 8 === 7 || v % 8 === 7;
          c = edge ? shade(roofs[blk], 0.74) : roofs[blk];
          // Roof clutter: vents and the odd lit skylight.
          if (((u * 5 + v * 3) & 15) === 0) c = shade(c, 1.15);
          if (((u * 13 + v * 29) % 61) === 0) c = lamp;
        }
        t[v * TILE + u] = c;
      }
    return t;
  }

  /**
   * The ground and the low cloud deck, wherever they are nearer than what is already drawn (the
   * stacks go first and write depth). Writes depth (ids stay 0), so the outline pass and the depth
   * of field treat the ground as the world.
   *
   * Which band (or cliff) a ray meets is found once per 2x2 block of pixels, at its middle: that is
   * the costly part, at most five plane tests. Each pixel then meets that band's plane along its own
   * ray, so the ground's texels stay sharp; only band edges step by two pixels. On a device too slow
   * for that (the pass running past its budget), `coarse` colours each block once.
   */
  draw(fb: FrameBuffer, cam: Camera, time: number): void {
    const t0 = performance.now();
    const W = fb.width, H = fb.height;
    const color = fb.color, depth = fb.depth, ids = fb.ids;
    const cells = this.cells, tiles = this.tiles;
    const N = CELLS, S = SURFACE_SPAN, TM = TILE - 1;
    const hz = this.haze, hr = hz & 255, hg = (hz >> 8) & 255, hb = (hz >> 16) & 255;
    const invFog = 1 / (FOG_END - FOG_START);
    const sea = this.sea, coarse = this.coarse;
    const wave = Math.floor(time * 4) & TM;
    const cloud = this.cloud, cut = this.cloudCut, cloudCol = this.cloudCol, cloudDark = this.cloudDark;
    const windU = time * 14, windV = time * 6;
    // Low cloud thins out as the view looks straight down, so the ground stays readable from on top.
    const lowCover = 1 - Math.max(0, Math.sin(cam.pitch)) * 0.55;
    const sx = -this.sunDir[0], sy = -this.sunDir[1];
    const Z = BAND_Z, TOPB = BANDS - 1;
    const r = this.rays;
    cam.rayAt(0.5, 0.5, ray);
    r[0] = ray.ox; r[1] = ray.oy; r[2] = ray.oz; r[3] = ray.dx; r[4] = ray.dy; r[5] = ray.dz;
    cam.rayAt(1.5, 0.5, ray);
    r[6] = ray.ox - r[0]; r[7] = ray.oy - r[1]; r[8] = ray.oz - r[2]; r[9] = ray.dx - r[3]; r[10] = ray.dy - r[4]; r[11] = ray.dz - r[5];
    cam.rayAt(0.5, 1.5, ray);
    r[12] = ray.ox - r[0]; r[13] = ray.oy - r[1]; r[14] = ray.oz - r[2]; r[15] = ray.dx - r[3]; r[16] = ray.dy - r[4]; r[17] = ray.dz - r[5];
    const [ox0, oy0, oz0, dx0, dy0, dz0, oxu, oyu, ozu, dxu, dyu, dzu, oxv, oyv, ozv, dxv, dyv, dzv] = r;
    const nearW = cam.nearW, k = cam.k;
    for (let by = 0; by < H; by += 2) {
      const y1 = by + 1 < H;
      for (let bx = 0; bx < W; bx += 2) {
        const i0 = by * W + bx, x1 = bx + 1 < W;
        // Sprites cover the whole block (nothing of the ground rises to the flight plane).
        if (ids[i0] !== 0 && (!x1 || ids[i0 + 1] !== 0) && (!y1 || ids[i0 + W] !== 0) && (!x1 || !y1 || ids[i0 + W + 1] !== 0)) continue;
        // The block's middle ray: which band, or which cliff, does it meet?
        const cpx = bx + 0.5, cpy = by + 0.5;
        const cdz = dz0 + dzu * cpx + dzv * cpy;
        if (cdz >= -1e-6) continue;
        const cox = ox0 + oxu * cpx + oxv * cpy, coy = oy0 + oyu * cpx + oyv * cpy, coz = oz0 + ozu * cpx + ozv * cpy;
        const cdx = dx0 + dxu * cpx + dxv * cpy, cdy = dy0 + dyu * cpx + dyv * cpy;
        const cinv = 1 / cdz;
        let band = -1, bt = 0, wall = -1, hitC = 0;
        let qx = 0, qy = 0, qt = 0;
        for (let b = TOPB; b >= 0; b--) {
          const tb = (Z[b] - coz) * cinv;
          if (1 + k * tb <= nearW) continue;
          const x = cox + cdx * tb, y = coy + cdy * tb;
          const c = x >= 0 && y >= 0 && x < S && y < S ? ((y * INV_CELL) | 0) * N + ((x * INV_CELL) | 0) : cellOf(x, y);
          if (b === 0 || (cells[c] >> 2) >= b) {
            band = b; bt = tb; hitC = c;
            // Coming down past band b+1's plane: struck a higher band's cliff on the way?
            if (qt !== 0) {
              const mx = (qx + x) * 0.5, my = (qy + y) * 0.5;
              const mc = mx >= 0 && my >= 0 && mx < S && my < S ? ((my * INV_CELL) | 0) * N + ((mx * INV_CELL) | 0) : cellOf(mx, my);
              if ((cells[mc] >> 2) > b) { wall = b + 1; bt = (qt + tb) * 0.5; }
            }
            break;
          }
          qx = x; qy = y; qt = tb;
        }
        if (band < 0 || bt > FAR) continue;
        const wallCol = wall >= 0 ? (cdx * sx + cdy * sy > 0 ? this.wallLit[wall] : this.wallDark[wall]) : 0;
        const plane = Z[band];
        // The low cloud deck over this block: its density once (the dither still goes pixel by pixel).
        let cd = 0, ctB = 0;
        const ct0 = (CLOUD_LOW - coz) * cinv;
        if (ct0 > 0 && ct0 < bt && 1 + k * ct0 > nearW) {
          const cxw = cox + cdx * ct0 + windU + OFF, cyw = coy + cdy * ct0 + windV + OFF;
          cd = cloud[((((cyw * INV_CTEX) | 0) & (CL - 1)) * CL) + (((cxw * INV_CTEX) | 0) & (CL - 1))] * lowCover - cut;
          ctB = ct0;
        }
        // A slow device: one colour for the block, from its middle ray.
        let blockCol = wallCol;
        if (coarse && wall < 0) blockCol = this.texel(hitC, cox + cdx * bt, coy + cdy * bt, band, wave);
        for (let q = 0; q < 4; q++) {
          const px = bx + (q & 1), py = by + (q >> 1);
          if (px >= W || py >= H) continue;
          const i = py * W + px;
          if (ids[i] !== 0) continue;
          if (cd > 0 && BAYER4[((py & 3) << 2) | (px & 3)] < cd / 40) {
            if (ctB < depth[i]) { color[i] = cd > 22 ? cloudCol : cloudDark; depth[i] = ctB; }
            continue;
          }
          let t = bt, col = blockCol;
          if (wall < 0 && !coarse) {
            const dz = dz0 + dzu * px + dzv * py;
            if (dz >= -1e-6) continue;
            const oz = oz0 + ozu * px + ozv * py;
            t = (plane - oz) / dz;
            const hx = ox0 + oxu * px + oxv * py + (dx0 + dxu * px + dxv * py) * t;
            const hy = oy0 + oyu * px + oyv * py + (dy0 + dyu * px + dyv * py) * t;
            const c = hx >= 0 && hy >= 0 && hx < S && hy < S ? ((hy * INV_CELL) | 0) * N + ((hx * INV_CELL) | 0) : cellOf(hx, hy);
            let kk = cells[c];
            // (A pixel just past the block's band edge takes the band's own ground.)
            if ((kk >> 2) !== band) kk = (band << 2) | 1;
            const ux = hx + OFF, uy = hy + OFF;
            if ((kk & 3) === 3) col = tiles[kk][((((uy * INV_CITY_TEX) | 0) & TM) << 7) | (((ux * INV_CITY_TEX) | 0) & TM)];
            else {
              let u = (ux * INV_TEX) | 0;
              if (sea && band === 0) u += wave;
              col = tiles[kk][((((uy * INV_TEX) | 0) & TM) << 7) | (u & TM)];
            }
          }
          if (t >= depth[i]) continue;
          // Haze by depth, toward the sky's horizon colour.
          const f = (t - FOG_START) * invFog;
          if (f > 0) {
            const a = f >= 1 ? 1 : ((f * 8) | 0) / 8;
            const cr = col & 255, cg = (col >> 8) & 255, cb = (col >> 16) & 255;
            col = (0xff000000 | (((cb + (hb - cb) * a) | 0) << 16) | (((cg + (hg - cg) * a) | 0) << 8) | ((cr + (hr - cr) * a) | 0)) >>> 0;
          }
          color[i] = col;
          depth[i] = t;
        }
      }
    }
    this.ms = performance.now() - t0;
    // Adapt: past the budget for a while, colour by blocks; well under it again, go back.
    this.avg += (this.ms - this.avg) * 0.05;
    if (!this.coarse && this.avg > BUDGET_MS * 1.25) { this.coarse = true; this.avg = BUDGET_MS * 0.6; }
    else if (this.coarse && this.avg < BUDGET_MS * 0.3) { this.coarse = false; this.avg = BUDGET_MS; }
  }

  /** A ground texel's colour at a world point on a band (the coarse path's one look per block). */
  private texel(c: number, hx: number, hy: number, band: number, wave: number): number {
    let kk = this.cells[c];
    if ((kk >> 2) !== band) kk = (band << 2) | 1;
    const ux = hx + OFF, uy = hy + OFF, TM = TILE - 1;
    if ((kk & 3) === 3) return this.tiles[kk][((((uy * INV_CITY_TEX) | 0) & TM) << 7) | (((ux * INV_CITY_TEX) | 0) & TM)];
    let u = (ux * INV_TEX) | 0;
    if (this.sea && band === 0) u += wave;
    return this.tiles[kk][((((uy * INV_TEX) | 0) & TM) << 7) | (u & TM)];
  }

  /**
   * A ship's shadow on the ground (what reads her height from above): a dark disc where the light,
   * travelling down past her, meets the band under her. Drawn only on that band's ground (each
   * pixel's point is rebuilt from its depth along last frame's rays).
   */
  shadow(fb: FrameBuffer, cam: Camera, x: number, y: number, z: number, r: number): void {
    const s = this.sunDir;
    if (s[2] <= 0.05) return;
    // The shadow falls along the sun's bearing, but steeper than the sun itself: the ground lies 400
    // to 560 below the flight plane, and a true low-sun shadow would land off the screen. Its offset
    // is held to a third of the height, enough to read how high she is without losing it.
    let kx = s[0] / s[2], ky = s[1] / s[2];
    const kl = Math.hypot(kx, ky);
    if (kl > SHADOW_SLOPE) { kx *= SHADOW_SLOPE / kl; ky *= SHADOW_SLOPE / kl; }
    let gz = BAND_Z[this.cells[cellOf(x, y)] >> 2];
    // (Once more from where it lands: the ground there may be another band.)
    gz = BAND_Z[this.cells[cellOf(x - kx * (z - gz), y - ky * (z - gz))] >> 2];
    this.decal(fb, cam, x - kx * (z - gz), y - ky * (z - gz), gz, r, -1, 0);
  }

  /**
   * A bug's kill splat (bugs.ts): a ragged blot of ichor on the ground where it fell, fading as it
   * dries (`fade` 1 fresh to 0 gone). Straight down from where it died: it is wet, not a shadow.
   */
  splat(fb: FrameBuffer, cam: Camera, x: number, y: number, r: number, fade: number, seed: number): void {
    if (fade <= 0) return;
    this.decal(fb, cam, x, y, BAND_Z[this.cells[cellOf(x, y)] >> 2], r, Math.min(1, fade), seed);
  }

  /**
   * Darken the ground of one band within `r` of (sx, sy): a shadow (`fade` < 0), or a splat's dark green
   * ichor at that strength with a ragged rim from `seed`. Each pixel's ground point is rebuilt from its
   * depth along last frame's rays, so only that band's ground (not a cliff face, not a ship) is touched.
   */
  private decal(fb: FrameBuffer, cam: Camera, sx: number, sy: number, gz: number, r: number, fade: number, seed: number): void {
    const dx = sx - cam.tx, dy = sy - cam.ty, dz = gz - cam.tz;
    const zc = dx * cam.fx + dy * cam.fy + dz * cam.fz;
    const w = 1 + cam.k * zc;
    if (w < cam.nearW) return;
    const scr = cam.zoom / w;
    const cx = cam.cx + (dx * cam.rx + dy * cam.ry + dz * cam.rz) * scr, cy = cam.cy - (dx * cam.ux + dy * cam.uy + dz * cam.uz) * scr;
    const R = r * scr * 1.6 + 2;
    const W = fb.width, H = fb.height;
    const x0 = Math.max(0, Math.floor(cx - R)), x1 = Math.min(W - 1, Math.ceil(cx + R));
    const y0 = Math.max(0, Math.floor(cy - R)), y1 = Math.min(H - 1, Math.ceil(cy + R));
    const r2 = r * r, color = fb.color, depth = fb.depth, ids = fb.ids;
    const [ox0, oy0, oz0, dx0, dy0, dz0, oxu, oyu, ozu, dxu, dyu, dzu, oxv, oyv, ozv, dxv, dyv, dzv] = this.rays;
    const wet = fade >= 0, k = wet ? 1 - 0.6 * fade : 0;
    for (let py = y0; py <= y1; py++)
      for (let px = x0; px <= x1; px++) {
        const i = py * W + px, t = depth[i];
        if (ids[i] !== 0 || t === Infinity) continue;
        // This pixel's own ray meets the shadow's plane at tg; the ground drawn here is that plane if its depth agrees.
        const dz = dz0 + dzu * px + dzv * py;
        if (dz >= -1e-9) continue;
        const tg = (gz - (oz0 + ozu * px + ozv * py)) / dz;
        if (Math.abs(t - tg) > 1 + tg * 1e-3) continue;
        const ex = ox0 + oxu * px + oxv * py + (dx0 + dxu * px + dxv * py) * tg - sx;
        const ey = oy0 + oyu * px + oyv * py + (dy0 + dyu * px + dyv * py) * tg - sy;
        const e2 = ex * ex + ey * ey;
        if (!wet) {
          if (e2 > r2) continue;
          const c = color[i];
          color[i] = (0xff000000 | ((((c >> 16) & 255) * 0.55) << 16) | ((((c >> 8) & 255) * 0.55) << 8) | ((c & 255) * 0.58)) >>> 0;
          continue;
        }
        // A splat's rim: lobes round it from the seed, so no two blots are the same disc.
        const a = Math.atan2(ey, ex), rim = r * (0.72 + 0.2 * Math.sin(a * 3 + seed) + 0.12 * Math.sin(a * 7 + seed * 1.7));
        if (e2 > rim * rim) continue;
        const c = color[i];
        // (Packed ABGR: blue, green, red from the top byte down.) Darkened, with a little green brought up.
        const g = Math.min(255, ((c >> 8) & 255) * k + 40 * fade);
        color[i] = (0xff000000 | ((((c >> 16) & 255) * k * 0.7) << 16) | (g << 8) | ((c & 255) * k * 0.6)) >>> 0;
      }
  }

  /** The sky where nothing was drawn (a gradient of the atmosphere with the sun in it), then the high thin cloud. */
  drawSky(fb: FrameBuffer, cam: Camera, time: number): void {
    const t0 = performance.now();
    const W = fb.width, H = fb.height, color = fb.color, depth = fb.depth;
    const hz = this.haze, zen = this.zenith, s = this.sunDir;
    const sunCore = hex(0xfffbe8), sunGlow = mix(hz, hex(0xfff4d0), 0.6);
    const steps: number[] = [];
    for (let k = 0; k <= 6; k++) steps.push(mix(hz, zen, k / 6));
    const cloud = this.cloud, cut = this.cloudCut + 30, cloudCol = this.cloudCol;
    const windU = time * 22, windV = time * 9;
    const fade = (1 - Math.max(0, Math.sin(cam.pitch)) * 0.9) * 0.6;
    const k = cam.k, nearW = cam.nearW;
    cam.rayAt(0.5, 0.5, ray);
    const ox0 = ray.ox, oy0 = ray.oy, oz0 = ray.oz, dx0 = ray.dx, dy0 = ray.dy, dz0 = ray.dz;
    cam.rayAt(1.5, 0.5, ray);
    const oxu = ray.ox - ox0, oyu = ray.oy - oy0, ozu = ray.oz - oz0, dxu = ray.dx - dx0, dyu = ray.dy - dy0, dzu = ray.dz - dz0;
    cam.rayAt(0.5, 1.5, ray);
    const oxv = ray.ox - ox0, oyv = ray.oy - oy0, ozv = ray.oz - oz0, dxv = ray.dx - dx0, dyv = ray.dy - dy0, dzv = ray.dz - dz0;
    for (let py = 0; py < H; py++) {
      const brow = (py & 3) << 2;
      let ox = ox0 + oxv * py, oy = oy0 + oyv * py, oz = oz0 + ozv * py;
      let dx = dx0 + dxv * py, dy = dy0 + dyv * py, dz = dz0 + dzv * py;
      for (let px = 0; px < W; px++, ox += oxu, oy += oyu, oz += ozu, dx += dxu, dy += dyu, dz += dzu) {
        const i = py * W + px;
        const open = depth[i] === Infinity;
        // Rays that go down meet the ground first: there is no sky, and no high cloud, there.
        if (!open && dz <= 1e-6) continue;
        if (open) {
          const l = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
          const uz = dz * l;
          const e = uz <= 0 ? 0 : uz * 1.6 >= 1 ? 6 : ((uz * 1.6 * 6 + 0.5) | 0);
          let c = steps[e];
          const sd = (dx * s[0] + dy * s[1] + dz * s[2]) * l;
          if (sd > 0.9994) c = sunCore;
          else if (sd > 0.997) c = sunGlow;
          color[i] = c;
        }
        // The high deck, above the ships.
        if (dz <= 1e-6) continue;
        const ct = (CLOUD_HIGH - oz) / dz;
        if (!(ct > 0) || 1 + k * ct <= nearW || (!open && ct >= depth[i])) continue;
        const cx = ox + dx * ct, cy = oy + dy * ct;
        const d = cloud[((Math.floor((cy + windV) / (CTEX * 2)) & (CL - 1)) * CL) + (Math.floor((cx + windU) / (CTEX * 2)) & (CL - 1))];
        if (d > cut && BAYER4[brow | (px & 3)] < ((d - cut) / 60) * fade) color[i] = mix(color[i], cloudCol, 0.7);
      }
    }
    this.skyMs = performance.now() - t0;
  }
}

/**
 * Into a planet's air and out of it: the view whites out to the haze as the party dives (descent
 * phase 2) or climbs (-1), and the new place comes up out of it in the phase after.
 */
export function drawDescentHaze(fb: FrameBuffer, d: { phase: number; t: number; dur: number }, sd: SurfaceDef | null): void {
  const k = Math.min(1, d.t / Math.max(0.01, d.dur));
  const f = d.phase === 2 || d.phase === -1 ? Math.max(0, Math.min(1, (k - 0.4) / 0.38)) : Math.max(0, 1 - k * 1.7);
  if (f <= 0) return;
  const haze = mix(hex(sd && sd.atmo >= 0 ? sd.atmo : 0xb8c0cc), hex(0xffffff), 0.5);
  const W = fb.width, color = fb.color;
  for (let y = 0; y < fb.height; y++)
    for (let x = 0; x < W; x++) if (BAYER4[((y & 3) << 2) | (x & 3)] < f * 1.05) color[y * W + x] = haze;
}

/**
 * The surface's chart (the minimap and the sector map): the bands in their colours, the sea, and
 * the cities as bright squares. Everything that moves is drawn over it by the caller.
 */
export function buildSurfaceImage(surface: Surface, size: number): Uint32Array {
  const img = new Uint32Array(size * size);
  const def = surface.def;
  const pal = (GROUND[def.kind] ?? GROUND.rock!).map((c) => hex(c));
  const step = CELLS / size;
  for (let py = 0; py < size; py++)
    for (let px = 0; px < size; px++) {
      const u = Math.floor((px + 0.5) * step), v = Math.floor((size - 1 - py + 0.5) * step);
      const raw = surface.band[v * CELLS + u], b = raw & 0x7f;
      let c = shade(pal[b], 0.55 + b * 0.09);
      if (raw & Surface.PAVED) c = hex(0xb8b4a8);
      img[py * size + px] = c;
    }
  const mm = size / def.span;
  for (const c of def.cities) {
    const cx = Math.round(c.x * mm), cy = Math.round(size - c.y * mm);
    for (let y = cy - 1; y <= cy + 1; y++)
      for (let x = cx - 1; x <= cx + 1; x++) if (x >= 0 && y >= 0 && x < size && y < size) img[y * size + x] = hex(c.main ? 0xffe070 : 0xfff4d0);
  }
  return img;
}
