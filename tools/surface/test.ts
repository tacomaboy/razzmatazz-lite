/**
 * Planet surfaces, headless (docs/planet-plan.md, phase 1, and decision #7: cities): the descent from
 * orbit, flying the surface, the storm wall and the climb out, warp and the gate blocked, the cities
 * (each a port with its own prices, landing and taking off, a city-to-city contract), surface
 * traffic, saving and loading on the surface, and old saves loading unchanged.
 *
 *   npm run test:surface
 */
import { readdirSync, readFileSync } from 'node:fs';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { ROLE_MERCHANT, ROLE_PIRATE, World, type Pilot, type Ship, type Station } from '../../src/game/world';
import { GOODS } from '../../src/game/economy';
import { CLASSES, topSpeed } from '../../src/game/races';
import { SECTOR, SECTORS } from '../../src/world/sector';
import { SURFACES, SURFACE_BASE, isSurface, surfaceIndexOf, validSector, type SurfaceDef } from '../../src/world/surface';
import type { SaveData } from '../../src/game/save';
import { flightTrials } from './turret-flight';
const cleanSave = (d: unknown): SaveData => d as SaveData;

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));

let failures = 0;
const check = (ok: boolean, msg: string): void => { if (!ok) { failures++; console.error(`FAIL: ${msg}`); } else console.log(`  ok  ${msg}`); };

const fb = new FrameBuffer();
fb.resize(320, 180);
const models = buildModels();
const stacks = new StackRenderer(fb, new Camera());
type Hidden = { spawnPirates(n: number, x: number, y: number, prey: Ship | null): void };
const hidden = (w: World): Hidden => w as unknown as Hidden;

function talk(w: World): void {
  const s = w.story;
  for (let k = 0; k < 6; k++) {
    for (let i = 0; i < 100 && s.talking && !s.choosing; i++) s.advance();
    if (s.choosing) w.chooseReply(0);
  }
}
const run = (w: World, secs: number, until?: () => boolean): number => {
  let t = 0;
  for (; t < secs; t += 1 / 60) {
    w.update(1 / 60);
    if (until?.()) break;
  }
  return t;
};
const put = (s: Ship, x: number, y: number, heading = 0): void => { s.x = x; s.y = y; s.heading = heading; s.vx = s.vy = 0; s.angVel = 0; };
const said = (p: Pilot, text: string): boolean => p.messages.some((m) => m.text.includes(text));
const hold = (p: Pilot, steer = 0, thrust = 0): void => { p.steerCmd.steer = steer; p.steerCmd.thrust = thrust; };

// ---- the surfaces themselves -------------------------------------------------------------------
console.log('The surfaces:');
{
  const ported = SECTORS.flatMap((s) => s.planets.filter((p) => p.port).map((p) => ({ s: s.id, p })));
  check(ported.every(({ s, p }) => surfaceIndexOf(s, p.name) >= 0), `every planet with a port has a surface (${ported.length})`);
  const withCities = SURFACES.filter((d) => d.cities.length);
  check(withCities.every((d) => d.cities.length >= 2 && d.cities.length <= 4), `each has two to four cities (${withCities.map((d) => d.cities.length).join(', ')})`);
  check(withCities.every((d) => d.cities.filter((c) => c.main).length === 1 && d.cities[0].main), 'the planet\'s main port is one of them (the first)');
  const lumen = SURFACES.find((d) => d.planet === 'LUMEN SHARD');
  check(!!lumen && lumen.cities.length === 0 && lumen.spires.length > 0, 'LUMEN SHARD has a surface, no cities, crystal spires adrift');
  const cruise = topSpeed(CLASSES[0]);
  let worst = 0, best = Infinity;
  for (const d of withCities)
    for (const c of d.cities) {
      const near = Math.min(...d.cities.filter((o) => o !== c).map((o) => Math.hypot(o.x - c.x, o.y - c.y)));
      worst = Math.max(worst, near); best = Math.min(best, near);
    }
  check(best / cruise > 25 && worst / cruise < 60, `a city's nearest neighbour is ${Math.round(best / cruise)}-${Math.round(worst / cruise)} s away at a fighter's cruise`);
  const inside = (d: SurfaceDef): boolean => d.cities.every((c) => c.x > 1000 && c.y > 1000 && c.x < d.span - 1000 && c.y < d.span - 1000);
  check(withCities.every(inside), 'every city is well inside its storm wall');
  const names = withCities.flatMap((d) => d.cities.map((c) => c.name));
  const stationNames = SECTORS.flatMap((s) => [...s.stations.map((t) => t.name), ...s.planets.map((p) => p.name)]);
  check(new Set(names).size === names.length && !names.some((n) => stationNames.includes(n)), 'city names are their own (no clash with stations or planets)');
  check(validSector(SURFACE_BASE) && validSector(0) && !validSector(SURFACE_BASE + SURFACES.length) && !validSector(SECTORS.length), 'saves and contracts may name a surface, nothing past them');
}

