/**
 * Several pilots in one (headless) World: each flies and fires on the one beat grid, their purses,
 * holds and contracts stay their own, a kill goes to the pilot whose shot it was, they cannot hurt
 * each other, one docks or dies while the others play on, and maneuvers and locks are per pilot.
 * Then the things that must not have moved: a single-pilot save round-trips, and a save written
 * before there were pilots loads as it did.
 *
 *   npm run test:mp
 */
import { readdirSync, readFileSync } from 'node:fs';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { ROLE_MERCHANT, World, type Controls, type Pilot, type Ship } from '../../src/game/world';
import { journalEntries } from '../../src/game/quests';
import type { SaveData } from '../../src/game/save';

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));

let failures = 0;
const check = (ok: boolean, msg: string): void => { if (!ok) { failures++; console.error(`FAIL: ${msg}`); } else console.log(`  ok  ${msg}`); };

const fb = new FrameBuffer();
fb.resize(320, 180);
const models = buildModels();
const stacks = new StackRenderer(fb, new Camera());
/** The world's private parts the test reaches for. */
type Hidden = {
  kill(s: Ship, by: Ship | null): void;
  spawnPirates(n: number, x: number, y: number, prey: Ship | null, classes?: number[]): Ship[];
  raidTimer: number; distressTimer: number; beatNow: number;
};
const hid = (w: World): Hidden => w as unknown as Hidden;

const IDLE: Controls = { steer: 0, thrust: 0, boost: false, fire: false, missile: false, aimX: 0, aimY: 0, aimValid: false };
type Fly = (p: Pilot) => Partial<Controls> | null;
/** Run the world for `n` frames: every pilot who is not flown by the world gets controls (idle unless `fly` says otherwise). */
function run(w: World, n: number, fly: Fly = () => null, each?: () => void): void {
  for (let i = 0; i < n; i++) {
    for (const p of w.pilots) if (!p.auto) w.control(p, { ...IDLE, ...(fly(p) ?? {}) });
    each?.();
    w.update(1 / 60);
  }
}
/** No raids, no distress calls, no raiders: the test brings its own trouble. */
function quiet(w: World): void {
  hid(w).raidTimer = 1e9;
  hid(w).distressTimer = 1e9;
  for (const s of w.ships) if (s.role >= 3 && !s.pilot) s.alive = false;
}
/** Hear the story's contact out, so nothing waits on the comms channel. */
function talk(w: World): void {
  const s = w.story;
  for (let k = 0; k < 6; k++) {
    for (let i = 0; i < 100 && s.talking && !s.choosing; i++) s.advance();
    if (s.choosing) w.chooseReply(0);
  }
}
/** A stretch of empty space: no rocks, bases, gate or nebula near. */
function openSpace(w: World): [number, number] {
  for (let y = 1500; y < 15000; y += 500)
    for (let x = 1500; x < 15000; x += 500) {
      if (w.sector.nebulaAt(x, y) > 20) continue;
      if (Math.hypot(x - w.gate.x, y - w.gate.y) < 3000) continue;
      if (w.stations.some((s) => Math.hypot(x - s.x, y - s.y) < 3000)) continue;
      if (w.rocks.some((r) => Math.hypot(x - r.x, y - r.y) < 900)) continue;
      if (w.wrecks.some((r) => Math.hypot(x - r.x, y - r.y) < 2500)) continue;
      return [x, y];
    }
  throw new Error('no open space in this sector');
}
function put(s: Ship, x: number, y: number, heading = 0): void {
  s.x = x; s.y = y; s.heading = heading; s.vx = s.vy = 0; s.angVel = 0;
}
const said = (p: Pilot, text: string): boolean => p.messages.some((m) => m.text.includes(text));
const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, sorted((v as Record<string, unknown>)[k])])) : v);
const same = (a: unknown, b: unknown): boolean => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

