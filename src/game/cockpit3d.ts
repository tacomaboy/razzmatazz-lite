import type { Camera } from '../render/camera';
import { hex, mix } from '../render/color';
import { ADVANCE, glyphBits, textWidth } from '../ui/font';
import { FrameBuffer } from '../render/framebuffer';
import { CABIN_ID, MeshRaster, type MeshVertex, type Vec } from '../render/mesh';

import { SHIELD_FX, type ShieldFx } from '../render/shieldFx';
import type { StackRenderer } from '../render/stack';
import { cracks, type CockpitView } from '../ui/cockpit';
import { fx, trackFx } from '../ui/cockpit/fx';
import type { Widget } from '../ui/cockpit/kit';
import { clearScreens, dash, dashSeat, tickPages } from '../ui/cockpit/pages';
import { pictureFrame } from '../ui/cockpit/picture';
import { drawAnn, drawRadar, drawScreen, drawStrip, planOpts, screenGlass } from '../ui/cockpit/screens';
import { drawWidgetAt } from '../ui/cockpit/live';
import type { SeatView } from './seat';
import type { Ship } from './world';
import { face, type Face, type Model } from './cockpitMesh';
import { F_REF, type CockpitDesign, type CockpitGeometry } from './cockpits/kit';
import { stickPose, throttlePose, type ControlFace, type ControlPose } from './cockpitGloves';
import { FIRST_INSTRUMENT } from './cockpitInstruments';
import { armFace } from './cockpitArm';
import { BPM } from '../audio/music';
import { LAMP_COL } from '../ui/cockpit/screens';
import { sigCol, sigLevel } from '../ui/cockpit/sig';
/** The framebuffer id of the pilot's hands and controls. */
export const HAND_ID = CABIN_ID + 2;

const uv: readonly (readonly [number, number])[] = [[0,0],[1,0],[1,1],[0,1]];
const FIRE = hex(0xffac64);
/** The shield's flash: saturated cyan, and the white-cyan of its rim. */
const CYAN = hex(0x30e0ff), RIM = hex(0xd8fbff);
const cyanAt = (f: number): number => f <= 1 ? mix(hex(0x06202e), CYAN, Math.max(0, f)) : mix(CYAN, hex(0x9af4ff), Math.min(1, (f - 1) * 2));

const clamp = (f: number): number => Math.max(0, Math.min(1, f));
const band = (f: number): number => Math.round(f * 12) / 12;

/** The glass round a picture filled with its own grain (texels each side of it). */
const GRAIN_X = 26, GRAIN_Y = 20;

/**
 * Where each display's picture is pinned (cabin frame): the point of its glass seen at the middle of the largest
 * picture-shaped rectangle that fits in the glass from the rest eye. Laid on the screen pixel for pixel round
 * wherever that point is seen, the picture keeps every pixel (3 x 5 lettering whole) while its glass, toed in toward the
 * pilot, keeps its perspective round it.
 */
function pinOf(f: Face, aspect: number): Vec {
  const P = f.points.map(p => [F_REF * p[0] / p[2], -F_REF * p[1] / p[2]]);
  const inside = (x: number, y: number): boolean => {
    let s = 0;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      const c = Math.sign((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]));
      if (!c) continue;
      if (!s) s = c; else if (c !== s) return false;
    }
    return true;
  };
  let cx0 = 0, cy0 = 0;
  for (const p of P) { cx0 += p[0] / P.length; cy0 += p[1] / P.length; }
  let best = -1, bx = cx0, by = cy0;
  for (let dx = -10; dx <= 10; dx += .5) for (let dy = -8; dy <= 8; dy += .5) {
    const x = cx0 + dx, y = cy0 + dy;
    let lo = 0, hi = 200;
    for (let k = 0; k < 24; k++) {
      const m = (lo + hi) / 2, h = m * aspect;
      if (inside(x - m, y - h) && inside(x + m, y - h) && inside(x + m, y + h) && inside(x - m, y + h)) lo = m; else hi = m;
    }
    if (lo > best) { best = lo; bx = x; by = y; }
  }
  // (The ray from the eye through that pixel, onto the glass's plane.)
  const [a] = f.points, n = f.normal;
  const dir: Vec = [bx / F_REF, -by / F_REF, 1];
  const t = (n[0]*a[0] + n[1]*a[1] + n[2]*a[2]) / (n[0]*dir[0] + n[1]*dir[1] + n[2]*dir[2]);
  return [dir[0] * t, dir[1] * t, dir[2] * t];
}
/**
 * A wide window shows past the 480-pixel rest view the designs are built for, where the lower corners would open onto
 * nothing. Carry each side's lowest cabin panel on outward: from where the rest view's edge stops being covered (going up
 * from the bottom), a flat panel in that face's colour, set just behind it, out to well past any screen's edge. It
 * starts outside the rest view, so a 480-wide frame is unchanged.
 */
function wideSkirts(base: Model): Face[] {
  const view = base.map(f => f.points.every(p => p[2] > .08) ? f.points.map(p => [p[0] * F_REF / p[2], -p[1] * F_REF / p[2]]) : null);
  const inside = (poly: number[][], x: number, y: number): boolean => {
    let inn = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inn = !inn;
    }
    return inn;
  };
  /** The nearest face covering screen point (x, y), and its depth there. */
  const cover = (x: number, y: number): { f: Face; z: number } | null => {
    let best: { f: Face; z: number } | null = null;
    view.forEach((poly, i) => {
      if (!poly || !inside(poly, x, y)) return;
      const f = base[i], n = f.normal, a = f.points[0], d: Vec = [x / F_REF, -y / F_REF, 1];
      const den = n[0] * d[0] + n[1] * d[1] + n[2] * d[2];
      if (Math.abs(den) < 1e-6) return;
      const z = (n[0] * a[0] + n[1] * a[1] + n[2] * a[2]) / den;
      if (z > 0 && (!best || z < best.z)) best = { f, z };
    });
    return best;
  };
  const out: Face[] = [];
  for (const s of [-1, 1]) {
    const x = s * 238;
    if (!cover(x, 134)) continue;
    let top = 134;
    while (top > 0 && cover(x, top - 1)) top--;
    const hit = cover(x, Math.min(134, top + 3));
    if (!hit) continue;
    const z = hit.z * 1.02, pt = (px: number, py: number): Vec => [px * z / F_REF, -py * z / F_REF, z];
    const x0 = s * 241, x1 = s * 2400;
    const points = s < 0 ? [pt(x1, top), pt(x0, top), pt(x0, 2400), pt(x1, 2400)] : [pt(x0, top), pt(x1, top), pt(x1, 2400), pt(x0, 2400)];
    const mesh: Model = [];
    face(mesh, points, hit.f.color);
    if (mesh[0].normal[2] > 0) mesh[0].normal = [-mesh[0].normal[0], -mesh[0].normal[1], -mesh[0].normal[2]];
    out.push(mesh[0]);
  }
  return out;
}

