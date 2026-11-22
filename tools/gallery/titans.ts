/**
 * Gallery: the rare giants (src/game/titans.ts) as the game flies them: a pirate titan (a dreadnought
 * hull drawn far larger) with her escorts and fighter wing, a lawful carrier titan, the massive
 * derelicts adrift and shedding plating, and a pilot's carrier with her fighter wing launched at a
 * raider. Each is a real World stepped for a few seconds, then drawn from the game's camera rig.
 * `npm run gallery:titans` writes gallery/titans/.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { saveManifest, savePng, type Shot } from './common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { Backdrop } from '../../src/render/backdrop';
import { SunFx } from '../../src/render/sun';
import { StackRenderer, type StackInstance } from '../../src/render/stack';
import { drawBeam } from '../../src/render/particles';
import { outlinePass } from '../../src/render/post';
import { addVoxelFile } from '../../src/game/shipModels';
import { addPartsFile } from '../../src/game/stationParts';
import { buildModels } from '../../src/game/models';
import { ROLE_PIRATE, World, type Controls, type Pilot, type Ship } from '../../src/game/world';
import { CameraRig, VIEW_ISO, VIEW_THIRD, type Followed } from '../../src/game/cameraRig';
import { C_CARRIER, C_CRUISER, C_DREADNOUGHT, C_FIGHTER } from '../../src/game/races';
import { MASSIVE_WRECKS } from '../../src/game/titans';
import { SECTORS } from '../../src/world/sector';
import { SectorMap } from '../../src/ui/map';
import { beginUi } from '../../src/ui/menus';

for (const f of readdirSync('public/models')) {
  if (!f.endsWith('.json') || f.endsWith('.parts.json')) continue;
  addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));
}
for (const f of readdirSync('public/models')) if (f.endsWith('.parts.json')) try { addPartsFile(readFileSync(`public/models/${f}`, 'utf8')); } catch { /* no moving parts */ }

const W = 480, H = 270;
const fb = new FrameBuffer();
fb.resize(W, H);
const cam = new Camera();
const stacks = new StackRenderer(fb, cam);
const models = buildModels();
const IDLE: Controls = { steer: 0, thrust: 0, boost: false, fire: false, missile: false, aimX: 0, aimY: 0, aimValid: false };
type Hidden = { setPilotShip(pilot: Pilot, race: number, cls: number): void; raidTimer: number; distressTimer: number; trafficTimer: number };
const hid = (w: World): Hidden => w as unknown as Hidden;

function world(sector: number): World {
  const w = new World(models, stacks);
  w.npcSpecials = false;
  w.loadSector(sector, false);
  hid(w).raidTimer = hid(w).distressTimer = hid(w).trafficTimer = 1e9;
  for (const s of w.ships) if (!s.pilot) s.alive = false;
  for (const st of w.stations) st.patrolTimer = 1e9;
  return w;
}
function put(s: Ship, x: number, y: number, heading: number): void {
  s.x = x; s.y = y; s.heading = heading; s.vx = s.vy = 0;
  s.inst.x = x; s.inst.y = y; s.inst.yaw = heading;
}
/** Step a world, the host's ship kept whole (it is the camera's anchor, not the subject). */
function run(w: World, seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 30); i++) { w.control(w.host, IDLE); w.update(1 / 30); w.host.ship.hull = w.host.ship.hullMax; }
}

/** Draw a world from the camera rig following a point (`length` frames the rig as for a hull that long). */
function frame(w: World, at: { x: number; y: number; heading: number }, length: number, mode: number, zoom: number): void {
  const def = SECTORS[w.sectorIndex];
  const sky = new Backdrop(def.sky.seed, def.sun, def.sky.hues), sun = new SunFx(0, sky);
  stacks.setSun(def.sun.travel[0], def.sun.travel[1], def.sun.travel[2]);
  stacks.light = def.sun.light;
  const pilot: Followed = { x: at.x, y: at.y, z: 0, vx: 0, vy: 0, heading: at.heading, length };
  const rig = new CameraRig(pilot);
  rig.setMode(mode);
  rig.zoomTarget = zoom;
  for (let i = 0; i < 240; i++) cam.set(rig.update(1 / 60, pilot, H));
  cam.update(W, H);
  fb.beginFrame();
  sky.begin(cam);
  const all: StackInstance[] = [];
  for (const s of w.ships) if (s.alive) { all.push(s.inst); for (const m of s.mounts) if (m.inst) all.push(m.inst); }
  for (const s of w.wrecks) { all.push(s.inst); for (const m of s.mounts) if (m.inst) all.push(m.inst); }
  for (const st of w.stations) if (!st.hidden) all.push(st.inst);
  for (const r of w.rocks) all.push(r.inst);
  stacks.time = w.time;
  for (const inst of all) if (stacks.visible(inst)) stacks.draw(inst);
  outlinePass(fb, cam);
  w.particles.draw(fb, cam);
  for (const b of w.bolts) if (!b.missile) drawBeam(fb, cam, b.x, b.y, b.z, b.x - b.vx * 0.03, b.y - b.vy * 0.03, b.z - b.vz * 0.03, b.core, b.glow, b.thick);
  sky.drawSky(fb, cam);
  sky.drawStars(fb, cam, 1.5);
  sun.drawBody(fb, cam, 1.5);
  sun.drawGlare(fb, cam, 1.5);
}

const shots: Shot[] = [];
const shot = (name: string, what: string, tags: Record<string, string | number>): void => {
  savePng('titans', name, fb.color, W, H, 2);
  shots.push({ name, what, tags });
  console.log(`  ${name}`);
};

// ---- a pirate titan, her escorts and her wing, against a stock dreadnought for scale ------------------------------

