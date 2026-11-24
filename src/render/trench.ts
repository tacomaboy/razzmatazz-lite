/**
 * The Seam on the Spindle's hull (game/trench.ts, docs/trench-plan.md), drawn in place of a planet's
 * terrain: the hull's plated top HULL_Z above the flight plane, the cut down it (two walls and a floor far
 * below, opening into the Bellows' round well), the barriers and girders across it, the Bellows' column
 * with its shutter, and the ward over everything.
 *
 * Every pixel's camera ray is cast against that shape analytically (a plane, a box and a disc: no march):
 * down onto the top, or into the cut and on until it meets a wall or the floor. A camera down in the slot
 * (the chase and cockpit views) starts inside the cut and sees the walls rise past it. The barriers and the
 * Bellows are drawn after, each over its own patch of screen, depth-tested against what is there. Hull in
 * front of a ship (the isometric view looks across the Seam) is drawn every other pixel, so she shows.
 */
import type { Camera } from './camera';
import type { FrameBuffer } from './framebuffer';
import { hex, mix, shade } from './color';
import { BAYER4 } from '../core/math';
import { drawBeam, projectPoint } from './particles';
import { worldBeat } from './worldBeat';
import {
  FLOOR_Z, GIRDER_BEAM, GIRDER_SLOT, HULL_Z, TRENCH_HW, TRENCH_X, TRENCH_Y0, TRENCH_YB, TR_LOST, TR_WON, VENT_R, WELL_R, WELL_Y,
  WON_T, type Trench, inCut,
} from '../game/trench';
import type { Surface } from '../world/surface';

const ray = { ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: 0 };
const proj = { sx: 0, sy: 0, zc: 0, scale: 0 };
/** Tiles: the top (TT texels at TOP_TEX units), the walls (u along them, v up them) and the floor. */
const TT = 128, TOP_TEX = 2;
const WU = 64, WV = 160, WALL_TEX = 4;
const FT = 64, FLOOR_TEX = 4;
const OFF = 1 << 21;
/** The Bellows' column stands this far above the hull's top; the ward hangs at WARD_Z. */
const VENT_TOP = HULL_Z + 70, WARD_Z = 640;
const XL = TRENCH_X - TRENCH_HW, XR = TRENCH_X + TRENCH_HW;
/** Where the hit was: nothing, the top, the floor, a Seam wall (west / east / the closed end), the well's wall. */
/** Colours the passes use per pixel (worked out once). */
const RIM_Y = hex(0xc8a030), RIM_K = hex(0x2a2a30), DUCT_HOT = hex(0xffd890), DUCT = hex(0xff9a3a), DUCT_D = hex(0x8a4a20), SLAT = hex(0x6a6a76), GLINT = hex(0xffffff);
const S_NONE = 0, S_TOP = 1, S_FLOOR = 2, S_WALL_W = 3, S_WALL_E = 4, S_WALL_S = 5, S_WELL = 6;

/** The exit of a ray (from x, y, along dx, dy, beyond t0) from the cut; and which wall it leaves by. */
const exitOut = { t: 0, side: 0 };
function exitCut(ox: number, oy: number, dx: number, dy: number, t0: number): void {
  let t = t0, side = S_WALL_S;
  for (let pass = 0; pass < 3; pass++) {
    const x = ox + dx * t, y = oy + dy * t;
    let best = -Infinity, bs = side;
    // The Seam's box (run up to the well's middle).
    if (x >= XL - 0.01 && x <= XR + 0.01 && y >= TRENCH_Y0 - 0.01 && y <= WELL_Y) {
      let te = Infinity, s = 0;
      if (dx > 1e-9) { const q = (XR - ox) / dx; if (q < te) { te = q; s = S_WALL_E; } }
      else if (dx < -1e-9) { const q = (XL - ox) / dx; if (q < te) { te = q; s = S_WALL_W; } }
      if (dy < -1e-9) { const q = (TRENCH_Y0 - oy) / dy; if (q < te) { te = q; s = S_WALL_S; } }
      else if (dy > 1e-9) { const q = (WELL_Y - oy) / dy; if (q < te) { te = q; s = S_WELL; } }
      if (te > best) { best = te; bs = s; }
    }
    // The well.
    const ex = x - TRENCH_X, ey = y - WELL_Y;
    if (ex * ex + ey * ey <= WELL_R * WELL_R + 1) {
      const px = ox - TRENCH_X, py = oy - WELL_Y;
      const a = dx * dx + dy * dy, b = 2 * (px * dx + py * dy), c = px * px + py * py - WELL_R * WELL_R;
      const disc = b * b - 4 * a * c;
      if (disc >= 0 && a > 1e-12) {
        const q = (-b + Math.sqrt(disc)) / (2 * a);
        if (q > best) { best = q; bs = S_WELL; }
      }
    }
    if (best <= t + 1e-6) { exitOut.t = Math.max(t, best); exitOut.side = bs; return; }
    t = best + 1e-4;
    side = bs;
    // Out of one, still in the other? Go on; else this is the way out.
    const nx = ox + dx * t, ny = oy + dy * t;
    if (!inCut(nx, ny)) { exitOut.t = best; exitOut.side = bs; return; }
  }
  exitOut.t = t; exitOut.side = side;
}

