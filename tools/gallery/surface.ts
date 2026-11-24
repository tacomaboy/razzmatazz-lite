/**
 * Planet surfaces in pictures (docs/planet-plan.md, phase 1): every flyable planet's ground from the
 * four camera views, its cities from the air, the surface charts, and a descent strip (frames of the
 * dive into the cloud deck and out over the ground). A frame-time run closes it: what the terrain
 * pass costs per view at the game's usual internal size.
 *
 *   npm run gallery:surface   (pictures in gallery/surface/)
 */
import { readdirSync, readFileSync } from 'node:fs';
import { beatPair, saveManifest, savePng, type Shot } from './common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer, type StackInstance } from '../../src/render/stack';
import { outlinePass } from '../../src/render/post';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { World, type Ship } from '../../src/game/world';
import { CameraRig, VIEW_FIRST, VIEW_ISO, VIEW_NAMES, VIEW_THIRD, VIEW_TOP } from '../../src/game/cameraRig';
import { TerrainRenderer, buildSurfaceImage, drawDescentHaze } from '../../src/render/terrain';
import { SURFACES, SURFACE_BASE, sectorDef } from '../../src/world/surface';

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
const SET = 'surface';
const terrains = new Map<number, TerrainRenderer>();

function terrainOf(w: World): TerrainRenderer {
  let t = terrains.get(w.sectorIndex);
  if (!t) {
    const def = sectorDef(w.sectorIndex);
    t = new TerrainRenderer(w.surface!, def.sun.travel, def.sun.light);
    terrains.set(w.sectorIndex, t);
  }
  return t;
}

/** One frame as main.ts draws a surface: the stacks, the ground and shadows, outlines, particles, sky. */
function frame(w: World, rig: CameraRig, follow: Ship, settle = 2): void {
  let params = rig.update(1 / 60, follow, H);
  for (let i = 0; i < settle * 60; i++) params = rig.update(1 / 60, follow, H);
  cam.set(params);
  cam.update(W, H);
  draw(w);
}

function draw(w: World): void {
  fb.beginFrame();
  const list: StackInstance[] = [];
  for (const st of w.stations) { list.push(st.inst); for (const b of st.scenery) list.push(b); }
  for (const r of w.rocks) list.push(r.inst);
  for (const s of w.ships) if (s.alive) list.push(s.inst);
  for (const inst of list) if (stacks.visible(inst)) stacks.draw(inst);
  const t = terrainOf(w);
  t.draw(fb, cam, w.time);
  for (const s of w.ships) if (s.alive) t.shadow(fb, cam, s.x, s.y, s.z, Math.max(s.rad, s.length * 0.45));
  outlinePass(fb, cam);
  w.particles.draw(fb, cam);
  t.drawSky(fb, cam, w.time);
}

function talk(w: World): void {
  const s = w.story;
  for (let k = 0; k < 6; k++) {
    for (let i = 0; i < 100 && s.talking && !s.choosing; i++) s.advance();
    if (s.choosing) w.chooseReply(0);
  }
}

