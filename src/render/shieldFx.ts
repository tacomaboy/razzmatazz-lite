/**
 * A shielded ship's shell, shown when she is hit: a translucent blue ellipsoid close round the hull (her
 * length, beam and height), brightest where the shot landed, with a ripple running out across it from
 * there, fading in about a third of a second. The shell is ray cast per pixel through the shared camera
 * (front and back surfaces, depth tested against what is already drawn, additive, never writing depth),
 * so it reads the same in TOP, ISO, THIRD and from inside the hull in first person.
 *
 * Its strength follows the shield left after the hit: bright and steady when full, thinner and flickering
 * when nearly gone. The hit that takes the shield down shatters it: the whole shell flares, swells and
 * falls apart cell by cell while blue shards fly (the world spawns those), and nothing shows again until
 * the shield is back. Several hits stack, each its own ripple, capped per ship (RIPPLES) and per frame in
 * pixels touched (BUDGET: a shell over budget is sampled every second or third pixel).
 *
 * The state lives in the world (World.shields), keyed by ship, timed by the world's clock: the host makes
 * it in `damage`, a guest's mirror from the hits it already shows, and spots the breaking hit when the
 * host's word takes the shield to nothing just after one.
 */
import type { Ship } from '../game/world';
import type { Camera } from './camera';
import type { FrameBuffer } from './framebuffer';
import { projectPoint } from './particles';
import type { StackRenderer } from './stack';

/** Tuning: how long a ripple and a shatter last (s), the ripple's speed across the shell, and the caps. */
export const SHIELD_FX = {
  life: 0.34,
  shatter: 0.42,
  /** Ripple ring speed in chord units of the unit shell per second (2 crosses it). */
  speed: 7.5,
  /** Live ripples per ship. */
  ripples: 4,
  /** Live shells in the world. */
  shells: 32,
  /** Samples shaded per frame across every shell (one sample may fill a 2x2 or 3x3 block). */
  budget: 20000,
  /** Samples one shell may take before it is sampled more coarsely. */
  perShell: 14000,
};

export interface Ripple {
  /** World time it started. */
  t0: number;
  /** The impact point on the unit shell, in the hull's frame (right, nose, up). */
  x: number;
  y: number;
  z: number;
  /** 0..1: how hard (the shield's share left after the hit, floored so a last hit still shows). */
  power: number;
}

export interface Shell {
  ship: Ship;
  ripples: Ripple[];
  /** The shield's share left after the latest hit, 0..1. */
  level: number;
  /** World time of the latest hit. */
  last: number;
  /** World time the shield broke (-1: whole). */
  broke: number;
  seed: number;
}

/** The shell's semi-axes (world units) along her right, nose and up: close round the hull, titans and all. */
export function shellAxes(s: Ship, out: number[]): number[] {
  const m = s.inst.model, sc = s.inst.scale;
  const along = s.length * 0.5 * 1.2 + 3;
  out[0] = Math.max(s.beam * s.grown * 0.5 * 1.45 + 3, along * 0.36);
  out[1] = along;
  out[2] = Math.max(m.height * sc * 1.5 + 2, along * 0.26, 5);
  return out;
}

export class ShieldFx {
  readonly shells = new Map<Ship, Shell>();
  private seed = 1;
  private ax = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  private semi = [0, 0, 0];

  /** `shatter` is told where a shell broke (the world throws the shards). */
  constructor(private stacks: StackRenderer, private shatter?: (s: Ship, sh: Shell) => void) {}

