/**
 * The world review's checks (docs/review-world.md): each bug found in the world's rules has one here,
 * written to fail before its fix.
 *
 *   npx rolldown tools/review/world.ts --file .gallery/rv-world.mjs --platform node && node .gallery/rv-world.mjs
 */
import { readdirSync, readFileSync } from 'node:fs';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { World, type Controls, type Pilot, type Ship } from '../../src/game/world';
import { cleanPilot } from '../../src/game/keep';
import { FIN_GOLD } from '../../src/render/metal';
import { BEAT } from '../../src/game/story';
import { SECTORS } from '../../src/world/sector';
import { sectorName, surfaceIndexOf } from '../../src/world/surface';

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));

let failures = 0;
const check = (ok: boolean, msg: string): void => { if (!ok) { failures++; console.error(`FAIL: ${msg}`); } else console.log(`  ok  ${msg}`); };

const fb = new FrameBuffer();
fb.resize(320, 180);
const models = buildModels();
const stacks = new StackRenderer(fb, new Camera());
type Hidden = { raidTimer: number; distressTimer: number; kill(s: Ship, by: Ship | null): void };
const hid = (w: World): Hidden => w as unknown as Hidden;
const IDLE: Controls = { steer: 0, thrust: 0, boost: false, fire: false, missile: false, aimX: 0, aimY: 0, aimValid: false };
function quiet(w: World): void {
  hid(w).raidTimer = 1e9;
  hid(w).distressTimer = 1e9;
  for (const s of w.ships) if (s.role >= 3 && !s.pilot) s.alive = false;
}
function run(w: World, n: number, c: (p: Pilot) => Partial<Controls> = () => ({})): void {
  for (let i = 0; i < n; i++) {
    for (const p of w.pilots) if (!p.auto) w.control(p, { ...IDLE, ...c(p) });
    w.update(1 / 60);
  }
}

// ---- 1. The boost is not left burning while the autopilot or the port has the ship ----------------
{
  console.log('boost while berthed');
  const w = new World(models, stacks);
  w.story.off();
  quiet(w);
  const pilot = w.host, p = pilot.ship;
  // Boosting along, then docked with the key still held (the port's own controls take over).
  run(w, 90, () => ({ thrust: 1, boost: true }));
  check(p.boosting, 'the boost lights with the key held');
  const st = w.stations[0];
  w.dock(pilot, st);
  run(w, 240, () => ({ thrust: 1, boost: true }));
  check(!p.boosting, 'docked, the boost is out (the key held or not)');
  check(p.boost >= p.boostMax - 1e-6, `the meter stays full in port (${p.boost.toFixed(2)} of ${p.boostMax})`);
}

// ---- 2. A guest's kept pilot keeps the paint they paid for and the hull share they flew with ------
{
  console.log('a kept pilot, cleaned');
  const w = new World(models, stacks);
  w.story.off();
  const pilot = w.host;
  w.paintShip(pilot.ship, FIN_GOLD);
  pilot.ship.hull = pilot.ship.hullMax * 0.5;
  pilot.razzLook = 'f';
  pilot.razzTone = 2;
  const saved = w.pilotState(pilot);
  const clean = cleanPilot(JSON.parse(JSON.stringify(saved)));
  check(clean?.paint === FIN_GOLD, 'the paint shop\'s GOLD is kept');
  check(clean?.hullMax === saved.hullMax, 'what the hull was out of is kept');
  check(clean?.razzLook === 'f' && clean?.razzTone === 2, 'Razz\'s look and skin tone are kept');
  const b = new World(models, stacks, { multiplayer: true });
  const q = b.loadPilot({ ...clean!, name: 'FRIEND', dockedAt: 0 });
  check(q.ship.finish === FIN_GOLD, 'and the friend flies in gold');
  check(Math.abs(q.ship.hull - q.ship.hullMax * 0.5) <= 1, `at the hull they left with (${Math.round(q.ship.hull)} of ${q.ship.hullMax})`);
  // Junk is refused, not carried.
  const junk = cleanPilot({ ...saved, paint: 7, hullMax: -3, razzLook: 'x', razzTone: 1e9 });
  check(junk !== null && junk.paint === undefined && junk.hullMax === undefined && junk.razzLook === undefined && junk.razzTone === undefined, 'a paint, hull, look or tone out of range is dropped');
}

// ---- 3. On a planet's surface the story's marker never points at the dead gate outside its bounds --
{
  console.log('the objective from a surface');
  const w = new World(models, stacks);
  quiet(w);
  const id = (Object.keys(BEAT) as string[]).find((k) => BEAT[k].trigger === 'station')!;
  w.story.resume({ id, flags: [], timer: -1, log: [], complete: false, ending: '' });
  const k = surfaceIndexOf(0, SECTORS[0].planets.find((pl) => surfaceIndexOf(0, pl.name) >= 0)!.name);
  w.loadSector(k, false);
  const o = w.objectivePos();
  check(o === null || (o.x >= 0 && o.y >= 0 && o.x <= w.span && o.y <= w.span), `a station beat's marker from ${sectorName(k)} is not off the map (${o ? `${Math.round(o.x)},${Math.round(o.y)} ${o.label}` : 'none'})`);
}

// ---- 4. Shot down mid-stunt: the stunt is not flown on by the new ship ------------------------------
{
  console.log('a maneuver cut short by death');
  const w = new World(models, stacks);
  w.story.off();
  quiet(w);
  const pilot = w.host, p = pilot.ship;
  run(w, 120, () => ({ thrust: 1 }));
  const fast = p.speed;
  check(w.startManeuver(pilot, 'flip', 1), 'a half loop starts');
  run(w, 3);
  hid(w).kill(p, null);
  check(!p.alive, 'she is shot down in it');
  run(w, 60 * 4);
  check(p.alive, 'the pilot is back in a sound ship');
  check(pilot.maneuver === null, 'with no stunt in progress');
  check(p.speed < Math.min(60, fast * 0.5), `sitting still where she was recovered (${Math.round(p.speed)} u/s; ${Math.round(fast)} before)`);
}

if (failures) { console.error(`${failures} check(s) failed.`); process.exit(1); }
console.log('OK: the world review\'s checks pass.');
