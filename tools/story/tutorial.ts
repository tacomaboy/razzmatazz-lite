/**
 * The flight school (game/tutorial.ts, ui/arcade.ts) in a real headless World: the arcade scene
 * leading into the sim, every step's completion (and the misses, partial locks, early releases,
 * refused rolls and early dock requests that must leave it pending) in all three starter hulls,
 * nothing in the sim touching the game, the real start restored exactly, leaving at every step,
 * saves written during the sim, the training launcher, and the prompt tables.
 *
 *   npm run test:tutorial
 */
import { readdirSync, readFileSync } from 'node:fs';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { World, type Controls, type Ship } from '../../src/game/world';
import { PROMPTS, STEPS, WARSHIP_FROM, beginReal, promptMode, type PromptMode, type Tutorial } from '../../src/game/tutorial';
import { CONTACTS, BEAT } from '../../src/game/story';
import { CLASSES, C_DESTROYER, C_DREADNOUGHT, C_FIGHTER, C_FREIGHTER, C_FRIGATE, RACES, STARTER_CREDITS, starterCredits } from '../../src/game/races';
import { DIFFICULTIES, DIFFICULTY_NAMES, D_ACE, D_EASY, D_HARD, D_NORMAL, cleanDifficulty } from '../../src/game/difficulty';
import { W_MISSILE } from '../../src/game/weapons';
import { FOOT_REST, type Boarding, type FootCommand, type FootDevice } from '../../src/game/boarding';
import { deckTouch, type TouchFrame } from '../../src/core/touch';
import { PadReader, deckPad, type PadLike } from '../../src/core/gamepad';
import { T_FLOOR, TILE } from '../../src/game/boardingDeck';
import { Arcade } from '../../src/ui/arcade';
import { STARTERS, starterOf } from '../../src/ui/opening';
import { GameMenu } from '../../src/ui/gameMenu';
import { DockMenu, beginUi, hitAt } from '../../src/ui/menus';
import { drawSimHud, handleSimClick } from '../../src/ui/simHud';
import { saveWorld, type SaveData } from '../../src/game/save';
import { ArcadePlay, BEST_PRIZE, PLAY_COST, hasArcade } from '../../src/game/arcadePlay';
import type { Input } from '../../src/core/input';
import { ST_TRADING } from '../../src/game/economy';
import { SECTORS } from '../../src/world/sector';

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));

let failures = 0;
const check = (ok: boolean, msg: string): void => { if (!ok) { failures++; console.error(`FAIL: ${msg}`); } else console.log(`  ok  ${msg}`); };

const fb = new FrameBuffer();
fb.resize(320, 180);
const models = buildModels();
const stacks = new StackRenderer(fb, new Camera());
type Hidden = { damage(s: Ship, dmg: number, x: number, y: number, z: number, attacker: Ship | null): void };

const FLAGS = ['cold', 'suspicious'], LOG = ["CORWIN AND RAZZ HADN'T SPOKEN IN YEARS."];
const REST: Controls = { steer: 0, thrust: 0, boost: false, fire: false, missile: false, aimX: 0, aimY: 0, aimValid: false, special: false };
const DT = 1 / 60;
const wrapA = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Fly `sec` seconds with these controls (recomputed every frame), stopping early if `until` holds. No hull refill. */
function fly(w: World, sec: number, ctl: (w: World) => Partial<Controls>, until?: () => boolean): void {
  for (let i = 0; i < Math.round(sec / DT); i++) {
    if (until?.()) return;
    w.control(w.local, { ...REST, ...ctl(w) });
    w.update(DT);
  }
}
/** Steer for a point: full thrust once roughly facing it, easing off close in. */
function toward(w: World, x: number, y: number): Partial<Controls> {
  const p = w.local.ship, err = wrapA(Math.atan2(x - p.x, y - p.y) - p.heading), d = Math.hypot(x - p.x, y - p.y);
  return { steer: Math.abs(err) < 0.05 ? 0 : Math.sign(err), thrust: Math.abs(err) < 0.5 ? (d > 400 ? 1 : 0.5) : 0.15 };
}
const aimAt = (s: Ship | null): Partial<Controls> => (s ? { aimX: s.x, aimY: s.y, aimValid: true } : {});
const tut = (w: World): Tutorial => w.tutorial!;
const strip = (d: SaveData): Record<string, unknown> => { const { at: _at, ...rest } = d; return rest; };
/** The real start, made as main.ts makes it after the sim: a fresh world, the hull and Mara's call. */
function realWorld(st: { race: number; cls: number }): World {
  const w = new World(models, stacks);
  beginReal(w, st, FLAGS, LOG);
  return w;
}

// ---- the warship and boarding lessons: a bot flies and walks them -------------------------------
type Aboard = {
  me: { x: number; y: number; hp: number; dead: boolean };
  doors: { x: number; y: number; locked: boolean }[];
  crew: { x: number; y: number; state: number }[];
  hack: { seq: number[]; idx: number } | null;
  consoleInst: { x: number; y: number };
  deck: { hatch: number; W: number; tile: Uint8Array };
};
const inside = (b: Boarding): Aboard => b as unknown as Aboard;
/** One frame on foot, the lesson stepped and the airlock handled as main.ts does them. */
function foot(w: World, cmd: Partial<FootCommand>): void {
  const b = w.local.boarding;
  if (!b) return;
  const c = { ...FOOT_REST, ...cmd };
  b.controls = footBy;
  b.frame(DT, footBy === 'keys' ? c : b.withDevice(FOOT_REST, device(b, c)));
  tut(w).aboard(DT);
  if (b.done) w.endBoarding(w.local);
}
/**
 * How the bot's boarder is driven: by keys the command goes in as it is; by touch or by pad it becomes
 * what a player would do there (the stick, FIRE or the trigger, USE or X, the pads tapped or the d-pad)
 * and goes through the deck's own device frames, as main.ts hands them over.
 */