  /**
   * A hit on a ship whose shield was up: a ripple from (x, y, z). `level` is the shield's share left after
   * it; `broke`, this hit took it down.
   */
  hit(s: Ship, x: number, y: number, z: number, now: number, level: number, broke: boolean): Shell {
    let sh = this.shells.get(s);
    if (sh && sh.broke >= 0) {
      // A shell that broke and is back up again starts over.
      if (now - sh.broke < SHIELD_FX.shatter && !broke) return sh;
      sh = undefined;
    }
    if (!sh) {
      if (this.shells.size >= SHIELD_FX.shells) {
        // Make room: the one hit longest ago goes.
        let old: Shell | null = null;
        for (const o of this.shells.values()) if (!old || o.last < old.last) old = o;
        if (old) this.shells.delete(old.ship);
      }
      sh = { ship: s, ripples: [], level: 1, last: now, broke: -1, seed: (this.seed = (this.seed * 1103515245 + 12345) >>> 0) & 0xffff };
      this.shells.set(s, sh);
    }
    // Where it landed, on the unit shell in her frame.
    const a = this.stacks.axes(s.inst, this.ax), e = shellAxes(s, this.semi);
    const dx = x - s.inst.x, dy = y - s.inst.y, dz = z - s.inst.z;
    let lx = (dx * a[0] + dy * a[1] + dz * a[2]) / e[0];
    let ly = (dx * a[3] + dy * a[4] + dz * a[5]) / e[1];
    let lz = (dx * a[6] + dy * a[7] + dz * a[8]) / e[2];
    const l = Math.hypot(lx, ly, lz);
    if (l < 1e-4) { lx = 0; ly = 1; lz = 0; } else { lx /= l; ly /= l; lz /= l; }
    if (sh.ripples.length >= SHIELD_FX.ripples) sh.ripples.shift();
    sh.ripples.push({ t0: now, x: lx, y: ly, z: lz, power: 0.35 + 0.65 * Math.max(0, Math.min(1, level)) });
    sh.level = Math.max(0, Math.min(1, level));
    sh.last = now;
    if (broke) this.breakShell(sh, now);
    return sh;
  }

  private breakShell(sh: Shell, now: number): void {
    sh.broke = now;
    sh.level = 0;
    this.shatter?.(sh.ship, sh);
  }

  /**
   * Keep up with the ships: drop finished shells, and (a mirror) break the one whose shield the host's word
   * has just taken to nothing after a hit shown here.
   */
  observe(now: number): void {
    for (const sh of this.shells.values()) {
      const s = sh.ship;
      if (!s.alive || now < sh.last - 1) { this.shells.delete(s); continue; }
      if (sh.broke >= 0) {
        if (now - sh.broke > SHIELD_FX.shatter) this.shells.delete(s);
        continue;
      }
      if (s.shield <= 0 && s.shieldMax > 0 && now - sh.last < 0.6) { this.breakShell(sh, now); continue; }
      if (now - sh.last > SHIELD_FX.life) this.shells.delete(s);
    }
  }

  /** Her shell, if one is showing at `now`. */
  live(s: Ship, now: number): Shell | null {
    const sh = this.shells.get(s);
    if (!sh) return null;
    if (sh.broke >= 0) return now - sh.broke <= SHIELD_FX.shatter ? sh : null;
    return now - sh.last <= SHIELD_FX.life ? sh : null;
  }

  /** Live ripples on her shell at `now`. */
  rippleCount(s: Ship, now: number): number {
    const sh = this.live(s, now);
    if (!sh) return 0;
    let n = 0;
    for (const r of sh.ripples) if (now - r.t0 <= SHIELD_FX.life) n++;
    return n;
  }

  clear(): void {
    this.shells.clear();
  }
}

/** Per-frame cost: shells drawn and pixels shaded (samples). */
export const shieldStats = { shells: 0, pixels: 0 };

const RX = new Float64Array(SHIELD_FX.ripples), RY = new Float64Array(SHIELD_FX.ripples), RZ = new Float64Array(SHIELD_FX.ripples);
const RRING = new Float64Array(SHIELD_FX.ripples), RFADE = new Float64Array(SHIELD_FX.ripples), RHOT = new Float64Array(SHIELD_FX.ripples);
const AX = [0, 0, 0, 0, 0, 0, 0, 0, 0], SEMI = [0, 0, 0];
const corner = { sx: 0, sy: 0, zc: 0, scale: 0 };