interface PreparedCockpit extends CockpitGeometry {
  style: CockpitDesign['style'];
  pictureSize: CockpitDesign['pictureSize'];
  base: Model;
  glass: Model;
  displays: Model;
  pins: Vec[];
}

const prepared = new WeakMap<CockpitDesign, PreparedCockpit>();
function prepare(design: CockpitDesign): PreparedCockpit {
  const existing = prepared.get(design);
  if (existing) return existing;
  const geometry = design.build();
  // Spill is cached on faces by the renderer. Keep it local if seats share a piece of geometry.
  const base = geometry.cabin.filter(f => !f.glass && f.screen < 0).map(f => ({ ...f }));
  base.push(...wideSkirts(base));
  const glass = geometry.cabin.filter(f => f.glass);
  const displays = geometry.cabin.filter(f => !f.glass && f.screen >= 0);
  const pins: Vec[] = [];
  const [w, h] = design.pictureSize;
  for (const f of displays) {
    const ins = geometry.instruments[f.screen - FIRST_INSTRUMENT];
    pins[f.screen] = pinOf(f, ins ? ins.h / ins.w : f.screen === 2 ? 1 : h / w);
  }
  const { stick, stickFire, throttle, fixed } = geometry.controls;
  const copy = (model: ControlFace[]): ControlFace[] => model.map(f => ({ ...f }));
  const controls = { ...geometry.controls, stick: copy(stick), stickFire: copy(stickFire), throttle: copy(throttle), fixed: copy(fixed) };
  const result = { ...geometry, controls, style: design.style, pictureSize: design.pictureSize, base, glass, displays, pins };
  prepared.set(design, result);
  return result;
}

/** Where the cockpit's time goes (ms, summed over the frames drawn since the last reset): tools/gallery/cockpit3d.ts. */
export const cockpitStats = { frames: 0, bow: 0, screens: 0, instruments: 0, controls: 0, cabin: 0, displays: 0, sight: 0 };

/** The cabin is bolted to the helm's rest pose. The eye is free to move independently. */
export class Cockpit3d {
  private fb: FrameBuffer;
  private cam: Camera;
  private raster: MeshRaster;
  private design!: PreparedCockpit;
  /** The two screens' textures (a picture with its glass's grain round it) and the radar's disc. */
  private textures: FrameBuffer[];
  private widgets: Widget[] = [0, 1].map(i => ({ layer: 1, kind: i ? 'right' : 'left', x: 0, y: 0, w: 0, h: 0, a: 0, b: 0 }));
  /** The glass round each picture (flat, past its texture). */
  private glassInk = [0, 0, 0];
  private trans = new Float64Array(12);
  private verts: MeshVertex[] = Array.from({ length: 32 }, () => ({ x: 0, y: 0, z: 0, u: 0, v: 0 }));
  private sun = [0, 0, 0];
  private flash = [0, 0, 0];
  private blast = [0, 0, 0];
  private flashPower = 0;
  /** How long ago the strongest ripple struck (s): the impact's arc on the glass shows for its first frames. */
  private flashAge = 1;
  /** The fill light: more under a sun high over her deck. */
  private fill = .5;
  /** Lighting her bow (outside the canopy), not the cabin. */
  private outdoor = false;
  private blastPower = 0;
  private localEye = [0, 0, 0];
  private blastAt = -Infinity;
  private blastPos = [0, 0, 0];
  private blastStrength = 0;
  private axes = new Array<number>(9);
  /** Live status lamp colours in slots 1 through 4, and signal jewel colours in slots 5 through 8. */
  private lamps = new Uint32Array(8);
  private fade = 1;
  private pose: ControlPose = { dx: 0, dy: 0, dz: 0, roll: 0, pitch: 0 };
  /** Where the combiner's glass is seen this frame (stamped with stampN), and the pixels under the pipper. */
  private stamp = new Uint16Array(0);
  private stampN = 0;
  private keep = new Uint32Array(0);
  private sightWidget: Widget = { layer: 1, kind: 'sight', x: 0, y: 0, w: 0, h: 0, a: 0, b: 0 };
  /** The hull's nose (world), the ship's axes. */
  private hullAxes = new Array<number>(9);
  private scr = [0, 0];
  private seatBasis = new Array<number>(9);
  /** The last frame's sight (tools/mp/views.ts): where the ring's middle was seen, and whether on the combiner's glass. */
  readonly probe = { ringX: 0, ringY: 0, ringOn: false, ringWhole: false };
  /** Where each small instrument's picture was laid this frame (tools/mp/views.ts): x, y, w, h (w 0: not drawn). */
  private instrumentRects = new Int16Array(0);
  get instRects(): Int16Array { return this.instrumentRects; }
  get instruments(): CockpitGeometry['instruments'] { return this.design?.instruments ?? []; }
  readonly radarRect = new Int16Array(4);
  private instWidget: Widget = { layer: 1, kind: 'ann', x: 0, y: 0, w: 0, h: 0, a: 0, b: 0 };
  /** Each small instrument's glass colour round its picture. */
  private instInk: number[] = [];

  /** A screen's picture as it was drawn this frame (tools/mp/views.ts): its texture and where in it the picture is. */
  picture(side: number): { tex: FrameBuffer; x: number; y: number; w: number; h: number } {
    const s = this.widgets[side];
    return { tex: this.textures[side], x: s.x, y: s.y, w: s.w, h: s.h };
  }

  /** The radar's pinned texture, including its transparent corners. */
  get radarPicture(): FrameBuffer { return this.textures[2]; }