let footBy: PromptMode = 'keys';
const padR = new PadReader();
let padT = 0;
const noKeys = { tapKey: (): void => {}, holdKey: (): void => {} };
function device(b: Boarding, c: FootCommand): FootDevice {
  const push = c.sprint ? 1 : 0.6, walking = c.ix !== 0 || c.iy !== 0;
  if (footBy === 'touch') {
    const spots: { x: number; y: number }[] = [];
    if (c.key >= 0) {
      // (Drawn first, so the deck knows where its pads are on screen.)
      fb.beginFrame();
      b.draw(fb, stacks, 0);
      const i = b as unknown as { pads: Int16Array; padS: number };
      spots.push({ x: i.pads[c.key * 2] + i.padS / 2, y: i.pads[c.key * 2 + 1] + i.padS / 2 });
    }
    const tf: TouchFrame = {
      stick: walking ? { x: c.ix, y: -c.iy, push } : null, stickBase: null, aim: null, fire: false, held: new Set(c.fire ? ['fire' as const] : []),
      taps: c.use ? ['use'] : [], flick: null, double: false, zoom: 1, rotate: 0, select: null, spots,
    };
    return deckTouch(tf);
  }
  const pressed: number[] = [];
  if (c.fire) pressed.push(7);
  if (c.use) pressed.push(2);
  if (c.key >= 0) pressed.push([12, 15, 13, 14][c.key]);
  const pad: PadLike = { connected: true, axes: [c.ix * push, -c.iy * push, 0, 0], buttons: Array.from({ length: 17 }, (_, k) => ({ pressed: pressed.includes(k), value: pressed.includes(k) ? 1 : 0 })) };
  return deckPad(padR.poll([pad], (padT += DT), 'deck', noKeys));
}
/** Step up to (x, y), press E, and work the hack through arrow by arrow. */
function hackAt(w: World, x: number, y: number): void {
  const i = inside(w.local.boarding!);
  i.me.x = x + 4; i.me.y = y;
  foot(w, {});
  foot(w, { use: true });
  for (let f = 0; f < 120 && i.hack; f++) foot(w, f % 2 ? {} : { key: i.hack.seq[i.hack.idx] });
}
/** Into the airlock and E. */
function outAtHatch(w: World): void {
  const i = inside(w.local.boarding!), dk = i.deck;
  i.me.x = ((dk.hatch % dk.W) + 0.5) * TILE; i.me.y = (Math.floor(dk.hatch / dk.W) + 0.5) * TILE;
  for (let f = 0; f < 10 && w.local.boarding; f++) foot(w, f === 3 ? { use: true } : {});
}
/** Fly with the beat grid read each frame (a warship's guns fire on the beat), as main.ts does. */
function flyB(w: World, sec: number, ctl: (w: World) => Partial<Controls>, until?: () => boolean): void {
  for (let i = 0; i < Math.round(sec / DT); i++) {
    if (until?.()) return;
    w.beginFrame();
    w.control(w.local, { ...REST, ...ctl(w) });
    w.update(DT);
  }
}

/** From the warship lessons to the end card: in the sim's destroyer, then aboard the holo frigate. */
function flyWarship(w: World, st: { race: number; cls: number }, pickBy: 'middle' | 'T'): void {
  const me = w.local, p = () => me.ship, sim = tut(w);
  const step = (): string => STEPS[sim.step];
  const next = (id: string): void => flyB(w, 3, () => ({}), () => step() === id && sim.clear < 0);
  next('warship');
  check(p().cls === C_DESTROYER && p().race === st.race && sim.warship, 'warship: the cabinet swaps in a destroyer of the race picked');
  check(p().mounts.some((m) => m.weapon === W_MISSILE), 'warship: she carries a launcher');
  // Her weight: turning alone is not it; the refused roll (TOO HEAVY) as well is.
  const h0 = p().heading;
  flyB(w, 12, () => ({ steer: 1 }), () => Math.abs(wrapA(p().heading - h0)) > 1.7);
  check(step() === 'warship' && sim.clear < 0, 'warship: a turn without trying a stunt leaves it pending');
  check(!w.startManeuver(me, 'roll', 1) && me.messages.some((m) => m.text.includes('TOO HEAVY')), 'warship: the roll is refused: TOO HEAVY FOR STUNTS');
  flyB(w, 0.1, () => ({}));
  check(sim.clear >= 0, 'warship: a quarter turn and a refused roll clear it');
  next('turrets');
  // Turrets: the frigate off the beam; shots at nothing, then at her.
  const d = sim.drone!;
  check(!!d && d.cls === C_FRIGATE && d.alive && sim.objective.title.includes('0/2'), 'turrets: a holo frigate hangs off the beam');
  w.beginBoard(me, d);
  check(me.boardSeq.phase === 0, 'turrets: no boarding her yet');
  const away = { aimX: p().x - Math.sin(p().heading) * 900, aimY: p().y - Math.cos(p().heading) * 900, aimValid: true };
  flyB(w, 1.5, () => ({ fire: true, ...away }));
  check(step() === 'turrets' && sim.clear < 0, 'turrets: shots that miss leave it pending');
  const hits0 = sim.hits, dHull = d.hull, dShield = d.shield;
  let title = '';
  // On her first (the starboard battery bears), then turning toward her (into the helm gun's arc).
  flyB(w, 2, () => { title = sim.objective.title; return { fire: true, ...aimAt(d) }; }, () => sim.clear >= 0);
  check(step() === 'turrets' && sim.clear < 0 && sim.hits > hits0 && title.includes('1/2'), `turrets: one battery's hits are not enough (${title})`);
  flyB(w, 10, (w) => { title = sim.objective.title; return { ...toward(w, d.x, d.y), thrust: 0, fire: true, ...aimAt(d) }; }, () => sim.clear >= 0);
  check(sim.clear >= 0, `turrets: turned toward her, a second battery joins in on the beat (${title})`);
  check(d.hull === dHull && d.shield === dShield, 'turrets: she takes no damage yet');
  next('target');
  // Targeting: pointing at her (even locking) is not picking her.
  check(me.selected === null && me.lock === null, 'target: no target held at the start');
  flyB(w, 3, () => ({ ...aimAt(d) }));
  check(step() === 'target' && sim.clear < 0, 'target: pointing at her is not targeting');
  if (pickBy === 'T') w.cycleTarget(me);
  else w.selectAt(me, d.x, d.y);
  flyB(w, 0.1, () => ({}));
  check(me.selected === d && sim.clear >= 0, `target: ${pickBy === 'T' ? 'T' : 'the middle button'} picks her and clears it`);
  next('lock');
  // The lock: a launch without one leaves it pending.
  me.lock = me.lockOn = null; me.lockT = 0;
  flyB(w, 0.4, () => ({ missile: true }));
  check(step() === 'lock' && sim.clear < 0, 'lock: a launch before the lock leaves it pending');
  flyB(w, 6, () => ({ ...aimAt(d) }), () => me.lock === d);
  check(me.lock === d, 'lock: the lock completes on her');
  flyB(w, 4, () => ({ missile: true, ...aimAt(d) }), () => sim.clear >= 0);
  check(sim.clear >= 0, 'lock: F launches at the locked frigate and clears it');
  next('shields');
  // Shields: they go; her hull does not.
  check(d.shield > 0, 'shields: her shields are up');
  const t0 = sim.time;
  flyB(w, 40, () => ({ fire: true, missile: true, ...aimAt(d) }), () => sim.clear >= 0 || sim.phase === 'card');
  check((sim.clear >= 0 || sim.phase === 'card') && d.shield <= 0 && d.hull === dHull, `shields: knocked down in ${(sim.time - t0).toFixed(0)} s, hull untouched`);
}

