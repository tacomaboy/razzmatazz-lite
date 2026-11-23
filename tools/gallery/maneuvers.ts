/** Real maneuver poses and the flight renderer's lighting, sampled around each accent. */
import { readdirSync, readFileSync } from 'node:fs';
import { saveManifest, savePng, type Shot } from './common';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import type { ManeuverKind } from '../../src/game/maneuvers';
import { C_FIGHTER } from '../../src/game/races';
import { World, type Controls } from '../../src/game/world';
import { Backdrop } from '../../src/render/backdrop';
import { Camera } from '../../src/render/camera';
import { FrameBuffer } from '../../src/render/framebuffer';
import { drawManeuverEcho, drawManeuverFx, maneuverFx, maneuverLight } from '../../src/render/maneuverFx';
import { outlinePass } from '../../src/render/post';
import { StackRenderer } from '../../src/render/stack';
import { SECTORS } from '../../src/world/sector';

for (const f of readdirSync('public/models')) {
  if (f.endsWith('.json') && !f.endsWith('.parts.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));
}
const models = buildModels(), cam = new Camera(), fb = new FrameBuffer();
const W = 320, H = 180, dt = 1 / 120, repeats = 160;
fb.resize(W, H);
const stacks = new StackRenderer(fb, cam);
const sheet = new Uint32Array(W * H * 12);
const idle: Controls = { steer: 0, thrust: 0, boost: false, fire: false, missile: false, aimX: 0, aimY: 0, aimValid: false };
const kinds: ManeuverKind[] = ['roll', 'flip', 'kick', 'jink'];
const shots: Shot[] = [];
let extra = 0, fxOnly = 0;
for (const [row, kind] of kinds.entries()) {
  const world = new World(models, stacks, { multiplayer: true });
  world.loadSector(0, false);
  world.chooseStarter(world.host, row, C_FIGHTER);
  for (const s of world.ships) if (!s.pilot) s.alive = false;
  const ship = world.host.ship, def = SECTORS[world.sectorIndex];
  const sky = new Backdrop(def.sky.seed, def.sun, def.sky.hues);
  stacks.setSun(...def.sun.travel);
  stacks.light = def.sun.light;
  ship.heading = 0;
  ship.vx = 0;
  ship.vy = 95;
  ship.boost = ship.boostMax;
  world.update(dt);
  world.beginFrame();
  if (!world.startManeuver(world.host, kind, 1)) throw new Error(`Could not start ${kind}`);
  const { accent, dur } = world.host.maneuver!;
  maneuverFx(ship);
  const times = kind === 'flip' ? [dur * 0.23, accent + 0.03, dur * 0.8]
    : kind === 'jink' ? [0.065, Math.max(0.085, accent + dt), dur * 0.6]
    : [dur * 0.15, Math.max(dur * 0.23, accent + dt), dur * 0.77];
  for (const [column, time] of times.entries()) {
    while (world.host.maneuver && world.host.maneuver.t + 1e-8 < time) {
      world.control(world.host, idle);
      world.update(dt);
      // Keep the same pose history between pictures as the flight renderer.
      maneuverFx(ship);
    }
    const fx = maneuverFx(ship);
    if (!fx) throw new Error(`Missing ${kind} at ${time}`);
    cam.set({ tx: ship.inst.x, ty: ship.inst.y, tz: ship.inst.z, yaw: 0.48, pitch: 0.88, fov: 0, zoom: 60 / ship.length });
    cam.update(W, H);
    stacks.time = world.time;
    const frame = (effects: boolean): number => {
      fb.beginFrame();
      sky.begin(cam);
      if (effects) stacks.draw(ship.inst, maneuverLight(fx));
      else stacks.draw(ship.inst);
      outlinePass(fb, cam);
      sky.drawSky(fb, cam);
      sky.drawStars(fb, cam, 1.5);
      if (!effects) return 0;
      const start = performance.now();
      drawManeuverEcho(stacks, ship, fx);
      drawManeuverFx(fb, cam, ship, fx, stacks);
      return performance.now() - start;
    };
    // Alternate order so cached background work and JIT warmup do not favor one version.
    for (let i = 0; i < 20; i++) { frame(false); frame(true); }
    const measure = (effects: boolean): number => {
      const start = performance.now();
      fxOnly += frame(effects);
      return performance.now() - start;
    };
    for (let i = 0; i < repeats; i += 2) {
      extra += measure(true) - measure(false);
      extra -= measure(false) - measure(true);
    }
    frame(true);
    const name = `${kind}-${column + 1}`;
    savePng('maneuvers', name, fb.color, W, H, 2);
    shots.push({ name, what: `${kind} at ${Math.round(fx.t * 1000)} ms`, tags: { kind, time: fx.t } });
    for (let y = 0; y < H; y++) sheet.set(fb.color.subarray(y * W, (y + 1) * W), (row * H + y) * W * 3 + column * W);
  }
}
savePng('maneuvers', 'contact-sheet', sheet, W * 3, H * 4, 1);
saveManifest('maneuvers', shots);
const frames = repeats * shots.length;
console.log(`12 frames written. Mean per frame at ${W}x${H}: +${(extra / frames).toFixed(3)} ms including hull lighting, ${(fxOnly / frames).toFixed(3)} ms for echoes and glow.`);
