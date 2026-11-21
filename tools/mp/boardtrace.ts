/**
 * A trace of single-player boarding: a scripted boarder (walks the deck by the interior's own path
 * finding, shoots the crew, opens lockers and pods, hacks doors and the bridge, wrecks machines,
 * leaves or dies) on several ships, with and without the picture drawn, written out as lines of
 * the interior's state. Run before and after a change to boarding.ts that should leave single
 * player alone, and compare:
 *
 *   npm run trace:board                       writes .gallery/board-trace.txt
 *   npm run trace:board -- out.txt before.txt compares with an earlier one
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { ScriptInput } from '../gallery/common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { projectPoint } from '../../src/render/particles';
import { Boarding, type BoardingSetup } from '../../src/game/boarding';
import { TILE } from '../../src/game/boardingDeck';
import { addVoxelFile } from '../../src/game/shipModels';

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));

const W = 320, H = 180;
const fb = new FrameBuffer();
fb.resize(W, H);
const stacks = new StackRenderer(fb, new Camera());
const out: string[] = [];
const r2 = (v: number): number => Math.round(v * 100) / 100;

/* eslint-disable @typescript-eslint/no-explicit-any */
/** The boarder, wherever the interior keeps them. */
const me = (b: any): { x: number; y: number; yaw: number; hp: number; suit: number; dead: boolean } =>
  b.me ?? { x: b.px, y: b.py, yaw: b.pyaw, hp: b.hp, suit: b.suit, dead: b.dead };

type Goal = { kind: string; x: number; y: number; done: () => boolean; shoot?: boolean; use?: number };

function runCase(name: string, setup: BoardingSetup, draw: boolean, frames: number, order: string, tough = false, breachAt = -1): void {
  const b: any = new Boarding(setup);
  const input = new ScriptInput();
  const d = b.deck, path = new Int32Array(512);
  const goals: Goal[] = [];
  const cx = (i: number): number => ((i % d.W) + 0.5) * TILE, cy = (i: number): number => (((i / d.W) | 0) + 0.5) * TILE;
  for (const ch of order) {
    if (ch === 'l') for (const l of b.lockers) goals.push({ kind: 'locker', x: l.x, y: l.y, done: () => l.open, use: 3 });
    if (ch === 'p') for (const l of b.pods) goals.push({ kind: 'pod', x: l.x, y: l.y, done: () => l.open, use: 5 });
    if (ch === 'i' && b.item) goals.push({ kind: 'item', x: b.item.x, y: b.item.y, done: () => b.item.taken, use: 6 });
    if (ch === 'g') goals.push({ kind: 'log', x: b.consoleInst.x, y: b.consoleInst.y, done: () => b.logT > 0.5 && !b.logOpen, use: 7 });
    if ('0123'.includes(ch)) { const m = b.machines.find((q: any) => q.sys === +ch); if (m) goals.push({ kind: `machine${ch}`, x: m.x, y: m.y, done: () => m.wrecked, shoot: true }); }
    if (ch === 'b') goals.push({ kind: 'bridge', x: b.consoleInst.x, y: b.consoleInst.y, done: () => b.captured, use: 4 });
    if (ch === 'x') goals.push({ kind: 'exit', x: cx(d.hatch), y: cy(d.hatch), done: () => b.done, use: 1 });
  }
  let gi = 0, gt = 0;
  /** The walkable spot nearest a thing, and the next step toward it. */
  const toward = (x0: number, y0: number, gx: number, gy: number): [number, number, number] | null => {
    let best: [number, number, number] | null = null;
    for (let oy = -1; oy <= 1; oy++)
      for (let ox = -1; ox <= 1; ox++) {
        const tx = gx + ox * TILE, ty = gy + oy * TILE;
        if (b.tileAt(tx, ty) === b.tileAt(x0, y0)) return [gx, gy, 0];
        const n = b.findPath(x0, y0, tx, ty, path);
        if (n > 0 && (!best || n < best[2])) best = [cx(path[0]), cy(path[0]), n];
      }
    return best;
  };
  out.push(`== ${name}: deck ${d.W}x${d.H} rooms ${d.rooms.length} doors ${b.doors.length} crew ${b.crew.length} lockers ${b.lockers.length} pods ${b.pods.length} machines ${b.machines.length}`);
  const pp = { sx: 0, sy: 0, zc: 0, scale: 1 };
  for (let f = 0; f < frames && !b.done; f++) {
    input.held.clear();
    input.mouse = false;
    let mx = -100, my = -100;
    // (The reactor goes without the walk to it: the countdown, the run for the airlock and the blast are what is traced.)
    if (f === breachAt) b.hitMachine(3, 999);
    // (A boarder who cannot be shot down, to reach the far end of a big ship.)
    if (tough && !me(b).dead) { if (b.me) b.me.hp = 100; else b.hp = 100; }
    const p = me(b);
    while (gi < goals.length && (goals[gi].done() || gt > 3500)) { gi++; gt = 0; }
    gt++;
    const g = goals[gi];
    if (b.hack) {
      if (f % 5 === 0) input.hit.add(['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'][(b.hack.seq[b.hack.idx] + (f % 95 === 0 ? 1 : 0)) % 4]);
    } else if (b.logOpen) {
      if (f % 45 === 0) input.hit.add('KeyE');
    } else if (!p.dead) {
      let foe: any = null, fd = 75;
      for (const c of b.crew) {
        if (c.state >= 3) continue;
        const dd = Math.hypot(c.x - p.x, c.y - p.y);
        if (dd < fd && b.los(p.x, p.y, c.x, c.y)) { fd = dd; foe = c; }
      }
      let tx = p.x, ty = p.y, fire = false;
      if (foe) { tx = foe.x; ty = foe.y; fire = true; }
      else if (g) {
        let step = toward(p.x, p.y, g.x, g.y);
        if (!step) {
          // Behind a locked door: the nearest one that can be reached.
          for (const dr of b.doors) {
            if (!dr.locked) continue;
            const s2 = toward(p.x, p.y, dr.x, dr.y);
            if (s2 && (!step || s2[2] < step[2])) step = s2;
          }
        }
        if (step) { tx = step[0]; ty = step[1]; }
        if (g.shoot && Math.hypot(g.x - p.x, g.y - p.y) < 40 && b.los(p.x, p.y, g.x, g.y)) { tx = g.x; ty = g.y; fire = true; }
      }
      const dx = tx - p.x, dy = ty - p.y, dl = Math.hypot(dx, dy);
      if (dl > 0.8 && !(fire && dl < (draw ? 22 : 7))) {
        if (dx / dl > 0.35) input.held.add('KeyD');
        if (dx / dl < -0.35) input.held.add('KeyA');
        if (dy / dl > 0.35) input.held.add('KeyW');
        if (dy / dl < -0.35) input.held.add('KeyS');
        if (f % 400 > 330) input.held.add('ShiftLeft');
      }
      if (fire) {
        if (draw && projectPoint(b.cam, tx, ty, 9.5, pp)) { mx = pp.sx; my = pp.sy; input.mouse = true; }
        else input.held.add('Space');
      }
      if (f % 8 === 0 && b.prompt.startsWith('E') && (b.promptKind === 2 || (g && g.use === b.promptKind))) input.hit.add('KeyE');
    }
    b.update(1 / 60, input as never, mx, my);
    if (draw) { fb.beginFrame(); b.draw(fb, stacks, f / 60); }
    input.endFrame();
    if (f % 20 === 0) {
      let cs = 0, alive = 0;
      for (const c of b.crew) { cs += c.x * 1.3 + c.y * 0.7 + c.hp + c.state * 17 + c.yaw; if (c.state < 3) alive++; }
      let ps = 0;
      for (const k of b.pickups) ps += k.x + k.y + k.value + k.h;
      let bl = 0;
      for (let i = 0; i < b.blife.length; i++) if (b.blife[i] > 0) bl += b.bx[i] + b.by[i];
      const q = me(b);
      out.push(`${f} g${gi} ${r2(q.x)} ${r2(q.y)} ${r2(q.yaw)} hp ${r2(q.hp)} ${r2(q.suit)} ${q.dead ? 'D' : ''} crew ${alive} ${r2(cs)} pk ${b.pickups.length} ${r2(ps)} bolts ${r2(bl)} doors ${b.doors.filter((x: any) => x.locked).length} ${r2(b.doors.reduce((s: number, x: any) => s + x.open, 0))} mach ${b.machines.map((m: any) => r2(m.hp)).join(',')} fires ${b.fires.length} parts ${b.particles.count} over ${r2(b.overT)} alarm ${r2(Math.min(99, b.alarmT))} feed ${b.feed.map((l: any) => l.text).join('|')}`);
    }
  }
  out.push(`-- ${name}: done ${b.done} ${JSON.stringify(b.result)} at ${r2(me(b).x)} ${r2(me(b).y)}`);
}

