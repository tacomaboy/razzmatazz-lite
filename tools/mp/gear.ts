/**
 * Boarding on foot, headless: stamina (it runs out, and a winded boarder walks until it is back),
 * personal gear (guns, armour, the battery behind life support and energy guns), the capture rule
 * (the bridge AND every one of her crew), and the weapons shop's sums.
 *
 *   npm run test:gear
 */
import { Boarding, FOOT_REST, type Avatar, type FootCommand } from '../../src/game/boarding';
import { TILE } from '../../src/game/boardingDeck';
import { ARMORS, BATTS, CELL_PICKUP, GUNS, SUIT_DRAW, cleanGear, defaultGear, isDefault, rechargeGear, sellsArms, shopGear, type Gear } from '../../src/game/gear';
import { buildModels } from '../../src/game/models';
import { C_FRIGATE, R_HELIOS } from '../../src/game/races';
import { ROLE_PIRATE, World } from '../../src/game/world';
import { Camera } from '../../src/render/camera';
import { FrameBuffer } from '../../src/render/framebuffer';
import { StackRenderer } from '../../src/render/stack';
import { spots } from './boardbot';

let failures = 0;
const check = (ok: boolean, msg: string): void => { if (!ok) { failures++; console.error(`FAIL: ${msg}`); } else console.log(`  ok  ${msg}`); };

const SETUP = { race: 2, cls: 6, label: 'TEST', seed: 4242, down: [], damage: 0 };
// The test's own view of the deck's insides.
type In = {
  me: Avatar; crew: { state: number; hp: number; type: number; x: number; y: number }[]; avatars: Avatar[];
  hitCrew(c: unknown, dmg: number, by: Avatar | null): void; hitPlayer(av: Avatar, dmg: number): void; hackDone(av: Avatar, door: number): void;
  footSpeed(av: Avatar): number; pickups: { kind: number; value: number; x: number; y: number; taken: boolean }[];
  addPickup(kind: number, value: number, x: number, y: number): void; blife: Float32Array; bgun: Int8Array;
  lastError: number; captured: boolean; bridgeHeld: boolean;
  deck: { W: number; H: number }; promptKind: number;
  solidInset(cell: number): number; findUse(): void;
};
const inside = (b: Boarding): In => b as unknown as In;
const solo = (gear?: Gear): Boarding => new Boarding({ ...SETUP, gear });
/** Her crew, all down (so nothing shoots back while a test walks the deck). */
const calm = (b: Boarding): void => { for (const c of inside(b).crew) c.state = 4; };
const walk = (iy: number, sprint: boolean): FootCommand => ({ ...FOOT_REST, ix: 0, iy, sprint });

// ---- stamina ----------------------------------------------------------------------------------------
console.log('Stamina aboard:');
{
  const b = solo(), i = inside(b), me = i.me;
  calm(b);
  // Sprint back and forth (a wall stops a walk, not the sprint), with SHIFT held all the way.
  let flips = 0, last = false, emptyAt = -1, freshAt = -1, min = 1;
  for (let f = 0; f < 60 * 12; f++) {
    b.frame(1 / 60, walk(Math.floor(f / 40) % 2 ? 1 : -1, true));
    if (me.sprinting !== last) flips++;
    last = me.sprinting;
    min = Math.min(min, me.stamina);
    if (emptyAt < 0 && me.stamina <= 0) emptyAt = f;
    if (emptyAt >= 0 && f > emptyAt && freshAt < 0 && me.sprinting) freshAt = f;
  }
  check(emptyAt > 60 * 2.5 && emptyAt < 60 * 4.5, `held down, a sprint runs out (after ${(emptyAt / 60).toFixed(1)} s)`);
  check(min === 0 && freshAt > 0 && (freshAt - emptyAt) / 60 > 1.4, `then the boarder is winded and walks: no sprint until breath is back (${((freshAt - emptyAt) / 60).toFixed(1)} s later)`);
  // Before the fix sprint went on and off every frame at the bottom of the bar: hundreds of flips.
  // Now it is a few honest runs and rests (about five seconds each).
  check(flips <= 10, `sprint does not flicker on and off at empty (${flips} changes in 12 s of SHIFT held)`);
  // Standing still (or at a console) it all comes back.
  for (let f = 0; f < 60 * 6; f++) b.frame(1 / 60, FOOT_REST);
  check(me.stamina === 1 && !me.winded, 'standing, it all comes back within six seconds');
  const sp = i.footSpeed(me);
  b.frame(1 / 60, walk(1, true));
  check(me.sprinting && Math.abs(i.footSpeed(me) / sp - 1.5) < 0.01, 'and a sprint is half as fast again as a walk');
}

