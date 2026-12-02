/**
 * The rare giants (src/game/titans.ts): a titan turns up only now and then, is announced and charted,
 * is far bigger than her class without a new model, fights with escorts and a wing, pays a big bounty
 * and has the largest deck; massive derelicts lie where they always lie, board to the largest deck and
 * keep their found and looted state in the save; and a pilot's carrier or dreadnought launches a
 * fighter wing on command, with a recharge, alone and from a guest in a session.
 *
 *   npm run test:titans
 */
import { D_ACE, D_EASY, D_HARD, D_NORMAL } from '../../src/game/difficulty';
import { readdirSync, readFileSync } from 'node:fs';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { ROLE_PIRATE, World, type Controls, type Pilot, type Ship, type WorldTap } from '../../src/game/world';
import { CLASSES, C_CARRIER, C_DREADNOUGHT, C_FIGHTER, modelId } from '../../src/game/races';
import { LAYOUTS } from '../../src/game/weapons';
import { Boarding, type BoardingSetup } from '../../src/game/boarding';
import { MASSIVE_KEY, MASSIVE_LOOT, MASSIVE_WRECKS, TITAN, WING, wingSize } from '../../src/game/titans';
import { MemoryNet } from '../../src/net/memory';
import { GuestSession, HostSession } from '../../src/net/session';
import { BEAT_MS } from '../../src/net/protocol';
import { TOUCH_KEYS, TouchPad } from '../../src/core/touch';

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));

let failures = 0;
const check = (ok: boolean, msg: string): void => { if (!ok) { failures++; console.error(`FAIL: ${msg}`); } else console.log(`  ok  ${msg}`); };

const fb = new FrameBuffer();
fb.resize(320, 180);
const models = buildModels();
const stacks = new StackRenderer(fb, new Camera());
type Hidden = {
  damage(s: Ship, dmg: number, x: number, y: number, z: number, attacker: Ship | null, pen?: number): void;
  setPilotShip(pilot: Pilot, race: number, cls: number): void;
  boardingSetup(s: Ship): BoardingSetup;
  titanJumps: number;
  wreckLoot: Map<string, number>;
  raidTimer: number; distressTimer: number; trafficTimer: number;
};
const hid = (w: World): Hidden => w as unknown as Hidden;
const IDLE: Controls = { steer: 0, thrust: 0, boost: false, fire: false, missile: false, aimX: 0, aimY: 0, aimValid: false };

function quiet(w: World): void {
  hid(w).raidTimer = 1e9;
  hid(w).distressTimer = 1e9;
  hid(w).trafficTimer = 1e9;
  for (const s of w.ships) if (!s.pilot) s.alive = false;
  for (const st of w.stations) st.patrolTimer = 1e9;
}
function put(s: Ship, x: number, y: number, heading = 0): void {
  s.x = x; s.y = y; s.heading = heading; s.vx = s.vy = 0; s.angVel = 0;
  s.inst.x = x; s.inst.y = y; s.inst.yaw = heading;
}
const deckOf = (b: Boarding): { W: number; H: number; rooms: unknown[] } => (b as unknown as { deck: { W: number; H: number; rooms: unknown[] } }).deck;
const lockersOf = (b: Boarding): { credits: number }[] => (b as unknown as { lockers: { credits: number }[] }).lockers;

const told: { p: Pilot; text: string }[] = [];
const tap: WorldTap = { told: (p, text) => { told.push({ p, text }); }, chatted: () => {}, heard: () => {}, killed: () => {}, effect: () => {} };
const said = (p: Pilot, text: string): boolean => told.some((m) => m.p === p && m.text.includes(text));

// ---- titans: rare, announced, charted ----------------------------------------------------------------