// ---- down from orbit ----------------------------------------------------------------------------
console.log('Down from orbit:');
const w = new World(models, stacks);
talk(w);
const me = w.host, p = me.ship;
const vellara = w.sector.planets.find((q) => q.name === 'VELLARA PRIME')!;
const surf = surfaceIndexOf(0, 'VELLARA PRIME');
const orbitPort = w.stations.find((s) => s.planet === vellara)!;
const orbitPrices = [...orbitPort.market.price];
put(p, vellara.x + vellara.r * 0.7, vellara.y);
w.update(1 / 60);
check(me.descendPrompt === surf && !me.dockPrompt, 'over the planet\'s disc, outside the port\'s circle, the prompt is to descend');
put(p, vellara.x + 20, vellara.y);
w.update(1 / 60);
check(me.dockPrompt === orbitPort && me.descendPrompt < 0, 'over its middle it is still to land straight at the port');
put(p, vellara.x + vellara.r * 0.7, vellara.y, 1.2);
w.update(1 / 60);
w.requestDescend(me);
check(w.descent.phase === 1, 'DESCEND starts the party down');
let sawDive = false, minScale = 9;
run(w, 8, () => {
  if (w.descent.phase === 2) { sawDive = true; minScale = Math.min(minScale, p.inst.scale / p.scale); }
  return w.descent.phase === 0 && w.surface !== null;
});
check(sawDive && minScale < 0.9, `the ship dives (drawn down to ${minScale.toFixed(2)} of her size)`);
check(w.surface !== null && w.sectorIndex === surf && isSurface(w.sectorIndex), `the party is on VELLARA PRIME's surface (pseudo-sector ${w.sectorIndex})`);
check(w.stations.length === 4 && w.stations.every((s) => s.city !== null && s.scenery.length >= 8), `its four cities are the ports, each with its buildings (${w.stations.map((s) => s.scenery.length).join(', ')})`);
check(p.x > 0 && p.y > 0 && p.x < w.span && p.y < w.span && Math.abs(p.z) < 1 && p.inst.scale === p.scale, 'out of the cloud deck, level, inside the bounds');
check(said(me, 'CITIES ON THE CHART'), 'and is told how many cities there are');

// ---- what is blocked down here ------------------------------------------------------------------
console.log('Blocked on a surface:');
{
  const t = w.warpTargets(me)[0] ?? { label: 'X', x: p.x + 4000, y: p.y, stop: 0 };
  check(w.warpBlock(me, { ...t, x: p.x + 5000 }).includes('TOO MUCH AIR'), 'warp: TOO MUCH AIR');
  check(!me.gatePrompt && (w.gate.x < 0 || w.gate.x > w.span), 'no gate (its frame is outside the bounds)');
}

// ---- the cities: ports with prices of their own ---------------------------------------------------
console.log('The cities:');
{
  const main = w.stations.find((s) => s.city!.main)!;
  check(main.alias !== null && main.alias[0] === 0 && main.alias[1] === orbitPort.index, 'the main port stands for the orbit port');
  check(main.market.price.every((v, i) => v === orbitPrices[i]), 'and keeps its prices');
  const makers = w.stations.filter((s) => s.city!.makes >= 0);
  let ok = makers.length >= 2;
  for (const mk of makers) {
    const g = mk.city!.makes;
    for (const o of w.stations) if (o !== mk && !o.city!.main) ok = ok && o.market.stock[g] === 0 && o.market.price[g] > mk.market.price[g];
    ok = ok && mk.market.stock[g] >= 100;
  }
  check(ok, `each maker city alone sells its good, cheap (${makers.map((s) => `${s.def.name}: ${GOODS[s.city!.makes]}`).join(', ')})`);
  const rows = w.stations.map((s) => s.market.price.join(','));
  check(new Set(rows).size === rows.length, 'no two cities share a price list');
  const g = makers[0].city!.makes, buyAt = makers[0].market.buyPrice(g, 0);
  const sellAt = Math.max(...w.stations.filter((s) => s !== makers[0]).map((s) => s.market.sellPrice(g, 0)));
  check(sellAt > buyAt * 1.3, `a city-to-city run pays: buy ${GOODS[g]} at ${buyAt}, sell for ${sellAt}`);
}