{
  const w = world(4);
  const t = w.spawnTitan(false, C_DREADNOUGHT);
  const me = w.host;
  hid(w).setPilotShip(me, t.race, C_CRUISER);
  put(me.ship, t.x - t.half - 1300, t.y - 900, 0.6);
  me.ship.shieldMax = me.ship.shield = 1e6;
  // A stock dreadnought of her own people alongside, to show how far she outsizes her class.
  const stock = w.makeShip(t.race, C_DREADNOUGHT, ROLE_PIRATE);
  w.ships.push(stock);
  put(stock, t.x + t.half + 900, t.y + 300, t.heading);
  stock.mother = t;
  run(w, 14);
  frame(w, { x: t.x, y: t.y, heading: t.heading }, t.length * 0.55, VIEW_ISO, 0.55);
  shot('titan_iso', `${t.label}: a dreadnought hull at ${t.grown}x with ${t.mounts.length} guns, escorts and her fighter wing out; a stock dreadnought beside her for scale`, { kind: 'titan' });
  frame(w, { x: me.ship.x, y: me.ship.y, heading: Math.atan2(t.x - me.ship.x, t.y - me.ship.y) }, 250, VIEW_THIRD, 0.8);
  shot('titan_chase', 'the same titan from a cruiser\'s chase camera, her escorts and wing between', { kind: 'titan' });
}

// ---- a lawful carrier titan -----------------------------------------------------------------------------

{
  const w = world(0);
  const t = w.spawnTitan(true, C_CARRIER);
  run(w, 4);
  frame(w, { x: t.x, y: t.y, heading: t.heading }, t.length * 0.6, VIEW_ISO, 0.6);
  shot('titan_carrier', `${t.label}: a lawful carrier titan (${t.grown}x) and her escorts on patrol`, { kind: 'titan' });
}

// ---- the massive derelicts -------------------------------------------------------------------------------

for (const mw of MASSIVE_WRECKS) {
  const w = world(mw.sector);
  const s = w.wrecks.find((o) => o.massive)!;
  put(w.host.ship, s.x + s.half + 600, s.y, 0);
  // Long enough for her shed plating to drift out around her.
  run(w, 12);
  frame(w, { x: s.x, y: s.y, heading: 0.4 }, s.length * 0.4, VIEW_ISO, 0.75);
  shot(`derelict_${mw.name.toLowerCase().replace(/ /g, '_')}`, `${s.label}: a massive derelict (${mw.grow}x ${s.def.name.toLowerCase()}), lights out, slowly turning, shedding plating`, { kind: 'derelict' });
  // Coming alongside: a fighter just off her flank, flying along her keel.
  const side = s.heading + Math.PI / 2, off = s.rad + 260;
  frame(w, { x: s.x + Math.sin(side) * off - Math.sin(s.heading) * s.half * 0.8, y: s.y + Math.cos(side) * off - Math.cos(s.heading) * s.half * 0.8, heading: s.heading }, 60, VIEW_THIRD, 0.8);
  shot(`derelict_${mw.name.toLowerCase().replace(/ /g, '_')}_chase`, `${s.label} from a fighter coming alongside`, { kind: 'derelict' });
}

// ---- a pilot's carrier launches her fighter wing at a raider --------------------------------------------------

{
  const w = world(2);
  const me = w.host;
  hid(w).setPilotShip(me, 8, C_CARRIER);
  const c = me.ship;
  put(c, 8000, 8000, 0.3);
  const foe = w.makeShip(3, C_CRUISER, ROLE_PIRATE);
  w.ships.push(foe);
  put(foe, c.x + Math.sin(0.3) * 1500, c.y + Math.cos(0.3) * 1500, 0.3 + Math.PI);
  foe.hull = foe.hullMax = 1e6;
  me.selected = foe;
  run(w, 0.5);
  w.launchWing(me);
  run(w, 1.2);
  frame(w, { x: c.x, y: c.y, heading: c.heading }, c.length * 0.8, VIEW_ISO, 0.7);
  shot('wing_launch', 'a pilot\'s carrier, her six-fighter wing just out of the bay', { kind: 'wing' });
  run(w, 5);
  const mid = { x: (c.x + foe.x) / 2, y: (c.y + foe.y) / 2, heading: c.heading };
  frame(w, mid, 900, VIEW_ISO, 0.7);
  shot('wing_attack', 'the wing a few seconds later, gone in after the raider she selected', { kind: 'wing' });
  const n = w.ships.filter((o) => o.alive && o.wing).length;
  if (n === 0 || n > 6 || w.ships.some((o) => o.alive && o.wing && o.cls !== C_FIGHTER)) throw new Error(`unexpected wing: ${n}`);
}

// ---- the sector map: the titan's blinking crown, and a massive derelict once found -------------------------------

{
  const w = world(4);
  const t = w.spawnTitan(false, C_DREADNOUGHT);
  const s = w.wrecks.find((o) => o.massive)!;
  (w as unknown as { wreckFound: Set<string> }).wreckFound.add(s.wreckKey);
  w.local.warp.menu = true;
  const mfb = new FrameBuffer();
  mfb.resize(640, 360);
  const map = new SectorMap();
  mfb.beginFrame();
  beginUi({ x: -100, y: -100, click: false });
  map.draw(mfb, w, 1);
  savePng('titans', 'map', mfb.color, 640, 360, 2);
  shots.push({ name: 'map', what: `THE MAW's chart with ${t.label} marked (a crown) and the ${s.label} found`, tags: { kind: 'map' } });
  console.log('  map');
}

saveManifest('titans', shots);
console.log(`${shots.length} shots in gallery/titans/`);
