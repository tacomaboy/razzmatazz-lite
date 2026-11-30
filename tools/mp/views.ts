/**
 * Test: the first-person seats (docs/views-3d.md). `npm run test:views`.
 *
 * - On every hull of every race the helm's eye has nothing of its own ship above the horizon ahead, and
 *   has some of it under the horizon; drawing it leaves the renderer's
 *   near-field settings as it found them, so the other views are untouched.
 * - The interior in real 3D with the head at rest is the painted interior, to the pixel; with the head
 *   moved the frame and the dash project from the new eye. The dash sides catch the sun.
 * - A gunner sits in a turret of their own battery: the view stays inside the mount's arc however far
 *   the aim is taken, holds still while the aim is near its middle, and a shot from the muzzle kicks
 *   the barrels. The helm of the same ship stays at the helm.
 */
import { readFileSync } from 'node:fs';
import '../gallery/common';
import { run as runSeat, seatFb } from '../gallery/seats';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera, NEAR_DIST } from '../../src/render/camera';
import { MeshRaster } from '../../src/render/mesh';
import { Cockpit3d, HAND_ID } from '../../src/game/cockpit3d';
import { cockpitDesign, cockpitSeats } from '../../src/game/cockpits';
import { heliosFighter } from '../../src/game/cockpits/helios';
import { heliosDestroyer } from '../../src/game/cockpits/heliosBridge';
import { CABIN_ID } from '../../src/render/mesh';
import { ShieldFx } from '../../src/render/shieldFx';
import { hex, mix, SHADE_LEVELS } from '../../src/render/color';
import { StackCanvas, StackModel, StackRenderer, makeInstance } from '../../src/render/stack';
import { addVoxelFile, voxelModelTinted, voxelSource } from '../../src/game/shipModels';
import { B_PORT, B_STARBOARD, Ship, World, gunnerOf, mountReload, type Bolt, type Mount, type Pilot } from '../../src/game/world';
import { buildModels } from '../../src/game/models';
import { CameraRig, VIEW_FIRST, VIEW_ISO, VIEW_THIRD, VIEW_TOP } from '../../src/game/cameraRig';
import { C_DESTROYER, R_HELIOS, C_FIGHTER, C_FREIGHTER, C_TRANSPORT, CLASSES, RACES } from '../../src/game/races';
import { SeatView, type SeatAim } from '../../src/game/seat';
import { projectPoint } from '../../src/render/particles';
import { NebulaGas } from '../../src/render/nebula';
import { NEB_RES, NEB_W, Sector } from '../../src/world/sector';
import { sectorDef } from '../../src/world/surface';
import { drawCockpit, drawTurretSight, turretSightStatus, type CockpitView } from '../../src/ui/cockpit';
import { deckPlan } from '../../src/ui/cockpit/design';
import { glyphBits } from '../../src/ui/font';
import { dash, resetDash } from '../../src/ui/cockpit/pages';
import { resetFx } from '../../src/ui/cockpit/fx';
import { RAZZ } from '../../src/ui/scenes/razz';
import { BPM } from '../../src/audio/music';
import { W_CANNON, W_MISSILE, W_PLASMA } from '../../src/game/weapons';

let failed = 0;
function check(ok: boolean, what: string): void {
  if (process.env.VERBOSE) console.log(`${ok ? 'ok  ' : 'FAIL'}: ${what}`);
  if (ok) return;
  failed++;
  console.log(`FAIL: ${what}`);
}

const W = 320, H = 180;
const fb = new FrameBuffer();
fb.resize(W, H);
const cam = new Camera();
const stacks = new StackRenderer(fb, cam);
stacks.setSun(0.4, 0.5, -0.7);
const noAim: SeatAim = { x: 0, y: 0, valid: false, u: 0, v: 0 };
const helm = { crewOf: null, battery: 0 } as unknown as Pilot;

/** A ship at the origin heading north, her turrets seated on her as the world's step seats them. */
function ship(race: number, cls: number): Ship {
  const id = `${RACES[race].key}_${CLASSES[cls].key}`;
  addVoxelFile(readFileSync(`public/models/${id}.json`, 'utf8'));
  const s = new Ship(race, cls, 1, voxelModelTinted(id, RACES[race].color)!, 1);
  const t = { x: 0, y: 0, z: 0 };
  for (const m of s.mounts) {
    if (!m.inst) continue;
    stacks.localToWorld(s.inst, m.lx, m.ly, m.lz, t);
    Object.assign(m.inst, { x: t.x, y: t.y, z: t.z, yaw: m.yaw });
  }
  return s;
}

/** Look from a seat, settled. */
function look(seat: SeatView, s: Ship): void {
  const rig = new CameraRig(s);
  rig.setMode(VIEW_FIRST);
  rig.seat = seat.eye;
  for (let i = 0; i < 400; i++) cam.set(rig.update(1 / 30, s, H));
  cam.update(W, H);
}

// ---- every hull: the helm's view ahead is clear, and the renderer is left as it was ------------------

for (let race = 0; race < RACES.length; race++)
  for (let cls = 0; cls < CLASSES.length; cls++) {
    const s = ship(race, cls), name = `${RACES[race].key} ${CLASSES[cls].key}`;
    const seat = new SeatView();
    seat.update(1 / 60, s, helm, noAim, stacks, []);
    check(seat.kind === 'helm' && seat.mount === null, `${name}: a pilot who crews nothing sits at the helm`);
    const e = seat.eye;
    check([e.x, e.y, e.z, e.yaw, e.pitch].every(Number.isFinite), `${name}: the helm's eye is somewhere`);
    look(seat, s);
    check(Math.hypot(cam.eyeX - e.x, cam.eyeY - e.y, cam.eyeZ - e.z) < 0.01, `${name}: the first-person camera's eye is on the seat (off by ${Math.hypot(cam.eyeX - e.x, cam.eyeY - e.y, cam.eyeZ - e.z).toFixed(3)})`);
    fb.beginFrame();
    seat.drawOwn(stacks, s);
    check(stacks.near === NEAR_DIST && stacks.splatMax === 24 && !stacks.inside && stacks.skip === null, `${name}: drawing the seat's hull leaves the renderer's near field as it was`);
    // The horizon's row: the view is tipped down by the eye's pitch.
    const horizon = H / 2 - (H / 2 / Math.tan(e.fov / 2)) * Math.tan(e.pitch);
    let above = 0, below = 0;
    for (let y = 0; y < H; y++)
      for (let x = Math.round(W * 0.2); x < W * 0.8; x++) if (fb.depth[y * W + x] !== Infinity) { if (y < horizon - 1) above++; else below++; }
    check(above === 0, `${name}: ${above} pixels of her own hull stand above the horizon ahead of the helm`);
    check(below > 0, `${name}: none of her own hull shows under the horizon from the helm`);
    const strip = RACES[race].key === 'morvak' ? 0x42bdac : RACES[race].key === 'dreyne' ? 0x59c5cb : 0;
    if (cls === C_FREIGHTER && strip) {
      // The bow may still have this paint, but it must not form a bar across the windshield.
      const model = s.inst.model;
      const swatch = voxelSource(model)!.palette.indexOf(strip);
      const colors = new Set(model.shades.subarray(swatch * SHADE_LEVELS, (swatch + 1) * SHADE_LEVELS));
      let widest = 0;
      for (let y = Math.ceil(horizon); y < H * 0.65; y++) {
        let run = 0;
        for (let x = 0; x < W; x++) {
          run = fb.depth[y * W + x] !== Infinity && colors.has(fb.color[y * W + x]) ? run + 1 : 0;
          widest = Math.max(widest, run);
        }
      }
      check(widest < W * 0.25, `${name}: ${widest} pixels of the hull paint form a strip across the view`);
    }
  }