function playBoarding(w: World): void {
  const me = w.local, sim = tut(w), credits0 = me.credits;
  const step = (): string => STEPS[sim.step];
  flyB(w, 3, () => ({}), () => step() === 'board' && sim.clear < 0);
  const d = sim.drone!;
  // Board: alongside, the prompt, Enter.
  flyB(w, 0.3, () => ({}));
  check(me.boardPrompt === d, 'board: alongside with her shields down, the board prompt comes up');
  if (!me.boardPrompt) return;
  w.beginBoard(me, me.boardPrompt);
  flyB(w, 8, () => ({}), () => me.boarding !== null);
  const b = me.boarding!;
  check(!!b, 'board: Razz is aboard');
  sim.mode = footBy;
  console.log(`  (on foot by ${footBy})`);
  for (let f = 0; f < 120 && !(step() === 'deck' && sim.clear < 0); f++) foot(w, {});
  check(step() === 'deck', 'board: going aboard clears it');
  check(sim.objective.hint === PROMPTS[footBy].walk, `deck: the hint is for ${footBy} (${sim.objective.hint})`);
  const i = inside(b);
  check(i.crew.length === 2 && i.doors.filter((q) => q.locked).length === 1, `deck: a small training deck (${i.crew.length} crew, one locked door)`);
  // The deck: walking alone is not it; walk, run and fire.
  const dirs: [number, number][] = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  // (200 frames: the redesigned Helios frigate's training deck turns the blind walk into its walls more often.)
  for (let f = 0; f < 200; f++) { const [ix, iy] = dirs[Math.floor(f / 25) % 4]; foot(w, { ix, iy }); }
  check(step() === 'deck' && sim.clear < 0 && b.drill.walked >= 40, `deck: walking alone leaves it pending (${b.drill.walked.toFixed(0)} walked)`);
  for (let f = 0; f < 240 && b.drill.breath > 0.7; f++) { const [ix, iy] = dirs[Math.floor(f / 25) % 4]; foot(w, { ix, iy, sprint: true }); }
  check(b.drill.breath <= 0.75, `deck: running dips the breath bar (to ${b.drill.breath.toFixed(2)})`);
  for (let f = 0; f < 30 && sim.clear < 0; f++) foot(w, { fire: true, aim: true, aimX: i.me.x + 10, aimY: i.me.y });
  check(sim.clear >= 0, 'deck: walk, run and fire clear it');
  for (let f = 0; f < 120 && !(step() === 'use' && sim.clear < 0); f++) foot(w, {});
  // E: the locked door's hack.
  const door = i.doors.find((q) => q.locked)!;
  hackAt(w, door.x, door.y);
  check(!door.locked && sim.clear >= 0, 'use: E and the arrows open the locked door');
  for (let f = 0; f < 120 && !(step() === 'capture' && sim.clear < 0); f++) foot(w, {});
  // The capture: every crewman AND the bridge.
  const fighting = () => i.crew.filter((c) => c.state !== 3 && c.state !== 4);
  for (let n = 0; n < 2 && fighting().length; n++) {
    const c = fighting()[0];
    for (let f = 0; f < 600 && c.state !== 3 && c.state !== 4; f++) {
      // (Stand off the crewman and shoot, stepping back up every second as they move: round the sides of
      // them that are open floor all the way, in turn, as a hull's deck may put a wall or their cover
      // on one side.)
      if (f % 60 === 0) {
        const floor = (x: number, y: number) => i.deck.tile[Math.floor(y / TILE) * i.deck.W + Math.floor(x / TILE)] === T_FLOOR;
        const open = ([[-12, 0], [12, 0], [0, -12], [0, 12]] as const).filter(([ox, oy]) => floor(c.x + ox, c.y + oy) && floor(c.x + ox / 2, c.y + oy / 2));
        const [ox, oy] = open.length ? open[(f / 60) % open.length] : [-12, 0];
        i.me.x = c.x + ox; i.me.y = c.y + oy;
      }
      foot(w, { fire: true, aim: true, aimX: c.x, aimY: c.y });
    }
    if (n === 0) check(!b.result.captured && step() === 'capture', 'capture: one crewman down is not enough');
  }
  check(fighting().length === 0, 'capture: both crewmen defeated with the sidearm');
  check(!b.result.captured && step() === 'capture' && sim.clear < 0, 'capture: her crew down but not her bridge: still pending');
  hackAt(w, i.consoleInst.x, i.consoleInst.y);
  check(b.result.captured && sim.clear >= 0, 'capture: the bridge console hacked as well takes her');
  check(i.me.hp === 100 && !i.me.dead, 'Razz is never hurt aboard the training deck');
  for (let f = 0; f < 120 && !(step() === 'airlock' && sim.clear < 0); f++) foot(w, {});
  // Out at the airlock: the end of the course.
  outAtHatch(w);
  check(me.boarding === null && sim.phase === 'card' && !sim.left, 'airlock: E at the hatch, back to the ship: SIMULATION COMPLETE');
  check(!d.captured && me.credits === credits0 && me.kills === 0, 'the capture earned nothing: no prize, no kill');
}