console.log('Titans:');
{
  const w = new World(models, stacks);
  w.npcSpecials = false;
  w.tap = tap;
  const me = w.host;
  // The first few jumps of a game never hold one.
  let early = 0;
  for (let k = 0; k < TITAN.gap - 1; k++) { w.loadSector(1 + (k % 4), true); if (w.titanHere()) early++; }
  check(early === 0, `no titan in the first ${TITAN.gap - 1} jumps`);
  // Over many visits: now and then, never two close together.
  let n = 0, close = 0, last = -99, announced = 0, odd = 0;
  const VISITS = 1200;
  for (let k = 0; k < VISITS; k++) {
    told.length = 0;
    w.loadSector(k % 5, true);
    const t = w.titanHere();
    if (!t) continue;
    n++;
    if (k - last < TITAN.gap) close++;
    last = k;
    if (said(me, 'TITAN SIGHTED') && said(me, 'MARKED ON THE MAP')) announced++;
    if (!(t.length > CLASSES[t.cls].length * 1.6 && (t.cls === C_DREADNOUGHT || t.cls === C_CARRIER))) odd++;
  }
  const rate = n / VISITS;
  check(rate > 0.015 && rate < 0.12, `a titan holds a sector on ${(rate * 100).toFixed(1)}% of visits (rare, but she turns up)`);
  check(close === 0, 'never two within a few jumps of each other');
  check(announced === n && n > 0, 'the comms announce every one (TITAN SIGHTED, MARKED ON THE MAP)');
  check(odd === 0, 'every one is a dreadnought or carrier hull drawn far larger than her class');

  // One up close: a pirate titan in the deep lanes.
  w.loadSector(4, false);
  quiet(w);
  told.length = 0;
  const t = w.spawnTitan(false, C_DREADNOUGHT);
  check(w.titanHere() === t && t.titan && t.role === ROLE_PIRATE, 'spawnTitan: a pirate titan, the one the map charts (titanHere)');
  check(t.inst.model.name.startsWith(modelId(t.race, C_DREADNOUGHT)) && Math.abs(t.length / CLASSES[C_DREADNOUGHT].length - TITAN.grow[C_DREADNOUGHT]) < 1e-6,
    `the dreadnought's own model, drawn ${TITAN.grow[C_DREADNOUGHT]}x (${Math.round(t.length)} units long)`);
  check(t.mounts.length > (LAYOUTS[C_DREADNOUGHT]?.length ?? 0) + 8 && t.hullMax > CLASSES[C_DREADNOUGHT].hull * 2 && t.shieldMax > CLASSES[C_DREADNOUGHT].shield * 2,
    `${t.mounts.length} guns, ${t.hullMax} hull, ${t.shieldMax} shields`);
  const escorts = w.ships.filter((s) => s.alive && s.mother === t && s.cls !== C_FIGHTER);
  check(escorts.length >= 2 && t.route !== null && t.route.length === TITAN.waypoints * 2, `${escorts.length} escorts and a ${TITAN.waypoints}-point patrol loop`);
  check(/TITAN [A-Z ]+$/.test(t.label) && said(me, `TITAN SIGHTED: THE ${t.label.split('TITAN ')[1]}`), `named and announced: ${t.label}`);
  // She keeps to her loop, slowly.
  const x0 = t.x, y0 = t.y;
  for (let i = 0; i < 600; i++) w.update(1 / 30);
  const moved = Math.hypot(t.x - x0, t.y - y0);
  check(moved > 20 && moved < 500, `she patrols slowly (${Math.round(moved)} units in 20 s)`);
  // A pilot near her: her wing comes out.
  put(me.ship, t.x + t.half + 1400, t.y);
  me.ship.hull = me.ship.hullMax = 1e7;
  for (let i = 0; i < 30 * 15; i++) { w.control(me, IDLE); w.update(1 / 30); me.ship.hull = me.ship.hullMax; }
  const wing = w.ships.filter((s) => s.alive && s.mother === t && s.cls === C_FIGHTER).length;
  check(wing >= 2 && wing <= TITAN.wing, `her fighter wing launches at a hostile in reach (${wing} out, at most ${TITAN.wing})`);
  // Shields down: she can be boarded, to the largest deck there is.
  t.shield = 0;
  check(w.boardable(me, t), 'with her shields down she can be boarded');
  const setup = hid(w).boardingSetup(t);
  const titanDeck = deckOf(new Boarding(setup)), dreadDeck = deckOf(new Boarding({ ...setup, massive: undefined }));
  check(setup.massive === true && titanDeck.W * titanDeck.H > dreadDeck.W * dreadDeck.H * 1.15 && titanDeck.rooms.length > dreadDeck.rooms.length,
    `a titan's deck (${titanDeck.W}x${titanDeck.H}, ${titanDeck.rooms.length} rooms) is larger than a dreadnought's (${dreadDeck.W}x${dreadDeck.H}, ${dreadDeck.rooms.length})`);
  // Shot down: a big bounty.
  const before = me.credits;
  t.shield = 0;
  hid(w).damage(t, (t.hull + 10) / w.diff.armour, t.x, t.y, 0, me.ship);
  // (A capital shot to zero burns for a few seconds first: World.shotDown.)
  check(t.alive && t.overloadT > 3, 'a titan shot to zero burns first, as every capital does');
  for (let i = 0; i < 30 * 8 && t.alive; i++) { w.control(me, IDLE); w.update(1 / 30); me.ship.hull = me.ship.hullMax; }
  check(!t.alive && me.credits - before >= TITAN.bounty && !w.titanHere(), `she pays a big bounty (+${me.credits - before} CR) and leaves the chart`);
}

