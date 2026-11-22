/**
 * Gallery: a new game's flight school. The arcade scene (ui/arcade.ts) frame by frame (Razz walking
 * in past the cabinets and the robot duo, sitting down at STARHAND DELUXE, the cabinet's screen loading
 * the ship), then the sim in flight (ui/simHud.ts over a real World: scanlines, bezel, SIMULATION tag,
 * the step and hint, the announcer, the holographic drone) and the SIMULATION COMPLETE card.
 * `npm run gallery:tutorial` writes gallery/tutorial/.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { saveManifest, savePng, type Shot } from './common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer, type StackInstance } from '../../src/render/stack';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { CameraRig } from '../../src/game/cameraRig';
import { BATTERY_SHORT, World, mountBattery, type Controls, type Ship } from '../../src/game/world';
import { STEPS } from '../../src/game/tutorial';
import { FOOT_REST, type FootCommand } from '../../src/game/boarding';
import { W_MISSILE } from '../../src/game/weapons';
import { hex } from '../../src/render/color';
import { Arcade } from '../../src/ui/arcade';
import { STARTERS } from '../../src/ui/opening';
import { beginUi, drawObjective } from '../../src/ui/menus';
import { drawHud } from '../../src/ui/hud';
import { drawSimCard, drawSimHud, drawSimView } from '../../src/ui/simHud';
import { drawTouchHud } from '../../src/ui/touchHud';
import { TouchPad, deckColumn, type TouchFrame } from '../../src/core/touch';
import { RACES, CLASSES } from '../../src/game/races';

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));

const shots: Shot[] = [];
const DT = 1 / 60;
const FLAGS = ['warm', 'trusting'];

// ---- the arcade ---------------------------------------------------------------------------------
function arcade(W: number, H: number, tag: string, hull: number, only?: Set<string>): void {
  const fb = new FrameBuffer();
  fb.resize(W, H);
  const stacks = new StackRenderer(fb, new Camera());
  const a = new Arcade(STARTERS[hull], FLAGS, []);
  const snapAt = (at: number, name: string, what: string): void => {
    a.update(Math.max(0, at - a.t));
    if (only && !only.has(name)) return;
    fb.beginFrame();
    beginUi({ x: -100, y: -100, click: false });
    a.draw(fb, stacks, DT);
    const file = `${tag}${name}`;
    savePng('tutorial', file, fb.color, W, H, 3);
    shots.push({ name: file, what, tags: { size: `${W}x${H}`, shot: a.shot } });
  };
  snapAt(0.35, 'a01_fadein', 'The arcade fading in from black: neon tubes, the ARCADE sign, cabinets with attract screens.');
  snapAt(1.2, 'a02_enter', 'Razz in the orange jacket, carrying the case, walking in from the doorway on the left.');
  snapAt(2.2, 'a03_walk', 'Razz walking past the regulars and the robot duo at their table cabinet.');
  snapAt(3.5, 'a04_case', 'Razz has set the case down beside STARHAND DELUXE and is stepping up into the seat.');
  snapAt(4.2, 'a05_seated', 'Razz seated in the sit-down cabinet, hands on the yoke, the screen glow on the seat.');
  a.next();
  snapAt(0.2, 'b01_power', 'Close on the cabinet screen: the CRT powering on, a bright line.');
  snapAt(1.5, 'b02_loading', `The screen: STARHAND DELUXE logo, the ${RACES[STARTERS[hull].race].name} ${CLASSES[STARTERS[hull].cls].name} turning, PILOT RAZZ / SHIP lines.`);
  snapAt(2.8, 'b03_ready', 'READY on the screen, the ship loaded.');
  snapAt(3.25, 'b04_flare', 'The picture flaring white into the sim.');
}

arcade(480, 270, '', 1);
arcade(400, 243, 'narrow_', 2, new Set(['a03_walk', 'a05_seated', 'b02_loading']));
arcade(640, 270, 'wide_', 0, new Set(['a03_walk', 'b02_loading']));

// ---- the sim, in flight -------------------------------------------------------------------------
const W = 480, H = 270;
const fb = new FrameBuffer();
fb.resize(W, H);
const cam = new Camera();
const stacks = new StackRenderer(fb, cam);
stacks.setSun(-0.4, 0.5, -0.75);
const models = buildModels();
const MINI = 64;
const REST: Controls = { steer: 0, thrust: 0, boost: false, fire: false, missile: false, aimX: 0, aimY: 0, aimValid: false };

function render(w: World, rig: CameraRig, name: string, what: string, settle = 0.4, weapons: { text: string; color: number }[] | null = null): void {
  const p = w.local.ship, sim = w.tutorial!;
  for (let i = 0; i < Math.round(settle / DT); i++) cam.set(rig.update(DT, p, H));
  cam.set(rig.update(DT, p, H));
  cam.update(W, H);
  fb.beginFrame();
  fb.color.fill(0xff1a0c08);
  // A few stars, so space is not flat black.
  for (let i = 0; i < 160; i++) fb.color[((i * 7919) % (W * H))] = 0xffb0a8a0;
  const list: StackInstance[] = [];
  for (const st of w.stations) list.push(st.inst);
  for (const r of w.rocks) list.push(r.inst);
  for (const s of w.ships) if (s.alive) { s.inst.ghost = s === sim.drone ? 0.55 : 0; list.push(s.inst); }
  for (const inst of list) if (stacks.visible(inst)) stacks.draw(inst);
  const t = w.time;
  drawSimView(fb, sim, cam, t);
  const spDef = p.special;
  drawHud(fb, {
    viewIndex: 1, viewNames: ['TOP', 'ISO', 'THIRD PERSON', 'FIRST PERSON'], transition: 1,
    hull: p.hull, hullMax: p.hullMax, shield: p.shield, shieldMax: p.shieldMax, fuel: w.local.fuel, fuelMax: w.local.fuelMax, boost: p.boost,
    special: { name: spDef.name, color: 0xff6ad0ff, state: p.spCd > 0 ? 'recharge' : 'ready', frac: 1, flash: 0 },
    credits: w.local.credits, kills: w.local.kills, wave: w.wave, speed: p.speed, shipLabel: p.label, hold: `0/${p.def.cargo}`,
    messages: w.local.messages, docked: false, jammed: false, cockpit: false, sector: w.sector.name, threat: w.sector.def.threat,
    dead: false, respawnIn: 0, showHelp: false, time: t, mouseX: -100, mouseY: -100, locked: false, lockX: 0, lockY: 0, lockProgress: w.local.lockT,
    feedBottom: H - 70, minimap: { img: new Uint32Array(MINI * MINI).fill(0xff201010), size: MINI, px: 32, py: 32, heading: p.heading, blips: [], frustum: [] }, debug: null,
    weapons,
  });
  beginUi({ x: -100, y: -100, click: false });
  drawObjective(fb, w, cam, t);
  drawSimHud(fb, sim, t, true);
  savePng('tutorial', name, fb.color, W, H, 3);
  shots.push({ name, what, tags: { step: sim.step + 1, phase: sim.phase } });
}

function frames(w: World, sec: number, c: Partial<Controls> = {}): void {
  for (let i = 0; i < Math.round(sec / DT); i++) { w.beginFrame(); w.control(w.local, { ...REST, ...c }); w.update(DT); }
}

/** The warship's WEAPONS list, as main.ts makes it (battery, guns, LOCK on the launcher's row). */
function warshipList(w: World): { text: string; color: number }[] {
  const me = w.local, p = me.ship, SHORT = ['LASER', 'CANNON', 'FLAK', 'PLASMA', 'RAIL', 'MISSILE'];
  const out: { text: string; color: number }[] = [];
  for (let bt = 0; bt < 4; bt++) {
    const ms = p.mounts.filter((m) => m.weapon >= 0 && mountBattery(m) === bt);
    if (!ms.length) continue;
    const n = new Map<string, number>();
    for (const m of ms) n.set(SHORT[m.weapon], (n.get(SHORT[m.weapon]) ?? 0) + 1);
    const locked = me.lock !== null && ms.some((m) => m.weapon === W_MISSILE);
    out.push({ text: `${BATTERY_SHORT[bt].padEnd(4)} ${[...n].map(([k, c]) => (c > 1 ? `${c} ${k}` : k)).join(' ')}${locked ? '  LOCK' : ''}`, color: locked ? hex(0xff6a5a) : hex(0xb8c0d8) });
  }
  return out;
}