/** Ray against an axis-aligned box: the entry depth (beyond t0) and its face (0 x, 1 y, 2 z), or NaN. */
const boxOut = { t: 0, face: 0, sgn: 0 };
function hitBox(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, t0: number): boolean {
  let tn = -Infinity, tf = Infinity, face = 0, sgn = 0;
  if (Math.abs(dx) < 1e-12) { if (ox < x0 || ox > x1) return false; }
  else { let a = (x0 - ox) / dx, b = (x1 - ox) / dx, s = -1; if (a > b) { const q = a; a = b; b = q; s = 1; } if (a > tn) { tn = a; face = 0; sgn = s; } if (b < tf) tf = b; }
  if (Math.abs(dy) < 1e-12) { if (oy < y0 || oy > y1) return false; }
  else { let a = (y0 - oy) / dy, b = (y1 - oy) / dy, s = -1; if (a > b) { const q = a; a = b; b = q; s = 1; } if (a > tn) { tn = a; face = 1; sgn = s; } if (b < tf) tf = b; }
  if (Math.abs(dz) < 1e-12) { if (oz < z0 || oz > z1) return false; }
  else { let a = (z0 - oz) / dz, b = (z1 - oz) / dz, s = -1; if (a > b) { const q = a; a = b; b = q; s = 1; } if (a > tn) { tn = a; face = 2; sgn = s; } if (b < tf) tf = b; }
  if (tn > tf || tf < t0) return false;
  boxOut.t = Math.max(tn, t0); boxOut.face = face; boxOut.sgn = sgn;
  return true;
}

/**
 * Cast one ray at the hull: down onto its top (or, `cutaway`, on past it into the Seam where the top hides
 * the flight plane), or from inside the cut on to a wall or the floor. The surface met (S_NONE: open space),
 * and its depth in castOut.t.
 */
const castOut = { t: 0 };
function cast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, tNear: number, cutaway: boolean): number {
  let t = tNear, surf = S_NONE;
  const sx = ox + dx * t, sy = oy + dy * t, sz = oz + dz * t;
  if (sz > HULL_Z) {
    if (dz >= -1e-9) return S_NONE; // looking up into space
    t = (HULL_Z - oz) / dz;
    if (!inCut(ox + dx * t, oy + dy * t)) {
      surf = S_TOP;
      // Looking down (top-down, isometric): where the near rim hides the flight plane it is cut away (every
      // other pixel: the caller asks), and the ray goes on into the Seam from the plane, so ships and barriers show.
      if (cutaway) {
        const tp = -oz / dz;
        if (inCut(ox + dx * tp, oy + dy * tp)) { t = tp; surf = S_NONE; }
      }
      if (surf === S_TOP) { castOut.t = t; return S_TOP; }
    }
  } else if (!inCut(sx, sy)) {
    // The eye is inside the hull (a chase camera swung out past a wall): look on from where the ray comes into the cut.
    let found = false;
    for (let s = 1; s <= 24 && !found; s++) {
      const tt = t + s * 40;
      if (inCut(ox + dx * tt, oy + dy * tt)) { t = tt; found = true; }
    }
    if (!found) return S_NONE;
    const z = oz + dz * t;
    if (z > HULL_Z || z < FLOOR_Z) return S_NONE;
  }
  // In the cut: on to a wall, the floor, or out the top into space.
  exitCut(ox, oy, dx, dy, t);
  const te = exitOut.t;
  if (dz < -1e-9) {
    const tf = (FLOOR_Z - oz) / dz;
    if (tf < te) { castOut.t = tf; return S_FLOOR; }
  } else if (dz > 1e-9) {
    if ((HULL_Z - oz) / dz < te) return S_NONE;
  }
  castOut.t = te;
  return exitOut.side;
}

export class TrenchRenderer {
  private readonly top: Uint32Array;
  private readonly topLamp: Uint8Array;
  private readonly wall: Uint32Array;
  private readonly wallLamp: Uint8Array;
  /** The wall shaded: the west wall's, and the well's. */
  private readonly wallW: Uint32Array;
  private readonly wallR: Uint32Array;
  private readonly floor: Uint32Array;
  /** This frame's rays: the first pixel's, and the steps across and down (rays are linear in the pixel). */
  private readonly rb = new Float64Array(18);
  /** Set each frame by main.ts (the world's run: barriers, the shutter, the ward). */
  trench: Trench | null = null;
  coarse = false;
  ms = 0;
  skyMs = 0;
  readonly haze = hex(0x0c0c14);

