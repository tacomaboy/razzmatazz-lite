/**
 * The bugs of LUMEN SHARD in pictures (docs/planet-plan.md, phase 2): a turntable of each bug at each
 * wing pose (the voxelized Blender models), a swarm over the terrain and the sky over the hive's mouth,
 * a lancer's mark, flare and dive, a spitter's acid, kills splatting the ground, and the broodmother in
 * each of her three phases (her sacs, her sinking into the cloud, her charge).
 *
 *   npm run gallery:bugs   (pictures in gallery/bugs/)
 */
import { readdirSync, readFileSync } from 'node:fs';
import { saveManifest, savePng, type Shot } from './common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer, type StackInstance } from '../../src/render/stack';
import { outlinePass } from '../../src/render/post';
import { drawBeam } from '../../src/render/particles';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { World, type Ship } from '../../src/game/world';
import { CameraRig, VIEW_ISO, VIEW_NAMES, VIEW_THIRD, VIEW_TOP } from '../../src/game/cameraRig';
import { TerrainRenderer } from '../../src/render/terrain';
import { SURFACES, sectorDef, surfaceIndexOf } from '../../src/world/surface';
import { BUGS, BUG_KINDS, BUG_MODE, K_BROOD, K_LANCER, K_SKITTER, K_SPITTER, POSES, bugModel } from '../../src/game/bugs';

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));
{
  let s = 777;
  Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

const W = 320, H = 180;
const fb = new FrameBuffer();
fb.resize(W, H);
const cam = new Camera();
const stacks = new StackRenderer(fb, cam);
const models = buildModels();
const shots: Shot[] = [];
const SET = 'bugs';
const LUMEN = surfaceIndexOf(2, 'LUMEN SHARD');
const lumen = SURFACES.find((d) => d.planet === 'LUMEN SHARD')!;
let terrain: TerrainRenderer | null = null;

function draw(w: World): void {
  fb.beginFrame();
  const list: StackInstance[] = [];
  for (const r of w.rocks) list.push(r.inst);
  for (const s of w.ships) if (s.alive) {
    s.inst.ghost = s.fauna && s.z > 70 ? 0.5 : 0;
    list.push(s.inst);
    if (s.fauna) for (const c of s.fauna.sacs) if (c.alive) list.push(c.inst);
  }
  for (const inst of list) if (stacks.visible(inst)) stacks.draw(inst);
  const t = terrain!;
  t.draw(fb, cam, w.time);
  for (const q of w.bugs.splats) t.splat(fb, cam, q.x, q.y, q.r, w.bugs.fade(q), q.seed);
  for (const s of w.ships) if (s.alive) t.shadow(fb, cam, s.x, s.y, s.z, Math.max(s.rad, s.length * 0.45));
  outlinePass(fb, cam);
  w.particles.draw(fb, cam);
  for (const b of w.bolts) if (!b.missile) drawBeam(fb, cam, b.x, b.y, b.z, b.x - b.vx * b.len, b.y - b.vy * b.len, b.z - b.vz * b.len, b.core, b.glow, b.thick);
  t.drawSky(fb, cam, w.time);
}

function view(w: World, rig: CameraRig, follow: Ship, settle = 1): void {
  let params = rig.update(1 / 60, follow, H);
  for (let i = 0; i < settle * 60; i++) params = rig.update(1 / 60, follow, H);
  cam.set(params);
  cam.update(W, H);
  draw(w);
}

function talk(w: World): void {
  const s = w.story;
  for (let k = 0; k < 6; k++) {
    for (let i = 0; i < 100 && s.talking && !s.choosing; i++) s.advance();
    if (s.choosing) w.chooseReply(0);
  }
}

function world(): World {
  const w = new World(models, stacks);
  talk(w);
  w.npcSpecials = false;
  w.loadSector(LUMEN, false);
  const h = w as unknown as { raidTimer: number; distressTimer: number; trafficTimer: number };
  h.raidTimer = h.distressTimer = h.trafficTimer = 1e9;
  for (const s of w.ships) if (!s.pilot) s.alive = false;
  w.bugs.ambient = false;
  w.update(1 / 60);
  stacks.setSun(...sectorDef(LUMEN).sun.travel);
  terrain ??= new TerrainRenderer(w.surface!, sectorDef(LUMEN).sun.travel, sectorDef(LUMEN).sun.light);
  return w;
}
const save = (name: string, what: string, tags: Record<string, string>, scale = 3): void => {
  savePng(SET, name, fb.color, W, H, scale);
  shots.push({ name, what, tags });
};
const put = (s: Ship, x: number, y: number, heading = 0): void => { s.x = x; s.y = y; s.heading = heading; s.vx = s.vy = 0; s.inst.x = x; s.inst.y = y; s.inst.yaw = heading; };
const run = (w: World, secs: number, each?: () => void): void => { for (let i = 0; i < secs * 60; i++) { w.update(1 / 60); each?.(); } };
const heal = (s: Ship): void => { s.hull = s.hullMax; s.shield = s.shieldMax; };

// ---- turntables: every bug at every wing pose, from four sides ---------------------------------------
{
  const w = world();
  const p = w.host.ship;
  put(p, 300, 300);
  p.alive = false;
  for (let kind = 0; kind < BUG_KINDS.length; kind++) {
    const poses = kind === K_LANCER ? POSES : POSES.slice(0, 3);
    for (let pose = 0; pose < poses.length; pose++) {
      // A strip of four headings, each its own frame, side by side.
      const strip = new Uint32Array(W * 4 * H);
      for (let k = 0; k < 4; k++) {
        const b = w.bugs.spawn(kind, 5000, 5000, (k * Math.PI) / 2 + 0.6);
        b.z = 0;
        b.inst.model = bugModel(kind, pose);
        b.inst.x = b.x; b.inst.y = b.y; b.inst.z = 0; b.inst.yaw = b.heading; b.inst.roll = 0; b.inst.pitch = 0;
        const rig = new CameraRig(b);
        rig.setMode(VIEW_ISO);
        rig.zoomMul = rig.zoomTarget = Math.min(8, 34 / Math.sqrt(BUGS[kind].length));
        let params = rig.update(1 / 60, b, H);
        for (let i = 0; i < 90; i++) params = rig.update(1 / 60, b, H);
        cam.set(params);
        cam.update(W, H);
        fb.beginFrame();
        stacks.draw(b.inst);
        if (b.fauna) for (const c of b.fauna.sacs) {
          w.bugs.show(b, 0);
          b.inst.model = bugModel(kind, pose);
          stacks.draw(c.inst);
        }
        terrain!.draw(fb, cam, 0);
        terrain!.shadow(fb, cam, b.x, b.y, b.z, Math.max(b.rad, b.length * 0.45));
        outlinePass(fb, cam);
        terrain!.drawSky(fb, cam, 0);
        for (let y = 0; y < H; y++) strip.set(fb.color.subarray(y * W, y * W + W), y * W * 4 + k * W);
        b.alive = false;
        w.ships.splice(w.ships.indexOf(b), 1);
      }
      const name = `turntable_${BUG_KINDS[kind]}_${POSES[pose]}`;
      savePng(SET, name, strip, W * 4, H, 2);
      shots.push({ name, what: `the ${BUGS[kind].name.toLowerCase()} with its wings ${POSES[pose] === 'fold' ? 'folded for the dive' : POSES[pose]}, from four sides (ISO view, close)`, tags: { bug: BUG_KINDS[kind], pose: POSES[pose] } });
    }
  }
}

// ---- a swarm over the terrain, and the sky over the hive's mouth --------------------------------------
{
  const w = world();
  const p = w.host.ship;
  const d = lumen.descent;
  put(p, d.x, d.y, d.heading);
  const sw = w.bugs.spawnSwarm(12, d.x + 700, d.y + 300);
  w.bugs.spawn(K_SPITTER, d.x + 500, d.y - 400);
  run(w, 4, () => heal(p));
  const rig = new CameraRig(p);
  // (Pulled back: a swarm boils a few hundred out round its prey.)
  for (const v of [VIEW_TOP, VIEW_ISO, VIEW_THIRD]) {
    rig.setMode(v);
    rig.zoomMul = rig.zoomTarget = v === VIEW_THIRD ? 0.8 : 0.45;
    view(w, rig, p);
    save(`swarm_${VIEW_NAMES[v].toLowerCase().replace(/ /g, '_')}`, `a swarm of ${sw.members.length} skitters on the pilot over LUMEN SHARD, a spitter's acid in the air (${VIEW_NAMES[v]})`, { set: 'swarm', view: VIEW_NAMES[v] });
  }
  // Shoot some down: splats on the ground.
  const hid = w as unknown as { damage(s: Ship, dmg: number, x: number, y: number, z: number, a: Ship | null): void };
  for (const s of sw.members.slice(0, 6)) hid.damage(s, 999, s.x, s.y, 0, p);
  run(w, 0.4, () => heal(p));
  rig.setMode(VIEW_ISO);
  rig.zoomMul = rig.zoomTarget = 0.45;
  view(w, rig, p);
  save('kills', 'six skitters shot down: chitin and acid, and their splats on the ground', { set: 'swarm' });
  run(w, 3, () => heal(p));
  rig.setMode(VIEW_TOP);
  rig.zoomMul = rig.zoomTarget = 0.45;
  view(w, rig, p);
  save('splats', 'the splats a few seconds on, drying (top view)', { set: 'swarm' });
  // The hive's mouth, with the ambient spawner's guards up.
  const hive = lumen.hive!;
  w.bugs.ambient = true;
  put(p, hive.x - 2600, hive.y);
  run(w, 6, () => heal(p));
  put(p, hive.x - 700, hive.y - 300, Math.PI / 2);
  for (const s of w.ships) if (s.fauna?.kind === K_BROOD) s.alive = false;
  w.bugs.broodUp = true;
  run(w, 2, () => heal(p));
  rig.setMode(VIEW_ISO);
  rig.zoomMul = rig.zoomTarget = 0.4;
  view(w, rig, p);
  save('hive_mouth', 'over the hive\'s mouth: its guard swarm, spitters and a lancer high above', { set: 'hive' });
}

// ---- a lancer: the mark, the flare, the dive -------------------------------------------------------------
{
  const w = world();
  const me = w.host, p = me.ship;
  put(p, 3000, 5000, Math.PI / 2);
  const ln = w.bugs.spawn(K_LANCER, 3200, 5300);
  ln.fauna!.cd = 0; ln.fauna!.t = 2;
  // (Framed on the lancer: it hangs ahead of the pilot, and high.)
  const rig = new CameraRig(ln);
  rig.setMode(VIEW_ISO);
  rig.zoomMul = rig.zoomTarget = 0.6;
  const want = [BUG_MODE.circle, BUG_MODE.mark, BUG_MODE.flare, BUG_MODE.dive];
  const names = ['circling high (out of reach, seen through the high cloud)', 'marking: over the pilot\'s line, its shadow the warning', 'the flare: wings up, glowing, screeching (0.8 s)', 'the dive: wings folded, straight through the flight plane'];
  let k = 0, t = 0;
  for (let f = 0; f < 60 * 14 && k < want.length; f++) {
    me.steerCmd.thrust = 0.7;
    w.update(1 / 60);
    heal(p);
    t += 1 / 60;
    if (ln.fauna!.mode === want[k] && (k > 0 || t > 1)) {
      if (want[k] === BUG_MODE.dive) for (let i = 0; i < 8; i++) w.update(1 / 60);
      view(w, rig, ln, 0.3);
      save(`lancer_${k}`, `a lancer, ${names[k]}`, { set: 'lancer' });
      k++;
    }
  }
}

// ---- the broodmother's three phases ----------------------------------------------------------------------
{
  const w = world();
  const me = w.host, p = me.ship;
  const hive = lumen.hive!;
  put(p, hive.x + 700, hive.y, -Math.PI / 2);
  const bm = w.bugs.spawnBrood(hive.x, hive.y);
  const f = bm.fauna!;
  run(w, 5, () => { heal(p); p.x = hive.x + 750; p.y = hive.y; });
  // (Framed on her: she hangs back 600 to 800 from the pilot.)
  const rig = new CameraRig(bm);
  const hid = w as unknown as { damage(s: Ship, dmg: number, x: number, y: number, z: number, a: Ship | null): void };
  const shot = (name: string, what: string, v = VIEW_ISO): void => {
    if (process.env.BUG_DEBUG) console.log(name, bm.alive, (bm.x - p.x).toFixed(0), (bm.y - p.y).toFixed(0), bm.z.toFixed(0), f.mode, bm.inst.scale, bm.inst.model.name);
    rig.setMode(v);
    rig.zoomMul = rig.zoomTarget = 0.5;
    view(w, rig, bm);
    save(name, what, { set: 'brood', phase: String(f.phase + 1) });
  };
  run(w, 8, () => heal(p));
  shot('brood_1', 'the broodmother, first phase: four gland sacs on her back swelling to spit, skitters pouring out of her');
  shot('brood_1_top', 'the same from above', VIEW_TOP);
  // Burst a sac.
  const sac = f.sacs[0];
  for (let i = 0; i < 60 && sac.alive; i++) hid.damage(bm, 25, sac.inst.x, sac.inst.y, sac.inst.z, p);
  run(w, 0.3, () => heal(p));
  shot('brood_burst', 'a gland sac burst: she reels, stunned, acid everywhere');
  hid.damage(bm, bm.hullMax, bm.x, bm.y, 0, p);
  run(w, 0.8, () => heal(p));
  shot('brood_sink', 'at 66%: she shrieks and sinks into the low cloud (out of reach)');
  run(w, 6, () => { heal(p); return; });
  for (let i = 0; i < 600 && f.mode !== BUG_MODE.fight; i++) { w.update(1 / 60); heal(p); }
  put(p, bm.x + 700, bm.y, -Math.PI / 2);
  run(w, 4, () => heal(p));
  shot('brood_2', 'second phase: up somewhere else, her sacs spitting in pairs');
  hid.damage(bm, bm.hullMax, bm.x, bm.y, 0, p);
  for (let i = 0; i < 600 && !(f.phase === 2 && f.mode === BUG_MODE.fight); i++) { w.update(1 / 60); heal(p); }
  put(p, bm.x + Math.sin(bm.heading) * 600, bm.y + Math.cos(bm.heading) * 600, bm.heading + Math.PI);
  for (let i = 0; i < 60 * 20 && f.mode !== BUG_MODE.flare; i++) { w.update(1 / 60); heal(p); }
  shot('brood_3_flare', 'third phase: the screech before her charge');
  for (let i = 0; i < 60 * 3 && f.mode !== BUG_MODE.charge; i++) { w.update(1 / 60); heal(p); }
  for (let i = 0; i < 20; i++) { w.update(1 / 60); heal(p); }
  shot('brood_3_charge', 'and the charge, like a lancer\'s dive');
}

saveManifest(SET, shots);
console.log(`${shots.length} pictures in gallery/${SET}/`);
void K_SKITTER;
