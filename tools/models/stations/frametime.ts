/**
 * What the stations' moving parts cost to draw: each station from the isometric camera on approach
 * (as the gallery frames it), drawn alone and then with its parts, many times over; plus the cost
 * of posing the parts. From the project root:
 *   npx rolldown tools/models/stations/frametime.ts --file .gallery/frametime.mjs --platform node && node .gallery/frametime.mjs
 */
import { readdirSync, readFileSync } from 'node:fs';
import '../../gallery/common';
import { FrameBuffer } from '../../../src/render/framebuffer';
import { Camera } from '../../../src/render/camera';
import { StackRenderer, makeInstance } from '../../../src/render/stack';
import { addVoxelFile, voxelModel } from '../../../src/game/shipModels';
import { makeParts, poseParts } from '../../../src/game/stationParts';
import { CameraRig, type Followed } from '../../../src/game/cameraRig';

for (const f of readdirSync('public/models')) if (f.startsWith('station_')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));
const W = 480, H = 270;
const fb = new FrameBuffer();
fb.resize(W, H);
const cam = new Camera();
const stacks = new StackRenderer(fb, cam);
stacks.setSun(-0.4, 0.5, -0.75);
const N = 60;
let all0 = 0, all1 = 0;
for (const type of ['trading', 'military', 'research', 'shipyard', 'refinery', 'sensor', 'mining', 'den']) {
  const id = `station_${type}`, m = voxelModel(id)!;
  const st = makeInstance(m, 1);
  st.scale = type === 'den' ? 2.25 : 4.5;
  st.z = -(m.height * st.scale + 14);
  const parts = makeParts(id, st, voxelModel);
  const pilot: Followed = { x: 0, y: 200, z: 0, vx: 0, vy: 0, heading: Math.PI, length: 32 };
  const rig = new CameraRig(pilot);
  rig.setMode(1);
  rig.zoomTarget = Math.min(1, Math.max(0.3, (H * 0.8) / (2 * m.radius * st.scale)));
  for (let i = 0; i < 240; i++) cam.set(rig.update(1 / 60, pilot, H));
  cam.update(W, H);
  const time = (withParts: boolean) => {
    const t0 = performance.now();
    for (let i = 0; i < N; i++) {
      fb.beginFrame();
      if (withParts) poseParts(parts, st, i / 30, i / 15, stacks);
      stacks.draw(st);
      if (withParts) for (const p of parts) if (p.shown) stacks.draw(p.inst);
    }
    return (performance.now() - t0) / N;
  };
  time(true); time(false);
  const a = time(false), b = time(true);
  all0 += a; all1 += b;
  const vox = parts.reduce((s, p) => s + p.inst.model.count, 0);
  console.log(`${type.padEnd(9)} station ${a.toFixed(2)} ms, with ${parts.length} parts ${b.toFixed(2)} ms (+${((b / a - 1) * 100).toFixed(0)}%; part surface texels ${vox} vs ${m.count})`);
}
console.log(`all eight: ${all0.toFixed(1)} -> ${all1.toFixed(1)} ms (+${((all1 / all0 - 1) * 100).toFixed(0)}%)`);
