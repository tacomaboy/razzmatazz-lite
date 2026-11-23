/**
 * Gallery: the inside of boarded warships. Every race, on a frigate, a cruiser and a
 * dreadnought in turn: where the boarder comes aboard, each system room and the bridge;
 * plus three derelicts by helmet lamp.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { ScriptInput, beatPair, saveManifest, savePng, type Shot } from './common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { Boarding, type Avatar, type BoardingSetup } from '../../src/game/boarding';
import { TILE } from '../../src/game/boardingDeck';
import { projectPoint } from '../../src/render/particles';
import { C_SHUTTLE, RACES, CLASSES } from '../../src/game/races';
import { addVoxelFile } from '../../src/game/shipModels';
import { drawCommandConfirm } from '../../src/ui/commandConfirm';

// The ships' voxel models, read from disk as the game fetches them at boot: each deck takes its hull's shape.
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));

const W = 480, H = 270;
/** DECK_VIEW=1 renders the isometric view into gallery/boarding-iso (0, the default: top-down, gallery/boarding). */
const VIEW = Number(process.env.DECK_VIEW ?? 0) === 1 ? 1 : 0;
const DIR = VIEW ? 'boarding-iso' : 'boarding';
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
  b.setView(VIEW);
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
  const render = (): void => {
    fb.beginFrame();
    b.draw(fb, stacks, time);
  };
  render();
  savePng(DIR, name, fb.color, W, H);
  shots.push({ name, what, tags });
  if (name === `${RACES[0].key}_bridge`)
    beatPair(DIR, shots[shots.length - 1], shots, render, (n) => savePng(DIR, n, fb.color, W, H));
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
  if (race % 3 !== 0) continue;
  // The moments the airlock must be found: the arrival, and the run home with the reactor going.
  const a = new Boarding(setup);
  const ai = a as unknown as { titleT: number; machines: { x: number; y: number; sys: number }[]; result: { overload: boolean }; overT: number; overTotal: number; crew: { x: number; y: number; state: number }[]; cam: Camera };
  step(a, 10);
  ai.titleT = 1.3;
  snap(a, `${RACES[race].key}_arrive`, `${base}: the moment of coming aboard. The airlock the boarder came in through, with the boarding tube to their own ship beyond it, must be unmistakable. HUD overlays are part of the game screen.`, { ...tags, room: 'airlock' });
  const far = ai.machines.reduce((p, m) => (Math.hypot(m.x - a.me.x, m.y - a.me.y) > Math.hypot(p.x - a.me.x, p.y - a.me.y) ? m : p));
  stand(a, far.x, far.y - 14);
  ai.result.overload = true;
  ai.overT = ai.overTotal = 75;
  step(a, 2);
  snap(a, `${RACES[race].key}_leave`, `${base}: the reactor is going critical and the boarder is far from the airlock; an arrow at the screen's edge must point the way out with the distance. HUD overlays are part of the game screen.`, { ...tags, room: 'escape' });
  // A firefight: stand off from a knot of crew and shoot at them while they shoot back.
  const f = new Boarding({ ...setup, seed: setup.seed + 1 });
  const fi = f as unknown as typeof ai;
  step(f, 10);
  const fd = f as unknown as { deck: { rooms: { cx: number; cy: number }[] }; crew: { x: number; y: number; state: number; home: number }[] };
  const c0 = fd.crew[Math.floor(fd.crew.length / 2)], home = fd.deck.rooms[c0.home];
  stand(f, home.cx * TILE + 4, home.cy * TILE - 4);
  input.mouse = input.mouseInside = true;
  const fb2 = f as unknown as { blife: Float32Array; bown: Int8Array };
  for (let i = 0; i < 240; i++) {
    // Stop on a frame with a crewman's shot in the air.
    if (i > 60 && fb2.blife.some((l, k) => l > 0 && fb2.bown[k] !== 0)) break;
    fb.beginFrame();
    f.draw(fb, stacks, time);
    const pp = { sx: 0, sy: 0, zc: 0, scale: 0 };
    const live = fi.crew.find((c) => c.state !== 4 && Math.hypot(c.x - f.me.x, c.y - f.me.y) < 80) ?? c0;
    projectPoint(fi.cam, live.x, live.y, 9, pp);
    f.update(1 / 60, input as never, pp.sx, pp.sy);
    time += 1 / 60;
    input.endFrame();
  }
  input.mouse = input.mouseInside = false;
  snap(f, `${RACES[race].key}_fight`, `${base}: a firefight. The crew (red rings under them; a heavy's ring doubled, an officer's gold-crowned) must be easy to tell from the boarder and from each other, and both sides' shots must stand out. HUD overlays are part of the game screen.`, { ...tags, room: 'fight' });
}

// The offer at capture, then the warning before trading in the old hull.
{
  const race = 0, cls = 4;
  const b = new Boarding({ race, cls, label: 'HELIOS FRIGATE', seed: 1234, down: [], damage: 0.2 });
  const deck = b as unknown as {
    me: Avatar; crew: unknown[]; consoleInst: { x: number; y: number };
    hitCrew(c: unknown, damage: number, by: Avatar): void; hackDone(by: Avatar, door: number): void;
  };
  stand(b, deck.consoleInst.x, deck.consoleInst.y - 7);
  for (const c of deck.crew) deck.hitCrew(c, 9999, deck.me);
  deck.hackDone(deck.me, -1);
  b.commandOffered = true;
  step(b, 2);
  const tags = { race: RACES[race].name, cls: CLASSES[cls].name, room: 'bridge' };
  snap(b, 'take_command_capture', 'The capture message offers command from the deck.', tags);
  step(b, 360);
  snap(b, 'take_command_prompt', 'The bridge console still offers command after the capture message clears.', tags);
  fb.beginFrame();
  b.draw(fb, stacks, time);
  drawCommandConfirm(fb, 'SHUTTLE', Math.round(CLASSES[C_SHUTTLE].price * 0.6));
  savePng(DIR, 'take_command_confirm', fb.color, W, H);
  shots.push({ name: 'take_command_confirm', what: 'The confirmation shows what the old hull will sell for.', tags });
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
saveManifest(DIR, shots);
console.log(`${shots.length} pictures in gallery/${DIR}`);
