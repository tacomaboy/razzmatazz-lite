/**
 * Shields shown where they are hit (src/render/shieldFx.ts): a hit with the shield up starts a shell and a
 * ripple (on the host and on a guest's mirror), a hit on a bare hull does not (it flashes white as before),
 * the hit that takes the shield down shatters it (and a mirror sees it go from the host's word), ripples
 * and shells are capped, and the drawn shell is blue, stays inside its pixel budget and shows from inside
 * the hull (first person).
 *
 *   npx rolldown tools/shield/test.ts --file .gallery/shield.mjs --platform node && node .gallery/shield.mjs
 */
import { readdirSync, readFileSync } from 'node:fs';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { World, type Ship } from '../../src/game/world';
import { C_CRUISER, C_FIGHTER } from '../../src/game/races';
import { SHIELD_FX, drawGlassRipple, drawShields, shieldStats } from '../../src/render/shieldFx';

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));

let failures = 0;
const check = (ok: boolean, msg: string): void => { if (!ok) { failures++; console.error(`FAIL: ${msg}`); } else console.log(`  ok  ${msg}`); };

const W = 320, H = 180;
const fb = new FrameBuffer();
fb.resize(W, H);
const cam = new Camera();
const models = buildModels();
const stacks = new StackRenderer(fb, cam);
type Hidden = {
  damage(s: Ship, dmg: number, x: number, y: number, z: number, attacker: Ship | null, pen?: number): void;
  raidTimer: number; distressTimer: number; trafficTimer: number;
};
const hid = (w: World): Hidden => w as unknown as Hidden;

function quiet(w: World): void {
  hid(w).raidTimer = 1e9;
  hid(w).distressTimer = 1e9;
  hid(w).trafficTimer = 1e9;
  for (const s of w.ships) if (!s.pilot) s.alive = false;
  for (const st of w.stations) st.patrolTimer = 1e9;
}
/** A ship of the class, alive, full shields, at rest at (x, y). */
function ship(w: World, cls: number, x: number, y: number): Ship {
  const s = w.ships.find((q) => q.cls === cls && !q.pilot && !q.alive && !q.mounts.length) ?? spawn(w, cls, x, y);
  s.alive = true;
  s.x = x; s.y = y; s.vx = s.vy = 0; s.heading = 0;
  Object.assign(s.inst, { x, y, z: 0, yaw: 0, roll: 0, pitch: 0, flash: 0 });
  s.shield = s.shieldMax = Math.max(40, s.shieldMax);
  s.hull = s.hullMax;
  return s;
}
/** A new ship in the world, at rest at (x, y). */
function spawn(w: World, cls: number, x: number, y: number): Ship {
  const s = w.makeShip(0, cls, 1);
  s.x = x; s.y = y;
  Object.assign(s.inst, { x, y, z: 0 });
  w.ships.push(s);
  return s;
}
const hit = (w: World, s: Ship, dmg: number, fromX = 1): void => hid(w).damage(s, dmg, s.x + fromX * s.length * 0.4, s.y + s.length * 0.2, s.z, null);

/** Draw her (and her shell) from an ISO-ish camera; how many pixels came out blue. */
function blueAfter(w: World, s: Ship, shell: boolean): number {
  cam.set({ tx: s.inst.x, ty: s.inst.y, tz: s.inst.z, yaw: 0.6, pitch: 0.9, fov: 0, zoom: 120 / Math.max(40, s.length) });
  cam.update(W, H);
  fb.beginFrame();
  fb.color.fill(0xff000000);
  stacks.draw(s.inst);
  if (shell) drawShields(fb, cam, stacks, w.shields, w.time);
  let n = 0;
  for (const c of fb.color) { const r = c & 255, b = c >> 16 & 255; if (b > 60 && b > r + 40) n++; }
  return n;
}

// --- The host.
const w = new World(models, stacks);
w.loadSector(0, false);
quiet(w);
w.update(1 / 60);

console.log('a hit with the shield up');
const f = ship(w, C_FIGHTER, 3000, 3000);
hit(w, f, 1);
let sh = w.shields.live(f, w.time);
check(!!sh && sh.broke < 0, 'a shielded hit starts the shell');
check(w.shields.rippleCount(f, w.time) === 1, 'with one ripple');
check(f.inst.flash === 0, 'and no white flash (the shield took it all)');
check(!!sh && sh.level > 0.9, `strong: the shield is nearly full (${sh?.level.toFixed(2)})`);
const plain = blueAfter(w, f, false), lit = blueAfter(w, f, true);
check(lit > plain + 150, `the shell draws blue (${plain} -> ${lit} blue pixels)`);
for (let i = 0; i < 30; i++) w.update(1 / 60);
check(!w.shields.live(f, w.time), `it fades within ${SHIELD_FX.life}s`);
check(blueAfter(w, f, true) <= plain, 'and leaves nothing behind');

console.log('strength follows the shield left');
f.shield = f.shieldMax * 0.15;
hit(w, f, 1);
sh = w.shields.live(f, w.time);
check(!!sh && sh.level < 0.2 && sh.broke < 0, `weak: level ${sh?.level.toFixed(2)}`);
check(!!sh && sh.ripples[sh.ripples.length - 1].power < 0.5, 'its ripple is fainter');

console.log('several hits stack, capped');
for (let i = 0; i < 12; i++) { f.shield = f.shieldMax; hit(w, f, 0.5, i % 2 ? 1 : -1); w.update(0.01); }
check(w.shields.rippleCount(f, w.time) === SHIELD_FX.ripples, `ripples capped at ${SHIELD_FX.ripples} (${w.shields.rippleCount(f, w.time)})`);

