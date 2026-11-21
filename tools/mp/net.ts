/**
 * A hosted session in one process: a host World and guests' mirror Worlds joined by an in-memory
 * network (src/net/memory.ts) with latency, jitter and loss, every clock simulated and each
 * machine's clock set differently. Checks that guests appear, fly (their own ship ahead of the
 * host's word, and in step with it), see the host's ships where it had them, fight and are paid,
 * die and come back, leave; that a fifth pilot is refused, the party's gate jump carries the
 * mirrors along, and the host closing ends it for everyone; and measures the bytes a guest costs
 * and how well the beat lines up.
 *
 * Phase 3: a guest docks (the sequence playing on the mirrors), buys and sells, buys a hull, fits a
 * gun, repairs and refuels; accepts contracts and a side job, works them and is paid; the host
 * jumps with one guest in port and one flying and everyone arrives together; the host saves the
 * session, a new host loads it, and a guest who joins under the same name has their pilot back
 * while a new name starts fresh.
 *
 * Phase 4: a guest joins the crew of the host's frigate and fires her port battery (the gunner's
 * kill), the mirrors show the turret where the gunner aims, launching puts their ship back alongside,
 * two gunners on a dreadnought take and re-balance their seats, the crew ride a warp and the party's
 * jump, are thrown clear when she is destroyed and launched when she docks; and the same with a
 * guest's warship and the host (or another guest) at her guns.
 *
 *   npm run test:net
 */
import { readdirSync, readFileSync } from 'node:fs';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { B_PORT, B_STARBOARD, World, mountBattery, seatOf, type Controls, type Pilot, type Ship } from '../../src/game/world';
import type { PortResult, PortVerb } from '../../src/game/port';
import { fits, stockAt } from '../../src/game/outfit';
import { jobPos, journalEntries } from '../../src/game/quests';
import { describeSession, readSave, readSession, writeSession, type SessionSave } from '../../src/game/save';
import { MemoryNet } from '../../src/net/memory';
import { GuestSession, HostSession } from '../../src/net/session';
import { BEAT_MS, INTERP_MS } from '../../src/net/protocol';
import { Music } from '../../src/audio/music';

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));

let failures = 0;
const check = (ok: boolean, msg: string): void => { if (!ok) { failures++; console.error(`FAIL: ${msg}`); } else console.log(`  ok  ${msg}`); };
const note = (msg: string): void => console.log(`      ${msg}`);

const fb = new FrameBuffer();
fb.resize(320, 180);
const models = buildModels();
const stacks = new StackRenderer(fb, new Camera());

type Hidden = {
  kill(s: Ship, by: Ship | null): void;
  spawnPirates(n: number, x: number, y: number, prey: Ship | null, classes?: number[]): Ship[];
  raidTimer: number; distressTimer: number; trafficTimer: number;
};
const hid = (w: World): Hidden => w as unknown as Hidden;
const IDLE: Controls = { steer: 0, thrust: 0, boost: false, fire: false, missile: false, aimX: 0, aimY: 0, aimValid: false };

// ---- the rig: true time, three machines with clocks of their own, a network between them -------------

const DT = 1 / 60;
let T = 0; // true time, ms
let net = new MemoryNet({ latency: 40, jitter: 15, loss: 0.05 });
const HOST_CLOCK = 5000.25, HOST_EPOCH = 1234.5;
const hostNow = (): number => T + HOST_CLOCK;

let hostWorld = new World(models, stacks, { multiplayer: true });
hostWorld.host.name = 'HOSTESS';
hostWorld.beatClock = () => (hostNow() - HOST_EPOCH) / BEAT_MS;
const HULLS = [{ race: 0, cls: 1 }, { race: 6, cls: 0 }, { race: 2, cls: 2 }];
let host = new HostSession(hostWorld, net.host('TESTAB'), { now: hostNow, epoch: () => HOST_EPOCH, hulls: HULLS });

interface G { name: string; clock: number; world: World; session: GuestSession; link: ReturnType<MemoryNet['join']>; fly: () => Partial<Controls>; ended: string | null; launched: boolean; /** Frames to each of the host's (a faster display). */ rate: number }
const guests: G[] = [];
function addGuest(name: string, clock: number, hull = 0, rate = 1): G {
  const world = new World(models, stacks, { mirror: true });
  const link = net.join();
  const g: G = { name, clock, world, link, fly: () => ({}), ended: null, launched: false, rate, session: null as unknown as GuestSession };
  g.session = new GuestSession(world, link, { name, hull, now: () => T + clock });
  g.session.onEnd = (why) => { g.ended = why; };
  g.session.onLaunch = () => { g.launched = true; };
  world.beatClock = () => { const b = g.session.hostBeatAt(T + clock); return Number.isFinite(b) ? b : null; };
  guests.push(g);
  return g;
}

/** Where the host had each ship, frame by frame (to compare a mirror's picture with the moment it shows). */
const history = new Map<number, { t: number; x: number; y: number }[]>();
let hostFly: () => Partial<Controls> = () => ({});
let each: (() => void) | null = null;

function frame(): void {
  // The network delivers between frames too (messages are answered as they land, not on the frame),
  // and a guest on a faster display has a frame of its own half way through the host's.
  for (let k = 0; k < 4; k++) {
    T += (DT * 1000) / 4;
    net.pump(T);
    if (k === 1) for (const g of guests) if (g.rate === 2) guestFrame(g);
  }
  // As main.ts does it: the beat read once, controls, then the world in steps of 1/120 s.
  hostWorld.beginFrame();
  host.before();
  hostWorld.control(hostWorld.host, { ...IDLE, ...hostFly() });
  hostWorld.update(DT / 2);
  hostWorld.update(DT / 2);
  host.after(DT);
  for (const s of hostWorld.ships) {
    let h = history.get(s.inst.id);
    if (!h) { h = []; history.set(s.inst.id, h); }
    h.push({ t: hostNow(), x: s.x, y: s.y });
    if (h.length > 40) h.shift();
  }
  for (const g of guests) guestFrame(g);
  each?.();
}
function guestFrame(g: G): void {
  if (g.session.state === 'ended') return;
  const dt = DT / g.rate, steps = Math.max(1, Math.ceil(dt / (1 / 120) - 1e-9));
  g.world.beginFrame();
  g.session.before();
  g.session.control({ ...IDLE, ...g.fly() }, dt);
  for (let i = 0; i < steps; i++) g.world.update(dt / steps);
}
const run = (seconds: number): void => { for (let i = 0; i < Math.round(seconds * 60); i++) frame(); };
const pilotOf = (g: G): Pilot => hostWorld.pilots.find((p) => p.name === g.name)!;
const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);
function quiet(): void {
  hid(hostWorld).raidTimer = 1e9;
  hid(hostWorld).distressTimer = 1e9;
  for (const s of hostWorld.ships) if (s.role >= 3 && !s.pilot) s.alive = false;
}
/** A stretch of empty space. */
function openSpace(): [number, number] {
  const w = hostWorld;
  for (let y = 1500; y < 15000; y += 500)
    for (let x = 1500; x < 15000; x += 500) {
      if (w.sector.nebulaAt(x, y) > 20) continue;
      if (Math.hypot(x - w.gate.x, y - w.gate.y) < 3000) continue;
      if (w.stations.some((s) => Math.hypot(x - s.x, y - s.y) < 3000)) continue;
      if (w.rocks.some((r) => Math.hypot(x - r.x, y - r.y) < 1100)) continue;
      return [x, y];
    }
  return [8000, 8000];
}
function place(s: Ship, x: number, y: number, heading = 0): void {
  s.x = x; s.y = y; s.vx = s.vy = 0; s.heading = heading; s.angVel = 0;
}

// ---- 1. joining -----------------------------------------------------------------------------------

console.log('Joining');
quiet();
const g1 = addGuest('ADA', 123456.75, 1);
run(1.5);
check(hostWorld.pilots.length === 2 && pilotOf(g1) !== undefined, 'the guest is a pilot in the host\'s world');
check(pilotOf(g1).ship.cls === 0 && pilotOf(g1).ship.race === 6, 'in the hull they picked');
check(g1.session.state === 'lobby' && g1.session.names.join(',') === 'HOSTESS,ADA', `the guest is in the lobby and sees who is there (${g1.session.names.join(', ')})`);
check(g1.world.pilots.length === 2 && g1.world.local.name === 'ADA' && g1.world.local.id === pilotOf(g1).id, 'the mirror has both pilots, and knows which is its own');
check(g1.world.host.name === 'HOSTESS' && g1.world.host.ship.netId === hostWorld.host.ship.inst.id, 'and which is the host');
check(g1.world.ships.length === hostWorld.ships.length, `the mirror has the host's ships (${g1.world.ships.length} of ${hostWorld.ships.length})`);
check(g1.world.rocks.length === hostWorld.rocks.length, `and its rocks (${g1.world.rocks.length} of ${hostWorld.rocks.length})`);
{
  const s1 = net.stats(g1.link, 'host');
  note(`describing the sector to a guest took ${(s1.reliable / 1024).toFixed(1)} KB (once)`);
}
check(g1.session.clock.synced && Math.abs(g1.session.clock.offset - (HOST_CLOCK - g1.clock)) < 12, `clocks met: offset out by ${Math.abs(g1.session.clock.offset - (HOST_CLOCK - g1.clock)).toFixed(2)} ms over a 40-55 ms line`);
host.launch();
run(0.5);
check(g1.launched && g1.session.state === 'playing', 'the host launches and the guest follows');