// ---- the interior: at rest it is the painted one, to the pixel --------------------------------------
const view = (race: number, cls: number, head?: CockpitView['head']): CockpitView => ({
  race, cls, speed: 60, top: 100, hull: 40, hullMax: 45, shield: 20, shieldMax: 25, boost: 0.7, time: 12.3,
  target: null, blips: [], range: 3000, map: null, turn: 0, thrust: 0, roll: 0, head,
});
const SKY = 0xff201008;
// The real nose must show through the window, above the consoles.
for (let race = 0; race < RACES.length; race++)
  for (const cls of [0, 1, 2, C_FREIGHTER]) {
    const s = ship(race, cls), seat = new SeatView();
    seat.update(1 / 60, s, helm, noAim, stacks, []);
    look(seat, s);
    fb.beginFrame();
    fb.color.fill(SKY);
    seat.drawOwn(stacks, s);
    const hull = fb.color.slice();
    drawCockpit(fb, view(race, cls, { x: 0, y: 0, z: 0, fov: seat.eye.fov, sun: 0, bow: false }), 1);
    const pixels = hull.reduce((n, c, i) => n + Number(c !== SKY && c === fb.color[i]), 0);
    check(pixels >= 20, `${RACES[race].key} ${CLASSES[cls].key}: only ${pixels} nose pixels are visible through the glass`);
  }

function interior(race: number, cls: number, head?: CockpitView['head'], speed = 60): Uint32Array {
  fb.beginFrame();
  fb.color.fill(SKY);
  drawCockpit(fb, { ...view(race, cls, head), speed }, 1);
  return fb.color.slice();
}

// A seated officer should have a visible head between the sill and the foreground furniture.
const heliosHair = mix(RAZZ.skin, hex(0x5a4a34), 0.45);
for (let cls = 4; cls <= 9; cls++) {
  const pixels = interior(0, cls);
  const { sill, stations } = deckPlan(0, cls, W, H);
  // (On a dreadnought's upper tier the officers sit at their stations, nearer down the deck.)
  for (const { x0, x1, y0 } of stations) {
    let head = 0;
    for (let y = sill; y < Math.max(sill + 15, y0 + 4); y++)
      for (let x = x0; x < x1; x++) if (pixels[y * W + x] === heliosHair) head++;
    check(head >= 8, `Helios ${CLASSES[cls].key}: the crew at station ${x0} are hidden`);
  }
}
for (let race = 0; race < RACES.length; race++)
  for (const cls of [0, 2, 3, 4, 5, 6, 9]) {
    const name = `${RACES[race].key} ${CLASSES[cls].key}`, fov = cls >= 5 ? 1.2566 : 1.3963;
    const painted = interior(race, cls);
    const rest = interior(race, cls, { x: 0, y: 0, z: 0, fov, sun: 0.5, bow: true });
    let diff = 0;
    for (let i = 0; i < painted.length; i++) if (painted[i] !== rest[i]) diff++;
    check(diff === 0, `${name}: the interior in 3D with the head at rest differs from the painted one in ${diff} pixels`);
    // Without the painted bow (the real one is under the glass) there is glass where it was, and the sill it
    // stood on has its edge there: nothing else changes.
    const bare = interior(race, cls, { x: 0, y: 0, z: 0, fov, sun: 0.5, bow: false });
    let other = 0;
    for (let i = 0; i < painted.length; i++) if (painted[i] !== bare[i] && bare[i] !== SKY) other++;
    check(other < W * 2, `${name}: leaving the painted bow out changed ${other} pixels that are not glass`);
    // The head to the right: the window frame and the nearer dash both move against the view.
    const lean = interior(race, cls, { x: 0.1, y: 0, z: 0, fov, sun: 0.5, bow: true });
    let moved = 0, dash = 0;
    for (let i = 0; i < painted.length; i++) if (painted[i] !== lean[i]) { moved++; if (i >= W * Math.round(H * 0.8)) dash++; }
    check(moved > 200, `${name}: with the head moved the window frame did not (${moved} pixels changed)`);
    check(dash > 200, `${name}: the dash did not move against the view (${dash} pixels changed)`);
    const dim = interior(race, cls, { x: 0.1, y: 0, z: 0, fov, sun: -0.5, bow: true });
    let sides = 0;
    for (let i = W * Math.round(H * 0.7); i < dim.length; i++) if (lean[i] !== dim[i]) sides++;
    check(sides > 0, `${name}: the dash sides did not catch the sun`);
  }

// The changing speed pixels follow their screen when the head translates without changing its distance.
// (A fighter's: the speed strip over the right screen, docs/dashboards.md; a bridge's: the helm station's speed tape.)
for (const [cls, ymin, ymax, xmin, xmax] of [[0, 0.69, 0.76, 0.72, 0.99], [6, 0.7, 0.78, 0.6, 0.82]]) {
  const head = { x: 0, y: 0, z: 0, fov: cls >= 5 ? 1.2566 : 1.3963, sun: 0.5, bow: false };
  function speedPixels(x: number): number[] {
    const stop = interior(0, cls, { ...head, x }, 0), moving = interior(0, cls, { ...head, x });
    const changes: number[] = [];
    for (let y = Math.round(H * ymin); y < H * ymax; y++)
      for (let px = Math.round(W * xmin); px < W * xmax; px++) {
        const i = y * W + px;
        if (stop[i] !== moving[i]) changes.push(i);
      }
    return changes;
  }
  const rest = speedPixels(0), restRects = dash.rects.slice(), lean = speedPixels(0.1), leanRects = dash.rects.slice();
  const shift = rest[0] - lean[0];
  check(rest.length > 10 && shift > 4 && shift < W / 8 && rest.length === lean.length && rest.every((i, k) => i - lean[k] === shift),
    `${CLASSES[cls].key}: the speed readout did not travel with its screen`);
  // The live dash's screens (docs/dashboards.md) ride their consoles too: where the mouse and a finger find them moves with them.
  // (A bridge's are on its side consoles, nearer than the station row: they move a little more.) A screen the lean would
  // take past the frame's edge is held 4 px inside it instead (ui/cockpit/live.ts SLIDE).
  const dl = restRects[0] - leanRects[0], dr = restRects[4] - leanRects[4];
  const heldL = leanRects[0] === 4, heldR = leanRects[4] + leanRects[6] === W - 4;
  check(restRects[2] > 0 && restRects[6] > 0 && (heldR || (dr >= shift - 1 && dr <= shift * 1.6 + 1)) && (heldL || heldR || Math.abs(dl - dr) <= 1),
    `${CLASSES[cls].key}: the screens' places (for clicks and taps) did not ride their consoles (${restRects[0] - leanRects[0]}, ${restRects[4] - leanRects[4]} against ${shift})`);
  // However far the head leans, either way, both screens stay inside the frame.
  for (const x of [-0.3, 0.3]) {
    interior(0, cls, { ...head, x });
    const r = dash.rects;
    check(r[0] >= 4 && r[4] >= 4 && r[0] + r[2] <= W - 4 && r[4] + r[6] <= W - 4, `${CLASSES[cls].key}: with the head leaning ${x} a screen left the frame (${r[0]}..${r[0] + r[2]}, ${r[4]}..${r[4] + r[6]})`);
  }
}

