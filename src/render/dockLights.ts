import type { Camera } from './camera';
import { hex, shade } from './color';
import type { FrameBuffer } from './framebuffer';
import { drawBeam } from './particles';
import { worldBeat } from './worldBeat';
import type { DockPose } from '../game/world';

const GUIDE = hex(0x78e9bd);
const LIGHTS = 8;

/** Paired lights lead in from the approach gate and chase toward the assigned pad. */
export function drawDockLights(fb: FrameBuffer, cam: Camera, p: Pick<DockPose, 'x' | 'y' | 'z' | 'gx' | 'gy' | 'ax' | 'ay'>, width = 16): void {
  const step = worldBeat.eighth;
  for (let i = 0; i < LIGHTS; i++) {
    const t = (i + 1) / (LIGHTS + 1);
    // The lamps mark the deck-level approach so they can still be read over the hull.
    const x = p.gx + (p.x - p.gx) * t, y = p.gy + (p.y - p.gy) * t, z = p.z + 3;
    const tail = (step - i + LIGHTS * 1.5) % LIGHTS - LIGHTS * 0.5;
    const power = worldBeat.enabled ? Math.max(0, 1 - Math.abs(tail) * 0.55) : 0;
    const c = shade(GUIDE, 0.77 + 0.23 * power);
    for (let side = -1; side <= 1; side += 2) {
      const ox = x - p.ay * side * width, oy = y + p.ax * side * width;
      drawBeam(fb, cam, ox - p.ax * 3, oy - p.ay * 3, z, ox + p.ax * 3, oy + p.ay * 3, z, c, c, false);
    }
  }
}
