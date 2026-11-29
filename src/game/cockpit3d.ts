import type { Camera } from '../render/camera';
import { hex, mix, shade } from '../render/color';
import { FrameBuffer } from '../render/framebuffer';
import { MeshRaster, type MeshVertex } from '../render/mesh';
import { SHIELD_FX, type ShieldFx } from '../render/shieldFx';
import type { StackRenderer } from '../render/stack';
import { cracks, HELIOS_STYLE, type CockpitView } from '../ui/cockpit';
import { fx, trackFx } from '../ui/cockpit/fx';
import type { Widget } from '../ui/cockpit/kit';
import { clearScreens, dash, dashSeat, tickPages } from '../ui/cockpit/pages';
import { pictureFrame } from '../ui/cockpit/picture';
import { drawRadar, drawScreen } from '../ui/cockpit/screens';
import type { SeatView } from './seat';
import type { Ship } from './world';
import { buildControl, buildHelios, cabinScale, DARK, LAMPS, RADAR_W, SCREEN_H, SCREEN_LIGHTS, SCREEN_W, type Model } from './cockpitMesh';

const hull = buildHelios();
const solid = hull.filter(f => !f.glass);
const glass = hull.filter(f => f.glass);
const stick = buildControl(true), throttle = buildControl(false);
const base: Model = solid.filter(f => f.screen < 0);
const displays: Model = solid.filter(f => f.screen >= 0);
const uv: readonly (readonly [number, number])[] = [[0,0],[1,0],[1,1],[0,1]];
const AMBER = hex(0xffc77b);
const BLUE = hex(0x74b9ff);
const FIRE = hex(0xffac64);
const screenLights = SCREEN_LIGHTS.map(cabinScale), lampLights = LAMPS.map(cabinScale);
const clamp = (f: number): number => Math.max(0, Math.min(1, f));
const band = (f: number): number => Math.round(f * 12) / 12;

export function hasCockpitMesh(race: number, cls: number): boolean { return race === 0 && cls === 0; }

const widgets: Widget[] = [0, 1].map(i => ({
  layer: 1, kind: i ? 'right' : 'left', x: 0, y: 0, w: SCREEN_W, h: SCREEN_H, a: 0, b: 0,
}));

/** The Helios cabin is bolted to the helm's rest pose. The eye is free to move independently. */
export class Cockpit3d {
  private fb: FrameBuffer;
  private cam: Camera;
  private raster: MeshRaster;
  private textures: FrameBuffer[];
  private trans = new Float64Array(12);
  private verts: MeshVertex[] = Array.from({ length: 8 }, () => ({ x: 0, y: 0, z: 0, u: 0, v: 0 }));
  private sun = [0, 0, 0];
  private flash = [0, 0, 0];
  private blast = [0, 0, 0];
  private flashPower = 0;
  private blastPower = 0;
  private localEye = [0, 0, 0];
  private blastAt = -Infinity;
  private blastPos = [0, 0, 0];
  private blastStrength = 0;
  private axes = new Array<number>(9);
  private lamps = new Uint32Array(4);
  private fade = 1;

  constructor(fb: FrameBuffer, cam: Camera) {
    this.fb = fb;
    this.cam = cam;
    this.raster = new MeshRaster(fb, cam);
    this.textures = Array.from({ length: 3 }, (_, i) => {
      const tex = new FrameBuffer();
      tex.resize(i === 2 ? RADAR_W : SCREEN_W, i === 2 ? RADAR_W : SCREEN_H);
      return tex;
    });
  }

  explosion(x: number, y: number, z: number, now: number, strength: number): void {
    if (now >= this.blastAt && strength < this.blastStrength * clamp(1 - (now - this.blastAt) / .22)) return;
    this.blastPos[0] = x; this.blastPos[1] = y; this.blastPos[2] = z;
    this.blastAt = now;
    this.blastStrength = strength;
  }