// ---- the gunner's turret ---------------------------------------------------------------------------
for (const [race, cls] of [[0, 4], [0, 6], [2, 6], [3, 9], [5, 7]] as const) {
  const s = ship(race, cls), name = `${RACES[race].key} ${CLASSES[cls].key}`;
  for (const battery of [B_PORT, B_STARBOARD]) {
    const me = { crewOf: s, battery } as unknown as Pilot;
    s.crew = [me];
    const m = SeatView.mountOf(s, me);
    check(m !== null && gunnerOf(s, m) === me, `${name}: the gunner of battery ${battery} has a turret of that battery`);
    check(SeatView.mountOf(s, helm) === null, `${name}: her helm is not put in a turret`);
    if (!m || !m.inst) continue;
    const seat = new SeatView(), bolts: Bolt[] = [];
    seat.update(1 / 60, s, me, noAim, stacks, bolts);
    check(seat.kind === 'turret' && seat.mount === m, `${name}: the gunner's first-person seat is their turret`);
    check(seat.eye.z > m.inst.z && Math.hypot(seat.eye.x - m.inst.x, seat.eye.y - m.inst.y) < 4 * m.inst.scale, `${name}: the gunner's eye is over their turret`);
    const rest = seat.eye.yaw;
    check(Math.abs(rest - m.hp.arc) < 1e-6, `${name}: the gunner starts looking along the mount's arc`);
    // An aim just off the middle of the view: the view holds still.
    const at = (off: number): SeatAim => ({ x: m.inst!.x + Math.sin(seat.eye.yaw + off) * 900, y: m.inst!.y + Math.cos(seat.eye.yaw + off) * 900, valid: true, u: 0, v: 0 });
    for (let i = 0; i < 60; i++) seat.update(1 / 60, s, me, at(0.04), stacks, bolts);
    check(Math.abs(seat.eye.yaw - rest) < 1e-6, `${name}: the view panned though the aim was near its middle`);
    // An aim held far to one side for five seconds: the view goes that way and stops at the arc's edge.
    for (const side of [1, -1]) {
      for (let i = 0; i < 300; i++) seat.update(1 / 60, s, me, at(side * 1.2), stacks, bolts);
      const off = seat.eye.yaw - m.hp.arc;
      check(Math.abs(off) <= m.hp.half + 1e-6, `${name}: the view left the mount's arc (${off.toFixed(2)} of ${m.hp.half.toFixed(2)})`);
      check(off * side > m.hp.half - 0.01, `${name}: the view did not reach the edge of the arc the aim was held past (${off.toFixed(2)} of ${m.hp.half.toFixed(2)})`);
    }
    // A shot of ours at the muzzle kicks the barrels; someone else's does not.
    const a = m.yaw, ts = m.inst.scale;
    const shot = (owner: Ship): Bolt => ({ x: m.inst!.x + Math.sin(a) * 6 * ts, y: m.inst!.y + Math.cos(a) * 6 * ts, z: m.inst!.z, vx: Math.sin(a) * 700, vy: Math.cos(a) * 700, vz: 0, life: 1, dmg: 1, pen: 0, thick: true, len: 0.02, owner, core: 0, glow: 0, missile: null, target: null } as unknown as Bolt);
    for (let i = 0; i < 60; i++) seat.update(1 / 60, s, me, noAim, stacks, bolts);
    bolts.push(shot(ship(race, 0)));
    seat.update(1 / 60, s, me, noAim, stacks, bolts);
    check(seat.recoil === 0, `${name}: another ship's shot kicked the gunner's barrels`);
    bolts.push(shot(s));
    seat.update(1 / 60, s, me, noAim, stacks, bolts);
    check(seat.recoil > 0.8, `${name}: the gunner's own shot did not kick the barrels`);
    // And the whole of it draws, leaving the renderer as it was.
    look(seat, s);
    fb.beginFrame();
    seat.drawOwn(stacks, s);
    let px = 0;
    for (let i = 0; i < fb.depth.length; i++) if (fb.depth[i] !== Infinity) px++;
    check(px > W * H * 0.1, `${name}: the turret and hull fill only ${px} pixels of the gunner's view`);
    check(stacks.near === NEAR_DIST && stacks.splatMax === 24 && !stacks.inside && stacks.skip === null, `${name}: drawing the turret seat leaves the renderer's near field as it was`);
  }
}

// Solar Veil uses the changing ghost mask for the hull and gun, without leaking into exterior draws.
{
  const s = ship(0, 6), seat = new SeatView();
  const me = { crewOf: s, battery: B_PORT } as Pilot;
  s.crew = [me];
  for (const pilot of [helm, me]) {
    seat.update(1 / 60, s, pilot, noAim, stacks, []);
    look(seat, s);
    const coverage = (phase: number): number => {
      stacks.ghostPhase = phase;
      fb.beginFrame();
      seat.drawOwn(stacks, s);
      return fb.depth.reduce((n, z) => n + Number(z !== Infinity), 0);
    };
    const solid = coverage(0);
    s.spT = 1;
    const veiled = coverage(0), pixels = fb.depth.slice();
    coverage(1);
    check(veiled > 0 && veiled < solid && pixels.some((z, i) => z !== fb.depth[i]), `${seat.kind}: Solar Veil shimmers`);
    check(s.inst.ghost === undefined && s.mounts.every((m) => m.inst?.ghost === undefined), `${seat.kind}: the shimmer is local to the seat`);
    s.spT = 0;
    check(coverage(0) === solid, `${seat.kind}: the hull is solid again once Solar Veil ends`);
  }
}

// The shot grid can advance during cooldown, and each weapon class uses its own cadence.
const cannon = { cd: 0, weapon: W_CANNON } as Mount;
const missile = { cd: 0, weapon: W_MISSILE } as Mount;
const plasma = { cd: 0, weapon: W_PLASMA } as Mount;
check(turretSightStatus(cannon, 1.25)?.phase === 0.5, 'cannon sight counts into the next half beat');
check(turretSightStatus(missile, 1.25)?.phase === 0.625, 'missile sight counts into the next even beat');
check(turretSightStatus(plasma, 1.125)?.phase === 0.5, 'plasma sight counts into the next sixteenth');
cannon.cd = mountReload(cannon) / 2;
const loading = turretSightStatus(cannon, 1.5 - cannon.cd * BPM / 120)!;
check(loading.reload === 0.5 && loading.phase === 0, 'sight skips a firing line before cooldown ends');
fb.color.fill(0xff000000);
drawTurretSight(fb, 0xffffffff, 0, 0, 0, loading);
const barX = W >> 1, barY = (H >> 1) + Math.round(H * 0.055) + 10;
check(fb.color[barY * W + barX - 2] !== fb.color[barY * W + barX + 2], 'half reload fills only half the bar');

