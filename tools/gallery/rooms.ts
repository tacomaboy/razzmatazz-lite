/**
 * Gallery: the port scenes with Razz standing in them. The concourse and the rooms behind its doors
 * (bar, market, mission room, repair bay, shipyard office), for every race on a spread of station
 * types and on the planet ports; the repair bay with each hull class up on the lift or moored
 * outside; and a few of them on a narrow phone screen and a wide one. Contact sheets
 * (gallery/rooms/sheet_*.png, game pixels) put many on one page for a quick look.
 *
 *   npm run gallery:rooms            everything
 *   npm run gallery:rooms -- bay     only the repair bays and the screen sizes
 *   npm run gallery:rooms -- arms    only the weapons shops, and the concourses with their door (military, shipyard, pirate)
 *   npm run gallery:rooms -- arcade  only the arcade room and the concourses with its door (trading posts, pirate dens, city ports)
 */
import { readFileSync, existsSync } from 'node:fs';
import { saveManifest, savePng, type Shot } from './common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { BaseScene, type SceneContext } from '../../src/ui/baseScene';
import { RoomScene, type RoomId } from '../../src/ui/roomScene';
import { drawHull } from '../../src/ui/scenes/hull';
import { setRazzLook } from '../../src/ui/scenes/razz';
import { CLASSES, RACES, modelId } from '../../src/game/races';
import { STATION_TYPE_NAMES } from '../../src/game/economy';
import { addVoxelFile } from '../../src/game/shipModels';
import { SECTORS } from '../../src/world/sector';

for (const r of RACES.keys()) for (const c of CLASSES.keys()) {
  const f = `public/models/${modelId(r, c)}.json`;
  if (existsSync(f)) addVoxelFile(readFileSync(f, 'utf8'));
}

const ONLY = process.argv[2] ?? '';
const shots: Shot[] = [];
const faults: string[] = [];
const over = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** Razz must be in every scene, and never over a hotspot. */
function check(name: string, razz: { x: number; y: number; w: number; h: number } | null, spots: { x: number; y: number; w: number; h: number; id: string }[]): void {
  if (!razz) { faults.push(`${name}: no Razz`); return; }
  for (const h of spots) if (over(razz, h)) faults.push(`${name}: Razz over ${h.id}`);
}
const sheets = new Map<string, { W: number; H: number; px: Uint32Array }[]>();
const ROOMS: RoomId[] = ['bar', 'market', 'contracts', 'repair', 'shipyard', 'armory', 'arcade'];
const WHAT: Record<RoomId, string> = {
  bar: 'the bar: a barkeep behind a counter, bottles, patrons',
  market: 'the market: a price board, racks of goods, a trader at a counter',
  contracts: 'the mission room: a board of notices and an agent at a desk',
  repair: "the repair bay with the pilot's ship: a light hull up on a lift at true scale beside the people, or a capital hull moored outside a great window",
  shipyard: 'the shipyard office: a yard master at a desk, a window onto a hull under construction',
  armory: 'the weapons shop: racks of guns and armour, a battery charging rack, a gunsmith at a counter',
  arcade: 'the arcade: neon cabinets with attract screens, the robot duo off duty at a table, and the sit-down STARHAND DELUXE cabinet',
};
const services = ['market', 'shipyard', 'contracts', 'repair', 'bar', 'armory', 'arcade'] as SceneContext['services'];

function frame(W: number, H: number): { fb: FrameBuffer; stacks: StackRenderer; cam: Camera } {
  const fb = new FrameBuffer();
  fb.resize(W, H);
  const cam = new Camera();
  return { fb, stacks: new StackRenderer(fb, cam), cam };
}

function keep(sheet: string, fb: FrameBuffer): void {
  const l = sheets.get(sheet) ?? [];
  l.push({ W: fb.width, H: fb.height, px: fb.color.slice() });
  sheets.set(sheet, l);
}

