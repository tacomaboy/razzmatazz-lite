/**
 * Planets you go down to, and their ports (the report: "it almost always takes me directly to a scene, and I
 * don't get to fly around the planet"). Every planet that had a port also had a surface, and the port's landing
 * circle in the middle of the disc took Enter first; the warp to "X (PORT)" stopped inside it. Now, in a real
 * headless World:
 *   - for each planet with a surface, every way in (the nav list's warp, in three hulls; flying in by hand and
 *     braking over the middle) ends with Enter taking the party down, never landing at a port from orbit; the
 *     whole disc offers it; too fast, the host is told to slow;
 *   - each of its ports is a city on the surface (its main city): flown to from where the party comes down, landed
 *     at (prompt, Enter, the autopilot), the same port (alias, market, a delivery booked in orbit completes there);
 *     and a pilot lost in space afterwards is recovered over that planet, as when its port was landed on from orbit;
 *   - a planet with a port and no surface still lands from orbit (prompt, nav entry, Enter docks);
 *   - co-op: a guest is told the host takes the party down, can still land at the orbit port, and is taken down
 *     with the party (from flight or from that port);
 *   - the prompt lines read right by keys, by pad (glyphs) and by touch (the context button);
 *   - the story's hive beat: its objective warp to LUMEN SHARD ends over the disc, and Enter takes the party down
 *     to the broodmother.
 *
 *   npx rolldown tools/planetfix/test.ts --file .gallery/planetfix.mjs --platform node && node .gallery/planetfix.mjs
 */
import { readdirSync, readFileSync } from 'node:fs';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { World, type Pilot, type Ship, type Station, type WarpTarget } from '../../src/game/world';
import type { Mission } from '../../src/game/economy';
import { C_CRUISER, C_FIGHTER, C_SHUTTLE, CLASSES, R_HELIOS, topSpeed } from '../../src/game/races';
import { SECTORS, type PlanetDef } from '../../src/world/sector';
import { SURFACES, surfaceDefOf, surfaceIndexOf, type SurfaceDef } from '../../src/world/surface';
import { landPrompt } from '../../src/ui/landPrompt';
import { act, padText } from '../../src/ui/prompts';

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));
{
  let s = 4242;
  Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

let failures = 0;
const check = (ok: boolean, msg: string): void => { if (!ok) { failures++; console.error(`FAIL: ${msg}`); } else console.log(`  ok  ${msg}`); };
/* eslint-disable @typescript-eslint/no-explicit-any */

const fb = new FrameBuffer();
fb.resize(320, 180);
const models = buildModels();
const stacks = new StackRenderer(fb, new Camera());
const DT = 1 / 60;

/** No traffic, raids, distress calls or ambient bugs: these runs are about the way down, not a fight. */
function quiet(w: World): void {
  const h = w as any;
  h.raidTimer = h.distressTimer = h.trafficTimer = 1e9;
  w.bugs.ambient = false;
  for (const q of w.ships) if (!q.pilot && q.tag !== 'brood') q.alive = false;
}
function tick(w: World, sec: number, until?: () => boolean, each?: () => void): number {
  let t = 0;
  for (let i = 0; i < Math.round(sec * 60); i++) {
    for (const q of w.pilots) if (q.ship.alive) { q.ship.hull = q.ship.hullMax; q.ship.shield = q.ship.shieldMax; }
    each?.();
    w.update(DT);
    t += DT;
    if (until?.()) break;
  }
  return t;
}
const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);
const put = (s: Ship, x: number, y: number, heading = 0, speed = 0): void => {
  s.x = x; s.y = y; s.heading = heading; s.vx = Math.sin(heading) * speed; s.vy = Math.cos(heading) * speed; s.angVel = 0;
};
const hold = (p: Pilot, steer = 0, thrust = 0): void => { p.steerCmd.steer = steer; p.steerCmd.thrust = thrust; };
const said = (p: Pilot, re: RegExp): boolean => p.messages.some((m) => re.test(m.text));

