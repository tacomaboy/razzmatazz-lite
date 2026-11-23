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
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera, NEAR_DIST } from '../../src/render/camera';
import { hex, mix, SHADE_LEVELS } from '../../src/render/color';
import { StackCanvas, StackModel, StackRenderer, makeInstance } from '../../src/render/stack';
import { addVoxelFile, voxelModelTinted, voxelSource } from '../../src/game/shipModels';
import { B_PORT, B_STARBOARD, Ship, World, gunnerOf, mountReload, type Bolt, type Mount, type Pilot } from '../../src/game/world';
import { buildModels } from '../../src/game/models';
import { CameraRig, VIEW_FIRST, VIEW_ISO, VIEW_THIRD, VIEW_TOP } from '../../src/game/cameraRig';
import { C_FREIGHTER, CLASSES, RACES } from '../../src/game/races';
import { SeatView, type SeatAim } from '../../src/game/seat';
import { drawCockpit, drawTurretSight, turretSightStatus, type CockpitView } from '../../src/ui/cockpit';
import { deckPlan } from '../../src/ui/cockpit/design';
import { RAZZ } from '../../src/ui/scenes/razz';
import { BPM } from '../../src/audio/music';
import { W_CANNON, W_MISSILE, W_PLASMA } from '../../src/game/weapons';

let failed = 0;
function check(ok: boolean, what: string): void {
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
for (const [cls, ymin, ymax, xmin, xmax] of [[0, 0.69, 0.76, 0.8, 0.99], [6, 0.7, 0.78, 0.6, 0.82]]) {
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
  const rest = speedPixels(0), lean = speedPixels(0.1);
  const shift = rest[0] - lean[0];
  check(rest.length > 10 && shift > 4 && shift < W / 8 && rest.length === lean.length && rest.every((i, k) => i - lean[k] === shift),
    `${CLASSES[cls].key}: the speed readout did not travel with its screen`);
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

if (failed) { console.log(`${failed} checks failed`); process.exit(1); }
console.log('OK: the first-person seats sit where they should, at rest the interior is the painted one, and the other views are left alone.');
