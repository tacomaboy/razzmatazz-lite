/**
 * What changed since the last frame, and the short-lived things it sets off in the cockpit (docs/dashboards.md):
 * a new target, a lock, a kill, a hull hit and where it came from, a heavy hit, a system lost, a line on the comm,
 * each nose gun's shot. From those: the screens turn by themselves (cockpit/pages.ts), the hit side's console
 * throws sparks and its screen tears for two frames, the hull is scarred on the DMG page, below 30% a screen
 * may drop out now and then (never the one showing the target or the damage; a Morvak pilot thumps it back),
 * below 50% the glass cracks (up to three, gone at 90%).
 *
 * Only what happens while the cockpit is looked at is news: after frames it was not drawn (another view, a
 * menu), or aboard another ship, the first frame learns where things stand, and a hit older than STALE is
 * learned, not replayed.
 *
 * Everything here keeps its own clock, moved on by the view's `dt`: a still (dt 0) changes nothing, so the same
 * view always draws the same picture (tools/mp/views.ts compares two draws pixel for pixel).
 */
import type { CockpitView } from '../cockpit';
import { P_COM, P_DMG, P_TGT, autoBack, autoPage, dash, pageOf, screenOf } from './pages';
import { h32 } from './kit';

const SPARKS = 12;
/** A hit older than this (s) when the cockpit first sees it is not shown; a frame later than this after the last: a gap. */
const STALE = 0.5;
/** A dropout lasts this long (s), and the next waits this long after it began. */
export const DROP_LEN = 0.8, DROP_EVERY = 4.5;

export const fx = {
  /** Seconds, moved on by the view's dt. */
  t: 0,
  /** The last frame's values. */
  hull: -1, hitN: -1, down: 0, ref: null as { alive: boolean } | null, locked: false, commName: '', commText: '', prevNext: new Float64Array(8),
  /** The view's clock at the last frame read (-1: none yet), and the hull-hit ring it came with (another ship's is another ring). */
  at: -1, ring: null as Float32Array | null,
  /** When things happened (fx.t). */
  newT: -99, lockT: -99, killT: -99, hitT: -99, hitB: 0, comT: -99, shotT: new Float64Array(8).fill(-99),
  /** The target's name and colour as she died (the KILL screen). */
  killName: '', killCol: 0, killCls: undefined as number | undefined,
  /** Bars' damage ghosts: what they showed a moment ago, falling to where they are (hull, shield, boost, fuel). */
  ghost: new Float32Array(4).fill(-1),
  /** Scars on the DMG page's plan: bearing and how deep, in pairs, the newest at `scarN - 1`. */
  scars: new Float32Array(24), scarN: 0,
  /** Sparks: x, y, vx, vy, life left (s), five to a spark. */
  sparks: new Float32Array(SPARKS * 5), sparkK: 0,
  /** Cracks across the glass: x, y (fractions of the frame), seed, in threes. */
  cracks: new Float32Array(9), crackN: 0,
  /** Frames a screen still tears for (left, right); seconds a screen is out (left, right) and when the last went (fx.t); seconds into the thump that brings it back, and its screen. */
  tear: [0, 0], drop: [0, 0], dropT: -99, thump: -1, thumpSide: 0,
};

/** Back to nothing happened (a new seat, a test). */
export function resetFx(): void {
  fx.hull = -1; fx.hitN = -1; fx.down = 0; fx.ref = null; fx.locked = false; fx.commName = fx.commText = ''; fx.at = -1; fx.ring = null;
  fx.newT = fx.lockT = fx.killT = fx.hitT = fx.comT = -99; fx.shotT.fill(-99); fx.prevNext.fill(0);
  fx.ghost.fill(-1); fx.scarN = 0; fx.sparks.fill(0); fx.crackN = 0; fx.tear[0] = fx.tear[1] = 0; fx.drop[0] = fx.drop[1] = 0; fx.dropT = -99; fx.thump = -1;
}

/** Since the event at time `at`, in seconds (large if never). */
export const since = (at: number): number => fx.t - at;