// ---- two pilots, one world ---------------------------------------------------------------------------
console.log('Two pilots in one world:');
const w = new World(models, stacks);
talk(w);
const a = w.host;
const b = w.addPilot({ name: 'BEE' });
check(w.pilots.length === 2 && w.pilots[0] === a && w.local === a, 'pilot 0 is the host and the local pilot; a second pilot joins');
check(a.ship.pilot === a && b.ship.pilot === b && w.ships.includes(a.ship) && w.ships.includes(b.ship), 'each ship knows its pilot, and both are in the world');
check(a.id !== b.id && a.color !== b.color && b.name === 'BEE', 'pilots have an id, a name and a colour of their own');
check(said(a, 'BEE HAS JOINED') && said(b, 'BEE HAS JOINED'), 'news of the world reaches every pilot');
w.tell(b, 'ONLY FOR BEE', 0);
check(said(b, 'ONLY FOR BEE') && !said(a, 'ONLY FOR BEE'), 'a message for one pilot reaches only that pilot');
quiet(w);
const [ox, oy] = openSpace(w);

// Both fly, on their own controls.
put(a.ship, ox, oy);
put(b.ship, ox + 400, oy);
run(w, 90, (p) => (p === a ? { thrust: 1 } : { steer: 1 }));
check(a.ship.y > oy + 60 && Math.abs(a.ship.heading) < 0.01, 'pilot 1 flies straight ahead under thrust');
check(Math.abs(b.ship.heading) > 0.5 && Math.hypot(b.ship.x - ox - 400, b.ship.y - oy) < 20, 'while pilot 2 turns on the spot: each ship answers its own controls');

// Both fire, and every shot of either falls on the one sixteenth grid.
put(a.ship, ox, oy);
put(b.ship, ox + 400, oy);
w.chooseStarter(a, b.ship.race, b.ship.cls); // the same hull and guns, so the same rhythm
put(a.ship, ox, oy);
const lines = new Map<Pilot, number[]>([[a, []], [b, []]]);
let offGrid = 0, lastLine = Math.floor(hid(w).beatNow * 4);
for (let i = 0; i < 200; i++) {
  const line = Math.floor(hid(w).beatNow * 4), crossed = line > lastLine;
  lastLine = line;
  for (const p of w.pilots) {
    const before = w.bolts.filter((q) => q.owner === p.ship).length;
    w.control(p, { ...IDLE, fire: true });
    if (w.bolts.filter((q) => q.owner === p.ship).length > before) {
      if (!crossed) offGrid++;
      const l = lines.get(p)!;
      if (l[l.length - 1] !== line) l.push(line);
    }
  }
  w.update(1 / 60);
}
const la = lines.get(a)!, lb = lines.get(b)!;
const steps = (l: number[]): Set<number> => new Set(l.slice(1).map((v, i) => v - l[i]));
check(la.length >= 5 && lb.length >= 5, `both fire (${la.length} and ${lb.length} volleys in 3.3 s)`);
check(offGrid === 0, 'every shot leaves on a frame that crosses a sixteenth line');
check(steps(la).size === 1 && steps(lb).size === 1 && [...steps(la)][0] >= 1, `each keeps its guns' own even spacing (every ${[...steps(la)][0]} sixteenths)`);
check(same(la, lb), 'and the two pilots fire on the same lines: one grid for everybody');
run(w, 90);

// ---- one docks while the other flies; purses, holds and contracts stay separate ----------------------
console.log('One docks while the other flies:');
const st = w.stations[0];
put(b.ship, st.x + st.dockRange - 30, st.y);
put(a.ship, ox, oy);
run(w, 3);
check(b.dockPrompt === st && a.dockPrompt === null, 'the dock prompt is the pilot\'s who is at the station');
w.beginDock(b, st);
for (let i = 0; i < 1500 && !b.docked; i++) run(w, 1, (p) => (p === a ? { thrust: 1 } : null));
check(b.docked === st && b.dockedEvent === st, 'pilot 2 docks (and is told to open the base)');
check(a.docked === null && a.dockedEvent === null && !a.berthed && b.berthed, 'pilot 1 is still out in space');
check(Math.hypot(a.ship.x - ox, a.ship.y - oy) > 200, 'and flew on all the while');
const ca = a.credits, cb = b.credits;
const bought = w.buy(b, 0, 2);
check(bought.startsWith('BOUGHT 2') && b.cargo[0] === 2 && a.cargo[0] === 0, 'pilot 2 buys fuel: it is in their hold, not pilot 1\'s');
check(b.credits < cb && a.credits === ca, 'and paid for from their purse alone');
check(w.buy(a, 0, 1) === '', 'pilot 1 cannot trade: they are not docked');
const mi = Math.max(0, st.missions.findIndex((m) => m.kind === 'bounty'));
const offered = st.missions[mi];
w.acceptMission(b, st, mi);
check(b.missions.length === 1 && b.missions[0] === offered && a.missions.length === 0, 'a contract pilot 2 signs is on their books only');
check(b.tracked === offered && a.tracked === null, 'and it is their HUD that tracks it');
w.adjustStanding(b, 3, 5, '');
check(b.standing[3] === 5 && a.standing[3] === 0, 'standing is each pilot\'s own');
check(w.partyRating === a.combatRating + b.combatRating && w.escortPlan(3000).size > new World(models, stacks).escortPlan(3000).size, 'encounters are sized for the party: a convoy with two pilots draws more raiders than one');
w.undock(b);
run(w, 240);
check(!b.berthed && b.docked === null, 'pilot 2 launches again');

