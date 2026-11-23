/**
 * Test: the first-person seats (docs/views-3d.md). `npm run test:views`.
 *
 * - On every hull of every race the helm's eye has nothing of its own ship above the horizon ahead, and
 *   (where the hull is drawn at all) has some of it under the horizon; drawing it leaves the renderer's
 *   near-field settings as it found them, so the other views are untouched.
 * - The interior in real 3D with the head at rest is the painted interior, to the pixel; with the head
 *   moved it is not, and the dash under the frame has not moved with it.
 * - A gunner sits in a turret of their own battery: the view stays inside the mount's arc however far
 *   the aim is taken, holds still while the aim is near its middle, and a shot from the muzzle kicks
 *   the barrels. The helm of the same ship stays at the helm.
 */
import { readFileSync } from 'node:fs';
import '../gallery/common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera, NEAR_DIST } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile, voxelModelTinted } from '../../src/game/shipModels';
import { B_PORT, B_STARBOARD, Ship, gunnerOf, type Bolt, type Pilot } from '../../src/game/world';
import { CameraRig, VIEW_FIRST } from '../../src/game/cameraRig';
import { CLASSES, RACES } from '../../src/game/races';
import { SeatView, type SeatAim } from '../../src/game/seat';
import { drawCockpit, type CockpitView } from '../../src/ui/cockpit';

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
let drawn = 0;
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
    if (SeatView.ownHull(s)) { check(below > 0, `${name}: none of her own hull shows under the horizon from the helm`); drawn++; }
    else check(below === 0, `${name}: too small a hull to draw from the helm, yet ${below} pixels of it were`);
  }
check(drawn >= 60, `only ${drawn} hulls are drawn from their own helm`);

// ---- the interior: at rest it is the painted one, to the pixel --------------------------------------
const view = (race: number, cls: number, head?: CockpitView['head']): CockpitView => ({
  race, cls, speed: 60, top: 100, hull: 40, hullMax: 45, shield: 20, shieldMax: 25, boost: 0.7, time: 12.3,
  target: null, blips: [], range: 3000, map: null, turn: 0, thrust: 0, roll: 0, head,
});
const SKY = 0xff201008;
function interior(race: number, cls: number, head?: CockpitView['head']): Uint32Array {
  fb.beginFrame();
  fb.color.fill(SKY);
  drawCockpit(fb, view(race, cls, head), 1);
  return fb.color.slice();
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
    // The head to the right: the frame has moved, the dash at the foot of the picture has not.
    const lean = interior(race, cls, { x: 0.1, y: 0, z: 0, fov, sun: 0.5, bow: true });
    let moved = 0, dash = 0;
    for (let i = 0; i < painted.length; i++) if (painted[i] !== lean[i]) { moved++; if (i >= W * Math.round(H * 0.8)) dash++; }
    check(moved > 200, `${name}: with the head moved the window frame did not (${moved} pixels changed)`);
    check(dash === 0, `${name}: the dash moved with the head (${dash} pixels)`);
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

if (failed) { console.log(`${failed} checks failed`); process.exit(1); }
console.log('OK: the first-person seats sit where they should, at rest the interior is the painted one, and the other views are left alone.');