/**
 * Read this frame's view against the last: set off what changed. `W`, `H`: the frame's size (sparks are in pixels).
 * `hullFrac` etc. are the view's own. Called once a drawn frame, before the screens are drawn.
 */
export function trackFx(v: CockpitView, W: number, H: number): void {
  const dt = v.dt ?? 0;
  fx.t += dt;
  const hullF = v.hull / Math.max(1, v.hullMax);
  // (The first frame, a still, the cockpit back after frames it was not drawn, or another ship: only learn where things stand.)
  const ring = v.hullHits?.ring ?? null;
  const gap = fx.at >= 0 && (v.time - fx.at > STALE || v.time < fx.at);
  const first = fx.hull < 0 || gap || (ring !== null && fx.ring !== null && ring !== fx.ring);
  fx.at = v.time; fx.ring = ring;
  if (dt > 0 && !first) {
    // A heavy hit (a tenth of the hull at once) or a system lost: the DMG page for a while.
    if (fx.hull - hullF >= 0.1 || (v.down?.length ?? 0) > fx.down) autoPage(0, P_DMG, 4);
    // A hull hit: its bearing, scars, sparks from that side, that side's screen torn for two frames (a fresh one only).
    const hh = v.hullHits;
    if (hh && fx.hitN >= 0 && hh.n > fx.hitN) {
      for (let k = Math.max(fx.hitN, hh.n - 4); k < hh.n; k++) {
        const o = (k & 3) * 2;
        if (hh.now - hh.ring[o + 1] > STALE) continue;
        hit(hh.ring[o], hullF, W, H, k);
      }
    }
    // A new target, or the lock completing on one: TGT. Her death: KILL on it.
    const ref = v.target?.ref ?? null;
    if (ref && ref !== fx.ref) { fx.newT = fx.t; autoPage(1, P_TGT, 0); }
    if (fx.ref && fx.ref !== ref && !fx.ref.alive) fx.killT = fx.t;
    const locked = !!v.lock?.done;
    if (locked && !fx.locked) { fx.lockT = fx.t; autoPage(1, P_TGT, 0); }
    // A line on the comm: COM while it lasts, unless a hostile is locked.
    const c = v.comm;
    if (c && (c.name !== fx.commName || c.text !== fx.commText)) { fx.comT = fx.t; if (!locked) autoPage(1, P_COM, 0); }
    const cs = screenOf(P_COM, 1);
    if (!c && fx.commName && cs >= 0 && pageOf(cs) === P_COM && dash.autoT[cs] <= 0) autoBack(cs);
    // Each nose gun's shot: its next line moved on.
    const g = v.guns;
    if (g) for (let i = 0; i < g.length && i < 8; i++) {
      if (g[i].next > fx.prevNext[i] && fx.prevNext[i] !== 0) fx.shotT[i] = fx.t;
      fx.prevNext[i] = g[i].next;
    }
  } else if (v.guns) for (let i = 0; i < v.guns.length && i < 8; i++) fx.prevNext[i] = v.guns[i].next;
  if (v.target) { fx.killName = v.target.label; fx.killCol = v.target.colour ?? fx.killCol; fx.killCls = v.target.cls; }
  fx.ref = v.target?.ref ?? null;
  fx.locked = !!v.lock?.done;
  fx.commName = v.comm ? v.comm.name : ''; fx.commText = v.comm ? v.comm.text : '';
  fx.down = v.down?.length ?? 0;
  if (v.hullHits) fx.hitN = v.hullHits.n;
  fx.hull = hullF;
  // Damage ghosts fall half the bar a second; a rise is shown at once.
  for (let i = 0; i < 4; i++) {
    const val = i === 0 ? hullF : i === 1 ? (v.shieldMax > 0 ? v.shield / v.shieldMax : 0) : i === 2 ? v.boost : v.fuel ? v.fuel.n / Math.max(1, v.fuel.max) : 0;
    fx.ghost[i] = fx.ghost[i] < val ? val : Math.max(val, fx.ghost[i] - dt * 0.5);
  }
  // The glass mends at 90% (or a new hull).
  if (hullF >= 0.9) fx.crackN = 0;
  if (hullF >= 0.95) fx.scarN = 0;
  // Sparks fly and fall.
  const sp = fx.sparks;
  for (let i = 0; i < SPARKS; i++) {
    const o = i * 5;
    if (sp[o + 4] <= 0) continue;
    sp[o] += sp[o + 2] * dt; sp[o + 1] += sp[o + 3] * dt; sp[o + 3] += 140 * dt; sp[o + 4] -= dt;
  }
  for (let s = 0; s < 2; s++) {
    if (dt > 0 && fx.tear[s] > 0) fx.tear[s]--;
    if (fx.drop[s] > 0) fx.drop[s] = Math.max(0, fx.drop[s] - dt);
  }
  if (fx.thump >= 0) { fx.thump += dt; if (fx.thump > 0.7) fx.thump = -1; }
}

