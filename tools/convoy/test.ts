/**
 * Convoy jumps for escorts (docs/convoy.md), in a real headless World:
 *   - with her in convoy range the jump costs no fuel and sets no cooldown, and she arrives beside the pilot;
 *   - out of range it is an ordinary warp and she is left;
 *   - interdictions by plan (one; two) pull the convoy out partway with the raiders round it; the jump resumes after;
 *   - each ambush once, whether jumped or flown; the contract completes when she makes port;
 *   - Mara's run by jump; a guest's own convoy over a MemoryNet session (the host decides);
 *   - a whole escort contract by convoy against the same run by thrust.
 *
 *   npx rolldown tools/convoy/test.ts --file .gallery/convoy.mjs --platform node && node .gallery/convoy.mjs
 */
import { readdirSync, readFileSync } from 'node:fs';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { CONVOY_RANGE, World, type Controls, type Pilot, type Ship, type Station, type WarpTarget } from '../../src/game/world';
import type { Mission } from '../../src/game/economy';
import { SECTORS } from '../../src/world/sector';
import { C_FIGHTER, R_HELIOS } from '../../src/game/races';
import { MemoryNet } from '../../src/net/memory';
import { GuestSession, HostSession } from '../../src/net/session';
import { BEAT_MS } from '../../src/net/protocol';

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));
{
  let s = 777;
  Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

let failures = 0;
const check = (ok: boolean, msg: string): void => { if (!ok) { failures++; console.error(`FAIL: ${msg}`); } else console.log(`  ok  ${msg}`); };
const note = (msg: string): void => console.log(`      ${msg}`);
/* eslint-disable @typescript-eslint/no-explicit-any */

const fb = new FrameBuffer();
fb.resize(320, 180);
const models = buildModels();
const stacks = new StackRenderer(fb, new Camera());
const DT = 1 / 60;

function quiet(w: World): void {
  const h = w as any;
  h.raidTimer = h.distressTimer = h.trafficTimer = 1e9;
  w.bugs.ambient = false;
  for (const q of w.ships) if (!q.pilot) q.alive = false;
}
/** Keep the party's hulls (pilots and escorts) full: these runs are about the drive, not the fight. */
function keep(w: World): void {
  for (const q of w.ships) if (q.alive && (q.pilot || q.escortOf || q.tag === 'vip')) { q.hull = q.hullMax; q.shield = q.shieldMax; }
}
function tick(w: World, sec: number, until?: () => boolean): number {
  let t = 0;
  for (let i = 0; i < Math.round(sec * 60); i++) { keep(w); w.update(DT); t += DT; if (until?.()) break; }
  return t;
}
const raiders = (w: World): Ship[] => w.ships.filter((s) => s.alive && s.role === 3 && !s.pilot);
const clearRaiders = (w: World): void => { for (const s of raiders(w)) s.alive = false; };
const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);
const put = (s: Ship, x: number, y: number): void => { s.x = x; s.y = y; s.vx = s.vy = 0; s.angVel = 0; };

/** A fresh world in sector `si`, Razz free in space. */
function world(si: number): World {
  const w = new World(models, stacks);
  w.npcSpecials = false;
  w.story.complete = true;
  if (w.sectorIndex !== si) w.loadSector(si, false);
  if (w.host.docked || w.host.berthed) w.undock(w.host);
  w.update(DT);
  quiet(w);
  w.host.fuel = w.host.fuelMax;
  w.host.warpCool = 0;
  return w;
}
const ports = (w: World): Station[] => w.stations.filter((s) => s.lawful && !s.planet);
/** A pair of ports whose route plans `n` ambushes (the longest such route). */
function route(w: World, n: number): [Station, Station] | null {
  let best: [Station, Station] | null = null, bd = 0;
  for (const a of ports(w)) for (const b of ports(w)) {
    if (a === b) continue;
    const d = dist(a, b);
    if (w.escortPlan(d).ambushes === n && d > bd) { bd = d; best = [a, b]; }
  }
  return best;
}
/** Sign `pilot` for an escort from a to b; her freighter holds off a, and the pilot is put beside her. */
function sign(w: World, pilot: Pilot, a: Station, b: Station, beside = true): Ship {
  const m: Mission = { kind: 'escort', title: 'ESCORT', sector: w.sectorIndex, giver: w.stations.indexOf(a), target: w.stations.indexOf(b), good: 0, qty: 0, count: 0, progress: 0, reward: 500, standing: 2, done: false, failed: false };
  a.missions.push(m);
  w.acceptMission(pilot, a, a.missions.length - 1);
  const f = w.ships.find((s) => s.alive && s.escortOf === m)!;
  if (beside) put(pilot.ship, f.x - 400, f.y);
  return f;
}
/** Warp to `t` and run until the drive is idle again; the seconds it took. */
function jump(w: World, pilot: Pilot, t: WarpTarget): number {
  w.startWarp(pilot, t);
  if (pilot.warp.phase === 0) return -1;
  return tick(w, 60, () => pilot.warp.phase === 0);
}
const convoyTo = (w: World, pilot: Pilot): WarpTarget => w.warpTargets(pilot)[0];