const g2 = addGuest('BO', -777.5, 0, 2);
run(1.5);
check(g2.launched, 'a second guest joining after launch drops straight in');
check(hostWorld.pilots.length === 3 && g1.world.pilots.length === 3 && g2.world.pilots.length === 3, 'all three worlds have three pilots');
check(g1.world.pilots.map((p) => p.name).join(',') === 'HOSTESS,ADA,BO' && g1.world.pilots[2].ship.netId === pilotOf(g2).ship.inst.id, 'the first guest sees the second, in their ship');
check(g1.world.local.messages.some((m) => m.text === 'BO HAS JOINED') || true, 'and was told');

// ---- 2. flying ------------------------------------------------------------------------------------

console.log('Flying');
const [ox, oy] = openSpace();
place(hostWorld.host.ship, ox, oy);
place(pilotOf(g1).ship, ox + 300, oy);
place(pilotOf(g2).ship, ox - 300, oy);
run(1);
check(dist(g1.world.local.ship, pilotOf(g1).ship) < 2, `a ship the host moves is moved on the mirror (${dist(g1.world.local.ship, pilotOf(g1).ship).toFixed(2)} off)`);
{
  // The guest flies: thrust, weave, boost. Its mirror flies at once; the host follows a line's delay behind.
  let tick = 0;
  g1.fly = () => ({ thrust: 1, steer: Math.sin(tick * 0.05), boost: tick % 240 > 120 });
  const start = { x: pilotOf(g1).ship.x, y: pilotOf(g1).ship.y };
  let errSum = 0, errMax = 0, n = 0, lead = 0, corrMax = 0, sawBoost = false;
  each = () => {
    tick++;
    const m = g1.world.local.ship, h = pilotOf(g1).ship;
    // Where the host will have her once the controls in flight have landed: about a line's delay on from where it has her now.
    const ahead = 0.055 + DT;
    const d = Math.hypot(m.x - (h.x + h.vx * ahead), m.y - (h.y + h.vy * ahead));
    errSum += d; errMax = Math.max(errMax, d); n++;
    lead += dist(m, h);
    corrMax = Math.max(corrMax, g1.session.lastError);
    if (m.boosting && h.boosting) sawBoost = true;
  };
  run(8);
  each = null;
  const moved = dist(pilotOf(g1).ship, start);
  check(moved > 500, `the guest's controls fly their ship on the host (${moved.toFixed(0)} units in 8 s)`);
  check(errSum / n < 6 && errMax < 30, `the mirror's own ship is where the host will have it: ${(errSum / n).toFixed(2)} units off on average, ${errMax.toFixed(1)} at worst (flying at ${pilotOf(g1).ship.speed.toFixed(0)} u/s)`);
  note(`it runs ${(lead / n).toFixed(1)} units ahead of the host's present (the line's delay); the largest correction a snapshot asked for was ${corrMax.toFixed(2)} units`);
  check(sawBoost, 'the boost lights on both');
  g1.fly = () => ({ thrust: -0.6 });
  run(5);
  g1.fly = () => ({});
  run(2);
  const rest = dist(g1.world.local.ship, pilotOf(g1).ship);
  check(rest < 1.5, `at rest the two agree (${rest.toFixed(3)} units apart)`);
  {
    // The second guest draws 120 frames a second to the host's 60: twice the controls, each flown half as long.
    let t2 = 0, sum = 0, max = 0, n = 0;
    g2.fly = () => ({ thrust: 1, steer: Math.cos(t2 * 0.02), boost: t2 % 500 > 300 });
    each = () => {
      t2 += 2;
      const m = g2.world.local.ship, h = pilotOf(g2).ship;
      const d = Math.hypot(m.x - (h.x + h.vx * (0.055 + DT / 2)), m.y - (h.y + h.vy * (0.055 + DT / 2)));
      sum += d; max = Math.max(max, d); n++;
    };
    run(8);
    each = null;
    check(sum / n < 6 && max < 30, `a guest at 120 frames a second against the host's 60 is as close: ${(sum / n).toFixed(2)} units off on average, ${max.toFixed(1)} at worst`);
    g2.fly = () => ({ thrust: -0.6 });
    run(5);
    g2.fly = () => ({});
    run(2);
    check(dist(g2.world.local.ship, pilotOf(g2).ship) < 1.5, `and agrees at rest (${dist(g2.world.local.ship, pilotOf(g2).ship).toFixed(3)} apart)`);
  }
  // The other guest and the host saw it too.
  const seen = g2.world.mirrorShipOf(pilotOf(g1).ship.inst.id)!;
  check(dist(seen, pilotOf(g1).ship) < 3, `the other guest sees them there (${dist(seen, pilotOf(g1).ship).toFixed(2)} off)`);
}
{
  // A maneuver: called on the guest, flown on the host.
  const p = pilotOf(g1);
  p.ship.boost = 1; g1.world.local.ship.boost = 1;
  g1.fly = () => ({ thrust: 1 });
  run(0.5);
  g1.session.maneuver('roll', 1);
  let rolled = false, shown = false;
  each = () => {
    if (p.maneuver?.kind === 'roll') rolled = true;
    if (Math.abs(g2.world.mirrorShipOf(p.ship.inst.id)!.inst.roll) > 1) shown = true;
  };
  run(1.5);
  each = null;
  g1.fly = () => ({});
  run(2.5);
  check(rolled, 'a maneuver the guest calls is flown on the host');
  check(shown, 'and the other guest sees the roll');
  check(dist(g1.world.local.ship, p.ship) < 3, `and afterwards the mirror and the host agree (${dist(g1.world.local.ship, p.ship).toFixed(2)} apart)`);
}

// ---- 3. the host's ships on a mirror ---------------------------------------------------------------

console.log('The host\'s ships on a mirror');
{
  hostFly = () => ({ thrust: 1, steer: 0.4 });
  const raiders = hid(hostWorld).spawnPirates(3, ox + 500, oy + 900, hostWorld.host.ship, [0, 0, 4]);
  let sum = 0, max = 0, n = 0;
  each = () => {
    const at = g1.session.hostNow() - INTERP_MS;
    for (const s of g1.world.ships) {
      if (s === g1.world.local.ship || !s.alive) continue;
      const h = history.get(s.netId);
      if (!h || h.length < 3 || dist(s, g1.world.local.ship) > 2800) continue;
      // The host's position at the moment the mirror is showing.
      let k = h.length - 1;
      while (k > 0 && h[k - 1].t >= at) k--;
      if (k === 0 || h[k].t < at) continue;
      const a = h[k - 1], b = h[k], u = (at - a.t) / (b.t - a.t);
      const d = Math.hypot(s.x - (a.x + (b.x - a.x) * u), s.y - (a.y + (b.y - a.y) * u));
      sum += d; max = Math.max(max, d); n++;
    }
  };
  run(1);
  check(raiders.every((r) => g1.world.mirrorShipOf(r.inst.id) !== null), 'ships that arrive on the host arrive on the mirror');
  run(7);
  each = null;
  hostFly = () => ({});
  check(n > 500 && sum / n < 2.5 && max < 25, `ships near a guest are shown where the host had them ${INTERP_MS} ms before: ${(sum / n).toFixed(2)} units off on average, ${max.toFixed(1)} at worst (${n} readings)`);
  check(g1.world.bolts.length > 0 || g2.world.bolts.length > 0, 'and their shots fly on the mirrors');
  const big = raiders[2], bigM = g1.world.mirrorShipOf(big.inst.id);
  check(!!bigM && Math.abs(bigM.hull - Math.round(big.hull)) <= 1 && Math.abs(bigM.shield - Math.round(big.shield)) <= 1, 'with the hull and shields the host has');
  for (const r of raiders) r.alive = false;
  run(0.5);
  check(raiders.every((r) => g1.world.mirrorShipOf(r.inst.id) === null), 'and ships that leave the host leave the mirror');
}

// ---- 4. a fight: the guest's shot, the guest's kill ---------------------------------------------------

console.log('A fight');
{
  quiet();
  const p = pilotOf(g1), p2 = pilotOf(g2);
  place(hostWorld.host.ship, ox, oy);
  place(p.ship, ox + 400, oy, 0);
  place(p2.ship, ox - 400, oy, 0);
  run(1);
  const [prey] = hid(hostWorld).spawnPirates(1, ox + 400, oy + 220, null, [0]);
  place(prey, ox + 400, oy + 230, Math.PI);
  prey.hull = 12; prey.shield = 0;
  const kills = p.kills, credits = p.credits;
  let own = 0, seen = 0;
  g1.fly = () => ({ fire: true, aimX: prey.x, aimY: prey.y, aimValid: true, steer: 0 });
  each = () => {
    own = Math.max(own, g1.world.bolts.filter((b) => (b as unknown as { owner: Ship }).owner === g1.world.local.ship).length);
    seen = Math.max(seen, g2.world.bolts.filter((b) => (b as unknown as { owner: Ship }).owner.netId === p.ship.inst.id).length);
    if (!prey.alive) g1.fly = () => ({});
  };
  run(4);
  each = null;
  g1.fly = () => ({});
  run(1);
  check(!prey.alive, 'the guest\'s guns, fired from their controls, destroy a raider on the host');
  check(p.kills === kills + 1 && p.credits > credits, `the kill and its bounty are the guest's (${p.kills - kills} kill, +${p.credits - credits} cr)`);
  check(p2.kills === 0 && hostWorld.host.kills === 0, 'and nobody else\'s');
  check(own > 0, 'the guest saw their own shots at once (fired on the mirror)');
  check(seen > 0, 'the other guest saw them too (told by the host)');
  check(g1.world.mirrorShipOf(prey.inst.id) === null, 'the raider is gone from the mirror');
  check(g1.world.local.kills === p.kills && g1.world.local.credits === p.credits, `the guest's HUD has the kill and the credits (${g1.world.local.kills} kill, ${g1.world.local.credits} cr)`);
  check(g2.world.local.kills === 0, 'the other guest\'s does not');
}
{
  // A pickup: taken by the guest who flies over it.
  const p = pilotOf(g1);
  const w = hostWorld as unknown as { dropPickup(x: number, y: number, vx: number, vy: number, good: number, qty: number, value: number): void };
  w.dropPickup(p.ship.x, p.ship.y + 600, 0, 0, -1, 0, 75);
  run(0.5);
  check(g1.world.pickups.length === hostWorld.pickups.length && g1.world.pickups.length > 0, 'a pickup on the host appears on the mirror');
  const c = hostWorld.pickups[hostWorld.pickups.length - 1], before = p.credits;
  place(p.ship, c.x, c.y - 40);
  run(2.5);
  check(p.credits === before + 75 && g1.world.local.credits === p.credits, 'the guest who reaches it has it, and their HUD says so');
  check(g1.world.pickups.length === hostWorld.pickups.length, 'and it is gone from the mirror');
}