// ---- the arcade scene leads into the sim ---------------------------------------------------------
console.log('The arcade scene:');
{
  const a = new Arcade(STARTERS[1], [...FLAGS, STARTERS[1].flag], LOG);
  let t = 0;
  while (!a.done && t < 20) { a.update(DT); t += DT; }
  check(a.done && t > 5 && t < 10, `plays through on its own in a few seconds (${t.toFixed(1)} s)`);
  const b = new Arcade(STARTERS[0], FLAGS, LOG);
  const key = (code: string) => ({ pressed: (c: string) => c === code });
  b.update(0.5);
  b.handle(key('Enter'), null);
  check(!b.done && b.shot === 'screen', 'Enter moves on to the cabinet screen');
  b.handle(key('Enter'), null);
  check(b.done, 'Enter again goes into the sim');
  const c = new Arcade(STARTERS[2], FLAGS, LOG);
  c.update(0.2);
  c.handle(key('Escape'), null);
  check(c.done, 'Esc skips straight into the sim');
  const fb2 = new FrameBuffer(); fb2.resize(480, 270);
  const st2 = new StackRenderer(fb2, new Camera());
  let drew = true;
  try { const d = new Arcade(STARTERS[1], FLAGS, LOG); for (const s of [1, 3.6, 4.5]) { d.update(s - d.t); d.draw(fb2, st2, DT); } d.next(); d.update(1.5); d.draw(fb2, st2, DT); } catch (e) { drew = false; console.error(e); }
  check(drew, 'both shots draw');
  // What main.ts then does with it.
  const w = new World(models, stacks);
  w.startSim(a.ship.race, a.ship.cls, a.flags, a.log);
  const sim = tut(w);
  check(w.local.ship.race === a.ship.race && w.local.ship.cls === a.ship.cls, 'the sim flies the ship picked');
  check(!w.story.talking && !w.story.active, "Mara's call is held during the sim");
  check(w.ships.every((s) => s.pilot !== null), 'the range is clear of traffic');
  check(sim.step === 0 && sim.say.startsWith('WELCOME TO STARHAND DELUXE'), 'the announcer opens step 1');
  fly(w, 40, () => ({}));
  check(w.ships.every((s) => s.pilot !== null || s === sim.drone), 'no traffic arrives while the sim runs');
}

