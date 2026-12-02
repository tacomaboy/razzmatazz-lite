/**
 * One camera model for every view.
 *
 * World axes: x = east, y = north, z = up. The camera looks at a target T from
 * yaw (compass direction it faces, 0 = north) and pitch (angle below the horizon,
 * 90deg = straight down).
 *
 * Projection blends orthographic and perspective with a single factor k = 1/E,
 * where E is the eye's distance behind the target plane:
 *
 *     w  = 1 + k * zc            (zc = depth relative to the target plane)
 *     sx = cx + zoom * xc / w
 *     sy = cy - zoom * yc / w
 *
 * k = 0 is a true orthographic projection, k > 0 a perspective one whose scale at
 * the target plane is always `zoom` pixels per world unit. Changing the field of
 * view therefore performs a dolly-zoom around the target, which is what lets the
 * camera glide between top-down, isometric and third-person without a cut.
 * No 3D engine, no matrices library: just this.
 */

export const NEAR_DIST = 3;

export interface CamParams {
  tx: number;
  ty: number;
  tz: number;
  yaw: number;
  pitch: number;
  /**
   * Turn about the view axis (radians, positive = the right side of the view down). Only the first-person
   * seat sets it (the eye is fixed to a banking, rolling hull); every other view leaves it 0.
   */
  roll?: number;
  /** Vertical field of view in radians; 0 = orthographic. */
  fov: number;
  /** Pixels per world unit at the target plane. */
  zoom: number;
}

export function copyParams(src: CamParams, dst: CamParams): CamParams {
  dst.tx = src.tx;
  dst.ty = src.ty;
  dst.tz = src.tz;
  dst.yaw = src.yaw;
  dst.pitch = src.pitch;
  dst.roll = src.roll ?? 0;
  dst.fov = src.fov;
  dst.zoom = src.zoom;
  return dst;
}

export function makeParams(): CamParams {
  return { tx: 0, ty: 0, tz: 0, yaw: 0, pitch: Math.PI / 2, roll: 0, fov: 0, zoom: 1 };
}

export interface Ray {
  ox: number;
  oy: number;
  oz: number;
  dx: number;
  dy: number;
  dz: number;
}

export class Camera implements CamParams {
  tx = 0;
  ty = 0;
  tz = 0;
  yaw = 0;
  pitch = Math.PI / 2;
  roll = 0;
  fov = 0;
  zoom = 1;

  // Derived basis: right (r), up (u), forward (f). The right has a z component only while the view rolls.
  rx = 1;
  ry = 0;
  rz = 0;
  ux = 0;
  uy = 1;
  uz = 0;
  fx = 0;
  fy = 0;
  fz = -1;
  /** The view's right and up before its roll (the right level); what stereo sound pans by. */
  lrx = 1;
  lry = 0;
  lux = 0;
  luy = 1;

  /** Perspective factor 1/E (0 = orthographic). */
  k = 0;
  /** Minimum valid w (near plane). */
  nearW = 0;
  /** Screen center in pixels (includes the sub-pixel snap offset). */
  cx = 0;
  cy = 0;
  W = 1;
  H = 1;
  private lastZoom = 0;
  private lastFov = -1;
  private lastYaw = 0;
  private lastPitch = 0;
  private lastRoll = 0;
  /** Frames the view has held still (pixel snapping waits for a few). */
  private stillFrames = 0;
  private lastSx = 0;
  private lastSy = 0;
  /** Effective eye position (only meaningful when k > 0). */
  eyeX = 0;
  eyeY = 0;
  eyeZ = 0;

  set(p: CamParams): void {
    copyParams(p, this);
  }

  /**
   * Widen the field of view by `kick` radians (after set(), before update(); none in a flat top-down view, which has no
   * field of view). `keepEye`: the eye stays where it is (a seat's: the cabin is built round it), the target plane
   * moving instead; else the target plane keeps its size and the eye pulls back (the chase view's dolly-zoom).
   */
  widen(kick: number, H: number, keepEye: boolean): void {
    if (!(kick > 0) || this.fov <= 1e-4) return;
    const f1 = Math.min(2.6, this.fov + kick);
    if (keepEye) {
      const k0 = (2 * this.zoom * Math.tan(this.fov / 2)) / H, k1 = (2 * this.zoom * Math.tan(f1 / 2)) / H;
      const d = 1 / k1 - 1 / k0, cp = Math.cos(this.pitch);
      this.tx += cp * Math.sin(this.yaw) * d;
      this.ty += cp * Math.cos(this.yaw) * d;
      this.tz -= Math.sin(this.pitch) * d;
    }
    this.fov = f1;
  }