function shootRoom(name: string, ctx: SceneContext, room: RoomId, where: string, tags: Shot['tags'], W = 480, H = 270, sheet = 'rooms'): void {
  const { fb, stacks, cam } = frame(W, H);
  const scene = new RoomScene(ctx, room, W, H);
  fb.color.fill(0xff000000);
  fb.beginFrame();
  const v = scene.shipView, hull = ctx.hull ?? { race: ctx.race, cls: 0 };
  scene.draw(fb, 3.7, 1 / 60, null, false, v ? (f) => drawHull(f, stacks, cam, hull.race, hull.cls, v) : undefined);
  check(name, scene.razz, scene.hotspots);
  savePng('rooms', name, fb.color, W, H, 2);
  keep(sheet, fb);
  shots.push({ name, what: `A room inside ${where}, ${WHAT[room]}. Razz, the pilot (dark hair with a teal streak, orange jacket), stands in the room at the size of its other people. One person or desk is where the pilot does business and one door leads back out; a plain strip at the very top and bottom is reserved for the game's header and buttons.`, tags });
}

function shootConcourse(name: string, ctx: SceneContext, where: string, tags: Shot['tags'], W = 480, H = 270, sheet = 'concourse'): void {
  const { fb, stacks, cam } = frame(W, H);
  const scene = new BaseScene(ctx, W, H);
  fb.color.fill(0xff000000);
  fb.beginFrame();
  scene.draw(fb, 3.7, 1 / 60, null);
  const spot = scene.shipSpot, hull = ctx.hull ?? { race: ctx.race, cls: 0 };
  if (spot) drawHull(fb, stacks, cam, hull.race, hull.cls, { spot, zoom: 0, clip: null });
  check(name, scene.razz, scene.hotspots);
  savePng('rooms', name, fb.color, W, H, 2);
  keep(sheet, fb);
  shots.push({ name, what: `The concourse of ${where}: doors to the port's services, people walking about, and Razz (orange jacket) just in from the ship, at the crowd's size.`, tags });
}

const stationCtx = (race: number, type: number, cls = 0): SceneContext =>
  ({ kind: 'station', type, race, seed: 5 + type * 97 + race * 1009, name: 'TEST', services, hull: { race, cls } });

