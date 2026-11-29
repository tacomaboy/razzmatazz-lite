/**
 * Camera rig: four live view presets blended by spring-driven weights.
 *
 * Each preset (top-down, isometric, third-person, first-person) is recomputed every
 * frame from the ship, so the camera always lands on a moving target. The rendered
 * camera is a convex combination of the presets; the weights are critically damped
 * springs toward one-hot (1 for the selected view, 0 for the others). Because the
 * weights carry velocity, switching views mid-transition never stops or snaps the
 * camera: it bends smoothly toward the new view. Pitch, field of view (ortho <->
 * perspective via the dolly-zoom projection), zoom (log space), target and yaw
 * (each preset's yaw is unwrapped continuously, so blends never spin the long
 * way) are all mixed together. No cuts, ever.
 *
 * Zooming the third-person view in as far as it goes keeps going: the camera glides
 * forward into the pilot's seat (first-person, in the cockpit or on the bridge), and
 * zooming out climbs back out.
 */
import { makeParams, type CamParams } from '../render/camera';
import { DEG, clamp, damp, dampAngle, wrapAngle } from '../core/math';

export const VIEW_TOP = 0;
export const VIEW_ISO = 1;
export const VIEW_THIRD = 2;
export const VIEW_FIRST = 3;
export const VIEW_NAMES = ['TOP-DOWN', 'ISOMETRIC', 'THIRD-PERSON', 'FIRST-PERSON'];
const VIEWS = 4;
const ZOOM_MAX = 3;
const SPACE_VIEW = 'razz.spaceView';

/** The chosen camera belongs to the browser, whichever pilot is flying. */
export function readSpaceView(touch: boolean, chosen?: number): number {
  try {
    const value = localStorage.getItem(SPACE_VIEW);
    const mode = Number(value);
    if (Number.isInteger(mode) && mode >= 0 && mode < VIEWS && value === String(mode)) return mode;
  } catch { /* storage is unavailable */ }
  return chosen ?? (touch ? VIEW_ISO : VIEW_THIRD);
}

export function writeSpaceView(mode: number): void {
  try { localStorage.setItem(SPACE_VIEW, String(mode)); } catch { /* storage is unavailable */ }
}

/** Hulls at least this long fly from a bridge rather than a cockpit. */
export const BRIDGE_LEN = 120;

export interface Followed {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  heading: number;
  /** Hull length in world units (frames the shot). */
  length: number;
  /** The hull's attitude, if it has one: in a dive the chase and cockpit views tip down with the nose. */
  inst?: { pitch: number };
}

/** Spring stiffness (rad/s): ~95% of a view change in about a second. */
const OMEGA = 4.6;

/**
 * Where the pilot sits, relative to the hull's centre: forward along the keel and up.
 * A small craft's cockpit sits toward the bow; a capital ship's bridge sits high on
 * its superstructure, so small ships pass below it.
 */
export function seatOffset(length: number): { fwd: number; up: number } {
  return length >= BRIDGE_LEN ? { fwd: length * 0.18, up: 6 + length * 0.07 } : { fwd: length * 0.3, up: 3 + length * 0.08 };
}

