/**
 * Charging points (docs/charge.md), headless: every generated deck of every class and race (plain, from
 * her hull, derelict, the largest) and 200 hives have their points, reachable from the entry without a
 * locked door and outside the entry room, clear of breaches; generation is the same for the same seed;
 * holding USE at one fills the battery over its time, letting go, walking off or a hit stops it; the
 * point's cooldown; the low-battery pointer picks the nearest; a breach with a flat battery still kills;
 * and a guest's boarder charges in a shared hive over a MemoryNet session, the host deciding.
 *
 *   npx rolldown tools/charge/test.ts --file .gallery/charge.mjs --platform node && node .gallery/charge.mjs
 */
import { readdirSync, readFileSync } from 'node:fs';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile, voxelFootprint } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { World, type Controls, type Ship } from '../../src/game/world';
import { Boarding, FOOT_REST, type FootCommand } from '../../src/game/boarding';
import { DECK_MASSIVE, T_DOOR, T_FLOOR, TILE, generateDeck, type Deck } from '../../src/game/boardingDeck';
import { generateHive } from '../../src/game/hiveDeck';
import { CHARGE_COOL, CHARGE_FILL, CHARGE_WIND, chargeCount, entryRoom, openDoor, reachFrom } from '../../src/game/charge';
import { C_FIGHTER, CLASSES, RACES, R_HELIOS, modelId } from '../../src/game/races';
import { surfaceIndexOf, SURFACES } from '../../src/world/surface';
import { MemoryNet } from '../../src/net/memory';
import { GuestSession, HostSession } from '../../src/net/session';
import { BEAT_MS } from '../../src/net/protocol';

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
const DOWN = [false, false, false, false, false];

/** Every point on a deck: on free floor against a wall, reachable from the entry without a locked door, not in the entry room, clear of breaches, one per room. */
function deckOk(d: Deck): string {
  const entry = entryRoom(d), W = d.W;
  const reach = reachFrom(d, d.rooms[entry].cells[0], (i) => openDoor(d, i));
  if (d.taps.length < Math.min(2, chargeCount(d))) return `only ${d.taps.length} points`;
  const rooms = new Set<number>();
  for (const t of d.taps) {
    const i = t.ty * W + t.tx;
    if (d.tile[i] !== T_FLOOR || d.block[i] !== 0) return 'not on free floor';
    if (!reach[i]) return 'not reachable without a locked door';
    if (d.region[i] === entry || t.room === entry) return 'in the entry room';
    if (d.region[i] !== t.room) return 'room wrong';
    const DX = [0, 0, -1, 1], DY = [-1, 1, 0, 0], w = (t.ty + DY[t.side]) * W + t.tx + DX[t.side];
    if (d.tile[w] === T_FLOOR || d.tile[w] === T_DOOR) return 'not against a wall';
    if (d.breaches.some((b) => Math.hypot((b % W) - t.tx, ((b / W) | 0) - t.ty) < 5)) return 'by a breach';
    if (rooms.has(t.room)) return 'two in a room';
    rooms.add(t.room);
  }
  return '';
}

