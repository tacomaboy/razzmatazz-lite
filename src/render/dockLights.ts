import type { Camera } from './camera';
import { hex, shade } from './color';
import type { FrameBuffer } from './framebuffer';
import { drawBeam } from './particles';
import { worldBeat } from './worldBeat';
import { berthGlide, type DockPose } from '../game/world';

const GUIDE = hex(0x78e9bd);
const LIGHTS = 8;

/** Paired lights lead in from the approach gate and chase toward the assigned pad. */
export function drawDockLights(fb: FrameBuffer, cam: Camera, p: DockPose, width = 16, berth = false): void {
  const glide = { x: 0, y: 0, z: 0, h: 0 };
  const step = worldBeat.eighth;
  for (let i = 0; i < LIGHTS; i++) {
    const t = (i + 1) / (LIGHTS + 1);
    // The lamps mark the deck-level approach so they can still be read over the hull.
    let x = p.gx + (p.x - p.gx) * t, y = p.gy + (p.y - p.gy) * t, z = p.z + 3;
    let ax = p.ax, ay = p.ay;
    if (berth) {
      berthGlide(p, t - 0.001, false, glide);
      const x0 = glide.x, y0 = glide.y;
      berthGlide(p, t, false, glide);
      x = glide.x; y = glide.y; z = glide.z + 3;
      const l = Math.hypot(x - x0, y - y0) || 1;
      ax = (x - x0) / l; ay = (y - y0) / l;
    }
    const tail = (step - i + LIGHTS * 1.5) % LIGHTS - LIGHTS * 0.5;
    const power = worldBeat.enabled ? Math.max(0, 1 - Math.abs(tail) * 0.55) : 0;
    const c = shade(GUIDE, 0.77 + 0.23 * power);
    for (let side = -1; side <= 1; side += 2) {
      const ox = x - ay * side * width, oy = y + ax * side * width;
      drawBeam(fb, cam, ox - ax * 3, oy - ay * 3, z, ox + ax * 3, oy + ay * 3, z, c, c, false);
    }
  }
}
