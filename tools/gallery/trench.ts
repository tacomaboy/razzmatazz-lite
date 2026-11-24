/**
 * The Seam on the Spindle in pictures (docs/trench-plan.md): the Spindle lying in GRAXIS's ring (its ward up
 * and down), the descent into it, the run (at the mouth, mid-run and the well)
 * from the four camera views, the barriers and a girder, the rim guns firing, the Bellows open and shut,
 * and the ward falling. A frame-time run closes it: what the trench passes cost per view.
 *
 *   npm run gallery:trench   (pictures in gallery/trench/)
 */
import { readdirSync, readFileSync } from 'node:fs';
import { saveManifest, savePng, type Shot } from './common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer, type StackInstance } from '../../src/render/stack';
import { outlinePass } from '../../src/render/post';
import { drawBeam } from '../../src/render/particles';
import { Backdrop } from '../../src/render/backdrop';
import { setWorldBeat } from '../../src/render/worldBeat';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { World, TRENCH_GUN_ID, type Ship } from '../../src/game/world';
import { CameraRig, VIEW_FIRST, VIEW_ISO, VIEW_NAMES, VIEW_THIRD, VIEW_TOP } from '../../src/game/cameraRig';
import { TerrainRenderer } from '../../src/render/terrain';
import { TrenchRenderer, buildTrenchImage } from '../../src/render/trench';
import { TRENCH_SURFACE, sectorDef } from '../../src/world/surface';
import { TRENCH_X, TR_WON, VENT_R, WELL_Y } from '../../src/game/trench';
import { PlanetRenderer } from '../../src/render/planets';
import { spindleFrame } from '../../src/world/spindle';

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));

const W = 320, H = 180;
const fb = new FrameBuffer();
fb.resize(W, H);
const cam = new Camera();
const stacks = new StackRenderer(fb, cam);
const models = buildModels();
const shots: Shot[] = [];
const SET = 'trench';
const def = sectorDef(TRENCH_SURFACE);
const backdrop = new Backdrop(def.sky.seed, def.sun, def.sky.hues);
let renderer: TrenchRenderer | null = null;

/** One frame as main.ts draws the Seam: the stacks (ships, rim guns, missiles), the hull, outlines, particles, shots, space, the ward. */
function draw(w: World): void {
  setWorldBeat(w.driveBeat);
  fb.beginFrame();
  const list: StackInstance[] = [];
  for (const t of w.trench.layout.turrets) if (t.alive) list.push(t.inst);
  for (const s of w.ships) if (s.alive) list.push(s.inst);
  for (const b of w.bolts) if (b.missile) list.push(b.missile);
  for (const inst of list) if (stacks.visible(inst)) stacks.draw(inst);
  renderer ??= new TrenchRenderer(w.surface!, def.sun.travel, def.sun.light);
  renderer.trench = w.trench;
  renderer.draw(fb, cam, w.time);
  outlinePass(fb, cam);
  w.particles.draw(fb, cam);
  for (const b of w.bolts) if (!b.missile) drawBeam(fb, cam, b.x, b.y, b.z, b.x - b.vx * b.len, b.y - b.vy * b.len, b.z - b.vz * b.len, b.core, b.glow, b.thick);
  backdrop.drawSky(fb, cam);
  backdrop.drawStars(fb, cam, 0);
  renderer.drawSky(fb, cam, w.time);
}
function frame(w: World, rig: CameraRig, follow: Ship, settle = 1): void {
  let params = rig.update(1 / 60, follow, H);
  for (let i = 0; i < settle * 60; i++) params = rig.update(1 / 60, follow, H);
  cam.set(params);
  cam.update(W, H);
  draw(w);
}
const shot = (name: string, what: string, tags: Record<string, string> = {}): void => { savePng(SET, name, fb.color, W, H); shots.push({ name, what, tags }); };
const step = (w: World, secs: number, each?: () => void, until?: () => boolean): void => {
  for (let t = 0; t < secs; t += 1 / 60) { each?.(); w.update(1 / 60); if (until?.()) break; }
};
const keep = (w: World): void => { for (const q of w.pilots) { q.ship.hull = q.ship.hullMax; q.ship.shield = q.ship.shieldMax; } };
function pose(p: Ship, x: number, y: number, h: number, v = 0): void {
  p.x = x; p.y = y; p.heading = h; p.vx = Math.sin(h) * v; p.vy = Math.cos(h) * v; p.angVel = 0;
  p.inst.x = x; p.inst.y = y; p.inst.yaw = h;
}
function storyWorld(): World {
  const w = new World(models, stacks);
  w.npcSpecials = false;
  w.story.resume({ id: 'trench_run', flags: ['warm'], timer: -1, log: [], complete: false, ending: '' });
  for (let k = 0; k < 8; k++) { for (let i = 0; i < 100 && w.story.talking && !w.story.choosing; i++) w.story.advance(); if (w.story.choosing) w.chooseReply(0); }
  return w;
}