/** Aboard: the deck as main.ts draws it, the sim's HUD over it (but not over the hacking panel). */
function aboard(w: World, name: string, what: string): void {
  const b = w.local.boarding!, sim = w.tutorial!;
  fb.beginFrame();
  beginUi({ x: -100, y: -100, click: false });
  b.draw(fb, stacks, w.time + sim.time);
  if (!b.busy) drawSimHud(fb, sim, sim.time, true, 0, true);
  savePng('tutorial', name, fb.color, W, H, 3);
  shots.push({ name, what, tags: { step: sim.step + 1, phase: sim.phase } });
}

{
  const w = new World(models, stacks);
  w.startSim(STARTERS[1].race, STARTERS[1].cls, FLAGS, []);
  const sim = w.tutorial!, rig = new CameraRig(w.local.ship);
  rig.setMode(1);
  frames(w, 0.8);
  render(w, rig, 's01_helm', 'Sim step 1: CRT scanlines and bezel, SIMULATION tag at the top, STEP 1/18 FLY TO THE BEACON with the keyboard hint, the STARHAND announcer typing at the foot, the beacon waypoint.', 1);
  sim.goto(2);
  frames(w, 0.6);
  render(w, rig, 's02_guns', 'Sim step 3: the practice drone ahead as a dithered hologram with cyan HOLO TARGET brackets.');
  sim.goto(3);
  sim.mode = 'touch';
  frames(w, 3.5);
  render(w, rig, 's03_missile_touch', 'Sim step 4 in the shuttle: SIMULATED LAUNCHER line from the announcer, the hint in touch wording.');
  sim.mode = 'pad';
  sim.goto(5);
  frames(w, 6);
  render(w, rig, 's04_roll_pad', 'Sim step 6 after the announcer has finished: only the step and the gamepad hint remain.');
  sim.mode = 'keys';
  // The warship lessons, in the sim's destroyer (the turrets on the beat, the frigate's shields).
  sim.goto(STEPS.indexOf('warship'));
  frames(w, 1.2, { steer: 1 });
  render(w, rig, 's05_warship', 'Warship step 9/18: the cabinet has swapped in a Helios destroyer; TURN A QUARTER CIRCLE - TRY A ROLL, the BONUS ROUND line typing out.');
  w.startManeuver(w.local, 'roll', 1);
  sim.goto(STEPS.indexOf('turrets'));
  const d = (): Ship => sim.drone!;
  frames(w, 2.2, { fire: true, aimX: d().x, aimY: d().y, aimValid: true });
  render(w, rig, 's06_turrets', 'Turrets step 10: the holo frigate off the starboard bow in HOLO TARGET brackets, the destroyer firing on it, HIT HER WITH TWO BATTERIES 1/2 (STBD), the WEAPONS list lower left.', 0.4, warshipList(w));
  sim.goto(STEPS.indexOf('lock'));
  frames(w, 2.5, { aimX: d().x, aimY: d().y, aimValid: true });
  render(w, rig, 's07_lock', 'Lock step 12: the frigate on the beam, LOCK HER AND LAUNCH (LOCKED - LAUNCH once the tone has gone), the WEAPONS list reading LOCK on the PD row.', 0.4, warshipList(w));
  sim.goto(STEPS.indexOf('shields'));
  frames(w, 1.4, { fire: true, aimX: d().x, aimY: d().y, aimValid: true });
  render(w, rig, 's08_shields', 'Shields step 13: KNOCK DOWN HER SHIELDS with the percentage left.', 0.4, warshipList(w));
  sim.goto(STEPS.indexOf('board'));
  frames(w, 0.4);
  render(w, rig, 's09_board', 'Board step 14: the frigate brought alongside the destroyer, shields down, BOARD THE FRIGATE and the board prompt.');
  // Aboard the training deck.
  w.beginBoard(w.local, w.local.boardPrompt ?? d());
  frames(w, 6);
  const b = w.local.boarding!;
  const deck = (n: number, cmd: Partial<FootCommand> = {}): void => { for (let i = 0; i < n; i++) { b.frame(DT, { ...FOOT_REST, ...cmd }); sim.aboard(DT); } };
  deck(100);
  aboard(w, 'd01_deck', 'Deck step 15 aboard the holo frigate: the boarding view, the sim bezel and tag over it, WALK - RUN - FIRE, the announcer at the foot, the breath bar top left.');
  const bi = b as unknown as { me: { x: number; y: number }; doors: { x: number; y: number; locked: boolean }[]; hack: { seq: number[]; idx: number } | null };
  sim.goto(STEPS.indexOf('use'));
  const door = bi.doors.find((q) => q.locked)!;
  bi.me.x = door.x + 8; bi.me.y = door.y;
  deck(40);
  aboard(w, 'd02_use', 'Use step 16: by the bridge door, its padlock badge, HACK THE LOCKED DOOR and the line about the icons.');
  deck(1, { use: true });
  deck(10);
  aboard(w, 'd03_hack', 'The hacking panel open at the door (the sim HUD steps aside while it is up).');
  for (let f = 0; f < 60 && bi.hack; f++) deck(1, f % 2 ? {} : { key: bi.hack.seq[bi.hack.idx] });
  sim.goto(STEPS.indexOf('capture'));
  deck(90);
  aboard(w, 'd04_capture', 'Capture step 17: TAKE THE BRIDGE - CREW LEFT 2, and the rule: the bridge AND every crewman.');
  // Leaving from aboard: the card.
  sim.leave();
  sim.cardT = 2.5;
  fb.beginFrame();
  beginUi({ x: -100, y: -100, click: false });
  drawSimCard(fb, sim, 3.3, false);

  savePng('tutorial', 'c01_card_left', fb.color, W, H, 3);
  shots.push({ name: 'c01_card_left', what: 'The SIMULATION COMPLETE card after leaving early, aboard at step 17: LEFT AT STEP 17 OF 18, ROOKIE, time, hits, score, the quip, ENTER - LAUNCH FOR REAL.', tags: {} });
}
{
  // A finished run's card.
  const w = new World(models, stacks);
  w.startSim(STARTERS[0].race, STARTERS[0].cls, FLAGS, []);
  const sim = w.tutorial!;
  sim.goto(STEPS.indexOf('airlock'));
  sim.hits = 9;
  sim.time = 248;
  sim.offDeck();
  sim.cardT = 2.5;
  fb.beginFrame();
  beginUi({ x: -100, y: -100, click: false });
  drawSimCard(fb, sim, 3.25, true);
  savePng('tutorial', 'c02_card_ace', fb.color, W, H, 3);
  shots.push({ name: 'c02_card_ace', what: `The card after a finished run: ${sim.rank}.`, tags: {} });
}

