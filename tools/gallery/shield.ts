/**
 * Gallery: shields shown where they are hit (src/render/shieldFx.ts). A fighter, a freighter and a cruiser,
 * each hit at full shield, at low shield and by the hit that breaks it, in ISO, TOP and THIRD at the game's
 * size, framed by the game's own camera rig; then your own ship hit from the seat, in a fighter's cockpit
 * and a cruiser's bridge (hit ahead, and hit from the side). Each still is a moment after the hit, the
 * ripple part way out. Also times the shells against the same frame without them.
 *
 *   npx rolldown tools/gallery/shield.ts --file .gallery/gshield.mjs --platform node && node .gallery/gshield.mjs
 *
 * Writes gallery/shield/*.png (3x) and a manifest.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { saveManifest, savePng, type Shot } from './common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { Backdrop } from '../../src/render/backdrop';
import { StackRenderer } from '../../src/render/stack';
import { outlinePass } from '../../src/render/post';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { World, type Pilot, type Ship } from '../../src/game/world';
import { CameraRig, VIEW_FIRST, VIEW_ISO, VIEW_THIRD, VIEW_TOP } from '../../src/game/cameraRig';
import { C_CRUISER, C_FIGHTER, C_FREIGHTER } from '../../src/game/races';
import { SECTORS } from '../../src/world/sector';
import { SeatView, type SeatAim } from '../../src/game/seat';
import { drawCockpit, type CockpitView } from '../../src/ui/cockpit';
import { drawGlassRipple, drawShields, shieldStats } from '../../src/render/shieldFx';

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
for (const f of readdirSync('public/models')) if (f.endsWith('.json') && !f.endsWith('.parts.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));

const W = 480, H = 270, SET = 'shield';
const fb = new FrameBuffer();
fb.resize(W, H);
const cam = new Camera();
const stacks = new StackRenderer(fb, cam);
const world = new World(buildModels(), stacks);
world.loadSector(0, false);
for (const s of world.ships) if (!s.pilot) s.alive = false;
const def = SECTORS[0];
const sky = new Backdrop(def.sky.seed, def.sun, def.sky.hues);
stacks.setSun(def.sun.travel[0], def.sun.travel[1], def.sun.travel[2]);
stacks.light = def.sun.light;
const damage = (s: Ship, dmg: number, x: number, y: number, z: number): void =>
  (world as unknown as { damage(s: Ship, d: number, x: number, y: number, z: number, a: Ship | null): void }).damage(s, dmg, x, y, z, null);

const shots: Shot[] = [];
const helm = { crewOf: null, battery: 0 } as unknown as Pilot;

function fresh(cls: number): Ship {
  const s = world.makeShip(3, cls, 1);
  s.x = 4000; s.y = 4000; s.z = 0; s.heading = 0.35; s.vx = s.vy = 0;
  Object.assign(s.inst, { x: s.x, y: s.y, z: 0, yaw: s.heading, roll: 0, pitch: 0, flash: 0 });
  s.alive = true;
  return s;
}

/** Hit her `ahead` (bow) or from starboard, with this share of her shield up; then let the effect run `after` seconds. */
function strike(s: Ship, share: number, side: number, after: number, broke = false): void {
  world.shields.clear();
  (world.particles as unknown as { n: number }).n = 0;
  s.shieldMax = Math.max(60, s.shieldMax);
  s.hull = s.hullMax;
  s.shield = broke ? s.shieldMax * 0.04 : s.shieldMax * share;
  s.inst.flash = 0;
  const fx = Math.sin(s.heading), fy = Math.cos(s.heading), rx = Math.cos(s.heading), ry = -Math.sin(s.heading);
  const along = side ? 0.15 : 0.45, across = side * 0.5;
  const x = s.x + fx * s.length * along + rx * s.beam * across, y = s.y + fy * s.length * along + ry * s.beam * across;
  // Light enough to leave the share where it was (or, for the breaking hit, plenty).
  damage(s, broke ? s.shieldMax : 0.01, x, y, s.z + 2);
  if (!broke) s.shield = s.shieldMax * share;
  for (let t = 0; t < after; t += 1 / 120) world.particles.update(1 / 120, () => -1e9);
  world.time += after;
  s.inst.flash = Math.max(0, s.inst.flash - after * 4);
}