function flyLightHull(w: World, st: { race: number; cls: number }): void {
  const me = w.local, p = () => me.ship, sim = tut(w);
  const credits0 = me.credits;
  const step = (): string => STEPS[sim.step];
  // An early dock request goes nowhere.
  const home = w.stations.find((s) => s.lawful && !s.planet)!;
  w.beginDock(me, home);
  check(step() === 'helm' && me.dockSeq.phase === 0 && !me.docked, 'a dock request before the last step is turned away');
  // 1. Helm: thrust alone, straight ahead, does not do it (the beacon is off the bow).
  fly(w, 0.5, () => ({ thrust: 1 }));
  check(step() === 'helm', 'helm: thrust without steering leaves it pending');
  const b1 = sim.beacon!;
  fly(w, 40, (w) => toward(w, b1.x, b1.y), () => step() !== 'helm');
  check(step() === 'boost' || sim.clear >= 0, 'helm: steering and thrust to the beacon clears it');
  fly(w, 2, () => ({}), () => step() === 'boost' && sim.clear < 0);
  // 2. Boost.
  const b2 = sim.beacon!;
  fly(w, 1.0, (w) => toward(w, b2.x, b2.y));
  check(step() === 'boost', 'boost: flying without boost leaves it pending');
  fly(w, 40, (w) => ({ ...toward(w, b2.x, b2.y), boost: true }), () => step() !== 'boost' || sim.clear >= 0);
  check(sim.clear >= 0 || step() === 'guns', 'boost: boosting past the beacon clears it');
  fly(w, 2, () => ({}), () => step() === 'guns' && sim.clear < 0);
  // 3. Guns: a miss, then the drone.
  const drone = sim.drone!;
  check(!!drone && drone.alive && Math.hypot(drone.x - p().x, drone.y - p().y) < 700, 'guns: a practice drone hangs ahead');
  const off = { aimX: p().x - Math.sin(p().heading) * 600, aimY: p().y - Math.cos(p().heading) * 600, aimValid: true };
  fly(w, 1.5, () => ({ fire: true, ...off }));
  check(step() === 'guns' && sim.hits === 0, 'guns: shots that miss leave it pending');
  const dHull = drone.hull, dShield = drone.shield;
  fly(w, 10, (w) => ({ ...toward(w, drone.x, drone.y), thrust: 0, fire: true, ...aimAt(drone) }), () => sim.hits >= 4);
  check(sim.hits > 0, `guns: hits on the drone count (${sim.hits})`);
  check(drone.alive && drone.hull === dHull && drone.shield === dShield, 'guns: the drone takes no damage');
  check(me.kills === 0 && me.credits === credits0, 'guns: no kills, no credits');
  fly(w, 3, () => ({}), () => step() === 'missile' && sim.clear < 0);
  // 4. Missile: a press before the lock, then lock and launch.
  const noMis = CLASSES[st.cls].missiles <= 0;
  check(sim.launcher === noMis, noMis ? 'missile: SIMULATED LAUNCHER ONLINE for a hull without one' : 'missile: the hull uses its own launcher');
  check(!noMis || sim.say.includes('SIMULATED LAUNCHER ONLINE'), 'missile: the announcer says so');
  fly(w, 0.3, (w) => ({ ...toward(w, drone.x, drone.y), thrust: 0, ...aimAt(drone) }));
  fly(w, 0.1, () => ({ missile: true, ...aimAt(drone) }));
  check(step() === 'missile' && !w.bolts.some((b) => b.missile), 'missile: launching before the lock leaves it pending');
  fly(w, 6, (w) => ({ ...toward(w, drone.x, drone.y), thrust: 0, ...aimAt(drone) }), () => me.lock === drone);
  check(me.lock === drone, 'missile: the lock completes on the drone');
  fly(w, 2, () => ({ missile: true, ...aimAt(drone) }), () => sim.clear >= 0);
  check(sim.clear >= 0, 'missile: a launch at the locked drone clears it');
  fly(w, 3, () => ({}), () => step() === 'special' && sim.clear < 0);
  check(!sim.launcher, 'missile: the training launcher is gone after its step');
  // 5. Special.
  check(sim.drone !== null && p().spCd === 0, 'special: the drone is back ahead, the special ready');
  const d5 = sim.drone!;
  if (st.race === 3) {
    fly(w, 0.25, (w) => ({ ...toward(w, d5.x, d5.y), thrust: 0, special: true }));
    fly(w, 0.3, () => ({}));
    check(step() === 'special' && p().spCd === 0, 'special: letting go of the driver early leaves it pending');
  }
  fly(w, 4, (w) => ({ ...toward(w, d5.x, d5.y), thrust: 0, special: true }), () => sim.clear >= 0);
  check(sim.clear >= 0, `special: ${st.race === 6 ? 'the harpoon catches the drone' : st.race === 0 ? 'the veil goes up' : 'the slug fires'}`);
  fly(w, 3, () => ({}), () => step() === 'roll' && sim.clear < 0);
  // 6. Roll: refused without boost, then done.
  p().boost = 0;
  check(!w.startManeuver(me, 'roll', 1) && step() === 'roll', 'roll: refused for want of boost leaves it pending');
  check(sim.objective.hint === PROMPTS.keys.recharge, 'roll: the hint says LET BOOST RECHARGE');
  p().boost = 1;
  check(w.startManeuver(me, 'roll', -1), 'roll: accepted with boost');
  fly(w, 0.1, () => ({}));
  check(sim.clear >= 0, 'roll: a barrel roll clears it');
  fly(w, 3, () => ({}), () => step() === 'instruments' && sim.clear < 0);
  // 7. Instruments: the map alone, open and shut, is not enough.
  sim.seen(true, false); sim.seen(false, false);
  check(step() === 'instruments' && sim.clear < 0, 'instruments: the map alone leaves it pending');
  sim.seen(false, true);
  check(sim.clear < 0, 'instruments: not while the journal is still open');
  sim.seen(false, false);
  check(sim.clear >= 0, 'instruments: map and journal both opened and closed clears it');
  fly(w, 3, () => ({}), () => step() === 'dock' && sim.clear < 0);
  // 8. Dock: the request at the prompt clears the light hull's course (never a real docking).
  const hs = sim.home!;
  check(!!hs && w.objectivePos()?.label === hs.def.name, 'dock: the waypoint is the nearest station');
  p().x = hs.x + hs.dockRange - 30; p().y = hs.y; p().vx = p().vy = 0;
  fly(w, 0.2, () => ({}));
  check(me.dockPrompt === hs, 'dock: the station answers');
  w.beginDock(me, me.dockPrompt!);
  check((sim.clear >= 0 || sim.phase === 'card') && me.dockSeq.phase === 0 && !me.docked, 'dock: the request clears it without docking');
}

