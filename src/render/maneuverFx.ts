import { TAU } from '../core/math';
import type { ManeuverKind } from '../game/maneuvers';
import { RACES } from '../game/races';
import type { Ship } from '../game/world';
import type { Camera } from './camera';
import { hex, rgb } from './color';
import type { FrameBuffer } from './framebuffer';
import { projectPoint } from './particles';
import type { StackInstance, StackLight, StackModel, StackRenderer } from './stack';

const colors = RACES.map((r) => hex(r.color));
const amber = hex(0xff993e);
const proj = { sx: 0, sy: 0, zc: 0, scale: 0 };
const end = { ...proj };

type Pose = { t: number; inst: StackInstance };
type History = { kind: ManeuverKind; poses: Pose[] };
const histories = new WeakMap<Ship, History>();

export function maneuverFx(s: Ship) {
  const m = s.pilot?.maneuver ?? s.remoteManeuver;
  if (!m || m.t < 0 || m.t >= m.dur) {
    histories.delete(s);
    return null;
  }
  let history = histories.get(s);
  if (!history || history.kind !== m.kind || m.t < history.poses[history.poses.length - 1].t) {
    history = { kind: m.kind, poses: [] };
    histories.set(s, history);
  }
  const poses = history.poses;
  const last = poses[poses.length - 1];
  // Sample rendered poses so a mirror's echoes follow the same path its player saw.
  if (!last || m.t - last.t >= 1 / 75) poses.push({ t: m.t, inst: { ...s.inst } });
  while (poses.length > 1 && m.t - poses[1].t > 0.36) poses.shift();
  return { ...m, color: colors[s.race], phase: m.t / m.dur, poses };
}

type Fx = NonNullable<ReturnType<typeof maneuverFx>>;

function pulse(age: number, dur: number): number {
  return age < 0 ? 0 : Math.max(0, 1 - age / dur);
}

function poseAt(fx: Fx, time: number): Pose | undefined {
  for (let i = fx.poses.length - 1; i >= 0; i--) {
    if (fx.poses[i].t <= time + 1e-6) return fx.poses[i];
  }
  return undefined;
}

export function maneuverLight(fx: Fx): StackLight {
  const hot = pulse(fx.t - fx.accent, 0.135);
  const roll = fx.kind === 'roll';
  return {
    color: fx.color,
    flash: 0.08 * Math.sin(Math.PI * fx.phase) + 0.61 * hot,
    band: fx.dir * (fx.phase * 2.2 - 1.1),
    sweep: roll ? (0.62 - 0.32 * hot) * Math.sin(Math.PI * fx.phase) : 0,
  };
}

/** A screen-space glow capsule. Its white core and colored halo never write depth. */
function glow(fb: FrameBuffer, cam: Camera, x: number, y: number, z: number, dx: number, dy: number, dz: number,
  c: number, power: number, width: number, taper = 0, joined = false): void {
  if (power <= 0 || !projectPoint(cam, x, y, z, proj) || !projectPoint(cam, x + dx, y + dy, z + dz, end)) return;
  const sx = end.sx - proj.sx, sy = end.sy - proj.sy;
  const inv = 1 / Math.max(1e-6, sx * sx + sy * sy);
  const reach = width + 0.5;
  const left = Math.max(0, Math.floor(Math.min(proj.sx, end.sx) - reach));
  const right = Math.min(fb.width, Math.ceil(Math.max(proj.sx, end.sx) + reach));
  const top = Math.max(0, Math.floor(Math.min(proj.sy, end.sy) - reach));
  const bottom = Math.min(fb.height, Math.ceil(Math.max(proj.sy, end.sy) + reach));
  const r = c & 255, g = c >> 8 & 255, b = c >> 16 & 255;
  const depthSpan = end.zc - proj.zc;
  for (let py = top; py < bottom; py++) {
    const v = py + 0.5 - proj.sy;
    for (let px = left; px < right; px++) {
      const u = px + 0.5 - proj.sx;
      const along = (u * sx + v * sy) * inv;
      // The closed ring shares its ends, so overlapping caps would leave bright beads.
      if (joined && (along < 0 || along >= 1)) continue;
      const t = Math.max(0, Math.min(1, along));
      const at = px + py * fb.width;
      if (proj.zc + depthSpan * t >= fb.depth[at]) continue;
      const ex = u - sx * t, ey = v - sy * t;
      const radius = width * (1 - taper * t);
      const falloff = 1 - (ex * ex + ey * ey) / (radius * radius);
      if (falloff <= 0) continue;
      const halo = falloff * (0.40 + falloff * 0.60) * power * (1 - taper * t);
      const core = Math.max(0, falloff - 0.64) * 2.05 * halo * 255;
      const old = fb.color[at];
      fb.color[at] = rgb(Math.min(255, (old & 255) + r * halo + core),
        Math.min(255, (old >> 8 & 255) + g * halo + core),
        Math.min(255, (old >> 16 & 255) + b * halo + core));
    }
  }
}