// An edge-clipped wide shot should match the centre crop of the same uncut draw.
{
  const canvas = new StackCanvas(97, 95, 5);
  canvas.fill((x, y, z) => (x + y + z) % 3 === 0 ? 1 : 0);
  const model = new StackModel('clip-fixture', canvas, { colors: [0x306072, 0xf3ab40] });
  const hull = makeInstance(model, 3), near = makeInstance(model, 4);
  Object.assign(hull, { x: 26.25, y: -12.5, yaw: 0.7, roll: 0.14 });
  Object.assign(near, { x: 24, y: -18, z: 8, yaw: -0.18, ghost: 0.45 });
  const draw = (w: number, h: number) => {
    const buffer = new FrameBuffer(), camera = new Camera();
    buffer.resize(w, h);
    buffer.beginFrame();
    buffer.color.fill(SKY);
    camera.zoom = 0.33; // The stride is three, so runs rarely end on a stride boundary.
    camera.pitch = 0.67;
    camera.yaw = 0.42;
    camera.update(w, h);
    const renderer = new StackRenderer(buffer, camera);
    renderer.draw(hull);
    renderer.draw(near);
    hull.id++;
    renderer.draw(hull, { color: 0xff73d7ff, flash: 0, echo: 0.41 });
    hull.id--;
    return buffer;
  };
  const large = draw(160, 120), small = draw(32, 24);
  for (const plane of ['color', 'depth', 'ids'] as const) {
    const matches = small[plane].every((value, i) => {
      const y = Math.floor(i / small.width) + (large.height - small.height) / 2;
      const x = i % small.width + (large.width - small.width) / 2;
      return value === large[plane][y * large.width + x];
    });
    check(matches, 'Wide stack clipping preserves the centre crop of the ' + plane + ' plane');
  }
}

// Fly each drive with the silent transport, including a player taking back camera control.
for (const drive of ['jump', 'warp', 'override'] as const) {
  const world = new World(buildModels(), stacks, { multiplayer: true });
  const pilot = world.host, s = pilot.ship;
  pilot.docked = null;
  pilot.fuel = pilot.fuelMax;
  const rig = new CameraRig(s);
  const prior = drive === 'jump' ? VIEW_ISO : VIEW_THIRD;
  rig.setMode(prior);
  rig.zoomBy(0.7);
  rig.free = true;
  rig.rotate(1);
  rig.drag(70, 30);
  const step = 1 / 60;
  for (let i = 0; i < 180; i++) rig.update(step, s, H);
  const zoom = rig.zoomTarget;
  if (drive === 'jump') world.startJump(pilot, world.gate.links[0]);
  else world.startWarp(pilot, { label: 'TEST', x: s.x + 2800, y: s.y, stop: 200, kind: 'objective' });
  let sawSeat = false, sawBar = false, changed = false;
  let previous = 0;
  for (let i = 0; i < 720; i++) {
    const phase = drive === 'jump' ? world.jump.phase : pilot.warp.phase;
    rig.followDrive(phase > 0);
    rig.update(step, s, H);
    if (!phase) break;
    if (rig.mode === VIEW_FIRST && rig.progress > 0.9) sawSeat = true;
    if (previous !== phase && phase === (drive === 'jump' ? 2 : 4))
      sawBar = world.driveBeat % 4 < step * BPM / 60 + 1e-8;
    if (drive === 'override' && sawSeat && !changed) {
      rig.setMode(VIEW_TOP);
      changed = true;
    }
    previous = phase;
    world.update(step);
  }
  check(sawSeat && sawBar, `${drive}: the camera reaches the seat and the transition catches a bar`);
  check((drive === 'jump' ? world.jump.phase : pilot.warp.phase) === 0, `${drive}: the drive completes`);
  check(rig.mode === (drive === 'override' ? VIEW_TOP : prior), `${drive}: the rig lands on the player's view`);
  check(rig.zoomTarget === zoom && rig.free && rig.rotSteps === 1, `${drive}: the player's zoom and orbit survive`);
  for (let i = 0; i < 180; i++) rig.update(step, s, H);
  check(rig.progress > 0.99, `${drive}: the camera eases back out of the seat`);
}

// ---- fixed to the hull: the bow, turrets and frame hold still through banks, rolls, flips and kicks ---------------