/** cos(x) from a table (the hex weave does not need better), and a cheap exp(x) for x <= 0. */
const COS = new Float32Array(1024);
for (let i = 0; i < 1024; i++) COS[i] = Math.cos((i / 1024) * Math.PI * 2);
const COS_K = 1024 / (Math.PI * 2);
const fcos = (x: number): number => COS[(x * COS_K) & 1023];
function fexp(x: number): number {
  if (x < -12) return 0;
  let y = 1 + x / 16;
  y *= y; y *= y; y *= y; y *= y;
  return y;
}

function hash(n: number): number {
  n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d);
  n = Math.imul(n ^ (n >>> 12), 0x297a2d39);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
}

/**
 * Draw every live shell. `shown` says whether a ship is on screen at all (not stowed, landed or cloaked
 * out of sight); `own` is the hull the eye is inside in first person, whose shell is drawn over her own
 * bow (her hull does not hide it).
 */
export function drawShields(fb: FrameBuffer, cam: Camera, stacks: StackRenderer, fx: ShieldFx, now: number,
  shown?: (s: Ship) => boolean, own: Ship | null = null): void {
  shieldStats.shells = 0;
  shieldStats.pixels = 0;
  if (!fx.shells.size) return;
  // First how much of the screen they cover, to share the budget out evenly: in a big fight every shell
  // is sampled a little more coarsely rather than the last ones not at all.
  let area = 0;
  for (const sh of fx.shells.values()) {
    const s = sh.ship;
    if (!s.alive || !fx.live(s, now) || (shown && s !== own && !shown(s))) continue;
    area += drawShell(fb, cam, stacks, sh, now, s === own, 0);
  }
  // (About two thirds of a shell's box is the shell itself.)
  let step = 1;
  while (step < 3 && area * 0.66 / (step * step) > SHIELD_FX.budget) step++;
  for (const sh of fx.shells.values()) {
    const s = sh.ship;
    if (!s.alive || !fx.live(s, now) || (shown && s !== own && !shown(s))) continue;
    drawShell(fb, cam, stacks, sh, now, s === own, step);
  }
}