  /** A small instrument's picture as it was drawn this frame (tools/mp/views.ts). */
  instrument(k: number): FrameBuffer { return this.textures[FIRST_INSTRUMENT + k]; }

  constructor(fb: FrameBuffer, cam: Camera) {
    this.fb = fb;
    this.cam = cam;
    this.raster = new MeshRaster(fb, cam);
    this.textures = [0, 1, 2].map(() => new FrameBuffer());
  }

  private use(design: CockpitDesign): void {
    const cabin = prepare(design);
    if (this.design === cabin) return;
    this.design = cabin;
    this.textures.length = FIRST_INSTRUMENT;
    this.instrumentRects = new Int16Array(cabin.instruments.length * 4);
    this.instInk = cabin.instruments.map(() => hex(cabin.style.screen));
    // The largest convex pane sets the size of the vertex scratch space.
    const n = Math.max(cabin.combiner.length, ...cabin.cabin.map(f => f.points.length), ...cabin.bow.map(f => f.points.length));
    while (this.verts.length < n) this.verts.push({ x: 0, y: 0, z: 0, u: 0, v: 0 });
    for (const ins of cabin.instruments) {
      const t = new FrameBuffer();
      t.resize(ins.w, ins.h);
      this.textures.push(t);
    }
  }

  explosion(x: number, y: number, z: number, now: number, strength: number): void {
    if (now >= this.blastAt && strength < this.blastStrength * clamp(1 - (now - this.blastAt) / .22)) return;
    this.blastPos[0] = x; this.blastPos[1] = y; this.blastPos[2] = z;
    this.blastAt = now;
    this.blastStrength = strength;
  }

  /** The pictures' sizes for this framebuffer: the cabin is seen larger or smaller with the rows, and so are they. */
  private sizeTextures(scale: number): void {
    const [pw, ph] = this.design.pictureSize;
    const w = Math.max(Math.min(pw, 40), Math.round(pw * scale)), h = Math.max(Math.min(ph, 24), Math.round(ph * scale));
    const d = Math.max(21, Math.round(this.design.radar.diameter * scale) | 1);
    for (let i = 0; i < 2; i++) {
      const s = this.widgets[i];
      s.x = GRAIN_X; s.y = GRAIN_Y; s.w = w; s.h = h;
      if (this.textures[i].width !== w + 2 * GRAIN_X || this.textures[i].height !== h + 2 * GRAIN_Y) this.textures[i].resize(w + 2 * GRAIN_X, h + 2 * GRAIN_Y);
    }
    if (this.textures[2].width !== d) this.textures[2].resize(d, d);
  }

  /** A cabin point (cabin frame) where it is seen this frame: screen x, y in `scr`. False when behind the eye. */
  private project(p: Vec): boolean {
    const t = this.trans, cam = this.cam;
    const x = t[0]*p[0]+t[3]*p[1]+t[6]*p[2]+t[9], y = t[1]*p[0]+t[4]*p[1]+t[7]*p[2]+t[10], z = t[2]*p[0]+t[5]*p[1]+t[8]*p[2]+t[11];
    const w = 1 + cam.k * z;
    if (w <= cam.k * .05) return false;
    this.scr[0] = cam.cx + cam.zoom * x / w;
    this.scr[1] = cam.cy - cam.zoom * y / w;
    return true;
  }

  /** The cabin's frame this frame: the transform into the camera, the eye in the cabin, the scene's light on it. */
  private frame(seat: SeatView, ship: Ship, stacks: StackRenderer, shields: ShieldFx, now: number): void {
    const B = seat.basis;
    for (let i = 0; i < 9; i++) this.seatBasis[i] = B[i];
    const ex = seat.hx, ey = seat.hy, ez = seat.hz - seat.recoil * .04 * seat.reach;
    const cam = this.cam, t = this.trans;
    const ox = seat.eye.x - B[0] * ex - B[3] * ey - B[6] * ez - cam.tx;
    const oy = seat.eye.y - B[1] * ex - B[4] * ey - B[7] * ez - cam.ty;
    const oz = seat.eye.z - B[2] * ex - B[5] * ey - B[8] * ez - cam.tz;
    for (let i = 0; i < 9; i += 3) {
      t[i] = B[i]*cam.rx + B[i+1]*cam.ry + B[i+2]*cam.rz;
      t[i+1] = B[i]*cam.ux + B[i+1]*cam.uy + B[i+2]*cam.uz;
      t[i+2] = B[i]*cam.fx + B[i+1]*cam.fy + B[i+2]*cam.fz;
    }
    t[9] = ox*cam.rx + oy*cam.ry + oz*cam.rz;
    t[10] = ox*cam.ux + oy*cam.uy + oz*cam.uz;
    t[11] = ox*cam.fx + oy*cam.fy + oz*cam.fz;
    const eyeX = cam.eyeX - cam.tx - ox, eyeY = cam.eyeY - cam.ty - oy, eyeZ = cam.eyeZ - cam.tz - oz;
    for (let i = 0; i < 3; i++) this.localEye[i] = B[3*i]*eyeX + B[3*i+1]*eyeY + B[3*i+2]*eyeZ;
    this.direction(this.sun, B, stacks.lx, stacks.ly, stacks.lz);
    const A = stacks.axes(ship.inst, this.hullAxes);
    this.fill = .54 + .1 * Math.max(0, stacks.lx * A[6] + stacks.ly * A[7] + stacks.lz * A[8]);
    this.shieldLight(seat, ship, stacks, shields, now);
    this.blastPower = now >= this.blastAt ? this.blastStrength * clamp(1 - (now - this.blastAt) / .22) : 0;
    if (this.blastPower) this.direction(this.blast, B, this.blastPos[0] - seat.eye.x, this.blastPos[1] - seat.eye.y, this.blastPos[2] - seat.eye.z);
  }