export function drawManeuverEcho(stacks: StackRenderer, s: Ship, fx: Fx): void {
  if (fx.kind !== 'jink') return;
  let previous: Pose | undefined;
  for (let i = 3; i >= 1; i--) {
    const pose = poseAt(fx, fx.t - i * 0.047);
    if (!pose || pose === previous) continue;
    previous = pose;
    const echo = 0.62 * pulse(fx.t - pose.t, 0.19) * Math.min(1, (1 - fx.phase) * 6, Math.max(0, (0.8 - fx.t) * 10));
    if (echo <= 0 || !stacks.visible(pose.inst)) continue;
    stacks.draw(pose.inst, { color: fx.color, flash: 0, echo: echo * (s.inst.ghost || 1) });
  }
}

const tips = new WeakMap<StackModel, [number, number]>();
const a = { x: 0, y: 0, z: 0 };
const b = { ...a };

function wingTips(model: StackModel): [number, number] {
  let pair = tips.get(model);
  if (!pair) {
    pair = [0, 0];
    for (let i = 1; i < model.count; i++) {
      if (model.vx[i] < model.vx[pair[0]]) pair[0] = i;
      if (model.vx[i] > model.vx[pair[1]]) pair[1] = i;
    }
    tips.set(model, pair);
  }
  return pair;
}