export class CameraRig {
  mode = VIEW_ISO;
  onModeChosen?: (mode: number) => void;
  private driveView: number | null = null;
  private driving = false;
  /**
   * The Seam (game/trench.ts): the yaw that looks up it while the party flies the run, else null. Top-down and
   * isometric then turn to look along the trench (its run up the screen), pull back and look ahead down it;
   * entering it switches to the chase view (a pilot in the cockpit stays there) and leaving puts back the view
   * they had before.
   */
  private seam: number | null = null;
  private seamView: number | null = null;
  /** Blend weights and their velocities, one per view. */
  readonly weight = [0, 1, 0, 0];
  private wvel = [0, 0, 0, 0];
  /** User zoom multiplier (mouse wheel) and its target. */
  zoomMul = 1;
  zoomTarget = 1;
  /** Q/E rotation in 90-degree steps, smoothed. */
  rotSteps = 0;
  private rot = 0;
  /**
   * The free camera (an option, on a desktop): a right-button drag swings the view round the ship by any
   * angle and tilts it between overhead and low over the hull. Its targets, and the eased values used.
   */
  free = false;
  private freeYawT = 0;
  private freeTiltT = 0;
  private freeYaw = 0;
  private freeTilt = 0;
  /** Smoothed ship heading the third-person camera trails behind. */
  private followYaw = 0;
  /** Velocity look-ahead (top/iso), smoothed once. */
  private leadX = 0;
  private leadY = 0;
  /** Framebuffer height: the first-person view needs it to put the eye on the seat. */
  private viewH = 270;
  /** The closest third-person zoom that keeps the eye behind the hull (depends on the hull). */
  private thirdCap = ZOOM_MAX;
  /**
   * The first-person seat, when the game has worked one out (game/seat.ts: the helm's station on the real
   * hull, or a gunner's turret): the eye, where it looks and its field of view. Null: the rule of thumb below.
   */
  seat: { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; fov: number } | null = null;

  private presets = [makeParams(), makeParams(), makeParams(), makeParams()];
  /** Continuously unwrapped yaw of each preset (no 2*PI jumps). */
  private yawU = [0, 0, 0, 0];
  private yawPrev = [NaN, NaN, NaN, NaN];
  /** The seat's roll, unwrapped while a blend is under way (a barrel roll mid-glide turns on, never jumps a turn). */
  private rollU = 0;
  private rollPrev = 0;
  readonly out = makeParams();

  constructor(start: Followed) {
    this.followYaw = start.heading;
  }

  /**
   * How close in the camera is, for the depth-of-field blur: 1 is the default top/iso framing at no zoom,
   * and the chase view counts double (it starts nearer the hull). Blends across a view change.
   */
  get closeness(): number {
    const w = this.weight, z = this.zoomMul;
    return (w[VIEW_TOP] + w[VIEW_ISO]) * z + w[VIEW_THIRD] * 2 * Math.min(z, this.thirdCap);
  }

  /** 0..1: how settled the camera is on the selected view (HUD progress bar). */
  get progress(): number {
    return clamp(this.weight[this.mode], 0, 1);
  }

  /** True while more than one view contributes noticeably. */
  get blending(): boolean {
    return this.weight[this.mode] < 0.999;
  }

  /** Settle on the player's view as the scene comes back. The previous scene's overrides are over. */
  restoreMode(m: number, ship: Followed): void {
    this.mode = m;
    this.weight.fill(0);
    this.weight[m] = 1;
    this.wvel.fill(0);
    this.driveView = this.seamView = null;
    this.driving = false;
    this.seam = null;
    this.followYaw = ship.heading;
    this.leadX = this.leadY = 0;
    this.yawPrev.fill(NaN);
  }

  setMode(m: number): void {
    this.mode = m;
    this.driveView = null;
    this.onModeChosen?.(m);
  }

  /** The drive borrows the seat preset while the other presets keep their zoom and orbit. */
  followDrive(active: boolean): void {
    if (active === this.driving) return;
    this.driving = active;
    if (active) {
      this.driveView = this.mode;
      this.mode = VIEW_FIRST;
    } else if (this.driveView !== null) {
      this.mode = this.driveView;
      this.driveView = null;
    }
  }

  /**
   * The Seam's run (its axis yaw), or null once it ends (the Bellows hit, shot down, off the surface). Going in
   * switches to the chase view unless the pilot is in the cockpit; coming out puts back the view they had. A
   * pilot can still pick any view in the Seam: top-down and isometric frame the trench (see preset).
   */
  followSeam(yaw: number | null): void {
    const was = this.seam !== null;
    this.seam = yaw;
    if ((yaw !== null) === was) return;
    if (yaw !== null) {
      this.seamView = this.driveView ?? this.mode;
      if (this.mode !== VIEW_FIRST) this.mode = VIEW_THIRD;
    } else if (this.seamView !== null) {
      this.mode = this.seamView;
      this.seamView = null;
    }
  }