function frame(s: Ship, mode: number, seat: SeatView | null): void {
  fb.beginFrame();
  sky.begin(cam);
  if (mode !== VIEW_FIRST) stacks.draw(s.inst);
  else seat!.drawOwn(stacks, s);
  outlinePass(fb, cam);
  world.particles.draw(fb, cam);
  sky.drawSky(fb, cam);
  sky.drawStars(fb, cam, 1.5);
  drawShields(fb, cam, stacks, world.shields, world.time, undefined, mode === VIEW_FIRST ? s : null);
  if (mode !== VIEW_FIRST) return;
  drawGlassRipple(fb, cam, stacks, world.shields, s, world.time);
  const c = s.def;
  const view: CockpitView = {
    race: s.race, cls: s.cls, speed: 60, top: 100, hull: s.hull, hullMax: s.hullMax, shield: s.shield, shieldMax: s.shieldMax, boost: 0.7, time: 12.3,
    target: null, blips: [], range: 3000, map: null, turn: 0, thrust: 0, roll: 0,
  };
  void c;
  view.head = { x: seat!.hx / seat!.reach, y: seat!.hy / seat!.reach, z: seat!.hz / seat!.reach, fov: seat!.eye.fov, sun: stacks.lx * cam.rx + stacks.ly * cam.ry + stacks.lz * cam.rz, bow: false };
  drawCockpit(fb, view, 1);
}

/** Settle the camera on her in a view (and the seat, in first person). */
function settle(s: Ship, mode: number): SeatView | null {
  const rig = new CameraRig(s);
  rig.setMode(mode);
  const seat = mode === VIEW_FIRST ? new SeatView() : null;
  const aim: SeatAim = { x: 0, y: 0, valid: false, u: 0, v: 0 };
  for (let i = 0; i < 400 && (i < 90 || rig.blending); i++) {
    if (seat) { seat.update(1 / 60, s, helm, aim, stacks, []); rig.seat = seat.eye; } else rig.seat = null;
    cam.set(rig.update(1 / 60, s, H));
    cam.update(W, H);
  }
  return seat;
}

const VIEWS: [number, string][] = [[VIEW_ISO, 'iso'], [VIEW_TOP, 'top'], [VIEW_THIRD, 'third']];
const HULLS: [number, string][] = [[C_FIGHTER, 'fighter'], [C_FREIGHTER, 'freighter'], [C_CRUISER, 'cruiser']];
const CASES: { name: string; what: string; share: number; broke: boolean; after: number }[] = [
  { name: 'full', what: 'hit at full shield: a bright blue shell, a ripple running out from the hit', share: 1, broke: false, after: 0.07 },
  { name: 'low', what: 'hit with the shield nearly gone: the shell thinner and flickering', share: 0.12, broke: false, after: 0.07 },
  { name: 'break', what: 'the hit that breaks the shield: the shell flares and falls apart, blue shards fly', share: 0, broke: true, after: 0.09 },
];
let timeWith = 0, timeWithout = 0;
for (const [cls, hull] of HULLS) {
  for (const [mode, view] of VIEWS) {
    const s = fresh(cls);
    for (const k of CASES) {
      const seat = settle(s, mode);
      strike(s, k.share, 1, k.after, k.broke);
      frame(s, mode, seat);
      const name = `${hull}_${k.name}_${view}`;
      savePng(SET, name, fb.color, W, H, 3);
      shots.push({ name, what: `${hull}, ${view.toUpperCase()}: ${k.what}`, tags: { hull, view, case: k.name } });
      console.log(`${name}: ${shieldStats.shells} shell(s), ${shieldStats.pixels} px shaded`);
      // Time the shells' share of the frame.
      for (let i = 0; i < 20; i++) {
        let t = performance.now(); drawShields(fb, cam, stacks, world.shields, world.time); timeWith += performance.now() - t;
        t = performance.now(); timeWithout += performance.now() - t;
      }
    }
    s.alive = false;
  }
}

