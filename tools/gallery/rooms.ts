/**
 * Gallery: the rooms behind a port's doors (bar, market, mission room, repair bay,
 * shipyard office), for every race on a spread of station types, and on the planet ports.
 */
import { saveManifest, savePng, type Shot } from './common';
import { FrameBuffer } from '../../src/render/framebuffer';
import type { SceneContext } from '../../src/ui/baseScene';
import { RoomScene, type RoomId } from '../../src/ui/roomScene';
import { RACES } from '../../src/game/races';
import { STATION_TYPE_NAMES } from '../../src/game/economy';
import { SECTORS } from '../../src/world/sector';

const W = 480, H = 270;
const fb = new FrameBuffer();
fb.resize(W, H);
const shots: Shot[] = [];
const ROOMS: RoomId[] = ['bar', 'market', 'contracts', 'repair', 'shipyard'];
const WHAT: Record<RoomId, string> = {
  bar: 'the bar: a barkeep behind a counter, bottles, patrons',
  market: 'the market: a price board, racks of goods, a trader at a counter',
  contracts: 'the mission room: a board of notices and an agent at a desk',
  repair: 'the repair bay: a lift for the ship (drawn by the game later, so it is empty here), tools, a mechanic',
  shipyard: 'the shipyard office: a yard master at a desk, a window onto a hull under construction',
};

function shoot(name: string, ctx: SceneContext, room: RoomId, where: string, tags: Shot['tags']): void {
  const scene = new RoomScene(ctx, room, W, H);
  fb.color.fill(0xff000000);
  scene.draw(fb, 3.7, 1 / 60, null, false);
  savePng('rooms', name, fb.color, W, H);
  shots.push({ name, what: `A room inside ${where}, ${WHAT[room]}. One person or desk is where the pilot does business and one door leads back out; a plain strip at the very top and bottom is reserved for the game's header and buttons.`, tags });
}

const services = ['market', 'shipyard', 'contracts', 'repair', 'bar'] as SceneContext['services'];
for (let race = 0; race < RACES.length; race++) {
  // Each race on two kinds of station, so every station type is seen a few times.
  for (const type of [race % 8, (race * 3 + 5) % 8]) {
    const kind = STATION_TYPE_NAMES[type].toLowerCase();
    const ctx: SceneContext = { kind: 'station', type, race, seed: 5 + type * 97 + race * 1009, name: 'TEST', services };
    for (const room of ROOMS) shoot(`${RACES[race].key}_${kind.replace(/ /g, '-')}_${room}`, ctx, room, `a ${RACES[race].name} ${kind}`, { room, race: RACES[race].name, port: kind });
  }
}
for (const sec of SECTORS)
  for (const pl of sec.planets) {
    if (!pl.port) continue;
    const ctx: SceneContext = { kind: 'planet', type: pl.port.type, race: pl.port.race, planetKind: pl.kind, atmo: pl.atmo, seed: pl.seed, name: pl.name, services };
    for (const room of ['bar', 'market'] as RoomId[])
      shoot(`planet_${pl.name.toLowerCase().replace(/[^a-z]+/g, '-')}_${room}`, ctx, room, `a ${RACES[pl.port.race].name} port on the ${pl.kind} planet ${pl.name}`, { room, race: RACES[pl.port.race].name, port: `planet ${pl.kind}` });
  }
saveManifest('rooms', shots);
console.log(`${shots.length} pictures in gallery/rooms`);