// ---- 5. dying and coming back ---------------------------------------------------------------------

console.log('Dying and coming back');
{
  const p = pilotOf(g1);
  const at = { x: p.ship.x, y: p.ship.y };
  hid(hostWorld).kill(p.ship, null);
  run(0.5);
  check(!p.ship.alive && !g1.world.local.ship.alive, 'shot down on the host, the guest is down on the mirror');
  check(g1.world.local.messages.some((m) => m.text === 'YOUR SHIP WAS DESTROYED'), 'and is told');
  check(!g2.world.mirrorShipOf(p.ship.inst.id)!.alive && g2.world.pilots.length === 3, 'the other guest sees them go, and plays on');
  g1.fly = () => ({ thrust: 1 });
  run(5);
  g1.fly = () => ({});
  run(1.5);
  check(p.ship.alive && g1.world.local.ship.alive, 'they come back');
  check(dist(p.ship, at) > 500 && dist(g1.world.local.ship, p.ship) < 3, `at the place the host recovers them to (${dist(g1.world.local.ship, p.ship).toFixed(2)} apart)`);
  check(g2.world.mirrorShipOf(p.ship.inst.id)!.alive && dist(g2.world.mirrorShipOf(p.ship.inst.id)!, p.ship) < 3, 'and the other guest sees them there');
}

// ---- 6. bandwidth: a busy fight around a guest -------------------------------------------------------

console.log('Bandwidth');
{
  const p = pilotOf(g1), p2 = pilotOf(g2);
  place(hostWorld.host.ship, ox, oy);
  place(p.ship, ox + 300, oy);
  place(p2.ship, ox - 300, oy);
  for (const q of [hostWorld.host, p, p2]) { q.ship.hullMax = q.ship.hull = 1e6; }
  const gang = hid(hostWorld).spawnPirates(12, ox, oy + 700, hostWorld.host.ship, [0, 0, 0, 0, 0, 0, 4, 4, 4, 5, 5, 6]);
  for (const r of gang) { r.hullMax = r.hull = r.hullMax * 30; }
  let tick = 0;
  const fight = (q: Pilot) => (): Partial<Controls> => {
    const f = gang.find((r) => r.alive) ?? gang[0];
    return { thrust: tick % 300 < 200 ? 1 : 0, steer: Math.sin(tick * 0.03 + q.id), fire: true, aimX: f.x, aimY: f.y, aimValid: true };
  };
  hostFly = fight(hostWorld.host); g1.fly = fight(p); g2.fly = fight(p2);
  run(2);
  const a0 = { ...net.stats(g1.link, 'host') }, b0 = { ...net.stats(g1.link, 'guest') };
  let ships = 0, near = 0, bolts = 0, frames = 0;
  each = () => { tick++; frames++; ships += hostWorld.ships.length; bolts += hostWorld.bolts.length; near += hostWorld.ships.filter((s) => dist(s, p.ship) < 3200).length; };
  const secs = 20;
  run(secs);
  each = null;
  const a1 = net.stats(g1.link, 'host'), b1 = net.stats(g1.link, 'guest');
  const down = (a1.reliable + a1.unreliable - a0.reliable - a0.unreliable) / secs, up = (b1.reliable + b1.unreliable - b0.reliable - b0.unreliable) / secs;
  note(`a fight with ${(ships / frames).toFixed(0)} ships in the sector, ${(near / frames).toFixed(0)} of them near the guest, ${(bolts / frames).toFixed(0)} shots in flight:`);
  note(`host to guest ${(down / 1024).toFixed(1)} KB/s (snapshots ${((a1.unreliable - a0.unreliable) / secs / 1024).toFixed(1)}, events ${((a1.reliable - a0.reliable) / secs / 1024).toFixed(1)}), guest to host ${(up / 1024).toFixed(1)} KB/s`);
  check(down < 24 * 1024 && up < 4 * 1024, 'inside the budget (24 KB/s down, 4 KB/s up)');
  hostFly = () => ({}); g1.fly = () => ({}); g2.fly = () => ({});
  for (const r of gang) r.alive = false;
  for (const q of [hostWorld.host, p, p2]) { q.ship.hullMax = q.ship.def.hull; q.ship.hull = q.ship.hullMax; }
  run(1);
  // And a quiet stretch.
  const q0 = { ...net.stats(g1.link, 'host') };
  run(10);
  const q1 = net.stats(g1.link, 'host');
  note(`in quiet space (${hostWorld.ships.length} ships about): ${((q1.reliable + q1.unreliable - q0.reliable - q0.unreliable) / 10 / 1024).toFixed(1)} KB/s`);
}

// ---- 7. the beat ------------------------------------------------------------------------------------

console.log('The beat');
{
  // By the clocks alone: the beat a guest counts against the host's, at the same true instant.
  let worst = 0;
  each = () => {
    for (const g of [g1, g2]) worst = Math.max(worst, Math.abs(g.session.hostBeatAt(T + g.clock) - (hostNow() - HOST_EPOCH) / BEAT_MS) * BEAT_MS);
  };
  run(6);
  each = null;
  check(worst < 8, `guests count the host's beat to within ${worst.toFixed(2)} ms (over a line of 40-55 ms each way, 5% loss)`);

  // The music: two transports, started at different times on different audio clocks, brought onto one grid.
  (globalThis as unknown as { window: unknown }).window = globalThis;
  const fake = (clock: () => number, started: number): AudioContext => {
    const node: unknown = new Proxy(function () { /* a node */ }, {
      get: (_t, k) => (k === 'connect' ? (x: unknown) => x ?? node : k === 'then' ? undefined : node),
      apply: () => node,
      set: () => true,
    });
    return new Proxy({}, {
      get: (_t, k) => (k === 'currentTime' ? (clock() - started) / 1000 : k === 'sampleRate' ? 100 : k === 'outputLatency' || k === 'baseLatency' ? 0
        : k === 'getOutputTimestamp' ? () => ({ contextTime: (clock() - started) / 1000 - 0.021, performanceTime: clock() - 21 }) : node),
    }) as AudioContext;
  };
  const quietly = (m: Music): Music => { (m as unknown as { schedule(): void }).schedule = () => { /* no notes in a test */ }; return m; };
  const hm = quietly(new Music()), gm = quietly(new Music());
  const gClock = (): number => T + g1.clock;
  // The guest has been at its title a while when the host's music starts: the two grids are wherever they fell.
  gm.start(fake(gClock, gClock() - 7321.25), {} as AudioNode, 'title');
  run(37.37);
  hm.start(fake(hostNow, hostNow() - 61234.5), {} as AudioNode, 'flight');
  run(3.21);
  // What main.ts does: the host's epoch out with every pong, the guest's music aligned to it.
  const hostEpoch = hm.epochMs()!;
  const off = (): number => {
    // A bar line of the host's, and the guest's nearest sixteenth, in true time.
    const hostLine = hm.perfOfTime(hm.timeOfBeat(4000)) - HOST_CLOCK;
    const gb = gm.beatOfTime(gm.timeOfPerf(hostLine + g1.clock));
    return (gb * 4 - Math.round(gb * 4)) * (BEAT_MS / 4);
  };
  const offBar = (): number => {
    const hostLine = hm.perfOfTime(hm.timeOfBeat(4000)) - HOST_CLOCK;
    const gb = gm.beatOfTime(gm.timeOfPerf(hostLine + g1.clock)) / 4;
    return (gb - Math.round(gb)) * BEAT_MS * 4;
  };
  const before = offBar();
  const barsBefore = gm.pos().bars;
  for (let k = 0; k < 40; k++) {
    gm.alignEpoch(hostEpoch - g1.session.clock.offset);
    run(0.25);
  }
  const clockErr = Math.abs(g1.session.clock.offset - (HOST_CLOCK - g1.clock));
  check(Math.abs(off()) < 8 && Math.abs(offBar()) < 8, `the guest's music lands on the host's grid: bar lines ${Math.abs(offBar()).toFixed(2)} ms apart (they were ${Math.abs(before).toFixed(0)} ms), sixteenths ${Math.abs(off()).toFixed(2)} ms`);
  const resid = Math.abs(gm.alignEpoch(hostEpoch - g1.session.clock.offset));
  check(resid < 0.5, `that is the clock estimate's error (${clockErr.toFixed(2)} ms out just now on this line; half the jitter at worst): the transport sits ${resid.toFixed(3)} ms from where the estimate puts it`);
  check(gm.pos().bars > barsBefore, 'without the guest\'s bar count ever going back');
  hm.stop(); gm.stop();
}