/** One hit on her hull from bearing `b` (radians off the nose, + starboard). */
function hit(b: number, hullF: number, W: number, H: number, k: number): void {
  fx.hitT = fx.t;
  fx.hitB = b;
  const side = b < 0 ? 0 : 1;
  // A scar on the plan where it came in.
  const o = (fx.scarN % 12) * 2;
  fx.scars[o] = b; fx.scars[o + 1] = 0.35 + 0.5 * h32(k, 7);
  fx.scarN++;
  // Sparks from the console on that side (its screen's top, or the dash's shoulder there).
  const r = dash.rects, rx = r[side * 4 + 2] > 0 ? r[side * 4] + r[side * 4 + 2] * (side ? 0.2 : 0.8) : side ? W * 0.82 : W * 0.18;
  const ry = r[side * 4 + 2] > 0 ? r[side * 4 + 1] : H * 0.72;
  for (let n = 0; n < 8; n++) {
    const s = (fx.sparkK++ % SPARKS) * 5;
    fx.sparks[s] = rx + (h32(k, n) - 0.5) * 12;
    fx.sparks[s + 1] = ry;
    fx.sparks[s + 2] = (side ? -1 : 1) * (15 + 60 * h32(k, n + 9)) * (h32(k, n + 3) > 0.3 ? 1 : -1);
    fx.sparks[s + 3] = -40 - 80 * h32(k, n + 5);
    fx.sparks[s + 4] = 0.4 + 0.4 * h32(k, n + 11);
  }
  fx.tear[side] = 2;
  // Badly hurt: now and then a screen drops out for a moment; never one showing the target or the damage.
  if (hullF < 0.3 && fx.t - fx.dropT >= DROP_EVERY && h32(k, 21) < 0.45) {
    const okL = pageOf(0) !== P_TGT && pageOf(0) !== P_DMG, okR = pageOf(1) !== P_TGT && pageOf(1) !== P_DMG;
    const s = okL && okR ? (h32(k, 23) < 0.5 ? 0 : 1) : okL ? 0 : okR ? 1 : -1;
    if (s >= 0 && fx.drop[s] <= 0) { fx.drop[s] = DROP_LEN; fx.dropT = fx.t; fx.thump = -1; }
  }
  // Below half, the glass cracks: one at a time, up to three, more as the hull goes.
  const want = (hullF < 0.5 ? 1 : 0) + (hullF < 0.35 ? 1 : 0) + (hullF < 0.2 ? 1 : 0);
  if (fx.crackN < want) {
    const c = fx.crackN * 3, left = h32(k, 31) < 0.5;
    fx.cracks[c] = left ? 0.2 + 0.17 * h32(k, 33) : 0.63 + 0.17 * h32(k, 33);
    fx.cracks[c + 1] = 0.1 + 0.26 * h32(k, 35);
    fx.cracks[c + 2] = k * 17 + 5;
    fx.crackN++;
  }
}

/** A Morvak pilot's screen is out: the thump that brings it back a moment in (called while drawing, at most once a dropout). */
export function thumpBack(s: number): void {
  if (fx.drop[s] > 0 && fx.drop[s] < DROP_LEN - 0.2 && fx.thump < 0) { fx.thump = 0; fx.thumpSide = s; }
  if (fx.thump >= 0.25 && fx.thumpSide === s) fx.drop[s] = 0;
}