/** Enter, in flight, in main.ts's order (what the key, the pad's use button and the touch context button do). */
function enter(w: World, me: Pilot): string {
  const alive = me.ship.alive;
  if (w.story.talking) { w.story.advance(); return 'talk'; }
  if (me.gatePrompt) { w.requestJump(me); return 'jump'; }
  if (me.crewOf) { w.leaveCrew(me); return 'launch'; }
  if (me.crewPrompt && alive) { w.joinCrew(me, me.crewPrompt); return 'crew'; }
  if (me.commandPrompt && alive) return 'command';
  if (me.boardPrompt && alive) { w.beginBoard(me, me.boardPrompt); return 'board'; }
  if (me.hivePrompt && alive) { w.beginHive(me); return 'hive'; }
  if (me.dockPrompt && alive) { w.beginDock(me, me.dockPrompt); return me.dockPrompt.planet ? 'land-orbit' : 'dock'; }
  if (me.descendPrompt >= 0 && alive) { w.requestDescend(me); return 'descend'; }
  if (w.surface && alive) { w.requestClimb(me); return 'climb'; }
  return 'hail';
}

/** A fresh world in sector `si`, Razz free in space in a Helios hull of class `cls`, the story out of the way. */
function world(si: number, cls = C_SHUTTLE): World {
  const w = new World(models, stacks);
  w.npcSpecials = false;
  w.story.off();
  w.story.complete = true;
  if (w.sectorIndex !== si) w.loadSector(si, false);
  if (w.host.docked || w.host.berthed) w.undock(w.host);
  w.update(DT);
  quiet(w);
  if (w.host.ship.cls !== cls) w.chooseStarter(w.host, R_HELIOS, cls);
  w.host.fuel = w.host.fuelMax;
  w.host.warpCool = 0;
  return w;
}
/** Just out of the gate, at rest, facing in. */
function atGate(w: World, p: Ship): void {
  const g = w.gate;
  put(p, g.x + g.nx * 1600, g.y + g.ny * 1600, Math.atan2(g.nx, g.ny));
}
/** Warp to `t` and run until the drive is idle; then coast hands-off until a prompt (or `sec`) is up. */
function warpIn(w: World, me: Pilot, t: WarpTarget, sec = 15): boolean {
  w.startWarp(me, t);
  if (me.warp.phase === 0) return false;
  tick(w, 90, () => me.warp.phase === 0, () => quiet(w));
  hold(me);
  tick(w, sec, () => me.ship.speed < 20, () => quiet(w));
  return true;
}
const label = (pl: PlanetDef): string => pl.name;
const where = (w: World, me: Pilot, pl: PlanetDef): string => `${(dist(me.ship, pl) / pl.r).toFixed(2)}r, ${me.ship.speed.toFixed(0)} u/s`;

const withSurface: SurfaceDef[] = SURFACES.filter((d) => !d.trench);
console.log(`Planets with a surface (${withSurface.length}): ${withSurface.map((d) => d.planet).join(', ')}`);
check(withSurface.length === 8 && withSurface.filter((d) => SECTORS[d.sector].planets[d.planetIndex].port).length === 7, 'eight planets have a surface; seven of them have a port');