runCase('frigate', { race: 0, cls: 4, label: 'HELIOS FRIGATE', seed: 1234, down: [], damage: 0.2 }, false, 9000, 'l012bx');
runCase('cruiser drawn', { race: 3, cls: 6, label: 'KORR CRUISER', seed: 99, down: ['engines'], damage: 0.5 }, true, 5000, 'l2bx');
runCase('destroyer breach', { race: 6, cls: 5, label: 'SCRAP DESTROYER', seed: 4242, down: [], damage: 0 }, false, 9000, 'lx', true, 700);
runCase('battlecruiser breach, lost', { race: 2, cls: 7, label: 'HIVE BATTLECRUISER', seed: 77, down: [], damage: 0.1 }, false, 9000, 'l', true, 500);
runCase('dreadnought', { race: 5, cls: 9, label: 'ARCHIVE DREADNOUGHT', seed: 31337, down: [], damage: 0.3 }, false, 7000, 'lp1b0x');
runCase('dreadnought, tough', { race: 8, cls: 9, label: 'CHORUS DREADNOUGHT', seed: 2718, down: ['shields'], damage: 0.6 }, false, 12000, 'p0b2lx', true);
runCase('derelict', { race: 4, cls: 6, label: 'LONG SILENCE', seed: 50123, down: ['engines', 'shields', 'weapons', 'reactor', 'bridge'], damage: 1, derelict: true, item: 'BLACK BOX', log: ['FIRST LINE OF THE LOG.', 'SECOND LINE.'], stripped: 0.5 }, false, 7000, 'ilpgx');
runCase('derelict drawn', { race: 1, cls: 4, label: 'PALE WAKE', seed: 50999, down: ['engines', 'shields', 'weapons', 'reactor', 'bridge'], damage: 1, derelict: true, stripped: 0 }, true, 2500, 'lpx');

const text = out.join('\n') + '\n';
const [outFile = '.gallery/board-trace.txt', against] = process.argv.slice(2);
writeFileSync(outFile, text);
console.log(`${outFile}: ${out.length} lines, sha1 ${createHash('sha1').update(text).digest('hex')}`);
if (against) {
  const a = text.split('\n'), c = readFileSync(against, 'utf8').split('\n');
  const i = a.findIndex((l, k) => l !== c[k]);
  if (i < 0 && a.length === c.length) console.log(`OK: the same as ${against}.`);
  else { console.log(`DIFFERENT from ${against} at line ${i + 1}:\n  now:    ${a[i]}\n  before: ${c[i]}`); process.exitCode = 1; }
}