// ---- the Spindle in space: the approach over GRAXIS's ring -----------------------------------------
const spindleTimes: number[] = [], planetTimes: number[] = [];
{
  const d = storyWorld();
  const sdef = sectorDef(0);
  const planets = new PlanetRenderer(sdef.planets, sdef.sun.travel);
  const sky = new Backdrop(sdef.sky.seed, sdef.sun, sdef.sky.hues);
  const sf = spindleFrame()!;
  const p = d.host.ship;
  stacks.setSun(...sdef.sun.travel);
  const space = (rig: CameraRig, settle = 1.5): void => {
    let params = rig.update(1 / 60, p, H);
    for (let i = 0; i < settle * 60; i++) params = rig.update(1 / 60, p, H);
    cam.set(params);
    cam.update(W, H);
    setWorldBeat(d.driveBeat);
    fb.beginFrame();
    for (const s of d.ships) if (s.alive && stacks.visible(s.inst)) stacks.draw(s.inst);
    outlinePass(fb, cam);
    planets.spindle!.ward = d.spindleWardUp() ? 1 : 0;
    // (Timed: the median of a dozen passes over the same frame, each from the frame as it was before them.)
    const c0 = fb.color.slice(), d0 = fb.depth.slice();
    const runs: number[] = [];
    const all: number[] = [];
    for (let i = 0; i < 12; i++) { fb.color.set(c0); fb.depth.set(d0); const t1 = performance.now(); planets.draw(fb, cam); all.push(performance.now() - t1); runs.push(planets.spindle!.ms); }
    runs.sort((a, b) => a - b);
    all.sort((a, b) => a - b);
    spindleTimes.push(runs[6]);
    planetTimes.push(all[6] - runs[6]);
    sky.drawSky(fb, cam);
    sky.drawStars(fb, cam, 0);
  };
  // Coming in from the south-west of it, then over its back where the way down is offered.
  const back = { x: sf.cx - sf.ux * sf.L * 1.5, y: sf.cy - sf.uy * sf.L * 1.5 };
  // (The chase view looks out level: from further back the hull, far below, comes into its frame.)
  const farBack = { x: sf.cx - sf.ux * sf.L * 2.8, y: sf.cy - sf.uy * sf.L * 2.8 };
  const over = { x: sf.cx + sf.ux * sf.L * 0.3, y: sf.cy + sf.uy * sf.L * 0.3 };
  const hdg = Math.atan2(sf.ux, sf.uy);
  for (const [where, at, what] of [['approach', back, 'coming in toward GRAXIS\'s ring: the Spindle lying in it'], ['over', over, 'over its back, where ENTER takes the party down']] as [string, { x: number; y: number }, string][]) {
    pose(p, at.x, at.y, hdg, 0);
    step(d, 0.2, () => keep(d));
    const prompt = d.host.descendPrompt === TRENCH_SURFACE;
    for (const v of [VIEW_TOP, VIEW_ISO, VIEW_THIRD]) {
      // (The chase view from further back, turned a little so the hull is not behind the ship.)
      if (where === 'approach') pose(p, v === VIEW_THIRD ? farBack.x : at.x, v === VIEW_THIRD ? farBack.y : at.y, v === VIEW_THIRD ? hdg + 0.45 : hdg, 0);
      const rig = new CameraRig(p);
      rig.setMode(v);
      space(rig);
      shot(`spindle_${where}_${VIEW_NAMES[v].toLowerCase().replace(/[^a-z]+/g, '_')}`, `the Spindle from the ${VIEW_NAMES[v]} view, ${what}; its ward a shimmer over it (ENTER prompt ${prompt ? 'up' : 'not up'})`, { set: 'spindle', view: VIEW_NAMES[v] });
    }
    if (where === 'over' && !prompt) throw new Error('over the Spindle, the ENTER prompt should be up');
    if (where === 'approach' && prompt) throw new Error('away from the Spindle, the ENTER prompt should not be up');
  }
  // After the Bellows: the ward gone.
  d.trench.wardDown = true;
  pose(p, back.x, back.y, hdg, 0);
  const rig = new CameraRig(p);
  rig.setMode(VIEW_ISO);
  space(rig);
  shot('spindle_ward_down', 'the Spindle after the Bellows was hit: the ward gone (isometric)', { set: 'spindle' });
}