console.log('Placement (every class and race, plain / hull / derelict, and the hive):');
{
  let n = 0, bad = 0, short = 0;
  const kinds: Record<number, number> = {};
  let first = '';
  for (let ci = 4; ci <= DECK_MASSIVE; ci++)
    for (let r = 0; r < RACES.length; r++)
      for (let s = 0; s < 8; s++)
        for (const der of [false, true]) {
          const fp = ci <= 9 && s % 4 !== 3 ? voxelFootprint(modelId(r, ci)) : null;
          const d = generateDeck(ci, s * 977 + r * 31 + 3, (s % 3) * 0.3, DOWN, der, fp, 1 + (s % 4));
          n++;
          const why = deckOk(d);
          if (why) { bad++; if (!first) first = `${CLASSES[ci]?.key ?? 'massive'} race ${r} seed ${s}: ${why}`; }
          if (d.taps.length < chargeCount(d)) short++;
          for (const t of d.taps) kinds[d.rooms[t.room].kind] = (kinds[d.rooms[t.room].kind] ?? 0) + 1;
        }
  check(bad === 0, `${n} ship decks: every point reachable from the hatch, outside the airlock, on free floor against a wall, clear of breaches${first ? ` (${first})` : ''}`);
  check(short === 0, `each deck has its count by size (1 frigate, 2, 3 for the big ones): ${short} short`);
  note(`by room kind (0 engines, 1 shields, 2 weapons, 3 reactor, 4 bridge, 6 quarters, 7 cargo, 8 mess, 9 armoury, 10 corridor): ${JSON.stringify(kinds)}`);
  let hb = 0, hk: Record<number, number> = {};
  for (let s = 0; s < 200; s++) {
    const d = generateHive(s * 7919 + 17, 1 + (s % 4), (['crystal', 'toxic', 'rock', 'ice'] as const)[s % 4], 0.75 + (s % 5) * 0.15, true);
    const why = deckOk(d);
    if (why) { hb++; if (hb === 1) note(`hive seed ${s}: ${why}`); }
    for (const t of d.taps) hk[d.rooms[t.room].kind] = (hk[d.rooms[t.room].kind] ?? 0) + 1;
    if (d.taps.some((t) => d.rooms[t.room].kind === 11 || d.rooms[t.room].kind === 15)) hb++;
  }
  check(hb === 0, `200 hives: crystal nodes reachable from the mouth, never in the mouth or the heart`);
  note(`hive nodes by chamber (12 side chamber, 13 nest, 14 larder): ${JSON.stringify(hk)}`);
  // Deterministic: the same seed, the same points (host and guest build alike).
  let same = true;
  for (let ci = 4; ci <= DECK_MASSIVE; ci++) {
    const a = generateDeck(ci, 1234 + ci, 0.2, DOWN, ci % 2 === 0, ci <= 9 ? voxelFootprint(modelId(ci % RACES.length, ci)) : null);
    const b = generateDeck(ci, 1234 + ci, 0.2, DOWN, ci % 2 === 0, ci <= 9 ? voxelFootprint(modelId(ci % RACES.length, ci)) : null);
    if (JSON.stringify(a.taps) !== JSON.stringify(b.taps)) same = false;
  }
  const h1 = generateHive(99, 2), h2 = generateHive(99, 2);
  check(same && JSON.stringify(h1.taps) === JSON.stringify(h2.taps), 'the same seed gives the same points (ships and hive)');
}

// ---- holding USE at a point ----------------------------------------------------------------------
const SETUP = { race: 2, cls: 6, label: 'TEST', seed: 4242, down: [], damage: 0 };
const cmd = (o: Partial<FootCommand> = {}): FootCommand => ({ ...FOOT_REST, aimX: NaN, aimY: NaN, ...o });
/** A boarding with nobody to fight, the boarder at point `i` with the battery at `charge`. */
function atPoint(i: number, charge: number, setup: any = SETUP): any {
  const b = new Boarding(setup) as any;
  for (const c of b.crew) { c.x = -9999; c.y = -9999; c.state = 4; c.hp = 0; }
  const t = b.taps[i];
  b.me.x = t.sx; b.me.y = t.sy; b.me.charge = charge; b.titleT = 9;
  return b;
}
const run = (b: any, secs: number, c: FootCommand, each?: () => void): void => { for (let k = 0; k < Math.round(secs * 60); k++) { b.frame(1 / 60, c); each?.(); } };

