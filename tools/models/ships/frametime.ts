/**
 * What a busy capital fight costs to draw: two fleets of every race's heavy hulls and their escorts,
 * drawn from the game's camera many times over. Run it on the published fleet and on another folder
 * of models (SHIP_MODELS) to compare a redesign against what it replaces. From the project root:
 *   npx rolldown tools/models/ships/frametime.ts --file .gallery/shiptime.mjs --platform node
 *   node .gallery/shiptime.mjs                       (public/models)
 *   SHIP_MODELS=tools/models/out/ships/vox node .gallery/shiptime.mjs
 */
import { existsSync, readFileSync } from 'node:fs';
import '../../gallery/common';
import { FrameBuffer } from '../../../src/render/framebuffer';
import { Camera } from '../../../src/render/camera';
import { StackRenderer, makeInstance, type StackInstance } from '../../../src/render/stack';
import { addVoxelFile, voxelModel, voxelSize } from '../../../src/game/shipModels';
import { CLASSES, RACES } from '../../../src/game/races';
import { CameraRig, type Followed } from '../../../src/game/cameraRig';

const DIR = process.env.SHIP_MODELS ?? 'public/models';
for (const r of RACES) for (const c of CLASSES) {
  const f = `${DIR}/${r.key}_${c.key}.json`;
  addVoxelFile(readFileSync(existsSync(f) ? f : `public/models/${r.key}_${c.key}.json`, 'utf8'));
}
const W = 480, H = 270, N = 40;
const fb = new FrameBuffer();
fb.resize(W, H);
const cam = new Camera();
const stacks = new StackRenderer(fb, cam);
stacks.setSun(-0.4, 0.5, -0.75);

/** A fight: for each race a dreadnought or carrier, a battlecruiser, two cruisers, a destroyer, a
 * frigate and four fighters, on a seeded scatter round the pilot. */
function fleet(spread: number): StackInstance[] {
  let seed = 12345;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const out: StackInstance[] = [];
  RACES.forEach((r, ri) => {
    for (const ci of [ri % 2 ? 9 : 8, 7, 6, 6, 5, 4, 0, 0, 0, 0]) {
      const m = voxelModel(`${r.key}_${CLASSES[ci].key}`)!;
      const it = makeInstance(m, out.length + 1);
      it.scale = CLASSES[ci].length / voxelSize(`${r.key}_${CLASSES[ci].key}`)![1];
      it.x = (rnd() - .5) * spread; it.y = (rnd() - .5) * spread; it.yaw = rnd() * Math.PI * 2;
      it.roll = (rnd() - .5) * .4;
      out.push(it);
    }
  });
  return out;
}

let texels = 0, slices = 0;
for (const zoom of [1, 0.5, 0.3]) {
  const ships = fleet(900 / zoom ** .5);
  if (!texels) for (const s of ships) { texels += s.model.count; slices += s.model.height; }
  const pilot: Followed = { x: 0, y: 0, z: 0, vx: 0, vy: 0, heading: 0, length: 32 };
  const rig = new CameraRig(pilot);
  rig.setMode(1);
  rig.zoomTarget = zoom;
  for (let i = 0; i < 240; i++) cam.set(rig.update(1 / 60, pilot, H));
  cam.update(W, H);
  const time = () => {
    const t0 = performance.now();
    for (let i = 0; i < N; i++) {
      fb.beginFrame();
      for (const s of ships) { s.yaw += 0.01; stacks.draw(s); }
    }
    return (performance.now() - t0) / N;
  };
  time();
  const t = Math.min(time(), time(), time());
  console.log(`zoom ${zoom}: ${ships.length} ships ${t.toFixed(2)} ms a frame`);
}
console.log(`${DIR}: surface texels ${texels}, slices ${slices}`);
