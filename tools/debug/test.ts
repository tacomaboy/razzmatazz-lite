import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { savePng } from '../gallery/common';
import { DebugTrigger } from '../../src/game/debug';
import type { Avatar } from '../../src/game/boarding';
import { battCap } from '../../src/game/gear';
import { buildModels } from '../../src/game/models';
import { C_FIGHTER, C_FRIGATE, R_NADIR } from '../../src/game/races';
import { addVoxelFile } from '../../src/game/shipModels';
import { W_MISSILE, W_RAIL } from '../../src/game/weapons';
import { World, type Ship } from '../../src/game/world';
import { Camera } from '../../src/render/camera';
import { FrameBuffer } from '../../src/render/framebuffer';
import { StackRenderer } from '../../src/render/stack';
import { DebugMenu } from '../../src/ui/debugMenu';
import { beginUi, hitAt, hitRects } from '../../src/ui/menus';

for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));

const fb = new FrameBuffer();
fb.resize(320, 180);
const stacks = new StackRenderer(fb, new Camera()), models = buildModels();
const w = new World(models, stacks, { multiplayer: true });
const p = w.host, guest = w.addPilot({ name: 'GUEST', race: 0, cls: C_FIGHTER });
const menu = new DebugMenu(), trigger = new DebugTrigger();
let time = 100;

function keys(codes: string[], gap = 100, allowed = w.canDebug(w.local)): boolean {
  return codes.some((code) => trigger.key(code, false, time += gap, allowed));
}

const sequence = ['Backquote', 'Backquote', 'Backquote', 'Enter'];
assert(!keys(['Backquote', 'Backquote', 'Enter']));
assert(!keys(['Backquote', 'Backquote', 'ArrowDown', 'Backquote', 'Enter']));
assert(!keys([...sequence.slice(0, 3), ...sequence.slice(2)]));
assert(!keys(sequence, 1100));
assert(!keys(sequence, 100, w.canDebug(guest)));
trigger.key('Backquote', false, time += 100, true);
assert(!trigger.key('Backquote', true, time += 100, true));
assert(!trigger.key('Backquote', true, time += 100, true));
assert(!keys(['Enter']));
// Typing ~ presses SHIFT before each backquote: the chord still opens, held or not.
assert(keys(['ShiftLeft', 'Backquote', 'ShiftLeft', 'Backquote', 'ShiftRight', 'Backquote', 'Enter']));
assert(keys(['ShiftLeft', 'Backquote', 'Backquote', 'Backquote', 'Enter']));

function press(code: string): void {
  menu.handle({ wheel: 0, pressed: (key) => key === code }, null);
}

function draw(): void {
  fb.beginFrame();
  beginUi({ x: -100, y: -100, click: false });
  menu.draw(fb);
}

function pick(...indices: number[]): void {
  for (const i of indices) {
    draw();
    const hit = hitRects().find((r) => hitAt(r.x + 2, r.y + 2) === `debug:row:${i}`);
    assert(hit, `row ${i} should be visible`);
    menu.handle({ wheel: 0, pressed: () => false }, hitAt(hit.x + 2, hit.y + 2));
  }
}

function show(): void {
  assert(keys(sequence));
  assert(menu.show(w));
  assert(w.debugPaused);
}

const gallery = process.argv.includes('--gallery');
function shot(name: string): void {
  if (!gallery) return;
  draw();
  savePng('debug', name, fb.color, fb.width, fb.height, 3);
}

// The docked pilot can open and dismiss DEBUG without losing a berth or advancing the world.
w.dock(p, w.stations[0]);
const before = w.time, st = p.docked, credits = p.credits, story = w.story.snapshot();
show();
shot('00-debug');
w.update(1);
assert.equal(w.time, before);
press('ArrowDown');
press('Enter');
shot('01-sector');
press('Escape');
assert(!menu.open && !w.debugPaused && p.docked === st);

// A fresh hull, including when replacing the same class and keeping the rest of the pilot.
p.ship.hull = p.ship.shield = p.ship.boost = p.fuel = p.gear.charge = 1;
show();
pick(0, R_NADIR, C_FIGHTER);
assert(!menu.open && !p.docked);
assert.equal(p.ship.race, R_NADIR);
assert.equal(p.ship.cls, C_FIGHTER);
assert.equal(p.ship.hull, p.ship.hullMax);
assert.equal(p.ship.shield, p.ship.shieldMax);
assert.equal(p.ship.boost, p.ship.boostMax);
assert.equal(p.fuel, p.fuelMax);
assert.equal(p.gear.charge, battCap(p.gear));
assert.equal(p.credits, credits);
assert.deepEqual(w.story.snapshot(), story);