// ---- the descent over GRAXIS's ring -----------------------------------------------------------------
{
  const d = storyWorld();
  const gx = d.sector.planets.find((q) => q.name === 'GRAXIS')!;
  const p = d.host.ship;
  pose(p, gx.x + 500, gx.y - 200, 0);
  step(d, 0.1);
  stacks.setSun(...sectorDef(0).sun.travel);
  d.requestDescend(d.host);
  const rig = new CameraRig(p);
  rig.setMode(VIEW_ISO);
  rig.zoomTarget = rig.zoomMul = 0.45;
  let n = 0;
  for (let f = 0; f < 60 * 8 && n < 6; f++) {
    keep(d);
    d.update(1 / 60);
    if (d.trench.active && f % 12 === 0) {
      stacks.setSun(...def.sun.travel);
      frame(d, rig, p, 0);
      shot(`descent_${n}`, `the descent onto the Spindle (phase ${d.descent.phase}): down out of space into the Seam's mouth, the walls rising past`, { set: 'descent' });
      n++;
    }
  }
}

// ---- the run, from each view ------------------------------------------------------------------------
const w = new World(models, stacks);
w.npcSpecials = false;
w.story.off();
w.practiceTrench();
stacks.setSun(...def.sun.travel);
const p = w.host.ship;
const plate = w.trench.layout.barriers.find((b) => b.kind === 'plate' && b.y > 2400)!;
const girder = w.trench.layout.barriers.find((b) => b.kind === 'girder')!;
// A few seconds in, the interceptors dropping in behind.
step(w, 6, () => { keep(w); pose(p, TRENCH_X, 1300, 0, 120); });
const rig = new CameraRig(p);
// The pilot flew in in the isometric view: the Seam's run switches to the chase view (and back after).
rig.setMode(VIEW_ISO);
rig.followSeam(0);
if (rig.mode !== VIEW_THIRD) throw new Error('the Seam should switch the isometric view to the chase view');
const timing: Record<string, number> = {};
const vname = (v: number): string => VIEW_NAMES[v].toLowerCase().replace(/[^a-z]+/g, '_');
// Each view at the mouth, mid-run among the barriers, and in the well before the Bellows.
for (const [where, x, y, what] of [
  ['mouth', TRENCH_X, 900, "at the Seam's mouth, the run ahead"],
  ['well', TRENCH_X - 120, WELL_Y - 700, 'coming into the well, the Bellows ahead'],
] as [string, number, number, string][]) {
  for (const v of [VIEW_TOP, VIEW_ISO, VIEW_THIRD, VIEW_FIRST]) {
    pose(p, x, y, 0, 140);
    rig.setMode(v);
    frame(w, rig, p);
    shot(`seam_${where}_${vname(v)}`, `the Seam from the ${VIEW_NAMES[v]} view, ${what}`, { view: VIEW_NAMES[v], where });
  }
}
for (const v of [VIEW_TOP, VIEW_ISO, VIEW_THIRD, VIEW_FIRST]) {
  pose(p, (plate.gap[0] + plate.gap[1]) / 2, plate.y - 420, 0, 140);
  rig.setMode(v);
  frame(w, rig, p);
  shot(`seam_mid_${vname(v)}`, `the Seam from the ${VIEW_NAMES[v]} view mid-run, a barrier ahead with its gap`, { view: VIEW_NAMES[v], where: 'mid' });
  const runs: number[] = [];
  const sky: number[] = [];
  for (let r = 0; r < 12; r++) { frame(w, rig, p, 0); runs.push(renderer!.ms + renderer!.skyMs); sky.push(renderer!.skyMs); }
  if (process.env.PARTS) console.log(VIEW_NAMES[v], 'sky', sky.sort((a, b) => a - b)[6].toFixed(2));
  runs.sort((a, b) => a - b);
  timing[VIEW_NAMES[v]] = runs[6];
}
// The barriers down the Seam, and a girder (the slot a barrel roll takes).
rig.setMode(VIEW_THIRD);
pose(p, TRENCH_X, girder.y - 300, 0, 140);
frame(w, rig, p);
shot('girder_third', 'a girder across the Seam from the chase view: two beams, the slot between them a barrel roll slips through');
rig.setMode(VIEW_ISO);
frame(w, rig, p);
shot('girder_iso', 'the same girder from the isometric view');
rig.setMode(VIEW_TOP);
rig.zoomTarget = rig.zoomMul = 0.6;
pose(p, TRENCH_X, plate.y + 200, 0, 140);
frame(w, rig, p);
shot('barriers_top', 'barriers from above, zoomed out: the slalom of gaps from side to side, the rims and the hull');
rig.setMode(VIEW_ISO);
frame(w, rig, p);
shot('barriers_iso', 'barriers from the isometric view, zoomed out: the Seam deep in the hull, the near rim cut away');
rig.zoomTarget = rig.zoomMul = 1;
// The rim guns firing on the beat.
{
  rig.setMode(VIEW_TOP);
  rig.zoomTarget = rig.zoomMul = 0.8;
  const t = w.trench.layout.turrets.find((q) => q.side > 0 && q.y > 3000)!;
  let fired = false;
  step(w, 4, () => { keep(w); pose(p, TRENCH_X + 60, t.y - 160, 0, 0); }, () => (fired = w.bolts.some((b) => b.owner.inst.id === TRENCH_GUN_ID && Math.hypot(b.x - p.x, b.y - p.y) < 400)));
  step(w, 0.08, () => keep(w));
  frame(w, rig, p, 1.5);
  shot('turrets_firing', `rim guns on the Seam's edge (top-down, zoomed out) firing down into it on the beat (${fired ? 'shots in the air' : 'between volleys'})`);
  rig.zoomTarget = rig.zoomMul = 1;
  rig.setMode(VIEW_THIRD);
  frame(w, rig, p, 0.5);
  shot('turrets_firing_third', 'the rim guns firing, from the chase view');
}
// The Bellows, open and shut.
{
  for (const s of w.ships) if (s.tag === 'trench') s.alive = false;
  for (const v of [VIEW_THIRD, VIEW_ISO, VIEW_TOP]) {
    rig.setMode(v);
    step(w, 4, () => { keep(w); pose(p, TRENCH_X + 20, WELL_Y - 520, 0, 0); }, () => w.trench.open && w.trench.openness > 0.9);
    frame(w, rig, p, 0.6);
    shot(`vent_open_${VIEW_NAMES[v].toLowerCase().replace(/[^a-z]+/g, '_')}`, `the Bellows open on the bar's downbeat (${VIEW_NAMES[v]}): the shutter's slats drawn back, the core glowing`);
    step(w, 4, () => { keep(w); pose(p, TRENCH_X + 20, WELL_Y - 520, 0, 0); }, () => !w.trench.open && w.trench.inBar() > 2);
    frame(w, rig, p, 0.6);
    shot(`vent_shut_${VIEW_NAMES[v].toLowerCase().replace(/[^a-z]+/g, '_')}`, `the Bellows shut between openings (${VIEW_NAMES[v]})`);
  }
}
// The ward falling.
{
  step(w, 4, () => { keep(w); pose(p, TRENCH_X, WELL_Y - 520, 0, 0); }, () => w.trench.open && w.trench.inBar() > 0.05);
  w.bolts.push({ x: TRENCH_X, y: WELL_Y - VENT_R - 2, z: 0, vx: 0, vy: 600, vz: 0, life: 1, dmg: 10, pen: 0, thick: false, len: 0.02, owner: p, core: 0, glow: 0, missile: null, target: null, k: 0 });
  step(w, 1 / 60);
  for (const [k, at, v] of [[0, 0.5, VIEW_THIRD], [1, 1.2, VIEW_FIRST], [2, 2.4, VIEW_ISO], [3, 4.0, VIEW_THIRD]] as [number, number, number][]) {
    step(w, Math.max(0, at - w.trench.t), () => { keep(w); pose(p, TRENCH_X - 60, WELL_Y - 1150, 0, 0); });
    rig.setMode(v);
    rig.zoomTarget = rig.zoomMul = v === VIEW_ISO ? 0.3 : 1;
    frame(w, rig, p, 2.5);
    shot(`ward_falling_${k}`, `the ward falling, ${at.toFixed(1)} s after the hit (${VIEW_NAMES[v]}; phase ${w.trench.phase === TR_WON ? 'won' : w.trench.phase})`);
  }
}
// The chart.
savePng(SET, 'chart', buildTrenchImage(120, def.id === TRENCH_SURFACE ? 10240 : 10240), 120, 120, 2);
saveManifest(SET, shots);

