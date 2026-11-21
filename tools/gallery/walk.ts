/**
 * Gallery: Razz walking between the port and the ship (src/ui/walkScene.ts). Climbing out and
 * down the ramp into the concourse when the ship is clamped, out and aboard on LAUNCH, and out to
 * the starter ship with the case in a new game; on stations of a few races and on planet pads, in
 * both of Razz's looks. A contact sheet (gallery/walk/sheet.png) strings each walk's frames together.
 *
 *   npm run gallery:walk
 */
import { readFileSync, existsSync } from 'node:fs';
import { saveManifest, savePng, type Shot } from './common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import type { SceneContext } from '../../src/ui/baseScene';
import { PortWalk, WALK_FIRST, type WalkDirection } from '../../src/ui/walkScene';
import { setRazzLook, type RazzLookId } from '../../src/ui/scenes/razz';
import { beginUi } from '../../src/ui/menus';
import { CLASSES, RACES, modelId } from '../../src/game/races';
import { addVoxelFile } from '../../src/game/shipModels';
import { SECTORS } from '../../src/world/sector';

for (const r of RACES.keys()) for (const c of CLASSES.keys()) {
  const f = `public/models/${modelId(r, c)}.json`;
  if (existsSync(f)) addVoxelFile(readFileSync(f, 'utf8'));
}

const shots: Shot[] = [];
const W = 480, H = 270;
const sheet: Uint32Array[] = [];
const services = ['market', 'shipyard', 'contracts', 'repair', 'bar'] as SceneContext['services'];
const stationCtx = (race: number, type: number, cls: number): SceneContext =>
  ({ kind: 'station', type, race, seed: 5 + type * 97 + race * 1009, name: 'TEST', services, hull: { race, cls } });
const WHAT: Record<WalkDirection, string> = {
  arrive: 'Razz climbs out of the hatch of the clamped ship and walks down the ramp, left along the lane, to the CONCOURSE door',
  depart: 'Razz walks out of the CONCOURSE door, right along the lane and up the ramp into the ship',
  starter: 'Razz, carrying the sealed case, walks out of the CONCOURSE door and up the ramp into the starter ship',
};

/** A walk at a few moments, as the player sees it (the dissolve in, the walk, the dark at the hatch). */
function walk(name: string, ctx: SceneContext, dir: WalkDirection, look: RazzLookId, where: string, at = [0.2, 0.3, 0.55, 0.85, 0.98]): void {
  setRazzLook(look);
  const fb = new FrameBuffer();
  fb.resize(W, H);
  const stacks = new StackRenderer(fb, new Camera());
  const w = new PortWalk(ctx, dir, WALK_FIRST);
  // What was on screen before: a flat colour, so the dissolve shows.
  fb.color.fill(0xff503020);
  for (const f of at) {
    w.t = f * w.dur;
    fb.beginFrame();
    beginUi({ x: -100, y: -100, click: false });
    w.draw(fb, stacks);
    const file = `${name}_${Math.round(f * 100)}`;
    savePng('walk', file, fb.color, W, H, 2);
    sheet.push(fb.color.slice());
    shots.push({ name: file, what: `${WHAT[dir]}, at ${where} (${look === 'f' ? 'the female look: hair tied back, teal top' : 'the male look'}), ${Math.round(f * 100)}% through. Seamless: a dissolve in over the last view at the start${dir === 'arrive' ? '' : ', dark at the end'}.`, tags: { dir, look, where } });
  }
}

walk('arrive_helios', stationCtx(0, 0, 1), 'arrive', 'm', 'a Helios trading post');
walk('depart_vex', stationCtx(2, 1, 0), 'depart', 'f', 'a Vex military outpost');
walk('arrive_morvak_f', stationCtx(6, 7, 3), 'arrive', 'f', 'a Morvak pirate den, a big hull');
walk('starter', stationCtx(0, 0, 1), 'starter', 'm', 'Kestrel Haven, the starter ship', [0.1, 0.5, 0.8]);
walk('starter_f', stationCtx(0, 0, 1), 'starter', 'f', 'Kestrel Haven, the starter ship', [0.5]);
let n = 0;
for (const sec of SECTORS)
  for (const pl of sec.planets) {
    if (!pl.port || n >= 2) continue;
    const ctx: SceneContext = { kind: 'planet', type: pl.port.type, race: pl.port.race, planetKind: pl.kind, atmo: pl.atmo, seed: pl.seed, name: pl.name, services, hull: { race: pl.port.race, cls: n } };
    walk(`planet_${n}`, ctx, n ? 'depart' : 'arrive', n ? 'm' : 'f', `the landing pad on the ${pl.kind} planet ${pl.name}`, [0.4, 0.8]);
    n++;
  }
setRazzLook('m');

// Contact sheet: four across at half size.
const cols = 4, sw = W / 2, sh = H / 2, rows = Math.ceil(sheet.length / cols);
const out = new Uint32Array(cols * sw * rows * sh);
sheet.forEach((px, k) => {
  const ox = (k % cols) * sw, oy = Math.floor(k / cols) * sh;
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) out[(oy + y) * cols * sw + ox + x] = px[y * 2 * W + x * 2];
});
savePng('walk', 'sheet', out, cols * sw, rows * sh, 1);
saveManifest('walk', shots);
console.log(`${shots.length} pictures in gallery/walk`);