// ---- massive derelicts: where they always are, a deck to match, kept in the save ---------------------------

console.log('Massive derelicts:');
{
  const w = new World(models, stacks);
  w.npcSpecials = false;
  w.tap = tap;
  const me = w.host;
  const mw = MASSIVE_WRECKS[0];
  w.loadSector(mw.sector, false);
  quiet(w);
  const key = `${mw.sector}:${MASSIVE_KEY}`;
  const big = w.wrecks.find((s) => s.massive);
  check(!!big && big.wreckKey === key && big.label === `WRECK OF THE ${mw.name}` && big.cls === mw.cls, `sector ${mw.sector} holds the ${mw.name} (key ${key})`);
  if (!big) throw new Error('no massive derelict');
  const others = w.wrecks.filter((s) => !s.massive);
  check(others.every((s) => s.length < big.length) && big.length >= CLASSES[C_CARRIER].length, `she dwarfs the other wrecks (${Math.round(big.length)} units)`);
  check(Math.hypot(big.x - w.gate.x, big.y - w.gate.y) > 4000 && !w.wreckKnown(big), 'far out from the gate, and not on the chart until found');
  const x = big.x, y = big.y;
  w.loadSector(0, false);
  w.loadSector(mw.sector, false);
  const again = w.wrecks.find((s) => s.massive)!;
  check(again.x === x && again.y === y, 'and in the same place every visit');
  const sectorsWith = [0, 1, 2, 3, 4].filter((i) => { w.loadSector(i, false); return w.wrecks.some((s) => s.massive); });
  check(sectorsWith.length === MASSIVE_WRECKS.length && sectorsWith.length <= 3, `only a few sectors have one (${sectorsWith.join(', ')})`);
  // Found: fly near her.
  w.loadSector(mw.sector, false);
  quiet(w);
  let wk = w.wrecks.find((s) => s.massive)!;
  told.length = 0;
  put(me.ship, wk.x + wk.half + 900, wk.y);
  for (let i = 0; i < 10; i++) w.update(1 / 30);
  check(w.wreckKnown(wk) && said(me, 'MASSIVE DERELICT ON SENSORS'), 'sensors find her when a pilot comes near');
  check(w.boardable(me, wk), 'she can be boarded');
  // Her deck: the largest, with richer lockers than an ordinary wreck's.
  const setup = hid(w).boardingSetup(wk);
  const b = new Boarding(setup), plain = new Boarding({ ...setup, massive: undefined });
  const d = deckOf(b), dp = deckOf(plain);
  const avg = (bb: Boarding): number => { const ls = lockersOf(bb).filter((l) => l.credits > 0); return ls.reduce((s, l) => s + l.credits, 0) / Math.max(1, ls.length); };
  check(setup.massive === true && setup.derelict === true && d.W * d.H > dp.W * dp.H, `a deck to match (${d.W}x${d.H}, ${d.rooms.length} rooms)`);
  check(avg(b) > avg(plain) * (MASSIVE_LOOT * 0.7), `and large salvage (lockers average ${Math.round(avg(b))} CR against ${Math.round(avg(plain))})`);
  // Looted, and kept in the save.
  hid(w).wreckLoot.set(key, 0.5);
  const save = w.saveState();
  check(save.wreckFound.includes(key) && save.wreckLoot.some(([k, v]) => k === key && v === 0.5), 'the save keeps her found, and how far stripped');
  const w2 = new World(models, stacks);
  w2.loadState(JSON.parse(JSON.stringify(save)));
  w2.loadSector(mw.sector, false);
  wk = w2.wrecks.find((s) => s.massive)!;
  check(w2.wreckKnown(wk) && Math.abs(w2.wreckLeft(wk) - 0.5) < 1e-6 && hid(w2).boardingSetup(wk).stripped === 0.5, 'and loading it brings that back: charted, half stripped');
}