// Frame time against a planet surface's ground pass, the same views and size.
const ref: Record<string, number> = {};
{
  const g = new World(models, stacks);
  g.loadSector(100, false);
  const gp = g.host.ship;
  pose(gp, 3000, 3000, 0.7);
  const tr = new TerrainRenderer(g.surface!, sectorDef(100).sun.travel, sectorDef(100).sun.light);
  const grig = new CameraRig(gp);
  for (const v of [VIEW_TOP, VIEW_ISO, VIEW_THIRD, VIEW_FIRST]) {
    grig.setMode(v);
    const runs: number[] = [];
    for (let r = 0; r < 13; r++) {
      let params = grig.update(1 / 60, gp, H);
      for (let i = 0; i < 30; i++) params = grig.update(1 / 60, gp, H);
      cam.set(params); cam.update(W, H);
      fb.beginFrame();
      if (stacks.visible(gp.inst)) stacks.draw(gp.inst);
      tr.draw(fb, cam, g.time); tr.drawSky(fb, cam, g.time);
      runs.push(tr.ms + tr.skyMs);
    }
    runs.sort((a, b) => a - b);
    ref[VIEW_NAMES[v]] = runs[6];
  }
}
console.log(`${shots.length} pictures in gallery/${SET}/`);
console.log(`trench passes (hull, barriers, Bellows, ward) vs a planet's ground pass at ${W}x${H}, ms per frame (median of 12):`);
for (const [view, ms] of Object.entries(timing)) console.log(`  ${view.padEnd(14)} trench ${ms.toFixed(2)}   ${sectorDef(100).name} ${ref[view]?.toFixed(2)}`);
console.log(`the Spindle in space (hull, deck, ward) at ${W}x${H}, ms per frame (median of 12) in each still: ${spindleTimes.map((t) => t.toFixed(2)).join(' ')}`);
console.log(`  (GRAXIS and its ring in the same stills: ${planetTimes.map((t) => t.toFixed(2)).join(' ')})`);