{
  // On foot by touch and by pad, at a phone's size (480 x 216: a 2400 x 1080 phone, core/controls.ts fitScale).
  const PW = 480, PH = 216;
  fb.resize(PW, PH);
  const w = new World(models, stacks);
  w.startSim(STARTERS[2].race, STARTERS[2].cls, FLAGS, []);
  const sim = w.tutorial!, rig = new CameraRig(w.local.ship);
  rig.setMode(1);
  sim.goto(STEPS.indexOf('board'));
  frames(w, 0.4);
  w.beginBoard(w.local, w.local.boardPrompt ?? sim.drone!);
  frames(w, 6);
  const b = w.local.boarding!;
  const bi = b as unknown as { me: { x: number; y: number }; doors: { x: number; y: number; locked: boolean }[]; hack: { seq: number[]; idx: number } | null; crew: { x: number; y: number }[] };
  const deck = (n: number, cmd: Partial<FootCommand> = {}): void => { for (let i = 0; i < n; i++) { b.frame(DT, { ...FOOT_REST, ...cmd }); sim.aboard(DT); } };
  const pad = new TouchPad();
  pad.lastTouch = 0;
  /** The deck as main.ts draws it on a touch screen: the sim's HUD a row down, the controls over all. */
  const phone = (name: string, what: string, lefty: boolean, f: Partial<TouchFrame> = {}): void => {
    pad.layout(fb.width, fb.height, { lefty, chat: false, context: '', contextY: 0, deck: true });
    b.controls = sim.mode = 'touch';
    b.insetL = lefty ? deckColumn(pad) : 0;
    fb.beginFrame();
    beginUi({ x: -100, y: -100, click: false });
    b.draw(fb, stacks, w.time + sim.time);
    if (!b.busy) drawSimHud(fb, sim, sim.time, true, 12, true, deckColumn(pad));
    const tf: TouchFrame = { stick: null, stickBase: null, aim: null, fire: false, held: new Set(), taps: [], flick: null, double: false, zoom: 1, rotate: 0, select: null, spots: [], ...f };
    drawTouchHud(fb, pad, tf, { now: 0.5, lit: new Set(b.usable ? ['use' as const] : []), topOnly: b.busy });
    savePng('tutorial', name, fb.color, fb.width, fb.height, 3);
    shots.push({ name, what, tags: { step: sim.step + 1, phase: sim.phase, controls: 'touch', lefty } });
  };
  deck(100);
  phone('t01_deck_touch', 'Phone (480x216), touch, deck step 15: the stick held (thumb pushed up and right), FIRE and USE down the right edge, MENU along the top, the sim tag a row down under it, the touch hint. Nothing may overlap the status panel, the minimap, the feed or the prompt.',
    false, { stickBase: { x: 86, y: 140, tx: 96, ty: 126 } });
  (b as unknown as { titleT: number }).titleT = 9;
  sim.goto(STEPS.indexOf('use'));
  const door = bi.doors.find((q) => q.locked)!;
  bi.me.x = door.x + 8; bi.me.y = door.y;
  deck(40);
  phone('t02_use_touch', 'Phone, touch, use step 16: by the locked door, the prompt USE - HACK DOOR, the USE button lit.', false);
  deck(1, { use: true });
  deck(10);
  phone('t03_hack_touch', 'Phone, touch: the hacking panel open, its arrows to tap, TAP THE ARROWS - MENU CANCELS; only MENU shows of the controls.', false);
  for (let f = 0; f < 60 && bi.hack; f++) deck(1, f % 2 ? {} : { key: bi.hack.seq[bi.hack.idx] });
  sim.goto(STEPS.indexOf('capture'));
  deck(90);
  phone('t04_capture_lefty', 'Phone, touch, left-handed, capture step 17: FIRE (held) and USE down the LEFT edge, the feed moved right of them, the stick on the right.',
    true, { held: new Set(['fire' as const]), stickBase: { x: 400, y: 140, tx: 388, ty: 140 } });
  b.controls = sim.mode = 'pad';
  fb.beginFrame();
  beginUi({ x: -100, y: -100, click: false });
  b.draw(fb, stacks, w.time + sim.time);
  drawSimHud(fb, sim, sim.time, true, 0, true);
  savePng('tutorial', 't05_capture_pad', fb.color, PW, PH, 3);
  shots.push({ name: 't05_capture_pad', what: 'Phone size, a game pad: the capture step, its hint in pad wording (X AT THE BRIDGE CONSOLE), no touch controls.', tags: { controls: 'pad' } });
  // A narrower phone (16:9, 384 x 216): the announcer's panel narrows to keep clear of FIRE and USE.
  fb.resize(384, PH);
  sim.mode = 'touch';
  sim.goto(STEPS.indexOf('use'));
  deck(30);
  phone('t06_narrow_touch', 'Narrow phone (384x216), touch, use step 16 with the announcer talking: its panel must stay clear of FIRE and USE at the right edge.', false);
  fb.resize(W, H);
}

saveManifest('tutorial', shots);
console.log(`${shots.length} pictures in gallery/tutorial`);