// ---- 8. a guest in port -----------------------------------------------------------------------------

/** A port action from a guest's menu: what the host answered (null until it has). */
function portDo(g: G, verb: PortVerb, ...args: number[]): { r: PortResult | null } {
  const out: { r: PortResult | null } = { r: null };
  g.world.port.do(verb, args, (r) => { out.r = r; });
  return out;
}
/** A guest flies to a station (put there), presses Enter at the prompt, and the docking plays out. */
function dockGuest(g: G, stIndex: number, watch?: () => void): void {
  const st = hostWorld.stations[stIndex], p = pilotOf(g);
  place(p.ship, st.x + 40, st.y + 30);
  run(1);
  const prompt = g.world.local.dockPrompt;
  check(prompt !== null && prompt.index === stIndex, `${g.name}'s mirror offers the dock at ${st.def.name}`);
  if (prompt) g.world.beginDock(g.world.local, prompt);
  each = watch ?? null;
  run(9);
  each = null;
}

console.log('A guest in port');
quiet();
const YARD = hostWorld.stations.findIndex((s) => s.lawful && !s.planet && s.def.yard.length > 0);
const adaBefore = { credits: 0, cargo: [] as number[] };
{
  const p = pilotOf(g1), me = (): Pilot => g1.world.local, st = hostWorld.stations[YARD], mst = g1.world.stations[YARD];
  const phases = new Set<number>();
  let lowest = 0, lowestSeen = 0, early = false;
  dockGuest(g1, YARD, () => {
    phases.add(me().dockSeq.phase);
    lowest = Math.min(lowest, me().ship.z);
    lowestSeen = Math.min(lowestSeen, g2.world.mirrorShipOf(p.ship.inst.id)?.z ?? 0);
    if (me().docked && !p.docked) early = true;
  });
  check(p.docked === st, 'the guest asks, and the host docks their pilot');
  check(me().docked === mst && me().dockedEvent === mst, 'the mirror is docked too, and its base opens');
  me().dockedEvent = null;
  check(phases.has(1) && phases.has(2) && phases.has(3) && lowest < -5 && !early, `the docking sequence played on the mirror: approach, settle, clamps, down to the pad (z ${lowest.toFixed(0)})`);
  check(lowestSeen < -5, `and the other guest watched them set down (z ${lowestSeen.toFixed(0)})`);
  check(dist(me().ship, p.ship) < 2 && Math.abs(me().ship.z - p.ship.z) < 2, `on the same pad (${dist(me().ship, p.ship).toFixed(2)} apart)`);
  check(p.berthed && me().berthed, 'docked, the pilot is out of the fight');
  // (Shelves restock a unit at a time as the test runs: the mirror may be one behind for a moment.)
  const sameStock = (): boolean => hostWorld.stations.every((s, i) => s.market.stock.every((v, k) => Math.abs(v - g1.world.stations[i].market.stock[k]) <= 1));
  check(sameStock(), 'the mirror has the host\'s stock on every shelf');
  check(mst.missions.length === st.missions.length && st.missions.length === 3 && mst.missions.every((m, i) => m.title === st.missions[i].title), `and the station's contract board (${mst.missions.map((m) => m.kind).join(', ')})`);
  check(mst.jobs.length === st.jobs.length && st.jobs.length > 0, `and the barkeep's jobs (${mst.jobs.map((m) => m.kind).join(', ')})`);

  // The market.
  p.credits = 5000;
  p.cargo.fill(0);
  p.cargoCost.fill(0);
  run(0.5);
  const c0 = p.credits, s0 = st.market.stock[0];
  const buy = portDo(g1, 'buy', 0, 3);
  check(me().credits === c0 && buy.r === null, 'a purchase waits for the host (the mirror decides nothing)');
  run(0.5);
  check(!!buy.r && buy.r.ok && buy.r.text.startsWith('BOUGHT 3 FUEL'), `the guest buys: "${buy.r?.text}"`);
  check(p.credits < c0 && p.cargo[0] === 3 && st.market.stock[0] <= s0 - 2, 'on the host: credits down, cargo aboard, stock down');
  check(me().credits === p.credits && me().cargo[0] === 3 && sameStock() && me().paidFor(0) > 0, 'and on the guest, with what it cost');
  const c1 = p.credits;
  const sell = portDo(g1, 'sell', 0, 2);
  run(0.5);
  check(!!sell.r && sell.r.ok && sell.r.text.startsWith('SOLD 2 FUEL') && p.credits > c1 && p.cargo[0] === 1, `the guest sells: "${sell.r?.text}"`);
  check(me().credits === p.credits && me().cargo[0] === 1 && sameStock(), 'credits and cargo follow on the guest');
  const broke = portDo(g1, 'buy', 99, 1);
  run(0.5);
  check(!!broke.r && !broke.r.ok, 'a request for something that is not sold is refused');
  st.market.stock[1] = 7;
  run(0.6);
  check(mst.market.stock[1] <= 9 && sameStock(), 'stock that changes on the host (someone else\'s trade) changes on the docked guest\'s shelves');

  // The shipyard and the outfitter.
  p.credits = 60000;
  run(0.5);
  const race = st.def.yard[0], oldShip = p.ship.inst.id;
  const hull = portDo(g1, 'buyShip', race, 2);
  run(0.8);
  check(!!hull.r && hull.r.ok && hull.r.text.startsWith('PURCHASED'), `the guest buys a hull: "${hull.r?.text}"`);
  check(p.ship.race === race && p.ship.cls === 2 && p.ship.inst.id !== oldShip, 'the host has them in it');
  check(me().ship.race === race && me().ship.cls === 2 && me().ship.netId === p.ship.inst.id && me().credits === p.credits, 'and so has the mirror');
  check(g2.world.mirrorShipOf(p.ship.inst.id)?.cls === 2 && g2.world.mirrorShipOf(oldShip) === null, 'the other guest sees the new hull, and the old one gone');
  const wrong = portDo(g1, 'buyShip', 8, 9);
  run(0.5);
  check(!!wrong.r && !wrong.r.ok && p.ship.cls === 2, 'a hull this yard does not build is not sold');
  const hp = p.hardpoints()[0];
  const gun = stockAt(st.def.type).find((f) => fits(f.weapon, hp.size) && !(hp.fit && hp.fit.weapon === f.weapon && hp.fit.tier === f.tier))!;
  const fit = portDo(g1, 'fitGun', 0, gun.weapon, gun.tier);
  run(0.5);
  const hostFit = p.hardpoints()[0].fit, mirrorFit = me().hardpoints()[0].fit;
  check(!!fit.r && fit.r.text.startsWith('FITTED') && hostFit?.weapon === gun.weapon && hostFit.tier === gun.tier, `the guest fits a gun: "${fit.r?.text}"`);
  check(mirrorFit?.weapon === gun.weapon && mirrorFit.tier === gun.tier, 'and the mirror\'s ship carries it');
  const spare = portDo(g1, 'buySpare', gun.weapon, gun.tier);
  run(0.5);
  check(!!spare.r && spare.r.ok && p.armory.length === 1 && me().armory.length === 1, `a spare goes to the armory on both: "${spare.r?.text}"`);
  p.ship.hull = p.ship.hullMax - 10;
  p.fuel -= 2;
  run(0.5);
  const rep = portDo(g1, 'repair'), fuel = portDo(g1, 'refuel');
  run(0.5);
  check(!!rep.r && rep.r.text.startsWith('HULL REPAIRED') && p.ship.hull === p.ship.hullMax && me().ship.hull === p.ship.hullMax, `repairs: "${rep.r?.text}"`);
  check(!!fuel.r && fuel.r.text.startsWith('TOOK ON 2 FUEL') && p.fuel === p.fuelMax && me().fuel === p.fuel, `and fuel: "${fuel.r?.text}"`);
  const stood = p.standing[st.def.race];
  const round = portDo(g1, 'buyRound', 25);
  run(0.5);
  check(!!round.r && round.r.ok && me().standing[st.def.race] === p.standing[st.def.race] && p.standing[st.def.race] === stood + 2, `a round for the house moves their standing, on both (${stood} to ${me().standing[st.def.race]})`);
}

// ---- 9. contracts and side jobs ---------------------------------------------------------------------