// ---- kills, bounties and the law follow the pilot whose shot it was ----------------------------------
console.log('Kill credit and consequences:');
quiet(w);
run(w, 2);
put(a.ship, ox, oy);
put(b.ship, ox + 2500, oy);
a.ship.hull = a.ship.hullMax; b.ship.hull = b.ship.hullMax;
const [raider] = hid(w).spawnPirates(1, b.ship.x, b.ship.y + 140, null, [0]);
raider.hull = 1; raider.shield = 0; raider.shieldMax = 0;
const k0 = { ak: a.kills, bk: b.kills, ac: a.credits, bc: b.credits, prog: offered.progress, as: [...a.standing], wk: w.waveKills };
let paid = -1;
for (let i = 0; i < 600 && raider.alive; i++) {
  put(raider, b.ship.x, b.ship.y + 140);
  put(b.ship, ox + 2500, oy);
  run(w, 1, (p) => (p === b ? { fire: true, aimX: raider.x, aimY: raider.y, aimValid: true } : null));
  if (!raider.alive) paid = b.credits - k0.bc;
}
check(!raider.alive, 'pilot 2 shoots a raider down');
check(b.kills === k0.bk + 1 && a.kills === k0.ak, 'the kill is pilot 2\'s');
check(paid === 30 && a.credits === k0.ac, 'and so is the bounty (+30 CR)');
check(offered.kind !== 'bounty' || offered.progress === k0.prog + 1, 'it counts toward pilot 2\'s bounty contract');
check(same(a.standing, k0.as), 'pilot 1\'s standing does not move for it');
check(w.waveKills === k0.wk + 1, 'pirate pressure is the world\'s: the kill counts toward the shared wave');
check(said(b, 'DESTROYED') && !said(a, 'DESTROYED'), 'only pilot 2 is told');

// No friendly fire.
put(a.ship, ox, oy + 140);
put(b.ship, ox, oy);
a.ship.shield = a.ship.shieldMax; a.ship.hull = a.ship.hullMax; a.ship.hitT = 99;
const shots0 = w.bolts.length;
let fired = 0;
run(w, 150, (p) => (p === b ? { fire: true, aimX: a.ship.x, aimY: a.ship.y, aimValid: true } : null), () => {
  fired = Math.max(fired, w.bolts.length - shots0);
  put(a.ship, ox, oy + 140);
  put(b.ship, ox, oy);
});
check(fired > 0, 'pilot 2 fires straight at pilot 1');
check(a.ship.hitT >= 99 && a.ship.hull === a.ship.hullMax && a.ship.shield === a.ship.shieldMax, 'and nothing touches them: no friendly fire');
check(!w.hostile(a.ship, b.ship) && !w.hostile(b.ship, a.ship) && b.lockOn !== a.ship, 'pilots are never hostile to each other, and cannot be locked');
// But a pilot can still hit anyone else, and only they answer for it.
const merchant = w.ships.find((s) => s.alive && s.role === ROLE_MERCHANT && !s.escortOf)!;
const sb = b.standing[merchant.race], sa = a.standing[merchant.race];
put(a.ship, ox - 3000 < 200 ? ox + 3000 : ox - 3000, oy);
merchant.hitT = 99;
for (let i = 0; i < 300 && merchant.hitT > 1; i++) {
  put(merchant, ox, oy + 140);
  put(b.ship, ox, oy);
  run(w, 1, (p) => (p === b ? { fire: true, aimX: merchant.x, aimY: merchant.y, aimValid: true } : null));
}
check(merchant.hitT < 1 && merchant.provokedBy === b, 'a merchant pilot 2 shoots is hit, and knows who did it');
check(w.hostile(b.ship, merchant) && !w.hostile(a.ship, merchant), 'she turns on pilot 2, not on pilot 1');
check(b.standing[merchant.race] < sb && a.standing[merchant.race] === sa, 'and it is pilot 2\'s standing that suffers');
for (const s of w.ships) s.provoked = 0;
merchant.hull = merchant.hullMax;

