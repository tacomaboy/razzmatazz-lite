/**
 * Gallery: depth of field. The player's fighter with a freighter beside it, a cruiser and a station
 * farther off, over a sector's sky, from the isometric and third-person cameras at several zooms:
 * each shot twice, without the blur and with it, and the cost of the pass timed.
 * `npm run gallery:dof` writes gallery/dof/.
 */
import { readFileSync } from 'node:fs';
import { saveManifest, savePng, type Shot } from './common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { Backdrop } from '../../src/render/backdrop';
import { SunFx } from '../../src/render/sun';
import { StackRenderer, makeInstance } from '../../src/render/stack';
import { addVoxelFile, voxelModel, voxelModelTinted } from '../../src/game/shipModels';
import { addPartsFile } from '../../src/game/stationParts';
import { Ship } from '../../src/game/world';
import { CameraRig, VIEW_ISO, VIEW_THIRD, type Followed } from '../../src/game/cameraRig';
import { C_CRUISER, C_FIGHTER, C_FREIGHTER, RACES, R_OSSAR } from '../../src/game/races';
import { SECTORS } from '../../src/world/sector';
import { depthOfField, dofStrength, outlinePass } from '../../src/render/post';

for (const m of ['ossar_fighter', 'ossar_freighter', 'ossar_cruiser', 'station_trading']) addVoxelFile(readFileSync(`public/models/${m}.json`, 'utf8'));
try { for (const id of addPartsFile(readFileSync('public/models/station_trading.parts.json', 'utf8'))) addVoxelFile(readFileSync(`public/models/${id}.json`, 'utf8')); } catch { /* no moving parts */ }

const W = 480, H = 270;
const fb = new FrameBuffer();
fb.resize(W, H);
const cam = new Camera();
const stacks = new StackRenderer(fb, cam);
const def = SECTORS[0];
const sky = new Backdrop(def.sky.seed, def.sun, def.sky.hues);
const sun = new SunFx(0, sky);
stacks.setSun(def.sun.travel[0], def.sun.travel[1], def.sun.travel[2]);
stacks.light = def.sun.light;

const tint = (m: string) => voxelModelTinted(m, RACES[R_OSSAR].color)!;
const mk = (cls: number, m: string, id: number) => new Ship(R_OSSAR, cls, 1, tint(m), id);
const me = mk(C_FIGHTER, 'ossar_fighter', 1), mate = mk(C_FREIGHTER, 'ossar_freighter', 2), big = mk(C_CRUISER, 'ossar_cruiser', 3);
const st = makeInstance(tint('station_trading'), 9);
st.scale = 4.5; st.x = 430; st.y = 790; st.z = -60;
const place = (s: Ship, x: number, y: number, yaw: number) => Object.assign(s.inst, { x, y, z: 0, yaw });
const HEAD = 0.5;
place(me, 0, 0, HEAD);
place(mate, 85, 120, HEAD + 0.3);
place(big, 60, 330, HEAD - 0.4);
const pilot: Followed = { x: 0, y: 0, z: 0, vx: 0, vy: 0, heading: HEAD, length: me.length };

let rig: CameraRig;
function frame(mode: number, zoom: number, dof: boolean): number {
  rig = new CameraRig(pilot);
  rig.setMode(mode);
  rig.zoomTarget = zoom;
  for (let i = 0; i < 240; i++) cam.set(rig.update(1 / 60, pilot, H));
  cam.update(W, H);
  fb.beginFrame();
  sky.begin(cam);
  for (const inst of [me.inst, mate.inst, big.inst, st]) if (stacks.visible(inst)) stacks.draw(inst);
  outlinePass(fb, cam);
  sky.drawSky(fb, cam);
  sky.drawStars(fb, cam, 1.5);
  sun.drawBody(fb, cam, 1.5);
  sun.drawGlare(fb, cam, 1.5);
  const zf = (pilot.x - cam.tx) * cam.fx + (pilot.y - cam.ty) * cam.fy + (0 - cam.tz) * cam.fz;
  const s = dofStrength(rig.closeness);
  if (dof) depthOfField(fb, zf, me.length * 0.7, s);
  return s;
}

const shots: Shot[] = [];
const VIEWS: [number, number, string][] = [[VIEW_ISO, 0.6, 'iso_out'], [VIEW_ISO, 1.3, 'iso'], [VIEW_ISO, 2.6, 'iso_in'], [VIEW_THIRD, 1, 'third'], [VIEW_THIRD, 1.6, 'third_in'], [VIEW_THIRD, 3, 'third_max']];
for (const [mode, zoom, name] of VIEWS) {
  for (const dof of [false, true]) {
    const s = frame(mode, zoom, dof);
    const n = `${name}_${dof ? 'dof' : 'plain'}`;
    savePng('dof', n, fb.color, W, H, 2);
    shots.push({ name: n, what: `the player's fighter in focus, ${dof ? 'with' : 'without'} depth of field (strength ${s.toFixed(2)})`, tags: { view: name, dof: dof ? 'on' : 'off' } });
    if (dof) console.log(`${name}: strength ${s.toFixed(2)} closeness ${rig.closeness.toFixed(2)}`);
  }
}
// Cost of the pass: the worst case shown (close chase), many runs.
frame(VIEW_THIRD, 3, false);
const keepC = fb.color.slice();
const zf = (pilot.x - cam.tx) * cam.fx + (pilot.y - cam.ty) * cam.fy + (0 - cam.tz) * cam.fz;
for (const [label, str] of [['strength 1.0', 1], ['strength 0.4', 0.4]] as const) {
  for (let i = 0; i < 50; i++) { fb.color.set(keepC); depthOfField(fb, zf, me.length * 0.7, str); }
  const t0 = performance.now(), N = 400;
  for (let i = 0; i < N; i++) { fb.color.set(keepC); depthOfField(fb, zf, me.length * 0.7, str); }
  console.log(`depthOfField ${label}: ${((performance.now() - t0) / N * 1000).toFixed(0)} us/frame`);
}
saveManifest('dof', shots);
console.log(`${shots.length} pictures in gallery/dof`);