  /** In the Seam's run (the trench framing is on). */
  get inSeam(): boolean {
    return this.seam !== null;
  }

  cycle(): void {
    this.setMode((this.mode + 1) % VIEWS);
  }

  rotate(dir: number): void {
    this.rotSteps += dir;
  }

  /**
   * A free-camera drag, in screen pixels: across swings the view round, up and down tilts it (inverted, as
   * the player asked: drag up to look from lower over the hull, down to look from overhead). Not in the
   * cockpit, which looks where the ship does.
   */
  drag(dx: number, dy: number): void {
    if (!this.free || this.mode === VIEW_FIRST) return;
    this.freeYawT += dx * 0.008;
    this.freeTiltT = clamp(this.freeTiltT + dy * 0.006, -80 * DEG, 60 * DEG);
  }

  /** Back to the view's own angle (turning the free camera off, or its reset key). */
  resetFree(): void {
    // (The swing unwinds the short way round.)
    this.freeYawT = this.freeYaw - wrapAngle(this.freeYaw);
    this.freeTiltT = 0;
  }

  zoomBy(factor: number): void {
    if (this.mode === VIEW_FIRST) {
      // Zooming out of the cockpit climbs back out to the closest third-person shot.
      if (factor < 1) {
        this.setMode(VIEW_THIRD);
        this.zoomTarget = this.thirdCap;
      }
      return;
    }
    // Zooming third-person in past its limit goes into the cockpit.
    const max = this.mode === VIEW_THIRD ? this.thirdCap : ZOOM_MAX;
    if (this.mode === VIEW_THIRD && factor > 1 && this.zoomTarget >= max * 0.999) {
      this.setMode(VIEW_FIRST);
      return;
    }
    this.zoomTarget = clamp(this.zoomTarget * factor, 0.3, max);
  }