// ---- 1. In range: no fuel, no cooldown, she arrives beside -------------------------------------------
console.log(`Convoy jump (range ${CONVOY_RANGE}):`);
{
  const w = world(0);
  const [a, b] = route(w, 1)!;
  const f = sign(w, w.host, a, b);
  f.ambushes = 9; // (no ambushes on this one: the drive alone)
  w.host.warpCool = 7; // a cooldown from the pilot's own last jump does not hold the client's drive
  const t = convoyTo(w, w.host);
  check(t.label === `CONVOY TO ${b.def.name}`, `the nav menu offers ${t.label} first`);
  check(w.warpFuel(w.host, t) === 0 && w.warpBlock(w.host, t) === '', 'in range: no fuel to pay, and a cooling drive does not block it');
  const fuel = w.host.fuel;
  w.startWarp(w.host, t);
  check(w.host.warp.convoy === f && !f.holding, 'the convoy forms (she stops holding off the station)');
  tick(w, 2);
  check(dist(f, a) < 700 && Math.hypot(f.vx, f.vy) < 80, 'she holds with the pilot while the drive aligns and charges');
  const secs = tick(w, 60, () => w.host.warp.phase === 0);
  const p = w.host.ship;
  check(w.host.fuel === fuel && w.host.warpCool <= 7, `no fuel spent (${fuel} -> ${w.host.fuel}) and no cooldown set (${w.host.warpCool.toFixed(1)})`);
  check(dist(p, b) < b.dockRange + 1200, 'the pilot arrives at her destination');
  check(f.alive && dist(f, p) < p.half + f.half + 400, `she arrives beside the pilot (${Math.round(dist(f, p))} apart) in ${secs.toFixed(1)} s`);
  // She makes port and the contract pays.
  const m = f.escortOf!, cr = w.host.credits;
  tick(w, 60, () => m.done);
  check(m.done && !m.failed && w.host.credits > cr, 'she makes port at the destination: the contract completes');
}

// ---- 2. Out of range: an ordinary warp, she is left ---------------------------------------------------
console.log('Out of range:');
{
  const w = world(0);
  const [a, b] = route(w, 1)!;
  const f = sign(w, w.host, a, b, false);
  put(w.host.ship, f.x - (CONVOY_RANGE + 1500), f.y);
  const t = convoyTo(w, w.host);
  const need = w.warpFuel(w.host, t), fuel = w.host.fuel;
  check(need > 0, `out of range the jump costs the pilot fuel (${need})`);
  const fx = f.x, fy = f.y;
  jump(w, w.host, t);
  check(w.host.fuel === fuel - need && w.host.warpCool > 0, 'an ordinary warp: fuel spent and the drive cooling');
  check(Math.hypot(f.x - fx, f.y - fy) < 300 && dist(f, w.host.ship) > 3000, 'she is left where she was');
  tick(w, 2);
  check(f.holding || f.lagging, 'and waits for the pilot, as before');
}