// ---- one dies and respawns while the other plays on --------------------------------------------------
console.log('One is shot down while the other plays on:');
quiet(w);
put(a.ship, ox, oy);
put(b.ship, ox + 1500, oy);
a.credits = 2000;
const bc = b.credits, by = b.ship.y;
hid(w).kill(a.ship, null);
check(!a.ship.alive && a.deadTimer > 3 && b.ship.alive && b.deadTimer === 0, 'pilot 1 is destroyed; pilot 2 is not');
check(said(a, 'YOUR SHIP WAS DESTROYED') && !said(b, 'YOUR SHIP WAS DESTROYED'), 'only pilot 1 is told');
run(w, 120, (p) => (p === b ? { thrust: 1 } : { thrust: 1, fire: true }));
check(!a.ship.alive && b.ship.alive && b.ship.y > by + 60, 'pilot 2 flies on while pilot 1 waits');
check(w.ships.includes(a.ship), 'the lost ship stays on the books until its pilot is back');
run(w, 120, (p) => (p === b ? { thrust: 1 } : null));
check(a.ship.alive && a.ship.hull === a.ship.hullMax, 'pilot 1 respawns');
check(a.credits === 1800 && b.credits === bc, 'at a cost to pilot 1 alone (a tenth of their credits)');

// ---- maneuvers and locks are each pilot's own --------------------------------------------------------
console.log('Maneuvers and locks:');
quiet(w);
put(a.ship, ox, oy);
put(b.ship, ox + 6000 > 15500 ? ox - 6000 : ox + 6000, oy);
a.ship.boost = 1; b.ship.boost = 1;
run(w, 2);
check(w.startManeuver(b, 'roll', 1) && b.maneuver?.kind === 'roll' && a.maneuver === null, 'pilot 2 barrel-rolls; pilot 1 does not');
run(w, 10);
check(b.dodging && !a.dodging, 'shots pass through pilot 2 mid-roll, not through pilot 1');
check(!w.startManeuver(b, 'kick', 0), 'pilot 2 cannot start another while it runs');
check(w.startManeuver(a, 'kick', 0) && a.maneuver?.kind === 'kick' && b.maneuver?.kind === 'roll', 'but pilot 1 can start one of their own');
check(a.ship.boost < 1 && b.ship.boost < 1, 'each paid from their own boost meter');
run(w, 120);
check(a.maneuver === null && b.maneuver === null, 'both finish');
const [mark] = hid(w).spawnPirates(1, a.ship.x, a.ship.y + 300, null, [0]);
put(mark, a.ship.x, a.ship.y + 300);
w.selectAt(a, mark.x, mark.y);
check(a.selected === mark && b.selected === null, 'a target pilot 1 selects is their selection only');
run(w, 200, () => null, () => { put(mark, a.ship.x, a.ship.y + 300); mark.hull = mark.hullMax; a.ship.hull = a.ship.hullMax; a.ship.shield = a.ship.shieldMax; });
check(a.lock === mark && a.lockT >= 1, 'pilot 1\'s missile lock builds and holds');
check(b.lock === null && b.lockOn === null && b.lockT === 0, 'pilot 2 has no lock');
hid(w).kill(mark, a.ship);
run(w, 2);
check(a.lock === null && a.selected === null, 'and it clears when the target is gone');