// A guest sprinting until winded: the mirror's walk is the host's (the replay used to go at a
// speed judged after the frame, and parted from the host's at the bottom of the bar).
{
  const host = new Boarding({ ...SETUP, party: 2 }, { shared: true });
  calm(host);
  host.join(7, 'GUEST', 0x40c0ff, false);
  const m = new Boarding(host.stateWire().setup, { mirror: true });
  m.mirrorState(JSON.parse(JSON.stringify(host.stateWire())), 7);
  const mi = inside(m), hi = inside(host);
  calm(m);
  let worst = 0, ms = 0, tick = 0, staminaGap = 0, sprinted = 0, winded = false;
  for (let f = 0; f < 60 * 10; f++) {
    ms += 1000 / 60;
    m.mirrorNow(ms);
    m.frame(1 / 60, walk(Math.floor(f / 45) % 2 ? 1 : -1, true));
    const c = m.takeControls();
    if (c) {
      const fl = c[3];
      host.control(7, { ix: c[1] / 100, iy: c[2] / 100, sprint: (fl & 1) !== 0, fire: (fl & 2) !== 0, aim: (fl & 4) !== 0, aimX: c[4] / 10, aimY: c[5] / 10, busy: (fl & 8) !== 0 }, c[0]);
    }
    host.step(1 / 60);
    if (f % 3 === 2) m.mirrorSnap(JSON.parse(JSON.stringify(host.snapWire(7, host.takeShots(), ++tick))), ms);
    const hav = host.avatar(7)!;
    if (f > 30) { worst = Math.max(worst, mi.lastError); staminaGap = Math.max(staminaGap, Math.abs(hav.stamina - mi.me.stamina)); }
    if (mi.me.sprinting) sprinted++;
    winded ||= hav.winded && mi.me.winded;
  }
  check(sprinted > 100 && winded, 'a guest sprints until winded, on the host and on their own screen alike');
  check(worst < 1, `and the host's word on where they are agrees with the guest's own walk (worst gap ${worst.toFixed(2)})`);
  check(staminaGap < 0.13, `the stamina bar on the guest's screen is the host's (worst gap ${staminaGap.toFixed(2)})`);
  void hi;
}

// ---- gear -------------------------------------------------------------------------------------------
console.log('Personal gear:');
{
  const plain = solo(), heavy = solo({ ...defaultGear(), armor: 3, armors: 0b1001 });
  const p = inside(plain), h = inside(heavy);
  p.hitPlayer(p.me, 40);
  h.hitPlayer(h.me, 40);
  const lostP = 160 - p.me.hp - p.me.suit, lostH = 160 - h.me.hp - h.me.suit;
  check(Math.abs(lostP - 40) < 0.01 && Math.abs(lostH - 40 * ARMORS[3].take) < 0.01, `heavy armour takes ${Math.round((1 - ARMORS[3].take) * 100)}% off a hit (${lostH} of 40)`);
  check(h.footSpeed(h.me) < p.footSpeed(p.me) * 0.9, 'and slows the boarder a little');
}
{
  // Each gun fires as it says: the shotgun six slugs that do not reach far, the arc rifle on the battery.
  const b = solo({ ...defaultGear(), gun: 2, guns: 0b0101 }), i = inside(b);
  calm(b);
  b.frame(1 / 60, { ...FOOT_REST, fire: true });
  const live = (): number => i.blife.reduce((n, l) => n + (l > 0 ? 1 : 0), 0);
  check(live() === GUNS[2].pellets && [...i.bgun].filter((g) => g === 2).length >= GUNS[2].pellets, 'the shotgun fires a fan of six slugs');
  for (let f = 0; f < 30; f++) b.frame(1 / 60, FOOT_REST);
  check(live() === 0, 'which are spent within half a second (close in only)');

  const a = solo({ ...defaultGear(), gun: 3, guns: 0b1001 }), ai = inside(a);
  calm(a);
  const c0 = ai.me.charge;
  a.frame(1 / 60, { ...FOOT_REST, fire: true });
  check(c0 - ai.me.charge === GUNS[3].draw, `an arc rifle shot draws ${GUNS[3].draw} charge`);
  ai.me.charge = 3;
  for (let f = 0; f < 40; f++) a.frame(1 / 60, FOOT_REST);
  const before = ai.blife.reduce((n, l) => n + (l > 0 ? 1 : 0), 0);
  a.frame(1 / 60, { ...FOOT_REST, fire: true });
  check(ai.blife.reduce((n, l) => n + (l > 0 ? 1 : 0), 0) === before && ai.me.charge === 3, 'with the battery flat it only clicks');
  const pz = solo(), pi = inside(pz);
  calm(pz);
  pi.me.charge = 0;
  pz.frame(1 / 60, { ...FOOT_REST, fire: true });
  check(pi.blife.some((l) => l > 0), 'the pistol needs no power');
}
{
  // Life support: the suit layer rebuilds from the battery, and not at all with it flat.
  const b = solo(), i = inside(b), me = i.me;
  calm(b);
  i.hitPlayer(me, 50);
  const suit0 = me.suit, c0 = me.charge;
  for (let f = 0; f < 60 * 9; f++) b.frame(1 / 60, FOOT_REST);
  check(me.suit === 60 && Math.abs(c0 - me.charge - (60 - suit0) * SUIT_DRAW) < 0.01, `the suit rebuilds from the battery (${(c0 - me.charge).toFixed(0)} charge for ${60 - suit0} points)`);
  me.charge = 0;
  i.hitPlayer(me, 30);
  const s1 = me.suit;
  for (let f = 0; f < 60 * 9; f++) b.frame(1 / 60, FOOT_REST);
  check(me.suit === s1, 'with the battery flat, it stays down');
  // A battery cell found aboard: picked up by whoever needs it (the suit full, so none of it goes straight back out).
  me.suit = 60;
  i.addPickup(2, CELL_PICKUP, me.x, me.y);
  for (let f = 0; f < 30; f++) b.frame(1 / 60, FOOT_REST);
  check(me.charge === CELL_PICKUP, `a battery cell found aboard gives ${CELL_PICKUP} charge`);
}
{
  // Everyone aboard sees what each carries; the charge comes home spent.
  const host = new Boarding({ ...SETUP, party: 2 }, { shared: true });
  host.join(3, 'ANN', 0xff4040, false, { ...defaultGear(), gun: 3, guns: 0b1001, armor: 2, armors: 0b101, batt: 1, charge: 150 });
  host.join(4, 'BOB', 0x40ff40, false);
  const m = new Boarding(host.stateWire().setup, { mirror: true });
  m.mirrorState(JSON.parse(JSON.stringify(host.stateWire())), 4);
  const ann = m.avatar(3)!;
  check(ann.gun === 3 && ann.armor === 2 && host.avatar(3)!.cap === BATTS[1].cap && host.avatar(3)!.charge === 150, "a guest's mirror has the other boarder's arc rifle and plate; the host has their battery");
}