if (ONLY === 'arms') {
  // The weapons shop on every race's military outpost and pirate den, and those concourses with its door.
  for (let race = 0; race < RACES.length; race++)
    for (const type of [1, 3, 7]) {
      const kind = STATION_TYPE_NAMES[type].toLowerCase(), where = `a ${RACES[race].name} ${kind}`, key = `${RACES[race].key}_${kind.replace(/ /g, '-')}`;
      const ctx = stationCtx(race, type, 0);
      shootConcourse(`${key}_concourse`, ctx, where, { room: 'concourse', race: RACES[race].name, port: kind }, 480, 270, `arms_concourse_${type}`);
      shootRoom(`${key}_armory`, ctx, 'armory', where, { room: 'armory', race: RACES[race].name, port: kind }, 480, 270, `arms_room_${type}`);
    }
}
if (ONLY === 'arcade') {
  // The arcade room, and the concourse with its door, at the ports that have one: trading posts and pirate dens of several races, city ports.
  for (const [race, type] of [[0, 0], [2, 0], [6, 0], [4, 0], [7, 7], [3, 7]] as [number, number][]) {
    const kind = STATION_TYPE_NAMES[type].toLowerCase(), where = `a ${RACES[race].name} ${kind}`, key = `${RACES[race].key}_${kind.replace(/ /g, '-')}`;
    const ctx = stationCtx(race, type, 0);
    shootConcourse(`${key}_concourse`, ctx, where, { room: 'concourse', race: RACES[race].name, port: kind }, 480, 270, 'arcade_concourse');
    shootRoom(`${key}_arcade`, ctx, 'arcade', where, { room: 'arcade', race: RACES[race].name, port: kind }, 480, 270, 'arcade_room');
  }
  for (const pl of SECTORS.flatMap((sc) => sc.planets).filter((q) => q.port && q.kind === 'inhabited').slice(0, 6)) {
    const ctx: SceneContext = { kind: 'planet', type: pl.port!.type, race: pl.port!.race, planetKind: pl.kind, atmo: pl.atmo, seed: pl.seed, name: pl.name, services, hull: { race: pl.port!.race, cls: 0 } };
    const key = `planet_${pl.name.toLowerCase().replace(/[^a-z]+/g, '-')}`, where = `a ${RACES[pl.port!.race].name} port on ${pl.name}`;
    shootConcourse(`${key}_concourse`, ctx, where, { room: 'concourse', port: 'planet' }, 480, 270, 'arcade_planet');
    shootRoom(`${key}_arcade`, ctx, 'arcade', where, { room: 'arcade', port: 'planet' }, 480, 270, 'arcade_planet');
  }
  for (const [W, H, tag] of [[300, 216, 'phone'], [640, 270, 'wide']] as [number, number, string][]) {
    const ctx = stationCtx(2, 0, 0), where = `a trading post on a ${tag} screen`;
    shootConcourse(`${tag}_concourse_arcade`, ctx, where, { room: 'concourse', size: tag }, W, H, `arcade_${tag}`);
    shootRoom(`${tag}_arcade`, ctx, 'arcade', where, { room: 'arcade', size: tag }, W, H, `arcade_${tag}`);
  }
}
if (ONLY !== 'bay' && ONLY !== 'arms' && ONLY !== 'arcade') {
  for (let race = 0; race < RACES.length; race++) {
    // Each race on two kinds of station, so every station type is seen a few times.
    for (const type of [race % 8, (race * 3 + 5) % 8]) {
      const kind = STATION_TYPE_NAMES[type].toLowerCase(), where = `a ${RACES[race].name} ${kind}`, key = `${RACES[race].key}_${kind.replace(/ /g, '-')}`;
      const ctx = stationCtx(race, type, (race + type) % 4);
      shootConcourse(`${key}_concourse`, ctx, where, { room: 'concourse', race: RACES[race].name, port: kind });
      for (const room of ROOMS) shootRoom(`${key}_${room}`, ctx, room, where, { room, race: RACES[race].name, port: kind }, 480, 270, `rooms_${room}`);
    }
  }
  for (const sec of SECTORS)
    for (const pl of sec.planets) {
      if (!pl.port) continue;
      const ctx: SceneContext = { kind: 'planet', type: pl.port.type, race: pl.port.race, planetKind: pl.kind, atmo: pl.atmo, seed: pl.seed, name: pl.name, services, hull: { race: pl.port.race, cls: 2 } };
      const key = `planet_${pl.name.toLowerCase().replace(/[^a-z]+/g, '-')}`, where = `a ${RACES[pl.port.race].name} port on the ${pl.kind} planet ${pl.name}`;
      shootConcourse(`${key}_concourse`, ctx, where, { room: 'concourse', race: RACES[pl.port.race].name, port: `planet ${pl.kind}` }, 480, 270, 'planet');
      for (const room of ['bar', 'market', 'repair'] as RoomId[])
        shootRoom(`${key}_${room}`, ctx, room, where, { room, race: RACES[pl.port.race].name, port: `planet ${pl.kind}` }, 480, 270, 'planet');
    }
}

// The repair bay with every hull class, on two races' stations.
for (const race of [0, 6])
  for (let cls = 0; cls < CLASSES.length; cls++) {
    const ctx = stationCtx(race, 3, cls);
    shootRoom(`bay_${RACES[race].key}_${CLASSES[cls].key}`, ctx, 'repair', `a ${RACES[race].name} shipyard, with a ${CLASSES[cls].name}`, { room: 'repair', race: RACES[race].name, hull: CLASSES[cls].name }, 480, 270, `bay_${RACES[race].key}`);
  }