/** Draw one shell, sampling every `minStep`th pixel or more coarsely; with `minStep` 0, only measure: its box's area on screen. */
function drawShell(fb: FrameBuffer, cam: Camera, stacks: StackRenderer, sh: Shell, now: number, own: boolean, minStep: number): number {
  const s = sh.ship, inst = s.inst;
  const W = fb.width, H = fb.height;
  const broke = sh.broke >= 0 ? (now - sh.broke) / SHIELD_FX.shatter : -1;
  // The ripples still running.
  let n = 0, env = 0;
  for (const r of sh.ripples) {
    const age = now - r.t0;
    if (age < 0 || age > SHIELD_FX.life) continue;
    const f = 1 - age / SHIELD_FX.life;
    RX[n] = r.x; RY[n] = r.y; RZ[n] = r.z;
    RRING[n] = Math.min(2.4, age * SHIELD_FX.speed);
    RFADE[n] = f * f * r.power;
    RHOT[n] = Math.max(0, 1 - age / (SHIELD_FX.life * 0.45)) * r.power;
    env = Math.max(env, f);
    n++;
  }
  if (broke < 0 && n === 0) return 0;
  const level = sh.level;
  // Low: a thinner shell that flickers (whole frames dim, rows drop out).
  const weak = Math.max(0, (0.38 - level) / 0.38);
  const tick = Math.floor(now * 30);
  const flick = broke < 0 && weak > 0 && hash(tick * 7919 + sh.seed) < weak * 0.55 ? 0.3 : 1;
  const thin = (0.42 + 0.58 * level) * flick;
  const rowDrop = broke < 0 ? weak * 0.5 : 0;
  // Shattering: the shell flares, swells a little and falls apart cell by cell.
  const swell = broke >= 0 ? 1 + 0.22 * broke : 1;
  const flare = broke >= 0 ? (1 - broke) * (1 - broke) : 0;

  const a = stacks.axes(inst, AX), e = shellAxes(s, SEMI);
  const ex = e[0] * swell, ey = e[1] * swell, ez = e[2] * swell;
  const emax = Math.max(ex, ey, ez);
  // Map world vectors into the unit shell's frame.
  const mx = (vx: number, vy: number, vz: number) => (vx * a[0] + vy * a[1] + vz * a[2]) / ex;
  const my = (vx: number, vy: number, vz: number) => (vx * a[3] + vy * a[4] + vz * a[5]) / ey;
  const mz = (vx: number, vy: number, vz: number) => (vx * a[6] + vy * a[7] + vz * a[8]) / ez;
  const tcx = cam.tx - inst.x, tcy = cam.ty - inst.y, tcz = cam.tz - inst.z;
  const oX = mx(tcx, tcy, tcz), oY = my(tcx, tcy, tcz), oZ = mz(tcx, tcy, tcz);
  const rX = mx(cam.rx, cam.ry, cam.rz), rY = my(cam.rx, cam.ry, cam.rz), rZ = mz(cam.rx, cam.ry, cam.rz);
  const uX = mx(cam.ux, cam.uy, cam.uz), uY = my(cam.ux, cam.uy, cam.uz), uZ = mz(cam.ux, cam.uy, cam.uz);
  const fX = mx(cam.fx, cam.fy, cam.fz), fY = my(cam.fx, cam.fy, cam.fz), fZ = mz(cam.fx, cam.fy, cam.fz);
  const k = cam.k, zoom = cam.zoom, nearW = cam.nearW;

  // Screen bounds: the eight corners of her box (all of it if the eye is close enough for one to be behind it).
  let x0 = W, x1 = 0, y0 = H, y1 = 0, whole = false;
  for (let c = 0; c < 8 && !whole; c++) {
    const sx = c & 1 ? ex : -ex, sy = c & 2 ? ey : -ey, sz = c & 4 ? ez : -ez;
    const wx = inst.x + a[0] * sx + a[3] * sy + a[6] * sz;
    const wy = inst.y + a[1] * sx + a[4] * sy + a[7] * sz;
    const wz = inst.z + a[2] * sx + a[5] * sy + a[8] * sz;
    if (!projectPoint(cam, wx, wy, wz, corner)) { whole = true; break; }
    x0 = Math.min(x0, corner.sx); x1 = Math.max(x1, corner.sx);
    y0 = Math.min(y0, corner.sy); y1 = Math.max(y1, corner.sy);
  }
  if (whole) { x0 = 0; y0 = 0; x1 = W; y1 = H; }
  const left = Math.max(0, Math.floor(x0) - 1), right = Math.min(W, Math.ceil(x1) + 1);
  const top = Math.max(0, Math.floor(y0) - 1), bottom = Math.min(H, Math.ceil(y1) + 1);
  if (left >= right || top >= bottom) return 0;
  // The budget: one sample in every 2x2 or 3x3 block when the shell is big or the frame is busy.
  const area = (right - left) * (bottom - top);
  const left0 = SHIELD_FX.budget - shieldStats.pixels;
  if (minStep === 0) return area;
  let step = Math.max(minStep, whole ? 2 : 1);
  while (step <= 3 && area * 0.66 / (step * step) > Math.min(left0, SHIELD_FX.perShell)) step++;
  if (step > 3) { if (left0 < 1500) return 0; step = 3; }
  shieldStats.shells++;

  // The hex cells' size: about a dozen along her length, whatever her size.
  const hexK = 12 * Math.PI / 2;
  const sxk = (ex / emax) * hexK, syk = (ey / emax) * hexK, szk = (ez / emax) * hexK;
  const color = fb.color, depth = fb.depth, ids = fb.ids, ownId = own ? inst.id : -1;
  const A2 = 0.8660254;
  const inv = 1 / zoom;
  const rowSeed = Math.floor(now * 24) * 131 + sh.seed;

  for (let py = top; py < bottom; py += step) {
    if (rowDrop > 0 && hash(((py / 2) | 0) + rowSeed) < rowDrop) continue;
    const b = -(py + step * 0.5 - cam.cy) * inv;
    for (let px = left; px < right; px += step) {
      const av = (px + step * 0.5 - cam.cx) * inv;
      const qx = av * rX + b * uX, qy = av * rY + b * uY, qz = av * rZ + b * uZ;
      const Ox = oX + qx, Oy = oY + qy, Oz = oZ + qz;
      const Dx = fX + k * qx, Dy = fY + k * qy, Dz = fZ + k * qz;
      const A = Dx * Dx + Dy * Dy + Dz * Dz;
      const B = Ox * Dx + Oy * Dy + Oz * Dz;
      const C = Ox * Ox + Oy * Oy + Oz * Oz - 1;
      const disc = B * B - A * C;
      if (disc <= 0) continue;
      shieldStats.pixels++;
      const sq = Math.sqrt(disc), invA = 1 / A, dl = Math.sqrt(A);
      let fr = 0, fg = 0, fb2 = 0, br = 0, bg = 0, bb2 = 0;
      let t0 = 0, t1 = 0;
      for (let surf = 0; surf < 2; surf++) {
        const t = surf === 0 ? (-B - sq) * invA : (-B + sq) * invA;
        if (1 + k * t <= nearW) continue;
        // Hidden behind something nearer (her own hull hides the far side): nothing to shade.
        const first = py * W + px;
        if (!(t < depth[first]) && ids[first] !== ownId) continue;
        if (surf === 0) t0 = t; else t1 = t;
        const pX = Ox + t * Dx, pY = Oy + t * Dy, pZ = Oz + t * Dz;
        // Facing: 1 looking straight at the shell, 0 at its edge (where it glows most, then fades: no outline).
        const cos = Math.abs(pX * Dx + pY * Dy + pZ * Dz) / dl;
        const edgeIn = cos < 0.16 ? cos / 0.16 : 1;
        const om = 1 - cos;
        const fres = om * om * om * edgeIn;
        // The hex lattice, on the face of her box the point is nearest.
        const ax2 = Math.abs(pX), ay2 = Math.abs(pY), az2 = Math.abs(pZ);
        let u: number, v: number, face: number;
        if (az2 >= ax2 && az2 >= ay2) { u = pX * sxk; v = pY * syk; face = pZ > 0 ? 0 : 1; }
        else if (ax2 >= ay2) { u = pY * syk; v = pZ * szk; face = pX > 0 ? 2 : 3; }
        else { u = pX * sxk; v = pZ * szk; face = pY > 0 ? 4 : 5; }
        const hf = fcos(u) + fcos(-0.5 * u + A2 * v) + fcos(-0.5 * u - A2 * v);
        let cell = (1.2 - hf) / 2.7;
        cell = cell < 0 ? 0 : cell > 1 ? 1 : cell * cell;
        let I = 0;
        if (n) {
          let ring = 0, hot = 0, near = 0;
          for (let r = 0; r < n; r++) {
            const d = 2 - 2 * (pX * RX[r] + pY * RY[r] + pZ * RZ[r]);
            const chord = d > 0 ? Math.sqrt(d) : 0;
            const off = (chord - RRING[r]) * 4.2;
            ring += fexp(-off * off) * RFADE[r];
            if (RHOT[r] > 0) hot += fexp(-d * 4.5) * RHOT[r];
            const cl = (1 - chord * 0.5) * RFADE[r];
            if (cl > near) near = cl;
          }
          // The shell itself (brighter toward the impact), the running ring and the white-hot impact.
          const base = (0.2 + 0.95 * fres) * (0.4 + 0.6 * near) * env * (0.4 + 1.1 * cell);
          I = (base + ring * (0.25 + 1.6 * cell) * 1.25 + hot * (1.3 + 0.9 * cell)) * thin;
        }
        if (flare > 0) {
          // Breaking: cells drop out as it goes, those left flaring along their edges.
          const ci = Math.floor(u / 3.6276) * 73856093 ^ Math.floor(v / 3.1416) * 19349663 ^ face * 83492791;
          if (hash(ci + sh.seed) > broke * 1.25) I += flare * (0.25 + 0.7 * fres + 0.9 * cell);
        }
        // (Stacked hits saturate softly toward white-blue, never a flat white blot.)
        if (I > 0.8) I = 0.8 + (I - 0.8) / (1 + (I - 0.8) * 2.5);
        if (surf === 1) I *= 0.55;
        if (I <= 0.004) continue;
        // Blue light: deep blue in the faint shell, cyan to white where it is hot.
        const hotW = I > 0.6 ? (I - 0.6) * 240 : 0;
        const rr = 34 * I + hotW, gg = 150 * I + hotW, bb = 280 * I + hotW * 0.5;
        // (The two surfaces are depth tested apart below.)
        if (surf === 0) { fr = rr; fg = gg; fb2 = bb; } else { br = rr; bg = gg; bb2 = bb; }
      }
      if (fr + fg + fb2 + br + bg + bb2 <= 0) continue;
      const yEnd = Math.min(bottom, py + step), xEnd = Math.min(right, px + step);
      for (let yy = py; yy < yEnd; yy++) {
        for (let xx = px, at = yy * W + px; xx < xEnd; xx++, at++) {
          const dz = depth[at], mine = ids[at] === ownId;
          let r = 0, g = 0, bl = 0;
          if (fr + fg + fb2 > 0 && (t0 < dz || mine)) { r += fr; g += fg; bl += fb2; }
          if (br + bg + bb2 > 0 && (t1 < dz || mine)) { r += br; g += bg; bl += bb2; }
          if (r + g + bl <= 0) continue;
          const old = color[at];
          const nr = (old & 255) + r, ng = (old >> 8 & 255) + g, nb = (old >> 16 & 255) + bl;
          color[at] = (old & 0xff000000) | (nb > 255 ? 255 : nb | 0) << 16 | (ng > 255 ? 255 : ng | 0) << 8 | (nr > 255 ? 255 : nr | 0);
        }
      }
    }
  }
  return area;
}