// ---- 1. over the disc: Enter goes down, never to a port from orbit --------------------------------------
console.log('\nOver the disc (the host, slow, every 0.05r out to 0.85r, eight bearings):');
const orbitPorts = new Map<string, { index: number; prices: number[] }>();
for (const d of withSurface) {
  const w = world(d.sector), me = w.host, p = me.ship;
  const pl = w.sector.planets[d.planetIndex], k = surfaceIndexOf(d.sector, pl.name);
  const port = w.stations.find((s) => s.planet === pl) ?? null;
  if (port) orbitPorts.set(pl.name, { index: port.index, prices: [...port.market.price] });
  let down = 0, atStation = 0, orbitLand = 0, other = 0, n = 0;
  for (let f = 0.02; f <= 0.851; f += 0.05)
    for (let b = 0; b < 8; b++) {
      const a = (b / 8) * Math.PI * 2;
      put(p, pl.x + Math.sin(a) * pl.r * f, pl.y + Math.cos(a) * pl.r * f, a, 30);
      w.update(DT);
      n++;
      if (me.dockPrompt?.planet) orbitLand++;
      else if (me.dockPrompt) atStation++;
      else if (me.descendPrompt === k) down++;
      else other++;
    }
  check(orbitLand === 0 && other === 0 && down >= n * 0.9, `${pl.name}${port ? ' (port)' : ''}: DESCEND at ${down}/${n} points${atStation ? `, a station's own dock at ${atStation}` : ''}, LAND ON from orbit at ${orbitLand}`);
  // Too fast over it: told to slow, and nothing for Enter to do.
  put(p, pl.x + pl.r * 0.3, pl.y, 0, 200);
  w.update(DT);
  const lp = landPrompt(me, me);
  check(me.descendPrompt < 0 && !me.dockPrompt && me.descendTooFast && lp?.line === 'SLOW DOWN TO DESCEND' && lp.hint === true && lp.button === '', `${pl.name}: at ${p.speed.toFixed(0)} u/s over it the host is told SLOW DOWN TO DESCEND`);
}

// ---- 2. the ways in: the nav list's warp in three hulls, and flown in by hand ------------------------------
console.log('\nWarping in from the gate (the nav list\'s entry), then Enter:');
const hulls = [C_SHUTTLE, C_FIGHTER, C_CRUISER];
for (const d of withSurface) {
  const results: string[] = [];
  let ok = true, labelled = true;
  for (const cls of hulls) {
    const w = world(d.sector, cls), me = w.host, p = me.ship;
    const pl = w.sector.planets[d.planetIndex], k = surfaceIndexOf(d.sector, pl.name);
    atGate(w, p);
    w.update(DT);
    const t = w.warpTargets(me).find((q) => q.kind === 'planet' && q.label.startsWith(`${label(pl)} (`));
    labelled &&= !!t && t.label === `${pl.name} (SURFACE)` && Math.abs(t.stop - pl.r * 0.6) < 1 && !w.warpTargets(me).some((q) => q.label === `${pl.name} (PORT)`);
    if (!t || !warpIn(w, me, t)) { ok = false; results.push(`${CLASSES[cls].name}: no warp (${t ? w.warpBlock(me, t) : 'no entry'})`); continue; }
    const at = where(w, me, pl), lp = landPrompt(me, me);
    const what = enter(w, me);
    results.push(`${CLASSES[cls].name} ${at} ${what}`);
    ok &&= what === 'descend' && w.descent.phase === 1 && lp?.line === `ENTER - DESCEND TO ${pl.name}` && lp.button === 'DESCEND';
  }
  check(labelled, `${d.planet}: the nav list says "${d.planet} (SURFACE)" and stops at 0.6r (no "(PORT)" entry for the host)`);
  check(ok, `${d.planet}: settled over the disc, Enter takes the party down (${results.join('; ')})`);
}

console.log('\nFlown in by hand at cruise, braking over the middle (the planet marker), then Enter:');
for (const d of withSurface) {
  const w = world(d.sector, C_SHUTTLE), me = w.host, p = me.ship;
  const pl = w.sector.planets[d.planetIndex], k = surfaceIndexOf(d.sector, pl.name);
  const a = 0.7;
  put(p, pl.x + Math.sin(a) * pl.r * 1.5, pl.y + Math.cos(a) * pl.r * 1.5, a + Math.PI, topSpeed(p.def));
  let fast = false, offeredLand = false, braking = false;
  tick(w, 120, () => braking && p.speed < 25, () => {
    quiet(w);
    braking ||= dist(p, pl) < pl.r * 0.15;
    // Throttle open at the planet's marker; there, the brakes on against the way she is going.
    if (!braking) { p.heading = Math.atan2(pl.x - p.x, pl.y - p.y); hold(me, 0, 1); }
    else { p.heading = Math.atan2(p.vx, p.vy); hold(me, 0, -1); }
    fast ||= me.descendTooFast;
    offeredLand ||= !!me.dockPrompt?.planet;
  });
  hold(me);
  w.update(DT);
  const what = enter(w, me);
  check(fast && !offeredLand && what === 'descend' && me.descendPrompt === k, `${pl.name}: told to slow on the way in, never offered a landing from orbit; stopped at ${where(w, me, pl)}, Enter: ${what}`);
}

// ---- 3. down there: the port is its main city, reached and landed at -----------------------------------------
console.log('\nDown on each planet: its port is a city there, flown to and landed at:');
for (const d of withSurface) {
  const w = world(d.sector, C_SHUTTLE), me = w.host, p = me.ship;
  const pl = w.sector.planets[d.planetIndex], k = surfaceIndexOf(d.sector, pl.name);
  const ports = w.stations.filter((s) => s.planet === pl);
  // A delivery booked in orbit to each of the planet's ports.
  const jobs: Mission[] = ports.map((st) => ({ kind: 'deliver', title: 'TEST', sector: d.sector, giver: 0, target: st.index, good: 3, qty: 1, count: 0, progress: 0, reward: 100, standing: 1, done: false, failed: false }));
  for (const m of jobs) { me.missions.push(m); me.cargo[3] += 1; }
  put(p, pl.x + pl.r * 0.1, pl.y, 0.5);
  w.update(DT);
  enter(w, me);
  tick(w, 12, () => w.descent.phase === 0 && w.surface !== null);
  check(w.sectorIndex === k && w.surface !== null, `${pl.name}: Enter over its middle takes the party down to fly its surface`);
  if (!ports.length) {
    check(w.stations.length === 0 && !said(me, /PORT, DEAD AHEAD/), `${pl.name}: no port, no cities (${d.hive ? 'a hive' : 'wild'})`);
    continue;
  }
  check(said(me, new RegExp(`${d.cities[0].name}, ${pl.name}'S PORT, DEAD AHEAD`)), `${pl.name}: told its port, ${d.cities[0].name}, is dead ahead`);
  for (const [n, st] of ports.entries()) {
    const city = w.stations.find((s) => s.city && s.alias && s.alias[0] === d.sector && s.alias[1] === st.index) ?? null;
    check(!!city && w.portIs(city, d.sector, st.index) && city.market.price.every((v, i) => v === orbitPorts.get(pl.name)!.prices[i]),
      `${pl.name}: its port is ${city?.def.name ?? 'NOWHERE'} on the surface (the same port, the same prices)`);
    if (!city) continue;
    // Flown there from where the party came down: nose on it, throttle open, braking in the last stretch.
    const from = { x: p.x, y: p.y }, ahead = Math.abs(Math.atan2(Math.sin(Math.atan2(city.x - p.x, city.y - p.y) - p.heading), Math.cos(Math.atan2(city.x - p.x, city.y - p.y) - p.heading)));
    const secs = tick(w, 120, () => me.dockPrompt === city, () => {
      quiet(w);
      if (dist(p, city) > city.dockRange + 400) { p.heading = Math.atan2(city.x - p.x, city.y - p.y); hold(me, 0, 1); }
      // (Close in: brake against the way she is going, then creep in.)
      else if (p.speed > 55) { p.heading = Math.atan2(p.vx, p.vy); hold(me, 0, -1); }
      else { p.heading = Math.atan2(city.x - p.x, city.y - p.y); hold(me, 0, 0.4); }
    });
    hold(me);
    const lp = landPrompt(me, me);
    check(me.dockPrompt === city && n === 0 && ahead < 0.2 && lp?.line === `ENTER - LAND AT ${city.def.name}` && lp.button === 'LAND',
      `${pl.name}: ${city.def.name} lies ${Math.round(dist(from, city))} dead ahead (${ahead.toFixed(2)} rad off the nose), ${secs.toFixed(0)} s away; the prompt: ${lp?.line}`);
    const what = enter(w, me);
    tick(w, 40, () => me.docked === city);
    check(what === 'dock' && me.docked === city && jobs[n].done, `${pl.name}: Enter lands at ${city.def.name}; the delivery booked to ${pl.name} in orbit completes there`);
  }
  // Up again, and lost in space: recovered over the planet, at its port (as when it was landed on from orbit).
  w.undock(me);
  tick(w, 15, () => !me.berthed && me.dockSeq.phase === 0);
  quiet(w);
  w.update(DT);
  w.requestClimb(me);
  tick(w, 10, () => w.descent.phase === 0 && w.surface === null);
  p.alive = false;
  me.deadTimer = 0;
  w.respawnPilot(me, false);
  check(w.sectorIndex === d.sector && dist(p, pl) < pl.r, `${pl.name}: back in orbit, a pilot recovered after a loss comes back over ${pl.name} (${Math.round(dist(p, pl))} from its middle)`);
}

// ---- 4. a planet with a port and no surface still lands from orbit ------------------------------------------
console.log('\nA planet with a port and no surface (HOARFROST given a port for the test):');
{
  const hf = SECTORS[3].planets.find((q) => q.name === 'HOARFROST')!;
  check(!hf.port && surfaceIndexOf(3, hf.name) < 0, 'HOARFROST has no port and no surface of its own');
  hf.port = { race: 4, type: 0, yard: [] };
  try {
    const w = world(3), me = w.host, p = me.ship;
    const pl = w.sector.planets.find((q) => q.name === 'HOARFROST')!;
    const port = w.stations.find((s) => s.planet === pl)!;
    put(p, pl.x + pl.r * 0.1, pl.y, 0, 30);
    w.update(DT);
    const lp = landPrompt(me, me);
    check(me.dockPrompt === port && me.descendPrompt < 0 && lp?.line === 'ENTER - LAND ON HOARFROST' && lp.button === 'LAND', `over its middle: ${lp?.line}`);
    put(p, pl.x + pl.r * 0.7, pl.y, 0, 30);
    w.update(DT);
    check(!me.dockPrompt && me.descendPrompt < 0 && !me.descendTooFast, 'out over the rest of its disc: nothing to go down to');
    atGate(w, p);
    w.update(DT);
    const t = w.warpTargets(me).find((q) => q.kind === 'planet' && q.label.startsWith('HOARFROST'));
    check(!!t && t.label === 'HOARFROST (PORT)' && Math.abs(t.stop - pl.r * 0.25) < 1, `the nav list: ${t?.label} (stops at ${t ? (t.stop / pl.r).toFixed(2) : '?'}r)`);
    if (t && warpIn(w, me, t)) {
      const at = where(w, me, pl), what = enter(w, me);
      let planetMode = false;
      tick(w, 30, () => me.docked === port, () => { planetMode ||= me.dockSeq.mode === 'planet'; });
      check(what === 'land-orbit' && planetMode && me.docked === port && said(me, /LANDED ON HOARFROST/), `warped in (${at}): Enter lands on HOARFROST from orbit, into its port`);
    } else check(false, `warp to HOARFROST (${t ? w.warpBlock(me, t) : 'no entry'})`);
  } finally {
    delete hf.port;
  }
}

// ---- 5. co-op: the host leads the party down ------------------------------------------------------------------
console.log('\nCo-op (a second pilot in the host\'s world):');
{
  const w = world(0), me = w.host, p = me.ship;
  const g = w.addPilot({ name: 'ADA', cls: C_FIGHTER });
  quiet(w);
  const pl = w.sector.planets.find((q) => q.name === 'VELLARA PRIME')!, k = surfaceIndexOf(0, pl.name);
  const port = w.stations.find((s) => s.planet === pl)!;
  put(p, pl.x + pl.r * 0.1, pl.y, 0, 20);
  put(g.ship, pl.x - pl.r * 0.1, pl.y, 0, 20);
  w.update(DT);
  const gl = landPrompt(g, me), hl = landPrompt(me, me);
  check(me.descendPrompt === k && !me.dockPrompt && hl?.line === 'ENTER - DESCEND TO VELLARA PRIME', `over the middle the host: ${hl?.line}`);
  check(g.dockPrompt === port && gl?.line === 'ENTER - LAND ON VELLARA PRIME', `a guest there (who cannot lead the party down): ${gl?.line}`);
  put(g.ship, pl.x - pl.r * 0.7, pl.y, 0, 20);
  w.update(DT);
  const gl2 = landPrompt(g, me);
  check(g.descendPrompt === k && gl2?.line === 'RAZZ TAKES THE PARTY DOWN' && gl2.button === '', `out over the disc the guest reads: ${gl2?.line} (no touch button)`);
  w.requestDescend(g);
  check(w.descent.phase === 0 && said(g, /RAZZ TAKES THE PARTY DOWN/), 'a guest asking to go down is told the host takes the party down');
  const gt = w.warpTargets(g).find((q) => q.label.startsWith('VELLARA PRIME ('));
  check(gt?.label === 'VELLARA PRIME (PORT)', `the guest's nav list keeps ${gt?.label}`);
  // The guest lands at the orbit port; the host takes the party down: the guest is launched and comes along.
  put(g.ship, pl.x - pl.r * 0.1, pl.y, 0, 20);
  w.update(DT);
  check(enter(w, g) === 'land-orbit', 'the guest lands at the orbit port');
  tick(w, 30, () => g.docked === port);
  check(g.docked === port, 'and is in port');
  const warned = said(g, /RAZZ IS TAKING THE PARTY DOWN TO VELLARA PRIME - LAUNCHING/);
  check(enter(w, me) === 'descend' && w.descent.phase === 1 && !warned && said(g, /RAZZ IS TAKING THE PARTY DOWN TO VELLARA PRIME - LAUNCHING/), 'the host, over the middle, takes the party down: the guest in port is told, and launched');
  tick(w, 12, () => w.descent.phase === 0 && w.surface !== null);
  check(w.sectorIndex === k && !g.docked && g.ship.alive && dist(g.ship, p) < 600, `both are down on VELLARA PRIME, together (${Math.round(dist(g.ship, p))} apart)`);
}

// ---- 6. the prompts by device ----------------------------------------------------------------------------
console.log('\nThe prompt lines by keys, pad and touch:');
{
  const touchLine = (line: string): string => line.replace(/^ENTER - /, '');
  const use = act('use');
  const lines: { line: string; button: string; name: string }[] = [];
  const fake = (o: Partial<Pilot>): Pilot => ({ dockPrompt: null, descendPrompt: -1, descendTooFast: false, ...o }) as unknown as Pilot;
  for (const d of withSurface) {
    const me = fake({ descendPrompt: surfaceIndexOf(d.sector, d.planet) });
    const lp = landPrompt(me, me)!;
    lines.push({ ...lp, name: d.planet });
    for (const c of d.cities) {
      const st = { def: { name: c.name }, city: c, planet: null } as unknown as Station;
      const cp = landPrompt(fake({ dockPrompt: st }), me)!;
      lines.push({ ...cp, name: c.name });
    }
  }
  let keysOk = true, padOk = true, touchOk = true;
  for (const l of lines) {
    keysOk &&= l.line.startsWith('ENTER - ') && (l.line.endsWith(`DESCEND TO ${l.name}`) || l.line.endsWith(`LAND AT ${l.name}`));
    // By pad only ENTER becomes the use button's picture: the planet's or city's name comes through whole.
    padOk &&= padText(l.line, 'flight') === l.line.replace('ENTER', use);
    touchOk &&= touchLine(l.line) === l.line.slice(8) && (l.button === 'DESCEND' ? touchLine(l.line).startsWith('DESCEND TO ') : l.button === 'LAND' && touchLine(l.line).startsWith('LAND AT '));
  }
  check(keysOk, `keys: "ENTER - DESCEND TO <PLANET>" over a planet, "ENTER - LAND AT <CITY>" at a city (${lines.length} lines)`);
  check(padOk, `pad: the use button's glyph in place of ENTER, names untouched (e.g. ${JSON.stringify(padText(lines[0].line, 'flight'))})`);
  check(touchOk, 'touch: the line without the key, the context button DESCEND or LAND');
  check(padText('SLOW DOWN TO DESCEND', 'flight') === 'SLOW DOWN TO DESCEND', 'the slow-down line names no key, on any device');
  const orbit = landPrompt(fake({ dockPrompt: { def: { name: 'HOARFROST' }, planet: {}, city: null } as unknown as Station }), fake({}))!;
  check(orbit.line === 'ENTER - LAND ON HOARFROST' && orbit.button === 'LAND' && padText(orbit.line, 'flight') === `${use} - LAND ON HOARFROST`, 'landing from orbit reads LAND ON (a port with no surface, or a guest\'s)');
}

// ---- 7. the story's hive beat: warp to LUMEN SHARD, go down -----------------------------------------------
console.log('\nThe story\'s hive beat:');
{
  const w = new World(models, stacks);
  w.npcSpecials = false;
  const s = w.story, me = w.host, p = me.ship;
  const talk = (pick = ''): void => {
    for (let i = 0; i < 100 && s.talking && !s.choosing; i++) s.advance();
    if (s.choosing) w.chooseReply(Math.max(0, s.choices.findIndex((c) => c.text.startsWith(pick))));
    for (let i = 0; i < 100 && s.talking && !s.choosing; i++) s.advance();
    if (s.choosing && s.waiting) { w.chooseReply(Math.max(0, s.choices.findIndex((c) => c.text === 'READY.'))); for (let i = 0; i < 100 && s.talking; i++) s.advance(); }
    tick(w, 0.1);
    s.skipInterlude();
  };
  s.resume({ id: 'hive_call', flags: ['warm', 'ship_shuttle'], timer: -1, log: [], complete: false, ending: '' });
  talk("I'LL GO DOWN");
  talk();
  check(s.id === 'hive_descent', `the beat: ${s.current?.objective}`);
  w.loadSector(2, false);
  if (me.docked || me.berthed) w.undock(me);
  quiet(w);
  me.fuel = me.fuelMax;
  me.warpCool = 0;
  const pl = w.sector.planets.find((q) => q.name === 'LUMEN SHARD')!, k = surfaceIndexOf(2, pl.name);
  atGate(w, p);
  tick(w, 0.2);
  const t = w.warpTargets(me)[0];
  check(t?.label === 'OBJECTIVE: LUMEN SHARD' && Math.abs(t.stop - pl.r * 0.6) < 1, `the objective on the nav list: ${t?.label}, stopping over the disc`);
  if (t && warpIn(w, me, t)) {
    if (s.talking) talk();
    const at = where(w, me, pl), what = enter(w, me);
    tick(w, 12, () => w.descent.phase === 0 && w.surface !== null);
    quiet(w);
    tick(w, 0.5);
    check(what === 'descend' && w.sectorIndex === k && w.ships.some((q) => q.alive && q.tag === 'brood'), `warped in (${at}), Enter takes the party down to LUMEN SHARD, and the broodmother rises over the hive`);
  } else check(false, `warp to LUMEN SHARD (${t ? w.warpBlock(me, t) : 'no entry'})`);
  check(surfaceDefOf(k)?.hive !== null, 'LUMEN SHARD is the hive world');
}

if (failures) { console.error(`\n${failures} FAILED`); process.exit(1); }
console.log('\nplanetfix OK');
