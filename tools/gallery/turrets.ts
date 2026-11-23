/** Render matching headless cruiser frames before and after the turret fix. */
import { Camera } from '../../src/render/camera';
import { FrameBuffer } from '../../src/render/framebuffer';
import { StackRenderer } from '../../src/render/stack';
import { flightTrials } from '../surface/turret-flight';
import { savePng } from './common';

const set = `turrets-${process.argv[2] ?? 'after'}`;
const W = 360, H = 220;
const cam = new Camera();
let fb: FrameBuffer, stacks: StackRenderer;
flightTrials((name, s) => {
  if (!fb) {
    fb = new FrameBuffer();
    fb.resize(W, H);
    stacks = new StackRenderer(fb, cam);
  }
  const i = s.inst;
  cam.set({ tx: i.x, ty: i.y, tz: i.z, yaw: i.yaw + 0.7, pitch: 0.55, fov: 0, zoom: 245 / s.length });
  cam.update(W, H);
  fb.beginFrame();
  fb.color.fill(0xff211a15);
  stacks.draw(i);
  for (const m of s.mounts) if (m.inst) stacks.draw(m.inst);
  savePng(set, name.replaceAll(' ', '-'), fb.color, W, H, 2);
});
