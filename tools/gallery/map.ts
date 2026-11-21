/**
 * Gallery: the sector map (M) of every sector, on a wide and a narrow screen, and one flight
 * view per sector looking down at a planet with a station beside it, to check that the bases
 * stand clear of the worlds in space as well as on the chart.
 * `npm run gallery:map` writes gallery/map/ (set MAP_TAG=before to keep an earlier set apart).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { saveManifest, savePng, type Shot } from './common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer, type StackInstance } from '../../src/render/stack';
import { PlanetRenderer } from '../../src/render/planets';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { World } from '../../src/game/world';
import { SectorMap } from '../../src/ui/map';
import { beginUi } from '../../src/ui/menus';
import { SECTORS } from '../../src/world/sector';

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));

const tag = process.env.MAP_TAG ? `${process.env.MAP_TAG}_` : '';
const shots: Shot[] = [];
const models = buildModels();
const cam = new Camera();

for (let si = 0; si < SECTORS.length; si++) {
  const def = SECTORS[si];
  for (const [W, H, size] of [[640, 360, 'wide'], [400, 300, 'narrow']] as const) {
    const fb = new FrameBuffer();
    fb.resize(W, H);
    const w = new World(models, new StackRenderer(fb, cam));
    w.loadSector(si, true);
    w.local.warp.menu = true;
    const map = new SectorMap();
    fb.beginFrame();
    beginUi({ x: -100, y: -100, click: false });
    map.draw(fb, w, 1);
    const name = `${tag}s${si}_${size}`;
    savePng('map', name, fb.color, W, H, 2);
    shots.push({ name, what: `The sector map of ${def.name} on a ${size} screen.`, tags: { sector: si, size } });
  }

  // In flight: high over the station nearest a planet, looking down, with the planets drawn.
  const W = 480, H = 270;
  const fb = new FrameBuffer();
  fb.resize(W, H);
  const stacks = new StackRenderer(fb, cam);
  stacks.setSun(-def.sun.travel[0], -def.sun.travel[1], -def.sun.travel[2]);
  const w = new World(models, stacks);
  w.loadSector(si, true);
  const planets = new PlanetRenderer(def.planets, def.sun.travel);
  let best = w.stations[0], near = def.planets[0], bestD = Infinity;
  for (const st of w.stations) if (!st.planet) for (const pl of def.planets) {
    const d = Math.hypot(st.x - pl.x, st.y - pl.y) - pl.r;
    if (d < bestD) { bestD = d; best = st; near = pl; }
  }
  // Straight down from high over the pair, with both in frame.
  const span = Math.hypot(best.x - near.x, best.y - near.y) + near.r + 900;
  cam.set({ tx: (best.x + near.x) / 2, ty: (best.y + near.y) / 2, tz: 0, yaw: 0, pitch: Math.PI / 2, fov: 0, zoom: H / (span * 1.15) });
  cam.update(W, H);
  fb.beginFrame();
  fb.color.fill(0xff0c0806);
  const list: StackInstance[] = [];
  for (const st of w.stations) if (!st.hidden) list.push(st.inst);
  for (const r of w.rocks) list.push(r.inst);
  for (const inst of list) if (stacks.visible(inst)) stacks.draw(inst);
  planets.draw(fb, cam);
  const name = `${tag}s${si}_flight`;
  savePng('map', name, fb.color, W, H, 2);
  shots.push({ name, what: `${def.name} in flight, top view over ${best.def.name} (${Math.round(bestD)} units from the nearest planet's rim).`, tags: { sector: si } });
  console.log(name.padEnd(22), best.def.name, 'clear of nearest planet rim by', Math.round(bestD));
}
saveManifest('map', shots);
