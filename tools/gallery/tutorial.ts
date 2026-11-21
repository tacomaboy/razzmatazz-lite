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
import { World, type Controls } from '../../src/game/world';
import { Arcade } from '../../src/ui/arcade';
import { STARTERS } from '../../src/ui/opening';
import { beginUi, drawObjective } from '../../src/ui/menus';
import { drawHud } from '../../src/ui/hud';
import { drawSimCard, drawSimHud, drawSimView } from '../../src/ui/simHud';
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

function render(w: World, rig: CameraRig, name: string, what: string, settle = 0.4): void {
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
  });
  beginUi({ x: -100, y: -100, click: false });
  drawObjective(fb, w, cam, t);
  drawSimHud(fb, sim, t, true);
  savePng('tutorial', name, fb.color, W, H, 3);
  shots.push({ name, what, tags: { step: sim.step + 1, phase: sim.phase } });
}

function frames(w: World, sec: number, c: Partial<Controls> = {}): void {
  for (let i = 0; i < Math.round(sec / DT); i++) { w.control(w.local, { ...REST, ...c }); w.update(DT); }
}

{
  const w = new World(models, stacks);
  w.startSim(STARTERS[1].race, STARTERS[1].cls, FLAGS, []);
  const sim = w.tutorial!, rig = new CameraRig(w.local.ship);
  rig.setMode(1);
  frames(w, 0.8);
  render(w, rig, 's01_helm', 'Sim step 1: CRT scanlines and bezel, SIMULATION tag at the top, STEP 1/8 FLY TO THE BEACON with the keyboard hint, the STARHAND announcer typing at the foot, the beacon waypoint.', 1);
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
  sim.leave();
  sim.cardT = 2.5;
  fb.beginFrame();
  beginUi({ x: -100, y: -100, click: false });
  drawSimCard(fb, sim, 3.3, false);
  savePng('tutorial', 'c01_card_left', fb.color, W, H, 3);
  shots.push({ name: 'c01_card_left', what: 'The SIMULATION COMPLETE card after leaving early: ROOKIE, time, hits, score, the quip, ENTER - LAUNCH FOR REAL.', tags: {} });
}
{
  // A finished run's card.
  const w = new World(models, stacks);
  w.startSim(STARTERS[0].race, STARTERS[0].cls, FLAGS, []);
  const sim = w.tutorial!;
  sim.goto(7);
  sim.hits = 9;
  sim.time = 128;
  sim.dockAsked();
  sim.cardT = 2.5;
  fb.beginFrame();
  beginUi({ x: -100, y: -100, click: false });
  drawSimCard(fb, sim, 3.25, true);
  savePng('tutorial', 'c02_card_ace', fb.color, W, H, 3);
  shots.push({ name: 'c02_card_ace', what: `The card after a finished run: ${sim.rank}.`, tags: {} });
}

saveManifest('tutorial', shots);
console.log(`${shots.length} pictures in gallery/tutorial`);
