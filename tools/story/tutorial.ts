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
import { PROMPTS, STEPS, beginReal, promptMode, type Tutorial } from '../../src/game/tutorial';
import { CONTACTS, BEAT } from '../../src/game/story';
import { CLASSES } from '../../src/game/races';
import { Arcade } from '../../src/ui/arcade';
import { STARTERS } from '../../src/ui/opening';
import { GameMenu } from '../../src/ui/gameMenu';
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

// ---- every step, in all three hulls --------------------------------------------------------------
for (const st of STARTERS) {
  const label = `${st.role}`;
  console.log(`${label} (race ${st.race}, class ${st.cls}):`);
  const w = new World(models, stacks);
  w.startSim(st.race, st.cls, FLAGS, LOG);
  const me = w.local, p = () => me.ship, sim = tut(w);
  const credits0 = me.credits, standing0 = [...me.standing];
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
  // 8. Dock: the request at the prompt ends the sim (never a real docking).
  const hs = sim.home!;
  check(!!hs && w.objectivePos()?.label === hs.def.name, 'dock: the waypoint is the nearest station');
  p().x = hs.x + hs.dockRange - 30; p().y = hs.y; p().vx = p().vy = 0;
  fly(w, 0.2, () => ({}));
  check(me.dockPrompt === hs, 'dock: the station answers');
  w.beginDock(me, me.dockPrompt!);
  check(sim.phase === 'card' && !sim.left && me.dockSeq.phase === 0 && !me.docked, 'dock: the request completes the sim without docking');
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
  if (noMis) {
    real.story.off();
    const foe = real.makeShip(0, 0, 3); foe.x = rp.x + Math.sin(rp.heading) * 400; foe.y = rp.y + Math.cos(rp.heading) * 400; real.ships.push(foe);
    r.lock = foe; r.lockOn = foe; r.lockT = 1;
    for (let i = 0; i < 30; i++) { real.control(r, { ...REST, missile: true, aimX: foe.x, aimY: foe.y, aimValid: true }); real.update(DT); r.lock = foe; }
    check(!real.bolts.some((b) => b.missile), 'outside the sim the hull has no launcher again');
  }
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
  sim.leave();
  sim.leave();
  const real = realWorld(sim.ship);
  check(sim.phase === 'card' && sim.left && sim.rank === 'ROOKIE' && sim.drone === null && real.story.talking && real.story.id === 'call' && real.local.ship.race === st.race,
    `leaving at step ${i + 1} (${STEPS[i]}): the card, then Mara's call in ${st.role.toLowerCase()}`);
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
  check(JSON.stringify(strip(save)) === JSON.stringify(strip(sim.checkpoint)), 'a save written mid-sim is the clean start');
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