  draw(v: CockpitView, seat: SeatView, ship: Ship, stacks: StackRenderer, shields: ShieldFx, now: number, fade = 1): void {
    clearScreens();
    if (fade <= 0 || this.cam.k <= 0) return;
    this.fade = fade;
    const B = seat.basis;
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
    this.shieldLight(seat, ship, stacks, shields, now);
    this.blastPower = now >= this.blastAt ? this.blastStrength * clamp(1 - (now - this.blastAt) / .22) : 0;
    if (this.blastPower) this.direction(this.blast, B, this.blastPos[0] - seat.eye.x, this.blastPos[1] - seat.eye.y, this.blastPos[2] - seat.eye.z);

    if (fade >= 1) {
      dashSeat(v.cls, false, this.fb.width < 340);
      tickPages(v.dt ?? 0);
      trackFx(v, this.fb.width, this.fb.height);
      pictureFrame();
      if (fx.crackN) cracks(this.fb);
      for (let i = 0; i < 2; i++) {
        const tex = this.textures[i];
        tex.color.fill(hex(DARK));
        drawScreen(tex, widgets[i], v, HELIOS_STYLE, i, 0, 0, false, false);
      }
      const radar = this.textures[2], r = (RADAR_W - 1) / 2;
      radar.color.fill(0);
      drawRadar(radar, v, r, r, r - 1, hex(0x865d38), hex(0xffc66b), hex(0x24180a));
    }
    this.lamps[0] = hex(v.shield > 0 ? 0x9edec8 : 0x713926);
    this.lamps[1] = hex(v.boost > .1 ? 0xffd580 : 0x735334);
    this.lamps[2] = hex(v.lock?.done ? 0xff7f59 : 0x754535);
    this.lamps[3] = hex(v.comm ? 0xffd580 : 0x789781);
    const steer = Math.max(-1, Math.min(1, v.steer ?? v.turn ?? 0));
    const set = Math.max(-1, Math.min(1.2, (v.set ?? v.speed) / Math.max(1, v.top)));
    this.drawModel(stick, .26, -.81, .90, -steer * .34, -(v.thrust ?? 0) * .21);
    this.drawModel(throttle, -.83, -.74, .82 + set * .074, 0, set * .46 - .2);
    this.drawModel(base);
    this.drawModel(displays);
    this.drawModel(glass);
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
      this.direction(this.flash, seat.basis, a[0]*r.x+a[3]*r.y+a[6]*r.z, a[1]*r.x+a[4]*r.y+a[7]*r.z, a[2]*r.x+a[5]*r.y+a[8]*r.z);
    }
  }

  private light(color: number, x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
    const eye = this.localEye;
    if ((eye[0]-x)*nx + (eye[1]-y)*ny + (eye[2]-z)*nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const dot = (d: number[]): number => Math.max(0, nx*d[0] + ny*d[1] + nz*d[2]);
    let out = shade(hex(color), band(.62 + .54*dot(this.sun) + .12*Math.max(0,ny)));
    let spill = 0;
    for (const p of screenLights) {
      const dx = p[0]-x, dy = p[1]-y, dz = p[2]-z;
      const d2 = dx*dx + dy*dy + dz*dz;
      spill += (.23 + Math.max(0, (nx*dx+ny*dy+nz*dz) / Math.sqrt(d2 + .02))) * .075 / (.19 + d2);
    }
    for (let i = 0; i < lampLights.length; i++) {
      const p = lampLights[i], dx = p[0]-x, dy = p[1]-y, dz = p[2]-z, d2 = dx*dx+dy*dy+dz*dz;
      const f = Math.round(.015 / (.08+d2) * 24) / 24;
      if (f) out = mix(out, this.lamps[i], f);
    }
    if (spill > .043) out = mix(out, AMBER, Math.min(.31, band(spill)));
    if (this.flashPower) out = mix(out, BLUE, band(this.flashPower * (.22 + .74*dot(this.flash))));
    if (this.blastPower) out = mix(out, FIRE, band(this.blastPower * (.14 + .5*dot(this.blast))));
    return out;
  }

  private drawModel(model: Model, dx = 0, dy = 0, dz = 0, roll = 0, pitch = 0): void {
    const cr = Math.cos(roll), sr = Math.sin(roll), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const t = this.trans, V = this.verts, moving = dx !== 0;
    for (const f of model) {
      const [cx,cy,cz] = f.center, [nx,ny,nz] = f.normal;
      const color = f.glass ? hex(f.color) : f.ink >= 1 && f.ink <= 4 ? this.lamps[f.ink-1] : f.ink ? hex(f.ink)
        : f.color === 0 ? 0 : this.light(f.color, cx*cr-cy*sr+dx, (cy*cr+cx*sr)*cp-cz*sp+dy, (cy*cr+cx*sr)*sp+cz*cp+dz,
          nx*cr-ny*sr, (ny*cr+nx*sr)*cp-nz*sp, (ny*cr+nx*sr)*sp+nz*cp);
      const texture = f.screen >= 0 && this.fade >= 1 ? this.textures[f.screen] : undefined;
      if (!texture && f.screen === 2) continue;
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
        if (texture) { p.u = uv[i][0]; p.v = uv[i][1]; }
      }
      const rect = texture && f.screen < 2 ? dash.rects : undefined;
      for (let i = 1; i < f.points.length-1; i++)
        this.raster.triangle(V[0], V[i], V[i+1], color, texture, f.glass, this.fade, rect, f.screen * 4);
    }
  }
}