// ---- every step, in all three hulls --------------------------------------------------------------
for (const [n, st] of STARTERS.entries()) {
  footBy = (['keys', 'touch', 'pad'] as const)[n % 3];
  console.log(`${st.role} (race ${st.race}, class ${st.cls}):`);
  const w = new World(models, stacks);
  w.startSim(st.race, st.cls, FLAGS, LOG);
  const me = w.local, p = () => me.ship, sim = tut(w);
  const credits0 = me.credits, standing0 = [...me.standing];
  flyLightHull(w, st);
  // 9-18. The warship and the boarding.
  flyWarship(w, st, st.race === STARTERS[0].race ? 'T' : 'middle');
  playBoarding(w);
  check(['ACE', 'HOTSHOT', 'ROOKIE'].includes(sim.rank), `the card ranks the run: ${sim.rank} (${sim.time.toFixed(0)} s, ${sim.hits} hits)`);
  // Nothing in the sim touched the game.
  const hp = p().hull;
  (w as unknown as Hidden).damage(p(), 500, p().x, p().y, 0, null);
  check(p().hull === hp && hp === p().hullMax, 'Razz is never hurt in the sim (no hull refill here)');
  check(me.kills === 0 && me.credits === credits0 && me.standing.every((v, i) => v === standing0[i]) && me.cargoUsed() === 0 && w.pickups.length === 0, 'no kills, credits, standing or loot');
  // The real game, as main.ts starts it: exactly the plain new game.
  const real = realWorld(st), plain = realWorld(st);
  check(JSON.stringify(strip(real.saveState())) === JSON.stringify(strip(plain.saveState())), 'after the sim the real game starts exactly as a plain new game');
  check(JSON.stringify(strip(sim.checkpoint)) === JSON.stringify(strip(plain.saveState())), "the sim's checkpoint is that same clean start");
  const r = real.local, rp = r.ship;
  check(rp.race === st.race && rp.cls === st.cls && rp.hull === rp.hullMax && rp.shield === rp.shieldMax && rp.boost === 1 && rp.spCd === 0 && r.lock === null, 'hull, shields, boost, special and locks as new');
  check(real.story.id === 'call' && real.story.talking && CONTACTS[BEAT.call.contact].name.includes('MARA') && real.story.flags.has('cold'), "Mara's first call, remembering the opening");
  check(real.tutorial === null, 'the real world is no simulation');
  // The launcher was the sim's alone.
  if (CLASSES[st.cls].missiles <= 0) {
    real.story.off();
    const foe = real.makeShip(0, 0, 3); foe.x = rp.x + Math.sin(rp.heading) * 400; foe.y = rp.y + Math.cos(rp.heading) * 400; real.ships.push(foe);
    r.lock = foe; r.lockOn = foe; r.lockT = 1;
    for (let i = 0; i < 30; i++) { real.control(r, { ...REST, missile: true, aimX: foe.x, aimY: foe.y, aimValid: true }); real.update(DT); r.lock = foe; }
    check(!real.bolts.some((b) => b.missile), 'outside the sim the hull has no launcher again');
  }
}

// A port replay loads just one cartridge, including when Razz arrives in a freighter.
for (const lesson of ['flight', 'warship', 'boarding'] as const) {
  const st = { race: STARTERS[0].race, cls: C_FREIGHTER };
  const w = new World(models, stacks);
  w.startSim(st.race, st.cls, [], [], lesson);
  const sim = tut(w), count = lesson === 'flight' ? 8 : 5;
  check(sim.objective.head === `STEP 1/${count}`, `${lesson}: the counter starts at the first lesson`);
  if (lesson === 'flight') flyLightHull(w, st);
  else if (lesson === 'warship') flyWarship(w, st, 'T');
  else playBoarding(w);
  check(sim.phase === 'card' && !sim.left && sim.stepNumber === count && sim.score > 0,
    `${lesson}: the last lesson goes straight to a scored end card`);
}

// Play through the port menu and keep a live reference to the berth, including its traffic and clock.
{
  const makeWorld = () => new World(models, stacks);
  const port = makeWorld(), menu = new DockMenu();
  const ptr = { x: -100, y: -100, click: false };
  const input = { pressed: () => false, down: () => false } as unknown as Input;
  const seen = new Set<string>();
  for (let sector = 0; sector < SECTORS.length && seen.size < 4; sector++) {
    port.loadSector(sector, false);
    for (const base of port.stations) {
      const type = base.planet ? base.planet.kind === 'inhabited' ? 'city' : 'outpost' : base.def.type === ST_TRADING ? 'trade' : 'station';
      if (seen.has(type)) continue;
      seen.add(type);
      menu.open(port, base);
      beginUi(ptr);
      menu.draw(fb, port, base, stacks, 1);
      let door = false;
      for (let y = 20; y < fb.height - 14 && !door; y += 2)
        for (let x = 0; x < fb.width; x += 2) if (hitAt(x, y) === 'spot:arcade') { door = true; break; }
      check(door === (type === 'city' || type === 'trade'), `${type}: the concourse has the expected arcade door`);
    }
  }
  check(seen.size === 4, 'sampled trading posts, other stations, city ports and other planet ports');
  const st = port.stations.find(hasArcade)!;
  const p = port.local, ship = p.ship, clock = port.time;
  p.docked = st;
  p.credits = 75;
  p.cargo[1] = 3;
  const before = strip(port.saveState());
  menu.open(port, st);
  const click = (id: string) => menu.handle(input, port, st, ptr, id);
  click('spot:arcade');
  menu.draw(fb, port, st, stacks, 1);
  click('room:use');
  click('cabinet:boarding');
  check(menu.play === 'boarding', 'using STARHAND DELUXE picks a boarding lesson');
  const play = ArcadePlay.start(port, makeWorld, menu.play!, STARTERS[1])!;
  check(p.credits === 75 - PLAY_COST && play.sim !== port, 'one fare starts a separate simulator world');
  let writes = 0;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { setItem: () => { writes++; } } });
  check(saveWorld('auto', port) && writes === 1, 'a real-world save reaches storage');
  check(!saveWorld('auto', play.sim) && !saveWorld('1', play.sim) && writes === 1, 'both simulator autosave and manual save are refused before writing');
  playBoarding(play.sim);
  check(play.port === port && port.time === clock && p.ship === ship && p.docked === st &&
    JSON.stringify(strip(port.saveState())) === JSON.stringify({ ...before, credits: 75 - PLAY_COST }),
    'the dock, hull, cargo, sector, clock and pilot snapshot survive the lesson except for its fee');
  const best = tut(play.sim).score;
  check(play.finish() && !play.finish() && p.credits === 75 - PLAY_COST + BEST_PRIZE, 'a completed record pays once');
  menu.backFromCabinet(true);
  check(menu.view === 'room', 'the end card returns to the arcade room');
  const loaded = makeWorld();
  loaded.loadState(port.saveState());
  check(loaded.arcadeScores.boarding === best && loaded.arcadeScores.flight === undefined, 'the save restores the best score under its own lesson');
  const left = ArcadePlay.start(port, makeWorld, 'flight', STARTERS[1])!;
  const leaveBy = (sim: ReturnType<typeof tut>): void => {
    beginUi({ x: -100, y: -100, click: false });
    drawSimHud(fb, sim, 0, true);
    let hit: string | null = null;
    for (let x = 0; x < fb.width && hit !== 'simleave'; x++) hit = hitAt(x, 7);
    handleSimClick(sim, hit);
  };
  leaveBy(tut(left.sim));
  check(!left.finish() && !port.arcadeScores.flight, 'the LEAVE SIM button in a port replay earns no prize or record');
  p.credits = PLAY_COST - 1;
  check(!ArcadePlay.start(port, makeWorld, 'flight', STARTERS[0]) && p.credits === PLAY_COST - 1, 'insufficient funds leave the cabinet idle');
  const mp = new World(models, stacks, { multiplayer: true });
  const berth = mp.stations.find(hasArcade)!;
  mp.local.docked = berth;
  menu.open(mp, berth);
  menu.handle(input, mp, berth, ptr, 'spot:arcade');
  check(menu.view === 'scene' && menu.msg.includes('OUT OF ORDER') && !ArcadePlay.start(mp, makeWorld, 'flight', STARTERS[0]),
    'a session sees OUT OF ORDER at the door and cannot start the cabinet');
}