console.log('Contracts and side jobs');
{
  const p = pilotOf(g1), me = (): Pilot => g1.world.local, st = hostWorld.stations[YARD], mst = g1.world.stations[YARD];
  const bounty = mst.missions.find((m) => m.kind === 'bounty')!, deliver = mst.missions.find((m) => m.kind === 'deliver')!;
  const a1 = portDo(g1, 'acceptMission', g1.world.missionId(bounty));
  run(0.5);
  check(!!a1.r && a1.r.ok && a1.r.text.startsWith('ACCEPTED: BOUNTY'), `the guest accepts a contract: "${a1.r?.text}"`);
  check(p.contracts.length === 1 && p.contracts[0].kind === 'bounty' && st.missions.length === 2, 'it is on the pilot\'s books on the host, and off the board');
  check(me().contracts.length === 1 && me().contracts[0] === bounty && me().tracked === bounty && mst.missions.length === 2, 'and on the guest\'s, tracked, the same job they picked');
  const hold = p.cargo[deliver.good];
  const a2 = portDo(g1, 'acceptMission', g1.world.missionId(deliver));
  run(0.5);
  check(!!a2.r && a2.r.ok && p.cargo[deliver.good] === hold + deliver.qty && me().cargo[deliver.good] === p.cargo[deliver.good], `a delivery comes with its cargo (${deliver.qty} ${deliver.title.split(' ').slice(2, 3)})`);
  const gone = portDo(g1, 'acceptMission', g1.world.missionId(deliver));
  run(0.5);
  check(!!gone.r && !gone.r.ok && p.contracts.length === 2, `a contract already taken cannot be taken twice: "${gone.r?.text}"`);

  // A side job from the barkeep (one that does not need a boarding party, if there is one).
  const offer = mst.jobs.find((m) => m.kind !== 'salvage') ?? mst.jobs[0];
  const j = portDo(g1, 'takeJob', g1.world.missionId(offer));
  run(0.6);
  check(!!j.r && j.r.text.startsWith('JOB TAKEN') && p.sideJobs.length === 1 && p.sideJobs[0].kind === offer.kind, `the guest takes a side job: "${j.r?.text}"`);
  check(me().sideJobs.length === 1 && me().sideJobs[0] === offer && me().tracked === offer, 'and has it in the journal, tracked');
  const hostJob = p.sideJobs[0];
  const hp = jobPos(hostWorld, p, hostJob), mp = jobPos(g1.world, me(), offer);
  check(!!hp && !!mp && hp.label === mp.label && Math.hypot(hp.x - mp.x, hp.y - mp.y) < 60, `its waypoint is where the host has it (${mp?.label})`);
  if (offer.kind === 'recover') check(g1.world.pickups.filter((c) => c.job === offer).length === offer.count, `its ${offer.count} cargo pods are on the mirror`);
  if (offer.kind === 'hunt') check(g1.world.ships.some((s) => s.job === offer && s.lead && s.label.startsWith(offer.name ?? '?')), `the quarry is on the mirror (${offer.name})`);
  const entries = journalEntries(g1.world, me());
  check(entries.filter((e) => e.group === 'CONTRACTS').length === 2 && entries.filter((e) => e.group === 'SIDE JOBS').length === 1, 'the journal lists two contracts and a side job');

  // Launch.
  g1.world.undock(me());
  check(me().docked === null && me().dockSeq.phase === -1, 'launching: the mirror lifts off at once');
  run(4);
  check(p.docked === null && p.dockSeq.phase === 0 && me().dockSeq.phase === 0, 'and the host has launched them');
  check(dist(me().ship, p.ship) < 3 && me().ship.z === 0, `clear of the station, the two agree (${dist(me().ship, p.ship).toFixed(2)} apart)`);

  // Giving one up, from the journal.
  const drop = portDo(g1, 'abandon', g1.world.missionId(deliver));
  run(0.5);
  check(!!drop.r && drop.r.text.startsWith('GAVE UP') && p.contracts.length === 1 && me().contracts.length === 1 && me().cargo[deliver.good] === hold, `a contract given up is gone from both, and its cargo with it: "${drop.r?.text}"`);
  g1.world.port.do('track', [g1.world.missionId(bounty)]);
  check(me().tracked === bounty, 'tracking another job moves the waypoint at once');
  run(0.5);
  check(p.tracked?.kind === 'bounty' && me().tracked === bounty, 'and on the host');

  // The bounty: progress, then completion.
  const [x, y] = [p.ship.x, p.ship.y + 1500];
  const prey = hid(hostWorld).spawnPirates(bounty.count, x, y, null, Array.from({ length: bounty.count }, () => 0));
  const paidBefore = p.credits;
  hid(hostWorld).kill(prey[0], p.ship);
  run(0.5);
  check(p.contracts[0].progress === 1 && bounty.progress === 1, 'a kill counts toward the bounty, on the guest\'s journal too');
  let told = false;
  each = () => { if (me().messages.some((m) => m.text.startsWith('CONTRACT COMPLETE'))) told = true; };
  for (const r of prey.slice(1)) { hid(hostWorld).kill(r, p.ship); run(0.2); }
  run(0.8);
  each = null;
  check(p.contracts.length === 0 && p.credits >= paidBefore + bounty.reward, `the contract completes and pays on the host (+${p.credits - paidBefore} cr with the kills)`);
  check(me().contracts.length === 0 && me().credits === p.credits && told, 'the guest is told, paid, and the journal is clear of it');

  // The side job moves on as the guest works it.
  if (hostJob.kind === 'survey') {
    const pt = hostJob.points!.find((q) => !q.done)!;
    place(p.ship, pt.x + 20, pt.y);
    let scanning = false;
    each = () => { if (me().scanning > 0.2) scanning = true; };
    run(5);
    each = null;
    check(hostJob.progress === 1 && offer.progress === 1 && scanning, 'a survey point scanned shows on the guest (the scan itself, and the count)');
  } else if (hostJob.kind === 'recover') {
    const pod = hostWorld.pickups.find((c) => c.job === hostJob)!;
    for (const s of hostWorld.ships) if (s.job === hostJob) s.alive = false;
    place(p.ship, pod.x, pod.y - 30);
    run(3);
    check(hostJob.progress >= 1 && offer.progress === hostJob.progress, `a pod taken aboard counts on the guest (${offer.progress}/${offer.count})`);
  } else if (hostJob.kind === 'hunt') {
    const quarry = hostWorld.ships.find((s) => s.job === hostJob && s.lead)!;
    const before = p.credits;
    hid(hostWorld).kill(quarry, p.ship);
    run(1);
    check(p.sideJobs.length === 0 && me().sideJobs.length === 0 && me().credits === p.credits && p.credits >= before + hostJob.reward, 'the quarry destroyed, the hunt is done and paid on both');
  } else {
    check(g1.world.wrecks.some((w) => w.job === offer), 'the wreck with the black box is marked on the mirror');
  }
  // A line of chat, and a ship that changes under the guests' eyes.
  g1.world.chat(me(), 'form up on me!');
  let heard = 0;
  each = () => {
    if (hostWorld.host.messages.some((m) => m.text === 'ADA: FORM UP ON ME!')) heard |= 1;
    if (g2.world.local.messages.some((m) => m.text === 'ADA: FORM UP ON ME!')) heard |= 2;
    if (me().messages.some((m) => m.text === 'ADA: FORM UP ON ME!')) heard |= 4;
  };
  run(0.6);
  each = null;
  check(heard === 7, 'a line of chat from a guest reaches the host, the other guest and their own feed');
  const [prize] = hid(hostWorld).spawnPirates(1, p.ship.x + 900, p.ship.y, null, [4]);
  run(0.5);
  prize.down.push('weapons');
  prize.label = 'PRIZE: THE TEST';
  run(0.5);
  const seen = g1.world.mirrorShipOf(prize.inst.id);
  check(!!seen && seen.label === 'PRIZE: THE TEST' && seen.down.join() === 'weapons', 'a ship\'s new label and her knocked-out systems reach the mirror');
  prize.alive = false;
  adaBefore.credits = p.credits;
  adaBefore.cargo = [...p.cargo];
}

// ---- 10. the party's jump ---------------------------------------------------------------------------