console.log('a bare hull');
const g = ship(w, C_FIGHTER, 3400, 3000);
g.shield = 0;
hit(w, g, 1);
check(!w.shields.live(g, w.time), 'no shell on a bare hull');
check(g.inst.flash > 0, 'but the white flash, as before');

console.log('the breaking hit');
const b = ship(w, C_FIGHTER, 3800, 3000);
b.shield = 3;
const parts = w.particles.count;
hit(w, b, 12);
sh = w.shields.live(b, w.time);
check(b.shield <= 0, 'the shield is down');
check(!!sh && sh.broke >= 0, 'the shell shatters');
check(w.particles.count - parts >= 14, `blue shards fly (${w.particles.count - parts} particles)`);
check(b.inst.flash > 0, 'the hull behind it flashes (it was hurt)');
check(blueAfter(w, b, true) > blueAfter(w, b, false) + 100, 'the shatter draws');
for (let i = 0; i < 40; i++) w.update(1 / 60);
check(!w.shields.live(b, w.time), 'then it is gone');
hit(w, b, 1);
check(!w.shields.live(b, w.time), 'and no shell until it is back');

console.log('shells capped');
const many: Ship[] = [];
for (let i = 0; i < 45; i++) { const s = spawn(w, C_FIGHTER, 1000 + i * 120, 1500); s.shield = s.shieldMax = 50; many.push(s); hit(w, s, 1); }
check(w.shields.shells.size <= SHIELD_FX.shells, `at most ${SHIELD_FX.shells} live shells (${w.shields.shells.size})`);

console.log('a cruiser, and the frame budget');
const c = ship(w, C_CRUISER, 5000, 5000);
hit(w, c, 1);
check(!!w.shields.live(c, w.time), 'a capital ship shows hers');
cam.set({ tx: c.x, ty: c.y, tz: 0, yaw: 0.6, pitch: 0.9, fov: 0, zoom: 1.2 });
cam.update(W, H);
fb.beginFrame();
// Every one of the 45 lit at once, all on screen: the cost stays capped.
for (const s of many) { s.x = s.inst.x = c.x + (Math.random() - 0.5) * 200; s.y = s.inst.y = c.y + (Math.random() - 0.5) * 120; hit(w, s, 1); }
drawShields(fb, cam, stacks, w.shields, w.time);
check(shieldStats.pixels <= SHIELD_FX.budget, `pixels shaded within budget (${shieldStats.pixels} <= ${SHIELD_FX.budget}, ${shieldStats.shells} shells)`);
const len = c.length;
check(len > 200, `cruiser length ${len}`);

console.log('first person: from inside her own shell');
const me = w.host.ship;
me.alive = true;
Object.assign(me.inst, { x: me.x, y: me.y, z: me.z, yaw: me.heading, roll: 0, pitch: 0 });
me.shield = me.shieldMax;
hid(w).damage(me, 1, me.x + Math.sin(me.heading) * me.length * 0.5, me.y + Math.cos(me.heading) * me.length * 0.5, me.z, null);
const fwdX = Math.sin(me.heading), fwdY = Math.cos(me.heading);
// The eye a little ahead of her middle (as the seat puts it), looking out over the bow.
const E = H / (2 * Math.tan(0.6)), ahead = me.length * 0.15 + E;
cam.set({ tx: me.x + fwdX * ahead, ty: me.y + fwdY * ahead, tz: me.z + 2, yaw: me.heading, pitch: 0.05, fov: 1.2, zoom: 1 });
cam.update(W, H);
check(cam.k > 0 && Math.hypot(cam.eyeX - me.x, cam.eyeY - me.y) < me.length * 0.5, 'the eye is inside the hull');
const count = (): number => { let n = 0; for (const q of fb.color) if ((q >> 16 & 255) > 30) n++; return n; };
fb.beginFrame(); fb.color.fill(0xff000000);
drawShields(fb, cam, stacks, w.shields, w.time, undefined, me);
const inside = count();
check(inside > 500, `the shell over the bow shows from the seat (${inside} pixels)`);
fb.color.fill(0xff000000);
drawGlassRipple(fb, cam, stacks, w.shields, me, w.time);
check(count() > 300, `and the ripple across the glass (${count()} pixels)`);

// --- A guest's mirror: the same from the hits it shows, no wire change.
console.log('a mirror');
const m = new World(models, stacks, { mirror: true });
const ms = m.ships.find((s) => !s.pilot) ?? spawn(m, C_FIGHTER, 2000, 2000);
ms.alive = true;
ms.shieldMax = ms.shield = 60;
Object.assign(ms.inst, { x: ms.x, y: ms.y, z: ms.z, flash: 0 });
hit(m, ms, 1);
check(!!m.shields.live(ms, m.time), 'a shielded hit on the mirror starts the shell');
check(ms.inst.flash === 0, 'with no white flash');
// The host's word: that hit took it down.
ms.shield = 0;
m.update(1 / 60);
sh = m.shields.live(ms, m.time);
check(!!sh && sh.broke >= 0, 'the mirror shatters it when the host says the shield is gone');
const mb = m.ships.find((s) => s !== ms && !s.pilot) ?? spawn(m, C_FIGHTER, 2400, 2000);
mb.alive = true;
mb.shield = 0;
mb.inst.flash = 0;
hit(m, mb, 1);
check(!m.shields.live(mb, m.time) && mb.inst.flash > 0, 'a bare hull on the mirror flashes white, no shell');

if (failures) { console.error(`${failures} FAILED`); process.exit(1); }
console.log('shield: OK');