// ---- leaving at every step ------------------------------------------------------------------------
console.log('Leaving the simulator at every step:');
for (let i = 0; i < STEPS.length; i++) {
  const st = STARTERS[i % 3];
  const w = new World(models, stacks);
  w.startSim(st.race, st.cls, FLAGS, LOG);
  const sim = tut(w);
  sim.goto(i);
  fly(w, 0.5, () => ({ thrust: 1, fire: true }));
  beginUi({ x: -100, y: -100, click: false });
  drawSimHud(fb, sim, 0, true);
  let hit: string | null = null;
  for (let x = 0; x < fb.width && hit !== 'simleave'; x++) hit = hitAt(x, 7);
  handleSimClick(sim, hit);
  check(sim.phase === 'card' && sim.left, 'LEAVE SIM button opens the end card');
  sim.leave();
  const real = realWorld(sim.ship);
  check(sim.phase === 'card' && sim.left && sim.rank === 'ROOKIE' && sim.drone === null && real.story.talking && real.story.id === 'call' && real.local.ship.race === st.race && real.local.ship.cls === st.cls,
    `leaving at step ${i + 1} (${STEPS[i]}): the card, then Mara's call in ${st.role.toLowerCase()}${i >= WARSHIP_FROM ? ' (not the destroyer)' : ''}`);
}
{
  // Out of the airlock before taking her: the boarding starts again. Then leaving from aboard.
  const st = STARTERS[1];
  const w = new World(models, stacks);
  w.startSim(st.race, st.cls, FLAGS, LOG);
  const sim = tut(w), me = w.local, board = STEPS.indexOf('board');
  sim.goto(board);
  const d = sim.drone!;
  flyB(w, 0.3, () => ({}));
  w.beginBoard(me, me.boardPrompt ?? d);
  flyB(w, 8, () => ({}), () => me.boarding !== null);
  for (let f = 0; f < 120 && !(STEPS[sim.step] === 'deck' && sim.clear < 0); f++) foot(w, {});
  check(STEPS[sim.step] === 'deck' && !!me.boarding, 'boarding from the board step');
  outAtHatch(w);
  check(me.boarding === null && STEPS[sim.step] === 'board' && sim.say.startsWith('BACK OUT ALREADY'), 'out at the airlock early: back to the board step');
  flyB(w, 3, () => ({}), () => me.boardSeq.phase === 0 && me.boardPrompt === d);
  check(me.boardPrompt === d, 'and she can be boarded again');
  w.beginBoard(me, d);
  flyB(w, 8, () => ({}), () => me.boarding !== null);
  check(!!me.boarding, 'aboard again');
  sim.leave();
  const real = realWorld(sim.ship);
  check(sim.phase === 'card' && sim.left && real.local.ship.cls === st.cls && real.local.boarding === null && real.local.credits === realWorld(st).local.credits,
    `leaving from aboard: the card says LEFT AT STEP ${sim.step + 1} OF ${STEPS.length}; the real game is the plain start`);
}

// ---- saves during the sim -------------------------------------------------------------------------
console.log('Saves:');
{
  const st = STARTERS[2];
  const w = new World(models, stacks);
  w.startSim(st.race, st.cls, FLAGS, LOG);
  const sim = tut(w);
  sim.goto(3);
  fly(w, 3, () => ({ thrust: 1, boost: true }));
  const save = w.saveState();
  check(JSON.stringify(strip(save)) === JSON.stringify(strip(sim.checkpoint)), 'the opening checkpoint still describes the clean start');
  check(tut(w).phase === 'run' && sim.step === 3, 'saving leaves the exercise running');
  const l = new World(models, stacks);
  l.loadState(JSON.parse(JSON.stringify(save)) as SaveData);
  const plain = realWorld(st);
  check(l.tutorial === null && l.story.id === 'call' && l.story.talking, "loading it begins Mara's call, never the sim");
  check(Math.hypot(l.local.ship.x - plain.local.ship.x, l.local.ship.y - plain.local.ship.y) < 1 && l.local.ship.race === st.race, 'at the clean launch position, in the hull picked');
  const mp = new World(models, stacks, { multiplayer: true });
  check(mp.tutorial === null, 'a multiplayer world is never a sim');
  const menu = new GameMenu('pause', { sfx: () => 0, sfxStep: () => {}, music: () => 0, musicStep: () => {}, sharp: () => false, sharpToggle: () => {}, outlines: () => true, outlinesToggle: () => {}, dof: () => false, dofToggle: () => {}, controls: () => 'AUTO', controlsStep: () => {}, lefty: () => false, leftyToggle: () => {} } as unknown as ConstructorParameters<typeof GameMenu>[1]);
  const labels = (): string[] => (menu as unknown as { items(): { label: string }[] }).items().map((q) => q.label);
  check(!labels().includes('LEAVE THE SIMULATOR'), 'the pause menu has no LEAVE THE SIMULATOR outside the sim');
  menu.sim = true;
  check(labels()[1] === 'LEAVE THE SIMULATOR', 'and offers it, under RESUME, in the sim');
}