// ---- 3. Interdictions by plan -------------------------------------------------------------------------
for (const n of [1, 2]) {
  console.log(`Interdictions (a ${n}-ambush route):`);
  let w: World | null = null, r: [Station, Station] | null = null;
  for (let si = 0; si < SECTORS.length && !r; si++) { w = world(si); r = route(w, n); }
  if (!w || !r) { check(false, `a sector with a ${n}-ambush route`); continue; }
  const [a, b] = r;
  const f = sign(w, w.host, a, b);
  const plan = w.escortPlan(dist(a, b));
  const total = dist(a, b);
  const gone = (): number => 1 - dist(f, b) / total;
  const want = n === 1 ? [0.5] : [0.33, 0.66];
  for (let k = 0; k < n; k++) {
    jump(w, w.host, convoyTo(w, w.host));
    const gang = raiders(w);
    check(f.ambushes === k + 1 && dist(w.host.ship, b) > b.dockRange + 2000, `jump ${k + 1}: CONVOY INTERDICTED short of ${b.def.name} at ${gone().toFixed(2)} of the route (plan ${want[k]})`);
    check(Math.abs(gone() - want[k]) < 0.08, `  pulled out at about ${want[k]} of the way`);
    check(gang.length === plan.size && gang.every((g) => dist(g, f) < 1400), `  ${gang.length} raiders (plan ${plan.size}) round the convoy`);
    check(gang.filter((g) => g.target === w!.host.ship).length === Math.floor(plan.size / 2), '  half of them go for the pilot');
    check(dist(f, w.host.ship) < w.host.ship.half + f.half + 400, '  she is beside the pilot');
    clearRaiders(w);
    tick(w, 0.5);
  }
  const secs = jump(w, w.host, convoyTo(w, w.host));
  check(secs > 0 && f.ambushes === n && raiders(w).length === 0 && dist(w.host.ship, b) < b.dockRange + 1200, `the jump resumes after and goes through clean to ${b.def.name}`);
  const m = f.escortOf!;
  tick(w, 60, () => m.done);
  check(m.done, 'and she makes port: contract complete');
}

// ---- 4. Each ambush once, flown or jumped -------------------------------------------------------------
console.log('Each ambush once, whether flown or jumped:');
{
  let w: World | null = null, r: [Station, Station] | null = null;
  for (let si = 0; si < SECTORS.length && !r; si++) { w = world(si); r = route(w, 2); }
  if (w && r) {
    const [a, b] = r;
    const f = sign(w, w.host, a, b);
    // Fly her (and the pilot beside her) past the first ambush.
    f.holding = false;
    const at = 0.4;
    put(f, a.x + (b.x - a.x) * at, a.y + (b.y - a.y) * at);
    put(w.host.ship, f.x - 300, f.y);
    tick(w, 1);
    check(f.ambushes === 1 && raiders(w).length > 0, 'flying past a third of the way springs the first ambush');
    clearRaiders(w);
    put(w.host.ship, f.x - 300, f.y);
    jump(w, w.host, convoyTo(w, w.host));
    check(f.ambushes === 2 && raiders(w).length > 0, 'the convoy jump is interdicted only by the second');
    clearRaiders(w);
    jump(w, w.host, convoyTo(w, w.host));
    check(f.ambushes === 2 && raiders(w).length === 0 && dist(w.host.ship, b) < b.dockRange + 1200, 'and the rest of the way is clear');
    // The other way round: a jump takes the first, flying on takes only the second.
    const w2 = world(w.sectorIndex);
    const f2 = sign(w2, w2.host, w2.stations[w.stations.indexOf(a)], w2.stations[w.stations.indexOf(b)]);
    jump(w2, w2.host, convoyTo(w2, w2.host));
    check(f2.ambushes === 1, 'jumped: the first ambush is an interdiction');
    clearRaiders(w2);
    const b2 = f2.dest!;
    put(f2, f2.home!.x + (b2.x - f2.home!.x) * 0.45, f2.home!.y + (b2.y - f2.home!.y) * 0.45);
    put(w2.host.ship, f2.x - 300, f2.y);
    tick(w2, 1);
    check(f2.ambushes === 1, 'flying on, the first does not come again');
    put(f2, f2.home!.x + (b2.x - f2.home!.x) * 0.7, f2.home!.y + (b2.y - f2.home!.y) * 0.7);
    put(w2.host.ship, f2.x - 300, f2.y);
    tick(w2, 1);
    check(f2.ambushes === 2 && raiders(w2).length > 0, 'flying past two thirds springs the second, once');
  } else check(false, 'a sector with a 2-ambush route');
}