// ---- a pilot's own state as data; leaving and rejoining ----------------------------------------------
console.log('A pilot as data:');
b.armory.push({ weapon: 1, tier: 2 });
b.credits = 4321;
const kept = JSON.parse(JSON.stringify(w.pilotState(b))) as ReturnType<World['pilotState']>;
check(kept.name === 'BEE' && kept.credits === 4321 && kept.cargo[0] === 2 && kept.missions.length === 1 && kept.armory?.length === 1, 'pilotState holds their name, purse, hold, contracts and armory');
const bShip = b.ship, hostWas = JSON.stringify(w.pilotState(a));
w.removePilot(b);
check(w.pilots.length === 1 && !w.ships.includes(bShip) && bShip.pilot === null, 'a pilot who leaves takes their ship with them');
check(JSON.stringify(w.pilotState(a)) === hostWas, 'the host is untouched');
const b2 = w.loadPilot(kept);
check(w.pilots.length === 2 && b2.name === 'BEE' && b2.credits === 4321 && b2.cargo[0] === 2 && b2.missions.length === 1 && b2.armory.length === 1, 'loadPilot brings them back as they were');
check(b2.ship.race === kept.race && b2.ship.cls === kept.cls && w.ships.includes(b2.ship) && b2.ship.pilot === b2 && b2.ship.alive, 'in their own hull, in the world');
check(same(w.pilotState(b2), { ...kept, x: b2.ship.x, y: b2.ship.y, heading: b2.ship.heading, lastDock: kept.lastDockSector === w.sectorIndex ? kept.lastDock : -1 }), 'and saving them again gives the same data');

// ---- a wingman the world flies -----------------------------------------------------------------------
console.log('A wingman flown by the world:');
{
  const ww = new World(models, stacks);
  talk(ww);
  quiet(ww);
  const lead = ww.host;
  const [x, y] = openSpace(ww);
  put(lead.ship, x, y);
  const wing = ww.addPilot({ auto: 'wingman', name: 'WING' });
  check(wing.auto === 'wingman' && Math.hypot(wing.ship.x - x, wing.ship.y - y) < 400, 'addPilot({ auto: "wingman" }) puts a second ship off the host\'s wing');
  run(ww, 600, (p) => (p === lead ? { thrust: 1, steer: 0.15 } : null));
  const gap = Math.hypot(wing.ship.x - lead.ship.x, wing.ship.y - lead.ship.y);
  check(Math.hypot(lead.ship.x - x, lead.ship.y - y) > 300 && gap < 450, `it follows the host through a long turn (${Math.round(gap)} units off after ten seconds)`);
  const [foe] = hid(ww).spawnPirates(1, lead.ship.x + 500, lead.ship.y + 300, lead.ship, [0]);
  foe.hull = 20; foe.shield = 0; foe.shieldMax = 0;
  const lk = lead.kills;
  for (let i = 0; i < 3600 && foe.alive; i++) run(ww, 1, () => null, () => { lead.ship.hull = lead.ship.hullMax; wing.ship.hull = wing.ship.hullMax; });
  check(!foe.alive, 'it fights what comes for the host');
  check(wing.kills === 1 && lead.kills === lk, 'and the kill is the wingman\'s, not the host\'s');
}