  /**
   * The fine bow under the glass, drawn with her hull right after it (SeatView.drawOwn leaves her nose
   * out using the design's cut box), with her hull's id, depth tested with the world, in the outdoor light: nothing out there throws the
   * light back into the shade, so it takes half the cabin's fill and a harder sun, and its facets stand apart in any
   * light. Always whole, also while the view glides into the seat (dithered as her hull is when she is cloaked).
   */
  drawBow(design: CockpitDesign, seat: SeatView, ship: Ship, stacks: StackRenderer, shields: ShieldFx, now: number): void {
    if (this.cam.k <= 0) return;
    this.use(design);
    this.frame(seat, ship, stacks, shields, now);
    this.fade = ship.cloaked ? .35 : 1;
    this.outdoor = true;
    const t0 = performance.now();
    this.raster.id = ship.inst.id;
    this.raster.minDepth = this.design.bowNear - 1 / this.cam.k;
    this.drawModel(this.design.bow);
    cockpitStats.bow += performance.now() - t0;
    this.raster.minDepth = -Infinity;
    this.raster.id = CABIN_ID;
    this.outdoor = false;
  }

  draw(design: CockpitDesign, v: CockpitView, seat: SeatView, ship: Ship, stacks: StackRenderer, shields: ShieldFx, now: number, fade = 1): void {
    clearScreens();
    if (fade <= 0 || this.cam.k <= 0) return;
    this.use(design);
    const d = this.design;
    this.fade = fade;
    this.frame(seat, ship, stacks, shields, now);

    const S = cockpitStats;
    let t0 = performance.now(), t1 = t0;
    S.frames++;
    if (fade >= 1) {
      dashSeat(v.cls, false, this.fb.width < 340);
      tickPages(v.dt ?? 0);
      trackFx(v, this.fb.width, this.fb.height);
      pictureFrame();
      if (fx.crackN) cracks(this.fb);
      this.sizeTextures(this.fb.height / (2 * Math.tan(seat.eye.fov / 2)) / F_REF);
      for (let i = 0; i < 2; i++) {
        const tex = this.textures[i], g = screenGlass(v.race, i, this.design.style), tw = tex.width, c = tex.color;
        // (The glass round the picture in the picture's own grain, so the two are one glass.)
        for (let y = 0, k = 0; y < tex.height; y++)
          for (let x = 0; x < tw; x++, k++) c[k] = (g.rows && !(y & 1)) || !((x + y) & 3) ? g.glass2 : g.glass;
        this.glassInk[i] = g.glass;
        // (Her plan at a whole-number scale: crisp, not averaged to mush.)
        planOpts.crisp = true;
        drawScreen(tex, this.widgets[i], v, this.design.style, i, 0, 0, false, false);
        planOpts.crisp = false;
      }
      const radar = this.textures[2], r = (radar.width - 1) / 2;
      radar.color.fill(0);
      drawRadar(radar, v, r, r, r - .5, d.radar.grid, d.radar.mark, d.radar.glass);
      t1 = performance.now(); S.screens += t1 - t0; t0 = t1;
      this.paintInstruments(v);
      t1 = performance.now(); S.instruments += t1 - t0; t0 = t1;
    }
    t1 = performance.now(); S.screens += t1 - t0; t0 = t1;
    this.lamps[0] = d.statusLamps[0][v.shield > 0 ? 1 : 0];
    this.lamps[1] = d.statusLamps[1][v.boost > .1 ? 1 : 0];
    this.lamps[2] = d.statusLamps[2][v.lock?.done ? 1 : 0];
    this.lamps[3] = d.statusLamps[3][v.comm ? 1 : 0];
    this.lamps.fill(0, 4);
    {
      // The jewel row: each lamp its signal's colour and rhythm (cockpit/sig.ts), a dim glass of it when quiet.
      const beat = v.beat ?? v.time * (BPM / 60), dark = hex(0x1a120a), glow = hex(this.design.style.glow);
      for (const j of d.jewels) {
        const sv = v.sig ? v.sig[j.sig] : 0, lv = sigLevel(sv, v.time, beat, v.pulse !== false), c = LAMP_COL[sigCol(sv)] || glow;
        this.lamps[j.ink - 1] = lv > 0 ? mix(mix(dark, c, .25), c, lv) : mix(dark, c, .25);
      }
    }
    const steer = Math.max(-1, Math.min(1, v.steer ?? v.turn ?? 0));
    const set = Math.max(-1, Math.min(1.2, (v.set ?? v.speed) / Math.max(1, v.top)));
    const P = this.pose, controls = d.controls;
    this.raster.id = HAND_ID;
    stickPose(steer, v.thrust ?? 0, P, controls.stickPivot);
    this.drawModel(v.firing ? controls.stickFire : controls.stick, P.dx, P.dy, P.dz, P.roll, P.pitch);
    throttlePose(set, P, controls.throttlePivot);
    this.drawModel(controls.throttle, P.dx, P.dy, P.dz, P.roll, P.pitch);
    this.drawModel(controls.fixed);
    this.raster.id = CABIN_ID;
    t1 = performance.now(); S.controls += t1 - t0; t0 = t1;
    this.drawModel(d.base);
    t1 = performance.now(); S.cabin += t1 - t0; t0 = t1;
    this.drawDisplays();
    this.placards();
    t1 = performance.now(); S.displays += t1 - t0; t0 = t1;
    this.drawModel(d.glass);
    this.sight(v, ship, stacks);
    this.rim();
    // (A sun from the side or ahead rims what faces it; one from behind the seat does not.)
    const S2 = this.sun, raking = clamp((S2[2] + .35) / .5) * clamp(1 - Math.abs(S2[1]) * .6);
    if (raking > .05) this.rim(S2, .85 * raking, d.light.sunRim, false);
    this.impact();
    S.sight += performance.now() - t0;
  }

  /**
   * The gunsight on the combiner: the glass is clear (space stays its own black through it; what is brighter than the
   * sky takes a faint tint of the sight's light, as a combiner's coating does), and on it, at infinity on the nose's
   * line (where the guns point, so it does not move as the head does), a dotted ring with four ticks and the live
   * pipper (it closes as the lock builds and burns red with the lock held in the guns' arc), clipped to the glass.
   * The projector's face under it shows the beat strip.
   */
  /** The sight's flash on a kill of the pilot's own, 1 fading to 0 (game/juice.ts; main.ts sets it). */
  killFlash = 0;

