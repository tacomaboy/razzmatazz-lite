import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import '../gallery/common';
import { CameraRig, readSpaceView, writeSpaceView, VIEW_FIRST, VIEW_ISO, VIEW_THIRD, VIEW_TOP } from '../../src/game/cameraRig';
import { buildModels } from '../../src/game/models';
import { clearResume, latestResume, markResumeSession, saveResume } from '../../src/game/resume';
import { SLOTS, writeSave } from '../../src/game/save';
import { addVoxelFile } from '../../src/game/shipModels';
import { World } from '../../src/game/world';
import { Camera } from '../../src/render/camera';
import { FrameBuffer } from '../../src/render/framebuffer';
import { StackRenderer } from '../../src/render/stack';
import { SURFACE_BASE } from '../../src/world/surface';

class MemoryStorage {
  private readonly entries = new Map<string, string>();
  getItem(key: string): string | null { return this.entries.get(key) ?? null; }
  setItem(key: string, value: string): void { this.entries.set(key, value); }
  removeItem(key: string): void { this.entries.delete(key); }
}

const local = new MemoryStorage();
Object.defineProperty(globalThis, 'localStorage', { value: local, configurable: true });
Object.defineProperty(globalThis, 'sessionStorage', { value: new MemoryStorage(), configurable: true });

for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));
const fb = new FrameBuffer();
fb.resize(320, 180);
const models = buildModels(), stacks = new StackRenderer(fb, new Camera());
const w = new World(models, stacks), me = w.local;
const slotKeys = SLOTS.map((s) => `razz.save.${s}`);
for (const slot of SLOTS) assert(writeSave(slot, { ...w.saveState(), at: 1 }));
const slots = slotKeys.map((k) => local.getItem(k));

function reload(world: World): World {
  assert(saveResume(world));
  const d = latestResume();
  assert(d);
  const out = new World(models, stacks);
  out.loadState(d, d.motion);
  return out;
}

for (const sector of [1, SURFACE_BASE]) {
  assert(w.debugSector(me, sector));
  Object.assign(me.ship, { heading: 1.2, vx: 95, vy: -40, angVel: 0.14, z: w.surface ? 70 : 0 });
  const restored = reload(w);
  const pose = ({ x, y, z, heading, vx, vy, angVel }: typeof me.ship): number[] => [x, y, z, heading, vx, vy, angVel];
  assert.equal(restored.sectorIndex, sector);
  assert.equal(restored.local.docked, null);
  assert.deepEqual(pose(restored.local.ship), pose(me.ship));
}

assert(w.debugSector(me, 1));
const base = w.stations.find((s) => !s.planet && !s.hidden);
assert(base);
w.dock(me, base);
const port = reload(w);
assert.equal(port.sectorIndex, w.sectorIndex);
assert.equal(port.local.docked?.index, base.index);
assert.equal(port.local.dockSeq.st, port.local.docked);
let autosaves = 0;
port.onAutosave = () => { autosaves++; };
for (let i = 0; i < 60; i++) port.update(1 / 60);
assert.equal(autosaves, 0, 'reopening the port leaves the autosave alone');
port.undock(port.local);
assert(port.local.dockSeq.phase < 0, 'the restored berth can launch');

const guest = new World(models, stacks, { mirror: true });
assert.equal(saveResume(guest), false);
const host = new World(models, stacks, { multiplayer: true });
assert.equal(saveResume(host), false);
markResumeSession(true);
assert.equal(latestResume(), null, 'a guest refresh goes to the title even with a solo snapshot in storage');
markResumeSession(false);
const resume = latestResume();
assert(resume);
assert.deepEqual(slotKeys.map((k) => local.getItem(k)), slots);
assert(writeSave('2', { ...w.saveState(), at: resume.at }));
assert.equal(latestResume(), null, 'a tied slot takes precedence');
assert(writeSave('2', { ...w.saveState(), at: resume.at + 1 }));
assert.equal(latestResume(), null, 'a newer slot takes precedence');
clearResume();
assert.equal(local.getItem('razz.resume'), null);

assert.equal(readSpaceView(false), VIEW_THIRD);
assert.equal(readSpaceView(true), VIEW_ISO);
local.setItem('razz.spaceView', '');
assert.equal(readSpaceView(false), VIEW_THIRD);
const rig = new CameraRig(me.ship);
rig.onModeChosen = writeSpaceView;
rig.setMode(VIEW_TOP);
rig.followDrive(true);
assert.equal(rig.mode, VIEW_FIRST);
assert.equal(readSpaceView(true), VIEW_TOP);
rig.followDrive(false);
rig.followSeam(0);
assert.equal(rig.mode, VIEW_THIRD);
assert.equal(readSpaceView(false), VIEW_TOP);
rig.restoreMode(readSpaceView(false), me.ship);
assert.deepEqual(rig.weight, [1, 0, 0, 0]);
rig.setMode(VIEW_THIRD);
rig.zoomTarget = 3;
rig.zoomBy(1.1);
assert.equal(readSpaceView(false), VIEW_FIRST);
rig.zoomBy(0.9);
assert.equal(readSpaceView(true), VIEW_THIRD);

console.log('OK: refresh snapshots, save slot isolation, co-op exclusion and space camera preferences');
