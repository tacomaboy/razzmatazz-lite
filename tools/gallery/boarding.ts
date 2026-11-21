/**
 * Gallery: the inside of boarded warships. Every race, on a frigate, a cruiser and a
 * dreadnought in turn: where the boarder comes aboard, each system room and the bridge;
 * plus three derelicts by helmet lamp.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { ScriptInput, saveManifest, savePng, type Shot } from './common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { Boarding, type BoardingSetup } from '../../src/game/boarding';
import { TILE } from '../../src/game/boardingDeck';
import { RACES, CLASSES } from '../../src/game/races';
import { addVoxelFile } from '../../src/game/shipModels';

// The ships' voxel models, read from disk as the game fetches them at boot: each deck takes its hull's shape.
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));

const W = 480, H = 270;
const fb = new FrameBuffer();
fb.resize(W, H);
const stacks = new StackRenderer(fb, new Camera());
const input = new ScriptInput();
const shots: Shot[] = [];
let time = 0;

const STYLE = [
  'solar empire: ivory and gold, sunbursts', 'void pragmatists: bare dark metal, pale edge lights', 'insectile: red chitin ribs, amber',
  'heavy engineers: riveted stone and brass, hazard stripes', 'biomechanical: grown violet structure, glowing vines', 'crystalline archivists: faceted blue crystal, cyan light',
  'scavengers: patched scrap plates, cables', 'aristocrat bankers: plum velvet and gilt, art deco', 'hive mind: white honeycomb, teal cells',
];
const ROOMS = ['the engine room with its thrust couplings', 'the shield generator room', 'the fire-control (weapons) room', 'the reactor room with its glowing core'];

function step(b: Boarding, n: number): void {
  for (let i = 0; i < n; i++) {
    b.update(1 / 60, input as never, -100, -100);
    time += 1 / 60;
    input.endFrame();
  }
}

/** Put the boarder (and the camera) somewhere for a picture; the title card is skipped. */
function stand(b: Boarding, x: number, y: number): void {
  const a = b as unknown as { me: { x: number; y: number; inst: { x: number; y: number } }; camX: number; camY: number; titleT: number };
  a.me.x = x; a.me.y = y; a.camX = x; a.camY = y;
  a.me.inst.x = x; a.me.inst.y = y;
  a.titleT = 9;
}

function snap(b: Boarding, name: string, what: string, tags: Shot['tags']): void {
  fb.beginFrame();
  b.draw(fb, stacks, time);
  savePng('boarding', name, fb.color, W, H);
  shots.push({ name, what, tags });
}

for (let race = 0; race < RACES.length; race++) {
  const cls = [4, 6, 9][race % 3];
  const setup: BoardingSetup = { race, cls, label: `${RACES[race].name} ${CLASSES[cls].name}`, seed: 1234 + race * 77, down: [], damage: 0.2 };
  const b = new Boarding(setup);
  const inner = b as unknown as { machines: { x: number; y: number; sys: number }[]; deck: { rooms: { cx: number; cy: number }[]; systemRoom: number[] }; titleT: number };
  const who = `${RACES[race].name} (${STYLE[race]}) ${CLASSES[cls].name.toLowerCase()}`;
  const base = `A top-down deck view inside a boarded ${who}`;
  const tags = { race: RACES[race].name, cls: CLASSES[cls].name };
  step(b, 10);
  inner.titleT = 9;
  step(b, 2);
  snap(b, `${RACES[race].key}_start`, `${base}: the airlock where the boarder (the bright white-and-gold figure) has just come aboard. HUD overlays are part of the game screen.`, { ...tags, room: 'airlock' });
  for (const m of inner.machines) {
    stand(b, m.x, m.sys === 0 ? m.y + 18 : m.y - 14);
    step(b, 2);
    snap(b, `${RACES[race].key}_sys${m.sys}`, `${base}: ${ROOMS[m.sys]}. HUD overlays are part of the game screen.`, { ...tags, room: ['engines', 'shields', 'weapons', 'reactor'][m.sys] });
  }
  const br = inner.deck.rooms[inner.deck.systemRoom[4]];
  stand(b, br.cx * TILE, br.cy * TILE - 10);
  step(b, 2);
  snap(b, `${RACES[race].key}_bridge`, `${base}: the bridge with its command console. HUD overlays are part of the game screen.`, { ...tags, room: 'bridge' });
}

// Derelicts: dead ships explored by lamp light.
for (const [race, cls, seed] of [[3, 6, 51001], [4, 5, 51002], [0, 9, 51003]]) {
  const b = new Boarding({ race, cls, label: 'COLD COMFORT', seed, down: ['engines', 'shields', 'weapons', 'reactor', 'bridge'], damage: 1, derelict: true, item: 'BLACK BOX', log: ['ENGINES DEAD. WE DRIFT.'], stripped: 0 });
  const inner = b as unknown as { machines: { x: number; y: number; sys: number }[]; titleT: number };
  const what = `A top-down deck view inside a DERELICT ${RACES[race].name} (${STYLE[race]}) ${CLASSES[cls].name.toLowerCase()}, dead and dark, explored by the boarder's helmet lamp. It should read as a dark wreck, yet the walls and doorways near the figure must stay readable.`;
  step(b, 10);
  inner.titleT = 9;
  step(b, 2);
  snap(b, `derelict_${RACES[race].key}_start`, what, { race: RACES[race].name, cls: CLASSES[cls].name, room: 'derelict airlock' });
  const m = inner.machines[inner.machines.length - 1];
  stand(b, m.x, m.y - 14);
  step(b, 2);
  snap(b, `derelict_${RACES[race].key}_reactor`, what, { race: RACES[race].name, cls: CLASSES[cls].name, room: 'derelict reactor' });
}
saveManifest('boarding', shots);
console.log(`${shots.length} pictures in gallery/boarding`);