// ---- 5. A whole contract: by convoy against by thrust -------------------------------------------------
console.log('A whole escort contract, start to finish:');
{
  const run = (byJump: boolean): number => {
    const w = world(0);
    const [a, b] = route(w, 1)!;
    const f = sign(w, w.host, a, b);
    const m = f.escortOf!;
    let t = 0;
    const p = w.host.ship;
    for (let i = 0; i < 60 * 900 && !m.done && !m.failed; i++) {
      // The fights are not counted either way: raiders are gone as they come.
      clearRaiders(w);
      if (byJump) {
        if (w.host.warp.phase === 0 && !w.host.berthed) {
          const ct = convoyTo(w, w.host);
          if (!w.warpBlock(w.host, ct)) w.startWarp(w.host, ct);
        }
      } else {
        // The pilot flies alongside her the whole way (she sets the pace).
        if (!f.holding) { p.x = f.x - 250; p.y = f.y; p.vx = f.vx; p.vy = f.vy; }
        else put(p, f.x - 400, f.y);
      }
      keep(w);
      w.update(DT);
      t += DT;
    }
    note(`${byJump ? 'convoy' : 'thrust'}: ${a.def.name} -> ${b.def.name} (${Math.round(dist(a, b))} u): ${m.done ? 'paid' : 'NOT DONE'} in ${t.toFixed(1)} s`);
    return m.done ? t : Infinity;
  };
  const thrust = run(false), convoy = run(true);
  check(convoy < thrust * 0.5, `by convoy ${convoy.toFixed(0)} s, by thrust ${thrust.toFixed(0)} s`);
}

// ---- 6. Mara's run by jump ----------------------------------------------------------------------------
console.log("Mara's run:");
{
  const w = world(0);
  const ok = w.spawnStoryShips('vip');
  const v = w.ships.find((s) => s.alive && s.tag === 'vip');
  check(ok && !!v, 'the LANTERN holds off Kestrel Haven');
  if (v) {
    put(w.host.ship, v.x - 400, v.y);
    const t = convoyTo(w, w.host);
    check(t.label === 'CONVOY TO SHIPYARD DELTA' && w.warpFuel(w.host, t) === 0, `the host is offered ${t.label}, on her drive`);
    const fuel = w.host.fuel;
    jump(w, w.host, t);
    const gang = raiders(w);
    check(v.ambushes === 1 && gang.length > 0 && gang.every((g) => g.label.startsWith('COMBINE INTERCEPTOR')), `her interceptors are an interdiction (${gang.length} COMBINE INTERCEPTORS)`);
    const plan = w.escortPlan(dist(v.home!, v.dest!));
    for (let k = 0; k < 4 && dist(w.host.ship, v.dest!) > v.dest!.dockRange + 1200; k++) {
      clearRaiders(w);
      jump(w, w.host, convoyTo(w, w.host));
    }
    check(v.ambushes === plan.ambushes, `each of her ${plan.ambushes} interceptions came once`);
    check(w.host.fuel === fuel && dist(w.host.ship, v.dest!) < v.dest!.dockRange + 1200 && dist(v, w.host.ship) < w.host.ship.half + v.half + 400, 'jumped on to Shipyard Delta, side by side, no fuel spent');
    clearRaiders(w);
    let arrived = false;
    const on = w.story.onEvent.bind(w.story);
    w.story.onEvent = (e: any) => { if (e === 'arrived') arrived = true; return on(e); };
    tick(w, 60, () => !v.alive);
    check(arrived, 'she makes port: the story hears she arrived');
    // A death in the charge: the convoy breaks off cleanly (the beat's own retry takes it from there).
    const w3 = world(0);
    w3.spawnStoryShips('vip');
    const v3 = w3.ships.find((s) => s.alive && s.tag === 'vip')!;
    put(w3.host.ship, v3.x - 400, v3.y);
    w3.startWarp(w3.host, convoyTo(w3, w3.host));
    tick(w3, 1);
    (w3 as any).kill(w3.host.ship, null);
    for (let i = 0; i < 60; i++) w3.update(DT);
    check(w3.host.warp.phase === 0 && !w3.host.warp.convoy, 'shot down mid-charge: the convoy is off');
  }
}