/**
 * First person: the hull the eye is in, hit with her shield up. A blue ripple runs across the glass from the
 * side the shot came from (the cockpit or bridge is painted over this, so it only shows through the glass).
 */
export function drawGlassRipple(fb: FrameBuffer, cam: Camera, stacks: StackRenderer, fx: ShieldFx, s: Ship, now: number): void {
  const sh = fx.live(s, now);
  if (!sh) return;
  const W = fb.width, H = fb.height, color = fb.color;
  const a = stacks.axes(s.inst, AX), e = shellAxes(s, SEMI);
  const broke = sh.broke >= 0 ? (now - sh.broke) / SHIELD_FX.shatter : -1;
  const weak = Math.max(0, (0.38 - sh.level) / 0.38);
  const flick = weak > 0 && hash(Math.floor(now * 30) * 7919 + sh.seed) < weak * 0.55 ? 0.3 : 1;
  const thin = (0.42 + 0.58 * sh.level) * flick;
  const diag = Math.hypot(W, H);
  for (const r of sh.ripples) {
    const age = now - r.t0;
    if (age < 0 || age > SHIELD_FX.life) continue;
    const f = 1 - age / SHIELD_FX.life;
    // Where it struck, seen from the seat: on screen, or off its edge on that side.
    const lx = r.x * e[0], ly = r.y * e[1], lz = r.z * e[2];
    const wx = s.inst.x + a[0] * lx + a[3] * ly + a[6] * lz;
    const wy = s.inst.y + a[1] * lx + a[4] * ly + a[7] * lz;
    const wz = s.inst.z + a[2] * lx + a[5] * ly + a[8] * lz;
    let cx: number, cy: number;
    const ex = cam.k > 0 ? cam.eyeX : cam.tx, ey = cam.k > 0 ? cam.eyeY : cam.ty, ez = cam.k > 0 ? cam.eyeZ : cam.tz;
    const vx = wx - ex, vy = wy - ey, vz = wz - ez;
    const xc = vx * cam.rx + vy * cam.ry + vz * cam.rz, yc = vx * cam.ux + vy * cam.uy + vz * cam.uz, zc = vx * cam.fx + vy * cam.fy + vz * cam.fz;
    if (zc > 1 && projectPoint(cam, wx, wy, wz, corner) && corner.sx > -W && corner.sx < 2 * W && corner.sy > -H && corner.sy < 2 * H) {
      cx = corner.sx; cy = corner.sy;
    } else {
      // Behind or beside: from beyond the screen's edge on its side.
      const l = Math.hypot(xc, yc) || 1;
      cx = W / 2 + (xc / l) * W * 0.62;
      cy = H / 2 - (yc / l) * H * 0.62;
    }
    const radius = age * SHIELD_FX.speed * 0.5 * diag * 0.55;
    const width = 5 + 0.04 * diag * (1 - f * 0.5);
    const power = f * f * r.power * thin;
    const hot = Math.max(0, 1 - age / (SHIELD_FX.life * 0.4)) * r.power * thin;
    const reach = radius + width * 2.2;
    const x0 = Math.max(0, Math.floor(cx - reach)), x1 = Math.min(W, Math.ceil(cx + reach));
    const y0 = Math.max(0, Math.floor(cy - reach)), y1 = Math.min(H, Math.ceil(cy + reach));
    const inner = Math.max(0, radius - width * 2.2);
    const in2 = inner * inner, out2 = reach * reach, hotR = Math.max(10, diag * 0.12), hot2 = hotR * hotR * 4;
    const cell = 0.9 / Math.max(3, diag * 0.012);
    for (let py = y0; py < y1; py++) {
      const dy = py + 0.5 - cy;
      for (let px = x0; px < x1; px++) {
        const dx = px + 0.5 - cx, d2 = dx * dx + dy * dy;
        const inRing = d2 >= in2 && d2 <= out2;
        if (!inRing && (hot <= 0 || d2 > hot2)) continue;
        const d = Math.sqrt(d2);
        let I = 0;
        if (inRing) {
          const o = (d - radius) / width;
          I += Math.exp(-o * o) * power * 0.85;
        }
        if (hot > 0) I += Math.exp(-d2 / (hotR * hotR)) * hot * 0.7;
        // A faint hex weave in the light.
        const u = px * cell, v = py * cell;
        const hf = Math.cos(u) + Math.cos(-0.5 * u + 0.866 * v) + Math.cos(-0.5 * u - 0.866 * v);
        const c = Math.max(0, (1.2 - hf) / 2.7);
        I *= 0.6 + 0.6 * c * c;
        if (I <= 0.004) continue;
        const at = py * W + px, old = color[at];
        const w = I > 0.8 ? (I - 0.8) * 220 : 0;
        const nr = (old & 255) + 40 * I + w, ng = (old >> 8 & 255) + 150 * I + w, nb = (old >> 16 & 255) + 255 * I + w * 0.5;
        color[at] = (old & 0xff000000) | (nb > 255 ? 255 : nb | 0) << 16 | (ng > 255 ? 255 : ng | 0) << 8 | (nr > 255 ? 255 : nr | 0);
      }
    }
  }
  if (broke >= 0 && broke < 1) {
    // Breaking: a blue flash over the whole glass, gone in a moment.
    const I = (1 - broke) * (1 - broke) * 0.45;
    const r = 40 * I, g = 150 * I, b = 255 * I;
    for (let at = 0; at < W * H; at++) {
      const old = color[at];
      const nr = (old & 255) + r, ng = (old >> 8 & 255) + g, nb = (old >> 16 & 255) + b;
      color[at] = (old & 0xff000000) | (nb > 255 ? 255 : nb | 0) << 16 | (ng > 255 ? 255 : ng | 0) << 8 | (nr > 255 ? 255 : nr | 0);
    }
  }
}