console.log('Using a point (single player):');
{
  const b = atPoint(0, 10);
  const cap = b.me.cap;
  check(b.taps.length >= 2 && b.deck.taps.length === b.taps.length, `the deck's ${b.taps.length} points are aboard`);
  b.frame(1 / 60, cmd({ use: true, hold: true }));
  run(b, 0.2, cmd({ hold: true }));
  check(b.me.charge <= 10.01, 'a tap of USE is not enough: nothing before the wind-up');
  check(b.prompt === 'CHARGING...', `the prompt says it is starting (${b.prompt})`);
  run(b, CHARGE_WIND, cmd({ hold: true }));
  const c0 = b.me.charge;
  run(b, 1, cmd({ hold: true }));
  const per = b.me.charge - c0;
  check(Math.abs(per - cap / CHARGE_FILL) < cap * 0.03, `held, it fills at ${per.toFixed(1)}/s (a full battery in ${CHARGE_FILL} s)`);
  check(/^CHARGING \d+% - KEEP HOLDING E$/.test(b.prompt), `the prompt counts it up (${b.prompt})`);
  const c1 = b.me.charge;
  run(b, 1, cmd());
  check(b.me.charge <= c1 + 1e-6 && b.me.tapT === 0, 'let go: it stops');
  run(b, 0.4, cmd({ hold: true }));
  const c2 = b.me.charge;
  run(b, 0.3, cmd({ hold: true, ix: 1 }));
  check(b.me.charge <= c2 + cap * 0.02 && b.me.tapT === 0, 'walking off it stops');
  b.me.x = b.taps[0].sx; b.me.y = b.taps[0].sy;
  run(b, CHARGE_WIND + 0.5, cmd({ hold: true }));
  b.hitPlayer(b.me, 5);
  const c3 = b.me.charge;
  run(b, 1.5, cmd({ hold: true }), () => { b.me.hp = 100; });
  check(b.me.charge <= c3 + 0.5 && b.me.tapLock, `a hit stops it until USE is let go (${b.prompt})`);
  run(b, 0.1, cmd());
  run(b, CHARGE_FILL + 2, cmd({ hold: true }), () => { b.me.hp = 100; });
  check(b.me.charge === cap, 'held again, the battery fills right up');
  check(b.taps[0].cool > CHARGE_COOL - CHARGE_FILL - 2, `the point that filled it is down (${b.taps[0].cool.toFixed(1)} s to come back up)`);
  b.me.charge = 10;
  run(b, 3, cmd({ hold: true }));
  check(b.me.charge === 10 && /COMING BACK UP/.test(b.prompt), `while it comes back up it gives nothing (${b.prompt})`);
  run(b, CHARGE_COOL, cmd());
  check(b.taps[0].cool === 0, 'after the cooldown it is back up');
  run(b, CHARGE_WIND + 1.5, cmd({ hold: true }));
  check(b.me.charge > 10 + cap * 0.2, 'and fills a battery again (unlimited uses)');
  // A pad's X held and the touch USE held are the same hold.
  const pad = atPoint(1, 0);
  pad.controls = 'pad';
  for (let k = 0; k < 120; k++) pad.frame(1 / 60, pad.withDevice(cmd(), { stick: null, run: false, aimAt: null, aimDir: null, fire: false, assist: false, use: k === 0, useHeld: true, key: -1, back: false, taps: [] }));
  check(pad.me.charge > 0 && /X$/.test(pad.prompt), `a pad's X held charges too (${pad.prompt})`);
}

console.log('The low-battery pointer:');
{
  const b = atPoint(0, 5) as any;
  const d: Deck = b.deck;
  // Stand somewhere far from point 0 and check the pointer takes the nearest by walking.
  const W = d.W, entry = d.rooms[d.airlock];
  const c = entry.cells[Math.floor(entry.cells.length / 2)];
  b.me.x = ((c % W) + 0.5) * TILE; b.me.y = (((c / W) | 0) + 0.5) * TILE;
  b.tapNearT = 0;
  b.frame(1 / 60, cmd());
  const walk = (i: number): number => {
    const dist = new Int32Array(W * d.H).fill(-1), q = [c];
    dist[c] = 0;
    for (let h = 0; h < q.length; h++) {
      const k = q[h];
      for (const o of [1, -1, W, -W]) {
        const n = k + o;
        if (dist[n] >= 0 || !(d.tile[n] === T_FLOOR || (d.tile[n] === T_DOOR && !b.doors[d.doorAt[n]].locked))) continue;
        dist[n] = dist[k] + 1; q.push(n);
      }
    }
    return dist[d.taps[i].ty * W + d.taps[i].tx];
  };
  const ds = d.taps.map((_, i) => walk(i));
  const best = ds.indexOf(Math.min(...ds.filter((v) => v >= 0)));
  check(b.nearestTap.index === best && b.nearestTap.dist === ds[best], `from the airlock it points to the nearest by walking (${b.nearestTap.index}, ${b.nearestTap.dist} tiles; all ${ds.join(', ')})`);
  b.taps[best].cool = CHARGE_COOL;
  b.tapNearT = 0;
  b.frame(1 / 60, cmd());
  check(b.nearestTap.index !== best && b.nearestTap.index >= 0, 'one coming back up gives way to the next nearest that is up');
}

