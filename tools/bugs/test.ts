/**
 * The bug fight, headless (docs/planet-plan.md, phase 2): over LUMEN SHARD a swarm finds the pilot and
 * bites through shields; a spitter keeps its range and its acid corrodes; a lancer's shadow comes before
 * its dive and a barrel roll dodges it; the broodmother changes phase at 66 and 33%, can't be shot
 * through one, her sacs burst and her skitters come; bounties pay and split; difficulty scales with
 * party and threat; nothing ever surrenders, is boarded, talks or changes standing; the ambient spawner
 * keeps to its budget out of sight; and a guest's mirror sees it all, at a measured cost in bytes.
 *
 *   npm run test:bugs
 */
import { readdirSync, readFileSync } from 'node:fs';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { ROLE_PIRATE, World, type Controls, type Pilot, type Ship } from '../../src/game/world';
import { BROOD_PHASES, BUGS, BUG_MODE, K_ACID, K_BROOD, K_LANCER, K_SKITTER, K_SPITTER, LANCER_Z, ROLE_FAUNA, SKITTER_CAP, bugModel, bugsScale, POSE_MID, POSE_UP } from '../../src/game/bugs';
import { D_EASY, D_HARD, D_NORMAL, D_ACE } from '../../src/game/difficulty';
import { G_RESIN, GOODS } from '../../src/game/economy';
import { C_FIGHTER, R_HELIOS } from '../../src/game/races';
import { surfaceIndexOf, SURFACES } from '../../src/world/surface';
import { MemoryNet } from '../../src/net/memory';
import { GuestSession, HostSession } from '../../src/net/session';
import { BEAT_MS } from '../../src/net/protocol';

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));
{
  let s = 12345;
  Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

let failures = 0;
const check = (ok: boolean, msg: string): void => { if (!ok) { failures++; console.error(`FAIL: ${msg}`); } else console.log(`  ok  ${msg}`); };
const note = (msg: string): void => console.log(`      ${msg}`);

const fb = new FrameBuffer();
fb.resize(320, 180);
const models = buildModels();
const stacks = new StackRenderer(fb, new Camera());
type Hidden = {
  damage(s: Ship, dmg: number, x: number, y: number, z: number, attacker: Ship | null, pen?: number): void;
  kill(s: Ship, by: Ship | null): void;
  spawnPirates(n: number, x: number, y: number, prey: Ship | null): Ship[];
  raidTimer: number; distressTimer: number; trafficTimer: number;
};
const hid = (w: World): Hidden => w as unknown as Hidden;
const LUMEN = surfaceIndexOf(2, 'LUMEN SHARD');
const lumenDef = SURFACES.find((d) => d.planet === 'LUMEN SHARD')!;

const run = (w: World, secs: number, each?: () => boolean | void): number => {
  let t = 0;
  for (; t < secs; t += 1 / 60) {
    w.update(1 / 60);
    if (each?.() === true) break;
  }
  return t;
};
const put = (s: Ship, x: number, y: number, heading = 0): void => { s.x = x; s.y = y; s.heading = heading; s.vx = s.vy = 0; s.angVel = 0; };
const hold = (p: Pilot, steer = 0, thrust = 0): void => { p.steerCmd.steer = steer; p.steerCmd.thrust = thrust; };
const bugs = (w: World, kind = -1): Ship[] => w.ships.filter((s) => s.alive && s.fauna && (kind < 0 || s.fauna.kind === kind));
/** Everything in the air but the pilots, gone (each check starts from an empty sky). */
const clear = (w: World): void => {
  for (const s of w.ships) if (!s.pilot) s.alive = false;
  w.update(1 / 60);
  w.bolts.length = 0;
  w.bugs.corrosion.clear();
  w.bugs.swarms.length = 0;
};
const heal = (s: Ship): void => { s.hull = s.hullMax; s.shield = s.shieldMax; };

function lumen(opts: { multiplayer?: boolean } = {}): World {
  const w = new World(models, stacks, opts);
  w.npcSpecials = false;
  w.loadSector(LUMEN, false);
  hid(w).raidTimer = hid(w).distressTimer = hid(w).trafficTimer = 1e9;
  w.bugs.ambient = false;
  clear(w);
  return w;
}

// ---- the bugs themselves ---------------------------------------------------------------------------
console.log('The bugs:');
{
  check(!!lumenDef.hive && lumenDef.hive.x > 1000 && lumenDef.hive.x < lumenDef.span - 1000, `LUMEN SHARD has a hive mouth (${lumenDef.hive?.x}, ${lumenDef.hive?.y})`);
  check(SURFACES.filter((d) => d.hive).length === 1, 'and it is the only bug world for now');
  const d0 = lumenDef.descent, h = lumenDef.hive!;
  const away = Math.hypot(h.x - d0.x, h.y - d0.y);
  check(away > 2500, `the hive is ${away.toFixed(0)} out from where the party comes down`);
  check(GOODS[G_RESIN] === 'XENO RESIN', 'XENO RESIN is a trade good');
  const w = lumen();
  const kinds = [K_SKITTER, K_SPITTER, K_LANCER, K_BROOD].map((k) => w.bugs.spawn(k, 3000 + k * 400, 3000));
  check(kinds.every((s) => s.role === ROLE_FAUNA && s.fauna && s.shieldMax === 0 && !s.mounts.length && !s.engines.length), 'each kind is a fauna-role ship: no shields, guns or engines');
  check(kinds.every((s, k) => Math.abs(s.length - BUGS[k].length) < 1e-6), `drawn at their lengths (${kinds.map((s) => s.length).join(', ')})`);
  const real = [K_SKITTER, K_SPITTER, K_LANCER, K_BROOD].every((k) => bugModel(k, POSE_MID).name.startsWith('bug_') && bugModel(k, POSE_UP) !== bugModel(k, POSE_MID));
  check(real, 'each has its own model for every wing pose');
  check(kinds[3].fauna!.sacs.length === 4, 'the broodmother carries four gland sacs');
  const p = w.host.ship;
  check(w.hostile(kinds[0], p) && w.hostile(p, kinds[0]), 'a bug and a pilot are hostile');
  check(!w.hostile(kinds[0], kinds[1]), 'bugs leave each other alone');
  const pir = hid(w).spawnPirates(1, 5000, 5000, null)[0];
  check(!!pir && w.hostile(kinds[0], pir) && w.hostile(pir, kinds[0]), 'and a pirate is prey like anyone (and they are hers)');
  check(kinds.every((s) => !w.boardable(w.host, s) && !w.commandable(s)), 'none of them can be boarded or commanded, shields down or not');
  // The high lancer is out of reach; the bolt passes under it.
  check(kinds[2].z === LANCER_Z && !w.bugs.hittable(kinds[2]), 'a lancer circling high cannot be hit');
}

// ---- a swarm --------------------------------------------------------------------------------------
console.log('A swarm:');
{
  const w = lumen();
  const me = w.host, p = me.ship;
  put(p, 5000, 5000);
  const sw = w.bugs.spawnSwarm(10, 6200, 5000);
  check(sw.members.length === 10 && sw.members.every((s) => s.fauna!.swarm === sw), 'ten skitters in one swarm');
  let found = -1, bitThrough = false, bites = 0, gapSum = 0, gapN = 0;
  const t = run(w, 25, () => {
    if (found < 0 && sw.target === p) found = w.time;
    const h0 = p.hull;
    if (p.shield > 0 && h0 < p.hullMax - 0.5) bitThrough = true;
    if (p.hull < p.hullMax || p.shield < p.shieldMax) bites++;
    // Each skitter's nearest neighbour.
    for (const s of sw.members) {
      let nn = Infinity;
      for (const o of sw.members) if (s !== o && o.alive) nn = Math.min(nn, Math.hypot(s.x - o.x, s.y - o.y));
      if (nn < Infinity) { gapSum += nn; gapN++; }
    }
    if (bitThrough && w.time > 8) return true;
    if (p.hull < p.hullMax * 0.3) heal(p);
  });
  check(found >= 0 && found < 3, `the swarm finds the pilot from 1,200 out (${found.toFixed(1)} s)`);
  check(bitThrough, `and its bites get through the shields (in ${t.toFixed(1)} s)`);
  const c = sw.members.reduce((a, s) => ({ x: a.x + s.x / sw.members.length, y: a.y + s.y / sw.members.length }), { x: 0, y: 0 });
  const spread = Math.max(...sw.members.map((s) => Math.hypot(s.x - c.x, s.y - c.y)));
  const gap = gapSum / gapN;
  check(spread < 600 && gap > 8, `it stays a swarm (spread ${spread.toFixed(0)}), not a ball (${gap.toFixed(0)} to the nearest on average)`);
  check(sw.members.some((s) => s.fauna!.mode === BUG_MODE.run || s.fauna!.mode === BUG_MODE.loop) || bites > 0, 'skitters make runs and loop back out');
  check(w.bugs.swarms.length === 1 && w.bugs.count(K_SKITTER) === 10, 'nothing else is in the air (the spawner is off)');
}

// ---- a spitter --------------------------------------------------------------------------------------
console.log('A spitter:');
{
  const w = lumen();
  const me = w.host, p = me.ship;
  put(p, 5000, 5000);
  const sp = w.bugs.spawn(K_SPITTER, 6000, 5000);
  let globs = 0, corroded = false, sum = 0, n = 0, hullUnderShield = false;
  const seen = new Set<object>();
  run(w, 20, () => {
    for (const b of w.bolts) if (b.k === K_ACID && !seen.has(b)) { seen.add(b); globs++; }
    if (w.time > 6) { sum += Math.hypot(sp.x - p.x, sp.y - p.y); n++; }
    if (w.bugs.corrosion.has(p)) corroded = true;
    if (w.bugs.corrosion.has(p) && p.shield > 1 && p.hull < p.hullMax - 0.5) hullUnderShield = true;
    if (p.hull < p.hullMax * 0.4) { p.hull = p.hullMax; }
  });
  const mean = sum / n;
  check(mean > 330 && mean < 600, `it keeps its range (${mean.toFixed(0)} out on average)`);
  check(globs >= 4, `it spits acid (${globs} globs in 20 s)`);
  check(corroded, 'a glob that lands corrodes the hull');
  check(hullUnderShield, 'and the corrosion eats it through the shields');
}

// ---- a lancer ------------------------------------------------------------------------------------------
console.log('A lancer:');
function lancerPass(roll: boolean): { shadowFirst: boolean; hit: boolean; dodged: boolean; diveAt: number; hullLost: number } {
  const w = lumen();
  const me = w.host, p = me.ship;
  put(p, 2500, 5000, Math.PI / 2);
  p.vx = 120;
  const ln = w.bugs.spawn(K_LANCER, 2700, 5300);
  ln.fauna!.cd = 0; ln.fauna!.t = 2;
  let marked = false, shadowFirst = false, diveAt = -1, hullLost = 0, rolled = false;
  run(w, 14, () => {
    hold(me, 0, 1);
    p.boost = p.boostMax;
    const f = ln.fauna!;
    // Before the dive: high, over the pilot's line (its shadow on the ground beside them).
    if (f.mode === BUG_MODE.mark || f.mode === BUG_MODE.flare) {
      if (ln.z > 100 && Math.abs(ln.y - p.y) < 160) marked = true;
    }
    if (f.mode === BUG_MODE.dive && diveAt < 0) {
      diveAt = w.time;
      shadowFirst = marked;
      if (roll) rolled = w.startManeuver(me, 'roll', 1);
    }
    if (diveAt >= 0) hullLost = Math.max(hullLost, p.hullMax + p.shieldMax - p.hull - p.shield);
    if (diveAt >= 0 && w.time > diveAt + 1.2) return true;
  });
  const dodged = me.messages.some((m) => m.text.includes('DODGED'));
  if (roll && !rolled) note('(the roll did not start)');
  if (process.env.BUG_DEBUG) note(`roll ${roll} rolled ${rolled} struck ${ln.fauna!.struck.length} dodging-now ${me.dodging} msgs ${me.messages.map((m) => m.text).join(' | ')}`);
  return { shadowFirst, hit: hullLost > 30, dodged, diveAt, hullLost };
}
{
  const a = lancerPass(false);
  check(a.diveAt > 0, `it dives (at ${a.diveAt.toFixed(1)} s)`);
  check(a.shadowFirst, 'high over the pilot\'s line before it does: its shadow is the warning');
  check(a.hit, `flying straight on, the dive hits hard (${a.hullLost.toFixed(0)} off shields and hull)`);
  const b = lancerPass(true);
  check(b.diveAt > 0 && !b.hit && b.dodged, `a barrel roll as it comes down dodges it (${b.hullLost.toFixed(0)} lost)`);
  const w = lumen();
  const ln = w.bugs.spawn(K_LANCER, 3000, 3000);
  let low = false;
  ln.fauna!.cd = 0;
  put(w.host.ship, 3200, 3000);
  run(w, 12, () => { if (ln.z < 60 && w.bugs.hittable(ln)) low = true; if (low && ln.z > 130 && !w.bugs.hittable(ln)) return true; });
  check(low && !w.bugs.hittable(ln), 'it can be shot as it comes down, and not once it has climbed back');
}

// ---- the broodmother -----------------------------------------------------------------------------------
console.log('The broodmother:');
{
  const w = lumen();
  const me = w.host, p = me.ship;
  const hive = lumenDef.hive!;
  put(p, hive.x + 800, hive.y);
  const bm = w.bugs.spawnBrood(hive.x, hive.y);
  const f = bm.fauna!;
  check(f.mode === BUG_MODE.rise && !w.bugs.hittable(bm), 'she rises out of the cloud (out of reach as she comes)');
  run(w, 6, () => f.mode === BUG_MODE.fight);
  check(f.mode === BUG_MODE.fight && bm.z === 0 && w.bugs.hittable(bm), 'and comes up to fight');
  const hp0 = bm.hullMax;
  let skitters = 0;
  run(w, 18, () => { skitters = Math.max(skitters, w.bugs.count(K_SKITTER)); heal(p); });
  check(skitters >= 3, `skitters pour out of her (${skitters})`);
  check(w.bolts.some((b) => b.k === K_ACID) || w.bugs.corrosion.has(p) || p.hull < p.hullMax, 'her sacs spit acid');
  // A sac: hit where it is.
  const sac = f.sacs[0];
  const at = { x: 0, y: 0, z: 0 };
  stacks.localToWorld(bm.inst, sac.lx, sac.ly, sac.lz, at);
  const before = bm.hull;
  for (let k = 0; k < 40 && sac.alive; k++) hid(w).damage(bm, 20, sac.inst.x, sac.inst.y, sac.inst.z, p);
  check(!sac.alive && f.stun > 0, 'shooting a gland sac bursts it, and she reels (stunned)');
  check(before - bm.hull > hp0 * 0.05, `the burst takes a chunk out of her (${(before - bm.hull).toFixed(0)} of ${hp0})`);
  // Her hide, elsewhere: down past the first line in one big hit.
  const hb = bm.hull;
  hid(w).damage(bm, 10, bm.x - Math.sin(bm.heading) * bm.half * 0.9, bm.y - Math.cos(bm.heading) * bm.half * 0.9, 0, p);
  check(hb - bm.hull > 0 && hb - bm.hull < 10 * w.diff.taken * 0.75, `her hide takes less than a sac does (${(hb - bm.hull).toFixed(1)} of 10)`);
  hid(w).damage(bm, hp0, bm.x, bm.y, 0, p);
  check(bm.alive && Math.abs(bm.hull / hp0 - BROOD_PHASES[1]) < 0.01 && f.mode === BUG_MODE.sink, `at 66% she holds, shrieks and sinks (${(bm.hull / hp0 * 100).toFixed(1)}%)`);
  check(me.messages.some((m) => m.text.includes('SHRIEKS')), 'the pilot is told');
  check(!w.bugs.hittable(bm), 'sunk in the cloud she cannot be hit');
  const x0 = bm.x, y0 = bm.y;
  run(w, 6, () => f.mode === BUG_MODE.fight);
  check(f.phase === 1 && f.mode === BUG_MODE.fight && Math.hypot(bm.x - x0, bm.y - y0) > 500, `she comes up somewhere else in her second phase (${Math.hypot(bm.x - x0, bm.y - y0).toFixed(0)} away)`);
  hid(w).damage(bm, hp0, bm.x, bm.y, 0, p);
  check(bm.alive && Math.abs(bm.hull / hp0 - BROOD_PHASES[2]) < 0.01 && f.mode === BUG_MODE.sink, 'at 33% the same');
  run(w, 6, () => f.mode === BUG_MODE.fight);
  check(f.phase === 2, 'into her third phase');
  let charged = false;
  put(p, bm.x + Math.sin(bm.heading) * 500, bm.y + Math.cos(bm.heading) * 500);
  run(w, 20, () => { if (f.mode === BUG_MODE.charge) { charged = true; return true; } heal(p); });
  check(charged, 'where she charges like a lancer (after a screech)');
  const cr0 = me.credits;
  hid(w).damage(bm, hp0, bm.x, bm.y, 0, p);
  check(!bm.alive, 'and she dies');
  check(me.credits - cr0 === BUGS[K_BROOD].bounty, `her bounty pays (+${me.credits - cr0})`);
  check(w.pickups.some((c) => c.good === G_RESIN), 'and she leaves XENO RESIN');
  check(w.bugs.splats.length > 0, 'and a splat on the ground');
  check(!me.messages.some((m) => /BROODMOTHER:|RETURNS FIRE|WATCH YOUR FIRE|CAPTURED|SURRENDER/.test(m.text)), 'she never said a word on comms, struck or surrendered');
}

// ---- bounties, splits, standing --------------------------------------------------------------------------
console.log('Bounties:');
{
  const w = lumen({ multiplayer: true });
  const me = w.host, p = me.ship;
  put(p, 5000, 5000);
  const standing = [...me.standing];
  const s = w.bugs.spawn(K_SKITTER, 5100, 5000);
  const c0 = me.credits, k0 = me.kills;
  hid(w).damage(s, 999, s.x, s.y, 0, p);
  check(!s.alive && me.credits - c0 === BUGS[K_SKITTER].bounty && me.kills === k0 + 1, `a skitter pays its ${BUGS[K_SKITTER].bounty} CR`);
  const b = w.addPilot({ name: 'BEA' });
  put(b.ship, 5200, 5000);
  const far = w.addPilot({ name: 'FAR' });
  put(far.ship, 9500, 9500);
  const sp = w.bugs.spawn(K_SPITTER, 5100, 5100);
  const a0 = me.credits, b0 = b.credits, f0 = far.credits;
  hid(w).damage(sp, 9999, sp.x, sp.y, 0, p);
  const each = Math.round(BUGS[K_SPITTER].bounty / 2 / 5) * 5;
  check(me.credits - a0 === each && b.credits - b0 === each && far.credits === f0, `a spitter's ${BUGS[K_SPITTER].bounty} is split with the pilot in the fight (${each} each), not one across the planet`);
  check(me.standing.every((v, i) => v === standing[i]), 'killing bugs moves nobody\'s standing');
  // Shot at by a pilot, no bug ever runs, takes a grudge or warns.
  const w2 = lumen();
  const p2 = w2.host.ship;
  put(p2, 5000, 5000);
  const all = [K_SKITTER, K_SPITTER, K_LANCER].map((k) => w2.bugs.spawn(k, 5300 + k * 50, 5000));
  for (const s2 of all) hid(w2).damage(s2, 1, s2.x, s2.y, 0, p2);
  let fled = false;
  run(w2, 6, () => { for (const s2 of all) if (s2.fleeing > 0 || s2.fleeFrom) fled = true; heal(p2); });
  check(!fled && all.every((s2) => s2.provoked <= 0 && s2.grudge === 0), 'shot at, no bug flees, takes a grudge or warns');
}

// ---- difficulty ---------------------------------------------------------------------------------------
console.log('Difficulty:');
{
  const at = (lvl: number, threat: number, party: number) => bugsScale(lvl, threat, party);
  const e = at(D_EASY, 2, 1), n = at(D_NORMAL, 2, 1), h = at(D_HARD, 2, 1), a = at(D_ACE, 2, 1);
  note(`LUMEN SHARD (threat 2), one pilot: hull x${e.hp.toFixed(2)} / ${n.hp.toFixed(2)} / ${h.hp.toFixed(2)} / ${a.hp.toFixed(2)}, numbers x${e.count.toFixed(2)} / ${n.count.toFixed(2)} / ${h.count.toFixed(2)} / ${a.count.toFixed(2)} (EASY / NORMAL / HARD / ACE)`);
  check(e.hp < n.hp && n.hp < h.hp && e.count < n.count && n.count < h.count && e.pace > n.pace && n.pace > h.pace, 'harder levels: tougher, more of them, quicker to reload');
  const n4 = at(D_NORMAL, 2, 4);
  note(`a party of four on NORMAL: hull x${n4.hp.toFixed(2)}, numbers x${n4.count.toFixed(2)}`);
  check(n4.count > n.count * 1.8 && n4.hp > n.hp, 'a party meets more of them, a little tougher');
  check(at(D_NORMAL, 0, 1).hp < at(D_NORMAL, 3, 1).hp && at(D_NORMAL, 0, 1).count < at(D_NORMAL, 3, 1).count, 'the threat raises them as well');
  let worst = 0;
  for (const lvl of [D_EASY, D_NORMAL, D_HARD, D_ACE]) for (let t = 0; t <= 4; t++) for (let pp = 1; pp <= 4; pp++) worst = Math.max(worst, at(lvl, t, pp).hp);
  check(worst <= 1.5 + 1e-9, `never more than 1.5x hull per bug (worst ${worst.toFixed(2)})`);
  const w = lumen();
  w.difficulty = D_HARD;
  const s = w.bugs.spawn(K_SPITTER, 4000, 4000);
  check(s.hullMax === Math.round(BUGS[K_SPITTER].hp * bugsScale(D_HARD, 2, 1).hp), `a spitter on HARD has ${s.hullMax} hull`);
}

// ---- the ambient spawner --------------------------------------------------------------------------------
console.log('The sky over the hive:');
{
  const w = lumen();
  w.bugs.ambient = true;
  const me = w.host, p = me.ship;
  const d0 = lumenDef.descent, hive = lumenDef.hive!;
  put(p, d0.x, d0.y, d0.heading);
  let worst = Infinity, maxSkitters = 0;
  const known = new Set<Ship>();
  run(w, 40, () => {
    heal(p);
    for (const s of bugs(w)) if (!known.has(s)) { known.add(s); if (s.fauna!.kind !== K_BROOD) worst = Math.min(worst, Math.hypot(s.x - p.x, s.y - p.y)); }
    maxSkitters = Math.max(maxSkitters, w.bugs.count(K_SKITTER));
  });
  const guard = w.bugs.swarms.find((s) => s.guard);
  check(!!guard && Math.hypot(guard.hx - hive.x, guard.hy - hive.y) < 600, 'a swarm guards the hive\'s mouth');
  check(w.bugs.count(K_SPITTER) >= 2 && w.bugs.count(K_LANCER) >= 1, `spitters and lancers about (${w.bugs.count(K_SPITTER)}, ${w.bugs.count(K_LANCER)})`);
  check(maxSkitters <= SKITTER_CAP, `never more than ${SKITTER_CAP} skitters (${maxSkitters})`);
  check(worst > 1800, `each comes in out of sight (nearest ${worst.toFixed(0)} away)`);
  check(!w.bugs.broodUp, 'the broodmother waits below');
  put(p, hive.x + 900, hive.y);
  run(w, 6, () => { heal(p); return w.bugs.broodUp; });
  check(w.bugs.broodUp && bugs(w, K_BROOD).length === 1, 'and rises when a pilot comes to the hive');
  const bm = bugs(w, K_BROOD)[0];
  bm.alive = false;
  run(w, 10, () => heal(p));
  check(bugs(w, K_BROOD).length === 0, 'once a visit');
  w.loadSector(2, false);
  check(bugs(w).length === 0 && w.bugs.splats.length === 0 && !w.bugs.broodUp, 'leaving for orbit leaves them all behind');
}

// ---- a guest's picture, and what it costs ---------------------------------------------------------------
console.log('A guest\'s picture:');
{
  const DT = 1 / 60;
  let T = 0;
  const net = new MemoryNet({ latency: 40, jitter: 15, loss: 0.05 });
  const hostNow = (): number => T + 5000;
  const hw = new World(models, stacks, { multiplayer: true });
  hw.npcSpecials = false;
  hw.host.name = 'HOSTESS';
  hw.beatClock = () => hostNow() / BEAT_MS;
  hw.loadSector(LUMEN, false);
  // (Straight down from space, the host is where it was in the sector: set it over the landing zone, inside the surface's box.)
  put(hw.host.ship, lumenDef.descent.x, lumenDef.descent.y);
  hid(hw).raidTimer = hid(hw).distressTimer = hid(hw).trafficTimer = 1e9;
  hw.bugs.ambient = false;
  for (const s of hw.ships) if (!s.pilot) s.alive = false;
  const host = new HostSession(hw, net.host('BUGSAB'), { now: hostNow, epoch: () => 0, hulls: [{ race: R_HELIOS, cls: C_FIGHTER }] });
  const gw = new World(models, stacks, { mirror: true });
  const link = net.join();
  const gs = new GuestSession(gw, link, { name: 'ADA', hull: 0, now: () => T + 777, kept: null, key: '' });
  gw.beatClock = () => { const b = gs.hostBeatAt(T + 777); return Number.isFinite(b) ? b : null; };
  const IDLE: Controls = { steer: 0, thrust: 0, boost: false, fire: false, missile: false, aimX: 0, aimY: 0, aimValid: false };
  const frame = (): void => {
    for (let k = 0; k < 4; k++) { T += (DT * 1000) / 4; net.pump(T); }
    hw.beginFrame(); host.before(); hw.control(hw.host, IDLE); hw.update(DT / 2); hw.update(DT / 2); host.after(DT);
    for (const s of hw.pilots) if (s.ship.alive) heal(s.ship);
    gw.beginFrame(); gs.before(); gs.control(IDLE, DT); gw.update(DT / 2); gw.update(DT / 2);
  };
  const runN = (secs: number): void => { for (let i = 0; i < Math.round(secs * 60); i++) frame(); };
  runN(1.5);
  host.launch();
  runN(1.5);
  const ada = hw.pilots.find((q) => q.name === 'ADA');
  check(!!ada && gw.sectorIndex === LUMEN, 'the guest is with the host over LUMEN SHARD');
  const g = ada!.ship;
  put(g, 5000, 5000); put(hw.host.ship, 5100, 5000);
  // A full sky: the skitter cap in two swarms, three spitters, two lancers and the broodmother.
  hw.bugs.spawnSwarm(12, 5600, 5300);
  hw.bugs.spawnSwarm(12, 4400, 4600);
  for (let k = 0; k < 3; k++) hw.bugs.spawn(K_SPITTER, 5000 + k * 300, 5700);
  for (let k = 0; k < 2; k++) hw.bugs.spawn(K_LANCER, 4600 + k * 600, 5400);
  const bm = hw.bugs.spawnBrood(5900, 4500);
  runN(3);
  const mine = (kind: number): Ship[] => gw.ships.filter((s) => s.alive && s.fauna && s.fauna.kind === kind);
  check(mine(K_SKITTER).length === hw.bugs.count(K_SKITTER) && mine(K_SPITTER).length === 3 && mine(K_LANCER).length === 2 && mine(K_BROOD).length === 1,
    `the mirror has every bug, each dressed as its kind (${gw.ships.filter((s) => s.fauna).length})`);
  const gl = mine(K_LANCER)[0], hl = hw.ships.find((s) => s.fauna && s.inst.id === gl.netId)!;
  check(Math.abs(gl.z - hl.z) < 2, `a lancer flies as high on the mirror (${gl.z.toFixed(0)} / ${hl.z.toFixed(0)})`);
  check(gl.inst.model.name.startsWith('bug_lancer'), 'and its wings beat there too');
  const a0 = { ...net.stats(link, 'host') };
  runN(10);
  const a1 = net.stats(link, 'host');
  const down = (a1.reliable + a1.unreliable - a0.reliable - a0.unreliable) / 10;
  note(`a full sky (${hw.bugs.count(K_SKITTER)} skitters, 3 spitters, 2 lancers, the broodmother), all near the guest: ${(down / 1024).toFixed(1)} KB/s down (snapshots ${((a1.unreliable - a0.unreliable) / 10 / 1024).toFixed(1)}, events ${((a1.reliable - a0.reliable) / 10 / 1024).toFixed(1)})`);
  check(down < 24 * 1024, 'inside the budget (24 KB/s down)');
  // A sac bursts on the host: gone on the mirror.
  const gb = mine(K_BROOD)[0];
  const sac = bm.fauna!.sacs.find((c) => c.alive)!;
  bm.fauna!.mode = BUG_MODE.fight; bm.z = 0;
  for (let k = 0; k < 40 && sac.alive; k++) hid(hw).damage(bm, 25, sac.inst.x, sac.inst.y, 0, hw.host.ship);
  runN(1);
  const k = bm.fauna!.sacs.indexOf(sac);
  check(!sac.alive && !gb.fauna!.sacs[k].alive && gb.fauna!.sacs.filter((c) => c.alive).length === bm.fauna!.sacs.filter((c) => c.alive).length, 'a burst sac is gone on the mirror too');
  const n0 = gw.bugs.splats.length;
  const sk = hw.ships.find((s) => s.alive && s.fauna?.kind === K_SKITTER)!;
  hid(hw).damage(sk, 999, sk.x, sk.y, 0, hw.host.ship);
  runN(1);
  check(gw.bugs.splats.length > n0, 'a kill splats on the mirror too');
  void ROLE_PIRATE;
}

if (failures) { console.error(`\n${failures} FAILED`); process.exit(1); }
console.log('\nOK');