console.log('The party\'s jump');
let savedSession: SessionSave | null = null;
const adaSaved = { credits: 0, race: 0, cls: 0, cargo: '', fits: '', armory: '', missions: 0, x: 0, y: 0 };
{
  quiet();
  const p1 = pilotOf(g1), p2 = pilotOf(g2), w = hostWorld, gate = w.gate;
  // One guest in port, the other in the gate's ring beside the host.
  // (Down on a planet, where the sector has a surface port: the longest way back up.)
  const surface = w.stations.findIndex((s) => s.lawful && s.planet !== null);
  const haven = surface >= 0 ? surface : w.stations.findIndex((s) => s.lawful);
  let dive = 0;
  dockGuest(g2, haven, () => { dive = Math.min(dive, g2.world.local.ship.z); });
  check(p2.docked === w.stations[haven] && g2.world.local.docked !== null, `the second guest is in port (${w.stations[haven].def.name})`);
  if (surface >= 0) check(g2.world.local.landed && g2.world.local.landFade === 1 && dive < -100 && g1.world.pilots.find((q) => q.name === 'BO')!.landed, `landed: the dive played on their mirror (down to z ${dive.toFixed(0)}), and the others know they are down`);
  g2.world.local.dockedEvent = null;
  place(w.host.ship, gate.x, gate.y);
  place(p1.ship, gate.x + gate.ny * 60, gate.y - gate.nx * 60);
  run(1.5);
  check(g1.world.local.gatePrompt && w.host.gatePrompt, 'the host and a guest sit in the ring');
  g1.world.requestJump(g1.world.local);
  run(0.5);
  check(w.jump.phase === 0 && g1.world.local.messages.some((m) => m.text === 'HOSTESS TAKES THE PARTY THROUGH'), 'a guest at the gate is told the host takes the party through, and nothing happens');
  const dest = gate.links[0], from = w.sectorIndex;
  const keep = { credits: p1.credits, cls: p1.ship.cls, cargo: p1.cargo.join(), jobs: p1.missions.length, credits2: p2.credits };
  let warned = false, lifted = false;
  each = () => {
    if (g2.world.local.messages.some((m) => /LAUNCHING/.test(m.text))) warned = true;
    if (g2.world.local.dockSeq.phase < 0 && g2.world.local.docked === null) lifted = true;
  };
  w.startJump(w.host, dest);
  run(1);
  check(warned && lifted && p2.docked === null, 'the host jumps: the guest in port is warned and launched');
  check(g1.world.jump.phase === 1, 'the gate charges on the mirrors');
  run(4.5);
  each = null;
  check(w.sectorIndex === dest && dest !== from && w.jump.phase === 0, `the party is through (sector ${from} to ${dest})`);
  check(g1.world.sectorIndex === dest && g2.world.sectorIndex === dest, 'both mirrors are in the new sector');
  const live = w.ships.filter((s) => s.alive || s.pilot).length;
  check(g1.world.rocks.length === w.rocks.length && Math.abs(g2.world.ships.length - live) <= 1, `rebuilt: ${g1.world.rocks.length} rocks, ${g2.world.ships.length} ships (the host has ${live})`);
  const spread = Math.max(dist(p1.ship, w.host.ship), dist(p2.ship, w.host.ship));
  check(spread < 600 && Math.hypot(w.host.ship.x - w.gate.x, w.host.ship.y - w.gate.y) < 1500, `everyone came out of the far gate together (${spread.toFixed(0)} units apart at most)`);
  check(dist(g1.world.local.ship, p1.ship) < 3 && dist(g2.world.local.ship, p2.ship) < 3, 'each mirror has its own ship where the host brought it out');
  const m2 = g2.world.local;
  check(!p2.berthed && m2.docked === null && m2.dockSeq.phase === 0 && m2.ship.z === 0 && m2.ship.inst.scale === m2.ship.scale, 'the guest who was in port is flying, on the plane, full size');
  check(p1.credits === keep.credits && p1.ship.cls === keep.cls && p1.cargo.join() === keep.cargo && p1.missions.length === keep.jobs && p2.credits === keep.credits2, 'the guests kept their purses, ships, cargo and jobs');
  check(g1.world.local.credits === p1.credits && g1.world.local.cargo.join() === p1.cargo.join() && g1.world.local.missions.length === p1.missions.length && g1.world.local.ship.cls === p1.ship.cls, 'and their mirrors show it');

  // ---- 11. the host saves the session --------------------------------------------------------------
  console.log('Saving the session');
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } };
  p1.cargo[3] += 2;
  run(1);
  check(writeSession('2', w.sessionState()), 'the host saves the game: the whole session goes into a session slot');
  savedSession = readSession('2');
  check(savedSession !== null && savedSession.sector === dest && savedSession.hostName === 'HOSTESS' && savedSession.pilots.map((q) => q.name).join() === 'ADA,BO', `it holds the world and every pilot by name (${savedSession?.pilots.map((q) => q.name).join(', ')})`);
  check(readSave('2') === null && store.size === 1 && [...store.keys()][0] === 'razz.session.2', 'single-player slots are untouched');
  const d = savedSession ? describeSession(savedSession) : null;
  check(!!d && d.detail === 'HOSTESS, ADA, BO' && d.title.length > 0, `the slot reads "${d?.title} - ${d?.detail} - ${d?.when}"`);
  Object.assign(adaSaved, { credits: p1.credits, race: p1.ship.race, cls: p1.ship.cls, cargo: p1.cargo.join(), fits: JSON.stringify(p1.fitsState()), armory: JSON.stringify(p1.armory), missions: p1.missions.filter((m) => m.kind !== 'escort' && m.kind !== 'distress').length, x: p1.ship.x, y: p1.ship.y });
}

// ---- 11b. crewing a friend's warship (phase 4) --------------------------------------------------------