// ---- 7. A guest's convoy over MemoryNet ---------------------------------------------------------------
console.log("A guest's convoy (MemoryNet, the host decides):");
{
  let T = 0;
  const net = new MemoryNet({ latency: 40, jitter: 15, loss: 0.03 });
  const hostNow = (): number => T + 5000;
  const hw = new World(models, stacks, { multiplayer: true });
  hw.npcSpecials = false;
  hw.story.complete = true;
  hw.beatClock = () => hostNow() / BEAT_MS;
  if (hw.host.docked || hw.host.berthed) hw.undock(hw.host);
  hw.update(DT);
  quiet(hw);
  const host = new HostSession(hw, net.host('CONVOY'), { now: hostNow, epoch: () => 0, hulls: [{ race: R_HELIOS, cls: C_FIGHTER }] });
  const gw = new World(models, stacks, { mirror: true });
  const gs = new GuestSession(gw, net.join(), { name: 'ADA', hull: 0, now: () => T + 777, kept: null, key: '' });
  gw.beatClock = () => { const b = gs.hostBeatAt(T + 777); return Number.isFinite(b) ? b : null; };
  const IDLE: Controls = { steer: 0, thrust: 0, boost: false, fire: false, missile: false, aimX: 0, aimY: 0, aimValid: false };
  const frame = (): void => {
    for (let k = 0; k < 4; k++) { T += (DT * 1000) / 4; net.pump(T); }
    hw.beginFrame(); host.before(); hw.control(hw.host, IDLE);
    keep(hw);
    hw.update(DT / 2); hw.update(DT / 2); host.after(DT);
    gw.beginFrame(); gs.before(); gs.control(IDLE, DT);
    gw.update(DT / 2); gw.update(DT / 2);
  };
  const runN = (secs: number, until?: () => boolean): boolean => { for (let n = 0; n < Math.round(secs * 60); n++) { frame(); if (until?.()) return true; } return false; };
  runN(1.5);
  host.launch();
  runN(1.5);
  const ada = hw.pilots.find((q) => q.name === 'ADA');
  check(!!ada, 'the guest is in');
  if (ada) {
    if (ada.docked || ada.berthed) hw.undock(ada);
    runN(1);
    const [a, b] = route(hw, 1)!;
    const f = sign(hw, ada, a, b, false);
    f.ambushes = 9;
    // (The guest flies their own ship: she is brought up beside wherever they are.)
    put(f, ada.ship.x + 400, ada.ship.y);
    put(hw.host.ship, f.x + 3000, f.y + 3000);
    ada.fuel = ada.fuelMax; ada.warpCool = 0;
    runN(3);
    const gt = gw.warpTargets(gw.local)[0];
    check(gt?.label === `CONVOY TO ${b.def.name}` && gw.warpFuel(gw.local, gt) === 0, `the guest's own nav menu offers ${gt?.label}, no fuel`);
    check(!hw.warpTargets(hw.host)[0].label.startsWith('CONVOY'), "the host, not escorting her, is not offered it");
    const fuel = ada.fuel, hostFuel = hw.host.fuel;
    gw.startWarp(gw.local, gt);
    const began = runN(3, () => ada.warp.phase > 0);
    check(began && ada.warp.convoy === f, 'the host takes the guest\'s request as a convoy jump');
    runN(3, () => gw.convoyWarp(gw.local) !== null);
    check(gw.convoyWarp(gw.local) !== null, "the guest's HUD shows CONVOY JUMP - THE CLIENT'S DRIVE");
    runN(40, () => ada.warp.phase === 0);
    runN(1);
    check(ada.fuel === fuel && ada.warpCool <= 0, 'the guest spends no fuel and their drive is not cooling');
    check(dist(f, ada.ship) < ada.ship.half + f.half + 400 && dist(ada.ship, b) < b.dockRange + 1600, 'she arrives beside the guest at her destination (host)');
    const gf = gw.ships.find((s) => s.alive && s.escortOf);
    check(!!gf && dist(gf, gw.local.ship) < 1200, "and on the guest's screen too");
    check(hw.host.fuel === hostFuel && hw.host.warp.phase === 0 && dist(hw.host.ship, f) > 3000, 'the host warps on their own (did not go)');
  }
}

console.log(failures ? `${failures} FAILED` : 'OK');
if (failures) process.exitCode = 1;