{
  /** Her attitude, and her turrets seated on it (World.poseTurrets). */
  const pose = (s: Ship, roll: number, pitch: number): void => {
    Object.assign(s.inst, { roll, pitch });
    for (const m of s.mounts) {
      if (!m.inst) continue;
      stacks.localToWorld(s.inst, m.lx, m.ly, m.lz, m.inst);
      Object.assign(m.inst, { yaw: s.inst.yaw, roll, pitch, localYaw: m.yaw });
    }
  };
  const P = { sx: 0, sy: 0, zc: 0, scale: 0 }, q = { x: 0, y: 0, z: 0 }, ray = { ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: 0 };
  /** Where a point fixed to the hull (model texels from her pivot) lands on screen. */
  const at = (s: Ship, lx: number, ly: number, lz: number): [number, number] => {
    stacks.localToWorld(s.inst, lx, ly, lz, q);
    return projectPoint(cam, q.x, q.y, q.z, P) ? [P.sx, P.sy] : [NaN, NaN];
  };
  /** Where a point fixed in space lands. */
  const sky = (x: number, y: number, z: number): [number, number] => (projectPoint(cam, x, y, z, P) ? [P.sx, P.sy] : [NaN, NaN]);
  const poses: [string, number, number][] = [
    ['banked 0.85', 0.85, 0], ['banked the other way', -0.85, 0], ['a quarter through a barrel roll', Math.PI / 2, 0],
    ['half through a barrel roll', Math.PI, 0], ['three quarters through a barrel roll', Math.PI * 1.5, 0],
    ['half through a flip', 0.9, -1.15], ['kicked', 0, -0.5], ['nose up under thrust', 0.2, 0.05],
  ];
  for (const [race, cls, seatOf] of [[0, 0, 'helm'], [3, C_FREIGHTER, 'helm'], [0, 9, 'helm'], [5, 9, 'helm'], [0, 6, 'gunner']] as const) {
    const s = ship(race, cls), name = `${RACES[race].key} ${CLASSES[cls].key} ${seatOf}`;
    let me = helm;
    if (seatOf === 'gunner') { s.crew = [{ crewOf: s, battery: B_PORT } as unknown as Pilot]; me = s.crew[0]; }
    const seat = new SeatView();
    pose(s, 0, 0);
    seat.update(1 / 60, s, me, noAim, stacks, []);
    // Points of her own: at the helm the bow and two points of the foredeck, and three turrets' pivots; at a
    // turret, points of the hull along its arc's middle.
    const T = s.texLen, g = seat.mount;
    const along = (d: number, side: number, up: number): [number, number, number] =>
      [g!.lx + Math.sin(g!.hp.arc) * d + Math.cos(g!.hp.arc) * side, g!.ly + Math.cos(g!.hp.arc) * d - Math.sin(g!.hp.arc) * side, g!.lz + up];
    const shoot = (): [number, number][] => g
      ? [at(s, ...along(T * 0.1, 0, 0)), at(s, ...along(T * 0.2, T * 0.1, -T * 0.02)), at(s, ...along(T * 0.15, -T * 0.15, 0))]
      : [at(s, 0, T * 0.48, 0), at(s, T * 0.08, T * 0.46, 0), at(s, -T * 0.06, T * 0.44, T * 0.03),
        ...s.mounts.filter((m) => m.inst).slice(0, 3).map((m) => at(s, m.lx, m.ly, m.lz))];
    look(seat, s);
    // A point well off the view's axis, fixed in space; and the view's right and up at rest.
    const FX = cam.eyeX + cam.fx * 1e4 + cam.rx * 3000 + cam.ux * 2000, FY = cam.eyeY + cam.fy * 1e4 + cam.ry * 3000 + cam.uy * 2000;
    const FZ = cam.eyeZ + cam.fz * 1e4 + cam.uz * 2000;
    const rest = shoot(), far0 = sky(FX, FY, FZ), r0 = [cam.rx, cam.ry, cam.rz], u0 = [cam.ux, cam.uy, cam.uz];
    check(rest.filter((p) => Number.isFinite(p[0])).length >= 2, `${name}: some of her own hull is in view`);
    for (const [what, roll, pitch] of poses) {
      pose(s, roll, pitch);
      seat.update(1 / 60, s, me, noAim, stacks, []);
      look(seat, s);
      const now = shoot();
      let worst = 0;
      for (let i = 0; i < rest.length; i++) if (Number.isFinite(rest[i][0])) worst = Math.max(worst, Math.hypot(now[i][0] - rest[i][0], now[i][1] - rest[i][1]));
      check(worst < 1, `${name} ${what}: her bow, deck and turrets stay on their pixels (moved ${worst.toFixed(2)} px)`);
      if (Math.abs(roll) > 0.5) {
        // Space turns round her: a point far ahead lands somewhere else, and the view has rolled.
        const far = sky(FX, FY, FZ);
        check(!(Math.hypot(far[0] - far0[0], far[1] - far0[1]) < 20), `${name} ${what}: the sky turns round the ship`);
        check(Math.hypot(cam.rx - r0[0], cam.ry - r0[1], cam.rz - r0[2]) + Math.hypot(cam.ux - u0[0], cam.uy - u0[1], cam.uz - u0[2]) > 0.3, `${name} ${what}: the view turns with her`);
      }
      // Aiming through the rolled view: the ray through where a point lands passes through the point.
      const X = cam.eyeX + cam.fx * 1e4 + cam.lux * 1500 + cam.lrx * 900, Y = cam.eyeY + cam.fy * 1e4 + cam.luy * 1500 + cam.lry * 900, Z = cam.eyeZ + cam.fz * 1e4;
      const [sx, sy] = sky(X, Y, Z);
      cam.rayAt(sx, sy, ray);
      const t = ((X - ray.ox) * ray.dx + (Y - ray.oy) * ray.dy + (Z - ray.oz) * ray.dz) / (ray.dx ** 2 + ray.dy ** 2 + ray.dz ** 2);
      const miss = Math.hypot(ray.ox + ray.dx * t - X, ray.oy + ray.dy * t - Y, ray.oz + ray.dz * t - Z);
      check(miss < 1e-2, `${name} ${what}: the aim ray through a point's pixel finds the point (${miss.toFixed(3)} off)`);
    }
    pose(s, 0, 0);
  }

  // Into the seat mid-roll: the camera's roll eases in with the glide and never jumps; the other views never roll.
  {
    const s = ship(0, 0), seat = new SeatView(), rig = new CameraRig(s);
    rig.setMode(VIEW_THIRD);
    for (let i = 0; i < 200; i++) rig.update(1 / 30, s, H);
    rig.setMode(VIEW_FIRST);
    let last = 0, jump = 0;
    for (let i = 0; i < 240; i++) {
      // A barrel roll through the glide: 0 to a whole turn in two seconds, then back to 0 at once (as World does).
      const r = i < 120 ? (i / 120) * Math.PI * 2 : 0;
      pose(s, r, 0);
      seat.update(1 / 60, s, helm, noAim, stacks, []);
      rig.seat = seat.eye;
      const now = rig.update(1 / 60, s, H).roll ?? 0;
      // (Once fully in the seat a whole turn more or less is the same picture.)
      const d = rig.weight[VIEW_FIRST] >= 1 ? Math.abs(Math.atan2(Math.sin(now - last), Math.cos(now - last))) : Math.abs(now - last);
      jump = Math.max(jump, d);
      last = now;
    }
    check(jump < 0.2, `gliding into the seat mid-roll: the view's roll never jumps (${jump.toFixed(2)} rad in a frame)`);
    pose(s, 0, 0);
    rig.seat = null;
    for (const [mode, label] of [[VIEW_TOP, 'top-down'], [VIEW_ISO, 'isometric'], [VIEW_THIRD, 'third-person']] as const) {
      rig.setMode(mode);
      for (let i = 0; i < 400; i++) rig.update(1 / 30, s, H);
      check(rig.out.roll === 0, `${label}: the view does not roll`);
    }
  }

  // The nebula through a rolled view: its per-pixel path gives what its row path gives, and the gas turns.
  {
    const sector = new Sector(sectorDef(0)), gas = new NebulaGas(sector);
    // Look at the thickest gas from 300 units off, a little above its middle layer.
    let best = 0;
    sector.nebDensity.forEach((d, i) => { if (d > sector.nebDensity[best]) best = i; });
    const gx = (best % NEB_W) * NEB_RES, gy = Math.floor(best / NEB_W) * NEB_RES, E = 60;
    const draw = (roll: number): Uint32Array => {
      // (The eye E units behind the target, as the seat's preset puts it.)
      const pitch = 0.1, fov = (80 * Math.PI) / 180;
      Object.assign(cam, { tx: gx, ty: gy - 300 + Math.cos(pitch) * E, tz: 8 - Math.sin(pitch) * E, yaw: 0, pitch, roll, fov, zoom: H / (2 * E * Math.tan(fov / 2)) });
      cam.update(W, H);
      fb.beginFrame();
      gas.draw(fb, cam, 0.7, 0, 0, 0);
      return fb.color.slice();
    };
    const level = draw(0), hair = draw(1e-13), rolled = draw(0.6);
    let diff = 0, lit = 0, moved = 0;
    for (let i = 0; i < level.length; i++) {
      if (level[i] !== hair[i]) diff++;
      if (level[i] !== level[0]) lit++;
      if (rolled[i] !== level[i]) moved++;
    }
    check(lit > W * H * 0.02, `the nebula test scene shows gas (${lit} px)`);
    check(diff <= lit * 0.002, `the nebula's rolled path matches its row path (${diff} of ${lit} px differ)`);
    check(moved > lit * 0.2, `the nebula turns with a rolled view (${moved} px)`);
    cam.roll = 0;
  }
}

