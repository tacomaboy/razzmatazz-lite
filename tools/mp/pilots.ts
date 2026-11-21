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
import { B_PD, B_PORT, B_STARBOARD, B_HELM, ROLE_MERCHANT, World, crewSeats, gunnerOf, mountBattery, seatOf, type Controls, type Pilot, type Ship } from '../../src/game/world';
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

// ---- crewing a friend's warship ------------------------------------------------------------------------
console.log('Crewing a friend\'s warship:');
{
  type Shot = { owner: Ship; by?: Pilot | null; missile: unknown; target: Ship | null; x: number; y: number; vx: number; vy: number };
  const cw = new World(models, stacks, { multiplayer: true });
  quiet(cw);
  const shots = (): Shot[] => cw.bolts as unknown as Shot[];
  const cap = cw.host, ann = cw.addPilot({ name: 'ANN' }), ben = cw.addPilot({ name: 'BEN' }), cyd = cw.addPilot({ name: 'CYD' });
  const [x, y] = openSpace(cw);
  /** A hull from the yard, free of charge. */
  const give = (p: Pilot, cls: number): void => { const c = p.credits; p.credits = 1e8; cw.buyShip(p, 0, cls); p.credits = c; };
  const beside = (p: Pilot, s: Ship, side = 1, back = 0): void => put(p.ship, s.x + side * (s.rad + p.ship.rad + 30), s.y - back);
  const away = (...ps: Pilot[]): void => ps.forEach((p, k) => put(p.ship, x + 2500 + k * 300, y + 2500));
  const state = (p: Pilot): string => { const d = cw.pilotState(p); return JSON.stringify([d.race, d.cls, d.hull, d.cargo, d.cargoCost, d.fits, d.armory, d.fuel, d.missions]); };
  const tell = (p: Pilot, t: string): boolean => said(p, t);

  // A light hull offers no seat; a frigate offers one.
  put(cap.ship, x, y);
  beside(ann, cap.ship);
  away(ben, cyd);
  run(cw, 3);
  check(ann.crewPrompt === null && cap.crewPrompt === null, 'alongside a friend\'s light hull there is no crew to join');
  give(cap, 4);
  put(cap.ship, x, y);
  beside(ann, cap.ship);
  ann.ship.hull -= 7;
  ann.cargo[0] = 3;
  run(cw, 3);
  check(ann.crewPrompt === cap.ship && cap.crewPrompt === null, 'alongside a friend\'s frigate, slow: the pilot is offered her crew (the owner is offered nothing)');
  put(ann.ship, cap.ship.x + 600, y);
  run(cw, 3);
  check(ann.crewPrompt === null, 'not from a distance');
  beside(ann, cap.ship);
  run(cw, 3);
  const annBefore = state(ann);
  cw.joinCrew(ann, cap.ship);
  check(ann.crewOf === cap.ship && cap.ship.crew.length === 1 && cap.ship.crew[0] === ann && ann.ship.stowed && ann.berthed, 'Enter: the pilot is aboard, their own ship stowed');
  check(cw.ships.includes(ann.ship) && ann.ship.alive && ann.ship.pilot === ann, 'the stowed ship is still theirs');
  check(seatOf(ann) === B_PORT && crewSeats(cap.ship).length === 1 && tell(ann, 'GUNNER - PORT BATTERY') && tell(cap, 'ANN JOINS YOUR CREW'), 'a frigate has one gunner\'s seat, the port battery; both are told');
  beside(ben, cap.ship, -1);
  run(cw, 3);
  cw.joinCrew(ben, cap.ship);
  check(ben.crewPrompt === null && ben.crewOf === null && cap.ship.crew.length === 1, 'with her one seat taken nobody else is offered it');
  away(ben);
  // She carries the stowed ship; the gunner has no helm.
  run(cw, 120, (p) => (p === cap ? { thrust: 1 } : p === ann ? { thrust: 1, steer: 1 } : null));
  check(cap.ship.y > y + 60 && ann.ship.x === cap.ship.x && ann.ship.y === cap.ship.y && Math.abs(cap.ship.heading) < 0.01, 'the owner flies; the gunner\'s ship rides aboard and their flight keys do nothing');
  check(ann.dockPrompt === null && ann.gatePrompt === false && ann.crewPrompt === null, 'the gunner is offered no dock, gate or other crew');
  put(cap.ship, x, y);
  run(cw, 2);

  // The port battery: the gunner's aim, the gunner's trigger, the gunner's kill.
  const portMounts = cap.ship.mounts.filter((m) => mountBattery(m) === B_PORT), stbdMounts = cap.ship.mounts.filter((m) => mountBattery(m) === B_STARBOARD), helmMounts = cap.ship.mounts.filter((m) => mountBattery(m) === B_HELM);
  check(portMounts.length === 1 && stbdMounts.length === 1 && helmMounts.length === 1 && gunnerOf(cap.ship, portMounts[0]) === ann && gunnerOf(cap.ship, stbdMounts[0]) === null && gunnerOf(cap.ship, helmMounts[0]) === null,
    'the frigate\'s port laser is the gunner\'s; her bow cannon and starboard laser stay the helm\'s');
  const prey = hid(cw).spawnPirates(1, x - 420, y, null, [0])[0];
  prey.captured = true; // adrift: a target that holds still
  const purse = { ann: ann.credits, cap: cap.credits, annKills: ann.kills, capKills: cap.kills };
  let byAnn = 0, byHelm = 0, wrongMount = 0;
  const count = (): void => {
    for (const b of shots()) {
      if (b.owner !== cap.ship || (b as { seen?: boolean }).seen) continue;
      (b as { seen?: boolean }).seen = true;
      if (b.by === ann) { byAnn++; if (b.vx - cap.ship.vx > 0) wrongMount++; } else byHelm++;
    }
  };
  for (let i = 0; i < 1500 && prey.alive; i++) {
    put(prey, x - 420, y);
    run(cw, 1, (p) => (p === ann ? { fire: true, aimX: prey.x, aimY: prey.y, aimValid: true } : null), count);
  }
  check(!prey.alive && byAnn > 3 && byHelm === 0 && wrongMount === 0, `the gunner fires the port battery at a target to port and destroys it (${byAnn} shots, none from the helm's guns)`);
  check(ann.kills === purse.annKills + 1 && ann.credits > purse.ann && cap.kills === purse.capKills && cap.credits === purse.cap && tell(ann, 'DESTROYED'), `the kill and its bounty are the gunner's (+${ann.credits - purse.ann} cr), not the owner's`);
  // Each mount follows whoever has it; the gunner's cannot bear to starboard.
  byAnn = byHelm = 0;
  run(cw, 150, (p) => (p === ann ? { fire: true, aimX: x - 400, aimY: y - 150, aimValid: true } : p === cap ? { fire: true, aimX: x + 400, aimY: y + 150, aimValid: true } : null), count);
  const yawTo = (m: typeof portMounts[0], tx: number, ty: number): number => Math.abs(Math.atan2(Math.sin(Math.atan2(tx - (m.inst?.x ?? x), ty - (m.inst?.y ?? y)) - cap.ship.heading - m.yaw), Math.cos(Math.atan2(tx - (m.inst?.x ?? x), ty - (m.inst?.y ?? y)) - cap.ship.heading - m.yaw)));
  check(yawTo(portMounts[0], x - 400, y - 150) < 0.05 && yawTo(stbdMounts[0], x + 400, y + 150) < 0.05, 'the port turret points where the gunner aims while the starboard one follows the helm');
  check(byAnn > 2 && byHelm > 2, `both fire, each on their own trigger (${byAnn} from the gunner, ${byHelm} from the helm)`);
  byAnn = 0;
  run(cw, 120, (p) => (p === ann ? { fire: true, aimX: x + 500, aimY: y, aimValid: true } : null), count);
  check(byAnn === 0, 'aimed to starboard, outside its arc, the port battery holds its fire');

  // Launching: the ship is back alongside, going her way, as it was.
  run(cw, 90, (p) => (p === cap ? { thrust: 1 } : null));
  cw.leaveCrew(ann);
  const gap = Math.hypot(ann.ship.x - cap.ship.x, ann.ship.y - cap.ship.y);
  check(ann.crewOf === null && !ann.ship.stowed && cap.ship.crew.length === 0 && !ann.berthed && tell(ann, 'LAUNCHED FROM') && tell(cap, 'ANN HAS LAUNCHED'), 'LAUNCH: the gunner is back in their own ship');
  check(gap > cap.ship.rad + ann.ship.rad && gap < cap.ship.rad + ann.ship.rad + 120 && ann.ship.vx === cap.ship.vx && ann.ship.vy === cap.ship.vy && ann.ship.heading === cap.ship.heading && cap.ship.speed > 20,
    `alongside (${Math.round(gap)} units off her beam), matching her speed and heading`);
  check(state(ann) === annBefore && ann.ship.hull === ann.ship.hullMax - 7 && ann.cargo[0] === 3, 'in the state it was stowed in: hull damage, cargo, guns, fuel');
  const ax = ann.ship.x;
  run(cw, 60, (p) => (p === ann ? { steer: 1 } : null));
  check(Math.abs(ann.ship.heading - cap.ship.heading) > 0.3 && Math.abs(ann.ship.x - ax) < 200, 'and it answers its own helm again');

  // A dreadnought: three seats, filled in order, re-balanced when one leaves.
  give(cap, 9);
  put(cap.ship, x, y);
  check(crewSeats(cap.ship).join() === `${B_PORT},${B_STARBOARD},${B_PD}`, 'a dreadnought seats three gunners: port, starboard, point defence and launchers');
  [ann, ben, cyd].forEach((p, k) => beside(p, cap.ship, k % 2 ? -1 : 1, k * 40));
  run(cw, 3);
  check(ann.crewPrompt === cap.ship && ben.crewPrompt === cap.ship && cyd.crewPrompt === cap.ship, 'three friends alongside are all offered her crew');
  for (const p of [ann, ben, cyd]) cw.joinCrew(p, cap.ship);
  check(seatOf(ann) === B_PORT && seatOf(ben) === B_STARBOARD && seatOf(cyd) === B_PD && cap.ship.crew.length === 3, 'the seats fill in order: port, starboard, point defence');
  const dm = cap.ship.mounts;
  check(dm.filter((m) => gunnerOf(cap.ship, m) === ann).length === 2 && dm.filter((m) => gunnerOf(cap.ship, m) === ben).length === 2 && dm.filter((m) => gunnerOf(cap.ship, m) === cyd).length === 3 && dm.filter((m) => gunnerOf(cap.ship, m) === null).length === 1,
    'two guns to port, two to starboard, two launchers and the flak to point defence; the spinal rail is the helm\'s');
  cw.leaveCrew(ann);
  check(seatOf(ben) === B_PORT && seatOf(cyd) === B_STARBOARD && tell(ben, 'YOU HAVE THE PORT BATTERY') && tell(cyd, 'YOU HAVE THE STARBOARD BATTERY'), 'one launches and the others move up: port and starboard manned');
  check(dm.filter((m) => mountBattery(m) === B_PD).every((m) => gunnerOf(cap.ship, m) === null), 'the point defence is back on automatic');
  run(cw, 3);
  cw.joinCrew(ann, cap.ship);
  check(seatOf(ann) === B_PD && cap.ship.crew.join() === [ben, cyd, ann].join() && cap.ship.crew[2] === ann, 'coming back aboard they take the free seat');

  // Point defence and launchers: the gunner's own lock.
  const raider = hid(cw).spawnPirates(1, x + 900, y - 300, null, [3])[0];
  let lockedAt = -1, missiles = 0, flak = 0;
  for (let i = 0; i < 900 && missiles < 2; i++) {
    put(raider, x + 900, y - 300);
    raider.hull = raider.hullMax;
    run(cw, 1, (p) => (p === ann ? { aimX: raider.x, aimY: raider.y, aimValid: true, missile: ann.lock === raider } : null), () => {
      if (ann.lock === raider && lockedAt < 0) lockedAt = i;
      for (const b of shots()) {
        if ((b as { seen?: boolean }).seen || b.owner !== cap.ship) continue;
        (b as { seen?: boolean }).seen = true;
        if (b.missile && b.by === ann && b.target === raider) missiles++;
        else if (b.by === ann) flak++;
      }
    });
  }
  check(lockedAt > 0 && missiles >= 2 && flak === 0 && !shots().some((b) => b.missile && b.owner === cap.ship && b.by !== ann), `the gunner locks a raider and the launchers fire at that lock on their word (locked after ${lockedAt} frames, ${missiles} missiles, the flak silent without the trigger)`);
  raider.alive = false;
  run(cw, 5);

  // The owner warps: the crew ride along.
  cap.fuel = cap.fuelMax;
  cw.startWarp(cap, { label: 'A POINT', x: x + 3500, y, stop: 200, kind: 'objective' });
  check(cap.warp.phase === 1, 'the owner spools the warp drive with a full crew');
  for (let i = 0; i < 3000 && cap.warp.phase !== 0; i++) run(cw, 1, (p) => (p !== cap ? { fire: true, aimX: x, aimY: y - 500, aimValid: true } : null));
  check(cap.warp.phase === 0 && Math.hypot(cap.ship.x - x - 3500, cap.ship.y - y) < 900 && [ann, ben, cyd].every((p) => p.crewOf === cap.ship && p.ship.x === cap.ship.x && p.ship.y === cap.ship.y), 'and arrives with all three still aboard');

  // Saved as they are: each in their own ship, alongside.
  const ss = cw.sessionState();
  const sa = ss.pilots.find((q) => q.name === 'ANN')!, sb = ss.pilots.find((q) => q.name === 'BEN')!;
  const off = (q: { x: number; y: number }): number => Math.hypot(q.x - cap.ship.x, q.y - cap.ship.y);
  check(off(sa) > cap.ship.rad && off(sa) < cap.ship.rad + 400 && off(sb) > cap.ship.rad && Math.hypot(sa.x - sb.x, sa.y - sb.y) > 40, 'a session saved with a crew aboard keeps each gunner in their own ship beside her');
  {
    const lw = new World(models, stacks, { multiplayer: true });
    lw.loadSession(JSON.parse(JSON.stringify(ss)) as typeof ss);
    const ra = lw.rejoin('ANN')!;
    check(ra.crewOf === null && !ra.ship.stowed && lw.host.ship.crew.length === 0 && Math.hypot(ra.ship.x - sa.x, ra.ship.y - sa.y) < 1 && ra.cargo[0] === 3, 'loaded, the crew are back in their own ships alongside (seats are not kept)');
  }

  // Docking: her gunners launch first.
  const stn = cw.stations.find((s) => s.lawful && !s.planet)!;
  put(cap.ship, stn.x + stn.dockRange - 40, stn.y);
  run(cw, 3);
  cw.beginDock(cap, stn);
  check(cap.dockSeq.phase === 1 && cap.ship.crew.length === 0 && [ann, ben, cyd].every((p) => p.crewOf === null && !p.ship.stowed && !p.berthed) && tell(ann, 'DOCKING - YOU ARE LAUNCHED'), 'the owner docks: every gunner is launched first, in their own ship');
  const spread = [ann, ben, cyd].map((p) => p.ship);
  check(Math.hypot(spread[0].x - spread[1].x, spread[0].y - spread[1].y) > 30 && Math.hypot(spread[1].x - spread[2].x, spread[1].y - spread[2].y) > 30 && Math.hypot(spread[0].x - spread[2].x, spread[0].y - spread[2].y) > 30, 'not on top of each other');
  for (let i = 0; i < 1500 && !cap.docked; i++) run(cw, 1);
  cw.undock(cap);
  for (let i = 0; i < 600 && cap.berthed; i++) run(cw, 1);

  // Destroyed: the crew are thrown clear.
  put(cap.ship, x, y);
  [ann, ben, cyd].forEach((p, k) => beside(p, cap.ship, k % 2 ? -1 : 1, k * 40));
  run(cw, 3);
  for (const p of [ann, ben, cyd]) { p.ship.hull = p.ship.hullMax; p.ship.shield = p.ship.shieldMax; cw.joinCrew(p, cap.ship); }
  check(cap.ship.crew.length === 3, 'three aboard again');
  const wreckAt = { x: cap.ship.x, y: cap.ship.y };
  hid(cw).kill(cap.ship, null);
  check(!cap.ship.alive && cap.deadTimer > 0 && [ann, ben, cyd].every((p) => p.crewOf === null && !p.ship.stowed && p.ship.alive && cw.ships.includes(p.ship)), 'the warship is destroyed: her owner is down, her gunners are alive in their own ships');
  check([ann, ben, cyd].every((p) => p.ship.shield === 0 && p.ship.hull <= p.ship.hullMax * 0.65 + 1e-6 && p.ship.hull >= 1 && Math.hypot(p.ship.x - wreckAt.x, p.ship.y - wreckAt.y) > 60 && p.ship.speed > 100 && said(p, 'THROWN CLEAR')),
    'thrown clear of her: shields gone, hulls scorched, tumbling away');
  run(cw, 300);
  check(cap.ship.alive && [ann, ben, cyd].every((p) => p.ship.alive && p.deadTimer <= 0), 'the owner comes back as anyone does; the crew were never down');

  // The party's jump with a crew aboard.
  put(cap.ship, cw.gate.x, cw.gate.y);
  beside(ann, cap.ship);
  away(ben, cyd);
  run(cw, 5);
  cw.joinCrew(ann, cap.ship);
  run(cw, 2);
  check(ann.crewOf === cap.ship && cap.gatePrompt && !ann.gatePrompt, 'in the gate\'s ring with a gunner aboard');
  const dest = cw.gate.links[0];
  cw.startJump(cap, dest);
  run(cw, 300);
  check(cw.sectorIndex === dest && cw.jump.phase === 0 && ann.crewOf === cap.ship && ann.ship.stowed && ann.ship.x === cap.ship.x && ann.ship.y === cap.ship.y && cw.ships.includes(ann.ship), 'the host jumps and the gunner arrives aboard, in the next sector');
  check(!ben.ship.stowed && Math.hypot(ben.ship.x - cap.ship.x, ben.ship.y - cap.ship.y) > 20, 'the others come through in their own ships');

  // A guest's warship, a gunner aboard, and the owner leaves the session.
  cw.leaveCrew(ann);
  give(ben, 4);
  put(ben.ship, cap.ship.x + 1500, cap.ship.y);
  beside(ann, ben.ship);
  put(cap.ship, ben.ship.x - 60 - cap.ship.rad - ben.ship.rad, ben.ship.y);
  run(cw, 3);
  check(cap.crewPrompt === null, 'a bigger ship cannot be stowed aboard a smaller one');
  cw.joinCrew(ann, ben.ship);
  check(ann.crewOf === ben.ship && seatOf(ann) === B_PORT, 'any pilot\'s warship can be crewed, not only the host\'s');
  cw.removePilot(ben);
  check(ann.crewOf === null && !ann.ship.stowed && ann.ship.alive && cw.ships.includes(ann.ship) && !cw.ships.includes(ben.ship), 'her owner leaves the session: the gunner is launched and flies on');
  give(cyd, 4);
  beside(ann, cyd.ship);
  run(cw, 3);
  cw.joinCrew(ann, cyd.ship);
  cw.removePilot(ann);
  check(cyd.ship.crew.length === 0 && !cw.pilots.includes(ann) && !cw.ships.includes(ann.ship), 'a gunner leaves the session: their seat is free and their ship goes with them');

  // Single player: the debug wingman's warship is not one to crew.
  const sp = new World(models, stacks);
  talk(sp);
  quiet(sp);
  const wing = sp.addPilot({ auto: 'wingman', cls: 4 });
  put(sp.host.ship, wing.ship.x + wing.ship.rad + sp.host.ship.rad + 30, wing.ship.y);
  wing.ship.vx = wing.ship.vy = 0;
  sp.control(sp.host, IDLE);
  sp.update(1 / 60);
  check(wing.ship.cls === 4 && sp.host.crewPrompt === null, 'single player: the wingman\'s frigate offers no crew prompt');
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