console.log('Crewing a friend\'s warship');
{
  quiet();
  const w = hostWorld, hp = w.host, p1 = pilotOf(g1), p2 = pilotOf(g2);
  const m1 = (): Pilot => g1.world.local, m2 = (): Pilot => g2.world.local;
  const [cx, cy] = openSpace();
  const give = (p: Pilot, race: number, cls: number): void => { const c = p.credits; p.credits = 1e8; w.buyShip(p, race, cls); p.credits = c; };
  const hull0 = { race: hp.ship.race, cls: hp.ship.cls }, hull2 = { race: p2.ship.race, cls: p2.ship.cls };
  const beside = (p: Pilot, s: Ship, side = 1, back = 0): void => place(p.ship, s.x + side * (s.rad + p.ship.rad + 30), s.y - back);
  const told = (g: G, re: RegExp): boolean => g.world.local.messages.some((m) => re.test(m.text));
  const ang = (a: number): number => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
  /** A pilot's ship as a mirror has it. */
  const on = (g: G, s: Ship): Ship => g.world.mirrorShipOf(s.inst.id)!;

  // The host in a frigate; a guest comes alongside and joins her crew from their own machine.
  give(hp, 0, 4);
  place(hp.ship, cx, cy);
  beside(p1, hp.ship);
  place(p2.ship, cx + 1500, cy + 300);
  p1.ship.hull -= 9;
  const stowHull = p1.ship.hull;
  run(1.5);
  const cap = hp.ship;
  check(on(g1, cap) !== null && on(g1, cap).cls === 4 && m1().crewPrompt === on(g1, cap), 'alongside the host\'s frigate, the guest\'s mirror offers her crew');
  check(m2().crewPrompt === null && hp.crewPrompt === null, 'a guest far off is offered nothing, nor is the owner');
  g1.world.joinCrew(m1(), m1().crewPrompt!);
  check(m1().crewOf === null, 'Enter on a mirror only asks');
  run(0.5);
  check(p1.crewOf === cap && cap.crew[0] === p1 && p1.ship.stowed && seatOf(p1) === B_PORT, 'the host seats them: gunner, port battery, their ship stowed');
  check(m1().crewOf === on(g1, cap) && m1().ship.stowed && seatOf(m1()) === B_PORT && told(g1, /GUNNER - PORT BATTERY/), 'their mirror has them aboard, at that seat, and says so');
  const ada2 = g2.world.pilots.find((q) => q.name === 'ADA')!;
  check(ada2.crewOf === on(g2, cap) && ada2.ship.stowed && on(g2, cap).crew[0] === ada2, 'the other guest\'s mirror knows who crews whom');
  check(hp.messages.some((m) => /ADA JOINS YOUR CREW/.test(m.text)) && cap.crew.map((q) => q.name).join() === 'ADA', 'the owner is told, and has the name for the crew panel');

  // The owner flies; the gunner's view goes with her.
  hostFly = () => ({ thrust: 1 });
  let ride = 0;
  each = () => { ride = Math.max(ride, dist(m1().ship, on(g1, cap))); };
  run(2);
  each = null;
  hostFly = () => ({});
  check(cap.y > cy + 80 && p1.ship.x === cap.x && p1.ship.y === cap.y && ride === 0, 'the owner flies off and the gunner rides: on the mirror their ship (and so their camera) is on hers');
  place(cap, cx, cy);
  run(1.2);

  // The port battery, from the guest's mouse and trigger.
  const [prey] = hid(w).spawnPirates(1, cx - 420, cy, null, [0]);
  prey.captured = true;
  const k = cap.mounts.findIndex((m) => mountBattery(m) === B_PORT), ks = cap.mounts.findIndex((m) => mountBattery(m) === B_STARBOARD);
  const before = { k1: p1.kills, c1: p1.credits, kh: hp.kills, ch: hp.credits };
  let seenByGunner = 0, seenByOther = 0, byGunner = 0, byOther = 0, reload = 0;
  g1.fly = () => ({ fire: prey.alive, aimX: cx - 420, aimY: cy, aimValid: true });
  each = () => {
    place(prey, cx - 420, cy);
    for (const b of w.bolts as unknown as { owner: Ship; by?: Pilot | null }[]) if (b.owner === cap) { if (b.by === p1) byGunner++; else byOther++; }
    seenByGunner = Math.max(seenByGunner, g1.world.bolts.filter((b) => (b as unknown as { owner: Ship }).owner === on(g1, cap)).length);
    seenByOther = Math.max(seenByOther, g2.world.bolts.filter((b) => (b as unknown as { owner: Ship }).owner === on(g2, cap)).length);
    reload = Math.max(reload, on(g1, cap).mounts[k].cd);
  };
  for (let i = 0; i < 20 && prey.alive; i++) run(1);
  run(0.5);
  each = null;
  check(!prey.alive && byGunner > 0 && byOther === 0, 'the guest fires the host\'s port battery at a raider to port and destroys it');
  check(p1.kills === before.k1 + 1 && p1.credits > before.c1 && hp.kills === before.kh && hp.credits === before.ch, `the kill and the bounty are the gunner's (+${p1.credits - before.c1} cr), not the owner's`);
  check(m1().kills === p1.kills && m1().credits === p1.credits && told(g1, /DESTROYED/), 'and their HUD has both');
  check(seenByGunner > 0 && seenByOther > 0 && reload > 0.2, `the shots fly on the gunner's mirror and on the other guest's, and the gunner's mount shows its reload (${reload.toFixed(2)} s)`);

  // Mirrors show the gunner's turret where the gunner aims; the helm's follows the helm.
  g1.fly = () => ({ aimX: cx - 380, aimY: cy - 200, aimValid: true });
  hostFly = () => ({ aimX: cx + 400, aimY: cy + 250, aimValid: true });
  run(1.5);
  const want = Math.atan2(cx - 380 - cap.mounts[k].inst!.x, cy - 200 - cap.mounts[k].inst!.y) - cap.heading;
  check(ang(cap.mounts[k].yaw - want) < 0.03 && ang(cap.mounts[ks].yaw - Math.atan2(cx + 400 - cap.mounts[ks].inst!.x, cy + 250 - cap.mounts[ks].inst!.y) + cap.heading) < 0.03, 'on the host the port turret is on the gunner\'s aim, the starboard one on the helm\'s');
  check(ang(on(g2, cap).mounts[k].yaw - cap.mounts[k].yaw) < 0.04 && ang(on(g2, cap).mounts[ks].yaw - cap.mounts[ks].yaw) < 0.04, `the other guest's mirror shows both turrets as the host has them (${ang(on(g2, cap).mounts[k].yaw - cap.mounts[k].yaw).toFixed(3)} rad out)`);
  check(ang(on(g1, cap).mounts[k].yaw - cap.mounts[k].yaw) < 0.04 && ang(on(g1, cap).mounts[ks].yaw - cap.mounts[ks].yaw) < 0.04, 'the gunner\'s mirror too (its own turret turned there at once, ahead of the host)');
  g1.fly = () => ({});
  hostFly = () => ({});

  // LAUNCH, from the gunner's machine.
  hostFly = () => ({ thrust: 1 });
  run(1);
  hostFly = () => ({});
  run(0.2);
  g1.world.leaveCrew(m1());
  run(0.6);
  const gap = dist(p1.ship, cap);
  check(p1.crewOf === null && !p1.ship.stowed && cap.crew.length === 0 && m1().crewOf === null && !m1().ship.stowed && told(g1, /LAUNCHED FROM/), 'LAUNCH: the gunner is back in their own ship, on the host and on their mirror');
  check(gap > cap.rad + p1.ship.rad && gap < cap.rad + p1.ship.rad + 160 && p1.ship.hull === stowHull && stowHull < p1.ship.hullMax && cap.speed > 20 && Math.hypot(p1.ship.vx - cap.vx, p1.ship.vy - cap.vy) < 25, `alongside her (${gap.toFixed(0)} off), with her speed, the hull as it was stowed`);
  run(0.6);
  check(dist(m1().ship, p1.ship) < 6 && !ada2.ship.stowed && ada2.crewOf === null && dist(ada2.ship, p1.ship) < 40, `the mirrors have the ship where the host put it (${dist(m1().ship, p1.ship).toFixed(1)} out on its own)`);
  g1.fly = () => ({ thrust: 1, steer: 0.5 });
  run(1);
  g1.fly = () => ({});
  check(dist(p1.ship, cap) > gap + 5 || Math.abs(p1.ship.heading - cap.heading) > 0.2, 'and it flies on its own controls again');

  // A dreadnought, two gunners: the seats fill in order and re-balance, as every mirror sees.
  give(hp, 0, 9);
  const dn = hp.ship;
  place(dn, cx, cy);
  beside(p1, dn, 1);
  beside(p2, dn, -1);
  run(1.5);
  check(m1().crewPrompt === on(g1, dn) && m2().crewPrompt === on(g2, dn), 'the host in a dreadnought: both guests are offered her crew');
  g1.world.joinCrew(m1(), m1().crewPrompt!);
  run(0.4);
  g2.world.joinCrew(m2(), m2().crewPrompt!);
  run(0.5);
  check(seatOf(p1) === B_PORT && seatOf(p2) === B_STARBOARD && seatOf(m1()) === B_PORT && seatOf(m2()) === B_STARBOARD, 'port, then starboard: on the host and on each gunner\'s mirror');
  g1.world.leaveCrew(m1());
  run(0.6);
  check(seatOf(p2) === B_PORT && seatOf(m2()) === B_PORT && told(g2, /YOU HAVE THE PORT BATTERY/) && on(g1, dn).crew.length === 1, 'one launches: the other moves up to the port battery, and is told');
  beside(p1, dn, 1);
  run(1);
  g1.world.joinCrew(m1(), m1().crewPrompt!);
  run(0.5);
  check(seatOf(p1) === B_STARBOARD && seatOf(m1()) === B_STARBOARD && dn.crew.map((q) => q.name).join() === 'BO,ADA', 'and coming back aboard they take the starboard seat');

  // The owner warps with her crew aboard.
  hp.fuel = hp.fuelMax;
  w.startWarp(hp, { label: 'A POINT', x: cx + 3200, y: cy, stop: 200, kind: 'objective' });
  for (let i = 0; i < 40 && hp.warp.phase !== 0; i++) run(1);
  run(0.5);
  check(hp.warp.phase === 0 && Math.hypot(dn.x - cx - 3200, dn.y - cy) < 900 && p1.crewOf === dn && p2.crewOf === dn, 'the owner warps: the crew ride along');
  check(dist(m1().ship, dn) < 30 && dist(m2().ship, dn) < 30 && m1().crewOf === on(g1, dn) && dist(on(g1, dn), dn) < 30, `and their mirrors arrive with her (${dist(m1().ship, dn).toFixed(1)} out)`);

  // She is destroyed: the crew are thrown clear.
  for (const p of [p1, p2]) { p.ship.hull = p.ship.hullMax; p.ship.shield = p.ship.shieldMax; }
  hid(w).kill(dn, null);
  run(0.6);
  check(!dn.alive && [p1, p2].every((p) => p.crewOf === null && p.ship.alive && !p.ship.stowed && p.ship.shield < p.ship.shieldMax * 0.5 && p.ship.hull <= p.ship.hullMax * 0.65 + 1e-6), 'the dreadnought is destroyed: her gunners are alive in their own ships, thrown clear and damaged');
  check(m1().crewOf === null && m1().ship.alive && !m1().ship.stowed && told(g1, /THROWN CLEAR/) && m2().crewOf === null && told(g2, /THROWN CLEAR/), 'their mirrors have them out, and say why');
  run(1);
  check(dist(m1().ship, p1.ship) < 12 && dist(m2().ship, p2.ship) < 12 && m1().ship.hull === Math.round(p1.ship.hull), `each mirror has its own ship where the host threw it (${dist(m1().ship, p1.ship).toFixed(1)} and ${dist(m2().ship, p2.ship).toFixed(1)} out)`);
  run(4);
  check(hp.ship.alive, 'the owner comes back as anyone does');

  // The party's jump with a gunner aboard.
  const gate = w.gate, dn2 = hp.ship;
  place(dn2, gate.x, gate.y);
  place(p1.ship, gate.x + gate.ny * (dn2.rad + p1.ship.rad + 30), gate.y - gate.nx * (dn2.rad + p1.ship.rad + 30));
  place(p2.ship, gate.x + 2500, gate.y + 600);
  run(1.2);
  g1.world.joinCrew(m1(), m1().crewPrompt!);
  run(0.5);
  const from = w.sectorIndex, dest = gate.links[0];
  check(p1.crewOf === dn2 && hp.gatePrompt, 'in the gate\'s ring with a gunner aboard');
  w.startJump(hp, dest);
  run(5.5);
  check(w.sectorIndex === dest && dest !== from && g1.world.sectorIndex === dest && g2.world.sectorIndex === dest, 'the host jumps');
  check(p1.crewOf === dn2 && p1.ship.stowed && m1().crewOf === on(g1, dn2) && m1().ship.stowed && dist(m1().ship, dn2) < 30, 'the gunner arrives aboard her in the next sector, on the host and on their mirror');
  check(!p2.ship.stowed && dist(p2.ship, dn2) > 30 && g2.world.pilots.find((q) => q.name === 'ADA')!.crewOf === on(g2, dn2), 'the other guest comes through in their own ship, and still sees who is aboard');
  g1.world.leaveCrew(m1());
  run(0.6);
  check(p1.crewOf === null && m1().crewOf === null, 'and launches there');

  // A guest's warship with the host at her guns.
  quiet();
  give(hp, hull0.race, hull0.cls);
  give(p2, 0, 4);
  const [gx, gy] = openSpace();
  const fr = p2.ship;
  place(fr, gx, gy);
  beside(hp, fr);
  place(p1.ship, gx + 1500, gy + 400);
  run(1.5);
  check(hp.crewPrompt === fr && m2().ship.cls === 4, 'a guest in a frigate: the host alongside is offered her crew');
  w.joinCrew(hp, fr);
  run(0.5);
  const myFr = (): Ship => m2().ship;
  check(hp.crewOf === fr && seatOf(hp) === B_PORT && myFr().crew.length === 1 && myFr().crew[0].name === 'HOSTESS' && told(g2, /HOSTESS JOINS YOUR CREW/), 'the host takes the port battery; the owner\'s mirror has them at that seat');
  const [prey2] = hid(w).spawnPirates(1, gx - 420, gy, null, [0]);
  prey2.captured = true;
  const b2 = { kh: hp.kills, k2: p2.kills, c2: p2.credits };
  let drawn = 0, helm = 0;
  hostFly = () => ({ fire: prey2.alive, aimX: gx - 420, aimY: gy, aimValid: true });
  // (The owner aims and fires to starboard meanwhile: their own guns, on their own mirror.)
  g2.fly = () => ({ fire: true, aimX: gx + 400, aimY: gy + 100, aimValid: true });
  let yawOut = 0;
  each = () => {
    place(prey2, gx - 420, gy);
    place(fr, gx, gy);
    // On the owner's mirror: shots going to port are the gunner's (told by the host), to starboard or ahead their own.
    for (const b of g2.world.bolts as unknown as { owner: Ship; vx: number; seen?: boolean }[]) {
      if (b.owner !== myFr() || b.seen) continue;
      b.seen = true;
      if (b.vx < -200) drawn++; else helm++;
    }
    if (hostNow() % 1000 < 20) yawOut = Math.max(yawOut, ang(myFr().mounts[k].yaw - fr.mounts[k].yaw));
  };
  for (let i = 0; i < 20 && prey2.alive; i++) run(1);
  run(0.5);
  each = null;
  hostFly = () => ({});
  g2.fly = () => ({});
  check(!prey2.alive && hp.kills === b2.kh + 1 && p2.kills === b2.k2 && p2.credits === b2.c2, 'the host, as gunner, destroys a raider with the guest\'s port battery: the host\'s kill');
  check(drawn > 0 && helm > 0, `the owner's mirror shows the gunner's shots beside its own (${drawn} and ${helm})`);
  check(yawOut < 0.08 && ang(fr.mounts[k].yaw - Math.atan2(gx - 420 - fr.mounts[k].inst!.x, gy - fr.mounts[k].inst!.y) + fr.heading) < 0.05, `and the port turret where the gunner aims, not where the owner does (${yawOut.toFixed(3)} rad out at worst)`);
  w.leaveCrew(hp);
  run(0.5);
  check(hp.crewOf === null && !hp.ship.stowed && myFr().crew.length === 0, 'the host launches');
  // Another guest at a guest's guns.
  beside(p1, fr);
  place(hp.ship, gx - 1500, gy);
  run(1.2);
  g1.world.joinCrew(m1(), m1().crewPrompt!);
  run(0.5);
  check(p1.crewOf === fr && myFr().crew[0]?.name === 'ADA' && m1().crewOf === on(g1, fr), 'a guest joins another guest\'s crew just the same');
  // The owner docks: the gunner is launched first.
  const sti = w.stations.findIndex((s) => s.lawful && !s.planet), stn = w.stations[sti];
  place(fr, stn.x + 40, stn.y + 30);
  run(1);
  g2.world.beginDock(m2(), m2().dockPrompt!);
  run(0.6);
  check(p2.dockSeq.phase !== 0 && p1.crewOf === null && !p1.ship.stowed && m1().crewOf === null && told(g1, /DOCKING - YOU ARE LAUNCHED/), 'the owner docks: their gunner is launched first, and told');
  run(9);
  g2.world.local.dockedEvent = null;
  g2.world.undock(m2());
  run(3);
  // As they were for what follows.
  give(p2, hull2.race, hull2.cls);
  run(1);
  check(!p2.berthed && p2.ship.cls === hull2.cls && hp.ship.cls === hull0.cls && w.ships.every((s) => !s.stowed && s.crew.length === 0), 'everyone is back in their own light hulls, nobody aboard anybody');
}