console.log('Balance: a breach and a flat battery still kill:');
{
  // A derelict with a breach: standing in it with the battery flat bleeds out.
  let b: any = null;
  for (let s = 1; s < 60 && !b; s++) {
    const x = new Boarding({ ...SETUP, seed: s, derelict: true } as any) as any;
    if (x.deck.breaches.length) b = x;
  }
  if (!b) check(false, 'found a breached derelict');
  else {
    for (const c of b.crew) { c.x = -9999; c.y = -9999; c.state = 4; c.hp = 0; }
    const br = b.deck.breaches[0], W = b.deck.W;
    const DX = [1, -1, 0, 0], DY = [0, 0, 1, -1];
    let fx = 0, fy = 0;
    for (let k = 0; k < 4; k++) { const n = br + DX[k] + DY[k] * W; if (b.deck.tile[n] === T_FLOOR) { fx = ((n % W) + 0.5) * TILE; fy = (((n / W) | 0) + 0.5) * TILE; } }
    b.me.x = fx; b.me.y = fy; b.me.charge = 0; b.titleT = 9;
    run(b, 60, cmd({ hold: true }));
    check(b.me.dead, 'in the vacuum with the battery flat (holding USE does nothing there), the boarder dies');
    const near = Math.min(...b.taps.map((t: any) => Math.hypot(t.sx - fx, t.sy - fy) / TILE));
    check(near > 4, `no charging point within reach of the breach (nearest ${near.toFixed(1)} tiles)`);
  }
}

