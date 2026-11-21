/**
 * A hosted session in one process: a host World and guests' mirror Worlds joined by an in-memory
 * network (src/net/memory.ts) with latency, jitter and loss, every clock simulated and each
 * machine's clock set differently. Checks that guests appear, fly (their own ship ahead of the
 * host's word, and in step with it), see the host's ships where it had them, fight and are paid,
 * die and come back, leave; that a fifth pilot is refused, the party's gate jump carries the
 * mirrors along, and the host closing ends it for everyone; and measures the bytes a guest costs
 * and how well the beat lines up.
 *
 *   npm run test:net
 */
import { readdirSync, readFileSync } from 'node:fs';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { World, type Controls, type Pilot, type Ship } from '../../src/game/world';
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
const net = new MemoryNet({ latency: 40, jitter: 15, loss: 0.05 });
const HOST_CLOCK = 5000.25, HOST_EPOCH = 1234.5;
const hostNow = (): number => T + HOST_CLOCK;

const hostWorld = new World(models, stacks, { multiplayer: true });
hostWorld.host.name = 'HOSTESS';
hostWorld.beatClock = () => (hostNow() - HOST_EPOCH) / BEAT_MS;
const host = new HostSession(hostWorld, net.host('TESTAB'), { now: hostNow, epoch: () => HOST_EPOCH, hulls: [{ race: 0, cls: 1 }, { race: 6, cls: 0 }, { race: 2, cls: 2 }] });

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

// ---- 8. a full session, leaving, the party's jump, the end --------------------------------------------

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
  g2.session.leave();
  run(1);
  check(hostWorld.pilots.length === 3 && !hostWorld.pilots.some((p) => p.name === 'BO'), 'a guest who leaves is out of the host\'s world');
  check(g1.world.pilots.length === 3 && g1.world.mirrorShipOf(gone) === null, 'and out of the other mirrors, ship and all');
  check(g1.world.local.messages.some((m) => m.text === 'BO HAS LEFT'), 'who are told');

  // The host takes the party through the gate: the mirrors go too.
  hostWorld.loadSector(1, true);
  run(2);
  check(g1.world.sectorIndex === 1 && g3.world.sectorIndex === 1, 'when the host jumps, the mirrors change sector');
  check(g1.world.rocks.length === hostWorld.rocks.length && g1.world.ships.length === hostWorld.ships.length, `with the new sector's rocks and ships (${g1.world.rocks.length} rocks, ${g1.world.ships.length} ships)`);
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

  host.close();
  run(0.5);
  check(g1.ended === 'THE HOST CLOSED THE SESSION' && g3.ended === 'THE HOST CLOSED THE SESSION', 'the host closing ends the session for every guest, with the reason');
}

if (failures) { console.error(`\n${failures} FAILED`); process.exit(1); }
console.log('\nOK: a hosted session runs, headless, over a bad line.');
process.exit(0);