// ---- a long session with a wingman: raids, warps, a death each, a gate, a hull bought ----------------
console.log('Two minutes of everything, with a wingman:');
{
  const ww = new World(models, stacks);
  talk(ww);
  const lead = ww.host, wing = ww.addPilot({ auto: 'wingman', name: 'WING' });
  let bad = '';
  const sound = (): void => {
    for (const p of ww.pilots) {
      const s = p.ship;
      if (ww.ships.filter((q) => q === s).length !== 1) bad ||= `${p.name}'s ship is in the world ${ww.ships.filter((q) => q === s).length} times`;
      if (s.pilot !== p) bad ||= `${p.name}'s ship does not know its pilot`;
      if (![s.x, s.y, s.vx, s.vy, s.heading, s.hull, p.credits, p.fuel].every(Number.isFinite)) bad ||= `${p.name} has a number that is not one`;
    }
    if (ww.ships.some((q) => q.pilot && !ww.pilots.includes(q.pilot))) bad ||= 'a ship is flown by a pilot who is not in the world';
  };
  const chase: Fly = (p) => {
    const s = p.ship;
    let foe: Ship | null = null, fd = 1e9;
    for (const o of ww.ships) {
      if (!o.alive || !ww.hostile(s, o)) continue;
      const d = Math.hypot(o.x - s.x, o.y - s.y);
      if (d < fd) { fd = d; foe = o; }
    }
    if (!foe) return { thrust: 1, steer: 0.1 };
    let err = Math.atan2(foe.x - s.x, foe.y - s.y) - s.heading;
    while (err > Math.PI) err -= Math.PI * 2;
    while (err < -Math.PI) err += Math.PI * 2;
    return { steer: Math.max(-1, Math.min(1, err * 2)), thrust: fd > 200 ? 1 : 0.3, fire: fd < 500, missile: true, aimX: foe.x, aimY: foe.y, aimValid: true };
  };
  for (let i = 0; i < 7200; i++) {
    if (i % 300 === 0) hid(ww).spawnPirates(2, lead.ship.x + 600, lead.ship.y + 300, i % 600 ? lead.ship : wing.ship);
    if (i % 40 === 0 && lead.ship.alive && i !== 3000) lead.ship.hull = lead.ship.hullMax;
    if (i === 1500) { const t = ww.warpTargets(lead).find((q) => q.kind === 'station' && Math.hypot(q.x - lead.ship.x, q.y - lead.ship.y) > 4000); for (const o of ww.ships) if (o.role >= 3) o.alive = false; if (t) ww.startWarp(lead, t); }
    if (i === 3000) hid(ww).kill(lead.ship, null);
    if (i === 3600) hid(ww).kill(wing.ship, lead.ship);
    if (i === 4200) { lead.credits += 50000; ww.buyShip(lead, 0, 4); }
    if (i === 5000) ww.loadSector(1, true);
    run(ww, 1, chase);
    if (i % 200 === 0) sound();
  }
  sound();
  check(bad === '', bad || 'every pilot keeps one ship in the world, and it knows them, through all of it');
  check(lead.ship.cls === 4 && ww.sectorIndex === 1 && ww.ships.includes(wing.ship), 'the host changed hulls and took the gate; the wingman came through with them');
  check(lead.kills + wing.kills > 0, `raiders were shot down along the way (${lead.kills} by the host, ${wing.kills} by the wingman)`);
}

// ---- a multiplayer world: no story, open routes, nothing stops, the party jumps together -------------
console.log('A multiplayer world:');
{
  const sp = new World(models, stacks);
  const mp = new World(models, stacks, { multiplayer: true });
  check(sp.story.active && !mp.story.active && mp.story.current === null && !mp.story.talking, 'the story runs in single player and is off in multiplayer');
  check(mp.objectivePos() === null && journalEntries(mp, mp.host)[0].title === 'OPEN SPACE', 'no objective, and the journal says so');
  check([1, 2, 3, 4].every((i) => mp.unlocked(i)) && ![1, 2, 3, 4].some((i) => sp.unlocked(i)), 'every jump route is open (in a new single-player game none is)');
  check(sp.stopped(true) && !sp.stopped(false) && !mp.stopped(true), 'an open journal, map or pause stops space in single player, never in multiplayer');
  const host = mp.host, guest = mp.addPilot({ name: 'GUEST' });
  quiet(mp);
  run(mp, 600);
  check(mp.ships.every((s) => !s.tag), 'no story ships arrive');
  put(host.ship, mp.gate.x, mp.gate.y);
  put(guest.ship, mp.gate.x, mp.gate.y);
  run(mp, 3);
  check(host.gatePrompt && guest.gatePrompt, 'both are offered the gate');
  mp.requestJump(guest);
  check(mp.jump.phase === 0 && !mp.jump.menu && said(guest, 'TAKES THE PARTY THROUGH'), 'a guest cannot jump: the host takes the party through');
  put(guest.ship, mp.gate.x + 3000, mp.gate.y + 500);
  mp.startJump(host, mp.gate.links[0]);
  check(mp.jump.phase === 1 && mp.jumping(host) && !mp.jumping(guest), 'the host charges the gate; a guest elsewhere keeps flying meanwhile');
  const dest = mp.gate.links[0];
  run(mp, 300, (p) => (p === guest ? { thrust: 1 } : null));
  check(mp.sectorIndex === dest && mp.jump.phase === 0, `the jump lands in sector ${dest}`);
  check(mp.ships.includes(host.ship) && mp.ships.includes(guest.ship), 'and the whole party arrives');
  check(Math.hypot(guest.ship.x - mp.gate.x, guest.ship.y - mp.gate.y) < 1500 && Math.hypot(host.ship.x - guest.ship.x, host.ship.y - guest.ship.y) > 20, 'together at the far gate, not on top of each other');
}