// ---- the capture rule -------------------------------------------------------------------------------
console.log('Taking her:');
{
  const b = solo(), i = inside(b), me = i.me;
  const live = i.crew.length;
  i.hackDone(me, -1);
  check(i.bridgeHeld && !b.result.captured && b.holdout() > 0, `the bridge console hacked with her crew still fighting: not yet hers (${b.holdout()} of ${live} still fight)`);
  check(b.holdout() <= live, 'the hurt among them may give up; the rest fight on');
  // Down they go, one by one: the last one is the capture.
  const fighting = i.crew.filter((c) => c.state !== 4 && c.state !== 3);
  for (const c of fighting.slice(0, -1)) i.hitCrew(c, 9999, me);
  b.frame(1 / 60, FOOT_REST);
  check(!b.result.captured && b.holdout() === 1, 'one left standing: still not hers');
  i.hitCrew(fighting[fighting.length - 1], 9999, me);
  b.frame(1 / 60, FOOT_REST);
  check(b.result.captured && i.crew.every((c) => c.state === 3 || c.state === 4), 'the last falls: she strikes her colours');
}
{
  // The other way round: her crew all down first, then the console takes her at once.
  const b = solo(), i = inside(b);
  for (const c of i.crew) i.hitCrew(c, 9999, i.me);
  i.hackDone(i.me, -1);
  check(b.result.captured, 'crew all down first: hacking the console takes her there and then');
}
{
  // Once the bridge is held, a crewman shot near to death surrenders rather than die.
  const b = solo(), i = inside(b);
  i.hackDone(i.me, -1);
  const c = i.crew.find((q) => q.state !== 3 && q.state !== 4)!;
  i.hitCrew(c, c.hp - 2, i.me);
  check(c.state === 3, 'with the bridge lost, a crewman shot near to death throws down his arms');
}