// On planet ports too: a light hull and a capital one.
for (const [i, cls] of [[0, 1], [2, 7]] as [number, number][]) {
  const pl = SECTORS.flatMap((sc) => sc.planets).filter((q) => q.port)[i];
  if (!pl?.port) continue;
  const ctx: SceneContext = { kind: 'planet', type: pl.port.type, race: pl.port.race, planetKind: pl.kind, atmo: pl.atmo, seed: pl.seed, name: pl.name, services, hull: { race: pl.port.race, cls } };
  shootRoom(`bay_planet_${CLASSES[cls].key}`, ctx, 'repair', `a port on the ${pl.kind} planet ${pl.name}, with a ${CLASSES[cls].name}`, { room: 'repair', hull: CLASSES[cls].name, port: `planet ${pl.kind}` }, 480, 270, 'bay_planet');
}

// A narrow phone screen and a wide one.
for (const [W, H, tag] of [[300, 216, 'phone'], [507, 234, 'phonewide'], [640, 270, 'wide']] as [number, number, string][]) {
  const ctx = stationCtx(2, 0, 3), where = `a ${RACES[2].name} trading post on a ${tag} screen`;
  shootConcourse(`${tag}_concourse`, ctx, where, { room: 'concourse', size: tag }, W, H, `size_${tag}`);
  for (const room of ROOMS) shootRoom(`${tag}_${room}`, ctx, room, where, { room, size: tag }, W, H, `size_${tag}`);
  shootRoom(`${tag}_repair_fighter`, stationCtx(2, 0, 0), 'repair', where, { room: 'repair', size: tag }, W, H, `size_${tag}`);
  shootRoom(`${tag}_repair_carrier`, stationCtx(2, 0, 8), 'repair', where, { room: 'repair', size: tag }, W, H, `size_${tag}`);
  // The two kinds of port with a weapons shop: the door on their concourse, and the shop.
  for (const [race, type] of [[1, 1], [6, 7]] as [number, number][]) {
    const c2 = stationCtx(race, type, 0), w2 = `a ${RACES[race].name} ${STATION_TYPE_NAMES[type].toLowerCase()} on a ${tag} screen`;
    shootConcourse(`${tag}_concourse_${type}`, c2, w2, { room: 'concourse', size: tag }, W, H, `size_${tag}`);
    shootRoom(`${tag}_armory_${type}`, c2, 'armory', w2, { room: 'armory', size: tag }, W, H, `size_${tag}`);
  }
}

// Razz's other look (picked at the start of a new game): hair tied back, a teal top under the jacket.
setRazzLook('f');
for (const [race, type] of [[0, 0], [4, 2]] as [number, number][]) {
  const ctx = stationCtx(race, type, 1), where = `a ${RACES[race].name} ${STATION_TYPE_NAMES[type].toLowerCase()}, Razz in the female look`;
  shootConcourse(`f_${RACES[race].key}_concourse`, ctx, where, { room: 'concourse', look: 'f' }, 480, 270, 'look_f');
  for (const room of ['bar', 'repair'] as RoomId[]) shootRoom(`f_${RACES[race].key}_${room}`, ctx, room, where, { room, look: 'f' }, 480, 270, 'look_f');
}
setRazzLook('m');

// Contact sheets: three across, at game pixels.
for (const [name, list] of sheets) {
  const cols = 3, cw = Math.max(...list.map((l) => l.W)) + 4, ch = Math.max(...list.map((l) => l.H)) + 4;
  for (let page = 0; page * 12 < list.length; page++) {
    const part = list.slice(page * 12, page * 12 + 12), rows = Math.ceil(part.length / cols);
    const SW = cols * cw, SH = rows * ch, px = new Uint32Array(SW * SH).fill(0xff202020);
    part.forEach((l, i) => {
      const ox = (i % cols) * cw + 2, oy = Math.floor(i / cols) * ch + 2;
      for (let y = 0; y < l.H; y++) px.set(l.px.subarray(y * l.W, y * l.W + l.W), (oy + y) * SW + ox);
    });
    savePng('rooms', `sheet_${name}_${page}`, px, SW, SH, 1);
  }
}
saveManifest('rooms', shots);
console.log(`${shots.length} pictures in gallery/rooms`);
for (const f of faults) console.log(`  ${f}`);
console.log(faults.length ? `${faults.length} scenes where Razz is missing or in the way` : 'Razz stands clear in every scene');