// ---- single player has not moved: saves ----------------------------------------------------------------
console.log('Single-player saves:');
{
  const s1 = new World(models, stacks);
  talk(s1);
  const p = s1.host;
  put(p.ship, st.x + st.dockRange - 30, st.y);
  run(s1, 3);
  s1.beginDock(p, s1.stations[0]);
  for (let i = 0; i < 1500 && !p.docked; i++) run(s1, 1);
  p.credits += 5000;
  s1.buy(p, 0, 2);
  s1.buy(p, 1, 1);
  s1.fitGun(p, 0, { weapon: 1, tier: 1 });
  s1.buySpare(p, { weapon: 0, tier: 2 });
  s1.acceptMission(p, s1.stations[0], Math.max(0, s1.stations[0].missions.findIndex((m) => m.kind === 'bounty')));
  for (const j of [...s1.stations[0].jobs]) s1.takeJob(p, s1.stations[0], j);
  s1.adjustStanding(p, 2, -7.5, '');
  p.ship.hull -= 11;
  const d1 = JSON.parse(JSON.stringify(s1.saveState())) as SaveData;
  const legacyKeys = ['armory', 'at', 'beat', 'cargo', 'cargoCost', 'chapter', 'cls', 'complete', 'credits', 'dockedAt', 'fits', 'fuel', 'heading', 'hull', 'kills', 'lastDock', 'lastDockSector',
    'missions', 'race', 'routes', 'sector', 'standing', 'story', 'v', 'wreckFound', 'wreckLoot', 'x', 'y'];
  check(same(Object.keys(d1).sort(), legacyKeys), 'a save has exactly the fields it always had (no pilot list, no name)');
  check(d1.credits === p.credits && d1.cargo[0] === 2 && d1.dockedAt === 0 && d1.missions.length === p.missions.length && d1.missions.length >= 1 && d1.armory?.length === 1 && d1.fits?.[0]?.weapon === 1, 'holding the host\'s purse, hold, contracts, armory and fittings');
  const s2 = new World(models, stacks);
  s2.loadState(JSON.parse(JSON.stringify(d1)) as SaveData);
  const d2 = JSON.parse(JSON.stringify(s2.saveState())) as SaveData;
  d2.at = d1.at;
  // Loading puts a docked pilot just off the station they were at, in flight.
  check(same({ ...d2, x: 0, y: 0, heading: 0, dockedAt: 0 }, { ...d1, x: 0, y: 0, heading: 0, dockedAt: 0 }) && d2.dockedAt === -1, 'saved, loaded into a fresh world and saved again: the same game');
  check(s2.pilots.length === 1 && s2.host.credits === p.credits && s2.host.missions.length === p.missions.length && s2.host.ship.hull === Math.round(p.ship.hull), 'one pilot, with their credits, contracts and hull damage');

  // A save written by the game before there were pilots (taken from it in flight, in a carrier, with side jobs on).
  const old = JSON.parse(readFileSync('tools/mp/save-before-pilots.json', 'utf8')) as SaveData;
  const s3 = new World(models, stacks);
  s3.loadState(JSON.parse(JSON.stringify(old)) as SaveData);
  const h = s3.host;
  check(h.ship.race === old.race && h.ship.cls === old.cls && h.credits === old.credits && h.kills === old.kills && h.fuel === old.fuel && same(h.standing, old.standing), 'a save from before there were pilots loads: hull, credits, kills, fuel, standing');
  check(s3.sectorIndex === old.sector && h.ship.x === old.x && h.ship.y === old.y && s3.story.id === old.story?.id, 'in its sector, at its place, at its story beat');
  check(h.missions.length === old.missions.length && same(h.armory, old.armory) && same(h.fitsState(), old.fits), 'with its side jobs, armory and fittings');
  const d3 = JSON.parse(JSON.stringify(s3.saveState())) as SaveData;
  // What the old game itself wrote on saving this again: the last dock is forgotten, being in another sector.
  check(same({ ...d3, at: 0 }, { ...old, at: 0, lastDock: -1 }), 'and saves again exactly as the old game saved it');
}

if (failures) { console.error(`${failures} check(s) failed.`); process.exit(1); }
console.log('OK: several pilots share a world, and single player has not moved.');