export function drawManeuverFx(fb: FrameBuffer, cam: Camera, s: Ship, fx: Fx, stacks: StackRenderer): void {
  const { x, y, z, yaw: h } = s.inst;
  if (!projectPoint(cam, x, y, z, proj)) return;
  const margin = proj.scale * (s.length * 3 + 80);
  if (proj.sx < -margin || proj.sx > fb.width + margin || proj.sy < -margin || proj.sy > fb.height + margin) return;
  const px = Math.min(1.3, Math.max(0.54, s.length * proj.scale / 60));
  const ax = Math.sin(h), ay = Math.cos(h), rx = ay, ry = -ax;
  const fade = Math.min(1, (1 - fx.phase) * 5) * (s.inst.ghost || 1);
  const age = fx.t - fx.accent, hot = pulse(age, 0.16);
  const wing = s.rad, length = s.length;
  const ray = (u: number, v: number, w: number, du: number, dv: number, dw: number,
    c: number, k: number, width: number, taper = 0): void => {
    glow(fb, cam, x + rx * u + ax * v, y + ry * u + ay * v, z + w,
      rx * du + ax * dv, ry * du + ay * dv, dw, c, k * fade, width * px, taper);
  };

  if (fx.kind === 'roll') {
    const { model } = s.inst;
    for (const tip of wingTips(model)) {
      stacks.localToWorld(s.inst, model.vx[tip], model.vy[tip], model.vz[tip], a);
      let prior = s.inst;
      for (let i = 1; i <= 12; i++) {
        const tail = i / 12;
        const pose = poseAt(fx, fx.t - i * 0.020);
        if (!pose) break;
        if (pose.inst === prior) continue;
        prior = pose.inst;
        stacks.localToWorld(prior, model.vx[tip], model.vy[tip], model.vz[tip], b);
        // A little drift downwind gives the ribbon length even at low ship speed.
        b.x -= ax * length * tail * 0.48;
        b.y -= ay * length * tail * 0.48;
        glow(fb, cam, a.x, a.y, a.z, b.x - a.x, b.y - a.y, b.z - a.z, fx.color,
          fade * (0.67 + hot * 0.43) * (1 - tail * 0.83), px * (4.5 - tail * 2.2));
        Object.assign(a, b);
      }
    }
  } else if (fx.kind === 'flip') {
    const ring = pulse(age, 0.26);
    if (ring > 0) {
      // Leave the shockwave at the crest while the ship pulls out of the turn.
      const crest = poseAt(fx, fx.accent)?.inst ?? fx.poses[0].inst;
      const r = length * (0.54 + age * 3.1);
      for (let i = 0; i < 48; i++) {
        const u = i * TAU / 48, v = u + TAU / 48;
        glow(fb, cam, crest.x + r * Math.cos(u), crest.y + r * Math.sin(u), crest.z,
          r * (Math.cos(v) - Math.cos(u)), r * (Math.sin(v) - Math.sin(u)), 0, fx.color,
          ring * 0.95 * fade, px * (2.5 + ring * 1.45), 0, true);
      }
    }
    const exit = Math.max(0, Math.min((fx.phase - 0.54) * 6, (1 - fx.phase) * 7, (0.89 - fx.t) * 9));
    for (let i = 0; i < s.engines.length && exit > 0; i += 3) {
      const u = s.engines[i], v = s.engines[i + 1], w = s.engines[i + 2];
      stacks.localToWorld(s.inst, u, v, w, a);
      stacks.localToWorld(s.inst, u * 1.19, v - s.texLen * (0.47 + exit * 0.57), w, b);
      glow(fb, cam, a.x, a.y, a.z, b.x - a.x, b.y - a.y, b.z - a.z,
        fx.color, exit * fade, px * 6.3, 0.7);
    }
  } else if (fx.kind === 'kick') {
    const blast = Math.max(0.37 * pulse(fx.t, 0.20), pulse(age, 0.24));
    for (let i = -3; i <= 3; i++) {
      const side = i / 3;
      ray(side * wing * 0.28, length * 0.30, -2, side * wing * 1.22, length * (1.1 - Math.abs(side) * 0.24),
        5 * Math.cos(i * 1.2), fx.color, blast * (0.57 - Math.abs(side) * 0.24), 5.9, 0.25);
    }
    ray(0, length * 0.32, -2, 0, length * 0.9, 0, fx.color, blast, 7.8, 0.74);
  }

  if (fx.kind === 'flip') return;
  const second = fx.kind === 'jink' ? fx.dur * 0.45 : Infinity;
  const time = fx.t >= second ? fx.t - second : age;
  const spark = pulse(time, fx.kind === 'kick' ? 0.24 : 0.18);
  const kick = fx.kind === 'kick';
  const reach = length * (0.18 + Math.max(0, time) * 4.3);
  for (let i = 0; i < 16 && spark > 0; i++) {
    const side = i % 2 ? 1 : -1;
    const u = side * (wing * (fx.kind === 'jink' ? 1.12 : 0.60) + reach * (i * 31 % 17) / 17);
    const v = kick ? length * 0.83 + reach * (0.7 + i % 7 / 6) : -length * 0.19 + reach * (i % 7 / 5 - 0.72);
    const w = reach * (i * 11 % 17 / 16 - 0.44);
    ray(u, v, w, side * length * (0.035 + i % 4 * 0.025), (kick ? 0.16 : -0.10) * length,
      w * 0.24, i % 3 && (fx.kind !== 'jink' || i % 4 === 0) ? fx.color : amber, spark * (0.76 + i % 3 * 0.16), 2.6 + i % 3 * 0.4, 0.62);
  }
}