// ---- a pilot's fighter wing ----------------------------------------------------------------------------

console.log('The fighter wing:');
{
  const w = new World(models, stacks);
  w.npcSpecials = false;
  w.tap = tap;
  const me = w.host;
  w.loadSector(0, false);
  quiet(w);
  const wingOf = (s: Ship): Ship[] => w.ships.filter((o) => o.alive && o.wing && o.mother === s);
  told.length = 0;
  check(!w.launchWing(me) && said(me, 'NO LAUNCH BAY'), 'a fighter has no launch bay');
  hid(w).setPilotShip(me, 2, C_CARRIER);
  const c = me.ship;
  put(c, 8000, 4000);
  check(w.launchWing(me) && wingOf(c).length === WING.carrier && c.wingCd === WING.cd, `a carrier launches ${WING.carrier} fighters, and the bay recharges (${WING.cd} s)`);
  told.length = 0;
  check(!w.launchWing(me) && said(me, 'RECHARGING') && wingOf(c).length === WING.carrier, 'a second press while it recharges does nothing but say so');
  // They fight for her: what she has selected.
  const foe = w.makeShip(2, C_FIGHTER, ROLE_PIRATE);
  w.ships.push(foe);
  put(foe, c.x + 900, c.y + 300);
  foe.hull = foe.hullMax = 1e6;
  me.selected = foe;
  for (let i = 0; i < 60; i++) { w.control(me, IDLE); w.update(1 / 30); }
  check(wingOf(c).filter((f) => f.target === foe).length >= WING.carrier - 1, 'they go for the ship she has selected');
  // Time up: they are gone; the bay comes back.
  for (let i = 0; i < 30 * (WING.dur + 1); i++) { w.control(me, IDLE); w.update(1 / 30); foe.hull = foe.hullMax; }
  check(wingOf(c).length === 0, `after ${WING.dur} s they are gone`);
  for (let i = 0; i < 30 * (WING.cd - WING.dur); i++) { w.control(me, IDLE); w.update(1 / 30); }
  check(c.wingCd === 0 && w.wingBlock(me) === '', 'and the bay is ready again once it has recharged');
  hid(w).setPilotShip(me, 2, C_DREADNOUGHT);
  put(me.ship, 8000, 4000);
  check(w.launchWing(me) && wingOf(me.ship).length === WING.dreadnought && WING.dreadnought < WING.carrier && wingSize(C_DREADNOUGHT) === WING.dreadnought,
    `a dreadnought launches a smaller wing (${WING.dreadnought})`);
  // Shooting one's own wing is no way to farm bounties.
  const credits = me.credits, f = wingOf(me.ship)[0];
  hid(w).damage(f, 1e6, f.x, f.y, 0, me.ship);
  check(me.credits === credits, 'and no bounty is paid for one of them');
  // By touch: a WING button beside SPECIAL on these hulls only, standing for L, with the recharge on it.
  const pad = new TouchPad();
  pad.layout(400, 200, { lefty: false, chat: false, context: '', contextY: 0, wing: 'WING' });
  const wb = pad.buttons.find((b) => b.id === 'wing'), sp = pad.buttons.find((b) => b.id === 'special');
  check(!!wb && !!sp && TOUCH_KEYS.wing === 'KeyL' && !pad.buttons.some((b) => b !== wb && b.id !== 'wing' && Math.abs(b.x - wb.x) < b.w && Math.abs(b.y - wb.y) < b.h),
    'by touch, a WING button (L) clear of the others');
  pad.layout(400, 200, { lefty: false, chat: false, context: '', contextY: 0, wing: '42' });
  const wb2 = pad.buttons.find((b) => b.id === 'wing');
  pad.layout(400, 200, { lefty: false, chat: false, context: '', contextY: 0, wing: '' });
  check(wb2?.label === '42' && !pad.buttons.some((b) => b.id === 'wing'), 'showing the recharge, and gone on a hull with no bay');
}