// ---- landing at a city and lifting off ----------------------------------------------------------
console.log('Landing at a city:');
const landAt = (st: Station): boolean => {
  put(p, st.x + st.dockRange * 0.5, st.y);
  w.update(1 / 60);
  if (me.dockPrompt !== st) return false;
  w.beginDock(me, st);
  run(w, 30, () => me.docked === st);
  return me.docked === st;
};
const cityA = w.stations[1], cityB = w.stations[2];
check(landAt(cityA), `the prompt is to land at ${cityA.def.name}, and the autopilot sets her down on a pad`);
check(me.dockSeq.pt >= 0 && me.dockSeq.pt < 4 && p.z > -60 && p.z < 30, `on ${w.pointName(cityA, me.dockSeq.pt)} on the tower's deck (z ${p.z.toFixed(0)})`);
check(cityA.missions.length === 3 && cityA.missions.every((m) => m.sector === surf), 'its contract board is the surface\'s own');
// A delivery from this city to another.
let mi = cityA.missions.findIndex((m) => m.kind === 'deliver');
if (mi < 0) { cityA.missionClock = -1e9; w.undock(me); run(w, 10, () => !me.berthed); landAt(cityA); mi = cityA.missions.findIndex((m) => m.kind === 'deliver'); }
const job = cityA.missions[mi];
check(!!job && job.target !== cityA.index && w.stations[job.target]?.city !== null, `a city-to-city contract: ${job?.title}`);
const credits0 = me.credits;
w.acceptMission(me, cityA, mi);
w.undock(me);
run(w, 12, () => me.dockSeq.phase === 0 && !me.docked);
check(!me.docked && me.dockSeq.phase === 0, 'and lifts off again');
const dest = w.stations[job.target];
check(landAt(dest), `flown to ${dest.def.name} and landed`);
check(job.done && me.credits > credits0, `the delivery pays (${me.credits - credits0} CR)`);
// A delivery booked in orbit to the planet's port completes at its city on the surface.
{
  w.undock(me);
  run(w, 12, () => !me.berthed);
  const m = { kind: 'deliver' as const, title: 'TEST', sector: 0, giver: 0, target: orbitPort.index, good: 3, qty: 2, count: 0, progress: 0, reward: 200, standing: 1, done: false, failed: false };
  me.missions.push(m);
  me.cargo[3] += 2;
  landAt(w.stations[0]);
  check(m.done, 'an orbit delivery to VELLARA PRIME is delivered at its main port, CROWNPORT');
}

// ---- a patrol over the surface, and an escort between cities --------------------------------------
console.log('Surface contracts:');
{
  const st = w.stations[3];
  w.undock(me);
  run(w, 12, () => !me.berthed);
  check(landAt(st), `landed at ${st.def.name}`);
  const board = st.missions.map((m) => m.kind);
  check(board.includes('patrol') && !board.includes('bounty') && board.includes('escort'), `a city's board: ${st.missions.map((m) => m.title).join('; ')}`);
  const esc = st.missions.find((m) => m.kind === 'escort')!;
  check(!!w.stations[esc.target]?.city && esc.target !== st.index, 'the escort runs a freighter to a sister city');
  const pi = st.missions.findIndex((m) => m.kind === 'patrol');
  const job = st.missions[pi];
  check((job.points?.length ?? 0) === 4 && job.points!.every((q) => q.x > 0 && q.y > 0 && q.x < w.span && q.y < w.span), 'the patrol is four markers inside the storm wall');
  const c0 = me.credits;
  w.acceptMission(me, st, pi);
  w.undock(me);
  run(w, 12, () => !me.berthed);
  for (const s of w.ships) if (s.role === ROLE_PIRATE) s.alive = false;
  let raiders = 0;
  for (let k = 0; k < 4; k++) {
    const pt = job.points![k];
    put(p, pt.x + 100, pt.y);
    run(w, 0.2);
    if (k === 1) raiders = w.ships.filter((s) => s.alive && s.job === job).length;
  }
  check(job.progress === 4 && said(me, 'MARKER 4/4'), 'each marker is flown over in turn');
  check(raiders >= 2 && !job.done, `raiders rise at the third (${raiders}), and the job waits on them`);
  for (const s of w.ships) if (s.job === job) s.alive = false;
  run(w, 0.5);
  check(job.done && me.credits > c0, `with them down the patrol pays (${me.credits - c0} CR)`);
  // (Abandon the escort's freighter, and back to the main port for the save that follows.)
  landAt(w.stations[0]);
}