  private preset(mode: number, s: Followed, p: CamParams): void {
    p.roll = 0;
    const rot = this.rot + this.freeYaw;
    /** A view's pitch with the free camera's tilt, kept between low over the hull and straight down. */
    const tilt = (pitch: number, low: number): number => clamp(pitch + this.freeTilt, low, 90 * DEG);
    // Bigger hulls pull the camera back: framing scales with hull length.
    const size = Math.max(20, s.length);
    const fit = Math.pow(46 / size, 0.62);
    if (mode === VIEW_FIRST && this.seat) {
      // The eye sits E units behind the target plane (as below): look from the seat the game found.
      const q = this.seat, E = 60;
      p.tx = q.x + Math.cos(q.pitch) * Math.sin(q.yaw) * E;
      p.ty = q.y + Math.cos(q.pitch) * Math.cos(q.yaw) * E;
      p.tz = q.z - Math.sin(q.pitch) * E;
      p.yaw = q.yaw;
      p.pitch = q.pitch;
      // The eye is fixed to the hull: the view banks and rolls with her (the other views never roll).
      p.roll = q.roll;
      p.fov = q.fov;
      p.zoom = this.viewH / (2 * E * Math.tan(q.fov / 2));
    } else if (mode === VIEW_FIRST) {
      // Bolted to the hull at the pilot's seat, looking down the nose.
      const capital = s.length >= BRIDGE_LEN;
      const yaw = s.heading;
      const pitch = (capital ? 6 : 3) * DEG + (s.inst ? clamp(-s.inst.pitch, -0.3, 1.2) * 0.8 : 0);
      const fov = (capital ? 72 : 80) * DEG;
      const seat = seatOffset(s.length);
      // The eye sits E units behind the target plane; choose the zoom that puts it on the seat.
      const E = 60;
      const fx = Math.cos(pitch) * Math.sin(yaw), fy = Math.cos(pitch) * Math.cos(yaw), fz = -Math.sin(pitch);
      p.tx = s.x + Math.sin(yaw) * seat.fwd + fx * E;
      p.ty = s.y + Math.cos(yaw) * seat.fwd + fy * E;
      p.tz = s.z + seat.up + fz * E;
      p.yaw = yaw;
      p.pitch = pitch;
      p.fov = fov;
      p.zoom = this.viewH / (2 * E * Math.tan(fov / 2));
    } else if (mode === VIEW_THIRD) {
      const yaw = this.followYaw + rot;
      const ahead = 14 + size * 0.45;
      p.tx = s.x + Math.sin(yaw) * ahead;
      p.ty = s.y + Math.cos(yaw) * ahead;
      p.tz = s.z + 2 + size * 0.09;
      p.yaw = yaw;
      // In a dive (landing on a planet) the camera tips down with the nose, to look where she is going.
      p.pitch = tilt(15 * DEG, 4 * DEG) + (s.inst ? clamp(-s.inst.pitch, -0.15, 1.2) * 0.5 : 0);
      p.fov = 68 * DEG;
      // Never closer than just behind the hull: past that, the next step is the cockpit.
      const minEye = ahead + size * 0.7 + 12;
      this.thirdCap = clamp(this.viewH / (2 * Math.tan(34 * DEG) * minEye * 1.7 * fit), 1, ZOOM_MAX);
      p.zoom = 1.7 * fit * Math.min(this.zoomMul, this.thirdCap);
    } else if (this.seam !== null) {
      // In the Seam: turned to look up the trench (the run's direction up the screen), pulled well back, and
      // the target set ahead of the ship so she rides low on the screen with the trench running on above her.
      // (Looking along it, the walls stand to either side and neither hides her; hull between the camera and
      // the flight plane is cut away by the trench renderer.)
      const yaw = this.seam + rot;
      const top = mode === VIEW_TOP;
      // (Top-down leans forward a little, so its perspective reaches on up the trench: straight down, a
      // landscape screen shows only a short stretch of a cut that runs up it.)
      const pitch = top ? tilt(66 * DEG, 30 * DEG) : tilt(30 * DEG, 30 * DEG);
      const zoom = (top ? 0.3 : 0.34) * Math.pow(fit, 0.3) * this.zoomMul;
      // Ahead by about a fifth of the screen's height (the ground is foreshortened by the pitch).
      const ahead = (this.viewH * 0.2) / zoom / Math.sin(pitch);
      p.tx = s.x + Math.sin(yaw) * ahead;
      p.ty = s.y + Math.cos(yaw) * ahead;
      p.tz = s.z;
      p.yaw = yaw;
      p.pitch = pitch;
      p.fov = top ? 34 * DEG : 0;
      p.zoom = zoom;
    } else {
      p.tx = s.x + this.leadX;
      p.ty = s.y + this.leadY;
      p.tz = s.z;
      if (mode === VIEW_TOP) {
        p.yaw = rot;
        // (Top-down and isometric see without perspective, which only reads from high up: tilted low, a
        // station far off behind the ship would loom over her at full size. The free camera goes no lower
        // here than the isometric view; the chase view, with perspective, is the one for low angles.)
        p.pitch = tilt(90 * DEG, 30 * DEG);
        p.fov = 34 * DEG;
        p.zoom = clamp(1.15 * Math.pow(fit, 0.75), 0.14, 1.4) * this.zoomMul;
      } else {
        p.yaw = 45 * DEG + rot;
        p.pitch = tilt(30 * DEG, 30 * DEG);
        p.fov = 0;
        p.zoom = clamp(1.15 * Math.pow(fit, 0.75), 0.14, 1.4) * this.zoomMul;
      }
    }
  }

