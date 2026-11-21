/**
 * What the race specials show on the flight plane (game/specials.ts), drawn over the finished
 * picture and behind whatever is nearer: the null pulse's ring and the other rings, the mass
 * driver's beam, a harpoon's tether, and the prism ward's faceted shell. (Trails, glows and
 * bursts are particles; a blink's afterimage and a cloaked ship are drawn with the stacks.)
 */
import type { Camera } from './camera';
import type { FrameBuffer } from './framebuffer';
import type { World } from '../game/world';
import { drawBeam, projectPoint } from './particles';
import { hex } from './color';
import { TAU } from '../core/math';

const proj = { sx: 0, sy: 0, zc: 0, scale: 0 };
const TETHER = [hex(0xffd0a0), hex(0xe0743a)];
const SHELL = [hex(0xd8e8ff), hex(0x8ab4ff), hex(0x5a7ad8)];

/** One pixel at a point in space, if nothing nearer is drawn there. */
function dot(fb: FrameBuffer, cam: Camera, x: number, y: number, z: number, c: number): void {
  if (!projectPoint(cam, x, y, z, proj)) return;
  const sx = Math.round(proj.sx), sy = Math.round(proj.sy);
  if (sx < 0 || sy < 0 || sx >= fb.width || sy >= fb.height) return;
  const i = sy * fb.width + sx;
  if (proj.zc < fb.depth[i]) fb.color[i] = c;
}

/** A dotted line between two points on the flight plane. */
function dots(fb: FrameBuffer, cam: Camera, x0: number, y0: number, x1: number, y1: number, z: number, c: number, gap: number): void {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / gap));
  for (let i = 0; i <= n; i++) dot(fb, cam, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, z, c);
}

export function drawSpecialFx(fb: FrameBuffer, cam: Camera, world: World, time: number): void {
  const sp = world.specials;
  // Rings: dotted circles that thin out as they fade.
  for (const r of sp.rings) {
    const k = r.t / r.dur, rad = r.r0 + (r.r1 - r.r0) * (1 - (1 - k) * (1 - k));
    if (!projectPoint(cam, r.x, r.y, 0, proj)) continue;
    const n = Math.max(16, Math.min(420, Math.round(rad * proj.scale * 3.2))), skip = k > 0.75 ? 3 : k > 0.45 ? 2 : 1;
    for (let i = 0; i < n; i += skip) {
      const a = (i / n) * TAU;
      dot(fb, cam, r.x + Math.sin(a) * rad, r.y + Math.cos(a) * rad, 0, r.color);
      if (k < 0.5) dot(fb, cam, r.x + Math.sin(a) * (rad - 3), r.y + Math.cos(a) * (rad - 3), 0, r.color);
    }
  }
  // The mass driver's slug: a bright line that thins and goes.
  for (const b of sp.beams) drawBeam(fb, cam, b.x0, b.y0, 0, b.x1, b.y1, 0, b.core, b.glow, b.t < b.dur * 0.6);
  // Tethers, hull to hull.
  for (const l of sp.links) {
    if (l.kind !== 'tether' || world.veiled(l.a) === 2 || world.veiled(l.b) === 2) continue;
    drawBeam(fb, cam, l.a.x, l.a.y, l.a.z, l.b.x, l.b.y, l.b.z, TETHER[0], TETHER[1], true);
  }
  // Prism wards: two rings of facets turning about the hull, joined corner to corner.
  for (const s of world.ships) {
    if (!s.alive || s.stowed || !s.warded) continue;
    const R = s.half * 0.85 + s.rad + 8, turn = time * 0.9 + s.inst.id, gap = Math.max(2, R / 14);
    for (let i = 0; i < 6; i++) {
      const a0 = turn + (i / 6) * TAU, a1 = turn + ((i + 1) / 6) * TAU, am = turn + ((i + 0.5) / 6) * TAU;
      const x0 = s.x + Math.sin(a0) * R, y0 = s.y + Math.cos(a0) * R, x1 = s.x + Math.sin(a1) * R, y1 = s.y + Math.cos(a1) * R;
      const xm = s.x + Math.sin(am) * R * 0.62, ym = s.y + Math.cos(am) * R * 0.62;
      dots(fb, cam, x0, y0, x1, y1, s.z, SHELL[0], gap * 0.6);
      dots(fb, cam, x0, y0, xm, ym, s.z, SHELL[1], gap);
      dots(fb, cam, x1, y1, xm, ym, s.z, SHELL[1], gap);
      if ((i + Math.floor(time * 6)) % 3 === 0) dots(fb, cam, xm, ym, s.x + Math.sin(am + TAU / 6) * R * 0.62, s.y + Math.cos(am + TAU / 6) * R * 0.62, s.z, SHELL[2], gap);
    }
  }
}