// ---- in a session: a guest's L goes through the host, and the guest sees it -------------------------------------

console.log('In a session:');
{
  const DT = 1 / 60;
  let T = 0;
  const net = new MemoryNet({ latency: 40, jitter: 10, loss: 0.03 });
  const hostNow = (): number => T + 5000.25, EPOCH = 1234.5;
  const hw = new World(models, stacks, { multiplayer: true });
  hw.npcSpecials = false;
  hw.beatClock = () => (hostNow() - EPOCH) / BEAT_MS;
  // (The host's game is at HARD: the session is at HARD for everyone in it.)
  hw.difficulty = D_HARD;
  const session = new HostSession(hw, net.host('TITAN'), { now: hostNow, epoch: () => EPOCH, hulls: [{ race: 2, cls: C_FIGHTER }] });
  const gw = new World(models, stacks, { mirror: true });
  const gs = new GuestSession(gw, net.join(), { name: 'ADA', hull: 0, now: () => T + 777.5 });
  const step = (seconds: number): void => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      for (let k = 0; k < 4; k++) { T += (DT * 1000) / 4; net.pump(T); }
      hw.beginFrame();
      session.before();
      hw.control(hw.host, IDLE);
      hw.update(DT);
      session.after(DT);
      gw.beginFrame();
      gs.before();
      gs.control(IDLE, DT);
      gw.update(DT);
    }
  };
  quiet(hw);
  step(1.5);
  session.launch();
  step(1);
  check(gw.difficulty === D_HARD, "a guest joining is told the host's difficulty (HARD)");
  hw.difficulty = D_EASY;
  step(0.5);
  check(gw.difficulty === D_EASY, 'and when the host changes it in OPTIONS, the guest sees the change');
  gw.difficulty = D_ACE;
  hw.difficulty = D_NORMAL;
  step(0.5);
  check(gw.difficulty === D_NORMAL && hw.difficulty === D_NORMAL, "the host's rules: what a guest's own world says does not reach the host, and the host's word stands");
  const ada = hw.pilots[1];
  hid(hw).setPilotShip(ada, 2, C_CARRIER);
  put(ada.ship, 8000, 4000);
  put(hw.host.ship, 8000, 3000);
  step(1.5);
  const mine = gw.local.ship;
  check(mine.cls === C_CARRIER, 'a guest flies a carrier');
  gw.launchWing(gw.local);
  step(1);
  const hostWing = hw.ships.filter((o) => o.alive && o.wing && o.mother === ada.ship);
  const seen = gw.ships.filter((o) => o.alive && o.wing && o.mother === gw.local.ship);
  check(hostWing.length === WING.carrier, `the host launches the guest's wing (${hostWing.length})`);
  check(seen.length === WING.carrier && seen.every((o) => o.cls === C_FIGHTER && o.length === CLASSES[C_FIGHTER].length), 'and the guest sees them, full-sized fighters of their own wing');
  check(mine.wingCd > WING.cd - 5 && mine.wingCd <= WING.cd, `the guest's readout has the recharge (${mine.wingCd.toFixed(1)} s)`);
  gw.local.messages.length = 0;
  gw.launchWing(gw.local);
  step(1);
  check(hw.ships.filter((o) => o.alive && o.wing && o.mother === ada.ship).length === WING.carrier && gw.local.messages.some((m) => m.text.includes('RECHARGING')),
    'pressed again while it recharges: the host refuses, and says so');
  // A titan, as a guest's mirror has her.
  const t = hw.spawnTitan(false, C_CARRIER);
  put(t, ada.ship.x + 2500, ada.ship.y + 2500);
  step(1.5);
  const mt = gw.shipByRef(t.inst.id);
  check(!!mt && mt.titan && Math.abs(mt.length - t.length) < 0.5 && mt.mounts.length === t.mounts.length && gw.titanHere() === mt,
    `the guest sees the titan at her size (${mt ? Math.round(mt.length) : 0} units) with her whole battery`);
  session.close();
}

console.log(failures === 0 ? 'OK: titans, massive derelicts and fighter wings do what the design says.' : `${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
