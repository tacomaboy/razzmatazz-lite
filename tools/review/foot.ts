/**
 * The on-foot review's checks (docs/review-foot.md): each bug found in boarding, the hive and the bugs,
 * held down by a check that failed before its fix.
 *
 *   npx rolldown tools/review/foot.ts --file .gallery/rv-foot.mjs --platform node && node .gallery/rv-foot.mjs
 */
import { readdirSync, readFileSync } from 'node:fs';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { World, type Ship } from '../../src/game/world';
import { K_LANCER } from '../../src/game/bugs';
import { Boarding, type Avatar } from '../../src/game/boarding';
import { surfaceIndexOf } from '../../src/world/surface';
import { rect } from '../../src/ui/scenes/kit';

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));
{
  let s = 777;
  Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

let failures = 0;
const check = (ok: boolean, msg: string): void => { if (!ok) { failures++; console.error(`FAIL: ${msg}`); } else console.log(`  ok  ${msg}`); };

// ---- a lancer lets go of prey it cannot have --------------------------------------------------------
// (MEDIUM: it kept a pilot who had gone down into the hive, landed or boarded a ship as its prey for ever,
// circling and diving on the empty spot, while the rest of the party flew by untouched.)
console.log('A lancer and a pilot gone from the sky:');
{
  const fb = new FrameBuffer();
  fb.resize(320, 180);
  const w = new World(buildModels(), new StackRenderer(fb, new Camera()), {});
  w.npcSpecials = false;
  w.loadSector(surfaceIndexOf(2, 'LUMEN SHARD'), false);
  w.bugs.ambient = false;
  for (const s of w.ships) if (!s.pilot) s.alive = false;
  const me = w.host, p = me.ship;
  p.x = 3000; p.y = 3000; p.vx = p.vy = 0;
  const ln = w.bugs.spawn(K_LANCER, 3100, 3000);
  ln.target = p;
  w.bugs.think(ln, 1 / 60);
  check(ln.target === p, 'it keeps a pilot in the sky as its prey');
  // Into the hive (berthed): out of every bug's reach.
  me.hiveSeq.phase = 1;
  for (let k = 0; k < 5; k++) w.bugs.think(ln, 1 / 60);
  check((ln.target as Ship | null) !== p, 'it lets go of a pilot gone down into the hive');
  me.hiveSeq.phase = 0;
  ln.target = p;
  p.stowed = true;
  w.bugs.think(ln, 1 / 60);
  check((ln.target as Ship | null) !== p, 'and of a ship stowed aboard a friend\'s');
}

// ---- a shared interior: a lock won by a guest while the host's own boarder is at its panel --------------
type In = {
  me: Avatar; crew: { state: number }[]; hack: { door: number } | null; alarmT: number; capturedBy: number;
  consoleInst: { x: number; y: number }; doors: { x: number; y: number; locked: boolean }[];
  startHack(door: number, len: number): void; hackDone(av: Avatar, door: number): void; hackFail(av: Avatar, door: number): void;
  takeEvents(): { e: (number | string)[] }[];
};
const inside = (b: Boarding): In => b as unknown as In;
const SETUP = { race: 2, cls: 6, label: 'TEST', seed: 4242, down: [], damage: 0 };

console.log('A shared interior, two at one lock:');
{
  // (LOW: the host's boarder finished the console hack after a guest had taken the bridge: a second
  // "bridge taken" or capture, the capture credited again to the host. The door's lock likewise.)
  const host = new Boarding({ ...SETUP, party: 2 }, { shared: true });
  const hi = inside(host);
  const mine = host.join(1, 'HOST', 0xffd040, true);
  const guest = host.join(7, 'GUEST', 0x40c0ff, false);
  for (const c of hi.crew) c.state = 4;
  guest.x = hi.consoleInst.x; guest.y = hi.consoleInst.y + 4;
  mine.x = hi.consoleInst.x + 3; mine.y = hi.consoleInst.y + 4;
  hi.startHack(-1, 8);
  hi.takeEvents();
  host.act(7, 'hackOk', -1, 0);
  check(hi.capturedBy === 7, 'the guest\'s hack takes her (theirs)');
  check(hi.hack === null, 'and the host\'s own panel on the console closes');
  hi.hackDone(mine, -1);
  const caps = hi.takeEvents().filter((x) => x.e[0] === 'C').length;
  check(caps === 1 && hi.capturedBy === 7, `a late second hack takes nothing again (${caps} captures told, by ${hi.capturedBy})`);

  const h2 = new Boarding({ ...SETUP, party: 2 }, { shared: true });
  const i2 = inside(h2);
  const m2 = h2.join(1, 'HOST', 0xffd040, true);
  const g2 = h2.join(7, 'GUEST', 0x40c0ff, false);
  const k = i2.doors.findIndex((d) => d.locked);
  if (k < 0) check(false, 'a locked door aboard');
  else {
    const dr = i2.doors[k];
    g2.x = m2.x = dr.x; g2.y = m2.y = dr.y + 3;
    i2.startHack(k, 5);
    i2.takeEvents();
    h2.act(7, 'hackOk', k, 0);
    check(!dr.locked && i2.hack === null, 'a door a guest opened closes the host\'s panel on it');
    i2.hackDone(m2, k);
    const opened = i2.takeEvents().filter((x) => x.e[0] === 'U').length;
    check(opened === 1, `and is opened once (${opened})`);
  }
}

console.log('A failed hack under a breached reactor:');
{
  // (LOW: a failed hack set the alarm to six seconds, cutting short the breached reactor's, which runs to the end.)
  const b = new Boarding(SETUP);
  const bi = inside(b);
  const k = bi.doors.findIndex((d) => d.locked);
  bi.alarmT = 1e9;
  bi.hackFail(bi.me, k);
  check(bi.alarmT > 100, `the reactor's alarm keeps going (${bi.alarmT.toFixed(0)} s)`);
}

console.log('The scenes\' painting kit:');
{
  // (LOW, latent: a rect wholly off the left edge on row 0 filled to a negative end, which counts back from the
  // end of the surface: nearly the whole picture painted over.)
  const s = { width: 16, height: 8, color: new Uint32Array(16 * 8) };
  rect(s, -10, 0, 5, 1, 0xff0000ff);
  rect(s, 20, 2, 5, 2, 0xff0000ff);
  check(s.color.every((v) => v === 0), 'a rect wholly off the surface paints nothing');
  rect(s, -3, 0, 5, 1, 0xff00ff00);
  check(s.color[0] === 0xff00ff00 && s.color[1] === 0xff00ff00 && s.color[2] === 0 && s.color[16] === 0, 'one partly off is clipped to what is on it');
}

if (failures) {
  console.error(`${failures} check(s) failed`);
  process.exit(1);
}
console.log('OK: on-foot review checks pass');