// First person: your own ship hit, from the seat.
const SEATS: [number, string, string][] = [[C_FIGHTER, 'cockpit', 'helios_fighter'], [C_CRUISER, 'bridge', 'helios_cruiser']];
for (const [cls, name] of SEATS) {
  for (const [side, how] of [[0, 'ahead'], [1, 'starboard'], [-1, 'port']] as [number, string][]) {
    const s = world.makeShip(0, cls, 0);
    s.x = 4000; s.y = 4000; s.heading = 0.35;
    Object.assign(s.inst, { x: s.x, y: s.y, z: 0, yaw: s.heading, roll: 0, pitch: 0, flash: 0 });
    s.alive = true;
    const seat = settle(s, VIEW_FIRST);
    strike(s, 1, side, 0.06);
    frame(s, VIEW_FIRST, seat);
    const file = `seat_${name}_${how}`;
    savePng(SET, file, fb.color, W, H, 3);
    shots.push({ name: file, what: `first person, ${name}: own ship hit with shields up (${how}): a blue ripple across the glass from that side and the shell over the bow`, tags: { view: 'first', seat: name, side: how } });
    console.log(`${file}: ${shieldStats.shells} shell(s), ${shieldStats.pixels} px shaded`);
  }
}
// A busy fight: forty hulls on screen, every one hit four times at once (every shell full of ripples), the
// whole frame timed with and without the shells, alternating so warm-up favours neither.
{
  world.shields.clear();
  (world.particles as unknown as { n: number }).n = 0;
  const fleet: Ship[] = [];
  const classes = [C_FIGHTER, C_FIGHTER, C_FIGHTER, C_FREIGHTER, C_CRUISER];
  for (let i = 0; i < 40; i++) {
    const s = world.makeShip(i % 4, classes[i % classes.length], 1);
    s.x = 4000 + ((i * 97) % 900) - 450; s.y = 4000 + ((i * 61) % 520) - 260; s.heading = i * 0.7;
    Object.assign(s.inst, { x: s.x, y: s.y, z: 0, yaw: s.heading, roll: 0, pitch: 0, flash: 0 });
    s.alive = true;
    fleet.push(s);
  }
  cam.set({ tx: 4000, ty: 4000, tz: 0, yaw: 0.78, pitch: 0.52, fov: 0, zoom: 0.32 });
  cam.update(W, H);
  const hitAll = (): void => {
    for (const s of fleet) {
      s.shieldMax = s.shield = 1000;
      for (let k = 0; k < 4; k++) damage(s, 0.01, s.x + Math.sin(k * 1.7) * s.length * 0.4, s.y + Math.cos(k * 1.7) * s.length * 0.4, 2);
    }
  };
  const busy = (shells: boolean): number => {
    const t = performance.now();
    fb.beginFrame();
    sky.begin(cam);
    for (const s of fleet) if (stacks.visible(s.inst)) stacks.draw(s.inst);
    outlinePass(fb, cam);
    sky.drawSky(fb, cam);
    if (shells) drawShields(fb, cam, stacks, world.shields, world.time);
    return performance.now() - t;
  };
  let a = 0, b = 0, px = 0, n = 0;
  for (let i = 0; i < 160; i++) {
    hitAll();
    world.time += 0.05;
    const x = busy(false), y = busy(true);
    if (i >= 40) { a += x; b += y; px += shieldStats.pixels; n++; }
  }
  savePng(SET, 'busy_fight', fb.color, W, H, 3);
  shots.push({ name: 'busy_fight', what: 'forty hulls, every shield hit four times at once: the cost stays capped', tags: { view: 'iso', case: 'busy' } });
  console.log(`busy fight (40 hulls, ${world.shields.shells.size} shells live): frame ${(a / n).toFixed(2)} ms without shells, ${(b / n).toFixed(2)} ms with (${(px / n).toFixed(0)} px shaded, ${shieldStats.shells} shells drawn)`);
}
saveManifest(SET, shots);
console.log(`shells drawn: ${(timeWith / (HULLS.length * VIEWS.length * CASES.length * 20)).toFixed(3)} ms a frame on average (empty: ${(timeWithout / 1e3).toFixed(4)})`);
console.log(`${shots.length} stills in gallery/${SET}`);