  /** Recompute the basis and projection constants for a W x H framebuffer. */
  update(W: number, H: number): void {
    this.W = W;
    this.H = H;
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    this.fx = cp * sy;
    this.fy = cp * cy;
    this.fz = -sp;
    this.rx = cy;
    this.ry = -sy;
    this.ux = sp * sy;
    this.uy = sp * cy;
    this.uz = cp;
    this.rz = 0;
    this.lrx = this.rx; this.lry = this.ry; this.lux = this.ux; this.luy = this.uy;
    if (this.roll !== 0) {
      // Turn right and up about the view axis: r = c r0 - s u0, u = s r0 + c u0.
      const c = Math.cos(this.roll), s = Math.sin(this.roll);
      const r0x = this.rx, r0y = this.ry, u0x = this.ux, u0y = this.uy, u0z = this.uz;
      this.rx = c * r0x - s * u0x; this.ry = c * r0y - s * u0y; this.rz = -s * u0z;
      this.ux = s * r0x + c * u0x; this.uy = s * r0y + c * u0y; this.uz = c * u0z;
    }
    this.k = this.fov > 1e-4 ? (2 * this.zoom * Math.tan(this.fov / 2)) / H : 0;
    this.nearW = this.k * NEAR_DIST;
    if (this.k > 0) {
      const E = 1 / this.k;
      this.eyeX = this.tx - this.fx * E;
      this.eyeY = this.ty - this.fy * E;
      this.eyeZ = this.tz - this.fz * E;
    } else {
      this.eyeX = this.tx - this.fx * 1e6;
      this.eyeY = this.ty - this.fy * 1e6;
      this.eyeZ = this.tz - this.fz * 1e6;
    }
    // Snap the target plane to whole pixels so static scenery doesn't shimmer while the
    // camera pans (classic pixel-art camera snapping), but only while the view itself holds
    // still: during a zoom, turn or view change the snap offset jumps by up to a pixel every
    // frame and the whole picture shakes.
    // Changes too small to move a pixel count as still (the chase camera's tilt creeps toward the
    // ship's pitch under thrust in ever smaller steps), and snapping only comes back once the view
    // has held still for a few frames, so it can never flicker on and off frame to frame.
    const still =
      Math.abs(this.zoom - this.lastZoom) <= this.zoom * 2e-4 && Math.abs(this.fov - this.lastFov) < 1e-4 &&
      Math.abs(this.yaw - this.lastYaw) < 2e-4 && Math.abs(this.pitch - this.lastPitch) < 2e-4 &&
      Math.abs(this.roll - this.lastRoll) < 2e-4;
    // Nor while the camera travels: the ship it follows sits on the target, so snapping the world to
    // whole pixels would leave the ship on a different fraction of a pixel every frame and it would
    // shudder (worst flying flat out or in reverse). Snapping is for a view that holds still.
    const spx = this.zoom * (this.tx * this.rx + this.ty * this.ry + this.tz * this.rz);
    const spy = -this.zoom * (this.tx * this.ux + this.ty * this.uy + this.tz * this.uz);
    const travelling = Math.hypot(spx - this.lastSx, spy - this.lastSy) > 0.02;
    this.lastSx = spx;
    this.lastSy = spy;
    this.stillFrames = still && !travelling ? this.stillFrames + 1 : 0;
    const steady = this.stillFrames >= 8;
    this.lastZoom = this.zoom;
    this.lastFov = this.fov;
    this.lastYaw = this.yaw;
    this.lastPitch = this.pitch;
    this.lastRoll = this.roll;
    if (steady) {
      const px = this.zoom * (this.tx * this.rx + this.ty * this.ry + this.tz * this.rz);
      const py = -this.zoom * (this.tx * this.ux + this.ty * this.uy + this.tz * this.uz);
      this.cx = W / 2 - (px - Math.round(px));
      this.cy = H / 2 - (py - Math.round(py));
    } else {
      this.cx = W / 2;
      this.cy = H / 2;
    }
  }

  /**
   * Ray through a continuous screen position (pixel centers are at i + 0.5).
   * Points on it are P(t) = O + t * D where t is the camera-space depth zc.
   */
  rayAt(px: number, py: number, out: Ray): Ray {
    const a = (px - this.cx) / this.zoom;
    const b = -(py - this.cy) / this.zoom;
    out.ox = this.tx + a * this.rx + b * this.ux;
    out.oy = this.ty + a * this.ry + b * this.uy;
    out.oz = this.tz + a * this.rz + b * this.uz;
    out.dx = this.fx + this.k * (a * this.rx + b * this.ux);
    out.dy = this.fy + this.k * (a * this.ry + b * this.uy);
    out.dz = this.fz + this.k * (a * this.rz + b * this.uz);
    return out;
  }

  /**
   * Intersect the ray through a screen position with the horizontal plane z = planeZ.
   * Returns the depth t, or NaN if the plane is not visible along that ray.
   */
  planeDepthAt(px: number, py: number, planeZ: number, ray: Ray): number {
    this.rayAt(px, py, ray);
    if (Math.abs(ray.dz) < 1e-9) return NaN;
    const t = (planeZ - ray.oz) / ray.dz;
    if (1 + this.k * t <= this.nearW) return NaN;
    return t;
  }
}
