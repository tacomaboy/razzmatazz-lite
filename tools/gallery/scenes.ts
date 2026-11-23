/**
 * Gallery: the port scenes. Every station type for every race (the seven kinds a pilot
 * can dock at), and the planet-side ports as they are in the game.
 */
import { beatPair, saveManifest, savePng, type Shot } from './common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { BaseScene, type ServiceId } from '../../src/ui/baseScene';
import { RACES } from '../../src/game/races';
import { STATION_TYPE_NAMES } from '../../src/game/economy';
import { SECTORS } from '../../src/world/sector';

const W = 480, H = 270;
const fb = new FrameBuffer();
fb.resize(W, H);
const shots: Shot[] = [];

const STYLE = [
  'solar empire: ivory and gold, arches, sunbursts', 'void pragmatists: bare dark metal, slit windows, pale edge lights', 'insectile: chitin ribs, asymmetry, amber',
  'heavy engineers: stone blocks, brass, rivets, hazard stripes', 'biomechanical: grown violet structure, vines, glowing pods', 'crystalline archivists: faceted blue crystal, cyan edge light',
  'scavengers: patched scrap plates, tarps, cables', 'aristocrat bankers: plum velvet, gilt, art deco', 'hive mind: white honeycomb, teal cell glow',
];

function shoot(name: string, scene: BaseScene, what: string, tags: Shot['tags'], pair = false): void {
  const render = (): void => {
    fb.color.fill(0xff000000);
    scene.draw(fb, 3.7, 1 / 60, null);
  };
  render();
  savePng('scenes', name, fb.color, W, H);
  shots.push({ name, what, tags });
  if (pair) beatPair('scenes', shots[shots.length - 1], shots, render, (n) => savePng('scenes', n, fb.color, W, H));
}

for (let type = 0; type <= 6; type++) {
  for (let race = 0; race < RACES.length; race++) {
    const services: ServiceId[] = type === 3 || (type + race) % 3 === 0 ? ['market', 'shipyard', 'contracts', 'repair', 'bar'] : ['market', 'contracts', 'repair', 'bar'];
    const scene = new BaseScene({ kind: 'station', type, race, seed: 5 + type * 97 + race * 1009, name: 'TEST', services }, W, H);
    const kind = STATION_TYPE_NAMES[type].toLowerCase();
    shoot(`${RACES[race].key}_${kind.replace(/ /g, '-')}`, scene,
      `The inside of a ${RACES[race].name} (${STYLE[race]}) ${kind}, where a docked pilot walks about: a place with shops and services to click (market, contracts, repair, bar, the way back out). The game draws the pilot's own ship later into the space left for it (a bay, a cradle, or outside a window), so that spot is empty here; a plain strip at the very top and bottom is reserved for the game's header and buttons.`,
      { type: kind, race: RACES[race].name });
  }
}
let firstPort = true;
for (const sec of SECTORS)
  for (const pl of sec.planets) {
    if (!pl.port) continue;
    const scene = new BaseScene({ kind: 'planet', type: pl.port.type, race: pl.port.race, planetKind: pl.kind, atmo: pl.atmo, seed: pl.seed, name: pl.name, services: pl.port.yard.length ? ['market', 'shipyard', 'contracts', 'repair', 'bar'] : ['market', 'contracts', 'repair', 'bar'] }, W, H);
    shoot(`planet_${pl.name.toLowerCase().replace(/[^a-z]+/g, '-')}`, scene,
      `The surface of the ${pl.kind} planet ${pl.name} at a ${RACES[pl.port.race].name} (${STYLE[pl.port.race]}) ${STATION_TYPE_NAMES[pl.port.type].toLowerCase()} port: an outdoor landscape of that kind of world under its sky, with the port's buildings set into it (stalls, a tavern, a workshop, a signal tower) and a landing pad. The game draws the pilot's own ship on the pad later, so the pad is empty here; a plain strip at the very top and bottom is reserved for the game's header and buttons.`,
      { type: `planet ${pl.kind}`, race: RACES[pl.port.race].name }, firstPort);
    firstPort = false;
  }
saveManifest('scenes', shots);
console.log(`${shots.length} pictures in gallery/scenes`);