p.fuel = 2;
show();
pick(1, 1);
assert.equal(w.sectorIndex, 1);
assert.equal(p.fuel, 2);
assert(!p.docked && !guest.docked && w.ships.includes(guest.ship));
assert(Math.hypot(p.ship.x - w.stations[0].x, p.ship.y - w.stations[0].y) < w.stations[0].dockRange + 2200);
assert.deepEqual(w.story.snapshot(), story);

show();
pick(2, 0, W_RAIL, 2);
pick(2, W_MISSILE, 1);
pick(3, 3);
assert.deepEqual(p.ship.fixed[0], { weapon: W_RAIL, tier: 3 });
assert.deepEqual(p.ship.debugRack, { weapon: W_MISSILE, tier: 2 });
assert.equal(p.ship.upgrades[0], 3);
assert.equal(p.credits, credits);
shot('02-weapons');
press('Escape');
const restored = new World(models, stacks);
restored.loadState(w.saveState());
assert.deepEqual(restored.host.fitsState(), p.fitsState());

show();
const from = new Set(w.ships);
pick(3, 0, 2);
const enemies = w.ships.filter((s) => !from.has(s));
assert.equal(enemies.length, 3);
for (const s of enemies) {
  assert.equal(s.cls, C_FIGHTER);
  assert(w.hostile(p.ship, s) && s.target === p.ship);
  assert((s.x - p.ship.x) * Math.sin(p.ship.heading) + (s.y - p.ship.y) * Math.cos(p.ship.heading) > 0);
}

show();
pick(5, 6, 7);
assert(p.debugGod && p.debugInfinite);
assert.equal(p.credits, credits + 100000);
assert.equal(p.fuel, p.fuelMax);
press('Escape');
const hp = p.ship.hull, shield = p.ship.shield;
const harm = w as unknown as { damage(s: Ship, dmg: number, x: number, y: number, z: number, attacker: Ship): void };
harm.damage(p.ship, 25, p.ship.x, p.ship.y, p.ship.z, enemies[0]);
assert.equal(p.ship.hull, hp);
assert.equal(p.ship.shield, shield);
show();
pick(5);
press('Escape');
harm.damage(p.ship, 25, p.ship.x, p.ship.y, p.ship.z, enemies[0]);
assert(p.ship.hull < hp || p.ship.shield < shield);

const mirror = new World(models, stacks, { mirror: true, multiplayer: true });
assert(!menu.show(mirror));
assert(!keys(sequence, 100, mirror.canDebug(mirror.local)));
assert(!w.debugCredits(guest));
assert(!mirror.debugShip(mirror.local, R_NADIR, C_FIGHTER));

// A newly spawned wreck uses the same ship introduction on a mirror and is boardable there.
const [wreck] = w.debugSpawn(p, { type: 'derelict' }, 1);
const seenWreck = mirror.mirrorShip(w.shipWire(wreck));
assert(seenWreck.derelict && mirror.boardable(mirror.local, seenWreck));

show();
pick(5);
pick(4, 0);
assert(!menu.open && !w.debugPaused);
assert.equal(p.boardSeq.phase, 3);
assert.equal(p.boardSeq.ship?.cls, C_FRIGATE);
assert(p.boarding && p.boarding === p.boardSeq.ship?.raid);
const avatar = p.boarding.avatar(p.id);
assert(avatar);
const deck = p.boarding as unknown as { hitPlayer(av: Avatar, dmg: number): void; lifeSupport(av: Avatar, dt: number): void };
assert.equal(avatar.charge, battCap(p.gear));
deck.hitPlayer(avatar, 300);
assert.equal(avatar.hp, 100);
avatar.suit = 0;
avatar.suitT = 5;
deck.lifeSupport(avatar, 0.05);
assert(avatar.suit > 0);
assert.equal(avatar.charge, battCap(p.gear));
console.log('OK: DEBUG trigger, pause, ship, sector, weapons, enemies, boarding, toggles and host authority.');
