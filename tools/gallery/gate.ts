/**
 * Gallery: the jump gate (tools/models/jump_gate.py) as the game draws it: the fixed frame with
 * its emitter ring turned to a few angles, from each camera view, approaching the way a pilot does.
 * `npm run gallery:gate` writes gallery/gate/.
 */
import { readFileSync } from 'node:fs';
import { beatPair, saveManifest, savePng, type Shot } from './common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer, makeInstance } from '../../src/render/stack';
import { addVoxelFile, voxelModel } from '../../src/game/shipModels';
import { CameraRig, type Followed } from '../../src/game/cameraRig';

for (const id of ['jump_gate', 'jump_gate_ring']) addVoxelFile(readFileSync(`public/models/${id}.json`, 'utf8'));
const W = 480, H = 270, SCALE = 2.9;
const fb = new FrameBuffer();
fb.resize(W, H);
const cam = new Camera();
const stacks = new StackRenderer(fb, cam);
stacks.setSun(-0.4, 0.5, -0.75);
const frame = makeInstance(voxelModel('jump_gate')!, 1);
const ring = makeInstance(voxelModel('jump_gate_ring')!, 2);
for (const inst of [frame, ring]) { inst.scale = SCALE; inst.yaw = 0.6; }
const nx = Math.cos(0.6), ny = -Math.sin(0.6);
const shots: Shot[] = [];

for (const mode of [0, 1, 2]) {
  for (const [back, side] of [[900, 300], [520, -160]]) {
    // A ship lined up to fly through, `back` units short of the ring and `side` off its axis.
    const ship: Followed = { x: -nx * back - ny * side, y: -ny * back + nx * side, z: 0, vx: 0, vy: 0, heading: Math.atan2(nx, ny), length: 22 };
    const rig = new CameraRig(ship);
    rig.setMode(mode);
    for (let i = 0; i < 240; i++) cam.set(rig.update(1 / 60, ship, H));
    // Overhead cameras normally center on the ship. Frame the distant gate in those two views.
    if (mode !== 2) {
      cam.tx = ship.x * 0.045;
      cam.ty = ship.y * 0.045;
      cam.zoom = H * (back === 520 ? 0.40 : 0.32) / (frame.model.radius * SCALE);
      if (mode === 1) cam.yaw = ship.heading - 0.45;
    }
    cam.update(W, H);
    for (const turn of [0, 0.26, 0.52]) {
      ring.pitch = turn;
      const render = (): void => {
        fb.beginFrame();
        fb.color.fill(0xff140a06);
        if (stacks.visible(frame)) stacks.draw(frame);
        if (stacks.visible(ring)) stacks.draw(ring);
      };
      render();
      const name = `${['top', 'iso', 'third'][mode]}_${back}_${Math.round(turn * 100)}`;
      savePng('gate', name, fb.color, W, H, 2);
      shots.push({ name, what: `the jump gate from view ${mode}, ${back} short of the ring, ring turned ${turn} rad`, tags: { view: mode, back, turn } });
      if (mode === 1 && back === 520 && turn === 0.26)
        beatPair('gate', shots[shots.length - 1], shots, render, (n) => savePng('gate', n, fb.color, W, H, 2));
    }
  }
}
saveManifest('gate', shots);
console.log(`gallery/gate: ${shots.length} pictures`);
