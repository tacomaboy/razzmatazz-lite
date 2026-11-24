/**
 * Stills for the spread (docs/spread.md): the isometric view (orthographic, 30 degrees down, as
 * cameraRig.ts VIEW_ISO) over the busiest corners of a few sectors, pulled out to see about 9000 units
 * across, so the layout before and after can be set side by side at the same scale. Written to
 * gallery/spread/ (SPREAD_TAG names the set: run it in a copy of the tree before the spread with
 * SPREAD_TAG=before to make the other half).
 *
 *   npx rolldown tools/spread/stills.ts --file .gallery/spread-stills.mjs --platform node && node .gallery/spread-stills.mjs
 */
import { readdirSync, readFileSync } from 'node:fs';
import { savePng } from '../gallery/common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer, type StackInstance } from '../../src/render/stack';
import { PlanetRenderer } from '../../src/render/planets';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { World } from '../../src/game/world';
import { SECTORS } from '../../src/world/sector';

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));

const tag = process.env.SPREAD_TAG ?? 'after';
const models = buildModels();
const W = 480, H = 270, ACROSS = 9000, DEG = Math.PI / 180;

/** Where to look: a sector, and the station (or the gate) to centre on. */
const SHOTS: [number, string][] = [[0, 'GATE'], [0, 'KESTREL HAVEN'], [0, 'OUTPOST KORREX'], [1, 'GATE'], [4, 'GATE']];
for (const [si, what] of SHOTS) {
  const def = SECTORS[si];
  const cam = new Camera();
  const fb = new FrameBuffer();
  fb.resize(W, H);
  const stacks = new StackRenderer(fb, cam);
  stacks.setSun(-def.sun.travel[0], -def.sun.travel[1], -def.sun.travel[2]);
  const w = new World(models, stacks);
  w.loadSector(si, true);
  const st = w.stations.find((q) => q.def.name === what);
  const at = st ?? w.gate;
  // Isometric: no perspective, 30 degrees down, looking north-east.
  const yaw = 45 * DEG, pitch = 30 * DEG;
  cam.set({ tx: at.x, ty: at.y, tz: 0, yaw, pitch, fov: 0, zoom: W / ACROSS });
  cam.update(W, H);
  fb.beginFrame();
  fb.color.fill(0xff0c0806);
  new PlanetRenderer(def.planets, def.sun.travel).draw(fb, cam);
  const list: StackInstance[] = [w.gate.inst];
  if (w.gate.ring) list.push(w.gate.ring);
  for (const q of w.stations) if (!q.hidden) list.push(q.inst);
  for (const r of w.rocks) list.push(r.inst);
  for (const k of w.wrecks) list.push(k.inst);
  // (Drawn big enough to see from this far out: a station is a few pixels at true scale.)
  for (const inst of list) if (stacks.visible(inst)) stacks.draw(inst);
  const near = w.stations.filter((q) => !q.hidden && Math.hypot(q.x - at.x, q.y - at.y) < ACROSS / 2).map((q) => q.def.name);
  const name = `${tag}_s${si}_${what.replace(/ /g, '_').toLowerCase()}`;
  savePng('spread', name, fb.color, W, H, 2);
  console.log(name.padEnd(34), `${near.length} base(s) within ${ACROSS / 2} units:`, near.join(', ') || '-');
}