// ---- any starting hull, fighter to dreadnought (the opening offers a fighter, shuttle or transport; a world can
// still start in any class, as the arcade and an old save do) ---------------------------------------------------
console.log('Any starting hull:');
{
  for (let cls = 0; cls < CLASSES.length; cls++) {
    const race = cls % RACES.length, st = starterOf(race, cls);
    const w = new World(models, stacks);
    w.startSim(race, cls, [...FLAGS, st.flag], LOG);
    const sim = tut(w);
    const war = cls >= C_FRIGATE;
    check(sim.ship.cls === (war ? C_FIGHTER : cls) && sim.ship.race === race && w.local.ship.cls === sim.ship.cls && (sim.real?.cls ?? cls) === cls,
      `${RACES[race].name} ${CLASSES[cls].name}: the sim flies ${war ? "her race's fighter" : 'her'}, and keeps her for the real game`);
    const real = realWorld(sim.real ?? sim.ship), r = real.local;
    check(r.ship.race === race && r.ship.cls === cls && r.ship.hull === r.ship.hullMax && r.credits === starterCredits(cls) && real.story.id === 'call' && real.story.talking,
      `  the real game: in her, with ${starterCredits(cls)} CR, and Mara's call`);
    const back = new World(models, stacks);
    back.loadState(JSON.parse(JSON.stringify(real.saveState())) as SaveData);
    check(back.local.ship.cls === cls && back.local.ship.race === race && back.local.credits === r.credits, '  saved and loaded, the same');
  }
  check(STARTER_CREDITS.every((c, i) => i === 0 || c <= STARTER_CREDITS[i - 1]) && starterCredits(C_DREADNOUGHT) < starterCredits(C_FIGHTER) / 10, 'the bigger the hull, the less money: a dreadnought starts nearly broke');
  check(starterOf(6, 0) === STARTERS[0] && starterOf(0, 1) === STARTERS[1] && starterOf(3, 2) === STARTERS[2] && starterOf(0, 2).flag === 'ship_hauler' && starterOf(1, 7).flag === 'ship_warship',
    "the three old starters keep their words and the story's flags; any other hauler is not the Ossar brick");
  // A warship starter flies the whole sim (in her race's fighter, then the sim's destroyer) and starts the game in her.
  const st = { race: 3, cls: C_DREADNOUGHT };
  const w = new World(models, stacks);
  w.startSim(st.race, st.cls, FLAGS, LOG);
  const fly = { race: st.race, cls: C_FIGHTER };
  flyLightHull(w, fly);
  flyWarship(w, fly, 'middle');
  playBoarding(w);
  check(['ACE', 'HOTSHOT', 'ROOKIE'].includes(tut(w).rank) && tut(w).real?.cls === C_DREADNOUGHT, `a dreadnought starter finishes the sim (${tut(w).rank}) with her dreadnought waiting`);
}

// ---- difficulty: saved with the game -------------------------------------------------------------
console.log('Difficulty:');
{
  const w = realWorld(STARTERS[1]);
  check(w.difficulty === D_NORMAL && !('difficulty' in JSON.parse(JSON.stringify(w.saveState()))), 'a new game is NORMAL, and a NORMAL save keeps the fields it always had');
  for (let d = 0; d < DIFFICULTIES.length; d++) {
    w.difficulty = d;
    const l = new World(models, stacks);
    l.loadState(JSON.parse(JSON.stringify(w.saveState())) as SaveData);
    check(l.difficulty === d, `saved at ${DIFFICULTY_NAMES[d]}, it loads at ${DIFFICULTY_NAMES[d]}`);
  }
  const old = new World(models, stacks);
  old.loadState({ ...JSON.parse(JSON.stringify(w.saveState())), difficulty: undefined } as SaveData);
  const junk = new World(models, stacks);
  junk.loadState({ ...JSON.parse(JSON.stringify(w.saveState())), difficulty: 17 } as SaveData);
  check(old.difficulty === D_NORMAL && junk.difficulty === D_NORMAL, 'an older save (or a bad value) loads at NORMAL');
  check(cleanDifficulty(D_EASY) === D_EASY && DIFFICULTIES[D_EASY].dmg < DIFFICULTIES[D_NORMAL].dmg && DIFFICULTIES[D_NORMAL].dmg < DIFFICULTIES[D_HARD].dmg && DIFFICULTIES[D_HARD].wdmg < DIFFICULTIES[D_ACE].wdmg,
    'each level hits harder than the one before');
}
// ---- prompts follow the controls last used ---------------------------------------------------------
console.log('Prompts:');
{
  check(promptMode('mouse', false) === 'keys' && promptMode('keys', false) === 'keys' && promptMode('touch', true) === 'touch' && promptMode('pad', false) === 'pad' && promptMode('pad', true) === 'pad', 'keys and mouse, touch, pad');
  const w = new World(models, stacks);
  w.startSim(0, 1, FLAGS, LOG);
  const sim = tut(w), said = sim.serial;
  const hints = (['keys', 'touch', 'pad'] as const).map((m) => { sim.mode = m; return sim.objective.hint; });
  check(hints[0] === PROMPTS.keys.steer && hints[1] === PROMPTS.touch.steer && hints[2] === PROMPTS.pad.steer, 'the hint switches table with the input');
  check(sim.serial === said, 'without the announcer repeating the line');
  const keys = Object.keys(PROMPTS.keys).sort().join();
  check(Object.keys(PROMPTS.touch).sort().join() === keys && Object.keys(PROMPTS.pad).sort().join() === keys, 'every action has a prompt in every mode');
}

if (failures) { console.error(`\n${failures} FAILED`); process.exit(1); }
console.log('\nOK');