  private sight(v: CockpitView, ship: Ship, stacks: StackRenderer): void {
    const fb = this.fb, W = fb.width, H = fb.height, n = W * H, R = this.raster;
    if (this.stamp.length !== n) { this.stamp = new Uint16Array(n); this.stampN = 0; }
    if (++this.stampN > 65000) { this.stamp.fill(0); this.stampN = 1; }
    const mark = this.stampN, st = this.stamp, V = this.verts, t = this.trans, g = this.design.combiner;
    for (let i = 0; i < g.length; i++) {
      const [x, y, z] = g[i], p = V[i];
      p.x = t[0]*x+t[3]*y+t[6]*z+t[9]; p.y = t[1]*x+t[4]*y+t[7]*z+t[10]; p.z = t[2]*x+t[5]*y+t[8]*z+t[11];
    }
    R.stamp = st; R.stampValue = mark;
    for (let i = 1; i < g.length - 1; i++) R.triangle(V[0], V[i], V[i + 1], 0);
    R.stamp = null;
    const color = fb.color, glow = hex(this.design.style.glow), cam = this.cam;
    // (Only the glass's box on the screen is looked at.)
    let bx0 = W, by0 = H, bx1 = 0, by1 = 0;
    for (let i = 0; i < g.length; i++) {
      const p = V[i], w = 1 + cam.k * p.z;
      if (w <= 0) { bx0 = 0; by0 = 0; bx1 = W; by1 = H; break; }
      const sx = cam.cx + cam.zoom * p.x / w, sy = cam.cy - cam.zoom * p.y / w;
      bx0 = Math.min(bx0, sx); bx1 = Math.max(bx1, sx); by0 = Math.min(by0, sy); by1 = Math.max(by1, sy);
    }
    bx0 = Math.max(0, Math.floor(bx0) - 1); by0 = Math.max(0, Math.floor(by0) - 1);
    bx1 = Math.min(W - 1, Math.ceil(bx1) + 1); by1 = Math.min(H - 1, Math.ceil(by1) + 1);
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let y = by0; y <= by1; y++) for (let x = bx0, i = y * W + bx0; x <= bx1; x++, i++) {
      if (st[i] !== mark) continue;
      const c = color[i];
      if ((c & 255) * 3 + ((c >> 8) & 255) * 6 + ((c >> 16) & 255) > 560) color[i] = mix(c, glow, .1);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    this.probe.ringOn = this.probe.ringWhole = false;
    if (x1 < x0 || this.fade < 1) return;
    // The nose's line at infinity: her nose (world) in the cabin's frame, then the camera's.
    const A = stacks.axes(ship.inst, this.hullAxes), B = this.trans;
    const nx = A[3], ny = A[4], nz = A[5];
    const S = this.seatBasis;
    const lx = S[0]*nx + S[1]*ny + S[2]*nz, ly = S[3]*nx + S[4]*ny + S[5]*nz, lz = S[6]*nx + S[7]*ny + S[8]*nz;
    const cx = B[0]*lx + B[3]*ly + B[6]*lz, cy = B[1]*lx + B[4]*ly + B[7]*lz, cz = B[2]*lx + B[5]*ly + B[8]*lz;
    if (cz <= .05) return;
    const bx = cam.cx + cam.zoom * cx / (cam.k * cz), by = cam.cy - cam.zoom * cy / (cam.k * cz);
    {
      const px = Math.round(bx), py = Math.round(by), P = this.probe;
      P.ringX = bx; P.ringY = by; P.ringOn = px >= 0 && py >= 0 && px < W && py < H && st[py * W + px] === mark;
    }
    const r = Math.round(H * .056);
    {
      // (The whole ring: its four extremes, a tick's length out, on the glass too.)
      const on = (x: number, y: number): boolean => { x = Math.round(x); y = Math.round(y); return x >= 0 && y >= 0 && x < W && y < H && st[y * W + x] === mark; };
      this.probe.ringWhole = on(bx - r, by) && on(bx + r, by) && on(bx, by - r) && on(bx, by + r);
    }
    const put = (x: number, y: number, a: number): void => {
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      const i = y * W + x;
      if (st[i] === mark) color[i] = mix(color[i], glow, a);
    };
    for (let k = 0; k < 72; k++) { const a = k / 72 * Math.PI * 2; if (k % 6 < 4) put(bx + Math.cos(a) * r, by + Math.sin(a) * r, k % 6 < 2 ? .6 : .38); }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let d = r + 2; d < r + 6; d++) put(bx + dx * d, by + dy * d, .55);
    // A kill of the pilot's own: the ring blazes white on the glass and a second one flies out of it.
    if (this.killFlash > 0.02) {
      const hot = hex(0xffffff), f = this.killFlash;
      // (A thick white ring where the sight's own is, a second flying out of it, and four sparks inside.)
      for (const [rr, a] of [[r, Math.min(1, f * 1.5)], [r + 1, Math.min(1, f * 1.5)], [r + 2 + Math.round((1 - f) * 12), f * .9]]) {
        for (let k = 0; k < 160; k++) {
          const t = k / 160 * Math.PI * 2, x = Math.round(bx + Math.cos(t) * rr), y = Math.round(by + Math.sin(t) * rr);
          if (x >= 0 && y >= 0 && x < W && y < H && st[y * W + x] === mark) color[y * W + x] = mix(color[y * W + x], hot, a);
        }
      }
      for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) for (let d = 2; d < r * 0.7; d++) {
        const x = Math.round(bx + dx * d), y = Math.round(by + dy * d);
        if (x >= 0 && y >= 0 && x < W && y < H && st[y * W + x] === mark) color[y * W + x] = mix(color[y * W + x], hot, f * .9);
      }
    }
    // The pipper (the live sight widget), kept to the glass: what it drew off the glass is put back.
    const pr = Math.max(3, Math.round(H * .018)), box = pr + 7;
    const kx0 = Math.max(0, Math.round(bx) - box), ky0 = Math.max(0, Math.round(by) - box);
    const kx1 = Math.min(W, Math.round(bx) + box + 1), ky1 = Math.min(H, Math.round(by) + box + 1);
    const kw = Math.max(0, kx1 - kx0), kh = Math.max(0, ky1 - ky0);
    if (this.keep.length < kw * kh) this.keep = new Uint32Array(kw * kh);
    for (let y = 0; y < kh; y++) for (let x = 0; x < kw; x++) this.keep[y * kw + x] = color[(ky0 + y) * W + kx0 + x];
    let sy = by + r + 30, sw = 8;
    if (this.project(this.design.projector)) { sy = this.scr[1]; sw = Math.max(6, Math.round(H * .03)); }
    const s = this.sightWidget;
    s.x = Math.round(bx); s.y = Math.round(by); s.w = sw; s.h = Math.round(sy - by); s.a = pr;
    // (The beat strip goes on the projector's face only when that is where it is seen.)
    if (!this.project(this.design.projector)) s.h = 9999;
    drawWidgetAt(fb, v, s, this.design.style);
    for (let y = 0; y < kh; y++) for (let x = 0; x < kw; x++) {
      const i = (ky0 + y) * W + kx0 + x;
      if (st[i] !== mark) color[i] = this.keep[y * kw + x];
    }
  }

  /**
   * The screens and the radar: each picture laid on its glass pixel for pixel, its top left where its pin is seen this
   * frame, clipped to the glass (the bezel and the housing in front of it hide the rest as the head moves).
   */
  private placards(): void {
    if (this.fade < 1) return;
    for (const { at, text, ink, bevel } of this.design.placards) this.engrave(at, text, ink, bevel);
    for (const { at, label, inkColor, bevel } of this.design.jewels) this.engrave(at, label, inkColor, bevel);
  }

  /** Letters cut into the cabin's metal at a point (only on cabin pixels: a hand in front hides them), a bevel under each. */
  private engrave(at: Vec, text: string, ink: number, highlight: number): void {
    const { width, height, ids, color } = this.fb;
    if (!this.project(at)) return;
    const cx = Math.floor(this.scr[0]), cy = Math.floor(this.scr[1]);
    if (cx < 0 || cx >= width || cy < 0 || cy >= height || ids[cy * width + cx] !== CABIN_ID) return;
    const left = cx - (textWidth(text) >> 1);
    // Paint the lower bevel first so the engraving wins where adjacent rows meet.
    for (const dy of [1, 0]) {
      for (let i = 0; i < text.length; i++) {
        const bits = glyphBits(text[i]);
        for (let row = 0; row < 5; row++) {
          const y = cy - 2 + row + dy;
          if (y < 0 || y >= height) continue;
          for (let col = 0; col < 3; col++) {
            const x = left + i * ADVANCE + col, pixel = y * width + x;
            if (x >= 0 && x < width && ids[pixel] === CABIN_ID && (bits & (1 << (14 - row * 3 - col)))) {
              color[pixel] = dy ? highlight : ink;
            }
          }
        }
      }
    }
  }

  /**
   * The small instruments' pictures (game/cockpitInstruments.ts), each the painted dash's own: the annunciator
   * (screens.ts drawAnn), the ARM / SPC plate (cockpitArm.ts, its bar live.ts's), the nav map (live.ts nav) and the speed
   * strip (screens.ts drawStrip).
   */
  private paintInstruments(v: CockpitView): void {
    const s = this.instWidget, instruments = this.design.instruments, glass = hex(this.design.style.screen);
    for (let k = 0; k < instruments.length; k++) {
      const ins = instruments[k], tex = this.textures[FIRST_INSTRUMENT + k];
      s.x = 0; s.y = 0; s.w = tex.width; s.h = tex.height; s.a = 0; s.b = 0;
      tex.color.fill(glass);
      this.instInk[k] = glass;
      switch (ins.kind) {
        case 'ann': s.kind = 'ann'; s.a = 6; s.b = 3; drawAnn(tex, s, v, this.design.style, 0, 0); break;
        case 'strip': {
          s.kind = 'strip';
          drawStrip(tex, s, v, this.design.style, 0, 0);
          this.instInk[k] = screenGlass(v.race, 1, this.design.style).glass;
          break;
        }
        case 'nav': s.kind = 'nav'; drawWidgetAt(tex, v, s, this.design.style); break;
        case 'arm': armFace(tex, v, this.design.style, hex(ins.ground ?? this.design.style.screen)); this.instInk[k] = tex.color[0]; break;
      }
    }
  }

  private drawDisplays(): void {
    const R = this.raster, live = this.fade >= 1;
    this.instRects.fill(0);
    this.radarRect.fill(0);
    for (const f of this.design.displays) {
      const i = f.screen, tex = this.textures[i];
      if (!live) { if (i !== 2) this.drawFace(f, this.design.displayOff); continue; }
      if (!this.project(this.design.pins[i])) continue;
      if (i >= FIRST_INSTRUMENT) {
        const k = i - FIRST_INSTRUMENT, w = tex.width, h = tex.height;
        const x = Math.round(this.scr[0] - w / 2), y = Math.round(this.scr[1] - h / 2);
        R.pinX = x; R.pinY = y;
        this.drawFace(f, this.instInk[k], tex);
        R.pinX = R.pinY = NaN;
        this.instRects[k * 4] = x; this.instRects[k * 4 + 1] = y; this.instRects[k * 4 + 2] = w; this.instRects[k * 4 + 3] = h;
        continue;
      }
      const w = i < 2 ? this.widgets[i].w : tex.width, h = i < 2 ? this.widgets[i].h : tex.height;
      const x = Math.round(this.scr[0] - w / 2), y = Math.round(this.scr[1] - h / 2);
      R.pinX = i < 2 ? x - GRAIN_X : x;
      R.pinY = i < 2 ? y - GRAIN_Y : y;
      this.drawFace(f, i < 2 ? this.glassInk[i] : this.design.radar.ground, tex);
      R.pinX = R.pinY = NaN;
      if (i < 2) { dash.rects[i * 4] = x; dash.rects[i * 4 + 1] = y; dash.rects[i * 4 + 2] = w; dash.rects[i * 4 + 3] = h; }
      else { this.radarRect[0] = x; this.radarRect[1] = y; this.radarRect[2] = w; this.radarRect[3] = h; }
    }
  }

  /** One face as it stands (no light: a display's glass). */
  private drawFace(f: Face, color: number, texture?: FrameBuffer): void {
    const t = this.trans, V = this.verts;
    for (let i = 0; i < f.points.length; i++) {
      const [x,y,z] = f.points[i], p = V[i];
      p.x = t[0]*x+t[3]*y+t[6]*z+t[9];
      p.y = t[1]*x+t[4]*y+t[7]*z+t[10];
      p.z = t[2]*x+t[5]*y+t[8]*z+t[11];
      p.u = uv[i & 3][0]; p.v = uv[i & 3][1];
    }
    for (let i = 1; i < f.points.length-1; i++) this.raster.triangle(V[0], V[i], V[i+1], color, texture, 0, this.fade);
  }

  private direction(out: number[], b: number[], x: number, y: number, z: number): void {
    const d = Math.hypot(x, y, z) || 1;
    for (let i = 0; i < 3; i++) out[i] = (b[3*i]*x + b[3*i+1]*y + b[3*i+2]*z) / d;
  }

  private shieldLight(seat: SeatView, ship: Ship, stacks: StackRenderer, shields: ShieldFx, now: number): void {
    this.flashPower = 0;
    const sh = shields.live(ship, now);
    if (!sh) return;
    const a = stacks.axes(ship.inst, this.axes);
    for (const r of sh.ripples) {
      const age = now - r.t0;
      const f = age < 0 ? 0 : clamp(1 - age / (SHIELD_FX.life * .65));
      const power = f * f * r.power;
      if (power <= this.flashPower) continue;
      this.flashPower = power;
      this.flashAge = age;
      this.direction(this.flash, seat.basis, a[0]*r.x+a[3]*r.y+a[6]*r.z, a[1]*r.x+a[4]*r.y+a[7]*r.z, a[2]*r.x+a[5]*r.y+a[8]*r.z);
    }
  }

  /**
   * A face's colour in the scene's light (cabin frame: its centre and normal). The level: the fill (the light the cabin
   * throws back on itself, more under a sun high over her deck), a step up as soon as the sun reaches the face and more
   * full on, a little sky on faces turned up; in banded steps, shaded in the design's palette. Then the screens' and
   * lamps' glow on the faces near them, the shield's flash from its side, a blast's fire.
   */
  private light(color: number, x: number, y: number, z: number, nx: number, ny: number, nz: number, still: Face | null = null): number {
    const eye = this.localEye;
    if ((eye[0]-x)*nx + (eye[1]-y)*ny + (eye[2]-z)*nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const S = this.sun, sd = nx*S[0] + ny*S[1] + nz*S[2];
    const lv = this.outdoor ? this.fill * .55 + (sd > 0 ? .2 + .62*sd : 0) + .05*Math.max(0, ny) : this.fill + (sd > 0 ? .14 + .5*sd : 0) + .08*Math.max(0, ny);
    let fl = 0;
    if (this.flashPower) {
      // The shield's flash: what stands on the hit's side takes it outright, more as it faces the hit; the middle a
      // little; the far side nothing.
      const F = this.flash, d = Math.hypot(x, y, z) || 1;
      const side = clamp(((x*F[0] + y*F[1] + z*F[2]) / d + .12) / .45);
      fl = clamp(this.flashPower * 2.4 * side * Math.sqrt(side) * (.55 + .45*Math.max(0, nx*F[0] + ny*F[1] + nz*F[2])));
    }
    let out = this.design.light.shade(hex(color), band(lv));
    if (this.outdoor) {
      if (fl > .04) out = mix(out, cyanAt(Math.min(1.35, band(lv) + .35)), band(fl));
      return out;
    }
    // (The screens' and lamps' glow on a face: where they are does not move, so a still face's is worked out once.)
    let spill = still?.spill ?? -1, lampF = still?.lampF;
    if (spill < 0 || !lampF) {
      spill = 0;
      for (const p of this.design.screenLights) {
        const dx = p[0]-x, dy = p[1]-y, dz = p[2]-z;
        const d2 = dx*dx + dy*dy + dz*dz;
        spill += (.23 + Math.max(0, (nx*dx+ny*dy+nz*dz) / Math.sqrt(d2 + .02))) * .075 / (.19 + d2);
      }
      lampF = this.design.lampLights.map(p => { const dx = p[0]-x, dy = p[1]-y, dz = p[2]-z; return Math.round(.015 / (.08 + dx*dx+dy*dy+dz*dz) * 24) / 24; });
      if (still) { still.spill = spill; still.lampF = lampF; }
    }
    for (let i = 0; i < lampF.length; i++) if (lampF[i]) out = mix(out, this.lamps[i], lampF[i]);
    if (spill > .043) out = mix(out, this.design.light.spill, Math.min(.31, band(spill)));
    // (A flash, not a tint: toward a saturated cyan some four levels brighter than the face stood, all the way on
    // the faces nearest the hit and turned to it.)
    if (fl > .04) out = mix(out, cyanAt(Math.min(1.35, band(lv) + .35)), band(fl));
    if (this.blastPower) {
      const B = this.blast;
      out = mix(out, FIRE, band(this.blastPower * (.14 + .5*Math.max(0, nx*B[0] + ny*B[1] + nz*B[2]))));
    }
    return out;
  }

  /** Broad highlights curve over the leather, with a little reflected light at grazing angles. */
  private softLight(color: number, nx: number, ny: number, nz: number, facing: number): number {
    const key = Math.max(0, .67 * ny - .74 * nz);
    const edge = 1 - clamp(facing);
    const sun = this.sun;
    const direct = Math.max(0, nx * sun[0] + ny * sun[1] + nz * sun[2]);
    let out = mix(hex(color), hex(0x131117), .54 * (1 - key));
    out = mix(out, hex(0xa49799), .24 * key * key + .32 * edge * edge + .10 * direct);
    if (this.flashPower) out = mix(out, RIM, this.flashPower * .38 * Math.max(0, nx * this.flash[0] + ny * this.flash[1] + nz * this.flash[2]));
    if (this.blastPower) out = mix(out, FIRE, this.blastPower * (.12 + .28 * Math.max(0, nx * this.blast[0] + ny * this.blast[1] + nz * this.blast[2])));
    return out;
  }

  /**
   * A rim of light two pixels wide along every edge of the cabin that faces a light (on the screen, the side it comes
   * from): under a strong shield flash its white-cyan, on the hit's side of the cockpit (`sided`); under a sun from the
   * side or ahead, its warm white on every edge turned to it, so a raking sun reads as sunlight.
   */
  private rim(F: number[] = this.flash, k = this.flashPower * 1.9, tint = RIM, sided = true): void {
    if (k < .08 || this.fade < 1) return;
    const t = this.trans;
    // (The hit's way on the screen.)
    const sx = t[0]*F[0] + t[3]*F[1] + t[6]*F[2], sy = -(t[1]*F[0] + t[4]*F[1] + t[7]*F[2]);
    const rx = Math.abs(sx) > .2 ? Math.sign(sx) : 0, ry = Math.abs(sy) > .45 ? Math.sign(sy) : 0;
    if (!rx && !ry) return;
    const fb = this.fb, W = fb.width, H = fb.height, ids = fb.ids, depth = fb.depth, color = fb.color;
    const a = Math.min(.9, k), step = rx + ry * W, E = 1 / this.cam.k;
    const ox = sided ? rx : 0, oy = sided ? ry : 0, o = sided ? .08 : 1;
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        if (ids[i] !== CABIN_ID && ids[i] !== HAND_ID) continue;
        // (Only on the hit's side of the screen, fading out toward its middle.)
        const s = clamp(((ox * (x / W - .5) + oy * (y / H - .5)) + o) / .3);
        if (s <= 0) continue;
        const j = i + step;
        // (An edge: past it the world, or its own parts a good step farther off.)
        if ((ids[j] === CABIN_ID || ids[j] === HAND_ID) && depth[j] + E < (depth[i] + E) * 1.06) continue;
        color[i] = mix(color[i], tint, a * s);
        const b = i - step;
        if (ids[b] === CABIN_ID || ids[b] === HAND_ID) color[b] = mix(color[b], tint, a * s * .6);
      }
    }
  }

  /**
   * The hit on the canopy itself, for its first frames: an arc of the shield's white-cyan light across the glass on the
   * hit's side (two or three of the canopy's bays), a fainter band of cyan inside it, seen only through the glass (the
   * cabin's frame and the hands stand in front of it).
   */
  private impact(): void {
    const life = .14, k = this.flashPower * 1.9 * clamp(1 - this.flashAge / life);
    if (k < .1 || this.fade < 1) return;
    const F = this.flash, t = this.trans, cam = this.cam, fb = this.fb, W = fb.width, H = fb.height, ids = fb.ids, color = fb.color;
    // (Where the hit is seen: its way from the eye, pushed out to the side of the screen it came from.)
    const x = t[0]*F[0] + t[3]*F[1] + t[6]*F[2], y = t[1]*F[0] + t[4]*F[1] + t[7]*F[2], z = t[2]*F[0] + t[5]*F[1] + t[8]*F[2];
    const l = Math.hypot(x, y) || 1;
    let cx: number, cy: number;
    if (z > .2) { cx = cam.cx + cam.zoom * x / (cam.k * z * 40); cy = cam.cy - cam.zoom * y / (cam.k * z * 40); }
    else { cx = cam.cx + x / l * W * .6; cy = cam.cy - y / l * H * .6; }
    cx = Math.max(W * .05, Math.min(W * .95, cx)); cy = Math.max(-H * .1, Math.min(H * .8, cy));
    // (It grows as it fades: a ring of light spreading over the glass from the hit.)
    const grow = clamp(this.flashAge / life), r = H * (.24 + .16 * grow), wide = Math.max(2, H / 135), a = Math.min(.95, k);
    const x0 = Math.max(0, Math.floor(cx - r - 8)), x1 = Math.min(W, Math.ceil(cx + r + 8));
    const y0 = Math.max(0, Math.floor(cy - r - 8)), y1 = Math.min(H, Math.ceil(cy + r + 8));
    const inner = hex(0x30e0ff);
    for (let py = y0; py < y1; py++) for (let px = x0, i = py * W + x0; px < x1; px++, i++) {
      if (ids[i] === CABIN_ID || ids[i] === HAND_ID) continue;
      const d = r - Math.hypot(px - cx, py - cy);
      if (d < -wide * .5 || d > wide * 5) continue;
      // (The arc is broken into the shield's cells: a gap every so often round it.)
      const ang = Math.atan2(py - cy, px - cx);
      if (((ang * 9 / Math.PI) % 1 + 1) % 1 < .12) continue;
      color[i] = d < wide * .5 ? mix(color[i], RIM, a) : mix(color[i], inner, a * .4 * (1 - d / (wide * 5)));
    }
  }

  private drawModel(model: ControlFace[], dx = 0, dy = 0, dz = 0, roll = 0, pitch = 0): void {
    const cr = Math.cos(roll), sr = Math.sin(roll), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const t = this.trans, V = this.verts, moving = dx !== 0 || dy !== 0 || dz !== 0 || roll !== 0 || pitch !== 0;
    const E = this.localEye;
    for (const f of model) {
      let [cx,cy,cz] = f.center, [nx,ny,nz] = f.normal;
      if (moving) {
        let h = cy*cr+cx*sr;
        cx = cx*cr-cy*sr+dx; cy = h*cp-cz*sp+dy; cz = h*sp+cz*cp+dz;
        h = ny*cr+nx*sr;
        nx = nx*cr-ny*sr; ny = h*cp-nz*sp; nz = h*sp+nz*cp;
      }
      // (A closed solid's faces turned away from the eye are behind its others.)
      const ex = E[0]-cx, ey = E[1]-cy, ez = E[2]-cz, facing = ex*nx + ey*ny + ez*nz;
      if (f.cull && facing < 0) continue;
      const color = f.glass ? hex(f.color) : f.ink >= 1 && f.ink <= 8 ? this.lamps[f.ink-1] : f.ink ? hex(f.ink)
        : f.soft ? this.softLight(f.color, nx, ny, nz, facing / Math.sqrt(ex*ex + ey*ey + ez*ez))
        : f.color === 0 ? 0 : this.light(f.color, cx, cy, cz, nx, ny, nz, f);
      for (let i = 0; i < f.points.length; i++) {
        let [x,y,z] = f.points[i];
        if (moving) {
          const h = y*cr+x*sr;
          x = x*cr-y*sr+dx; y = h*cp-z*sp+dy; z = h*sp+z*cp+dz;
        }
        const p = V[i];
        p.x = t[0]*x+t[3]*y+t[6]*z+t[9];
        p.y = t[1]*x+t[4]*y+t[7]*z+t[10];
        p.z = t[2]*x+t[5]*y+t[8]*z+t[11];
      }
      for (let i = 1; i < f.points.length-1; i++)
        this.raster.triangle(V[0], V[i], V[i+1], color, undefined, f.glass, this.fade);
    }
  }

}