// ---- saved on the surface ------------------------------------------------------------------------
console.log('Saving on the surface:');
{
  const docked = w.saveState();
  check(docked.sector === surf && docked.lastDockSector === surf, 'a save in a city records the surface');
  const w2 = new World(models, stacks);
  w2.loadState(cleanSave(JSON.parse(JSON.stringify(docked))));
  check(w2.surface !== null && w2.sectorIndex === surf && w2.stations.length === 4, 'and loads on it');
  check(Math.hypot(w2.host.ship.x - w.stations[0].x, w2.host.ship.y - w.stations[0].y) < 600, 'beside the city it was docked at');
  w.undock(me);
  run(w, 12, () => !me.berthed);
  put(p, 3000, 7000, 0.5);
  const flying = w.saveState();
  const w3 = new World(models, stacks);
  w3.loadState(cleanSave(JSON.parse(JSON.stringify(flying))));
  check(w3.surface !== null && Math.hypot(w3.host.ship.x - 3000, w3.host.ship.y - 7000) < 5, 'flying, it loads where she was');
  // An old save (made in space, before surfaces) loads as it always did.
  const w4 = new World(models, stacks);
  talk(w4);
  const old = w4.saveState();
  const w5 = new World(models, stacks);
  w5.loadState(cleanSave(JSON.parse(JSON.stringify(old))));
  check(w5.surface === null && w5.sectorIndex === 0 && w5.span === SECTOR, 'an old save in space loads unchanged');
}

// ---- surface traffic ----------------------------------------------------------------------------
console.log('Surface traffic:');
{
  run(w, 40);
  const shuttles = w.ships.filter((s) => s.role === ROLE_MERCHANT && s.dest && s.dest.city);
  check(shuttles.length >= 3, `merchant shuttles fly between the cities (${shuttles.length}: ${shuttles.slice(0, 2).map((s) => s.label).join('; ')})`);
  check(w.ships.every((s) => s.length < 300), 'no capital ships down here');
}

// ---- dying on a surface ---------------------------------------------------------------------------
console.log('Dying on a surface:');
{
  me.lastDock = null;
  w.respawnPilot(me, false);
  check(w.surface !== null && Math.hypot(p.x - w.stations[0].x, p.y - w.stations[0].y) < 600, 'with no city docked at, the pilot is recovered at the main port');
}

// ---- the storm wall and the climb -----------------------------------------------------------------
console.log('The storm wall and the climb:');
{
  // A raider close by: no climbing out of the fight.
  hidden(w).spawnPirates(1, p.x + 300, p.y, null);
  w.update(1 / 60);
  check(!me.climbPrompt, 'a hostile within 900: no CLIMB');
  for (const s of w.ships) if (s.role === ROLE_PIRATE) s.alive = false;
  w.update(1 / 60);
  check(me.climbPrompt, 'with it gone the climb is offered');
  // Into the wall, holding.
  put(p, w.span - 120, 5000, Math.PI / 2);
  let told = false;
  run(w, 6, () => {
    hold(me, 0, 1);
    p.vx = Math.max(p.vx, 60);
    told ||= said(me, 'STORM WALL');
    return w.descent.phase === -1;
  });
  check(told, 'THE STORM WALL TURNS YOU BACK');
  check(w.descent.phase === -1, 'held into it for two seconds, the party climbs');
  run(w, 8, () => w.descent.phase === 0 && w.surface === null);
  check(w.surface === null && w.sectorIndex === 0 && w.span === SECTOR, 'back in orbit, in ORIGIN REACH');
  const d = Math.hypot(p.x - vellara.x, p.y - vellara.y);
  check(d > vellara.r && d < vellara.r + 600 && p.z === 0, `just off VELLARA PRIME's disc (${Math.round(d - vellara.r)} out), level`);
}

// ---- LUMEN SHARD ----------------------------------------------------------------------------------
console.log('LUMEN SHARD:');
{
  const w6 = new World(models, stacks);
  talk(w6);
  const li = surfaceIndexOf(2, 'LUMEN SHARD');
  w6.loadSector(2, false);
  w6.startDescent(li);
  run(w6, 8, () => w6.descent.phase === 0 && w6.surface !== null);
  check(w6.sectorIndex === li && w6.stations.length === 0 && w6.rocks.length > 10, `down on LUMEN SHARD: no cities, ${w6.rocks.length} crystal shards`);
  check(w6.host.ship.alive && said(w6.host, 'NO SETTLEMENTS'), 'and nobody lives here');
  run(w6, 10);
  // (Only its bugs: bugs.ts, test:bugs.)
  check(w6.ships.filter((s) => !s.pilot && !s.fauna).length === 0, 'no traffic where there are no cities');
  check(w6.ships.some((s) => s.alive && s.fauna), 'but the bugs come to meet the party');
}

check(flightTrials() < 1e-6, 'warship turrets stay seated and follow hull attitude and scale on host and mirror');

if (failures) { console.error(`\n${failures} FAILED`); process.exit(1); }
console.log('\nsurface OK');
