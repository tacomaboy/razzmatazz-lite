import { TAU } from '../core/math';
import { RACES } from '../game/races';
import type { Ship } from '../game/world';
import type { Camera } from './camera';
import { hex, mix, rgb } from './color';
import type { FrameBuffer } from './framebuffer';
import { projectPoint } from './particles';
import type { StackRenderer } from './stack';

const colors = RACES.map((r) => hex(r.color));
const white = hex(0xfff4df);
const proj = { sx: 0, sy: 0, zc: 0, scale: 0 };
const end = { ...proj };

export function maneuverFx(s: Ship) {
  const m = s.pilot?.maneuver ?? s.remoteManeuver;
  return m && m.t >= 0 && m.t < m.dur ? { ...m, color: colors[s.race], phase: m.t / m.dur } : null;
}

type Fx = NonNullable<ReturnType<typeof maneuverFx>>;

function pulse(age: number, dur: number): number {
  return age < 0 ? 0 : Math.max(0, 1 - age / dur);
}

export function maneuverLight(fx: Fx): number {
  const sweep = fx.kind === 'roll' ? 0.23 * Math.sin(Math.PI * fx.phase) : 0.12 * (1 - fx.phase);
  return sweep + 0.48 * pulse(fx.t - fx.accent, 0.11);
}

/** A thin, depth-tested line with an additive fringe. It never takes depth away from shots. */
function streak(fb: FrameBuffer, cam: Camera, x: number, y: number, z: number, dx: number, dy: number, dz: number, c: number, power: number): void {
  if (power <= 0 || !projectPoint(cam, x, y, z, proj) || !projectPoint(cam, x + dx, y + dy, z + dz, end)) return;
  const sx = end.sx - proj.sx, sy = end.sy - proj.sy;
  const horizontal = Math.abs(sx) > Math.abs(sy);
  const stride = horizontal ? fb.width : 1;
  const steps = Math.min(64, Math.max(1, Math.ceil(Math.max(Math.abs(sx), Math.abs(sy)))));
  const r = c & 255, g = c >> 8 & 255, b = c >> 16 & 255;
  let last = -1;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, px = Math.round(proj.sx + sx * t), py = Math.round(proj.sy + sy * t);
    if (px < 1 || py < 1 || px >= fb.width - 1 || py >= fb.height - 1) continue;
    const at = px + py * fb.width;
    if (at === last) continue;
    last = at;
    const depth = proj.zc + (end.zc - proj.zc) * t;
    const k = power * (1 - t * 0.65);
    for (let j = 0; j < 3; j++) {
      const n = j === 0 ? at : at + (j === 1 ? -1 : 1) * stride;
      if (depth >= fb.depth[n]) continue;
      const p = j === 0 ? k : k * 0.34, old = fb.color[n];
      fb.color[n] = rgb(Math.min(255, (old & 255) + r * p), Math.min(255, (old >> 8 & 255) + g * p), Math.min(255, (old >> 16 & 255) + b * p));
    }
  }
}

export function drawManeuverEcho(stacks: StackRenderer, s: Ship, fx: Fx): void {
  if (fx.kind !== 'jink') return;
  const second = fx.phase >= 0.45;
  const age = fx.t - (second ? 0.45 * fx.dur : 0);
  const fade = pulse(age, 0.16);
  if (fade <= 0) return;
  const h = s.heading, side = fx.dir * (second ? 1 : -1);
  const gap = s.rad + (22 + age * 110) * s.scale;
  const inst = { ...s.inst, x: s.inst.x + Math.cos(h) * side * gap, y: s.inst.y - Math.sin(h) * side * gap,
    roll: -side * 0.35, ghost: fade * 0.38, flash: 0 };
  if (stacks.visible(inst)) stacks.draw(inst, fx.color, 0.65);
}

export function drawManeuverFx(fb: FrameBuffer, cam: Camera, s: Ship, fx: Fx): void {
  const { x, y, z, yaw: h } = s.inst;
  if (!projectPoint(cam, x, y, z, proj)) return;
  const margin = proj.scale * (s.length * 3 + 80);
  if (proj.sx < -margin || proj.sx > fb.width + margin || proj.sy < -margin || proj.sy > fb.height + margin) return;
  const ax = Math.sin(h), ay = Math.cos(h), rx = ay, ry = -ax;
  const p = fx.phase, fade = Math.min(1, (1 - p) * 4), hot = pulse(fx.t - fx.accent, 0.13);
  const core = mix(fx.color, white, 0.35 + hot * 0.45);
  const wing = s.rad + 3, length = s.half + s.rad;
  const ray = (u: number, v: number, w: number, du: number, dv: number, dw: number, c: number, k: number): void => {
    streak(fb, cam, x + rx * u + ax * v, y + ry * u + ay * v, z + w, rx * du + ax * dv, ry * du + ay * dv, dw, c, k);
  };

  if (fx.kind === 'roll') {
    const trail = length * 0.13;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        const a = s.inst.roll - fx.dir * i * 0.25;
        const b = a - fx.dir * 0.25;
        const r = side * (wing + i * 0.8);
        ray(Math.cos(a) * r, -i * trail, -Math.sin(a) * r, (Math.cos(b) - Math.cos(a)) * r - fx.dir * 2,
          -trail * 1.35, (Math.sin(a) - Math.sin(b)) * r, i < 3 ? core : fx.color, fade * (1 - i / 10) * (0.78 + hot));
      }
    }
  } else if (fx.kind === 'flip') {
    const age = fx.t - fx.accent, ring = pulse(age, 0.23);
    if (ring > 0) {
      const r = length * (0.86 + age * 4);
      for (let i = 0; i < 20; i++) {
        const a = i * TAU / 20, b = a + TAU / 32;
        ray(r * Math.cos(a), -length * 0.48, r * Math.sin(a), r * (Math.cos(b) - Math.cos(a)), 0,
          r * (Math.sin(b) - Math.sin(a)), i % 3 ? fx.color : core, ring);
      }
    }
    if (p > 0.57) {
      for (const side of [-1, 1]) ray(side * wing * 0.42, -length, 1, side * 2, -length * 1.25, -2, core, fade);
    }
  } else if (fx.kind === 'kick') {
    const blast = Math.max(0.7 * pulse(fx.t, 0.22), hot) * fade;
    for (let i = -2; i <= 2; i++) {
      ray(i * wing * 0.27, length * 0.83, 2, i * wing * 0.43, length * (1.85 - Math.abs(i) * 0.22), 4 - Math.abs(i) * 3,
        Math.abs(i) < 2 ? core : fx.color, blast);
    }
  } else {
    const age = fx.t - (p >= 0.45 ? fx.dur * 0.45 : 0);
    const sparks = pulse(age, 0.26);
    for (let i = 0; i < 12 && sparks > 0; i++) {
      const side = i % 2 ? 1 : -1, spread = 44 + (i * 31 % 73);
      const rise = (i * 19 % 61) - 25;
      ray(side * (wing * 0.55 + age * spread), -length * 0.5 - age * (60 + i * 7), age * rise,
        side * spread * 0.06, -5 - i % 4, rise * 0.06, i % 3 ? core : hex(0xffa95c), sparks * (0.67 + hot));
    }
  }
}