const w = new World(models, stacks);
talk(w);
const timing: Record<string, number[]> = {};
let firstCity = true;
for (let k = 0; k < SURFACES.length; k++) {
  const sd = SURFACES[k];
  const idx = SURFACE_BASE + k;
  // (The Seam on the Spindle is no planet: gallery:trench pictures it.)
  if (sd.trench) continue;
  w.loadSector(idx, false);
  stacks.setSun(...sectorDef(idx).sun.travel);
  // A few seconds of traffic so the sky has shuttles in it.
  for (let i = 0; i < 60 * 6; i++) w.update(1 / 60);
  const p = w.host.ship;
  const city = w.stations[0];
  // Out over the country, flying toward the main port (or the middle of a wild world).
  const gx = city ? city.x : sd.span / 2, gy = city ? city.y : sd.span / 2;
  p.x = gx - 1500; p.y = gy - 900; p.heading = Math.atan2(gx - p.x, gy - p.y); p.vx = p.vy = 0;
  p.inst.x = p.x; p.inst.y = p.y; p.inst.yaw = p.heading;
  const rig = new CameraRig(p);
  for (const v of [VIEW_TOP, VIEW_ISO, VIEW_THIRD, VIEW_FIRST]) {
    rig.setMode(v);
    frame(w, rig, p);
    // Timed warm: the median of a dozen more frames of the ground and sky passes.
    const runs: number[] = [];
    for (let r = 0; r < 12; r++) { frame(w, rig, p, 0); const t = terrainOf(w); runs.push(t.ms + t.skyMs); }
    runs.sort((a, b) => a - b);
    (timing[VIEW_NAMES[v]] ??= []).push(runs[6]);
    const name = `${sd.planet.toLowerCase().replace(/ /g, '_')}_${v}`;
    savePng(SET, name, fb.color, W, H);
    shots.push({ name, what: `${sd.planet} (${sd.kind}, ${sd.weather}) from the ${VIEW_NAMES[v]} view, flying toward ${city?.def.name ?? 'the middle'}`, tags: { planet: sd.planet, view: VIEW_NAMES[v] } });
  }
  // Each city from the air, close over its landing tower.
  for (const st of w.stations) {
    for (const v of [VIEW_TOP, VIEW_ISO, VIEW_THIRD]) {
      if (st !== w.stations[0] && v === VIEW_THIRD) continue;
      // Close over the tower's flank from above; from further out, flying in, behind the ship.
      const off = v === VIEW_THIRD ? 1000 : 220;
      p.x = st.x - off * 0.7; p.y = st.y - off * 0.7; p.heading = Math.PI / 4;
      p.inst.x = p.x; p.inst.y = p.y; p.inst.yaw = p.heading;
      rig.setMode(v);
      frame(w, rig, p);
      const name = `city_${st.def.name.toLowerCase().replace(/ /g, '_')}_${v}`;
      savePng(SET, name, fb.color, W, H);
      shots.push({ name, what: `the city ${st.def.name} on ${sd.planet} from the air (${VIEW_NAMES[v]}): its landing tower with pads, buildings and lights`, tags: { planet: sd.planet, city: st.def.name } });
      if (firstCity && v === VIEW_ISO) {
        beatPair(SET, shots[shots.length - 1], shots, () => draw(w), (n) => savePng(SET, n, fb.color, W, H));
        firstCity = false;
      }
    }
  }
  // The chart.
  const S = 120, img = buildSurfaceImage(w.surface!, S);
  savePng(SET, `chart_${sd.planet.toLowerCase().replace(/ /g, '_')}`, img, S, S, 2);
}

// The descent: frames from orbit over VELLARA PRIME down into the cloud deck and out over the ground.
{
  const d = new World(models, stacks);
  talk(d);
  const pl = d.sector.planets.find((q) => q.name === 'VELLARA PRIME')!;
  const p = d.host.ship;
  p.x = pl.x + pl.r * 0.7; p.y = pl.y; p.heading = 1.2; p.vx = p.vy = 0;
  d.update(1 / 60);
  d.requestDescend(d.host);
  const rig = new CameraRig(p);
  rig.setMode(VIEW_ISO);
  let n = 0, t = 0;
  for (let f = 0; f < 60 * 7 && n < 10; f++) {
    d.update(1 / 60);
    t += 1 / 60;
    if (d.surface && f % 9 === 0) {
      stacks.setSun(...sectorDef(d.sectorIndex).sun.travel);
      frame(d, rig, p, 0);
      // The haze white-out main.ts lays over the cut.
      drawDescentHaze(fb, d.descent, d.surface!.def);
      savePng(SET, `descent_${n}`, fb.color, W, H, 2);
      shots.push({ name: `descent_${n}`, what: `the descent, ${t.toFixed(1)} s in (phase ${d.descent.phase}): out of the cloud deck over the ground`, tags: { set: 'descent' } });
      n++;
    }
  }
}
saveManifest(SET, shots);
const avg = (a: number[]): string => (a.reduce((s, v) => s + v, 0) / a.length).toFixed(2);
console.log(`${shots.length} pictures in gallery/${SET}/`);
console.log(`terrain and sky passes at ${W}x${H}, ms per frame on this machine (median of 12, averaged over the planets):`);
for (const [view, ms] of Object.entries(timing)) console.log(`  ${view.padEnd(14)} ${avg(ms)}  (max ${Math.max(...ms).toFixed(2)})`);