{
  const view = new Camera(), image = new FrameBuffer();
  view.k = .1; view.zoom = 1; view.cx = view.cy = 16;
  image.resize(32, 32);
  const mesh = new MeshRaster(image, view);
  const point = (sx: number, sy: number, z: number, u = 0, v = 0) => ({
    x: (sx - 16) * (1 + .1 * z), y: (16 - sy) * (1 + .1 * z), z, u, v,
  });
  const warm = hex(0xee9955), cool = hex(0x3388ff), dark = hex(0x120c22);
  const pixel = 9 * image.width + 14;
  const flat = (z: number, c: number, glass = 0): void => {
    mesh.triangle(point(4.5, 4.5, z), point(24.5, 4.5, z), point(4.5, 24.5, z), c, undefined, glass);
  };

  image.beginFrame();
  flat(-9.95, warm);
  check(!image.depth.some(Number.isFinite), 'a polygon entirely behind the cabin near plane is clipped');
  mesh.triangle({ x: 0, y: .1, z: -9.97, u: 0, v: 0 }, point(25, 26, -9), point(5, 26, -9), warm);
  const depths = image.depth.filter(Number.isFinite);
  check(depths.length > 50 && depths.every(z => z >= -9.92001 && z <= -8.99999), 'near clipping leaves only the visible polygon with valid depth');

  image.beginFrame();
  image.depth[pixel] = -8;
  image.color[pixel] = dark;
  flat(-7, warm);
  check(image.color[pixel] === dark && image.depth[pixel] === -8, 'the polygon respects existing world depth');
  flat(-9, warm);
  flat(-8.5, cool);
  check(image.color[pixel] === warm && image.depth[pixel] === -9, 'closer opaque geometry wins in either order');
  flat(-9.5, cool, .25);
  check(image.color[pixel] === mix(warm, cool, .25) && image.depth[pixel] === -9, 'combiner glass tints the surface and retains its depth');
  image.beginFrame();
  mesh.triangle(point(4.5, 4.5, -9), point(24.5, 4.5, -8, 1), point(4.5, 24.5, -9, 0, 1), dark,
    { width: 5, height: 1, color: new Uint32Array([dark, warm, cool, dark, dark]) });
  // Half the projected distance toward the farther vertex is only a third of the texture distance.
  check(image.color[pixel] === warm && Math.abs(image.depth[pixel] + 8.666667) < 1e-5, 'instruments use perspective-correct texture coordinates and depth');
}

check(cockpitSeats.length === new Set(cockpitSeats.map(([race, cls]) => race + '/' + cls)).size, '3D cockpit registry has unique seat keys');
for (let race = 0; race < RACES.length; race++)
  for (let cls = 0; cls < CLASSES.length; cls++) {
    const entry = cockpitSeats.find(([r, c]) => r === race && c === cls);
    check(cockpitDesign(race, cls) === entry?.[2], '3D cockpit lookup matches the registered seat');
  }

// An unregistered light hull should match a frame with the painted path forced on.
for (let race = 0; race < RACES.length; race++)
  for (let cls = C_FIGHTER; cls <= C_TRANSPORT; cls++) {
    if (cockpitDesign(race, cls)) continue;
    const sc = { name: '', what: '', ship: ship(race, cls), me: helm, mode: VIEW_FIRST, frames: 3 };
    resetFx(); resetDash();
    runSeat({ ...sc, painted: true }, W, H);
    const painted = seatFb.color.slice();
    resetFx(); resetDash();
    runSeat(sc, W, H);
    check(painted.every((c, i) => c === seatFb.color[i]), `${race}/${cls} keeps its painted cockpit pixel for pixel`);
  }

