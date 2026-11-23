/**
 * The hive, headless (docs/planet-plan.md, phase 3): 200 seeds each give a connected cave with the relic
 * reachable and the heart deepest, membranes on necks, a sealed one into the heart; on foot, sealed
 * membranes open when their nest is cleared and only then, ordinary ones give way to gunfire, eggs hatch
 * only near a boarder, the cut runs while someone holds the heart and wakes its walls, a guardian's
 * front turns shots, acid splashes and burns, the bugs never surrender; difficulty and party scale the
 * brood; a pilot lands at the mouth, goes in and comes out with the relic (paid, the hive left empty of
 * it), and dying is a retry; and a host and a guest walk a shared hive from the mouth to the relic and
 * back out (tools/mp/boardbot.ts), the guest's mirror agreeing with the host.
 *
 *   npm run test:hive
 */
import { readdirSync, readFileSync } from 'node:fs';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { World, type Controls, type Ship } from '../../src/game/world';
import { Boarding, FOOT_REST, type BoardingSetup } from '../../src/game/boarding';
import { T_DOOR, T_FLOOR, T_VOID, T_WALL, TILE, B_FREE, type Deck } from '../../src/game/boardingDeck';
import { K_HEART, K_MOUTH, K_NEST, bfsDist, generateHive } from '../../src/game/hiveDeck';
import { BUG_CRAWLER, BUG_GUARDIAN, BUG_QUEEN, BUG_SPITTER } from '../../src/game/hiveArt';
import { bugsScale } from '../../src/game/bugs';
import { D_ACE, D_EASY, D_NORMAL } from '../../src/game/difficulty';
import { G_RESIN } from '../../src/game/economy';
import { C_FIGHTER, R_HELIOS } from '../../src/game/races';
import { surfaceIndexOf, SURFACES } from '../../src/world/surface';
import { MemoryNet } from '../../src/net/memory';
import { GuestSession, HostSession } from '../../src/net/session';
import { BEAT_MS } from '../../src/net/protocol';
import { botFrame, meOf } from '../mp/boardbot';

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));
{
  let s = 4242;
  Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

let failures = 0;
const check = (ok: boolean, msg: string): void => { if (!ok) { failures++; console.error(`FAIL: ${msg}`); } else console.log(`  ok  ${msg}`); };
const note = (msg: string): void => console.log(`      ${msg}`);

/* eslint-disable @typescript-eslint/no-explicit-any */
const ST_COMBAT = 1, ST_DEAD = 4, ST_EGG = 5;
const D4 = (W: number): number[] => [1, -1, W, -W];

// ---- the cave ---------------------------------------------------------------------------------
console.log('The cave (200 seeds):');
{
  let connected = 0, reach = 0, deepest = 0, necks = 0, sealed = 0, sealOk = 0, clutched = 0, brood = 0;
  const kinds = ['crystal', 'toxic', 'rock', 'ice'] as const;
  for (let s = 0; s < 200; s++) {
    const d: Deck = generateHive(s * 7919 + 17, 1 + (s % 4), kinds[s % 4], 0.75 + (s % 5) * 0.15, true);
    const hv = d.hive!, W = d.W, N = W * d.H;
    // Connected: every floor tile is reached from the mouth through floor and membranes (taken as open).
    const open = new Uint8Array(N);
    for (let i = 0; i < N; i++) open[i] = d.tile[i] === T_FLOOR || d.tile[i] === T_DOOR ? 1 : 0;
    const inner = d.hatch + 1;
    const all = bfsDist(open, W, d.H, inner);
    let lost = 0;
    for (let i = 0; i < N; i++) if (open[i] && all[i] < 0) lost++;
    if (lost === 0 && d.tile[d.hatch] === T_WALL && d.region[inner] === hv.mouth && d.rooms[hv.mouth].kind === K_MOUTH) connected++;
    // The relic in the heart, reachable (walking round what blocks), and the heart the deepest chamber.
    const walk = new Uint8Array(N);
    for (let i = 0; i < N; i++) walk[i] = (d.tile[i] === T_FLOOR && d.block[i] === B_FREE) || d.tile[i] === T_DOOR ? 1 : 0;
    const dist = bfsDist(walk, W, d.H, inner);
    const dh = Math.min(...D4(W).map((o) => (dist[d.itemCell + o] >= 0 ? dist[d.itemCell + o] : 1e9)));
    if (dh < 1e9 && d.region[d.itemCell] === hv.heart && d.rooms[hv.heart].kind === K_HEART) reach++;
    if (d.rooms.every((rm) => rm.kind === K_HEART || dist[Math.floor(rm.cy) * W + Math.floor(rm.cx)] <= dh)) deepest++;
    // Membranes sit in necks: floor before and after along the way through, rock either side across it.
    const neckOk = d.doors.every((dr) => {
      const i = dr.ty * W + dr.tx, along = dr.axis === 1 ? 1 : W, across = dr.axis === 1 ? W : 1;
      const rock = (t: number) => t === T_WALL || t === T_VOID;
      return d.tile[i] === T_DOOR && d.tile[i + along] === T_FLOOR && d.tile[i - along] === T_FLOOR && rock(d.tile[i + across]) && rock(d.tile[i - across]) && dr.a !== dr.b;
    });
    if (neckOk && d.doors.length >= 3) necks++;
    // A sealed membrane into the heart, its nest reachable from the mouth with every sealed membrane shut.
    const intoHeart = d.doors.findIndex((dr) => dr.b === hv.heart);
    if (intoHeart >= 0 && hv.seal[intoHeart] >= 0) sealed++;
    const shut = new Uint8Array(walk);
    hv.seal.forEach((n, k) => { if (n >= 0) shut[d.doors[k].ty * W + d.doors[k].tx] = 0; });
    const pre = bfsDist(shut, W, d.H, inner);
    if (hv.seal.every((n) => n < 0 || (d.rooms[n].kind === K_NEST && d.rooms[n].cells.some((c) => pre[c] >= 0) && hv.clutches.some((c) => c.room === n)))) sealOk++;
    if (hv.nests.every((n) => hv.clutches.filter((c) => c.room === n).length >= 2) && hv.clutches.every((c) => d.machAt[c.ty * W + c.tx] >= 0)) clutched++;
    if (d.crew.some((c) => c.type === BUG_QUEEN && c.room === hv.heart) && hv.hatch.length === d.crew.length && hv.hatch.some((h) => h === -2) && hv.clutches.every((_, k) => hv.hatch.includes(k))) brood++;
  }
  check(connected === 200, `connected, the way in at the mouth (${connected}/200)`);
  check(reach === 200, `the relic in the heart, reachable (${reach}/200)`);
  check(deepest === 200, `the heart the deepest chamber by walking distance (${deepest}/200)`);
  check(necks === 200, `membranes on necks, three or more to a cave (${necks}/200)`);
  check(sealed === 200, `a sealed membrane into the heart (${sealed}/200)`);
  check(sealOk === 200, `every seal's nest reachable with all the seals shut, with clutches in it (${sealOk}/200)`);
  check(clutched === 200, `two or more clutches to every nest (${clutched}/200)`);
  check(brood === 200, `a queen in the heart, an egg in every clutch, bugs in the heart's walls (${brood}/200)`);
  const a = generateHive(99, 2, 'crystal', 1), b = generateHive(99, 2, 'crystal', 1);
  check(a.tile.every((t, i) => t === b.tile[i]) && a.crew.length === b.crew.length, 'the same seed gives the same cave (host and guests build it alike)');
  const t0 = Date.now();
  for (let s = 0; s < 20; s++) generateHive(1000 + s, 4, 'crystal', 1.5);
  note(`${((Date.now() - t0) / 20).toFixed(1)} ms to generate a cave`);
}

// ---- on foot -----------------------------------------------------------------------------------
const SETUP: BoardingSetup = { race: 0, cls: 6, label: 'THE HIVE UNDER LUMEN SHARD', seed: 777, down: [], damage: 0, hive: { kind: 'crystal', item: 'RELIC', brood: true, count: 1, hp: 1 } };
const stepB = (b: Boarding, secs: number, each?: () => void): void => { for (let t = 0; t < secs; t += 1 / 60) { each?.(); b.frame(1 / 60, FOOT_REST); } };
const at = (b: any, x: number, y: number): void => { b.me.x = x; b.me.y = y; b.camX = x; b.camY = y; };
const floorNear = (b: any, x: number, y: number, minD = 0): [number, number] => {
  const d: Deck = b.deck;
  let best: [number, number] = [x, y], bd = Infinity;
  for (let i = 0; i < d.W * d.H; i++) {
    if (d.tile[i] !== T_FLOOR || d.block[i] !== B_FREE) continue;
    const cx = ((i % d.W) + 0.5) * TILE, cy = (((i / d.W) | 0) + 0.5) * TILE, dd = Math.hypot(cx - x, cy - y);
    if (dd >= minD && dd < bd && b.los(cx, cy, x, y)) { bd = dd; best = [cx, cy]; }
  }
  return best;
};
/** The boarder can't be hurt (for checks that are not about getting hurt). */
const tough = (b: any): void => { b.me.hp = 100; b.me.suit = 60; b.me.dead = false; };

console.log('On foot:');
{
  const b = new Boarding(SETUP) as any;
  check(b.machines.length === 0 && b.down.every((x: boolean) => x) && !b.derelict, 'none of a ship\'s parts: no systems, no bridge, no reactor');
  check(b.clutches.length >= 4 && b.growths.length > 10 && b.item && b.lockers.length >= 4, `clutches ${b.clutches.length}, growths ${b.growths.length}, cocoons ${b.lockers.length}, the relic`);
  const eggs = () => b.crew.filter((c: any) => c.state === ST_EGG && c.egg >= 0).length;
  const e0 = eggs();
  // At the mouth nothing hatches (no clutch is near).
  stepB(b, 4, () => tough(b));
  check(eggs() === e0, `no egg hatches with nobody near (${e0} eggs)`);
  // Beside a clutch, in sight of it: it wobbles, then an egg breaks out, from that clutch and no other.
  const k = 0, cl = b.clutches[k];
  const [sx, sy] = floorNear(b, cl.x, cl.y, 2.2 * TILE);
  at(b, sx, sy);
  let wob = false;
  const before = b.crew.map((c: any) => c.state);
  stepB(b, 1.6, () => { tough(b); if (cl.wob > 0) wob = true; });
  const hatched = b.crew.filter((c: any, i: number) => before[i] === ST_EGG && c.state !== ST_EGG);
  check(wob && hatched.length >= 1 && hatched.every((c: any) => c.egg === k), `near clutch 0 it wobbles and hatches ${hatched.length} crawler(s), from it alone`);
  check(hatched.every((c: any) => c.type === BUG_CRAWLER && Math.hypot(c.x - cl.x, c.y - cl.y) < 2.2 * TILE), 'a crawler, out by its clutch');
  // A sealed membrane shrugs off fire; it withers when the last clutch of its nest bursts.
  const si = b.doors.findIndex((dr: any) => dr.seal >= 0);
  const dr = b.doors[si], nest = dr.seal;
  b.hitMembrane(si, 500, b.me);
  check(dr.locked, 'a sealed membrane takes no harm from a shot');
  const mine = b.clutches.map((c: any, i: number) => (c.room === nest ? i : -1)).filter((i: number) => i >= 0);
  for (const i of mine.slice(0, -1)) b.hitClutch(i, 999, b.me);
  check(dr.locked, `still sealed with one clutch of its nest left (${mine.length} in it)`);
  const unborn = b.crew.filter((c: any) => c.state === ST_EGG && c.egg === mine[0]).length;
  check(b.crew.filter((c: any) => c.egg === mine[0] && c.state === ST_DEAD && c.gone).length >= 0 && unborn === 0, 'the eggs in a burst clutch die with it');
  b.hitClutch(mine[mine.length - 1], 999, b.me);
  check(!dr.locked && dr.stuck === 1, 'the last clutch burst: the sealed membrane withers open');
  const resin = b.me.tally.cargo.find((c: [number, number]) => c[0] === G_RESIN);
  check(!!resin && resin[1] === mine.length, `each clutch is worth a unit of XENO RESIN (${resin?.[1]})`);
  // An ordinary membrane gives way to enough fire, through the same impact a bolt makes.
  const oi = b.doors.findIndex((q: any) => q.seal < 0 && q.locked);
  const od = b.doors[oi];
  let shots = 0;
  while (od.locked && shots < 100) { b.hitMembrane(oi, 12, b.me); shots++; }
  check(!od.locked && shots > 3 && shots < 20, `an ordinary membrane gives way after ${shots} pistol shots`);
  // The guardian's front.
  const g = b.crew.find((c: any) => c.type === BUG_GUARDIAN && c.state !== ST_EGG);
  if (g) {
    const hp0 = g.hp;
    g.yaw = 0;
    b.hitCrew(g, 20, b.me, 0, -100);
    const front = hp0 - g.hp;
    b.hitCrew(g, 20, b.me, 0, 100);
    const back = hp0 - front - g.hp;
    check(front < back * 0.3, `a guardian's armoured face turns shots (${front.toFixed(1)} in front, ${back.toFixed(1)} behind)`);
  } else check(false, 'a guardian awake in the cave');
  // Bugs never surrender, even shot to the edge of death; a spitter dies in a splash of acid.
  const sp = b.crew.find((c: any) => c.type === BUG_SPITTER && c.state !== ST_EGG && c.state !== ST_DEAD);
  sp.hp = 2;
  const loot0 = b.me.tally.loot;
  b.hitCrew(sp, 5, b.me);
  check(sp.state === ST_DEAD && b.puddles.length > 0 && b.me.tally.loot > loot0, `a spitter dies in a splash (bounty ${b.me.tally.loot - loot0} CR)`);
  check(b.crew.every((c: any) => c.state !== 3), 'no bug ever has its hands up');
  // Acid burns whoever stands in it.
  b.puddles.push({ x: b.me.x, y: b.me.y, t: 3 });
  b.me.suit = 0;
  const hpA = b.me.hp;
  for (const c of b.crew) if (c.state !== ST_DEAD) c.state = ST_EGG;
  stepB(b, 1);
  check(b.me.hp < hpA - 4, `standing in acid burns (${(hpA - b.me.hp).toFixed(0)} hp in a second)`);
  b.puddles.length = 0;
}
{
  // The cut: held, not keyed; it wakes the heart's walls, and the relic is the cutter's when it is done.
  const b = new Boarding(SETUP) as any;
  const [rx, ry] = floorNear(b, b.item.x, b.item.y, 0.5 * TILE);
  at(b, rx, ry);
  b.findUse();
  check(b.promptKind === 6 && b.prompt.includes('CUT THE RELIC FREE'), `at the relic: "${b.prompt}"`);
  b.use();
  check(b.cut === 0 && b.woke > 0, 'E begins the cut, and the heart wakes');
  const walls0 = b.crew.filter((c: any) => c.state === ST_EGG && c.egg === -2).length;
  stepB(b, 3, () => tough(b));
  check(b.cut > 0.4 && b.cut < 0.6 && !b.item.taken, `three seconds in: ${(b.cut * 100).toFixed(0)}%`);
  const walls1 = b.crew.filter((c: any) => c.state === ST_EGG && c.egg === -2).length;
  check(walls1 < walls0, `bugs break out of the heart's walls (${walls0 - walls1} so far)`);
  // Walk away: it waits.
  const [fx, fy] = floorNear(b, b.item.x, b.item.y, 5 * TILE);
  at(b, fx, fy);
  const c0 = b.cut;
  stepB(b, 1, () => tough(b));
  check(Math.abs(b.cut - c0) < 1e-6, 'away from the relic the cut waits');
  at(b, rx, ry);
  stepB(b, 3.4, () => tough(b));
  check(b.item.taken && b.result.item, 'held to the end: the relic is cut free and is the boarder\'s');
  // Out by the mouth: with the relic, leaving comes first there.
  const d: Deck = b.deck;
  at(b, ((d.hatch % d.W) + 1.5) * TILE, (((d.hatch / d.W) | 0) + 0.5) * TILE);
  b.findUse();
  check(b.promptKind === 1 && b.prompt.includes('LEAVE THE HIVE'), `at the mouth: "${b.prompt}"`);
  b.use();
  check(b.done && !b.result.died, 'E at the mouth leaves the hive');
}

// ---- difficulty and party ---------------------------------------------------------------------
console.log('Difficulty and party:');
{
  const brood = (level: number, party: number): number => {
    const sc = bugsScale(level, 0.5, party);
    const d = generateHive(4242, party, 'crystal', sc.count, true);
    return d.crew.length;
  };
  const easy = brood(D_EASY, 1), norm = brood(D_NORMAL, 1), ace = brood(D_ACE, 1), four = brood(D_NORMAL, 4);
  check(easy < norm && norm < ace, `the brood grows with difficulty (easy ${easy}, normal ${norm}, ace ${ace})`);
  check(four > norm * 1.3, `and with the party (one ${norm}, four ${four})`);
  const hp = (level: number, party: number): number => { const sc = bugsScale(level, 0.5, party); const b = new Boarding({ ...SETUP, party, hive: { ...SETUP.hive!, count: sc.count, hp: sc.hp } }) as any; return b.crewHp(BUG_CRAWLER); };
  check(hp(D_EASY, 1) < hp(D_ACE, 1) && hp(D_NORMAL, 1) < hp(D_NORMAL, 4), `each bug is tougher too (crawler ${hp(D_EASY, 1)} easy, ${hp(D_ACE, 1)} ace, ${hp(D_NORMAL, 4)} for four)`);
}

// ---- the landing, single player ---------------------------------------------------------------
const fb = new FrameBuffer();
fb.resize(320, 180);
const models = buildModels();
const stacks = new StackRenderer(fb, new Camera());
const LUMEN = surfaceIndexOf(2, 'LUMEN SHARD');
const lumenDef = SURFACES.find((d) => d.planet === 'LUMEN SHARD')!;
const site = lumenDef.hive!;
const put = (s: Ship, x: number, y: number, heading = 0): void => { s.x = x; s.y = y; s.heading = heading; s.vx = s.vy = 0; s.angVel = 0; };
const quiet = (w: World): void => {
  const h = w as any;
  h.raidTimer = h.distressTimer = h.trafficTimer = 1e9;
  w.bugs.ambient = false;
  for (const s of w.ships) if (!s.pilot) s.alive = false;
  w.update(1 / 60);
  w.bolts.length = 0;
  w.bugs.swarms.length = 0;
};
const run = (w: World, secs: number, each?: () => boolean | void): number => {
  let t = 0;
  for (; t < secs; t += 1 / 60) { w.update(1 / 60); if (each?.() === true) break; }
  return t;
};

console.log('Landing at the hive (single player):');
{
  const w = new World(models, stacks, {});
  w.npcSpecials = false;
  w.loadSector(LUMEN, false);
  quiet(w);
  const me = w.host, p = me.ship;
  put(p, site.x + 900, site.y);
  run(w, 0.2);
  check(!me.hivePrompt, 'far from the mouth: no LAND prompt');
  put(p, site.x + 120, site.y);
  const bug = w.bugs.spawn(1, site.x + 300, site.y + 100);
  run(w, 0.2, () => { put(p, site.x + 120, site.y); });
  check(!me.hivePrompt, 'over it with a bug within 600: no LAND prompt');
  bug.alive = false;
  run(w, 0.2, () => { put(p, site.x + 120, site.y); });
  check(me.hivePrompt, 'over the clearing, slow, no bug near: LAND AT THE HIVE');
  w.beginHive(me);
  check(me.hiveSeq.phase === 1 && me.berthed, 'the flare down begins (the pilot is out of the fight meanwhile)');
  run(w, 3, () => me.boarding !== null);
  const b = me.boarding as any;
  check(!!b && b.hive && me.hiveSeq.phase === 2, 'down at the mouth: in on foot');
  check(Math.abs(p.z - w.surface!.groundZ(p.x, p.y)) < 1 && Math.hypot(p.x - site.x, p.y - site.y) < 100, 'the ship parked on the ground by the mouth');
  check(b.setup.hive.item === "CORWIN'S RECORDER" && b.setup.party === 1, "the hive has its relic: Corwin's recorder");
  // Through it by fiat: the relic cut free, bounties and resin, then out by the mouth.
  b.me.tally.loot = 140;
  b.me.tally.cargo.push([G_RESIN, 3]);
  b.item.taken = true;
  b.result.item = true;
  b.done = true;
  const cr0 = me.credits, resin0 = me.cargo[G_RESIN];
  w.endBoarding(me);
  check(me.boarding === null && me.hiveSeq.phase === -1, 'out: the lift-off begins');
  check(me.credits === cr0 + 140 + 1200 && me.cargo[G_RESIN] === resin0 + 3, `paid: ${me.credits - cr0} CR and ${me.cargo[G_RESIN] - resin0} XENO RESIN`);
  check(w.hiveRelics.has('LUMEN SHARD'), 'the relic is out of the hive for good');
  run(w, 3);
  check(me.hiveSeq.phase === 0 && Math.abs(p.z) < 1 && p.inst.scale > p.scale * 0.95, 'back up in the flight plane, flying');
  // Back down: the relic is gone from it. Then die in there: a retry, from orbit.
  put(p, site.x + 120, site.y);
  run(w, 0.2, () => { put(p, site.x + 120, site.y); });
  w.beginHive(me);
  run(w, 3, () => me.boarding !== null);
  const b2 = me.boarding as any;
  check(!!b2 && !b2.item, 'a second visit: no relic left in it');
  b2.result.died = true;
  b2.done = true;
  const cr1 = me.credits;
  w.endBoarding(me);
  check(me.credits === cr1 && p.alive && w.descent.phase === -1, 'died in the hive: nothing lost but what was found, and the climb to orbit begins');
  run(w, 4);
  check(w.sectorIndex === lumenDef.sector && w.surface === null && p.alive, 'Razz wakes in orbit over LUMEN SHARD, ship and all, free to fly down again');
}

// ---- a shared hive: host and guest, mouth to relic and back out ---------------------------------
console.log('A shared hive (host and guest):');
{
  const DT = 1 / 60;
  let T = 0;
  const net = new MemoryNet({ latency: 40, jitter: 15, loss: 0.03 });
  const hostNow = (): number => T + 5000;
  const hw = new World(models, stacks, { multiplayer: true });
  hw.npcSpecials = false;
  hw.host.name = 'HOSTESS';
  hw.beatClock = () => hostNow() / BEAT_MS;
  hw.loadSector(LUMEN, false);
  quiet(hw);
  const host = new HostSession(hw, net.host('HIVEAB'), { now: hostNow, epoch: () => 0, hulls: [{ race: R_HELIOS, cls: C_FIGHTER }] });
  const gw = new World(models, stacks, { mirror: true });
  const link = net.join();
  const gs = new GuestSession(gw, link, { name: 'ADA', hull: 0, now: () => T + 777, kept: null, key: '' });
  gw.beatClock = () => { const b = gs.hostBeatAt(T + 777); return Number.isFinite(b) ? b : null; };
  const IDLE: Controls = { steer: 0, thrust: 0, boost: false, fire: false, missile: false, aimX: 0, aimY: 0, aimValid: false };
  let f = 0;
  const goalH: { x: number; y: number; use?: number } | null = null;
  let goals: { host: any; guest: any } = { host: goalH, guest: goalH };
  const frame = (): void => {
    f++;
    for (let k = 0; k < 4; k++) { T += (DT * 1000) / 4; net.pump(T); }
    hw.beginFrame(); host.before(); hw.control(hw.host, IDLE);
    const hb = hw.host.boarding;
    if (hb) hb.frame(DT, botFrame(hb, goals.host, f));
    hw.update(DT / 2); hw.update(DT / 2); host.after(DT);
    // (Nobody dies on this walk: it is about getting there and back together.)
    const raid = hw.hiveRaid as any;
    if (raid) for (const av of raid.avatars) if (!av.dead) { av.hp = 100; av.suit = 60; }
    for (const q of hw.pilots) if (q.ship.alive) { q.ship.hull = q.ship.hullMax; q.ship.shield = q.ship.shieldMax; }
    gw.beginFrame(); gs.before(); gs.control(IDLE, DT);
    const gb = gw.local.boarding;
    if (gb) gb.frame(DT, botFrame(gb, goals.guest, f));
    gw.update(DT / 2); gw.update(DT / 2);
  };
  const runN = (secs: number, until?: () => boolean): number => { let n = 0; for (; n < Math.round(secs * 60); n++) { frame(); if (until?.()) break; } return n / 60; };
  runN(1.5);
  host.launch();
  runN(1.5);
  const ada = hw.pilots.find((q) => q.name === 'ADA')!;
  check(!!ada && gw.sectorIndex === LUMEN, 'the guest is with the host over LUMEN SHARD');
  // Both over the clearing; both land (the guest asks the host).
  const hold = (): void => { put(hw.host.ship, site.x + 100, site.y); put(ada.ship, site.x - 100, site.y); };
  runN(0.5, () => { hold(); return false; });
  runN(0.3, () => { hold(); return gw.local.hivePrompt; });
  check(hw.host.hivePrompt && gw.local.hivePrompt, 'both see LAND AT THE HIVE');
  hw.beginHive(hw.host);
  gw.beginHive(gw.local);
  runN(5, () => hw.host.boarding !== null && gw.local.boarding !== null);
  const hb = hw.host.boarding as any, gb = gw.local.boarding as any;
  check(!!hb && !!gb && hb === hw.hiveRaid && ada.boarding === hb, 'both in the one shared hive (the host\'s), the guest in a mirror of it');
  check(!!gb && gb.hive && !gb.mismatch && gb.sig === hb.sig, 'the mirror\'s cave came out as the host\'s');
  check(ada.hiveSeq.phase === 2 && gw.local.hiveSeq.phase === 2, 'the guest\'s landing phase reaches its own world');
  if (hb && gb) {
    const relic = { x: hb.item.x, y: hb.item.y, use: 6 };
    goals = { host: relic, guest: { x: hb.item.x, y: hb.item.y } };
    const tt = runN(240, () => {
      const h = meOf(hb), g = meOf(gb);
      return Math.hypot(h.x - relic.x, h.y - relic.y) < 3 * TILE && Math.hypot(g.x - relic.x, g.y - relic.y) < 5 * TILE && hb.cut >= 0;
    });
    check(hb.cut >= 0, `both walk from the mouth to the relic, shooting through the membranes and the clutches that seal the heart, and the cut begins (${tt.toFixed(0)} s)`);
    note(`membranes open ${hb.doors.filter((d: any) => !d.locked).length}/${hb.doors.length}, clutches burst ${hb.clutches.filter((c: any) => c.burst).length}/${hb.clutches.length}, kills host ${meOf(hb).tally.kills} guest ${hb.avatar(ada.id)?.tally.kills}`);
    const tc = runN(120, () => hb.item.taken);
    note(`the cut took ${tc.toFixed(0)} s, ${(hb.cut * 100).toFixed(0)}% done`);
    runN(0.5);
    check(hb.item.taken && gb.item.taken, 'held together: the relic is cut free (and the guest\'s mirror says so)');
    runN(1);
    check(gb.doors.every((d: any, i: number) => d.locked === hb.doors[i].locked) && gb.clutches.every((c: any, i: number) => c.burst === hb.clutches[i].burst), 'the mirror\'s membranes and clutches agree with the host\'s');
    // Back out by the mouth.
    const d: Deck = hb.deck;
    const mouth = { x: ((d.hatch % d.W) + 0.5) * TILE, y: (((d.hatch / d.W) | 0) + 0.5) * TILE, use: 1 };
    goals = { host: mouth, guest: mouth };
    const cr0 = hw.host.credits + ada.credits;
    runN(200, () => hw.host.boarding === null && gw.local.boarding === null);
    check(hw.host.boarding === null && ada.boarding === null && gw.local.boarding === null, 'both walk back to the mouth and out');
    check(hw.hiveRaid === null, 'the hive closes behind the last of them');
    check(hw.host.credits + ada.credits > cr0 + 1200 && hw.hiveRelics.has('LUMEN SHARD'), `the relic brought out and paid (the party took ${hw.host.credits + ada.credits - cr0} CR)`);
    runN(4);
    check(hw.host.hiveSeq.phase === 0 && ada.hiveSeq.phase === 0 && gw.local.hiveSeq.phase === 0, 'both lift off and fly again (on the guest\'s screen too)');
  }
}

if (failures) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log('\nOK');