  update(dt: number, s: Followed, viewH?: number): CamParams {
    if (viewH) this.viewH = viewH;
    this.rot = damp(this.rot, this.rotSteps * 90 * DEG, 6, dt);
    this.freeYaw = damp(this.freeYaw, this.freeYawT, 12, dt);
    this.freeTilt = damp(this.freeTilt, this.freeTiltT, 12, dt);
    this.followYaw = dampAngle(this.followYaw, s.heading, 4.5, dt);
    this.zoomMul = Math.exp(damp(Math.log(this.zoomMul), Math.log(this.zoomTarget), 8, dt));
    this.leadX = damp(this.leadX, s.vx * 0.35, 3, dt);
    this.leadY = damp(this.leadY, s.vy * 0.35, 3, dt);

    // Spring the blend weights toward the selected view (exact critically damped step).
    const w = this.weight, v = this.wvel;
    const e = Math.exp(-OMEGA * dt);
    for (let i = 0; i < VIEWS; i++) {
      const target = i === this.mode ? 1 : 0;
      const x0 = w[i] - target;
      const c = v[i] + OMEGA * x0;
      w[i] = target + (x0 + c * dt) * e;
      v[i] = (c - OMEGA * (x0 + c * dt)) * e;
    }
    // Keep a proper convex combination.
    let sum = 0;
    for (let i = 0; i < VIEWS; i++) { if (w[i] < 0) w[i] = 0; sum += w[i]; }
    for (let i = 0; i < VIEWS; i++) w[i] /= sum;
    if (w[this.mode] > 0.9995 && Math.abs(v[this.mode]) < 1e-3) {
      for (let i = 0; i < VIEWS; i++) { w[i] = i === this.mode ? 1 : 0; v[i] = 0; }
    }

    // Live presets + continuous (unwrapped) yaw per preset.
    const out = this.out;
    for (let i = 0; i < VIEWS; i++) {
      const p = this.presets[i];
      this.preset(i, s, p);
      if (this.yawPrev[i] !== this.yawPrev[i] || w[i] === 0) {
        // Re-anchor next to the current camera yaw while this view has no influence.
        this.yawU[i] = (out.yaw || 0) + wrapAngle(p.yaw - (out.yaw || 0));
      } else {
        this.yawU[i] += wrapAngle(p.yaw - this.yawPrev[i]);
      }
      this.yawPrev[i] = p.yaw;
    }

    // The seat's roll: only it rolls, so the blend is its roll times its weight. Wrapped to a half turn whenever it
    // alone or none of it is on screen (where a whole turn more or less looks the same), and followed
    // continuously in between, so a glide in or out never swings the long way round or jumps.
    {
      const r = this.presets[VIEW_FIRST].roll ?? 0, wf = w[VIEW_FIRST];
      this.rollU = wf <= 0 || wf >= 1 ? wrapAngle(r) : this.rollU + wrapAngle(r - this.rollPrev);
      this.rollPrev = r;
    }
    let tx = 0, ty = 0, tz = 0, yaw = 0, pitch = 0, fov = 0, logZoom = 0, wmax = 0;
    for (let i = 0; i < VIEWS; i++) {
      const wi = w[i];
      if (wi === 0) continue;
      const p = this.presets[i];
      tx += p.tx * wi;
      ty += p.ty * wi;
      tz += p.tz * wi;
      yaw += this.yawU[i] * wi;
      pitch += p.pitch * wi;
      fov += p.fov * wi;
      logZoom += Math.log(p.zoom) * wi;
      if (wi > wmax) wmax = wi;
    }
    // A gentle pull-back while views are mixed, like a crane move (not on the way into
    // the cockpit, where it would yank the eye back out through the hull).
    const mixed = (1 - wmax) * (1 - w[VIEW_FIRST]);
    out.tx = tx;
    out.ty = ty;
    out.tz = tz;
    out.yaw = yaw;
    out.pitch = pitch;
    out.roll = this.rollU * w[VIEW_FIRST];
    out.fov = fov;
    out.zoom = Math.exp(logZoom) * (1 - 0.3 * mixed);
    return out;
  }
}