// ---- all registered 3D cockpits (docs/cockpit3d.md) ------------------------------------------------
check(!!cockpitDesign(R_HELIOS, C_DESTROYER)?.headReach, 'the Helios destroyer has a seated 3D bridge');
for (const [race, cls, design] of cockpitSeats) {
  // Ships of destroyer size and up fly from a bridge; heliosBridge marks the checks laid out for the Helios one's room.
  const bridge = cls >= C_DESTROYER, heliosBridge = design === heliosDestroyer;
  check(!!RACES[race] && Number.isInteger(cls) && ((cls >= C_FIGHTER && cls <= C_TRANSPORT) || bridge), `valid 3D helm key ${race}/${cls}`);
  const name = RACES[race].name + ' ' + CLASSES[cls].name;
  const test = (ok: boolean, what: string): void => check(ok, name + ': ' + what);
  const helios = design === heliosFighter;
  const W3 = 480, H3 = 270, image = new FrameBuffer(), eye = new Camera(), world = new StackRenderer(image, eye);
  image.resize(W3, H3);
  world.setSun(0.54, 0.76, -0.36);
  const cockpit = new Cockpit3d(image, eye), shields = new ShieldFx(world);
  const s = ship(race, cls);
  const SPACE = 0xff140a08;
  const fine = new Uint8Array(W3 * H3);
  let redraw: () => void;
  /** One frame from the helm: `turn` and `u` lean the head (a hard turn and the aim off to a side), as in flight. */
  const frame = (o: { turn?: number; u?: number; v?: number; steer?: number; set?: number; fire?: boolean; hit?: boolean; measureBow?: boolean; sun?: [number, number, number] } = {}): SeatView => {
    const seat = new SeatView();
    s.angVel = (o.turn ?? 0) * s.def.turn;
    for (let i = 0; i < 120; i++) seat.update(1 / 60, s, helm, { x: 0, y: 0, valid: false, u: o.u ?? 0, v: o.v ?? 0 }, world, [], NaN, design.headReach);
    world.setSun(...(o.sun ?? [0.54, 0.76, -0.36]));
    const rig = new CameraRig(s);
    rig.setMode(VIEW_FIRST);
    rig.seat = seat.eye;
    for (let i = 0; i < 400; i++) eye.set(rig.update(1 / 30, s, H3));
    eye.update(W3, H3);
    shields.shells.clear();
    if (o.hit) shields.hit(s, s.x + 20, s.y + 2, s.z + 3, 12.3 - 0.037, 0.62, false);
    const v = view(race, cls, { x: seat.hx / seat.reach, y: seat.hy / seat.reach, z: seat.hz / seat.reach, fov: seat.eye.fov, sun: 0, bow: false });
    v.steer = o.steer ?? 0; v.set = (o.set ?? 0.45) * v.top; v.firing = !!o.fire;
    redraw = () => {
      image.beginFrame();
      image.color.fill(SPACE);
      seat.drawOwn(world, s, design.bowCut);
      const coarse = o.measureBow ? image.color.slice() : null;
      cockpit.drawBow(design, seat, s, world, shields, 12.3);
      if (coarse) for (let i = 0; i < fine.length; i++)
        fine[i] = Number(image.ids[i] === s.inst.id && image.color[i] !== coarse[i]);
      cockpit.draw(design, v, seat, s, world, shields, 12.3);
    };
    redraw();
    return seat;
  };
  const inInstrument = (x: number, y: number): boolean => {
    const r = cockpit.instRects;
    for (let k = 0; k < r.length; k += 4) if (r[k + 2] && x >= r[k] && y >= r[k + 1] && x < r[k] + r[k + 2] && y < r[k + 1] + r[k + 3]) return true;
    return false;
  };
  const inRect = (side: number, x: number, y: number): boolean => {
    const r = dash.rects, k = side * 4;
    return x >= r[k] && y >= r[k + 1] && x < r[k] + r[k + 2] && y < r[k + 1] + r[k + 3];
  };

  const inRadar = (x: number, y: number): boolean => {
    const r = cockpit.radarRect, w = r[2], radius = (w - 1) / 2;
    const dx = x - r[0] - radius, dy = y - r[1] - radius;
    return w > 0 && dx * dx + dy * dy <= radius * radius;
  };

  // The pictures land pixel for pixel: at rest every pixel of each screen's picture is on the screen as drawn.
  frame();
  const jewels = heliosBridge ? design.build().jewels ?? [] : [];
  if (heliosBridge) {
    // At the top of the view the leading ribs should be well inboard of their knees.
    const rib = (y: number, start: number, end: number): number =>
      image.ids.subarray(y * W3 + start, y * W3 + end).indexOf(CABIN_ID) + start;
    const portTop = rib(12, 40, 135), portKnee = rib(105, 40, 135);
    const starboardTop = rib(12, 345, 440), starboardKnee = rib(105, 345, 440);
    test(portKnee >= 40 && starboardTop >= 345 && portTop > portKnee + 15 && starboardKnee > starboardTop + 15,
      `the canopy ribs converge toward the crown (${portKnee} to ${portTop}, ${starboardKnee} to ${starboardTop})`);
    test(image.ids.subarray(180, 300).every(id => id !== CABIN_ID), 'the canopy crown clears the top of the view');
    test(jewels.length === 3, 'the arm panel carries three signal labels');
  }
  for (const side of [0, 1]) {
    const pic = cockpit.picture(side), r = dash.rects;
    let same = 0;
    for (let y = 0; y < pic.h; y++) for (let x = 0; x < pic.w; x++)
      same += Number(image.color[(r[side * 4 + 1] + y) * W3 + r[side * 4] + x] === pic.tex.color[(pic.y + y) * pic.tex.width + pic.x + x]);
    test(r[side * 4 + 2] === pic.w && r[side * 4 + 3] === pic.h, `3D cockpit: screen ${side}'s picture is laid at its own size (${r[side * 4 + 2]} x ${r[side * 4 + 3]} for ${pic.w} x ${pic.h})`);
    test(same === pic.w * pic.h, `3D cockpit: screen ${side}'s picture lands pixel for pixel at rest (${pic.w * pic.h - same} pixels differ)`);
  }
  {
    const [x0, y0, w, h] = cockpit.radarRect, tex = cockpit.radarPicture;
    const radius = (w - 1) / 2;
    let diff = 0, drawn = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = tex.color[y * w + x];
      // The bezel can mask the outer edge. Compare the picture inside its lip.
      if (c && Math.hypot(x - radius, y - radius) <= radius - 2) {
        drawn++;
        diff += Number(image.color[(y0 + y) * W3 + x0 + x] !== c);
      }
    }
    test(drawn > 0 && diff === 0, `the radar lands pixel for pixel at rest (${diff} of ${drawn} pixels differ)`);
  }
  // The small instruments (game/cockpitInstruments.ts) land pixel for pixel at rest too, every one of them, clear of the
  // main screens' pictures.
  for (let k = 0; k < cockpit.instruments.length; k++) {
    const tex = cockpit.instrument(k), r = cockpit.instRects, x0 = r[k * 4], y0 = r[k * 4 + 1];
    let same = 0;
    for (let y = 0; y < tex.height; y++) for (let x = 0; x < tex.width; x++)
      same += Number(image.color[(y0 + y) * W3 + x0 + x] === tex.color[y * tex.width + x]);
    test(r[k * 4 + 2] === tex.width && same === tex.width * tex.height, `3D cockpit: the ${cockpit.instruments[k].kind} instrument's picture lands pixel for pixel at rest (${tex.width * tex.height - same} of ${tex.width * tex.height} pixels differ)`);
    let over = 0;
    for (let y = y0; y < y0 + tex.height; y++) for (let x = x0; x < x0 + tex.width; x++) if (inRect(0, x, y) || inRect(1, x, y)) over++;
    test(over === 0, `3D cockpit: the ${cockpit.instruments[k].kind} instrument is clear of the main screens' pictures`);
  }
  // The ring at infinity on the nose's line is framed by the combiner's glass at rest.
  test(cockpit.probe.ringOn, 'the gunsight ring is on the combiner glass at rest');

  // Count pixels put there by the fine bow pass that survive the cabin drawn over it.
  frame({ measureBow: true });
  let bow = 0;
  for (let y = 0; y < H3; y++) for (let x = 0; x < W3; x++) {
    const i = y * W3 + x;
    if (fine[i] && image.ids[i] === s.inst.id) bow++;
  }
  test(bow >= 20, `the fine bow is visible above the dash (${bow} pixels)`);
  if (helios) {
    let gold = 0;
    for (let y = 115; y < 175; y++) for (let x = 205; x < 275; x++) {
      const i = y * W3 + x, c = image.color[i];
      if (fine[i] && image.ids[i] === s.inst.id && (c & 255) > ((c >> 16) & 255) + 40) gold++;
    }
    test(gold > 1500, `the bow keeps its gold between the screens (${gold} pixels)`);
  }

  // No hand or control covers a screen's picture, the head at rest and leaned into a hard turn either way, the stick
  // over either way, the trigger squeezed, the throttle back, at cruise and boosting. The stick follows the steer.
  const handX: number[] = [], throttleX: number[] = [];
  for (const [turn, u, v] of [[0, 0, 0], [-1, -1, 1], [1, 1, 1]])
    for (const steer of [-1, 0, 1])
      for (const set of [-1, 0.45, 1.2]) {
        frame({ turn, u, v, steer, set, fire: steer !== 0 });
        let over = 0, sx = 0, n = 0, tx = 0, tn = 0;
        for (let y = 0; y < H3; y++) for (let x = 0; x < W3; x++) {
          if (image.ids[y * W3 + x] !== HAND_ID) continue;
          if (inRect(0, x, y) || inRect(1, x, y) || inInstrument(x, y) || inRadar(x, y)) over++;
          if (x > W3 / 2) { sx += x; n++; }
          else { tx += x; tn++; }
        }
        test(over === 0, `no hand covers a screen's picture or an instrument's (turn ${turn}, steer ${steer}, throttle ${set}: ${over} pixels)`);
        // Every instrument is drawn, whole on the frame, however far the head leans.
        for (let k = 0; k < cockpit.instruments.length; k++) {
          const r = cockpit.instRects;
          test(r[k * 4 + 2] > 0 && r[k * 4] >= 0 && r[k * 4 + 1] >= 0 && r[k * 4] + r[k * 4 + 2] <= W3 && r[k * 4 + 1] + r[k * 4 + 3] <= H3, `the ${cockpit.instruments[k].kind} instrument is whole on the frame (turn ${turn}, steer ${steer}, throttle ${set})`);
          if (bridge) {
            const tex = cockpit.instrument(k), [x0, y0] = r.subarray(k * 4, k * 4 + 2);
            let diff = 0;
            for (let y = 0; y < tex.height; y++) for (let x = 0; x < tex.width; x++)
              diff += Number(image.color[(y0 + y) * W3 + x0 + x] !== tex.color[y * tex.width + x]);
            test(diff === 0, `the ${cockpit.instruments[k].kind} picture stays uncovered (turn ${turn}, ${diff} pixels differ)`);
          }
        }
        if (heliosBridge && steer === 0 && set === 0.45) {
          const ink = jewels[0]?.inkColor;
          let expected = 0, visible = 0;
          for (const { label } of jewels) for (const ch of label) {
            const bits = glyphBits(ch);
            for (let i = 0; i < 15; i++) expected += (bits >> i) & 1;
          }
          for (let y = 145; y < 192; y++) for (let x = 90; x < 195; x++)
            visible += Number(image.color[y * W3 + x] === ink);
          test(visible === expected && expected > 0, `the signal labels stay whole (turn ${turn}, ${visible} of ${expected} pixels)`);
          if (!turn) {
            let clipped = 0;
            for (let y = 0; y < H3; y++) {
              clipped += Number(image.ids[y * W3] === HAND_ID);
              clipped += Number(image.ids[y * W3 + W3 - 1] === HAND_ID);
            }
            test(tn > 900 && n > 900 && clipped === 0, `both hands read at rest (${tn}/${n} pixels, ${clipped} at the sides)`);
          }
        }
        if (turn === 0 && set === 0.45) handX[steer + 1] = sx / Math.max(1, n);
        if (turn === 0 && steer === 0) throttleX.push(tx / Math.max(1, tn));
        // The ring's middle stays on the combiner's glass however far a hard turn leans the head.
        if (set === 0.45 && steer === 0) test(cockpit.probe.ringOn && cockpit.probe.ringWhole, `the whole gunsight ring stays on the combiner glass (turn ${turn}, aim ${u})`);
      }
  if (helios) {
    test(throttleX[0] + 2 < throttleX[1] && throttleX[1] + 2 < throttleX[2],
      `the left hand follows the throttle from reverse to cruise to boost (${throttleX.map(x => x.toFixed(1)).join(', ')} px)`);
    // The hands are big enough to read as hands (pass 4's sat some 30 rows low under the screens and read as blocks).
    {
      frame();
      let left = 0, right = 0, top = H3;
      for (let y = 0; y < H3; y++) for (let x = 0; x < W3; x++) {
        if (image.ids[y * W3 + x] !== HAND_ID) continue;
        if (x < W3 / 2) left++; else right++;
        top = Math.min(top, y);
      }
      test(left > 1500 && right > 1500 && top < H3 * 0.7, `both gloved hands are a good size at rest (left ${left}, right ${right} pixels; the highest at row ${top})`);
    }
    // The thumbs were shortened by the user's call (2026-11-29): they no longer reach the grip bands' inboard ends,
    // so the old "thumb over the inboard grip" pixel probe is gone; the hand-size check above still covers the gloves.
    // Firing changes the grip near the right index finger even with the stick and head held still.
    frame({ set: .45 });
    const gripAtRest = image.color.slice(), restIds = image.ids.slice();
    frame({ set: .45, fire: true });
    let trigger = 0, throttle = 0;
    for (let y = 0; y < H3; y++) for (let x = 0; x < W3; x++) {
      const i = y * W3 + x;
      if (image.ids[i] !== HAND_ID && restIds[i] !== HAND_ID) continue;
      if (image.color[i] === gripAtRest[i]) continue;
      if (x < W3 / 2) throttle++;
      else if (y < H3 * .77) trigger++;
    }
    test(trigger >= 5 && throttle === 0, `the right index and trigger move when firing (${trigger} grip pixels, ${throttle} throttle pixels)`);
    test(handX[2] - handX[0] > 2, `the stick follows the steer (the right hand ${(handX[2] - handX[0]).toFixed(1)} pixels from full left to full right)`);

  }

  // A shield hit from the right lights the right of the cabin, not the left: cyan, and as light.
  {
    frame();
    const calm = image.color.slice();
    frame({ hit: true });
    let rUp = 0, rBlue = 0, lUp = 0, rCyan = 0, lCyan = 0, rn = 0, ln = 0;
    const cyan = (c: number): number => (((c >> 16) & 255) + ((c >> 8) & 255)) / 2 - (c & 255);
    const lum = (c: number): number => 0.3 * (c & 255) + 0.55 * ((c >> 8) & 255) + 0.15 * ((c >> 16) & 255);
    for (let y = 140; y < H3; y++) for (let x = 0; x < W3; x++) {
      const i = y * W3 + x;
      if (image.ids[i] !== CABIN_ID) continue;
      const shift = cyan(image.color[i]) - cyan(calm[i]);
      if (x > W3 * 0.7) { rUp += lum(image.color[i]) - lum(calm[i]); rBlue += ((image.color[i] >> 16) & 255) - ((calm[i] >> 16) & 255); rCyan += shift; rn++; }
      else if (x < W3 * 0.3) { lUp += Math.abs(lum(image.color[i]) - lum(calm[i])); lCyan += shift; ln++; }
    }
    rUp /= Math.max(1, rn); rBlue /= Math.max(1, rn); lUp /= Math.max(1, ln);
    test(rCyan / Math.max(1, rn) > lCyan / Math.max(1, ln) + 8, 'the shield flash casts cyan light on the struck side');
    if (helios) test(rUp > 20 && rBlue > 50 && lUp < 4, `a shield hit from the right floods the right of the cabin with cyan light (right +${rUp.toFixed(1)} brighter, +${rBlue.toFixed(0)} bluer; left ${lUp.toFixed(1)})`);
  }

  // A low sun from the left changes the cabin: faces turned to it light up, the rest fall into shade.
  {
    frame();
    const rest = image.color.slice();
    frame({ sun: [0.80, -0.59, -0.11] });
    let changed = 0, cabin = 0;
    for (let i = 0; i < W3 * H3; i++) if (image.ids[i] === CABIN_ID || image.ids[i] === HAND_ID) {
      cabin++;
      if (image.color[i] !== rest[i]) changed++;
    }
    test(changed > cabin * .1, `a low sun changes the cabin's light (${changed} pixels)`);
    // Its warm rim along the edges turned to it: more of the cabin near white than under the high sun behind.
    const hot = (c: Uint32Array): number => { let n = 0; for (let i = 0; i < W3 * H3; i++) if (image.ids[i] === CABIN_ID && (c[i] & 255) > 225 && ((c[i] >> 8) & 255) > 205) n++; return n; };
    const now = hot(image.color), was = hot(rest);
    if (helios) test(now > was + 300, `a low sun rims the edges turned to it in warm light (${now} near-white cabin pixels, ${was} under the sun behind)`);
  }

  // Warm the geometry and texture caches, then time the same rest frame without camera settling.
  frame();
  for (let i = 0; i < 30; i++) redraw!();
  let best = Infinity;
  for (let run = 0; run < 3; run++) {
    const start = performance.now();
    for (let i = 0; i < 45; i++) redraw!();
    best = Math.min(best, (performance.now() - start) / 45);
  }
  test(best < 4, `the cabin and own hull fit the 4 ms frame budget (${best.toFixed(2)} ms)`);
}

if (failed) { console.log(`${failed} checks failed`); process.exit(1); }
console.log('OK: the first-person seats sit where they should, the painted interiors and other views are left alone, and every registered cockpit passes the mesh and frame checks.');
