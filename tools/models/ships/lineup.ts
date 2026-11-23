/** Lineup sheets (REDESIGN.md): the nine races side by side in one class, drawn with the game's
 * hull renderer, so two races that share a shape are obvious at a glance.
 *
 *   gallery/<SHIP_SHEETS>/lineup-<class>.png   nine columns (RACES order below), four rows:
 *                                              top view, side view, rear three-quarter (with
 *                                              turrets), and the plan silhouette dark on light
 *   gallery/<SHIP_SHEETS>/judge/               the pictures tools/judge.mjs --rubric ships scores:
 *                                              <race>_<class>-quarter / -top, a greyscale copy of
 *                                              each (pairs are compared on shape, not livery) and
 *                                              manifest.json
 *
 * Bundle with rolldown for Node (wip.mjs does) and run from the project root with class names.
 * SHIP_MODELS (env) is the folder of voxel files, SHIP_SHEETS the gallery folder written to.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { savePng } from '../../gallery/common';
import { FrameBuffer } from '../../../src/render/framebuffer';
import { Camera } from '../../../src/render/camera';
import { StackRenderer, makeInstance } from '../../../src/render/stack';
import { addVoxelFile, voxelModel, voxelSize } from '../../../src/game/shipModels';
import { LAYOUTS, mountPoints, TURRET_SIZE, turretFor, WEAPONS } from '../../../src/game/weapons';

const MODELS = process.env.SHIP_MODELS ?? 'public/models';
const SHEETS = process.env.SHIP_SHEETS ?? 'ships';
const CLASSES = ['fighter', 'shuttle', 'transport', 'freighter', 'frigate', 'destroyer',
  'cruiser', 'battlecruiser', 'carrier', 'dreadnought'];
export const RACES = ['helios', 'nadir', 'vex', 'ossar', 'thyren', 'kaelos', 'morvak', 'dreyne', 'ixara'];
/** Each race's design language, as the judge is told it (REDESIGN.md's table, in a sentence). */
const LANGUAGE: Record<string, string> = {
  helios: 'sun cathedral in gold, ivory and orange: a spear through a crescent or halo, built from arcs and rays, spear-point bow',
  nadir: 'void tender in lilac-grey with violet lights: pressure spheres and cylinders clamped along a truss spine, square radiator panels, a blunt docking collar at the bow',
  vex: 'ambusher in red and black: strongly asymmetric hook or sickle, one long curved blade and a short stub, an uneven forked jaw at the bow',
  ossar: 'yard tug or dock frame in cyan and hazard yellow: two heavy chamfered pontoons around an open well, twin tool arms forward, cranes and girders',
  thyren: 'living ship in purple with green bioluminescence: a wide flat manta mantle, all curves, a rounded front lip with eyes, tentacles trailing astern',
  kaelos: 'grown crystal in ice blue and white: faceted shards radiating from a glowing core like a star, the longest shard pointing forward, no curves',
  morvak: 'scrap-built scavenger in orange, rust and teal: an irregular clump of mismatched bolted-on parts, a salvage maw at the bow, deliberately lopsided',
  dreyne: 'art-deco liner in cream, gold and burgundy: a slim teardrop hull with a round bulbous prow, tiered decks, tall tail fins and outrigger pods',
  ixara: 'hive insect in mint, teal and gold: separate head, thorax and abdomen with pinched waists, mandibles at the bow, legs and wing covers',
};

/** The same for the small hulls (fighter, shuttle, transport): REDESIGN.md gives each race a small
 * form, because a 20-voxel hull cannot carry a capital's cranes, tiers or tentacle mass, and a
 * judge told to look for them marks a good small ship down for lacking them. */