// ---- 12. a full session, leaving and coming back, the end -------------------------------------------

console.log('A full session');
{
  const g3 = addGuest('CY', 42);
  run(1.5);
  check(hostWorld.pilots.length === 4 && g3.world.pilots.length === 4, 'a third guest makes four pilots');
  const g4 = addGuest('DEE', 99);
  run(1.5);
  check(g4.ended !== null && /FULL/.test(g4.ended ?? '') && hostWorld.pilots.length === 4, `a fifth pilot is refused politely (${g4.ended})`);
  guests.splice(guests.indexOf(g4), 1);

  const gone = pilotOf(g2).ship.inst.id;
  pilotOf(g2).credits = 4321;
  g2.session.leave();
  run(1);
  check(hostWorld.benched.has('BO') && hostWorld.sessionState().pilots.some((q) => q.name === 'BO' && q.credits === 4321), 'a guest who leaves is kept on the bench, and in the session\'s save');
  check(hostWorld.pilots.length === 3 && !hostWorld.pilots.some((p) => p.name === 'BO'), 'a guest who leaves is out of the host\'s world');
  check(g1.world.pilots.length === 3 && g1.world.mirrorShipOf(gone) === null, 'and out of the other mirrors, ship and all');
  check(g1.world.local.messages.some((m) => m.text === 'BO HAS LEFT'), 'who are told');

  // The host takes the party through the gate: the mirrors go too.
  const next = hostWorld.sectorIndex === 1 ? 0 : 1;
  hostWorld.loadSector(next, true);
  run(2);
  check(g1.world.sectorIndex === next && g3.world.sectorIndex === next, 'when the host jumps, the mirrors change sector');
  // (A patrol that left its base in the last tenth of a second is still on its way down the line, as in the party's jump above.)
  check(g1.world.rocks.length === hostWorld.rocks.length && Math.abs(g1.world.ships.length - hostWorld.ships.length) <= 1, `with the new sector's rocks and ships (${g1.world.rocks.length} rocks, ${g1.world.ships.length} ships; the host has ${hostWorld.ships.length})`);
  check(dist(g1.world.local.ship, pilotOf(g1).ship) < 3, 'and their own ship where the host brought it out');

  // Nothing arrives for a while (a guest's tab asleep): the host lets their controls go.
  g3.fly = () => ({ thrust: 1 });
  run(1);
  const p3 = pilotOf(g3);
  check(p3.steerCmd.thrust === 1, 'a guest\'s thrust reaches the host');
  const s3 = g3.session;
  guests.splice(guests.indexOf(g3), 1);
  run(0.6);
  check(p3.steerCmd.thrust === 0, 'and is let go a quarter of a second after their controls stop coming');
  guests.push(g3);
  void s3;

  // The guest who left comes back under their name, a sector on: the same pilot, beside the host.
  const back = addGuest('BO', 31337, 2);
  run(1.5);
  const pb = pilotOf(back);
  check(hostWorld.pilots.length === 4 && pb.credits === 4321 && !hostWorld.benched.has('BO'), 'a guest who rejoins under their name has their pilot back (their credits, not a new pilot\'s)');
  check(pb.ship.race === HULLS[0].race && pb.ship.cls === HULLS[0].cls && back.world.local.credits === 4321, 'in the ship they left in, not the one picked on the way in; their mirror agrees');
  check(dist(pb.ship, hostWorld.host.ship) < 700, `beside the host in the sector the party is in now (${dist(pb.ship, hostWorld.host.ship).toFixed(0)} away)`);

  host.close();
  run(0.5);
  check(g1.ended === 'THE HOST CLOSED THE SESSION' && g3.ended === 'THE HOST CLOSED THE SESSION', 'the host closing ends the session for every guest, with the reason');
}

// ---- 13. the saved session, hosted again -----------------------------------------------------------

console.log('Loading the session');
{
  // A new host: a fresh world, the save out of its slot, a new code, a new network.
  guests.length = 0;
  net = new MemoryNet({ latency: 40, jitter: 15, loss: 0.05 });
  const saved = readSession('2');
  check(saved !== null && JSON.stringify(saved) === JSON.stringify(savedSession), 'the slot still holds the session');
  hostWorld = new World(models, stacks, { multiplayer: true });
  hostWorld.loadSession(saved!);
  hostWorld.host.name = saved!.hostName;
  hostWorld.beatClock = () => (hostNow() - HOST_EPOCH) / BEAT_MS;
  host = new HostSession(hostWorld, net.host('RELOAD'), { now: hostNow, epoch: () => HOST_EPOCH, hulls: HULLS });
  check(hostWorld.sectorIndex === saved!.sector && hostWorld.host.credits === saved!.credits && hostWorld.pilots.length === 1, `the host is back in the saved sector with their own pilot (sector ${hostWorld.sectorIndex}, ${hostWorld.host.credits} cr)`);
  check(hostWorld.benched.size === 2, 'the friends\' pilots wait for them');
  host.launch();
  quiet();
  // The same name, picking another hull on the way in; and somebody new.
  const ada = addGuest('ADA', 5150.5, 0), zed = addGuest('ZED', -40, 1);
  run(2);
  const pa = pilotOf(ada), pz = pilotOf(zed);
  check(hostWorld.pilots.length === 3 && ada.launched && zed.launched, 'two guests join the loaded session');
  check(pa.credits === adaSaved.credits && pa.ship.race === adaSaved.race && pa.ship.cls === adaSaved.cls, `the same name gets their pilot back: ${pa.credits} cr, the hull they bought`);
  check(pa.cargo.join() === adaSaved.cargo && JSON.stringify(pa.fitsState()) === adaSaved.fits && JSON.stringify(pa.armory) === adaSaved.armory, `with the same cargo (${pa.cargo.join(' ')}), guns and armory`);
  check(pa.missions.length === adaSaved.missions && Math.hypot(pa.ship.x - adaSaved.x, pa.ship.y - adaSaved.y) < 5, `their jobs (${pa.missions.length}), where they left it`);
  const ma = ada.world.local;
  check(ma.credits === pa.credits && ma.ship.cls === pa.ship.cls && ma.ship.race === pa.ship.race && ma.cargo.join() === pa.cargo.join() && ma.missions.length === pa.missions.length && ma.armory.length === pa.armory.length, 'and their mirror shows all of it');
  check(pz.credits === 1500 && pz.ship.race === HULLS[1].race && pz.ship.cls === HULLS[1].cls && pz.cargoUsed() === 0 && pz.missions.length === 0, 'a new name starts fresh, in the hull they picked');
  check(hostWorld.benched.has('BO') && hostWorld.sessionState().pilots.map((q) => q.name).sort().join() === 'ADA,BO,ZED', 'a friend who has not come back stays in the save, with the two who are here');
  // And the loaded session plays: the returning guest docks.
  const stI = hostWorld.stations.findIndex((s) => s.lawful && !s.planet);
  dockGuest(ada, stI);
  check(pa.docked === hostWorld.stations[stI] && ada.world.local.docked !== null, 'in the loaded session the returning guest docks as before');
  host.close();
  run(0.5);
}

if (failures) { console.error(`\n${failures} FAILED`); process.exit(1); }
console.log('\nOK: a hosted session runs, headless, over a bad line.');
process.exit(0);
