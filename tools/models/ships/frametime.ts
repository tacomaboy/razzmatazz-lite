/**
 * What a busy capital fight costs to draw: two fleets of every race's heavy hulls and their escorts,
 * drawn from the game's camera many times over. Run it on the published fleet and on another folder
 * of models (SHIP_MODELS) to compare a redesign against what it replaces. From the project root:
 *   npx rolldown tools/models/ships/frametime.ts --file .gallery/shiptime.mjs --platform node
 *   node .gallery/shiptime.mjs                       (public/models)
 *   SHIP_MODELS=tools/models/out/ships/vox node .gallery/shiptime.mjs
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { savePng } from '../../gallery/common';
import { createHash } from 'node:crypto';
import { Particles } from '../../../src/render/particles';
import { outlinePass, depthOfField } from '../../../src/render/post';
import { setWorldBeat } from '../../../src/render/worldBeat';
import { drawManeuverEcho, drawManeuverFx, maneuverFx, maneuverLight } from '../../../src/render/maneuverFx';
import type { Ship } from '../../../src/game/world';
import { makeParts, poseParts } from '../../../src/game/stationParts';
import { FrameBuffer } from '../../../src/render/framebuffer';
import { Camera } from '../../../src/render/camera';
import { StackRenderer, makeInstance, stackStats, type StackInstance } from '../../../src/render/stack';
import { addVoxelFile, voxelModel, voxelSize } from '../../../src/game/shipModels';
import { CLASSES, RACES } from '../../../src/game/races';
import { CameraRig, VIEW_ISO, type Followed } from '../../../src/game/cameraRig';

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
  rig.setMode(VIEW_ISO);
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

for (const f of readdirSync('public/models')) if (f.startsWith('station_military')) {
  addVoxelFile(readFileSync('public/models/' + f, 'utf8'));
}
const station = makeInstance(voxelModel('station_military')!, 91);
station.scale = 4.5;
station.z = -(station.model.height * station.scale + 14);
const parts = makeParts('station_military', station, voxelModel);

for (const [label, w, h] of [['desktop', W, H], ['phone', 507, 234]] as const) {
  fb.resize(w, h);
  const ships = fleet(900 / Math.sqrt(0.3));
  const pilot: Followed = { x: 0, y: 0, z: 0, vx: 0, vy: 0, heading: 0, length: 32 };
  const rig = new CameraRig(pilot);
  rig.setMode(VIEW_ISO);
  rig.zoomTarget = 0.3;
  for (let i = 0; i < 240; i++) cam.set(rig.update(1 / 60, pilot, h));
  cam.update(w, h);
  const active = ships.map((inst, i) => i % 10 === 2 || i % 10 === 6 ? {
    inst, race: Math.floor(i / 10), length: 2 * inst.model.radius * inst.scale,
    rad: inst.model.radius * inst.scale * 0.4,
    remoteManeuver: { kind: 'jink', dir: 1, t: 0, dur: 0.75, accent: 0.25 },
  } : null);
  const kinds = ships.map((inst) => CLASSES.findIndex((c) => inst.model.name.endsWith('_' + c.key)));
  const totals = new Float64Array(8), hullTime = new Float64Array(CLASSES.length);
  const particles = new Particles();
  const ramp = Uint32Array.of(0xffd8ffff, 0xff56aaff, 0xff563859);
  const ground = () => -500;
  const measured = N * 3;
  const strength = process.env.BENCH_NO_DOF ? 0 : 0.6;
  for (let frame = 0; frame < N + measured; frame++) {
    const time = frame / 60;
    const start = performance.now();
    fb.beginFrame();
    fb.color.fill(0xff211515);
    stacks.time = time;
    const clear = performance.now();
    setWorldBeat(time * 2, !process.env.BENCH_NO_BEAT);
    const beat = performance.now();
    poseParts(parts, station, time, stacks);
    stacks.draw(station);
    for (const part of parts) if (part.shown) stacks.draw(part.inst);
    const stationEnd = performance.now();
    const stationSplats = stackStats.splats;
    const effects = [];
    for (let i = 0; i < ships.length; i++) {
      const inst = ships[i], s = active[i];
      inst.yaw += 0.01;
      inst.flash = inst.id % 19 === 0 ? 0.35 : 0;
      if (!stacks.visible(inst)) continue;
      const stamp = performance.now();
      if (s) {
        s.remoteManeuver.t = time % 0.75;
        const ship = s as unknown as Ship, effect = maneuverFx(ship)!;
        effects.push({ ship, effect });
        stacks.draw(inst, maneuverLight(effect));
      } else stacks.draw(inst);
      if (frame >= N) hullTime[kinds[i]] += performance.now() - stamp;
    }
    const fleetSplats = stackStats.splats - stationSplats;
    const fleetEnd = performance.now();
    outlinePass(fb, cam);
    const outlines = performance.now();
    for (const { ship, effect } of effects) {
      drawManeuverEcho(stacks, ship, effect);
      drawManeuverFx(fb, cam, ship, effect, stacks);
    }
    const fxEnd = performance.now();
    for (const inst of ships) for (let i = 0; i < 4; i++)
      particles.spawn(inst.x + i * 3, inst.y, 5 + i * 3, i * 25, -65, 10, 0.12 + i * 0.06, 5 + i, ramp);
    particles.update(1 / 60, ground);
    particles.draw(fb, cam);
    const particleEnd = performance.now();
    depthOfField(fb, 0, 175, strength);
    const end = performance.now();
    if (frame >= N) {
      const times = [end - start, clear - start, beat - clear, stationEnd - beat, fleetEnd - stationEnd,
        fxEnd - outlines, particleEnd - fxEnd, end - particleEnd + outlines - fleetEnd];
      for (let i = 0; i < times.length; i++) totals[i] += times[i];
    }
    if (frame === N) {
      const pixels = fb.ids.reduce((n, id) => n + Number(id > 0 && id <= ships.length), 0);
      console.log(label, 'fleet splats / surviving ship pixels:', fleetSplats, '/', pixels);
    }
    if (frame === N || frame === N * 3 || frame === N + measured - 1) {
      const hash = createHash('sha256');
      for (const plane of [fb.color, fb.depth, fb.ids]) hash.update(Buffer.from(plane.buffer));
      console.log(label, 'frame', frame, hash.digest('hex'));
      if (process.env.BENCH_PNG) savePng('performance', process.env.BENCH_PNG + '-' + label + '-' + frame, fb.color, w, h, 2);
    }
  }
  console.log(label, w + 'x' + h, 'ms (total, clear, beat, station, fleet, echoes/glow, particles, post):',
    Array.from(totals, (n) => (n / measured).toFixed(3)).join(' / '));
  for (let i = 0; i < CLASSES.length; i++) {
    const group = ships.filter((_, j) => kinds[j] === i);
    if (!group.length) continue;
    const texels = group.reduce((n, s) => n + s.model.count, 0);
    const slices = group.reduce((n, s) => n + s.model.height, 0);
    console.log(' ', CLASSES[i].key, (hullTime[i] / measured).toFixed(2), 'ms across', group.length, 'hulls,', texels, 'texels,', slices, 'slices');
  }
}