const SMALL: Record<string, string[]> = {
  helios: ['sun-cult craft in gold, ivory and orange: a spear carried inside a crescent wing whose horns sweep forward, a sun disc on the spine, a spear-point bow',
    'sun-cult craft in gold, ivory and orange: a fat spear passing through a small round halo ring, a sun disc on the spine, a spear-point bow',
    'sun-cult craft in gold, ivory and orange: a spear inside a crescent wing whose horns sweep forward, a cargo drum under each wing, an orange tail fin, a spear-point bow'],
  nadir: ['void lander in lilac-grey with violet lights: a pressure-sphere cabin behind a blunt docking collar, a short spine through a square radiator pair, an engine block',
    'void lander in lilac-grey with violet lights: a blunt docking collar, a pressure-sphere cabin, one fat passenger drum on a short spine, small square radiators, an engine block',
    'void lander in lilac-grey with violet lights: a blunt docking collar, a pressure-sphere cabin, a spine carrying a pair of cargo cylinders and a square radiator pair, an engine block'],
  vex: ['ambusher in red and black: a claw, one long curved blade on the port side curling forward past the nose, only a short stub to starboard',
    'ambusher in red and black: a claw, one broad curved blade on the port side curling forward past the nose of a stubby hull, a short stub with a pod to starboard',
    'ambusher in red and black: a sickle, one long curved blade to port curling forward past the nose of a fat hull, a black barb inside it, a stub and drive pod to starboard'],
  ossar: ['yard tug in cyan and hazard yellow: a short wide body with a cab, two push-arms reaching forward either side of an open notch',
    'yard tug in cyan and hazard yellow: a short U, two stubby pontoons either side of an open notch, a yellow crew cabin carried between them aft, a cab on the engine block',
    'yard tug in cyan and hazard yellow: a U-shaped lighter, two pontoons with hazard-banded bows either side of an open well, cargo containers in the well, a cab aft'],
  thyren: ['living ship in purple with green bioluminescence: a small ray, a flat kite-shaped mantle with soft corners, a rounded front lip with glowing eyes, two thin tails',
    'living ship in purple with green bioluminescence: a small round skate, a nearly circular flat mantle with a humped back, glowing eyes on a rounded lip, two thin tails',
    'living ship in purple with green bioluminescence: a small cuttlefish-like ray, an oval mantle with a scalloped fin down each side, glowing eyes on a rounded lip, two tails with a siphon between'],
  kaelos: ['grown crystal in ice blue and white: a small star of faceted shards round a glowing core, the longest shard pointing forward, a blunt drive prism astern',
    'grown crystal in ice blue and white: a small faceted cross, a fat glowing core, a long bow shard, stubby side shards and two raked aft, a blunt drive prism astern',
    'grown crystal in ice blue and white: a long hexagonal crystal bar with a glowing core at its middle, the bow end drawn to a long point, two pairs of side shards, a blunt drive prism astern'],
  morvak: ['scrap-built scavenger in orange, rust and teal: a patched block of hull with two mismatched jaws flaring open at the bow, a tank lashed to one side, two engines of different sizes',
    'scrap-built scavenger in orange, rust and teal: a salvaged round cabin pod bolted off-centre onto a patched block, two mismatched jaws flaring open at the bow, a drum on one side, two engines of different sizes',
    'scrap-built scavenger in orange, rust and teal: two patched hull blocks joined out of line, two mismatched jaws flaring open at the bow, a teal tank on one flank and a girder rack on the other, engines of different sizes'],
  dreyne: ['art-deco sports yacht in cream, gold and burgundy: a rounded teardrop hull, full at the bow and fine at the tail, one tall burgundy tail fin, a small gold tailplane',
    'art-deco sports yacht in cream, gold and burgundy: a rounded teardrop launch, full at the bow and fine at the tail, a glazed cabin band, twin burgundy tail fins in a V',
    'art-deco sports yacht in cream, gold and burgundy: a small liner, a rounded teardrop hull with a glazed promenade deck, one tall burgundy tail fin, a small engine pod on a gold tailplane each side'],
  ixara: ['hive insect in mint, teal and gold: a wasp, a head with mandibles, a thorax, a ringed abdomen and swept wings',
    'hive insect in mint, teal and gold: a ladybird-like beetle, a small head with mandibles, a thorax and a big round abdomen under domed wing covers split by a dark seam',
    'hive insect in mint, teal and gold: a scarab beetle, a head with mandibles, a broad shield of a thorax, long oval wing covers split by a seam, short legs'],
};

const BG = 0xff201412, PAPER = 0xffe8e4dc, INK = 0xff2a2420;
const TW = 172;                                   // tile width; nine fit one sheet a reader can open
const ROWS = { top: 160, side: 64, quarter: 140, plan: 160 };

function view(w: number, h: number, yaw: number, pitch: number) {
  const fb = new FrameBuffer();
  fb.resize(w, h);
  const cam = new Camera();
  cam.yaw = yaw;
  cam.pitch = pitch;
  const renderer = new StackRenderer(fb, cam);
  renderer.setSun(-0.42, 0.4, -0.80);
  return { fb, cam, renderer, w, h };
}
const VIEWS = {
  top: view(TW, ROWS.top, 0, Math.PI / 2),
  side: view(TW, ROWS.side, Math.PI / 2, 0.02),
  quarter: view(TW, ROWS.quarter, -0.82, 0.77),
};

/** One ship in one view; `turrets` as the game mounts them. Returns the view's pixels. */
function draw(v: ReturnType<typeof view>, id: string, i: number, turrets: boolean): Uint32Array {
  const model = voxelModel(id)!;
  const [, len, tall] = voxelSize(id)!;
  // The zoom the fleet sheets use: small craft enlarged as the game's close views show them.
  v.cam.zoom = Math.min(3.1, (TW - 22) / len);
  v.cam.tz = v === VIEWS.side ? tall / 2 : 0;
  v.cam.update(v.w, v.h);
  v.fb.beginFrame();
  v.fb.color.fill(BG);
  v.renderer.draw(makeInstance(model, 1));
  const layout = LAYOUTS[i];
  if (turrets && layout) {
    const points = mountPoints(model, layout);
    layout.forEach((hp, k) => {
      const turret = turretFor(WEAPONS[hp.weapon].turret);
      if (!turret) return;
      const instance = makeInstance(turret, 1);
      [instance.x, instance.y, instance.z] = points.slice(k * 3, k * 3 + 3);
      instance.yaw = hp.arc;
      instance.scale = TURRET_SIZE[i];
      v.renderer.draw(instance);
    });
  }
  return v.fb.color;
}

