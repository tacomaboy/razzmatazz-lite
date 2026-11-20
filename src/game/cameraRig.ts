/**
 * Camera rig: three live view presets blended by spring-driven weights.
 *
 * Each preset (top-down, isometric, third-person) is recomputed every frame from
 * the ship, so the camera always lands on a moving target. The rendered camera is
 * a convex combination of the three presets; the weights are critically damped
 * springs toward one-hot (1 for the selected view, 0 for the others). Because the
 * weights carry velocity, switching views mid-transition never stops or snaps the
 * camera: it bends smoothly toward the new view. Pitch, field of view (ortho <->
 * perspective via the dolly-zoom projection), zoom (log space), target and yaw
 * (each preset's yaw is unwrapped continuously, so blends never spin the long
 * way) are all mixed together. No cuts, ever.
 */
import { makeParams, type CamParams } from '../render/camera';
import { DEG, clamp, damp, dampAngle, wrapAngle } from '../core/math';

export const VIEW_TOP = 0;
export const VIEW_ISO = 1;
export const VIEW_THIRD = 2;
export const VIEW_NAMES = ['TOP-DOWN', 'ISOMETRIC', 'THIRD-PERSON'];

export interface Followed {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  heading: number;
  /** Hull length in world units (frames the shot). */
  length: number;
}

/** Spring stiffness (rad/s): ~95% of a view change in about a second. */
const OMEGA = 4.6;

export class CameraRig {
  mode = VIEW_ISO;
  /** Blend weights and their velocities, one per view. */
  readonly weight = [0, 1, 0];
  private wvel = [0, 0, 0];
  /** User zoom multiplier (mouse wheel) and its target. */
  zoomMul = 1;
  zoomTarget = 1;
  /** Q/E rotation in 90-degree steps, smoothed. */
  rotSteps = 0;
  private rot = 0;
  /** Smoothed ship heading the third-person camera trails behind. */
  private followYaw = 0;
  /** Velocity look-ahead (top/iso), smoothed once. */
  private leadX = 0;
  private leadY = 0;

  private presets = [makeParams(), makeParams(), makeParams()];
  /** Continuously unwrapped yaw of each preset (no 2*PI jumps). */
  private yawU = [0, 0, 0];
  private yawPrev = [NaN, NaN, NaN];
  readonly out = makeParams();

  constructor(start: Followed) {
    this.followYaw = start.heading;
  }

  /** 0..1: how settled the camera is on the selected view (HUD progress bar). */
  get progress(): number {
    return clamp(this.weight[this.mode], 0, 1);
  }

  /** True while more than one view contributes noticeably. */
  get blending(): boolean {
    return this.weight[this.mode] < 0.999;
  }

  setMode(m: number): void {
    this.mode = m;
  }

  cycle(): void {
    this.setMode((this.mode + 1) % 3);
  }

  rotate(dir: number): void {
    this.rotSteps += dir;
  }

  zoomBy(factor: number): void {
    this.zoomTarget = clamp(this.zoomTarget * factor, 0.5, 3);
  }

  private preset(mode: number, s: Followed, p: CamParams): void {
    const rot = this.rot;
    // Bigger hulls pull the camera back: framing scales with hull length.
    const size = Math.max(20, s.length);
    const fit = Math.pow(46 / size, 0.62);
    if (mode === VIEW_THIRD) {
      const yaw = this.followYaw + rot;
      const ahead = 14 + size * 0.45;
      p.tx = s.x + Math.sin(yaw) * ahead;
      p.ty = s.y + Math.cos(yaw) * ahead;
      p.tz = s.z + 2 + size * 0.09;
      p.yaw = yaw;
      p.pitch = 15 * DEG;
      p.fov = 68 * DEG;
      p.zoom = 1.7 * fit * this.zoomMul;
    } else {
      p.tx = s.x + this.leadX;
      p.ty = s.y + this.leadY;
      p.tz = s.z;
      if (mode === VIEW_TOP) {
        p.yaw = rot;
        p.pitch = 90 * DEG;
        p.fov = 34 * DEG;
        p.zoom = clamp(1.15 * Math.pow(fit, 0.75), 0.45, 1.6) * this.zoomMul;
      } else {
        p.yaw = 45 * DEG + rot;
        p.pitch = 30 * DEG;
        p.fov = 0;
        p.zoom = clamp(1.15 * Math.pow(fit, 0.75), 0.45, 1.6) * this.zoomMul;
      }
    }
  }

  update(dt: number, s: Followed): CamParams {
    this.rot = damp(this.rot, this.rotSteps * 90 * DEG, 6, dt);
    this.followYaw = dampAngle(this.followYaw, s.heading, 4.5, dt);
    this.zoomMul = Math.exp(damp(Math.log(this.zoomMul), Math.log(this.zoomTarget), 8, dt));
    this.leadX = damp(this.leadX, s.vx * 0.35, 3, dt);
    this.leadY = damp(this.leadY, s.vy * 0.35, 3, dt);

    // Spring the blend weights toward the selected view (exact critically damped step).
    const w = this.weight, v = this.wvel;
    const e = Math.exp(-OMEGA * dt);
    for (let i = 0; i < 3; i++) {
      const target = i === this.mode ? 1 : 0;
      const x0 = w[i] - target;
      const c = v[i] + OMEGA * x0;
      w[i] = target + (x0 + c * dt) * e;
      v[i] = (c - OMEGA * (x0 + c * dt)) * e;
    }
    // Keep a proper convex combination.
    let sum = 0;
    for (let i = 0; i < 3; i++) { if (w[i] < 0) w[i] = 0; sum += w[i]; }
    for (let i = 0; i < 3; i++) w[i] /= sum;
    if (w[this.mode] > 0.9995 && Math.abs(v[this.mode]) < 1e-3) {
      for (let i = 0; i < 3; i++) { w[i] = i === this.mode ? 1 : 0; v[i] = 0; }
    }

    // Live presets + continuous (unwrapped) yaw per preset.
    const out = this.out;
    for (let i = 0; i < 3; i++) {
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

    let tx = 0, ty = 0, tz = 0, yaw = 0, pitch = 0, fov = 0, logZoom = 0, wmax = 0;
    for (let i = 0; i < 3; i++) {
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
    // A gentle pull-back while views are mixed, like a crane move.
    const mixed = 1 - wmax;
    out.tx = tx;
    out.ty = ty;
    out.tz = tz;
    out.yaw = yaw;
    out.pitch = pitch;
    out.fov = fov;
    out.zoom = Math.exp(logZoom) * (1 - 0.3 * mixed);
    return out;
  }
}