  constructor(readonly surface: Surface, _sunTravel: [number, number, number], light = 1) {
    // The top: plates in a grid with seams, each its own tone, some with greebles (grilles, ribs, a hatch)
    // and a few with a lamp; the old builders' teal glyphs here and there.
    const top = new Uint32Array(TT * TT), lamp = new Uint8Array(TT * TT);
    const base = [0x5e5c66, 0x66646c, 0x56545e, 0x6c6a70, 0x605a5a].map((c) => shade(hex(c), light));
    const seam = shade(hex(0x26242c), light), rib = shade(hex(0x46444e), light), glyph = hex(0x58d8e0);
    const hash = (a: number, b: number): number => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return (h ^ (h >>> 16)) >>> 0; };
    for (let v = 0; v < TT; v++)
      for (let u = 0; u < TT; u++) {
        const pu = u >> 5, pv = v >> 4, lu = u & 31, lv = v & 15, h = hash(pu, pv);
        let c = base[h % base.length];
        if (lu === 0 || lv === 0) c = seam;
        else if (lu === 31 || lv === 15) c = shade(c, 0.82);
        else {
          const g = (h >> 4) % 7;
          if (g === 0 && lu > 4 && lu < 27 && lv > 3 && lv < 12 && (lu & 1) === 0) c = rib; // a grille
          else if (g === 1 && (lv === 7 || lv === 8)) c = shade(c, 0.75); // a pipe
          else if (g === 2 && lu > 10 && lu < 21 && lv > 4 && lv < 11) c = lu === 11 || lu === 20 || lv === 5 || lv === 10 ? seam : shade(c, 1.08); // a hatch
          else if (g === 3 && ((lu - 3) % 6 === 0) && lv > 2 && lv < 13 && lv % 2 === 0) c = glyph; // a glyph line
          if ((lu === 2 || lu === 29) && (lv === 2 || lv === 13)) c = shade(c, 0.7); // rivets
          if (((h >> 8) % 11) === 0 && lu === 16 && lv === 8) { lamp[v * TT + u] = 1; c = hex(0xffb050); }
        }
        top[v * TT + u] = c;
      }
    this.top = top; this.topLamp = lamp;
    // The walls: ledges up them, ribs along them, darker toward the floor; a strip of lamps along the flight plane.
    const wall = new Uint32Array(WU * WV), wl = new Uint8Array(WU * WV);
    const wb = shade(hex(0x5a5862), light), wr = shade(hex(0x3c3a44), light);
    const planeV = Math.round((0 - FLOOR_Z) / WALL_TEX);
    for (let v = 0; v < WV; v++)
      for (let u = 0; u < WU; u++) {
        const depth = v / WV; // 0 at the floor, 1 at the top
        let c = shade(wb, 0.38 + 0.62 * depth);
        if (u % 32 === 0 || u % 32 === 1) c = shade(wr, 0.4 + 0.6 * depth); // a rib
        if (v % 15 === 0) c = shade(wr, 0.5 + 0.5 * depth); // a ledge
        if (v % 15 === 1) c = shade(wb, 0.5 + 0.7 * depth);
        if (((u * 7 + v * 3) % 53) === 0) c = shade(c, 1.12);
        if (Math.abs(v - planeV) <= 1) { c = shade(wr, 0.8); if (u % 16 >= 6 && u % 16 <= 9 && v === planeV) { wl[v * WU + u] = 1; c = hex(0x58e8f0); } }
        if (v >= WV - 2) c = hex(0xc8a030); // the rim's hazard edge
        if (v >= WV - 2 && ((u >> 2) & 1)) c = hex(0x2a2a30);
        wall[v * WU + u] = c;
      }
    this.wall = wall; this.wallLamp = wl;
    this.wallW = wall.map((c) => shade(c, 0.72));
    this.wallR = wall.map((c) => shade(c, 0.86));
    // The floor: dark plates far below; the conduit down the middle is drawn live (it pulses toward the Bellows).
    const floor = new Uint32Array(FT * FT);
    for (let v = 0; v < FT; v++)
      for (let u = 0; u < FT; u++) {
        let c = shade(hex(0x2a2830), light);
        if (u % 16 === 0 || v % 16 === 0) c = hex(0x16141a);
        else if (((u ^ v) & 7) === 3) c = shade(c, 1.15);
        floor[v * FT + u] = shade(c, 0.7);
      }
    this.floor = floor;
  }

  /** The hull, the Seam and the well (writes depth; ids stay as they are, so ships keep their outlines). */
  draw(fb: FrameBuffer, cam: Camera, time: number): void {
    const t0 = performance.now();
    const W = fb.width, H = fb.height, color = fb.color, depth = fb.depth, ids = fb.ids;
    const tr = this.trench;
    const kick = worldBeat.kick;
    const lampLit = mix(hex(0xffb050), hex(0xffffff), kick * 0.7), teal = mix(hex(0x3ab8c8), hex(0xd8ffff), kick);
    const conduitPhase = time * 900;
    cam.rayAt(0.5, 0.5, ray);
    const ox0 = ray.ox, oy0 = ray.oy, oz0 = ray.oz, dx0 = ray.dx, dy0 = ray.dy, dz0 = ray.dz;
    cam.rayAt(1.5, 0.5, ray);
    const oxu = ray.ox - ox0, oyu = ray.oy - oy0, ozu = ray.oz - oz0, dxu = ray.dx - dx0, dyu = ray.dy - dy0, dzu = ray.dz - dz0;
    cam.rayAt(0.5, 1.5, ray);
    const oxv = ray.ox - ox0, oyv = ray.oy - oy0, ozv = ray.oz - oz0, dxv = ray.dx - dx0, dyv = ray.dy - dy0, dzv = ray.dz - dz0;
    const rb = this.rb;
    rb[0] = ox0; rb[1] = oy0; rb[2] = oz0; rb[3] = dx0; rb[4] = dy0; rb[5] = dz0; rb[6] = oxu; rb[7] = oyu; rb[8] = ozu; rb[9] = dxu; rb[10] = dyu; rb[11] = dzu;
    rb[12] = oxv; rb[13] = oyv; rb[14] = ozv; rb[15] = dxv; rb[16] = dyv; rb[17] = dzv;
    const k = cam.k, nearW = cam.nearW;
    // The nearest a ray may start (the near plane; far back in the flat views).
    const tNear = k > 0 ? (nearW - 1) / k + 1e-3 : -1e7;
    const top = this.top, topLamp = this.topLamp, wall = this.wall, wallW = this.wallW, wallR = this.wallR, wallLamp = this.wallLamp, floor = this.floor;
    const cutaway = cam.pitch > 0.4;
    // Which surface a ray meets is found once per 2x2 block, by its middle ray (the costly part); each pixel then
    // meets that surface along its own ray, so the metal's texels stay sharp and only edges step by two pixels.
    // (A pixel of the cut-away rim, or one whose own ray misses the block's surface, is cast in full.)
    for (let by = 0; by < H; by += 2) {
      for (let bx = 0; bx < W; bx += 2) {
        const cpx = bx + 0.5, cpy = by + 0.5;
        const bs = cast(ox0 + oxu * cpx + oxv * cpy, oy0 + oyu * cpx + oyv * cpy, oz0 + ozu * cpx + ozv * cpy,
          dx0 + dxu * cpx + dxv * cpy, dy0 + dyu * cpx + dyv * cpy, dz0 + dzu * cpx + dzv * cpy, tNear, false);
        if (bs === S_NONE) continue;
        for (let q = 0; q < 4; q++) {
        const px = bx + (q & 1), py = by + (q >> 1);
        if (px >= W || py >= H) continue;
        const i = py * W + px;
        const ox = ox0 + oxu * px + oxv * py, oy = oy0 + oyu * px + oyv * py, oz = oz0 + ozu * px + ozv * py;
        const dx = dx0 + dxu * px + dxv * py, dy = dy0 + dyu * px + dyv * py, dz = dz0 + dzu * px + dzv * py;
        let surf = bs, t = NaN;
        if (surf === S_TOP) { if (!(cutaway && (px + py) & 1)) t = (HULL_Z - oz) / dz; }
        else if (surf === S_FLOOR) t = (FLOOR_Z - oz) / dz;
        else if (surf === S_WALL_W) t = (XL - ox) / dx;
        else if (surf === S_WALL_E) t = (XR - ox) / dx;
        else if (surf === S_WALL_S) t = (TRENCH_Y0 - oy) / dy;
        else {
          const qx = ox - TRENCH_X, qy = oy - WELL_Y, A = dx * dx + dy * dy, B = 2 * (qx * dx + qy * dy), C = qx * qx + qy * qy - WELL_R * WELL_R, D = B * B - 4 * A * C;
          if (D >= 0 && A > 1e-12) t = (-B + Math.sqrt(D)) / (2 * A);
        }
        if (!(t > tNear) || !Number.isFinite(t)) {
          surf = cast(ox, oy, oz, dx, dy, dz, tNear, cutaway && ((px + py) & 1) === 1);
          if (surf === S_NONE) continue;
          t = castOut.t;
        }
        const d0 = depth[i];
        if (t >= d0) continue;
        const hx = ox + dx * t, hy = oy + dy * t, hz = oz + dz * t;
        let col: number;
        if (surf === S_TOP) {
          const u = ((hx + OFF) / TOP_TEX) | 0, v = ((hy + OFF) / TOP_TEX) | 0, ti = ((v & (TT - 1)) * TT) + (u & (TT - 1));
          col = topLamp[ti] ? lampLit : top[ti];
          // The rim of the cut: a hazard band so the Seam's edge reads from high up.
          const ex = Math.abs(hx - TRENCH_X) - TRENCH_HW;
          const wr = Math.hypot(hx - TRENCH_X, hy - WELL_Y) - WELL_R;
          if ((hy >= TRENCH_Y0 - 14 && hy <= TRENCH_YB && ex < 14 && ex > -1) || (wr < 14 && wr > -1) || (hy < TRENCH_Y0 && hy > TRENCH_Y0 - 14 && ex < 14)) col = (((hx + hy + OFF) / 10) | 0) & 1 ? RIM_Y : RIM_K;
        } else if (surf === S_FLOOR) {
          const u = ((hx + OFF) / FLOOR_TEX) | 0, v = ((hy + OFF) / FLOOR_TEX) | 0;
          col = floor[((v & (FT - 1)) * FT) + (u & (FT - 1))];
          // The conduit down the middle, pulses running toward the Bellows.
          const cx = Math.abs(hx - TRENCH_X);
          if (cx < 10 && hy < WELL_Y) {
            const p = ((hy - conduitPhase) % 600 + 600) % 600;
            col = p < 60 ? DUCT_HOT : cx < 4 ? DUCT : DUCT_D;
          }
        } else {
          // A wall: along it (u) and up it (v).
          const along = surf === S_WALL_S ? hx : surf === S_WELL ? Math.atan2(hx - TRENCH_X, hy - WELL_Y) * WELL_R : hy;
          const u = ((along + OFF) / WALL_TEX) | 0, v = Math.min(WV - 1, Math.max(0, ((hz - FLOOR_Z) / WALL_TEX) | 0));
          const ti = v * WU + (u & (WU - 1));
          // (The sun is high and to the west: the east wall, facing west, is in light; the west one is shaded.)
          col = wallLamp[ti] ? teal : surf === S_WALL_W ? wallW[ti] : surf === S_WELL ? wallR[ti] : wall[ti];
        }
        // Far off, the metal fades into the dark.
        if (t > 3500) { const a = Math.min(1, (t - 3500) / 6000); col = mix(col, this.haze, ((a * 6) | 0) / 6); }
        // Hull in front of a ship: every other pixel, so she shows through.
        if (ids[i] !== 0 && d0 !== Infinity && ((px + py) & 1)) continue;
        color[i] = col;
        if (ids[i] === 0) depth[i] = t;
        }
      }
    }
    if (tr && tr.active) {
      this.drawBarriers(fb, cam, tr);
      this.drawVent(fb, cam, tr, time);
    }
    this.ms = performance.now() - t0;
  }

  /** The ray through a pixel's middle, from this frame's basis (into `ray`). */
  private rayOf(px: number, py: number): void {
    const r = this.rb;
    ray.ox = r[0] + r[6] * px + r[12] * py; ray.oy = r[1] + r[7] * px + r[13] * py; ray.oz = r[2] + r[8] * px + r[14] * py;
    ray.dx = r[3] + r[9] * px + r[15] * py; ray.dy = r[4] + r[10] * px + r[16] * py; ray.dz = r[5] + r[11] * px + r[17] * py;
  }

  /** The barriers (plates rising from the floor, and girders' two beams) over their own patches of screen. */
  private drawBarriers(fb: FrameBuffer, cam: Camera, tr: Trench): void {
    for (const b of tr.layout.barriers) {
      if (!b.alive) continue;
      const y0 = b.y - b.t / 2, y1 = b.y + b.t / 2;
      if (b.kind === 'plate') {
        for (const [x0, x1] of b.solids) this.drawBox(fb, cam, x0, x1, y0, y1, FLOOR_Z, b.top, 0);
      } else {
        this.drawBox(fb, cam, XL, XR, y0, y1, GIRDER_SLOT, GIRDER_SLOT + GIRDER_BEAM, 1);
        this.drawBox(fb, cam, XL, XR, y0, y1, -GIRDER_SLOT - GIRDER_BEAM, -GIRDER_SLOT, 1);
        // Its posts down to the floor at the walls.
        this.drawBox(fb, cam, XL, XL + 20, y0, y1, FLOOR_Z, -GIRDER_SLOT - GIRDER_BEAM, 1);
        this.drawBox(fb, cam, XR - 20, XR, y0, y1, FLOOR_Z, -GIRDER_SLOT - GIRDER_BEAM, 1);
      }
    }
  }

  /** The screen rectangle a box covers (false: off screen or behind the eye). */
  private rect = { x0: 0, y0: 0, x1: 0, y1: 0 };
  private bounds(cam: Camera, W: number, H: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): boolean {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity, n = 0;
    for (let q = 0; q < 8; q++) {
      const x = q & 1 ? x1 : x0, y = q & 2 ? y1 : y0, z = q & 4 ? z1 : z0;
      if (!projectPoint(cam, x, y, z, proj)) continue;
      n++;
      a = Math.min(a, proj.sx); b = Math.min(b, proj.sy); c = Math.max(c, proj.sx); d = Math.max(d, proj.sy);
    }
    if (n === 0) return false;
    // (A corner behind the eye: the box may reach the screen's edge from it.)
    if (n < 8) { a = Math.min(a, 0); b = Math.min(b, 0); c = Math.max(c, W); d = Math.max(d, H); }
    this.rect.x0 = Math.max(0, Math.floor(a)); this.rect.y0 = Math.max(0, Math.floor(b));
    this.rect.x1 = Math.min(W - 1, Math.ceil(c)); this.rect.y1 = Math.min(H - 1, Math.ceil(d));
    return this.rect.x1 >= this.rect.x0 && this.rect.y1 >= this.rect.y0;
  }

  /** One box: 0 a barrier plate (steel, hazard-striped along its top), 1 a girder (rust-red truss). */
  private drawBox(fb: FrameBuffer, cam: Camera, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, look: number): void {
    const W = fb.width, H = fb.height;
    if (!this.bounds(cam, W, H, x0, x1, y0, y1, z0, z1)) return;
    const { x0: rx0, y0: ry0, x1: rx1, y1: ry1 } = this.rect;
    const color = fb.color, depth = fb.depth, ids = fb.ids;
    const tNear = cam.k > 0 ? (cam.nearW - 1) / cam.k + 1e-3 : -1e7;
    const steel = hex(0x8a8c96), dark = hex(0x4a4a54), yel = hex(0xe0b040), blk = hex(0x26262c), rust = hex(0xb05a34), rustD = hex(0x6a3420);
    for (let py = ry0; py <= ry1; py++)
      for (let px = rx0; px <= rx1; px++) {
        this.rayOf(px, py);
        if (!hitBox(ray.ox, ray.oy, ray.oz, ray.dx, ray.dy, ray.dz, x0, x1, y0, y1, z0, z1, tNear)) continue;
        const i = py * W + px, t = boxOut.t;
        if (t >= depth[i]) continue;
        const hx = ray.ox + ray.dx * t, hy = ray.oy + ray.dy * t, hz = ray.oz + ray.dz * t;
        let col: number;
        if (look === 0) {
          if (boxOut.face === 2) col = (((hx + hy + OFF) / 9) | 0) & 1 ? yel : blk;
          else {
            col = hz > z1 - 10 ? ((((hx + hy + OFF) / 9) | 0) & 1 ? yel : blk) : (((hz - FLOOR_Z) / 40) | 0) % 2 ? steel : shade(steel, 0.9);
            col = shade(col, (boxOut.face === 0 ? 0.75 : 1) * (0.45 + 0.55 * Math.min(1, (hz - FLOOR_Z) / (HULL_Z - FLOOR_Z) + 0.3)));
            if (boxOut.face === 1 && ((hx | 0) % 60 < 3)) col = dark;
          }
        } else {
          const a = ((hx + OFF) % 48), diag = Math.abs(a - 24 - (hz % 48 + 48) % 48 * 0.5) < 3;
          col = diag || hz > z1 - 5 || hz < z0 + 5 ? rust : rustD;
          if (boxOut.face === 2) col = shade(col, 1.1); else if (boxOut.face === 0) col = shade(col, 0.75);
        }
        if (ids[i] !== 0 && t < depth[i] && ((px + py) & 1)) continue;
        color[i] = col;
        if (ids[i] === 0) depth[i] = t;
      }
  }

  /**
   * The Bellows: a column in the middle of the well, armoured all round but for its face looking down the
   * Seam, where a shutter of slats opens on the bar's downbeat and the ward's core glows behind it.
   */
  private drawVent(fb: FrameBuffer, cam: Camera, tr: Trench, time: number): void {
    const W = fb.width, H = fb.height;
    const z0 = FLOOR_Z, z1 = VENT_TOP;
    if (!this.bounds(cam, W, H, TRENCH_X - VENT_R, TRENCH_X + VENT_R, WELL_Y - VENT_R, WELL_Y + VENT_R, z0, z1)) return;
    const { x0: rx0, y0: ry0, x1: rx1, y1: ry1 } = this.rect;
    const color = fb.color, depth = fb.depth, ids = fb.ids;
    const tNear = cam.k > 0 ? (cam.nearW - 1) / cam.k + 1e-3 : -1e7;
    const open = tr.openness, won = tr.phase === TR_WON, lost = tr.phase === TR_LOST;
    const armour = hex(0x50505c), armourD = hex(0x34343e), red = hex(0xd83a2a);
    const core = won ? mix(hex(0xd8ffff), hex(0xffffff), Math.min(1, tr.t / 2)) : lost ? hex(0xff5a3a) : mix(hex(0x3ad8f0), hex(0xe8ffff), worldBeat.kick);
    const R2 = VENT_R * VENT_R;
    for (let py = ry0; py <= ry1; py++)
      for (let px = rx0; px <= rx1; px++) {
        this.rayOf(px, py);
        const ox = ray.ox - TRENCH_X, oy = ray.oy - WELL_Y, dx = ray.dx, dy = ray.dy;
        const a = dx * dx + dy * dy, b = 2 * (ox * dx + oy * dy), c = ox * ox + oy * oy - R2;
        let t = NaN, cap = false;
        if (a > 1e-12) {
          const disc = b * b - 4 * a * c;
          if (disc >= 0) {
            const tn = (-b - Math.sqrt(disc)) / (2 * a);
            const z = ray.oz + ray.dz * tn;
            if (tn > tNear && z >= z0 && z <= z1) t = tn;
          }
        }
        if (Number.isNaN(t) && Math.abs(ray.dz) > 1e-9) {
          // Its top.
          const tc = (z1 - ray.oz) / ray.dz, x = ox + dx * tc, y = oy + dy * tc;
          if (tc > tNear && x * x + y * y <= R2) { t = tc; cap = true; }
        }
        if (Number.isNaN(t)) continue;
        const i = py * W + px;
        if (t >= depth[i]) continue;
        const hx = ox + dx * t, hy = oy + dy * t, hz = ray.oz + ray.dz * t;
        let col: number;
        if (cap) col = won ? core : (Math.hypot(hx, hy) < VENT_R * 0.45 ? mix(armourD, core, 0.35) : armour);
        else {
          const ang = Math.atan2(hx, -hy); // 0 on the face (looking south down the Seam)
          const face = Math.abs(ang) < Math.acos(0.5) && Math.abs(hz) < 46;
          col = (((hz - z0) / 30) | 0) % 2 ? armour : armourD;
          if (Math.abs(ang) > 1.2 && Math.abs(ang) < 1.3) col = red;
          if (face) {
            // The shutter's slats draw back from the middle as it opens; the core glows between them.
            const slat = Math.abs(((hz + 46) % 12) - 6) / 6; // 0 in a slat's middle, 1 at its edge
            const shut = won ? false : slat > open;
            col = shut ? ((Math.abs(hz) | 0) % 12 < 2 ? red : SLAT) : core;
            if (!shut && !won && ((px + py + ((time * 20) | 0)) & 3) === 0) col = GLINT;
          }
          // The light falls on its south face from down the Seam.
          const lit = 0.65 + 0.35 * Math.max(0, -hy / VENT_R);
          if (!face) col = shade(col, lit * (0.45 + 0.55 * Math.min(1, (hz - z0) / (z1 - z0) + 0.3)));
        }
        if (ids[i] !== 0 && t < depth[i] && ((px + py) & 1)) continue;
        color[i] = col;
        if (ids[i] === 0) depth[i] = t;
      }
  }

  /** (No ground below the Seam for a ship's shadow: the floor is too far down to read.) */
  shadow(_fb: FrameBuffer, _cam: Camera, _x: number, _y: number, _z: number, _r: number): void {}
  splat(_fb: FrameBuffer, _cam: Camera, _x: number, _y: number, _r: number, _fade: number, _seed: number): void {}

  /**
   * The ward: a lattice of light hung high over the Spindle (faint, dithered lines), pulsing on each bar while
   * the run is on; flaring and breaking up as it falls; burning red when the cache wakes. Drawn last, over
   * everything (main.ts draws the starfield first).
   */
  drawSky(fb: FrameBuffer, cam: Camera, time: number): void {
    const t0 = performance.now();
    const tr = this.trench;
    if (!tr || !tr.active) { this.skyMs = 0; return; }
    const won = tr.phase === TR_WON, lost = tr.phase === TR_LOST;
    const fade = won ? Math.max(0, 1 - tr.t / (WON_T * 0.8)) : 1;
    if (fade <= 0) { this.skyMs = performance.now() - t0; return; }
    // The ward falling: the Bellows blows a column of light up through it, and the lattice flares and breaks up.
    if (won && tr.t < WON_T * 0.85) {
      const k = Math.min(1, tr.t * 2), wob = Math.sin(time * 40) * 6;
      for (let r = 0; r < 3; r++) {
        const ox = (r - 1) * 18 * k + wob * (r - 1) * 0.3;
        drawBeam(fb, cam, TRENCH_X + ox, WELL_Y, HULL_Z + 70, TRENCH_X + ox * 1.6, WELL_Y, WARD_Z * (0.4 + 0.6 * k), r === 1 ? GLINT : hex(0xd8ffff), hex(0x6ff3ff), true);
      }
    }
    const W = fb.width, H = fb.height, color = fb.color, depth = fb.depth;
    const col = won ? mix(hex(0xffffff), hex(0x6ff3ff), Math.min(1, tr.t)) : lost ? hex(0xff5a3a) : hex(0x6ff3ff);
    const dens = (won ? 0.85 : lost ? 0.75 : 0.3 + worldBeat.bar * 0.45) * fade;
    const tNear = cam.k > 0 ? (cam.nearW - 1) / cam.k + 1e-3 : -1e7;
    // (It holds for a moment, blazing, then breaks up in patches.)
    const crack = won ? Math.max(0, (tr.t - 1.2) / 3) : 0;
    cam.rayAt(0.5, 0.5, ray);
    const ox0 = ray.ox, oy0 = ray.oy, oz0 = ray.oz, dx0 = ray.dx, dy0 = ray.dy, dz0 = ray.dz;
    cam.rayAt(1.5, 0.5, ray);
    const oxu = ray.ox - ox0, oyu = ray.oy - oy0, ozu = ray.oz - oz0, dxu = ray.dx - dx0, dyu = ray.dy - dy0, dzu = ray.dz - dz0;
    cam.rayAt(0.5, 1.5, ray);
    const oxv = ray.ox - ox0, oyv = ray.oy - oy0, ozv = ray.oz - oz0, dxv = ray.dx - dx0, dyv = ray.dy - dy0, dzv = ray.dz - dz0;
    const persp = cam.k > 0;
    // (In the isometric view it hangs between the camera and the whole run: wider and much fainter there, so the
    // trench reads through it; it only blazes as it falls.)
    const faint = !persp && !won && !lost;
    const SP = persp ? 180 : 320, dn = faint ? dens * 0.4 : dens, al = faint ? 0.35 : 0.6;
    for (let py = 0; py < H; py += 1)
      for (let px = 0; px < W; px += 1) {
        const i = py * W + px;
        if (BAYER4[((py & 3) << 2) | (px & 3)] >= dn) continue;
        const rdz = dz0 + dzu * px + dzv * py;
        if (Math.abs(rdz) < 1e-9) continue;
        const roz = oz0 + ozu * px + ozv * py;
        const t = (WARD_Z - roz) / rdz;
        if (t <= tNear) continue;
        if (persp && t >= depth[i] && depth[i] !== Infinity) continue;
        const x = ox0 + oxu * px + oxv * py + (dx0 + dxu * px + dxv * py) * t, y = oy0 + oyu * px + oyv * py + (dy0 + dyu * px + dyv * py) * t;
        // A pixel's size on the ward: lines a pixel wide, and none where the lattice would only be a speckle.
        const pix = (cam.k > 0 ? 1 + cam.k * t : 1) / cam.zoom;
        if (pix > 30) continue;
        // Hexagonal-ish lattice: three families of lines.
        const s = 1 / SP;
        const a = x * s, b = (x * 0.5 + y * 0.866) * s, c = (x * 0.5 - y * 0.866) * s;
        const la = Math.abs(a - Math.round(a)), lb = Math.abs(b - Math.round(b)), lc = Math.abs(c - Math.round(c));
        const line = Math.min(la, lb, lc);
        if (line > (pix * (won ? 1.4 : lost ? 1 : 0.55)) / SP) continue;
        // Falling: the lattice breaks up in patches.
        if (crack > 0 && (Math.sin(x * 0.011 + time) * Math.cos(y * 0.013) * 0.5 + 0.5) < crack * 0.6) continue;
        color[i] = mix(color[i], col, al);
      }
    this.skyMs = performance.now() - t0;
  }
}

/** The Seam on the minimap: the hull, the cut and the well, the Bellows marked. */
export function buildTrenchImage(size: number, span: number): Uint32Array {
  const img = new Uint32Array(size * size);
  const hull = hex(0x3a3a44), cut = hex(0x101016), rim = hex(0xc8a030), vent = hex(0x6ff3ff);
  for (let v = 0; v < size; v++)
    for (let u = 0; u < size; u++) {
      const x = ((u + 0.5) / size) * span, y = ((size - 1 - v + 0.5) / size) * span;
      let c = inCut(x, y) ? cut : hull;
      const s = span / size;
      if (!inCut(x, y) && (inCut(x + s, y) || inCut(x - s, y) || inCut(x, y + s) || inCut(x, y - s))) c = rim;
      if (Math.hypot(x - TRENCH_X, y - WELL_Y) < s * 1.5) c = vent;
      img[v * size + u] = c;
    }
  return img;
}