// ---- a guest charges in a shared hive ------------------------------------------------------------
console.log('A guest charges (a shared hive over MemoryNet):');
{
  const fb = new FrameBuffer();
  fb.resize(320, 180);
  const models = buildModels();
  const stacks = new StackRenderer(fb, new Camera());
  const LUMEN = surfaceIndexOf(2, 'LUMEN SHARD');
  const site = SURFACES.find((d) => d.planet === 'LUMEN SHARD')!.hive!;
  const put = (s: Ship, x: number, y: number): void => { s.x = x; s.y = y; s.heading = 0; s.vx = s.vy = 0; s.angVel = 0; };
  const quiet = (w: World): void => {
    const h = w as any;
    h.raidTimer = h.distressTimer = h.trafficTimer = 1e9;
    w.bugs.ambient = false;
    for (const s of w.ships) if (!s.pilot) s.alive = false;
    w.update(1 / 60);
    w.bolts.length = 0;
    w.bugs.swarms.length = 0;
  };
  const DT = 1 / 60;
  let T = 0;
  const net = new MemoryNet({ latency: 40, jitter: 15, loss: 0.03 });
  const hostNow = (): number => T + 5000;
  const hw = new World(models, stacks, { multiplayer: true });
  hw.npcSpecials = false;
  hw.beatClock = () => hostNow() / BEAT_MS;
  hw.loadSector(LUMEN, false);
  quiet(hw);
  const host = new HostSession(hw, net.host('CHARGE'), { now: hostNow, epoch: () => 0, hulls: [{ race: R_HELIOS, cls: C_FIGHTER }] });
  const gw = new World(models, stacks, { mirror: true });
  const gs = new GuestSession(gw, net.join(), { name: 'ADA', hull: 0, now: () => T + 777, kept: null, key: '' });
  gw.beatClock = () => { const b = gs.hostBeatAt(T + 777); return Number.isFinite(b) ? b : null; };
  const IDLE: Controls = { steer: 0, thrust: 0, boost: false, fire: false, missile: false, aimX: 0, aimY: 0, aimValid: false };
  let guestCmd = cmd();
  const frame = (): void => {
    for (let k = 0; k < 4; k++) { T += (DT * 1000) / 4; net.pump(T); }
    hw.beginFrame(); host.before(); hw.control(hw.host, IDLE);
    const hb = hw.host.boarding as any;
    if (hb) hb.frame(DT, cmd());
    hw.update(DT / 2); hw.update(DT / 2); host.after(DT);
    const raid = hw.hiveRaid as any;
    if (raid) for (const c of raid.crew) { c.x = -9999; c.y = -9999; c.hp = 0; c.state = 4; }
    if (raid) for (const av of raid.avatars) if (!av.dead) { av.hp = 100; av.suit = 60; }
    for (const q of hw.pilots) if (q.ship.alive) { q.ship.hull = q.ship.hullMax; q.ship.shield = q.ship.shieldMax; }
    gw.beginFrame(); gs.before(); gs.control(IDLE, DT);
    const gb = gw.local.boarding as any;
    if (gb) gb.frame(DT, guestCmd);
    gw.update(DT / 2); gw.update(DT / 2);
  };
  const runN = (secs: number, until?: () => boolean): void => { for (let n = 0; n < Math.round(secs * 60); n++) { frame(); if (until?.()) break; } };
  runN(1.5);
  host.launch();
  runN(1.5);
  const ada = hw.pilots.find((q) => q.name === 'ADA')!;
  const hold = (): void => { put(hw.host.ship, site.x + 100, site.y); put(ada.ship, site.x - 100, site.y); };
  runN(0.8, () => { hold(); return false; });
  hw.beginHive(hw.host);
  gw.beginHive(gw.local);
  runN(5, () => hw.host.boarding !== null && gw.local.boarding !== null);
  const hb = hw.host.boarding as any, gb = gw.local.boarding as any;
  check(!!hb && !!gb && !gb.mismatch && gb.sig === hb.sig, 'host and guest in one hive, the guest\'s nodes where the host\'s are (the sig counts them)');
  if (hb && gb) {
    runN(3);
    const t = hb.taps[0], gav = hb.avatar(ada.id);
    gav.x = t.sx; gav.y = t.sy; gav.charge = 5;
    gb.me.x = t.sx; gb.me.y = t.sy; gb.me.charge = 5;
    runN(0.5);
    check(gav.charge < 6, 'standing there without USE, nothing');
    guestCmd = cmd({ hold: true });
    runN(CHARGE_WIND + 1.5);
    note(`after ~1.5 s held: host ${gav.charge.toFixed(1)}, guest ${gb.me.charge.toFixed(1)} of ${gav.cap}`);
    check(gav.charge > 5 + gav.cap * 0.15 && Math.abs(gb.me.charge - gav.charge) < gav.cap * 0.2, 'the guest\'s held USE fills their battery on the host, and their own HUD shows it');
    runN(CHARGE_FILL + 1);
    check(gav.charge === gav.cap && gb.me.charge >= gav.cap - 1, 'held on, it fills right up on both');
    check(hb.taps[0].cool > 0 && gb.taps[0].cool > 0, 'the node is drawn down for the host and the guest alike');
    guestCmd = cmd();
    gav.charge = 5; gb.me.charge = 5;
    runN(0.3);
    guestCmd = cmd({ hold: true });
    runN(2);
    check(gav.charge < 6, 'while it is drawn down the host gives the guest nothing');
  }
}

console.log(failures ? `${failures} FAILED` : 'OK');
if (failures) process.exitCode = 1;