{
  class NodeImageData {
    data: Uint8ClampedArray;
    constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); }
  }
  (globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
  const w = new World(buildModels(), new StackRenderer(new FrameBuffer(), new Camera()));
  const p = w.local, old = p.ship, sale = p.hullSale(), credits = p.credits;
  const s = w.makeShip(R_HELIOS, C_FRIGATE, ROLE_PIRATE);
  w.ships.push(s);
  const b = solo(), i = inside(b);
  p.docked = null;
  p.dockSeq.phase = 0;
  p.boardSeq.phase = 3;
  p.boardSeq.ship = s;
  p.boarding = b;
  for (const c of i.crew) i.hitCrew(c, 9999, i.me);
  i.hackDone(i.me, -1);
  b.result.loot = 0;
  check(w.canTakeCommandAboard(p, s), 'the prize offers her helm while the pilot is still aboard');
  const { hatch, console: bridge } = spots(b);
  b.commandOffered = true;
  i.me.x = hatch.x; i.me.y = hatch.y;
  b.frame(1 / 60, FOOT_REST);
  check(i.promptKind === 1, 'at the hatch the airlock keeps the use key after capture');
  // Find an empty spot to exercise the banner away from the bridge console.
  b.commandOffered = false;
  for (let cell = 0; cell < i.deck.W * i.deck.H; cell++) {
    if (i.solidInset(cell) >= 0) continue;
    i.me.x = (cell % i.deck.W + 0.5) * TILE;
    i.me.y = (Math.floor(cell / i.deck.W) + 0.5) * TILE;
    i.findUse();
    if (i.promptKind === 0 && Math.hypot(i.me.x - bridge.x, i.me.y - bridge.y) > TILE * 2) break;
  }
  check(i.promptKind === 0, 'the boarder stands away from other uses');
  b.commandOffered = true;
  b.frame(1 / 60, { ...FOOT_REST, use: true });
  check(b.commandRequested && p.ship === old && p.boarding === b, 'using the capture choice asks for confirmation while staying aboard');
  w.takeCommand(p, s);
  w.takeCommand(p, s, false);
  check(p.ship === old && p.boarding === b && p.credits === credits, 'leaving the choice unconfirmed keeps the old ship and the deck');
  w.takeCommand(p, s, true);
  const prize = Math.round((s.def.price * 0.2) / 10) * 10;
  check(p.ship.cls === s.cls && p.boarding === null && p.boardSeq.phase === 0, 'confirmation puts the boarder straight at the helm');
  check(!w.ships.includes(old) && !w.ships.includes(s) && p.credits === credits + prize + sale, 'the old hull is sold at trade-in and the pilot also gets her prize money');
}

// ---- the shop ---------------------------------------------------------------------------------------
console.log('The weapons shop:');
{
  const p = { credits: 2000, gear: defaultGear() };
  check(isDefault(p.gear) && isDefault(cleanGear(undefined)), 'a pilot starts (and an old save loads) with the pistol, no armour and a charged standard cell');
  let r = shopGear(p, 0, 1, false);
  check(!r.ok && p.credits === 2000, 'no weapons shop here: nothing to buy');
  r = shopGear(p, 0, 1);
  check(r.ok && p.gear.gun === 1 && p.credits === 2000 - GUNS[1].price, `a carbine for ${GUNS[1].price} CR, equipped`);
  r = shopGear(p, 0, 0, false);
  check(r.ok && p.gear.gun === 0 && p.credits === 2000 - GUNS[1].price, 'back to the pistol (owned: free, anywhere)');
  r = shopGear(p, 0, 3);
  check(!r.ok && r.text.startsWith('NEED'), 'the arc rifle is beyond the purse');
  p.credits = 10000;
  r = shopGear(p, 2, 2);
  check(r.ok && p.gear.batt === 2 && p.gear.charge === BATTS[2].cap, 'a military cell comes fully charged');
  check(!shopGear(p, 2, 1).ok, 'and a smaller cell is no trade');
  p.gear.charge = 100;
  const c0 = p.credits;
  r = rechargeGear(p);
  check(r.ok && p.gear.charge === BATTS[2].cap && c0 - p.credits === BATTS[2].cap - 100, `a recharge costs a credit a unit (${c0 - p.credits} CR)`);
  check(!isDefault(p.gear) && JSON.stringify(cleanGear(JSON.parse(JSON.stringify(p.gear)))) === JSON.stringify(p.gear), 'and the gear is kept through a save as it is');
  check(cleanGear({ gun: 3, guns: 1, armor: 9, batt: 7, charge: 1e9 }).gun === 0 && cleanGear({ batt: 7, charge: 1e9 }).charge === BATTS[2].cap, 'gear from a bad save is held to what exists and is owned');
  check(sellsArms({ def: { type: 1 } }) && sellsArms({ def: { type: 3 } }) && !sellsArms({ def: { type: 0 } }) && !sellsArms({ planet: {}, def: { type: 1 } }), 'weapons shops at military outposts and shipyards');
}

if (failures) {
  console.error(`${failures} FAILED`);
  process.exit(1);
}
console.log('OK: stamina, personal gear, batteries and the capture rule hold.');