const grey = (px: Uint32Array) => px.map((c) => {
  const l = Math.round(0.11 * ((c >> 16) & 255) + 0.59 * ((c >> 8) & 255) + 0.3 * (c & 255));
  return 0xff000000 | (l << 16) | (l << 8) | l;
});

// One sheet per class with the nine races in a row; or, with SHIP_RACE set (wip.mjs <race>), one
// sheet for that race with a column per class, twice the size, for a close look while building.
const one = process.env.SHIP_RACE;
const args = process.argv.slice(2);
const sheets = one ? [{ name: `race-${one}`, scale: 2, cells: args.map((cls) => ({ race: one, cls })) }]
  : args.map((cls) => ({ name: `lineup-${cls}`, scale: 1, cells: RACES.map((race) => ({ race, cls })) }));
const manifest: { name: string; what: string; tags: Record<string, string> }[] = [];
for (const { name: sheetName, scale, cells } of sheets) {
  const H = ROWS.top + ROWS.side + ROWS.quarter + ROWS.plan, W = TW * cells.length;
  const sheet = new Uint32Array(W * H).fill(BG);
  const blit = (px: Uint32Array, h: number, col: number, y0: number) => {
    for (let row = 0; row < h; row++) sheet.set(px.subarray(row * TW, (row + 1) * TW), (y0 + row) * W + col * TW);
  };
  for (const [col, { race, cls }] of cells.entries()) {
    const i = CLASSES.indexOf(cls);
    if (i < 0) throw new Error(`unknown class ${cls}`);
    const id = `${race}_${cls}`;
    if (!existsSync(`${MODELS}/${id}.json`)) continue;
    addVoxelFile(readFileSync(`${MODELS}/${id}.json`, 'utf8'));
    const top = draw(VIEWS.top, id, i, false).slice();
    blit(top, ROWS.top, col, 0);
    blit(draw(VIEWS.side, id, i, false), ROWS.side, col, ROWS.top);
    const quarter = draw(VIEWS.quarter, id, i, true).slice();
    blit(quarter, ROWS.quarter, col, ROWS.top + ROWS.side);
    blit(top.map((c) => (c === BG ? PAPER : INK)), ROWS.plan, col, ROWS.top + ROWS.side + ROWS.quarter);
    if (one) continue;
    // The judge's pictures, three screen pixels to a game pixel so a vision model can see them.
    // A small hull fills a third of its tile, so its picture is the middle of the tile enlarged
    // five times: the same pixels, big enough for the model to see a 20-pixel ship at all.
    const small = i < 3, k = small ? 0.6 : 1, zoom = small ? 5 : 3;
    const what = `a ${cls} of the ${race[0].toUpperCase() + race.slice(1)} (${small ? SMALL[race][i] : LANGUAGE[race]}), ` +
      (small ? `only about ${[20, 22, 30][i]} pixels long before it was enlarged five times, so judge its shape, not fine detail` : 'enlarged three times');
    for (const [name, full, fullH, seen] of [['quarter', quarter, ROWS.quarter, 'seen from behind and above'],
      ['top', top, ROWS.top, 'seen from directly above, bow at the top']] as const) {
      const w = Math.round(TW * k), h = Math.round(fullH * k), x0 = (TW - w) >> 1, y0 = (fullH - h) >> 1;
      const px = new Uint32Array(w * h);
      for (let row = 0; row < h; row++) px.set(full.subarray((y0 + row) * TW + x0, (y0 + row) * TW + x0 + w), row * w);
      savePng(`${SHEETS}/judge`, `${id}-${name}`, px, w, h, zoom);
      savePng(`${SHEETS}/judge`, `${id}-${name}-grey`, grey(px), w, h, zoom);
      manifest.push({ name: `${id}-${name}`, what: `${what}, ${seen}`, tags: { race, cls, view: name } });
    }
  }
  savePng(SHEETS, sheetName, sheet, W, H, scale);
}
if (!one) {
  // Keep earlier classes' entries when only some classes are redrawn.
  const file = `gallery/${SHEETS}/judge/manifest.json`;
  mkdirSync(`gallery/${SHEETS}/judge`, { recursive: true });
  const old = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as typeof manifest : [];
  const names = new Set(manifest.map((m) => m.name));
  writeFileSync(file, JSON.stringify([...old.filter((m) => !names.has(m.name)), ...manifest], null, 1));
}
