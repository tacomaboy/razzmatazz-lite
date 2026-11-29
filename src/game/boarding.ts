/**
 * Boarding: the on-foot raid of an enemy capital ship whose shields are down.
 *
 * The pilot enters through an airlock on the flank, walks a deck generated from the
 * hull class and seed (boardingDeck.ts), fights the crew, hacks locked doors and takes
 * out the ship's systems: shoot the engines, shield generator, fire control or reactor
 * to wreck them, or hack the bridge's command console to make her strike her colours.
 * The mode owns its own camera, simulation and HUD; the host only calls update/draw
 * and reads `result` once `done` is set.
 *
 * A boarder is an Avatar. Single player has one and plays exactly as it always did: `update`
 * reads the keys, runs the whole interior and sets `done`. In a session (multiplayer phase 5)
 * a boarded ship has ONE interior on the host, shared by up to four boarders ({ shared: true }):
 * the host's World steps it (`step`) whoever is aboard, each avatar on its own pilot's controls
 * (`control`), and `update` only reads the local player's keys and runs their own screen (the
 * hacking panel, prompts, camera). A guest has a mirror of it ({ mirror: true }), built from the
 * same setup (the deck comes out the same), told its state on entering (`mirrorState`), then
 * events (`mirrorEvent`) and twenty snapshots a second (`mirrorSnap`): it walks its own avatar
 * at once on the local keys and is put right by the host's word, shows everyone else a tenth of a
 * second in the past, and asks the host for anything that changes the ship (`takeRequests`).
 */
import type { FrameBuffer } from '../render/framebuffer';
import type { StackRenderer } from '../render/stack';
import type { Input } from '../core/input';
import type { PromptMode } from './tutorial';
import { makeInstance, type StackInstance, type StackModel } from '../render/stack';
import { Camera, type CamParams, type Ray } from '../render/camera';
import { Particles, drawBeam, projectPoint } from '../render/particles';
import { outlinePass } from '../render/post';
import { hex, mix, PAL } from '../render/color';
import { worldBeat } from '../render/worldBeat';
import { drawText, drawTextScaled, fillRect, shadeRect, textWidth } from '../ui/font';
import { BAYER4, DEG, TAU, clamp, damp, dampAngle, wrapAngle } from '../core/math';
import { mulberry32 } from '../core/noise';
import { sfx, type SfxName } from '../audio/sound';
import { BPM } from '../audio/music';
import { modelId } from './races';
import { ARMORS, CELL_PICKUP, GUNS, SUIT_DRAW, battCap, defaultGear, type Gear } from './gear';
import { voxelFootprint } from './shipModels';
import { MASSIVE_LOOT } from './titans';
import {
  ACCENT, B_FREE, B_MACHINE, FLOOR_Z, K_AIRLOCK, K_ARMOURY, K_BRIDGE, K_CORRIDOR, K_ENGINES, K_REACTOR, K_SHIELDS, K_WEAPONS,
  DECK_MASSIVE, T_DOOR, T_FLOOR, T_VOID, T_WALL, TILE, CHUNK_T, WALL_Z, SUB, SUB_FULL, accentColor, cellOf, wallShape, deckBackground, generateDeck, paintDeck,
  type Deck, type DoorSpot, type Part,
} from './boardingDeck';
import {
  FX_ARC, FX_DEBRIS, FX_FIRE, FX_GOLD, FX_HEAL, FX_RED, FX_SMOKE, FX_SPARK, STYLES, buildCommandConsole, buildDoorLamp, buildDoorLeaf,
  buildEngine, buildFigureSet, buildLocker, buildCell, buildMedkit, buildReactor, buildShadow, buildPilotRing, buildCrewRing, buildCargoPod, buildChargeTap, buildItemCase, buildEmergencyLamp, GOOD_COLORS, buildShields, buildWeapons, mixRGB, muzzleOffset,
  crewLook, pilotLook, scavLook, buildCredits, FIG_SCALE, FIG_SIZE, PERSON_SCALE, STRIDE, WALK_FRAMES,
  type FigureSet, type MachinePalette,
} from './boardingArt';
import { G_RESIN } from './economy';
import { K_HEART, K_LARDER, K_MOUTH, K_NEST, K_TUNNEL, generateHive, hiveCapZ, paintHive } from './hiveDeck';
import {
  BUG_CRAWLER, BUG_GUARDIAN, BUG_QUEEN, BUG_SPITTER, buildBugSet, buildChargeNode, buildClutch, buildCocoon, buildGrowth, buildMembrane, buildMembraneRim, buildRelic,
  hivePalette, type HivePalette,
} from './hiveArt';
import type { PlanetKind } from '../world/sector';
import { CHARGE_COOL, CHARGE_FILL, CHARGE_REACH, CHARGE_WIND, LOW_BATT, chargeDistances, nearestCharge, openDoor } from './charge';

export type ShipSystem = 'engines' | 'shields' | 'weapons' | 'reactor' | 'bridge';

export interface BoardingSetup {
  race: number;
  cls: number;
  label: string;
  seed: number;
  /** Systems already knocked out on an earlier raid (their machines are wrecked; nothing to do there). */
  down: ShipSystem[];
  /** 0..1, how battered the hull is: thins out the crew a little and adds fires/sparks. */
  damage: number;
  /** A dead ship found adrift: no power, no crew of her own. */
  derelict?: boolean;
  /** Derelicts: name of a quest item hidden aboard (e.g. 'BLACK BOX'); omitted = none. */
  item?: string;
  /** Derelicts: lines of the ship's last log, shown when the pilot uses the bridge console. */
  log?: string[];
  /** Derelicts: 0..1 how picked-over she is (1 = already stripped: few lockers left, less in them). */
  stripped?: number;
  /**
   * In a session: the size of the party she saw alongside when she was boarded (1..4). Her crew
   * musters to match: more of them, more heavies, a little tougher (generateDeck, crewHp).
   */
  party?: number;
  /** A titan or a massive derelict (titans.ts): the largest deck there is, and (a derelict) richer pickings. */
  massive?: boolean;
  /** Single player: the boarder's gear (gear.ts; omitted: the default). In a session each boarder brings theirs (join). */
  gear?: Gear;
  /**
   * The flight school's training deck (tutorial.ts): two crewmen, the bridge behind one locked door,
   * nothing to loot, machines that only flash, and a boarder who is never hurt. Single player only.
   */
  sim?: boolean;
  /**
   * The hive under a hive world (docs/planet-plan.md 3.2; hiveDeck.ts) instead of a ship: a cave from the
   * seed, bugs for crew, membranes for doors, clutches for machines, cocoons for lockers and, if `item` is
   * named, the relic in the heart. None of a ship's parts (systems, bridge, reactor, capture) exist in it.
   * `count` and `hp` are bugsScale's (difficulty, threat and party), worked out by the world so a mirror
   * builds the same brood; `brood`: the queen is in the heart.
   */
  hive?: { kind: PlanetKind; item?: string; brood: boolean; count: number; hp: number };
}

export interface BoardingResult {
  destroyed: ShipSystem[];
  captured: boolean;
  overload: boolean;
  died: boolean;
  kills: number;
  loot: number;
  /** The quest item named in setup.item was picked up. */
  item: boolean;
  /** Trade goods found in cargo pods: [good index 0..5, quantity] pairs. */
  cargo: [number, number][];
}

/** One frame of a boarder's controls on foot (what a guest sends the host). */
export interface FootControls {
  /** Which way to walk (a unit vector, or zero). */
  ix: number;
  iy: number;
  sprint: boolean;
  fire: boolean;
  /** The gun is aimed at (aimX, aimY) on the deck; without it the boarder faces the way they walk. */
  aim: boolean;
  aimX: number;
  aimY: number;
  /** At a lock or a console (or reading): standing still, facing the aim point. */
  busy: boolean;
  /** USE held down (at a charging point the battery fills while it is; charge.ts). */
  hold?: boolean;
}

/** A frame of the local player's input: the controls, and the keys that act once. */
export interface FootCommand extends FootControls {
  /** E. */
  use: boolean;
  /** A hacking key: 0 up, 1 right, 2 down, 3 left (-1: none). */
  key: number;
  esc: boolean;
}

export const FOOT_REST: FootCommand = { ix: 0, iy: 0, sprint: false, fire: false, aim: false, aimX: 0, aimY: 0, busy: false, use: false, key: -1, esc: false };

/**
 * A frame of the on-foot controls from a touch screen or a game pad (main.ts reads them; tests make
 * them), folded into the keys' command. Points and directions are on screen (pixels, y down): the deck
 * turns them into floor points, so a guest's FootControls are the same whatever drove them.
 */
export interface FootDevice {
  /** Walk: the direction on screen (a unit vector) and how far the stick is pushed (0..1); null at rest. */
  stick: { x: number; y: number; push: number } | null;
  run: boolean;
  /** Aim at this point on screen (a finger on the deck). */
  aimAt: { x: number; y: number } | null;
  /** Aim this way from the boarder (a pad's right stick). */
  aimDir: { x: number; y: number } | null;
  /** The trigger held. */
  fire: boolean;
  /** With no aim of its own, the shot goes at the nearest crewman in sight (touch FIRE, a pad's trigger alone). */
  assist: boolean;
  use: boolean;
  /** USE held down this frame (a charging point), as opposed to `use`, pressed. */
  useHeld?: boolean;
  /** A hacking key: 0 up, 1 right, 2 down, 3 left (-1: none). */
  key: number;
  /** Back out of a panel (a pad's B; START and the touch MENU are Esc itself). */
  back: boolean;
  /** Where fingers landed on the deck this frame: a hacking pad pressed, else a shot at that spot. */
  taps: { x: number; y: number }[];
}

/** The deck's own hints, by the controls last used (the prompts' key is useKey). */
const HINTS: Record<PromptMode, { use: string; title: string; log: string; hack: string }> = {
  keys: { use: 'E', title: 'WASD MOVE  MOUSE AIM  LMB FIRE  E USE  C VIEW', log: 'E / ESC CLOSE', hack: 'ARROWS/WASD OR CLICK  ESC CANCEL' },
  touch: { use: 'USE', title: 'STICK WALK  PUSH IT FAR TO RUN  TAP OR FIRE  USE', log: 'MENU CLOSES', hack: 'TAP THE ARROWS  MENU CANCELS' },
  pad: { use: 'X', title: 'LEFT STICK WALK  RIGHT STICK AIM  RT FIRE  X USE  Y VIEW', log: 'X / B CLOSE', hack: 'D-PAD ARROWS  B CANCEL' },
};

/** How far the aim assist looks for a crewman (world units), and how wide a pad's aim is pulled to one (radians either side). */
const ASSIST_RANGE = 150, ASSIST_CONE = 0.35;
/** A finger on the hacking panel takes the nearest pad this far outside it (pixels): they are small for a fingertip. */
const PAD_SLOP = 5;

/** What one boarder did and took aboard. */
export interface Tally {
  kills: number;
  loot: number;
  item: boolean;
  cargo: [number, number][];
}

/** A boarder on foot: the single player's, or one of a party's. */
export interface Avatar {
  /** Their pilot's id (0 in single player). */
  id: number;
  name: string;
  /** 0xRRGGBB. */
  color: number;
  x: number;
  y: number;
  yaw: number;
  hp: number;
  suit: number;
  suitT: number;
  stamina: number;
  /** Run out of breath: no sprinting until stamina is back to WIND (without it, sprint flickered on and off at empty). */
  winded: boolean;
  /** Sprinting this frame (what the walk was, for a mirror's replay of it). */
  sprinting: boolean;
  /** Their gear: gun and armour (GUNS, ARMORS), battery capacity and charge left. */
  gun: number;
  armor: number;
  cap: number;
  charge: number;
  /** Seconds the 'battery flat' warning waits before it may be said again. */
  flatT: number;
  /** At a charging point: seconds USE has been held there (0: not charging), the point (-1: none), and a hit taken while charging (no more until USE is let go). */
  tapT: number;
  tapAt: number;
  tapLock: boolean;
  /** Seconds since the charge last flowed into the battery (a mirror trusts its own count for a moment after). */
  tapAgo: number;
  walk: number;
  moving: boolean;
  fireCd: number;
  noiseCd: number;
  lastMx: number;
  lastMy: number;
  dead: boolean;
  deathT: number;
  blast: boolean;
  /** Shared interiors: how they went ('left' through the airlock, 'died'), once they have; the world takes them off the deck. */
  out: '' | 'left' | 'died';
  /** At a lock or a console. */
  busy: boolean;
  set: FigureSet;
  inst: StackInstance;
  ring: StackInstance;
  tally: Tally;
  /** Shared: the controls they are walking on, the last frame of them the host had applied and for how long. */
  ctl: FootControls;
  ack: number;
  held: number;
  /** Shared: what this boarder's guest was last told of each crewman and machine, and how many more snapshots repeat it. */
  sentCrew: Int32Array;
  repCrew: Uint8Array;
  sentMach: string;
  repMach: number;
  /** Mirror: where the host had them, to be drawn between. */
  samples: { t: number; x: number; y: number; yaw: number }[];
}

/** The setup of an interior and how it stands now, for a guest coming aboard (see Boarding.stateWire). */
export interface BoardWire {
  setup: BoardingSetup;
  /** A check that the guest's deck came out as the host's did. */
  sig: number;
  doors: number[];
  mach: number[];
  lockers: number[];
  /** Each charging point's time left coming back up (tenths of a second). */
  taps?: number[];
  pods: number[];
  item: number;
  captured: number;
  over: [number, number];
  alarm: number;
  /** id, kind, value, x*10, y*10. */
  pickups: number[][];
  /** x*10, y*10, yaw*100, state, hp. */
  crew: number[][];
  /** id, name, colour, x*10, y*10, yaw*100, hp, dead, gun, armour, battery capacity, charge. */
  avatars: [number, string, number, number, number, number, number, number, number, number, number, number][];
  /** The hive: each membrane's hp (-1 burst), each clutch's hp, the relic's cut (thousandths; -1 not begun), and whether the heart is awake. */
  hive?: { mem: number[]; clu: number[]; cut: number; woke: number };
}

/** Something that happened aboard, for the guests' mirrors (see Boarding.mirrorEvent). */
export type BoardEvent = (number | string)[];

const GOOD_NAMES = ['FUEL', 'MINERALS', 'WEAPONS', 'MEDICINE', 'CONTRABAND', 'TECH PARTS'];
const SYS: ShipSystem[] = ['engines', 'shields', 'weapons', 'reactor', 'bridge'];
const SYS_LABEL = ['ENGINES', 'SHIELDS', 'WEAPONS', 'REACTOR', 'BRIDGE'];
const SYS_HP = [160, 160, 160, 260];
const SYS_MSG = ['ENGINES DESTROYED - SHE IS DEAD IN SPACE', 'SHIELD GENERATOR DESTROYED', 'FIRE CONTROL DESTROYED - HER GUNS ARE SILENT', 'REACTOR BREACHED - GET OUT!'];

/**
 * The deck's two views, picked with keys 1 and 2 (or C to swap), the touch VIEW button or the pad's Y:
 * straight down, or isometric (turned 45 degrees and tilted). Walking stays screen-relative in both.
 */
export const DECK_VIEWS = ['TOP-DOWN', 'ISOMETRIC'];
const VIEW_YAW = [0, 45 * DEG], VIEW_PITCH = [90 * DEG, 45 * DEG];
const VIEW_STORE = 'razz.deckView';
/** People are drawn as if seen from no higher than this (see Boarding.lean). */
const LEAN_VIEW = 50 * DEG;
/** The view last chosen: kept for the session, and across sessions where the browser keeps storage. */
let deckView = -1;
function savedView(): number {
  if (deckView < 0) {
    let v: string | null = null;
    try { v = localStorage.getItem(VIEW_STORE); } catch { /* no storage (tests, private windows) */ }
    deckView = v === '1' ? 1 : 0;
  }
  return deckView;
}
/** Screen pixels per voxel: fine enough that the deck reads as detail rather than blocks, with plenty of it in view. */
const ZOOM = 2;
/** Bolts fly at the guns' height; people (and so their bodies, reach and hit circles) are FIG_SIZE of their old size. */
const GUN_Z = FLOOR_Z + 7.5 * FIG_SIZE;
const R_BODY = 2.2 * FIG_SIZE;
const SPEED = 34;
const SEE = 14 * TILE, NOISE = 18 * TILE, ALARM = 25 * TILE;
/** Crew only open fire within this range (the wide view would otherwise let them shoot from the far side of a hold). */
const FIRE = 11 * TILE;
/** Use reach, from the middle of a locker, door or console: those did not shrink, so half a tile plus a smaller arm. */
const USE = 7;
/** How close two bodies may stand. */
const SPACING = 4.4 * FIG_SIZE;
/** Stamina a winded boarder must get back before they can sprint again. */
const WIND = 0.35;
/** The chance a locker with credits in it keeps a battery cell too. */
const CELL_ODDS = 0.3;
/** Near a hull breach (within VAC_R tiles) life support draws VAC_DRAW charge a second. */
const VAC_R = 3.5, VAC_DRAW = 1.5;

// Crew by type: guard, heavy, officer; then the hive's bugs (hiveArt.ts): crawler, spitter, guardian, queen.
// A bug's "tele" is its wind-up (a bite's rear-up, a spit, a guardian's charge) and its "dmg" the bite's or the glob's.
const C_HP = [30, 80, 45, 34, 42, 120, 420];
const C_SPEED = [22, 15, 20, 31, 18, 17, 13];
const C_TELE = [0.45, 0.55, 0.35, 0.4, 0.6, 0.55, 0.7];
const C_CD = [1.5, 2.5, 1.2, 0.9, 2.2, 2.6, 2.4];
const C_DMG = [8, 9, 12, 9, 8, 16, 12];
const C_SPREAD = [0.09, 0.13, 0.035, 0, 0.08, 0, 0.16];
const C_BURST = [1, 3, 1, 1, 1, 1, 3];
/** What a bug's kill pays its killer (credits: the bounty on it). */
const C_BOUNTY = [0, 0, 0, 15, 25, 60, 400];

const ST_IDLE = 0, ST_COMBAT = 1, ST_SEARCH = 2, ST_SURRENDER = 3, ST_DEAD = 4;
/** A bug not yet out: an egg in a clutch, or burrowed in the heart's wall. Not drawn, does nothing until it hatches. */
const ST_EGG = 5;

const WHITE = hex(PAL.white), GOLD = hex(PAL.gold), CYAN = hex(PAL.cyan), ALERT = hex(PAL.alert), INK = hex(PAL.ink);
const DIM = hex(0x7c86a8), GREEN = hex(0x7cf08a), PANEL = hex(0x10131f), ORANGE = hex(0xff9a6a);
const BOLT_SHADOW = hex(0x0c0e16);
/** A spitter's glob of acid (the space bugs' colours, bugs.ts). */
const ACID_CORE = hex(0xe8ff8a), ACID_GLOW = hex(0x6fd83a);
/** What each room kind is called on its name card (index: room kind). */
const ROOM_NAME = ['ENGINE ROOM', 'SHIELD GENERATOR', 'FIRE CONTROL', 'REACTOR', 'BRIDGE', 'AIRLOCK', 'CREW QUARTERS', 'CARGO HOLD', 'MESS HALL', 'ARMOURY', 'CORRIDOR', 'THE MOUTH', 'TUNNELS', 'EGG CHAMBER', 'LARDER', 'THE HEART'];
/** The hive's chambers' lines (index: room kind - K_MOUTH). */
const HIVE_HINT = ['DAYLIGHT - YOUR WAY OUT', '', 'SHOOT THE CLUTCHES BEFORE THEY HATCH', 'CUT THE COCOONS OPEN', ''];
/** The hive's chambers' name-card colours. */
const HIVE_ACCENT = [0xffe8b0, 0xb0b8d0, 0xb8ff4a, 0xe0a060, 0xff6ab0];
/** And the line under it: what the room's machine is for, while it still runs. */
const ROOM_HINT = [
  'WRECK THE ENGINES AND SHE CANNOT RUN', 'WRECK THE GENERATOR AND HER SHIELDS FALL', 'WRECK FIRE CONTROL AND HER GUNS GO QUIET',
  'BREACH THE CORE - THEN RUN FOR THE AIRLOCK', 'HACK THE CONSOLE, THEN BEAT HER CREW TO TAKE HER', 'YOUR SHIP IS DOCKED HERE - YOUR WAY OUT',
];
/** The boarding tube: how far it reaches out from the hull, and its half-width (world units). */
const TUBE_LEN = 2.4 * TILE, TUBE_HALF = 0.9 * TILE;
/**
 * The tube's and the pilot's ship's colours: outline, plate, tube highlight, rib, lit rim, seam,
 * window, gold stripe, hazard yellow, beacon, guide light, engine glow core, engine glow.
 */
const DOCK_COLS = [0x12141c, 0x4a5468, 0x8a94aa, 0x2c323e, 0x9aa4bc, 0x363d4e, 0x8ff0ff, 0xd8a840, 0xffd23a, 0x40ff70, 0x7cf08a, 0xfff0c0, 0xff9a3a].map(hex);

interface Crew {
  type: number;
  x: number;
  y: number;
  yaw: number;
  hp: number;
  set: FigureSet;
  inst: StackInstance;
  home: number;
  state: number;
  path: Int32Array;
  pathLen: number;
  pathI: number;
  wait: number;
  think: number;
  sees: boolean;
  seeT: number;
  lastX: number;
  lastY: number;
  fire: number;
  tele: number;
  burst: number;
  burstT: number;
  strafe: number;
  strafeT: number;
  alert: number;
  hitT: number;
  walk: number;
  moving: boolean;
  stuckT: number;
  stuckX: number;
  stuckY: number;
  /** The boarder he is after (the nearest he can see, or whoever shot him). */
  tgt: Avatar | null;
  /** Mirror: where the host had him, to be drawn between. */
  samples: { t: number; x: number; y: number; yaw: number }[];
  /** The hive: -1 a bug awake from the start (or any crewman); a clutch's index (an egg in it); -2 burrowed in the heart's wall. */
  egg: number;
  /** An egg that died in its clutch: never drawn. */
  gone: boolean;
  /** A guardian's charge: seconds left of it, and its heading. */
  charge: number;
  chX: number;
  chY: number;
}

interface DoorRt {
  spot: DoorSpot;
  x: number;
  y: number;
  open: number;
  locked: boolean;
  cool: number;
  wait: number;
  leafA: StackInstance;
  leafB: StackInstance;
  lamp: StackInstance;
  /** Derelicts: unpowered doors stuck at this openness (always passable); -1 = working door. */
  stuck: number;
  /** The hive: a resin membrane's hp (shot through at 0), and the nest whose clutches seal it (-1: none, or no longer). */
  hp: number;
  seal: number;
}

interface MachineRt {
  sys: number;
  hp: number;
  wrecked: boolean;
  parts: Part[];
  insts: StackInstance[];
  wreck: StackModel[];
  hitT: number;
  x: number;
  y: number;
  top: number;
}


/** A clutch of eggs in a hive's nest: shot to pieces, or wobbling before an egg hatches. */
interface ClutchRt {
  x: number;
  y: number;
  room: number;
  hp: number;
  burst: boolean;
  inst: StackInstance;
  /** Seconds left of the wobble before the next egg breaks out (0: still), and before another may start. */
  wob: number;
  cool: number;
}

/** A splash of acid on the floor: it burns whoever stands in it. */
interface Puddle {
  x: number;
  y: number;
  t: number;
}
/** How long a splash of acid lasts, how far it reaches and what it does a second. */
const PUDDLE_T = 3, PUDDLE_R = 1.3 * TILE, PUDDLE_DPS = 7;
/** A membrane's and a clutch's health; how long the relic takes to cut free, and how near the cutter must stay. */
const MEMBRANE_HP = 70, CLUTCH_HP = 55, CUT_TIME = 6, CUT_REACH = 3 * TILE;
/** An egg hatches when a boarder comes this near its clutch (and in sight of it), after the wobble. */
const HATCH_R = 4 * TILE, HATCH_WOB = 0.9;
/** A spitter's glob (its bolt's gun): slow, and it splashes. */
const GUN_ACID = -2, ACID_SPEED = 70;
/** How near a shot must pass a bug to hit it (crawler, spitter, guardian, queen): they are wider than people. */
const BUG_R = [2.3, 2.4, 3.2, 5.2];
/** A charging point aboard (charge.ts): where it is drawn, where a boarder stands to use it, and how long until it is back up (0: ready). */
interface TapRt {
  x: number;
  y: number;
  sx: number;
  sy: number;
  inst: StackInstance;
  cool: number;
  /** Seconds left of the hum's beat while a battery fills at it (this machine's own boarder). */
  hum: number;
}

interface LockerRt {
  x: number;
  y: number;
  inst: StackInstance;
  open: boolean;
  credits: number;
  /** Cargo pods: trade good index (lockers: -1). */
  good: number;
}

/** Something lying on the deck to walk over: credits (always taken) or a medkit (taken only when hurt). */
interface Pickup {
  id: number;
  kind: number;
  /** Credits, or the health a medkit gives back. */
  value: number;
  x: number;
  y: number;
  /** Height above the deck while it is still tumbling out of a locker or off a body. */
  h: number;
  vx: number;
  vy: number;
  vh: number;
  inst: StackInstance;
  taken: boolean;
  t: number;
  phase: number;
}

/** A short line of text rising from where something was picked up ("+40 CR"). */
interface Floater {
  x: number;
  y: number;
  amount: number;
  unit: string;
  text: string;
  color: number;
  t: number;
}

const PK_CREDITS = 0, PK_MEDKIT = 1, PK_CELL = 2;
const SOLO = 0, HOST = 1, MIRROR = 2;
/** Sounds a mirror works out from what it is shown (shots in the snapshot, its own avatar's hurts), so they are not sent. */
const DERIVED_SFX: ReadonlySet<string> = new Set(['bGun', 'bGunEnemy', 'bHurt', 'bDoor', 'bCountdown']);
/** What a crewman may see of a boarder's screen in a shared interior (half a view either way): they hold fire beyond it. */
const VIEW_X = 115, VIEW_Y = 70;
/** How far in the past a mirror shows the crew and the other boarders (ms), as space is. */
const B_INTERP = 100;
const MEDKIT_HP = 40;
/** Pickups are taken within this distance of the pilot; landed credits drift to her from MAGNET away. */
const PICK_R = 4.5 * FIG_SIZE, MAGNET = 15 * FIG_SIZE;

interface Hack {
  /** Where the lock is (the boarder faces it). */
  x: number;
  y: number;
  door: number;
  seq: number[];
  idx: number;
  time: number;
  total: number;
  err: number;
}

interface Line {
  text: string;
  color: number;
  t: number;
}

const BOLTS = 96;
const r10 = (v: number): number => Math.round(v * 10);

// --------------------------------------------------------------------------------------------
// Badges: 7x7 pictograms over things aboard, so each reads as what it is on a busy deck
// --------------------------------------------------------------------------------------------

const GLYPHS: Record<string, string> = {
  lock: '..###.. .#...#. .#...#. ####### ###.### ###.### #######',
  open: '..###.. .#...#. .#..... ####### ####### ####### #######',
  cross: '..###.. ..###.. ####### ####### ####### ..###.. ..###..',
  cell: '..###.. .#####. .#...#. .#####. .#####. .#####. .#####.',
  locker: '####### #.....# #.###.# #.....# #.###.# #.....# #######',
  pod: '####### ##...## #.#.#.# #..#..# #.#.#.# ##...## #######',
  star: '...#... ..###.. ####### .#####. ..###.. .##.##. .#...#.',
  guard: '....... ....... #.....# ##...## .##.##. ..###.. ...#...',
  heavy: '####### ####### ####### ####### .#####. ..###.. ...#...',
  officer: '...#... ..###.. ####### .#####. ..###.. .##.##. .#...#.',
  flag: '####... #####.. ####... #...... #...... #...... #......',
  engines: '...#... ..##... ..###.. .####.. .#####. ##.#### .#####.',
  shields: '..###.. .#...#. #..#..# #.###.# #..#..# .#...#. ..###..',
  weapons: '...#... .#####. .#.#.#. ###.### .#.#.#. .#####. ...#...',
  reactor: '##...## ###.### .##.##. ...#... ....... ..###.. ..###..',
  bridge: '####### #.....# #.#.#.# #.....# ####### ..###.. .#####.',
};
const BADGE_BITS: Record<string, Uint8Array> = {};
for (const [k, s] of Object.entries(GLYPHS)) BADGE_BITS[k] = Uint8Array.from(s.replace(/ /g, ''), (ch) => (ch === '#' ? 1 : 0));
const SYS_GLYPH = ['engines', 'shields', 'weapons', 'reactor', 'bridge'];
/** Her crew by type: guard, heavy, officer. */
const CREW_GLYPH = ['guard', 'heavy', 'officer'];

/** A badge centred on (cx, y-bottom): a dark tile with a rim and the pictogram in `col`. */
function badge(fb: FrameBuffer, glyph: string, cx: number, by: number, col: number, rim = col): void {
  const bits = BADGE_BITS[glyph];
  if (!bits) return;
  const x0 = Math.round(cx) - 5, y0 = Math.round(by) - 11;
  if (x0 < -11 || y0 < -11 || x0 > fb.width || y0 > fb.height) return;
  fillRect(fb, x0 + 1, y0, 9, 11, INK);
  fillRect(fb, x0, y0 + 1, 11, 9, INK);
  fillRect(fb, x0 + 1, y0 + 1, 9, 1, rim);
  fillRect(fb, x0 + 1, y0 + 9, 9, 1, rim);
  fillRect(fb, x0 + 1, y0 + 1, 1, 9, rim);
  fillRect(fb, x0 + 9, y0 + 1, 1, 9, rim);
  for (let i = 0; i < 49; i++) if (bits[i]) fillRect(fb, x0 + 2 + (i % 7), y0 + 2 + ((i / 7) | 0), 1, 1, col);
}

/**
 * The flight school's deck (BoardingSetup.sim): a short lesson, not a fight. Two ordinary crewmen,
 * one of them on the bridge (so the console has to be cleared first); the bridge behind a short
 * locked door (so E and a hack come up on the way); and no cargo.
 */
function trainingDeck(d: Deck): void {
  const brg = d.systemRoom[K_BRIDGE];
  const onBridge = d.crew.find((c) => c.room === brg);
  const other = d.crew.find((c) => c.room !== brg && c.room !== d.airlock);
  const keep = [onBridge, other].filter((c): c is (typeof d.crew)[number] => !!c);
  for (const c of keep) c.type = 0;
  d.crew.length = 0;
  d.crew.push(...keep);
  // Every other door opens on its own; the bridge's door (the one nearest the airlock's side, if
  // there are two) takes a four-arrow hack.
  for (const dr of d.doors) dr.locked = false;
  const into = d.doors.filter((dr) => dr.a === brg || dr.b === brg);
  if (into.length) { into[0].locked = true; into[0].hack = 4; }
  d.pods.length = 0;
}

export class Boarding {
  /** True once the pilot has left through the airlock, or is dead and the short death beat has played (single player; a shared interior says it avatar by avatar: Avatar.out). */
  done = false;
  /**
   * What was done aboard. In single player all of it is the one boarder's; in a shared interior the
   * systems, the bridge and the reactor are the ship's (the world applies them as they happen) and
   * each boarder's kills, loot and cargo are on their Avatar.tally.
   */
  readonly result: BoardingResult = { destroyed: [], captured: false, overload: false, died: false, kills: 0, loot: 0, item: false, cargo: [] };
  /** Everyone on the deck (single player: the one boarder). */
  readonly avatars: Avatar[] = [];
  /** Shared: the pilots whose avatars took the bridge and breached the reactor (-1: nobody yet). */
  capturedBy = -1;
  commandOffered = false;
  commandRequested = false;
  reactorBy = -1;
  /**
   * The training deck's evidence for the flight school (setup.sim; tutorial.ts reads it): how far the
   * boarder has walked, the lowest their breath has run, whether they have fired, and whether they
   * have hacked a locked door open.
   */
  readonly drill = { walked: 0, breath: 1, fired: false, door: false };
  /** The local boarder's own ship outside, for their HUD in a session (main.ts fills it in): hull and shield 0..1, hit lately, destroyed. */
  outside: { hull: number; shield: number; fire: boolean; lost: boolean } | null = null;
  /** SOLO, HOST (a shared interior on the session's host) or MIRROR (a guest's picture of one). */
  private readonly mode: number;
  /**
   * The boarder this machine shows and plays. In a shared interior nobody at this machine may be
   * aboard (the host out in space while guests raid): then it is a stand-in at the airlock that
   * is not on the deck (`here` is false) and nothing is drawn or heard.
   */
  private me: Avatar;
  private debugGod: Avatar | null = null;
  private debugBattery: Avatar | null = null;

  debugSuit(id: number, god: boolean, battery: boolean): void {
    const av = this.avatar(id);
    this.debugGod = god ? av : null;
    this.debugBattery = battery ? av : null;
    if (av && battery) av.charge = av.cap;
  }
  private here = false;
  private readonly entry = { x: 0, y: 0, yaw: 0, mx: 0 };
  private pickupSeq = 0;
  /** Shared: events for the guests' mirrors since they were last taken, each with whom it is for (-1: everyone aboard), and the shots fired. */
  private out: { to: number; e: BoardEvent }[] = [];
  private shots: number[][] = [];
  /** Mirror: requests for the host, the controls to send, the frames the host has yet to acknowledge, and the host's clock. */
  private asks: (number | string)[][] = [];
  private footSeq = 0;
  private footMsg: number[] | null = null;
  private pending: { seq: number; vx: number; vy: number; dt: number }[] = [];
  private corrX = 0;
  private corrY = 0;
  private hostMs = 0;
  private lateShots: { at: number; w: number[] }[] = [];
  /** Mirror: a hack's outcome is on its way to the host: no new panel until its answer has had time to come back. */
  private hackWait = 0;
  /** Mirror: the host's deck did not come out as this one did. */
  mismatch = false;

  private readonly setup: BoardingSetup;
  /** Her crew's toughness and firepower against the usual: marines on capital ships, mustered against a party. */
  private readonly hpMul: number;
  private readonly dmgMul: number;
  private readonly race: number;
  private readonly deck: Deck;
  /** The solid ninths of each wall tile (thin walls: see wallShape). */
  private readonly shape: Uint16Array;
  private readonly rnd: () => number;
  /** For looks only (sparks off a hurt machine): kept apart from rnd, so the simulation's draws are as they were. */
  private readonly fxr = mulberry32(0x2f6b1d);
  private readonly down: boolean[];
  private readonly derelict: boolean;
  private readonly pods: LockerRt[] = [];
  private readonly emLamps: { inst: StackInstance; phase: number }[] = [];
  private item: { inst: StackInstance; x: number; y: number; taken: boolean } | null = null;
  private logOpen = false;
  private logT = 0;
  private dark = new Uint8Array(0);
  private readonly lights: number[] = [];

  // Rendering.
  private readonly cam = new Camera();
  /** Which of DECK_VIEWS is up; the camera glides to it. */
  private view = savedView();
  private readonly camP: CamParams = { tx: 0, ty: 0, tz: FLOOR_Z, yaw: VIEW_YAW[this.view], pitch: VIEW_PITCH[this.view], fov: 0, zoom: 2 };
  private camReady = false;
  /** When the last frame was drawn (for the view's glide). */
  private drawT = 0;
  private camX = 0;
  private camY = 0;
  private shake = 0;
  private readonly ray: Ray = { ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: 0 };
  private readonly pp = { sx: 0, sy: 0, zc: 0, scale: 1 };
  private readonly chunks: StackInstance[][] = [];
  private readonly particles = new Particles(3000);
  private readonly lampRed: StackModel;
  private readonly lampGreen: StackModel;
  private readonly consoleModels: StackModel[];

  // Actors and objects.
  private aimX = 0;
  private aimY = 0;
  private readonly crew: Crew[] = [];
  private readonly doors: DoorRt[] = [];
  private readonly machines: MachineRt[] = [];
  private readonly lockers: LockerRt[] = [];
  private readonly taps: TapRt[] = [];
  /** The charging points' looks: [ready, coming back up] by how many segments are lit (a hive: its crystal nodes). */
  private tapModels: StackModel[][] = [[], []];
  /** The nearest charging point from the local boarder by walking distance (-1: none), worked out now and then, and its distance in tiles. */
  private tapNear = -1;
  private tapDist = -1;
  private tapNearT = 0;
  private readonly pickups: Pickup[] = [];
  private readonly medkit: StackModel;
  private readonly cell: StackModel;
  private readonly creditModels: StackModel[];
  private readonly floaters: Floater[] = [];
  private readonly consoleInst: StackInstance;
  private readonly fires: number[] = [];

  // Bolts (struct of arrays).
  private readonly bx = new Float32Array(BOLTS);
  private readonly by = new Float32Array(BOLTS);
  private readonly bvx = new Float32Array(BOLTS);
  private readonly bvy = new Float32Array(BOLTS);
  private readonly blife = new Float32Array(BOLTS);
  private readonly bdmg = new Float32Array(BOLTS);
  private readonly bown = new Uint8Array(BOLTS);
  /** A boarder's bolt: the gun it came from (GUNS; -1 the crew's), for its reach, its look and what it does to machines. */
  private readonly bgun = new Int8Array(BOLTS);
  /** The boarder whose shot it is (a kill and a breached reactor are theirs). */
  private readonly bfrom: (Avatar | null)[] = new Array<Avatar | null>(BOLTS).fill(null);

  // Path finding scratch.
  private readonly prev: Int32Array;
  private readonly queue: Int32Array;
  private readonly stamp: Uint32Array;
  private gen = 1;

  // State.
  private t = 0;
  private titleT = 0;
  private captured = false;
  /**
   * The bridge console is hacked: she is not taken until every one of her crew is down or has
   * surrendered as well (holdout), and then the capture comes at once. `bridgeBy`: who took it.
   */
  bridgeHeld = false;
  private bridgeBy: Avatar | null = null;
  private consoleCool = 0;
  private overT = 0;
  private overTotal = 0;
  private fireSpread = 0;
  private alarmT = 0;
  private hitFlash = 0;
  private revealT = 0;
  private hack: Hack | null = null;
  private readonly pads = new Int16Array(12);
  private padS = 0;
  private prompt = '';
  private promptKind = 0;
  private promptIdx = -1;
  private pointerIn = false;
  private mx = -100;
  private my = -100;
  /** Which controls the hints name (the input last used: tutorial.ts promptMode). */
  controls: PromptMode = 'keys';
  /** A screen column kept clear at the left for the touch buttons (left-handed): the feed moves over. */
  insetL = 0;
  private readonly entered: Uint8Array;
  private readonly seen: Uint8Array;
  private readonly feed: Line[] = [];
  private banner: Line = { text: '', color: 0, t: 0 };
  /** The room this machine's pilot stands in, and when (draw time) they walked into it, for its name card. Draw-side only. */
  private roomAt = -1;
  private roomT0 = -99;
  /** Each crewman's ground ring (red; doubled for a heavy, gold-crowned for an officer), by index into `crew`. */
  private readonly crewRings: StackInstance[] = [];
  private readonly fx = { x: 0, y: 0 };

  private readonly doorBeat: (() => number | null | undefined) | undefined;

  // The hive (setup.hive; null aboard a ship).
  private readonly hive: NonNullable<BoardingSetup['hive']> | null;
  private readonly hivePal: HivePalette | null = null;
  private readonly clutches: ClutchRt[] = [];
  private readonly growths: { inst: StackInstance; phase: number }[] = [];
  private readonly puddles: Puddle[] = [];
  /** The relic's cut: how far along (0..1) once someone has begun it, -1 before. */
  private cut = -1;
  /** Who is cutting it (the nearest boarder within reach this frame), for the credit. */
  private cutBy: Avatar | null = null;
  /** The heart woke when the cut began: seconds since, and until the next bug breaks out of its walls. */
  private woke = 0;
  private wakeT = 0;
  private clutchBurst: StackModel | null = null;
  private relicFreed: StackModel | null = null;
  private memRim: StackModel[] = [];

  constructor(setup: BoardingSetup, opts: { shared?: boolean; mirror?: boolean; doorBeat?: () => number | null | undefined } = {}) {
    this.doorBeat = opts.doorBeat;
    this.setup = setup;
    this.mode = opts.mirror ? MIRROR : opts.shared ? HOST : SOLO;
    this.race = clamp(Math.round(setup.race) || 0, 0, STYLES.length - 1);
    // A derelict is dead throughout: every system counts as already down.
    this.derelict = !!setup.derelict && !setup.hive;
    // The hive is no ship: it has no systems, so every one of them counts as down (nothing to wreck or hack).
    this.hive = setup.hive ?? null;
    this.down = SYS.map((s) => this.derelict || !!this.hive || setup.down.includes(s));
    this.rnd = mulberry32((setup.seed ^ 0x5bd1e995) >>> 0);
    const stripped = clamp(setup.stripped ?? 0, 0, 1);
    // The deck follows the boarded ship's own hull when her voxel model is loaded.
    const cls = clamp(Math.round(setup.cls) || 4, 4, 9);
    const party = this.derelict ? 1 : clamp(Math.round(setup.party ?? 1), 1, 4);
    const hv = this.hive;
    this.hpMul = hv ? clamp(hv.hp || 1, 0.5, 1.5) : this.derelict ? 1 : (setup.massive ? 1.6 : [1, 1, 1.25, 1.35, 1.35, 1.5][cls - 4]) * (1 + 0.1 * (party - 1));
    this.dmgMul = hv ? 0.85 + 0.15 * clamp(hv.count || 1, 0.5, 2) : this.derelict ? 1 : setup.massive ? 1.35 : [1, 1, 1.15, 1.2, 1.2, 1.3][cls - 4];
    // A massive derelict was a great ship's stores: her lockers and pods hold more.
    const haul = this.derelict && setup.massive ? MASSIVE_LOOT : 1;
    // (A titan or a massive derelict gets the largest deck there is: generateDeck's class 10.)
    const d = (this.deck = hv
      ? generateHive(setup.seed >>> 0, party, hv.kind, hv.count || 1, hv.brood)
      : generateDeck(setup.massive ? DECK_MASSIVE : cls, setup.seed >>> 0, clamp(setup.damage || 0, 0, 1), this.down, this.derelict, voxelFootprint(modelId(this.race, cls)), party));
    if (setup.sim && !hv) trainingDeck(d);
    if (hv) this.hivePal = hivePalette(hv.kind);
    this.shape = wallShape(d);
    const st = STYLES[this.race];
    const N = d.W * d.H;
    this.prev = new Int32Array(N);
    this.queue = new Int32Array(N);
    this.stamp = new Uint32Array(N);
    this.entered = new Uint8Array(d.rooms.length);
    this.seen = new Uint8Array(d.rooms.length);
    const bg = deckBackground(this.race);

    // Deck chunks: floor, walls and props share ids so outlines only fall between the three layers.
    const dm = hv ? paintHive(d) : paintDeck(d, this.race);
    for (let cy = 0; cy < dm.ny; cy++)
      for (let cx = 0; cx < dm.nx; cx++) {
        const k = cy * dm.nx + cx;
        const list: StackInstance[] = [];
        [dm.floor[k], dm.walls[k], dm.props[k]].forEach((m, layer) => {
          if (!m) return;
          const inst = makeInstance(m, 1000 + layer);
          inst.x = (cx * CHUNK_T * TILE) + (CHUNK_T * TILE) / 2;
          inst.y = (cy * CHUNK_T * TILE) + (CHUNK_T * TILE) / 2;
          list.push(inst);
        });
        if (list.length) this.chunks.push(list);
      }

    // Figures.
    // Crew in the boarded race's own look (guards, heavies, officers); scavengers on a derelict.
    const stolen = STYLES[(this.race + 1 + Math.floor(this.rnd() * 8)) % 9].trim;
    const sets = this.derelict
      ? [buildFigureSet('scav', scavLook(false, stolen)), buildFigureSet('scav-heavy', scavLook(true, stolen)), buildFigureSet('scav', scavLook(false, stolen))]
      : hv ? [] : [0, 1, 2].map((type) => buildFigureSet(['guard', 'heavy', 'officer'][type], crewLook(this.race, type)));
    // The hive's crew are its bugs.
    if (hv) for (const t of [BUG_CRAWLER, BUG_SPITTER, BUG_GUARDIAN, BUG_QUEEN]) sets[t] = buildBugSet(t);
    // Open space around the hull: a deep tint of the race's darkness, far and near stars.
    {
      const deep = mixRGB(bg, 0x02030a, 0.55);
      this.spaceCols = [hex(deep), hex(mixRGB(deep, 0x0a0c1c, 0.5)), hex(0x3a4058), hex(0x6a7494), hex(0xa8b4d8), hex(0xf0f4ff), hex(mixRGB(st.glow, 0xffffff, 0.4))];
    }
    this.shadow = makeInstance(buildShadow(), 1000);
    this.shadow.z = FLOOR_Z;
    this.shadow.scale = PERSON_SCALE;

    // Doors.

    const panelCol = mixRGB(st.ramp[1], 0x40444c, 0.4);
    const leafLocked = buildDoorLeaf(panelCol, 0xff3030, 0x991010);
    const leafOpen = buildDoorLeaf(panelCol, 0x40ff70, 0x109920);
    const leafDead = buildDoorLeaf(panelCol, st.trim, 0x26262c);
    this.lampRed = buildDoorLamp(0xff3030);
    this.lampGreen = buildDoorLamp(0x40ff70);
    const lampDead = buildDoorLamp(0x2a2a30);
    const hp = this.hivePal;
    const memSealed = hp ? buildMembrane(hp, true) : null, memShut = hp ? buildMembrane(hp, false) : null;
    if (hp) this.memRim = [buildMembraneRim(hp, 'sealed'), buildMembraneRim(hp, 'shut'), buildMembraneRim(hp, 'torn')];

    for (let i = 0; i < d.doors.length; i++) {
      const s = d.doors[i];
      const x = (s.tx + 0.5) * TILE, y = (s.ty + 0.5) * TILE;
      const yaw = s.axis === 0 ? 0 : -Math.PI / 2;
      // (The hive's doors are resin membranes: two leaves of resin, a rim of it on the rock where a door's lamps would be.)
      const sealed = hv ? d.hive!.seal[i] >= 0 : false;
      const leaf = hv ? (sealed ? memSealed! : memShut!) : s.locked ? leafLocked : this.derelict ? leafDead : leafOpen;
      const a = makeInstance(leaf, 1100 + i), b = makeInstance(leaf, 1100 + i);
      const lamp = makeInstance(hv ? this.memRim[sealed ? 0 : 1] : s.locked ? this.lampRed : this.derelict ? lampDead : this.lampGreen, 1050);

      a.yaw = yaw;
      b.yaw = yaw + Math.PI;
      a.z = b.z = FLOOR_Z;
      lamp.x = x;
      lamp.y = y;
      lamp.z = WALL_Z;
      lamp.yaw = s.axis === 0 ? 0 : Math.PI / 2;
      if (hv) {
        // The rim sits on the uneven rock either side of the neck.
        const ox = s.axis === 0 ? 5 : 0, oy = s.axis === 0 ? 0 : 5, seed = d.hive!.capSeed;
        lamp.z = Math.max(hiveCapZ(seed, Math.floor(x - ox), Math.floor(y - oy)), hiveCapZ(seed, Math.floor(x + ox), Math.floor(y + oy))) - 1;
      }
      // Unpowered derelict doors hang stuck somewhere between half and fully open.
      const stuck = this.derelict && !s.locked ? 0.5 + this.rnd() * 0.5 : -1;
      this.doors.push({
        spot: s, x, y, open: Math.max(0, stuck), locked: s.locked, cool: 0, wait: 0, leafA: a, leafB: b, lamp, stuck,
        hp: Math.round(MEMBRANE_HP * this.hpMul), seal: hv ? d.hive!.seal[i] : -1,
      });
    }

    // Machines.
    const mp = (sys: number): MachinePalette => ({
      base: mixRGB(st.ramp[0], 0x202024, 0.4), metal: mixRGB(st.ramp[2], 0x707680, 0.5), light: mixRGB(st.ramp[3], 0xc0c4cc, 0.4), trim: st.trim,
      accent: accentColor(this.race, sys), hot: mixRGB(accentColor(this.race, sys), 0xffffff, 0.55), screen: st.glow,
    });
    for (const ms of d.machines) {
      const pal = mp(ms.sys);
      const wrecked = this.down[ms.sys];
      const insts: StackInstance[] = [], wreck: StackModel[] = [];
      let sx = 0, sy = 0, top = 14;
      ms.parts.forEach((p, k) => {
        let ok: StackModel, bad: StackModel;
        if (ms.sys === K_ENGINES) { ok = buildEngine(pal, false); bad = buildEngine(pal, true); top = 14; }
        else if (ms.sys === K_SHIELDS) { ok = buildShields(pal, false); bad = buildShields(pal, true); top = 19; }
        else if (ms.sys === K_WEAPONS) { const n = Math.max(p.w, p.h); ok = buildWeapons(pal, n === 3 ? 3 : 2, false); bad = buildWeapons(pal, n === 3 ? 3 : 2, true); top = 14; }
        else { ok = buildReactor(pal, p.w, false); bad = buildReactor(pal, p.w, true); top = 17; }
        const inst = makeInstance(wrecked ? bad : ok, 1300 + ms.sys * 8 + k);
        inst.x = (p.tx + p.w / 2) * TILE;
        inst.y = (p.ty + p.h / 2) * TILE;
        inst.z = FLOOR_Z;
        inst.yaw = p.yaw;
        insts.push(inst);
        wreck.push(bad);
        sx += inst.x;
        sy += inst.y;
      });
      const m: MachineRt = { sys: ms.sys, hp: wrecked ? 0 : SYS_HP[ms.sys], wrecked, parts: ms.parts, insts, wreck, hitT: 99, x: sx / insts.length, y: sy / insts.length, top: FLOOR_Z + top };
      this.machines.push(m);
      if (wrecked) for (const inst of insts) this.fires.push(inst.x, inst.y, 0.5);
    }
    const cpal = mp(K_BRIDGE);
    this.consoleModels = [buildCommandConsole(cpal, 'live'), buildCommandConsole(cpal, 'captured'), buildCommandConsole(cpal, 'wrecked')];
    const hasLog = this.derelict && (setup.log?.length ?? 0) > 0;
    this.consoleInst = makeInstance(this.consoleModels[hasLog ? 0 : this.down[K_BRIDGE] ? 2 : 0], 1290);
    this.consoleInst.x = ((d.console % d.W) + 0.5) * TILE;
    this.consoleInst.y = (((d.console / d.W) | 0) + 0.5) * TILE;
    this.consoleInst.z = FLOOR_Z;

    // Lockers and medkits.
    const lockShut = hp ? buildCocoon(hp, false) : buildLocker(mixRGB(st.ramp[1], 0x5a6070, 0.45), st.trim, false);
    const lockOpen = hp ? buildCocoon(hp, true) : buildLocker(mixRGB(st.ramp[1], 0x5a6070, 0.45), st.trim, true);
    this.medkit = buildMedkit();
    this.cell = buildCell();
    this.creditModels = [buildCredits(false), buildCredits(true)];
    const SIDE_YAW = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
    d.lockers.forEach((l, i) => {
      // A picked-over derelict has lost some lockers (left looted) and has less in the rest.
      const gone = this.derelict && this.rnd() < stripped * 0.7;
      const inst = makeInstance(gone ? lockOpen : lockShut, 1400 + i);
      inst.x = (l.tx + 0.5) * TILE + [0, 0, -1.2, 1.2][l.side];
      inst.y = (l.ty + 0.5) * TILE + [-1.2, 1.2, 0, 0][l.side];
      inst.z = FLOOR_Z;
      inst.yaw = SIDE_YAW[l.side];
      const credits = setup.sim ? 0 : this.rnd() < 0.7 ? Math.max(10, Math.round((40 + Math.floor(this.rnd() * 22) * 10) * haul * (1 - 0.6 * stripped) / 10) * 10) : 0;
      if (!gone) this.lockers.push({ x: inst.x, y: inst.y, inst, open: false, credits, good: -1 });
      else this.wreckage.push(inst);
    });
    // Cargo pods: a stripe per good; stripped derelicts have fewer and emptier ones.
    const podOpen = buildCargoPod(0, true);
    const podShut = GOOD_COLORS.map((c) => buildCargoPod(c, false));
    d.pods.forEach((l, i) => {
      // (The training deck carries no cargo: nothing earned in the sim.)
      if (setup.sim) return;
      if (this.derelict && this.rnd() < stripped * 0.7) return;
      const good = Math.floor(this.rnd() * 6);
      const inst = makeInstance(podShut[good], 1450 + i);
      inst.x = (l.tx + 0.5) * TILE + [0, 0, -0.8, 0.8][l.side];
      inst.y = (l.ty + 0.5) * TILE + [-0.8, 0.8, 0, 0][l.side];
      inst.z = FLOOR_Z;
      inst.yaw = SIDE_YAW[l.side];
      const qty = Math.max(1, Math.round((2 + this.rnd() * 6) * (haul > 1 ? 1.6 : 1) * (1 - 0.5 * stripped)));
      this.pods.push({ x: inst.x, y: inst.y, inst, open: false, credits: qty, good });
    });
    this.podOpenModel = podOpen;
    // Charging points: wall taps in the race's colours, or a hive's crystal nodes.
    for (const ready of [true, false]) for (let k = 0; k <= 4; k++)
      this.tapModels[ready ? 0 : 1].push(hp ? buildChargeNode(hp, Math.min(3, k), ready) : buildChargeTap(mixRGB(st.ramp[1], 0x5a6070, 0.4), st.trim, k, ready));
    d.taps.forEach((t, i) => {
      const inst = makeInstance(this.tapModels[0][4], 1700 + i);
      const off = hp ? 1.4 : 2.1;
      // (Drawn a little larger than life: it is a place to find in a hurry.)
      inst.scale = hp ? 1.5 : 1.2;
      inst.x = (t.tx + 0.5) * TILE + [0, 0, -off, off][t.side];
      inst.y = (t.ty + 0.5) * TILE + [-off, off, 0, 0][t.side];
      inst.z = FLOOR_Z;
      inst.yaw = SIDE_YAW[t.side];
      this.taps.push({ x: inst.x, y: inst.y, sx: (t.tx + 0.5) * TILE, sy: (t.ty + 0.5) * TILE, inst, cool: 0, hum: 0 });
    });
    // Derelict extras: the quest item, flickering emergency lamps.
    // (The hive's is the relic, sealed in resin in the heart.)
    if ((this.derelict && setup.item || hv?.item) && d.itemCell >= 0) {
      const inst = makeInstance(hp ? buildRelic(hp, false) : buildItemCase(), 1600);
      inst.x = ((d.itemCell % d.W) + 0.5) * TILE;
      inst.y = (((d.itemCell / d.W) | 0) + 0.5) * TILE;
      inst.z = FLOOR_Z;
      this.item = { inst, x: inst.x, y: inst.y, taken: false };
    }
    if (hp && hv) {
      // The hive's lights: growths on the rock, and its clutches of eggs.
      const crystal = hv.kind === 'crystal' || hv.kind === 'ice';
      const gm = [buildGrowth(hp, crystal, 0), buildGrowth(hp, crystal, 1)];
      this.relicFreed = buildRelic(hp, true);
      this.clutchBurst = buildClutch(hp, true);
      d.lamps.forEach((w, k) => {
        const inst = makeInstance(gm[k & 1], 1060);
        inst.x = ((w % d.W) + 0.5) * TILE;
        inst.y = (((w / d.W) | 0) + 0.5) * TILE;
        inst.z = hiveCapZ(d.hive!.capSeed, Math.floor(inst.x), Math.floor(inst.y)) + 1;
        inst.yaw = k * 1.7;
        this.growths.push({ inst, phase: (k * 0.37) % 1 });
      });
      const cm = buildClutch(hp, false);
      d.hive!.clutches.forEach((c, k) => {
        const inst = makeInstance(cm, 1300 + k);
        inst.x = (c.tx + 0.5) * TILE;
        inst.y = (c.ty + 0.5) * TILE;
        inst.z = FLOOR_Z;
        inst.yaw = (k * 2.1) % TAU;
        this.clutches.push({ x: inst.x, y: inst.y, room: c.room, hp: Math.round(CLUTCH_HP * this.hpMul), burst: false, inst, wob: 0, cool: 0 });
      });
    }
    const emRed = buildEmergencyLamp(0xff3020), emAmber = buildEmergencyLamp(0xffa020);
    for (const w of hv ? [] : d.lamps) {
      const inst = makeInstance(this.rnd() < 0.6 ? emRed : emAmber, 1060);
      inst.x = ((w % d.W) + 0.5) * TILE;
      inst.y = (((w / d.W) | 0) + 0.5) * TILE;
      inst.z = WALL_Z;
      this.emLamps.push({ inst, phase: this.rnd() * 100 });
    }
    this.lockOpenModel = lockOpen;
    for (const c of d.medkits) this.addPickup(PK_MEDKIT, MEDKIT_HP, ((c % d.W) + 0.5) * TILE, (((c / d.W) | 0) + 0.5) * TILE);

    // Crew.
    const crewRings: StackModel[] = [];
    d.crew.forEach((c, i) => {
      const inst = makeInstance(sets[c.type].walk[0], 2000 + i);
      inst.z = FLOOR_Z;
      inst.scale = PERSON_SCALE;
      const x = (c.tx + 0.5) * TILE, y = (c.ty + 0.5) * TILE;
      const cr: Crew = {
        type: c.type, x, y, yaw: this.rnd() * TAU, hp: this.crewHp(c.type), set: sets[c.type], inst, home: c.room, state: ST_IDLE,
        path: new Int32Array(512), pathLen: 0, pathI: 0, wait: 1 + this.rnd() * 4, think: this.rnd() * 0.3, sees: false, seeT: 0,
        lastX: x, lastY: y, fire: 0, tele: 0, burst: 0, burstT: 0, strafe: 1, strafeT: 0, alert: 0, hitT: 99, walk: 0, moving: false,
        stuckT: 0, stuckX: x, stuckY: y, tgt: null, samples: [], egg: hv ? d.hive!.hatch[i] ?? -1 : -1, gone: false, charge: 0, chX: 0, chY: 0,
      };
      if (this.down[K_BRIDGE] && c.room === d.systemRoom[K_BRIDGE]) cr.state = ST_IDLE;
      // Eggs and burrowers are not out yet; the queen is drawn big.
      if (cr.egg !== -1) cr.state = ST_EGG;
      if (c.type === BUG_QUEEN) inst.scale = PERSON_SCALE * 1.7;
      this.crew.push(cr);
      // (A guardian's and the queen's ring is a heavy's, doubled.)
      const rt = c.type === BUG_GUARDIAN || c.type === BUG_QUEEN ? 1 : c.type >= BUG_CRAWLER ? 0 : c.type;
      const ring = makeInstance(crewRings[rt] ??= buildCrewRing(rt), 1990);
      ring.z = FLOOR_Z;
      ring.scale = inst.scale;
      this.crewRings.push(ring);
    });

    // Fires and sparks on a battered hull.
    const nf = Math.round(Math.max(this.derelict ? 0.7 : 0, clamp(setup.damage || 0, 0, 1)) * (4 + d.ci * 2));
    for (let k = 0, guard = 0; k < nf && guard < 400; guard++) {
      const i = Math.floor(this.rnd() * N);
      if (d.tile[i] !== T_FLOOR || d.region[i] === d.airlock) continue;
      this.fires.push(((i % d.W) + 0.3 + this.rnd() * 0.4) * TILE, (((i / d.W) | 0) + 0.3 + this.rnd() * 0.4) * TILE, 0.35);
      k++;
    }

    // The pilot steps in through the hatch.
    const inner = d.hatch - d.hatchDir;
    const ix = inner % d.W, iy = (inner / d.W) | 0;
    this.entry.x = (ix + 0.5) * TILE - d.hatchDir * 2;
    this.entry.y = (iy + 0.5) * TILE;
    this.entry.yaw = d.hatchDir < 0 ? Math.PI / 2 : -Math.PI / 2;
    this.entry.mx = -d.hatchDir;
    this.me = this.newAvatar(0, '', 0, setup.gear);
    if (this.mode === SOLO) {
      // Single player: the one boarder, whose tally is the result itself.
      this.me.tally = this.result;
      this.avatars.push(this.me);
      this.here = true;
    }
    this.camX = this.me.x;
    this.camY = this.me.y;
    this.entered[d.airlock] = 1;
    this.seen[d.airlock] = 1;
  }

  /** A boarder standing just inside the hatch (not yet on the deck's list). */
  private newAvatar(id: number, name: string, color: number, gear: Gear = defaultGear()): Avatar {
    const e = this.entry, slot = this.avatars.length;
    const set = figureFor(this.mode === SOLO ? 0 : color);
    const inst = makeInstance(set.walk[0], 1999 - (slot & 3));
    inst.z = FLOOR_Z;
    inst.scale = PERSON_SCALE;
    inst.x = e.x;
    inst.y = e.y;
    inst.yaw = facing(e.yaw);
    const ring = makeInstance(ringFor(this.mode === SOLO ? 0 : color), 1000);
    ring.z = FLOOR_Z;
    ring.scale = PERSON_SCALE;
    const n = this.crew.length;
    return {
      id, name, color, x: e.x, y: e.y, yaw: e.yaw, hp: 100, suit: 60, suitT: 99, stamina: 1, winded: false, sprinting: false, walk: 0, moving: false, fireCd: 0, noiseCd: 0,
      gun: GUNS[gear.gun] ? gear.gun : 0, armor: ARMORS[gear.armor] ? gear.armor : 0, cap: battCap(gear), charge: clamp(gear.charge, 0, battCap(gear)), flatT: 0, tapT: 0, tapAt: -1, tapLock: false, tapAgo: 99,
      lastMx: e.mx, lastMy: 0, dead: false, deathT: 0, blast: false, out: '', busy: false, set, inst, ring,
      tally: { kills: 0, loot: 0, item: false, cargo: [] }, ctl: { ...FOOT_REST }, ack: -1, held: 0,
      sentCrew: new Int32Array(n), repCrew: new Uint8Array(n), sentMach: '', repMach: 0, samples: [],
    };
  }

  private readonly lockOpenModel: StackModel;
  /** Space behind the hull: two background tones, star brightnesses, a race-tinted bright star. */
  private readonly spaceCols: number[];
  private readonly podOpenModel: StackModel;
  /** Already-looted lockers on a stripped derelict: scenery only. */
  private readonly wreckage: StackInstance[] = [];
  private readonly shadow: StackInstance;

  /** Shared: something the guests' mirrors must hear of (`to`: one boarder's pilot id, or everyone aboard). */
  private ev(e: BoardEvent, to = -1): void {
    if (this.mode === HOST) this.out.push({ to, e });
  }

  /**
   * A sound aboard. In single player it simply plays. In a shared interior it plays here only if
   * this machine's boarder is aboard (and it is theirs, if it is one boarder's own), and goes to the
   * guests it is for; a mirror plays what it works out itself.
   */
  private snd(name: SfxName, av?: Avatar, at?: number): void {
    if (this.mode === SOLO) { sfx(name, { at }); return; }
    if (this.here && (!av || av === this.me)) sfx(name, { at });
    if (this.mode === HOST && !DERIVED_SFX.has(name)) this.ev(['s', name], av ? av.id : -1);
  }

  /**
   * Put a pickup on the deck at (x, y). With `spill` > 0 it is thrown out from there toward `dir` (a heading,
   * spread a little) at about that speed, hops, bounces once or twice and settles.
   */
  private addPickup(kind: number, value: number, x: number, y: number, dir = 0, spill = 0): void {
    const inst = makeInstance(this.pickupModel(kind, value), 1500 + (this.pickups.length % 90));
    inst.scale = FIG_SCALE;
    const a = dir + (this.rnd() - 0.5) * 1.5, s = spill * (0.55 + this.rnd() * 0.7);
    const p: Pickup = {
      id: ++this.pickupSeq, kind, value, x, y, h: spill > 0 ? 3 : 0, vx: Math.sin(a) * s, vy: Math.cos(a) * s, vh: spill > 0 ? 16 + this.rnd() * 10 : 0,
      inst, taken: false, t: 0, phase: this.rnd() * TAU,
    };
    this.pickups.push(p);
    this.placePickup(p);
    if (this.mode === HOST) this.ev(['p+', p.id, kind, value, r10(x), r10(y), r10(p.vx), r10(p.vy), r10(p.vh), r10(p.h), Math.round(p.phase * 100)]);
  }

  private pickupModel(kind: number, value: number): StackModel {
    return kind === PK_MEDKIT ? this.medkit : kind === PK_CELL ? this.cell : this.creditModels[value >= 60 ? 1 : 0];
  }

  /** Mirror: a pickup the host put on the deck, tumbling as it does there. */
  private mirrorPickup(id: number, kind: number, value: number, x: number, y: number, vx: number, vy: number, vh: number, h: number, phase: number): void {
    if (this.pickups.some((p) => p.id === id)) return;
    const inst = makeInstance(this.pickupModel(kind, value), 1500 + (this.pickups.length % 90));
    inst.scale = FIG_SCALE;
    const p: Pickup = { id, kind, value, x, y, h, vx, vy, vh, inst, taken: false, t: 0, phase };
    this.pickups.push(p);
    this.placePickup(p);
  }

  /** Spill a locker's or a body's credits as a few chips (whole tens, or fives for small sums). */
  private spillCredits(total: number, x: number, y: number, dir: number, spread: number, speed: number): void {
    const n = total >= 150 ? 3 : total >= 70 ? 2 : 1;
    const unit = total >= 50 ? 10 : 5;
    let left = total;
    for (let k = 0; k < n; k++) {
      const v = k === n - 1 ? left : Math.max(unit, Math.round((total / n) * (0.7 + this.rnd() * 0.6) / unit) * unit);
      left -= v;
      if (v > 0) this.addPickup(PK_CREDITS, v, x, y, dir + (this.rnd() - 0.5) * spread, speed);
    }
  }

  private placePickup(p: Pickup): void {
    const i = p.inst;
    i.x = p.x;
    i.y = p.y;
    const landed = p.h <= 0 && p.vh === 0;
    i.z = FLOOR_Z + p.h + (landed ? 0.45 + Math.sin(p.t * 3.2 + p.phase) * 0.45 : 0);
    i.yaw = p.phase + p.t * (landed ? 1.3 : 6);
  }

  /** Pickups tumble out and settle; landed credits drift to a nearby boarder; anything in reach is taken (a mirror is told when). */
  private updatePickups(dt: number): void {
    for (const p of this.pickups) {
      if (p.taken) continue;
      p.t += dt;
      if (p.h > 0 || p.vh !== 0) {
        p.vh -= 70 * dt;
        p.h += p.vh * dt;
        if (p.h <= 0) {
          p.h = 0;
          if (p.vh < -8) {
            p.vh = -p.vh * 0.32;
            p.vx *= 0.55;
            p.vy *= 0.55;
          } else {
            p.vh = 0;
            p.vx = p.vy = 0;
          }
        }
        if (p.vx || p.vy) this.move(p, p.vx * dt, p.vy * dt, 1.2);
      } else if (p.kind === PK_CREDITS && p.t > 0.6) {
        // To the nearest boarder in sight.
        let to: Avatar | null = null, bd = MAGNET;
        for (const av of this.avatars) {
          if (av.dead || av.out) continue;
          const d = Math.hypot(av.x - p.x, av.y - p.y);
          if (d < bd && d > 0.5 && this.los(p.x, p.y, av.x, av.y)) { bd = d; to = av; }
        }
        if (to) {
          const dx = to.x - p.x, dy = to.y - p.y, d = bd;
          const sp = Math.min(d / dt, 14 + (MAGNET - d) * 6) * dt;
          this.move(p, (dx / d) * sp, (dy / d) * sp, 1);
        }
      }
      if (this.mode !== MIRROR && p.t > 0.3)
        for (const av of this.avatars) {
          if (av.dead || av.out || Math.hypot(av.x - p.x, av.y - p.y) >= PICK_R) continue;
          this.collect(p, av);
          if (p.taken) break;
        }
      this.placePickup(p);
    }
    for (let i = this.pickups.length - 1; i >= 0; i--) if (this.pickups[i].taken) this.pickups.splice(i, 1);
    for (let i = this.floaters.length - 1; i >= 0; i--) if ((this.floaters[i].t += dt) > 1.4) this.floaters.splice(i, 1);
  }

  private collect(p: Pickup, av: Avatar): void {
    if (p.kind === PK_MEDKIT) {
      // A medkit stays where it is until a boarder actually needs it.
      if (av.hp >= 100) return;
      p.taken = true;
      this.floater(p.x, p.y, this.heal(av, p.value), 'HP', GREEN);
      this.ev(['p-', p.id, av.id]);
      return;
    }
    if (p.kind === PK_CELL) {
      // A battery cell tops up the pack of whoever needs it (a full one leaves it lying for a friend).
      if (av.charge >= av.cap - 1) return;
      p.taken = true;
      const add = Math.min(p.value, av.cap - av.charge);
      av.charge += add;
      this.snd('bMedkit', av);
      this.floater(p.x, p.y, Math.round(add), 'CHARGE', CYAN);
      this.ev(['p-', p.id, av.id]);
      return;
    }
    p.taken = true;
    av.tally.loot += p.value;
    this.snd('pickup', av);
    this.floater(p.x, p.y, p.value, 'CR', GOLD);
    this.fxCollect(p.x, p.y);
    this.ev(['p-', p.id, av.id]);
  }

  private fxCollect(x: number, y: number): void {
    for (let n = 0; n < 8; n++) this.particles.spawn(x, y, FLOOR_Z + 2, (this.rnd() - 0.5) * 16, (this.rnd() - 0.5) * 16, 8 + this.rnd() * 12, 0.45, 1, FX_GOLD, 30, 1);
  }

  /** Announce a pickup; several taken together add up into one rising total. */
  private floater(x: number, y: number, amount: number, unit: string, color: number): void {
    this.ev(['f', r10(x), r10(y), amount, unit, color]);
    const f = unit !== 'CR' ? undefined : this.floaters.find((q) => q.unit === unit && q.t < 0.5 && Math.hypot(q.x - x, q.y - y) < 12);
    if (f) {
      f.amount += amount;
      f.t = 0;
    } else this.floaters.push({ x, y, amount, unit, text: '', color, t: 0 });
    const g = f ?? this.floaters[this.floaters.length - 1];
    g.text = `+${g.amount} ${unit}`;
    if (this.floaters.length > 10) this.floaters.shift();
  }

  // ------------------------------------------------------------------------------------------
  // Grid queries
  // ------------------------------------------------------------------------------------------

  private tileAt(x: number, y: number): number {
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (tx < 0 || ty < 0 || tx >= this.deck.W || ty >= this.deck.H) return -1;
    return ty * this.deck.W + tx;
  }

  /** How open a door counts as for movement, shots and sight (unpowered derelict doors stay passable). */
  private doorOpen(k: number): number {
    const dr = this.doors[k];
    return dr.stuck >= 0 ? 1 : dr.open;
  }

  /** Collision inset of a tile (0 = full tile), or -1 when it can be walked through. */
  private solidInset(i: number): number {
    if (i < 0) return 0;
    const d = this.deck, t = d.tile[i];
    if (t === T_WALL || t === T_VOID) return 0;
    if (t === T_DOOR) return this.doorOpen(d.doorAt[i]) < 0.85 ? 0 : -1;
    if (d.block[i] === B_MACHINE) return 0.3;
    if (d.block[i] !== B_FREE) return 0.7;
    return -1;
  }

  /** The tile a body at this point counts as standing on (a room reaches into the open ninths of its walls). */
  private cellAt(x: number, y: number): number {
    return cellOf(this.deck, this.shape, x, y);
  }

  /**
   * What fills a point at body height: -2 wall or space, a door's index inside its leaves' line, -1 open.
   * Thin walls are solid only in their ninths, and a door only along the line its leaves close on.
   */
  private wallAt(x: number, y: number): number {
    const i = this.tileAt(x, y);
    if (i < 0) return -2;
    const d = this.deck, t = d.tile[i];
    if (t === T_VOID) return -2;
    const lx = x - (i % d.W) * TILE, ly = y - ((i / d.W) | 0) * TILE;
    if (t === T_WALL) {
      const m = this.shape[i];
      if (m === SUB_FULL) return -2;
      const sx = clamp(Math.floor(lx / SUB), 0, 2), sy = clamp(Math.floor(ly / SUB), 0, 2);
      return m & (1 << (sy * 3 + sx)) ? -2 : -1;
    }
    if (t === T_DOOR) {
      const k = d.doorAt[i], u = d.doors[k].axis === 0 ? ly : lx;
      return u >= SUB && u < 2 * SUB ? k : -1;
    }
    return -1;
  }

  /** Whether a bolt stops at this point. */
  private shotStop(x: number, y: number): boolean {
    const w = this.wallAt(x, y);
    if (w === -2) return true;
    if (w >= 0) return this.doorOpen(w) < 0.6;
    const i = this.cellAt(x, y);
    return i >= 0 && this.deck.tile[i] === T_FLOOR && this.deck.cover[i] === 1;
  }

  /** Line of sight on the tile grid (walls and closed doors block). */
  private los(x0: number, y0: number, x1: number, y1: number): boolean {
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
    // Steps of a voxel: a thin wall is only two thick.
    const n = Math.ceil(len);
    for (let k = 1; k < n; k++) {
      const w = this.wallAt(x0 + (dx * k) / n, y0 + (dy * k) / n);
      if (w === -2 || (w >= 0 && this.doorOpen(w) < 0.5)) return false;
    }
    return true;
  }

  /** Move a body with circle collision against walls, closed doors, props and machines (slides along them). */
  private move(o: { x: number; y: number }, dx: number, dy: number, r: number): void {
    o.x += dx;
    this.resolve(o, r);
    o.y += dy;
    this.resolve(o, r);
  }

  private resolve(o: { x: number; y: number }, r: number): void {
    for (let pass = 0; pass < 2; pass++) {
      const tx0 = Math.floor((o.x - r) / TILE), tx1 = Math.floor((o.x + r) / TILE);
      const ty0 = Math.floor((o.y - r) / TILE), ty1 = Math.floor((o.y + r) / TILE);
      for (let ty = ty0; ty <= ty1; ty++)
        for (let tx = tx0; tx <= tx1; tx++) {
          const i = tx < 0 || ty < 0 || tx >= this.deck.W || ty >= this.deck.H ? -1 : ty * this.deck.W + tx;
          const ins = this.solidInset(i);
          if (ins < 0) continue;
          const bx = tx * TILE, by = ty * TILE, t = i < 0 ? T_VOID : this.deck.tile[i];
          if (t === T_WALL && this.shape[i] !== SUB_FULL) {
            // A thin wall: push out of each solid ninth.
            const m = this.shape[i];
            for (let s = 0; s < 9; s++)
              if (m & (1 << s)) this.pushOut(o, r, bx + (s % 3) * SUB, by + ((s / 3) | 0) * SUB, bx + (s % 3 + 1) * SUB, by + (((s / 3) | 0) + 1) * SUB);
          } else if (t === T_DOOR) {
            // A shut door is only its leaves' line across the middle of the tile.
            if (this.deck.doors[this.deck.doorAt[i]].axis === 0) this.pushOut(o, r, bx, by + SUB, bx + TILE, by + 2 * SUB);
            else this.pushOut(o, r, bx + SUB, by, bx + 2 * SUB, by + TILE);
          } else this.pushOut(o, r, bx + ins, by + ins, bx + TILE - ins, by + TILE - ins);
        }
    }
  }

  /** Push a circle out of one box (sliding along it). */
  private pushOut(o: { x: number; y: number }, r: number, x0: number, y0: number, x1: number, y1: number): void {
    const cx = clamp(o.x, x0, x1), cy = clamp(o.y, y0, y1);
    const ex = o.x - cx, ey = o.y - cy, d2 = ex * ex + ey * ey;
    if (d2 >= r * r) return;
    if (d2 > 1e-8) {
      const dd = Math.sqrt(d2);
      o.x += (ex / dd) * (r - dd);
      o.y += (ey / dd) * (r - dd);
    } else {
      // Centre inside the box: leave along the shortest axis.
      const l = o.x - x0, rr = x1 - o.x, b = o.y - y0, tp = y1 - o.y;
      const m = Math.min(l, rr, b, tp);
      if (m === l) o.x = x0 - r;
      else if (m === rr) o.x = x1 + r;
      else if (m === b) o.y = y0 - r;
      else o.y = y1 + r;
    }
  }

  /** Breadth-first path over walkable tiles and unlocked doors; writes tile indices (next..goal) into `out`. */
  private findPath(x0: number, y0: number, x1: number, y1: number, out: Int32Array): number {
    const d = this.deck, W = d.W;
    const s = this.cellAt(x0, y0), g = this.cellAt(x1, y1);
    if (s < 0 || g < 0) return 0;
    const pass = (i: number): boolean => {
      const t = d.tile[i];
      if (t === T_FLOOR) return d.block[i] === B_FREE;
      return t === T_DOOR && !this.doors[d.doorAt[i]].locked;
    };
    if (!pass(g)) return 0;
    const gen = ++this.gen;
    const q = this.queue, prev = this.prev, st = this.stamp;
    let qh = 0, qt = 0;
    q[qt++] = s;
    st[s] = gen;
    prev[s] = -1;
    let found = s === g;
    while (qh < qt && !found) {
      const c = q[qh++];
      const x = c % W, y = (c / W) | 0;
      for (let k = 0; k < 4; k++) {
        const xx = x + (k === 2 ? -1 : k === 3 ? 1 : 0), yy = y + (k === 0 ? -1 : k === 1 ? 1 : 0);
        if (xx < 0 || yy < 0 || xx >= W || yy >= d.H) continue;
        const n = yy * W + xx;
        if (st[n] === gen || !pass(n)) continue;
        st[n] = gen;
        prev[n] = c;
        if (n === g) { found = true; break; }
        q[qt++] = n;
      }
    }
    if (!found) return 0;
    let len = 0;
    for (let c = g; c !== s && c >= 0; c = prev[c]) len++;
    len = Math.min(len, out.length);
    let k = len - 1;
    for (let c = g; c !== s && c >= 0 && k >= 0; c = prev[c]) out[k--] = c;
    return len;
  }

  // ------------------------------------------------------------------------------------------
  // Simulation
  // ------------------------------------------------------------------------------------------

  /**
   * One step of input + simulation. (mx, my) is the pointer in framebuffer pixels, (-100,-100) when
   * outside. `quiet`: the keys are someone else's this frame (a line of chat, a menu over the game).
   * In a shared interior this is only the local boarder's side of it (see `step`).
   */
  update(dt: number, input: Input, mx: number, my: number, quiet = false, device: FootDevice | null = null): void {
    if (this.done) return;
    this.mx = mx;
    this.my = my;
    this.pointerIn = mx > -50 && my > -50;
    if (!quiet && !this.hack) {
      if (input.pressed('Digit1')) this.setView(0);
      else if (input.pressed('Digit2')) this.setView(1);
      else if (input.pressed('KeyC')) this.setView(1 - this.view);
    }
    const cmd = quiet ? FOOT_REST : this.readInput(input);
    this.frame(dt, device && !quiet ? this.withDevice(cmd, device) : cmd);
  }

  /** Switch the deck's view (remembered for next time). */
  setView(v: number): void {
    if (v === this.view) return;
    this.view = deckView = v;
    try { localStorage.setItem(VIEW_STORE, String(v)); } catch { /* kept for the session only */ }
    this.line(`VIEW: ${DECK_VIEWS[v]}`, DIM);
  }

  /** A walk on screen (x right, y up) as a direction on the deck, for the view's turn. */
  private toDeck(c: { ix: number; iy: number }): void {
    const yaw = this.camP.yaw, cs = Math.cos(yaw), sn = Math.sin(yaw), x = c.ix, y = c.iy;
    // Screen right is (cos, -sin) on the deck and screen up (sin, cos).
    c.ix = x * cs + y * sn;
    c.iy = -x * sn + y * cs;
  }

  /**
   * The keys' command with a touch screen's or a pad's frame folded in: the stick walks, the aim and
   * the taps become floor points, a trigger with no aim of its own goes at the nearest crewman in sight.
   */
  withDevice(cmd: FootCommand, d: FootDevice): FootCommand {
    const c = { ...cmd };
    if (d.stick && d.stick.push > 0) { c.ix = d.stick.x; c.iy = -d.stick.y; this.toDeck(c); }
    if (d.run) c.sprint = true;
    if (d.use) c.use = true;
    if (d.useHeld || d.use) c.hold = true;
    if (d.back) c.esc = true;
    if (d.key >= 0) c.key = d.key;
    let tap: { x: number; y: number } | null = null;
    for (const t of d.taps) {
      const k = this.hack ? this.padAt(t.x, t.y, PAD_SLOP) : -1;
      if (k >= 0) c.key = k;
      else tap = t;
    }
    if (this.hack) return c;
    const me = this.me;
    let at: { x: number; y: number } | null = null;
    if (d.aimAt) at = this.floorAt(d.aimAt.x, d.aimAt.y);
    else if (d.aimDir) {
      at = this.aimAlong(d.aimDir.x, d.aimDir.y);
      // A pad's stick is coarse: a crewman near the line it points along takes the shot.
      const dx = at.x - me.x, dy = at.y - me.y, l = Math.hypot(dx, dy) || 1;
      const foe = this.nearestFoe(dx / l, dy / l);
      if (foe) at = { x: foe.x, y: foe.y };
    }
    if (!at && tap) at = this.floorAt(tap.x, tap.y);
    if (!at && d.assist) {
      const foe = this.nearestFoe();
      if (foe) at = { x: foe.x, y: foe.y };
    }
    if (at) { c.aim = true; c.aimX = at.x; c.aimY = at.y; }
    if (d.fire || tap) c.fire = true;
    return c;
  }

  /** The floor point under a screen point (at gun height); before the first frame is drawn, straight off the boarder. */
  private floorAt(sx: number, sy: number): { x: number; y: number } {
    if (this.camReady) {
      const t = this.cam.planeDepthAt(sx + 0.5, sy + 0.5, GUN_Z, this.ray);
      if (!Number.isNaN(t)) return { x: this.ray.ox + this.ray.dx * t, y: this.ray.oy + this.ray.dy * t };
    }
    return { x: this.me.x, y: this.me.y };
  }

  /** A floor point some way from the boarder in a direction on screen (y down). */
  private aimAlong(dx: number, dy: number): { x: number; y: number } {
    const me = this.me, R = 40;
    if (this.camReady && projectPoint(this.cam, me.x, me.y, GUN_Z, this.pp)) {
      const p = this.floorAt(this.pp.sx + dx * R, this.pp.sy + dy * R);
      if (Math.hypot(p.x - me.x, p.y - me.y) > 1) return p;
    }
    // (The camera looks straight down the deck's y: up the screen is +y.)
    return { x: me.x + dx * R, y: me.y - dy * R };
  }

  /** The nearest crewman still fighting, on screen and in the boarder's line of sight; with a direction, only one near it. */
  private nearestFoe(dirX = 0, dirY = 0): Crew | null {
    const me = this.me, cone = Math.cos(ASSIST_CONE), dirOn = dirX !== 0 || dirY !== 0;
    let best: Crew | null = null, bd = ASSIST_RANGE;
    for (const c of this.crew) {
      if (!this.fighting(c)) continue;
      const dx = c.x - me.x, dy = c.y - me.y, d = Math.hypot(dx, dy);
      if (d >= bd || d < 1e-3) continue;
      if (dirOn && (dx * dirX + dy * dirY) / d < cone) continue;
      if (!this.onScreen(c.x, c.y) || !this.los(me.x, me.y, c.x, c.y)) continue;
      best = c;
      bd = d;
    }
    return best;
  }

  /** What the prompts call the use button. */
  private useKey(): string {
    return HINTS[this.controls].use;
  }

  /** The hacking pad under a screen point, or the nearest within `slop` pixels of one (-1: none). */
  private padAt(x: number, y: number, slop: number): number {
    if (this.padS <= 0) return -1;
    let best = -1, bd = Infinity;
    for (let k = 0; k < 4; k++) {
      const px = this.pads[k * 2], py = this.pads[k * 2 + 1];
      const ox = Math.max(px - x, 0, x - (px + this.padS - 1)), oy = Math.max(py - y, 0, y - (py + this.padS - 1));
      const d = Math.hypot(ox, oy);
      if (d <= slop && d < bd) { bd = d; best = k; }
    }
    return best;
  }

  /** The keys and the pointer as one frame's command (the aim point is worked out from the pointer in the turn itself). */
  private readInput(input: Input): FootCommand {
    let ix = 0, iy = 0;
    if (input.down('KeyD') || input.down('ArrowRight')) ix += 1;
    if (input.down('KeyA') || input.down('ArrowLeft')) ix -= 1;
    if (input.down('KeyW') || input.down('ArrowUp')) iy += 1;
    if (input.down('KeyS') || input.down('ArrowDown')) iy -= 1;
    const il = Math.hypot(ix, iy);
    if (il > 0) {
      ix /= il;
      iy /= il;
    }
    const walk = { ix, iy };
    this.toDeck(walk);
    ix = walk.ix;
    iy = walk.iy;
    let key = -1;
    if (input.pressed('ArrowUp') || input.pressed('KeyW')) key = 0;
    else if (input.pressed('ArrowRight') || input.pressed('KeyD')) key = 1;
    else if (input.pressed('ArrowDown') || input.pressed('KeyS')) key = 2;
    else if (input.pressed('ArrowLeft') || input.pressed('KeyA')) key = 3;
    else if (input.mousePressed(0) && this.hack) key = this.padAt(this.mx, this.my, input.source === 'touch' ? PAD_SLOP : 0);
    return {
      ix, iy, sprint: input.down('ShiftLeft') || input.down('ShiftRight'), fire: (this.pointerIn && input.mouseDown(0)) || input.down('Space'),
      aim: this.pointerIn, aimX: NaN, aimY: NaN, busy: false, use: input.pressed('KeyE'), hold: input.down('KeyE'), key, esc: input.pressed('Escape'),
    };
  }

  /**
   * One frame for the local boarder on a command (what `update` makes of the keys; tests hand one in:
   * an `aimX` that is a number aims there, NaN takes the pointer's). Single player: the whole interior
   * moves on. A shared interior: only this boarder's screen and their word to their avatar (the world
   * steps the deck). A mirror: their avatar walks at once, the rest is shown as the host said.
   */
  frame(dt: number, cmd: FootCommand): void {
    if (this.done) return;
    dt = clamp(dt, 0, 0.05);
    const me = this.me;
    if (this.mode !== HOST) this.simClocks(dt);
    this.titleT += dt;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 2.5);
    this.shake = Math.max(0, this.shake - dt * 1.8);
    this.banner.t -= dt;
    for (let i = this.feed.length - 1; i >= 0; i--) if ((this.feed[i].t -= dt) <= 0) this.feed.splice(i, 1);

    if (this.mode === SOLO) {
      if (me.dead) {
        me.deathT += dt;
        if (me.deathT >= 2) {
          this.result.died = true;
          this.done = true;
        }
      } else this.localTurn(dt, cmd);
      this.simulate(dt);
    } else if (this.mode === HOST) {
      if (this.here && !me.dead && !me.out) this.localTurn(dt, cmd);
    } else {
      this.footMsg = null;
      this.hackWait = Math.max(0, this.hackWait - dt);
      if (this.here && !me.dead) this.localTurn(dt, cmd);
      else if (me.dead) me.deathT += dt;
      this.mirrorOthers(dt);
      this.simulate(dt);
    }

    // Camera follow with a little lead toward the aim.
    const lx = clamp((this.aimX - me.x) * 0.15, -10, 10), ly = clamp((this.aimY - me.y) * 0.15, -8, 8);
    const useLead = (this.pointerIn || (cmd.aim && !Number.isNaN(cmd.aimX))) && !me.dead && !this.hack;
    this.camX = damp(this.camX, me.x + (useLead ? lx : 0), 7, dt);
    this.camY = damp(this.camY, me.y + (useLead ? ly : 0), 7, dt);

    // The nearest charging point by walking distance, now and then (the HUD points the way to it when the battery runs low).
    this.tapNearT -= dt;
    if (this.tapNearT <= 0 && this.taps.length) {
      this.tapNearT = 0.5;
      const ds = chargeDistances(this.deck, this.deck.taps, me.x, me.y, (i) => this.passable(i));
      this.tapNear = nearestCharge(ds, this.taps.map((t) => t.cool <= 0));
      this.tapDist = this.tapNear >= 0 ? ds[this.tapNear] : -1;
    }

    // Rooms are revealed on the minimap as they are entered and spotted.
    const here = this.cellAt(me.x, me.y);
    if (here >= 0 && this.deck.region[here] >= 0) {
      this.entered[this.deck.region[here]] = 1;
      this.seen[this.deck.region[here]] = 1;
    }
    this.revealT -= dt;
    if (this.revealT <= 0) {
      this.revealT = 0.3;
      this.deck.rooms.forEach((rm, r) => {
        if (this.seen[r]) return;
        const x = rm.cx * TILE, y = rm.cy * TILE;
        if (Math.hypot(x - me.x, y - me.y) < SEE && this.los(me.x, me.y, x, y)) this.seen[r] = 1;
      });
    }
  }

  /**
   * Shared: one step of the deck for everyone aboard, whoever is watching (the session's host calls
   * it from the world's update): each avatar on the controls it was last given, then the crew, the
   * doors, the shots and the reactor.
   */
  step(dt: number): void {
    if (this.mode !== HOST) return;
    dt = clamp(dt, 0, 0.05);
    this.simClocks(dt);
    // (Nobody listening: the events are not kept for ever.)
    if (this.out.length > 600) this.out.splice(0, this.out.length - 600);
    if (this.shots.length > 200) this.shots.splice(0, this.shots.length - 200);
    for (const av of this.avatars) {
      if (av.out) continue;
      if (av.dead) {
        av.deathT += dt;
        if (av.deathT >= 2) av.out = 'died';
        continue;
      }
      av.held += dt;
      this.stepAvatar(av, av.ctl, dt, av.ctl.busy);
      this.pose(av, dt);
    }
    this.simulate(dt);
  }

  /** The deck's own clocks. */
  private simClocks(dt: number): void {
    this.t += dt;
    this.alarmT = Math.max(0, this.alarmT - dt);
    for (const av of this.avatars) av.noiseCd -= dt;
    this.consoleCool = Math.max(0, this.consoleCool - dt);
    for (const t of this.taps) t.cool = Math.max(0, t.cool - dt);
  }

  /** Somebody is on their feet aboard. */
  private get anyone(): boolean {
    for (const av of this.avatars) if (!av.dead && !av.out) return true;
    return false;
  }

  /** The reactor's countdown, the doors, the crew, the shots and the fires. */
  private simulate(dt: number): void {
    if (this.result.overload && this.anyone) {
      const overSec = Math.ceil(this.overT);
      this.overT -= dt;
      if (Math.ceil(this.overT) !== overSec) this.snd('bCountdown');
      if (this.here) this.shake = Math.max(this.shake, 0.25 + 0.5 * (1 - this.overT / this.overTotal));
      this.fireSpread -= dt;
      if (this.fireSpread <= 0 && this.fires.length < 150) {
        this.fireSpread = 0.35;
        const m = this.machines.find((q) => q.sys === K_REACTOR)!;
        const rad = (2 + (this.overTotal - this.overT) * 0.6) * TILE;
        const a = this.rnd() * TAU, r = this.rnd() * rad;
        const i = this.tileAt(m.x + Math.cos(a) * r, m.y + Math.sin(a) * r);
        if (i >= 0 && this.deck.tile[i] === T_FLOOR) this.fires.push(m.x + Math.cos(a) * r, m.y + Math.sin(a) * r, 0.6);
      }
      // She goes up: everyone still aboard goes with her (a mirror waits for the host to say so).
      if (this.overT <= 0) {
        if (this.mode === MIRROR) this.overT = 0;
        else for (const av of this.avatars) if (!av.dead && !av.out) this.kill(av, true);
      }
    }

    this.updateDoors(dt);
    if (this.mode === MIRROR) {
      this.mirrorCrew(dt);
      if (this.hive) {
        // (The hive as a mirror sees it: the clutches wobble out their time, the acid fades; the host says the rest.)
        for (const cl of this.clutches) cl.wob = Math.max(0, cl.wob - dt);
        this.updatePuddles(dt);
      }
    } else {
      this.updateCrew(dt);
      if (this.hive) this.updateHive(dt);
      // The bridge is held and the last of her crew has fallen: she is taken.
      if (this.bridgeHeld && !this.captured && this.holdout() === 0) this.capture(this.bridgeBy && this.avatars.includes(this.bridgeBy) ? this.bridgeBy : this.avatars.find((a) => !a.dead && !a.out) ?? this.me);
    }
    this.updateBolts(dt);
    this.updateFx(dt);
    this.particles.update(dt, () => FLOOR_Z);
  }

  /** The local boarder's turn: the aim, the log or the hacking panel if one is open, else their controls; then what E does. */
  private localTurn(dt: number, cmd: FootCommand): void {
    const av = this.me;
    // Aim: the floor point under the pointer, else the last move direction.
    if (this.pointerIn && this.camReady) {
      const t = this.cam.planeDepthAt(this.mx + 0.5, this.my + 0.5, GUN_Z, this.ray);
      if (!Number.isNaN(t)) {
        this.aimX = this.ray.ox + this.ray.dx * t;
        this.aimY = this.ray.oy + this.ray.dy * t;
      }
    }
    if (cmd.aim && !Number.isNaN(cmd.aimX)) {
      this.aimX = cmd.aimX;
      this.aimY = cmd.aimY;
    }
    let ctl: FootControls, busy = true;
    if (this.logOpen) {
      this.logT += dt;
      if (cmd.esc || cmd.use) this.logOpen = false;
      ctl = { ...FOOT_REST, busy: true };
    } else if (this.hack) {
      // (Others see the boarder standing at the lock, facing it.)
      const h = this.hack;
      ctl = { ...FOOT_REST, busy: true, aim: true, aimX: h.x, aimY: h.y };
      this.updateHack(dt, cmd);
    } else {
      busy = false;
      ctl = { ix: cmd.ix, iy: cmd.iy, sprint: cmd.sprint, fire: cmd.fire, aim: cmd.aim, aimX: this.aimX, aimY: this.aimY, busy: false, hold: !!cmd.hold };
    }
    if (this.mode === HOST) av.ctl = ctl;
    else {
      this.stepAvatar(av, ctl, dt, busy);
      if (this.mode === MIRROR) this.sendFoot(ctl, dt);
    }
    if (!busy) {
      this.findUse();
      if (cmd.use) this.use();
    }
    if (this.mode !== HOST) this.pose(av, dt);
  }

  /** A boarder's frame on their controls: the suit recovers, they walk, turn and fire. `busy`: at a lock, a console or the log. */
  private stepAvatar(av: Avatar, c: FootControls, dt: number, busy: boolean): void {
    this.lifeSupport(av, dt);
    this.recharge(av, c, dt, busy);
    av.fireCd -= dt;
    av.flatT -= dt;
    av.busy = busy;
    av.moving = !busy && (c.ix !== 0 || c.iy !== 0);
    // Out of breath at empty, a boarder walks until it is back to WIND: sprint no longer flickers on
    // and off at the bottom of the bar (it did, every frame, for a sprint that never ran out). Breath
    // comes back standing, walking, or at a console.
    const arm = ARMORS[av.armor];
    if (av.stamina <= 0) av.winded = true;
    else if (av.stamina >= WIND) av.winded = false;
    const sprint = av.moving && c.sprint && !av.winded;
    av.sprinting = sprint;
    av.stamina = clamp(av.stamina + (sprint ? (-dt / 3.5) * arm.tire : dt / 5), 0, 1);
    if (av === this.me) this.drill.breath = Math.min(this.drill.breath, av.stamina);
    if (busy) {
      if (this.mode === HOST && c.aim && Math.hypot(c.aimX - av.x, c.aimY - av.y) > 1) av.yaw = Math.atan2(c.aimX - av.x, c.aimY - av.y);
      return;
    }
    if (av.moving) {
      av.lastMx = c.ix;
      av.lastMy = c.iy;
      const sp = this.footSpeed(av);
      const o = { x: av.x, y: av.y };
      this.move(o, c.ix * sp * dt, c.iy * sp * dt, R_BODY);
      if (av === this.me) this.drill.walked += Math.hypot(o.x - av.x, o.y - av.y);
      av.x = o.x;
      av.y = o.y;
      av.walk += (dt * sp) / STRIDE;
    }
    // Face the aim point; with the pointer outside, face the way we walk.
    if (c.aim) {
      const ax = c.aimX - av.x, ay = c.aimY - av.y;
      if (ax * ax + ay * ay > 1) av.yaw = Math.atan2(ax, ay);
    } else if (av.moving) av.yaw = Math.atan2(av.lastMx, av.lastMy);

    if (c.fire && av.fireCd <= 0) this.fire(av, c);
  }

  /** How fast a boarder walks this frame: sprinting or not, slowed by heavy armour. */
  private footSpeed(av: Avatar): number {
    return SPEED * (av.sprinting ? 1.5 : 1) * ARMORS[av.armor].speed;
  }

  /**
   * Life support, on the battery: a few seconds after the last hit the SUIT layer rebuilds, drawing
   * SUIT_DRAW charge a point; near a hull breach the air is kept up from it too. With the battery
   * flat the suit stays down, and in a breach it bleeds out. (A mirror only guesses: the host's word
   * on suit and charge comes with every snapshot.)
   */
  private lifeSupport(av: Avatar, dt: number): void {
    if (av.dead) return;
    av.suitT += dt;
    if (av.suitT > 4 && av.suit < 60 && av.charge > 0) {
      const add = Math.min(60 - av.suit, 18 * dt, av.charge / SUIT_DRAW);
      av.suit += add;
      if (av !== this.debugBattery) av.charge = Math.max(0, av.charge - add * SUIT_DRAW);
    }
    if (this.inVacuum(av)) {
      if (av.charge > 0) {
        if (av !== this.debugBattery) av.charge = Math.max(0, av.charge - VAC_DRAW * dt);
      }
      else if (this.mode !== MIRROR) {
        av.suitT = 0;
        if (av.suit > 0) av.suit = Math.max(0, av.suit - 8 * dt);
        else if (av !== this.debugGod) {
          av.hp -= 4 * dt;
          if (av.hp <= 0) this.kill(av, false);
        }
      }
    }
  }

  /**
   * A charging point (charge.ts): USE held, standing at a point that is up, the battery fills once the
   * wind-up has run (CHARGE_WIND), at a full battery in CHARGE_FILL seconds. Walking off, letting go,
   * a hit (until USE is let go) or a full battery stops it; a point that has filled a battery is down
   * for CHARGE_COOL seconds. The host decides; a mirror runs its own boarder's the same way to show it at
   * once, and the host's word on the charge and the point puts it right.
   */
  private recharge(av: Avatar, c: FootControls, dt: number, busy: boolean): void {
    av.tapAgo += dt;
    if (!c.hold) av.tapLock = false;
    const stop = () => { av.tapT = 0; av.tapAt = -1; };
    if (av.dead || busy || !c.hold || av.tapLock || c.ix !== 0 || c.iy !== 0) return stop();
    let at = -1, bd = CHARGE_REACH;
    this.taps.forEach((t, i) => {
      const dd = Math.hypot(t.sx - av.x, t.sy - av.y);
      if (dd < bd) { bd = dd; at = i; }
    });
    const tap = at >= 0 ? this.taps[at] : null;
    if (!tap || tap.cool > 0 || av.charge >= av.cap) return stop();
    if (av.tapAt !== at) { av.tapAt = at; av.tapT = 0; }
    av.tapT += dt;
    if (av.tapT < CHARGE_WIND) return;
    av.charge = Math.min(av.cap, av.charge + (av.cap / CHARGE_FILL) * dt);
    av.tapAgo = 0;
    if (av === this.me && this.here) {
      tap.hum -= dt;
      if (tap.hum <= 0) { tap.hum = 0.4; sfx('bCharge', { pitch: 0.8 + 0.6 * (av.charge / av.cap) }); }
      if (this.rnd() < dt * 10) this.particles.spawn(tap.x, tap.y, FLOOR_Z + 6 + this.rnd() * 4, (av.x - tap.x) * 1.5, (av.y - tap.y) * 1.5, 2, 0.6, 0.9, FX_ARC, 0, 1);
    }
    if (av.charge >= av.cap) {
      av.charge = av.cap;
      // Drawn down: the point needs a while to come back up.
      tap.cool = CHARGE_COOL;
      stop();
      if (this.mode === HOST) this.ev(['T', at]);
      if (av === this.me && this.here) { sfx('shieldUp'); this.line('BATTERY FULL', CYAN); }
    }
  }

  /** Close to a hole in her hull, where the air goes out. */
  private inVacuum(av: Avatar): boolean {
    const br = this.deck.breaches;
    if (!br.length) return false;
    const W = this.deck.W, r = VAC_R * TILE;
    for (const b of br) {
      const dx = ((b % W) + 0.5) * TILE - av.x, dy = (((b / W) | 0) + 0.5) * TILE - av.y;
      if (dx * dx + dy * dy < r * r) return true;
    }
    return false;
  }

  /** A boarder pulls the trigger: their gun's bolts (an energy gun draws on the battery, and with it flat only clicks). */
  private fire(av: Avatar, c: FootControls): void {
    const g = GUNS[av.gun] ?? GUNS[0];
    if (av === this.me) this.drill.fired = true;
    if (g.draw > 0 && av.charge < g.draw) {
      av.fireCd = 0.35;
      if (av.flatT <= 0) {
        av.flatT = 2.5;
        if (av === this.me) this.say('BATTERY FLAT - THE ARC RIFLE IS DEAD', ORANGE);
        this.snd('uiError', av);
      }
      return;
    }
    if (av !== this.debugBattery) av.charge -= g.draw;
    av.fireCd = g.cd;
    if (av === this.me) this.titleT = Math.max(this.titleT, 3);
    const fx = Math.sin(av.yaw), fy = Math.cos(av.yaw);
    const mo = muzzleOffset(0);
    const sx = av.x + fx * mo[1] * 0.8 + fy * mo[0], sy = av.y + fy * mo[1] * 0.8 - fx * mo[0];
    let dx = fx, dy = fy;
    if (c.aim) {
      const ax = c.aimX - sx, ay = c.aimY - sy, al = Math.hypot(ax, ay);
      if (al > 4) { dx = ax / al; dy = ay / al; }
    }
    const a0 = Math.atan2(dx, dy);
    for (let k = 0; k < g.pellets; k++) {
      // A fan for the shotgun (evenly spread, a little jitter), a small wobble for the carbine.
      const a = a0 + (g.pellets > 1 ? (k / (g.pellets - 1) - 0.5) * g.spread : 0) + (this.rnd() - 0.5) * (g.pellets > 1 ? g.spread * 0.15 : g.spread);
      this.spawnBolt(sx, sy, Math.sin(a), Math.cos(a), g.speed * (g.pellets > 1 ? 0.9 + this.rnd() * 0.2 : 1), 0, g.dmg, av, av.gun);
    }
    this.snd('bGun');
    this.fxMuzzle(sx, sy, dx, dy, 30, g.draw > 0 ? FX_ARC : FX_GOLD);
    if (this.mode !== MIRROR && av.noiseCd <= 0) {
      av.noiseCd = 0.5;
      // (Bugs hunt by sound as well as sight: in the hive a shot carries further.)
      this.alert(av.x, av.y, NOISE * g.noise * (this.hive ? 1.5 : 1), false);
    }
  }

  private fxMuzzle(x: number, y: number, dx: number, dy: number, v: number, ramp: Uint32Array): void {
    for (let k = 0; k < 4; k++) this.particles.spawn(x, y, GUN_Z, dx * v + (this.rnd() - 0.5) * v, dy * v + (this.rnd() - 0.5) * v, this.rnd() * 10, 0.12, 1.6, ramp, 0, 4);
  }

  /** A living boarder's figure: where they stand, the way they face, the walk cycle. */
  private pose(av: Avatar, dt: number): void {
    const inst = av.inst;
    inst.model = av.moving ? av.set.walk[walkFrame(av.walk)] : av.set.walk[0];
    inst.x = av.x;
    inst.y = av.y;
    inst.yaw = facing(av.yaw);
    inst.flash = Math.max(0, inst.flash - dt * 6);
  }

  /** Heal up to `amount` (never past full); returns the health actually given back. */
  private heal(av: Avatar, amount: number): number {
    const before = av.hp;
    av.hp = Math.min(100, av.hp + amount);
    this.snd('bMedkit', av);
    this.fxHeal(av);
    return Math.max(1, Math.round(av.hp - before));
  }

  private fxHeal(av: Avatar): void {
    for (let k = 0; k < 14; k++) this.particles.spawn(av.x + (this.rnd() - 0.5) * 5, av.y + (this.rnd() - 0.5) * 5, FLOOR_Z + 2 + this.rnd() * 8, 0, 0, 8 + this.rnd() * 8, 0.7, 1.4, FX_HEAL, 0, 1);
  }

  /** Pick the nearest thing E acts on and set the prompt. */
  private findUse(): void {
    const d = this.deck, me = this.me;
    let best = USE, kind = 0, idx = -1;
    const hx = ((d.hatch % d.W) + 0.5) * TILE, hy = (((d.hatch / d.W) | 0) + 0.5) * TILE;
    const dh = Math.hypot(hx - me.x, hy - me.y);
    if (dh < best + (this.hive ? 4 : 1.5)) { best = dh; kind = 1; }
    // Time to go (stranded with your ship gone, the reactor counting down, or the bridge taken): at
    // the airlock E means leave, whatever locked door or locker is as close.
    const leaving = (this.outside?.lost ?? false) || this.overT > 0 || this.captured || (this.hive !== null && !!this.item?.taken);
    if (kind === 1 && leaving) best = -1;
    // A charging point (held, not pressed): anything else as close keeps its own use.
    this.taps.forEach((t, i) => {
      const dd = Math.hypot(t.sx - me.x, t.sy - me.y);
      if (dd < Math.min(best, CHARGE_REACH)) { best = dd; kind = 9; idx = i; }
    });
    this.doors.forEach((dr, i) => {
      if (!dr.locked || this.hive) return;
      const dd = Math.hypot(dr.x - me.x, dr.y - me.y);
      if (dd < best) { best = dd; kind = 2; idx = i; }
    });
    this.lockers.forEach((l, i) => {
      if (l.open) return;
      const dd = Math.hypot(l.x - me.x, l.y - me.y);
      if (dd < best - 1) { best = dd; kind = 3; idx = i; }
    });
    this.pods.forEach((l, i) => {
      if (l.open) return;
      const dd = Math.hypot(l.x - me.x, l.y - me.y);
      if (dd < best - 1) { best = dd; kind = 5; idx = i; }
    });
    if (this.item && !this.item.taken && !(this.hive && this.cut >= 0)) {
      const dd = Math.hypot(this.item.x - me.x, this.item.y - me.y);
      if (dd < best) { best = dd; kind = 6; }
    }
    const canLog = this.derelict && (this.setup.log?.length ?? 0) > 0;
    if (canLog || (!this.derelict && !this.bridgeHeld && !this.down[K_BRIDGE])) {
      const dd = Math.hypot(this.consoleInst.x - me.x, this.consoleInst.y - me.y);
      if (dd < best + 1) { best = dd; kind = canLog ? 7 : 4; }
    }
    // (The capture banner offers the helm only when nothing else is in reach: a locker, a door or the airlock
    // right by the pilot keeps its own use, or the key would take command instead of opening it.)
    if (this.commandOffered && ((this.captureChoice() && kind === 0) ||
        Math.hypot(this.consoleInst.x - me.x, this.consoleInst.y - me.y) < USE + 1)) kind = 8;
    this.promptKind = kind;
    this.promptIdx = idx;
    const u = this.useKey();
    if (kind === 1) this.prompt = this.hive ? `${u} - LEAVE THE HIVE` : this.outside && this.outside.lost ? `${u} - LEAVE BY ESCAPE POD` : `${u} - RETURN TO SHIP`;
    else if (kind === 2) this.prompt = this.doors[idx].cool > 0 ? `LOCK RESETTING ${this.doors[idx].cool.toFixed(1)}` : `${u} - HACK DOOR`;
    else if (kind === 3) this.prompt = this.hive ? `${u} - CUT OPEN THE COCOON` : `${u} - OPEN LOCKER`;
    else if (kind === 4) this.prompt = this.bridgeCrew() > 0 ? 'CLEAR THE BRIDGE FIRST' : this.consoleCool > 0 ? `CONSOLE RESETTING ${this.consoleCool.toFixed(1)}` : `${u} - HACK COMMAND CONSOLE`;
    else if (kind === 5) this.prompt = `${u} - OPEN CARGO POD`;
    else if (kind === 6) this.prompt = this.hive ? `${u} - CUT THE ${this.itemName()} FREE` : `${u} - TAKE ${this.itemName()}`;
    else if (kind === 7) this.prompt = `${u} - READ THE SHIP'S LOG`;
    else if (kind === 8) this.prompt = `${u} - TAKE COMMAND`;
    else if (kind === 9) this.prompt = this.tapPrompt(idx);
    else if (this.hive) this.prompt = this.hivePrompt();
    else this.prompt = '';
  }

  /** A door the way to a charging point may go through: open, or (a hive) a membrane that can be shot through. */
  private passable(i: number): boolean {
    const dr = this.doors[i];
    return !dr || !dr.locked || (this.hive !== null && openDoor(this.deck, i));
  }

  /** The nearest charging point from the local boarder (by walking distance) and how far, in tiles (-1: none). */
  get nearestTap(): { index: number; dist: number } {
    return { index: this.tapNear, dist: this.tapDist };
  }

  /** The boarder whose battery is filling at a charging point now, if anyone's is. */
  private tapUser(i: number): Avatar | null {
    for (const av of this.avatars) if (!av.dead && !av.out && av.tapAt === i && av.tapT >= CHARGE_WIND) return av;
    return null;
  }

  /** What a charging point says to the boarder at it. */
  private tapPrompt(i: number): string {
    const me = this.me, t = this.taps[i], u = this.useKey();
    if (t.cool > 0) return `${this.hive ? 'THE CRYSTAL IS DRAWN DOWN' : 'CHARGING POINT COMING BACK UP'} ${Math.ceil(t.cool)}`;
    if (me.charge >= me.cap) return 'BATTERY FULL';
    if (me.tapLock) return `HIT - LET GO OF ${u} AND HOLD IT AGAIN`;
    if (me.tapAt === i && me.tapT > 0) return me.tapT < CHARGE_WIND ? 'CHARGING...' : `CHARGING ${Math.floor((100 * me.charge) / me.cap)}% - KEEP HOLDING ${u}`;
    return this.hive ? `${u} - HOLD TO DRAW ON THE CRYSTAL` : `${u} - HOLD TO RECHARGE BATTERY`;
  }

  /** The hive's word when nothing is to hand: how the cut goes, what a membrane wants. */
  private hivePrompt(): string {
    const me = this.me, it = this.item;
    if (it && !it.taken && this.cut >= 0 && Math.hypot(it.x - me.x, it.y - me.y) < CUT_REACH + 6)
      return Math.hypot(it.x - me.x, it.y - me.y) < CUT_REACH ? `CUTTING IT FREE ${Math.floor(this.cut * 100)}%` : `STAND BY ${this.itemName()} TO CUT IT FREE`;
    for (const dr of this.doors) {
      if (!dr.locked || Math.hypot(dr.x - me.x, dr.y - me.y) > USE + 6) continue;
      if (dr.seal < 0) return 'RESIN MEMBRANE - SHOOT THROUGH IT';
      const left = this.clutches.filter((c) => c.room === dr.seal && !c.burst).length;
      return `SEALED - ${left} CLUTCH${left === 1 ? '' : 'ES'} LEFT IN ITS EGG CHAMBER`;
    }
    return '';
  }

  private itemName(): string {
    return (this.hive ? this.hive.item ?? '' : this.setup.item ?? '').toUpperCase();
  }

  /** Hostile crew standing on the bridge. */
  private bridgeCrew(): number {
    const br = this.deck.systemRoom[K_BRIDGE];
    let n = 0;
    for (const c of this.crew) {
      if (c.state === ST_DEAD || c.state === ST_SURRENDER) continue;
      const i = this.cellAt(c.x, c.y);
      if (i >= 0 && this.deck.region[i] === br) n++;
    }
    return n;
  }

  /** E at the prompt. The hacking panel and the log are the local player's own; the rest changes the ship (a mirror asks the host). */
  private use(): void {
    const k = this.promptKind, i = this.promptIdx;
    if (k === 2) {
      if (this.doors[i].cool <= 0 && this.hackWait <= 0) this.startHack(i, this.doors[i].spot.hack);
    } else if (k === 4) {
      if (this.bridgeCrew() === 0 && this.consoleCool <= 0 && this.hackWait <= 0) this.startHack(-1, 8);
    } else if (k === 7) {
      this.logOpen = true;
      this.logT = 0;
    } else if (k === 8) {
      this.commandRequested = true;
    } else if (k === 9) {
      // (A charging point is held, not pressed: recharge does it.)
    } else if (this.mode === MIRROR) {
      if (k > 0) this.asks.push(['use', k, i]);
    } else this.doUse(this.me, k, i);
  }

  /** What E does for a boarder at the airlock (1), a locker (3), a cargo pod (5) or the quest item (6). */
  private doUse(av: Avatar, k: number, i: number): void {
    if (k === 1) {
      if (this.mode === SOLO) this.done = true;
      else av.out = 'left';
    } else if (k === 3) {
      const l = this.lockers[i];
      if (!l || l.open) return;
      l.open = true;
      this.snd('bLoot', av);
      l.inst.model = this.lockOpenModel;
      // Whatever was inside spills out onto the deck in front of it, to be picked up.
      const yaw = l.inst.yaw, ox = l.x + Math.sin(yaw) * 2.5, oy = l.y + Math.cos(yaw) * 2.5;
      if (l.credits > 0) {
        this.spillCredits(l.credits, ox, oy, yaw, 1.2, 16);
        if (this.rnd() < 0.2) this.addPickup(PK_MEDKIT, MEDKIT_HP, ox, oy, yaw, 12);
        // Some lockers keep a spare battery cell.
        if (this.rnd() < CELL_ODDS) this.addPickup(PK_CELL, CELL_PICKUP, ox, oy, yaw, 12);
        this.fxBurst(ox, oy, 10, FX_GOLD);
      } else this.addPickup(PK_MEDKIT, MEDKIT_HP, ox, oy, yaw, 12);
      this.ev(['L', i]);
    } else if (k === 5) {
      const p = this.pods[i];
      if (!p || p.open) return;
      p.open = true;
      this.snd('bLoot', av);
      p.inst.model = this.podOpenModel;
      const slot = av.tally.cargo.find((c) => c[0] === p.good);
      if (slot) slot[1] += p.credits;
      else av.tally.cargo.push([p.good, p.credits]);
      this.say(`+${p.credits} ${GOOD_NAMES[p.good]}`, hex(GOOD_COLORS[p.good]), av);
      this.fxBurst(p.x, p.y, 10, FX_SPARK);
      this.ev(['D', i]);
    } else if (k === 6 && this.hive) {
      // The relic is sealed in resin: E begins the cut (held, see updateHive), and wakes the heart.
      this.startCut(av);
    } else if (k === 6 && this.item && !this.item.taken) {
      this.item.taken = true;
      this.snd('bLoot', av);
      av.tally.item = true;
      this.big(`${this.itemName()} RECOVERED`, GOLD);
      this.fxItem();
      this.ev(['I']);
    }
  }

  /** A puff of sparks from an opened locker or pod. */
  private fxBurst(x: number, y: number, n: number, ramp: Uint32Array): void {
    for (let k = 0; k < n; k++) this.particles.spawn(x, y, FLOOR_Z + 6, (this.rnd() - 0.5) * 20, (this.rnd() - 0.5) * 20, 10 + this.rnd() * 10, 0.6, 1.2, ramp, 30, 1);
  }

  private fxItem(): void {
    if (!this.item) return;
    for (let n = 0; n < 20; n++) this.particles.spawn(this.item.x, this.item.y, FLOOR_Z + 4, (this.rnd() - 0.5) * 20, (this.rnd() - 0.5) * 20, 10 + this.rnd() * 20, 0.8, 1.2, FX_GOLD, 20, 1);
  }

  private startHack(door: number, len: number): void {
    const seq: number[] = [];
    for (let k = 0; k < len; k++) seq.push(Math.floor(this.rnd() * 4));
    const total = 1.6 + len * 0.55 - this.deck.ci * 0.05 * len;
    const tx = door >= 0 ? this.doors[door].x : this.consoleInst.x, ty = door >= 0 ? this.doors[door].y : this.consoleInst.y;
    this.hack = { door, seq, idx: 0, time: total, total, err: 0, x: tx, y: ty };
    this.me.yaw = Math.atan2(tx - this.me.x, ty - this.me.y);
  }

  /** Arrow sequence input: keys or the four clickable pads; Escape cancels. */
  private updateHack(dt: number, cmd: FootCommand): void {
    const h = this.hack!;
    h.time -= dt;
    h.err = Math.max(0, h.err - dt * 3);
    if (cmd.esc) {
      this.hack = null;
      return;
    }
    const dir = cmd.key;
    if (dir >= 0) {
      if (dir === h.seq[h.idx]) {
        h.idx++;
        this.snd('hackKey', this.me);
        if (h.idx >= h.seq.length) {
          this.hack = null;
          if (this.mode === MIRROR) { this.asks.push(['hackOk', h.door]); this.hackWait = 0.8; }
          else this.hackDone(this.me, h.door);
          return;
        }
      } else {
        h.idx = 0;
        h.time -= 1;
        h.err = 1;
      }
    }
    if (h.time <= 0) {
      this.hack = null;
      if (this.mode === MIRROR) { this.asks.push(['hackFail', h.door]); this.hackWait = 0.8; }
      else this.hackFail(this.me, h.door);
    }
  }

  /** The lock held: it resets, and the alarm brings the crew. */
  private hackFail(av: Avatar, door: number): void {
    if (door >= 0) this.doors[door].cool = 3;
    else this.consoleCool = 3;
    this.say('HACK FAILED - ALARM', ALERT);
    this.snd('hackFail', av);
    if (this.alarmT <= 0) this.snd('bAlarm');
    this.alert(av.x, av.y, ALARM, true);
    // (Never shorter: a breached reactor's alarm runs to the end.)
    this.alarmT = Math.max(this.alarmT, 6);
    this.ev(['hf', door]);
  }

  private hackDone(av: Avatar, door: number): void {
    // Someone else got there first (a shared interior: a guest's word reached the host while its own boarder
    // was still at the panel): the lock is open or the bridge held already, and this machine's panel on it closes.
    if (door >= 0 ? !this.doors[door]?.locked : this.bridgeHeld) return;
    if (this.hack && this.hack.door === door) this.hack = null;
    this.snd('hackOk', av);
    if (door >= 0) {
      const dr = this.doors[door];
      dr.locked = false;
      dr.lamp.model = this.lampGreen;
      if (av === this.me) this.drill.door = true;
      this.say('DOOR UNLOCKED', GREEN);
      this.ev(['U', door]);
      return;
    }
    this.bridgeHeld = true;
    this.bridgeBy = av;
    this.consoleInst.model = this.consoleModels[1];
    this.ev(['B']);
    // Her helm is gone: the hurt and the cornered give up; the rest come to take it back.
    for (const c of this.crew) if (this.fighting(c) && c.hp < this.crewHp(c.type) * 0.5) this.yieldCrew(c);
    const left = this.holdout();
    if (left === 0) { this.capture(av); return; }
    this.big(`BRIDGE TAKEN - ${left} CREW STILL FIGHTING`, ORANGE);
    this.alert(this.consoleInst.x, this.consoleInst.y, 1e9, true);
  }

  /** A crewman still in the fight (not down, not surrendered). */
  private fighting(c: Crew): boolean {
    return c.state !== ST_DEAD && c.state !== ST_SURRENDER && c.state !== ST_EGG;
  }

  /** How many of her crew still fight (the capture waits for none: see bridgeHeld). */
  holdout(): number {
    let n = 0;
    for (const c of this.crew) if (this.fighting(c)) n++;
    return n;
  }

  /** A crewman throws down his arms. */
  private yieldCrew(c: Crew): void {
    c.state = ST_SURRENDER;
    c.burst = 0;
    c.tele = 0;
    c.inst.model = c.set.up;
  }

  /** Bridge held and the last of her crew down: she strikes her colours. */
  private capture(av: Avatar): void {
    this.captured = true;
    this.result.captured = true;
    this.capturedBy = av.id;
    this.big(this.captureMessage(), GOLD);
    for (const c of this.crew) if (c.state !== ST_DEAD) this.yieldCrew(c);
    this.ev(['C']);
  }

  private captureMessage(): string {
    return `${this.setup.label} STRIKES HER COLOURS - SHE IS YOURS`;
  }

  private captureChoice(): boolean {
    return this.banner.t > 0 && this.banner.text === this.captureMessage();
  }

  /** Put crew within `radius` on alert toward a point (gunfire, alarms, explosions). */
  private alert(x: number, y: number, radius: number, alarm: boolean): void {
    for (const c of this.crew) {
      if (c.state === ST_DEAD || c.state === ST_SURRENDER || c.state === ST_COMBAT || c.state === ST_EGG) continue;
      if (Math.hypot(c.x - x, c.y - y) > radius) continue;
      if (!alarm && c.state === ST_SEARCH) continue;
      c.lastX = x;
      c.lastY = y;
      c.pathLen = this.findPath(c.x, c.y, x, y, c.path);
      c.pathI = 0;
      c.state = c.pathLen > 0 ? ST_SEARCH : ST_IDLE;
      c.wait = 0;
      if (c.pathLen === 0) c.yaw = Math.atan2(x - c.x, y - c.y);
      c.alert = Math.max(c.alert, 0.6);
    }
  }

  private updateDoors(dt: number): void {
    const eighth = 30 / BPM;
    const cue = this.doorBeat ? this.doorBeat() : Math.floor(this.t / eighth) !== Math.floor((this.t - dt) / eighth) ? undefined : null;
    for (const dr of this.doors) {
      dr.cool = Math.max(0, dr.cool - dt);
      const wasOpen = dr.open;
      let want = false;
      if (!dr.locked) {
        for (const av of this.avatars) if (!av.dead && !av.out && Math.abs(av.x - dr.x) < 10 && Math.abs(av.y - dr.y) < 10) { want = true; break; }
        for (let k = 0; k < this.crew.length && !want; k++) {
          const c = this.crew[k];
          if (c.state !== ST_DEAD && Math.abs(c.x - dr.x) < 10 && Math.abs(c.y - dr.y) < 10) want = true;
        }
      }
      // Only a shut door holds for the beat. An opening door keeps moving while someone is near.
      dr.wait = want && wasOpen <= 0 ? dr.wait + dt : 0;
      const opening = want && (wasOpen > 0 || cue !== null || dr.wait >= eighth);
      dr.open = dr.stuck >= 0 ? dr.stuck : clamp(dr.open + (opening ? dt : -dt) * 4, 0, 1);
      if (wasOpen <= 0 && dr.open > 0) this.snd('bDoor', undefined, cue ?? undefined);
      const s = 1.5 + dr.open * 3.2;
      if (dr.spot.axis === 0) {
        dr.leafA.x = dr.x - s; dr.leafA.y = dr.y;
        dr.leafB.x = dr.x + s; dr.leafB.y = dr.y;
      } else {
        dr.leafA.x = dr.x; dr.leafA.y = dr.y - s;
        dr.leafB.x = dr.x; dr.leafB.y = dr.y + s;
      }
    }
  }

  /** Whether a crewman is in his target's view (crew never open fire from off screen; a shared interior has no one screen, so half a view either way of the boarder). */
  private inView(c: Crew, av: Avatar | null): boolean {
    if (this.mode === SOLO) return this.onScreen(c.x, c.y);
    return av !== null && Math.abs(c.x - av.x) < VIEW_X && Math.abs(c.y - av.y) < VIEW_Y;
  }

  private updateCrew(dt: number): void {
    for (const c of this.crew) {
      c.inst.flash = Math.max(0, c.inst.flash - dt * 6);
      if (c.state === ST_DEAD || c.state === ST_EGG) continue;
      c.alert = Math.max(0, c.alert - dt);
      c.hitT += dt;
      c.moving = false;
      if (c.state === ST_SURRENDER) {
        c.inst.model = c.set.up;
        this.place(c);
        continue;
      }
      c.think -= dt;
      if (c.think <= 0) {
        c.think = 0.2 + this.rnd() * 0.1;
        // The nearest boarder he can see (one who has just shot him counts as nearer); out of sight, he stays after the last.
        let best: Avatar | null = null, bk = Infinity;
        for (const av of this.avatars) {
          if (av.dead || av.out) continue;
          const d = Math.hypot(av.x - c.x, av.y - c.y);
          if (d > SEE) continue;
          const key = av === c.tgt && c.hitT < 3 ? d * 0.6 : d;
          if (key < bk && this.los(c.x, c.y + 0, av.x, av.y)) { bk = key; best = av; }
        }
        c.sees = best !== null;
        if (best) {
          c.tgt = best;
          c.lastX = best.x;
          c.lastY = best.y;
          c.seeT = 0;
          if (c.state !== ST_COMBAT) {
            c.state = ST_COMBAT;
            c.alert = 1;
            c.fire = Math.max(c.fire, 0.2 + this.rnd() * 0.35);
          }
        }
      }
      const P = c.tgt ?? this.avatars[0] ?? null;
      if (!P || P.dead || P.out) c.sees = false;
      const dx = P ? P.x - c.x : 0, dy = P ? P.y - c.y : 0, dist = Math.hypot(dx, dy);
      const sp = C_SPEED[c.type];
      let wantYaw = c.yaw;

      if (c.state === ST_COMBAT) {
        if (this.bug(c) && P && (c.sees || c.charge > 0 || c.tele > 0)) wantYaw = this.bugFight(c, P, dist, dt);
        else if (c.sees) {
          wantYaw = Math.atan2(dx, dy);
          const ux = dx / (dist || 1), uy = dy / (dist || 1);
          let mvx = 0, mvy = 0;
          if (dist > 8 * TILE || !this.inView(c, P)) { mvx = ux; mvy = uy; }
          else if (dist < 4 * TILE) { mvx = -ux; mvy = -uy; }
          c.strafeT -= dt;
          if (c.strafeT <= 0) {
            c.strafeT = 1 + this.rnd() * 1.4;
            c.strafe = this.rnd() < 0.25 ? 0 : this.rnd() < 0.5 ? -1 : 1;
          }
          mvx += -uy * c.strafe * 0.8;
          mvy += ux * c.strafe * 0.8;
          const ml = Math.hypot(mvx, mvy);
          if (ml > 0.01) {
            const v = sp * 0.75 * (c.tele > 0 || c.burst > 0 ? 0.4 : 1) / ml;
            const ox = c.x, oy = c.y;
            this.move(c, mvx * v * dt, mvy * v * dt, R_BODY);
            const moved = Math.hypot(c.x - ox, c.y - oy);
            if (moved < v * ml * dt * 0.3) c.strafe = -c.strafe;
            c.moving = moved > 0.01;
          }
        } else {
          c.seeT += dt;
          if (c.seeT > 1) {
            c.state = ST_SEARCH;
            c.pathLen = this.findPath(c.x, c.y, c.lastX, c.lastY, c.path);
            c.pathI = 0;
            c.wait = 0;
          } else {
            const lx = c.lastX - c.x, ly = c.lastY - c.y, ll = Math.hypot(lx, ly);
            if (ll > 2) {
              this.move(c, (lx / ll) * sp * dt, (ly / ll) * sp * dt, R_BODY);
              c.moving = true;
              wantYaw = Math.atan2(lx, ly);
            }
          }
        }
      } else if (c.state === ST_SEARCH) {
        if (c.pathI < c.pathLen) {
          wantYaw = this.follow(c, sp, dt);
        } else {
          c.wait += dt;
          wantYaw = c.yaw + dt * 1.6;
          if (c.wait > 3) {
            c.state = ST_IDLE;
            c.wait = 0;
            this.wander(c);
          }
        }
      } else {
        if (c.pathI < c.pathLen) wantYaw = this.follow(c, sp * 0.45, dt);
        else {
          c.wait -= dt;
          if (c.wait <= 0) this.wander(c);
        }
      }

      // Firing: a visible wind-up before every shot or burst.
      if (!this.bug(c)) c.fire -= dt;
      if (this.bug(c)) { /* (A bug strikes in bugFight.) */ } else if (c.tele > 0) {
        c.tele -= dt;
        if (!c.sees || c.state !== ST_COMBAT) {
          c.tele = 0;
          c.fire = 0.4;
        } else {
          this.fxWindUp(c);
          if (c.tele <= 0) {
            c.burst = C_BURST[c.type];
            c.burstT = 0;
          }
        }
      } else if (c.burst > 0) {
        c.burstT -= dt;
        if (c.burstT <= 0) {
          this.crewShoot(c);
          c.burst--;
          c.burstT = 0.13;
          if (c.burst === 0) c.fire = C_CD[c.type] + this.rnd() * 0.6;
        }
      } else if (c.state === ST_COMBAT && c.sees && c.fire <= 0 && dist <= FIRE && this.inView(c, P)) c.tele = C_TELE[c.type];

      c.yaw = dampAngle(c.yaw, wantYaw, 12, dt);
      if (c.moving) c.walk += (dt * sp) / STRIDE;
      // (A bug winding up rears to strike.)
      c.inst.model = this.bug(c) && c.tele > 0 ? c.set.up : c.moving ? c.set.walk[walkFrame(c.walk)] : c.set.walk[0];
      // Stuck while walking a path: drop it and re-plan.
      c.stuckT += dt;
      if (c.stuckT > 1) {
        if (c.pathI < c.pathLen && Math.hypot(c.x - c.stuckX, c.y - c.stuckY) < 2) {
          c.pathLen = this.findPath(c.x, c.y, (c.path[c.pathLen - 1] % this.deck.W + 0.5) * TILE, (((c.path[c.pathLen - 1] / this.deck.W) | 0) + 0.5) * TILE, c.path);
          c.pathI = 0;
        }
        c.stuckT = 0;
        c.stuckX = c.x;
        c.stuckY = c.y;
      }
    }

    // Bodies keep apart from each other and from the boarders.
    const n = this.crew.length;
    for (let i = 0; i < n; i++) {
      const a = this.crew[i];
      if (a.state === ST_DEAD || a.state === ST_EGG) continue;
      for (let j = i + 1; j < n; j++) {
        const b = this.crew[j];
        if (b.state === ST_DEAD || b.state === ST_EGG) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
        if (d2 > (4.2 * FIG_SIZE) ** 2 || d2 < 1e-6) continue;
        const dd = Math.sqrt(d2), push = (4.2 * FIG_SIZE - dd) * 0.5;
        a.x -= (dx / dd) * push; a.y -= (dy / dd) * push;
        b.x += (dx / dd) * push; b.y += (dy / dd) * push;
        this.resolve(a, R_BODY);
        this.resolve(b, R_BODY);
      }
      for (const av of this.avatars) {
        if (av.dead || av.out) continue;
        const dx = a.x - av.x, dy = a.y - av.y, d2 = dx * dx + dy * dy;
        if (d2 < SPACING * SPACING && d2 > 1e-6) {
          const dd = Math.sqrt(d2);
          a.x += (dx / dd) * (SPACING - dd);
          a.y += (dy / dd) * (SPACING - dd);
          this.resolve(a, R_BODY);
        }
      }
      this.place(a);
    }
  }

  /** The red glint at a crewman's muzzle while he winds up a shot. */
  private fxWindUp(c: Crew): void {
    this.muzzle(c);
    if ((Math.floor(this.t * 30) & 1) === 0) this.particles.spawn(this.fx.x, this.fx.y, GUN_Z, 0, 0, 0, 0.06, 1.6 + (C_TELE[c.type] - c.tele) * 3, FX_RED, 0, 0);
  }

  private place(c: Crew): void {
    c.inst.x = c.x;
    c.inst.y = c.y;
    c.inst.yaw = facing(c.yaw);
  }

  /** Walk along the current path; returns the heading. */
  private follow(c: Crew, sp: number, dt: number): number {
    const W = this.deck.W;
    const n = c.path[c.pathI];
    const tx = ((n % W) + 0.5) * TILE, ty = (((n / W) | 0) + 0.5) * TILE;
    const dx = tx - c.x, dy = ty - c.y, dd = Math.hypot(dx, dy);
    if (dd < 1.6) {
      c.pathI++;
      return c.yaw;
    }
    const step = Math.min(dd, sp * dt);
    this.move(c, (dx / dd) * step, (dy / dd) * step, R_BODY);
    c.moving = true;
    return Math.atan2(dx, dy);
  }

  /** Idle: amble to a random free tile of the home room. */
  private wander(c: Crew): void {
    const rm = this.deck.rooms[c.home];
    const cell = rm.cells[Math.floor(this.rnd() * rm.cells.length)];
    if (this.deck.block[cell] === B_FREE) {
      c.pathLen = this.findPath(c.x, c.y, ((cell % this.deck.W) + 0.5) * TILE, (((cell / this.deck.W) | 0) + 0.5) * TILE, c.path);
      c.pathI = 0;
    }
    c.wait = 2 + this.rnd() * 4;
  }

  /** World position of a crewman's muzzle (into this.fx). */
  private muzzle(c: Crew): void {
    const mo = muzzleOffset(this.derelict ? (c.type === 1 ? 1 : 0) : c.type);
    const fx = Math.sin(c.yaw), fy = Math.cos(c.yaw);
    this.fx.x = c.x + fx * mo[1] * 0.8 + fy * mo[0];
    this.fx.y = c.y + fy * mo[1] * 0.8 - fx * mo[0];
  }

  private crewShoot(c: Crew): void {
    const P = c.tgt ?? this.avatars[0];
    if (!P) return;
    this.muzzle(c);
    const sx = this.fx.x, sy = this.fx.y;
    let ax = P.x, ay = P.y;
    if (c.type === 2) {
      // Officers lead a moving target a little.
      const lead = Math.hypot(ax - sx, ay - sy) / 120;
      ax += P.lastMx * (P.moving ? SPEED : 0) * lead * 0.6;
      ay += P.lastMy * (P.moving ? SPEED : 0) * lead * 0.6;
    }
    const a = Math.atan2(ax - sx, ay - sy) + (this.rnd() + this.rnd() - 1) * C_SPREAD[c.type];
    const dmg = Math.round((C_DMG[c.type] + Math.floor(this.rnd() * (c.type === 2 ? 3 : 4))) * this.dmgMul);
    this.spawnBolt(sx, sy, Math.sin(a), Math.cos(a), c.type === 2 ? 125 : 110, 1, dmg, null);
    this.snd('bGunEnemy');
    this.fxMuzzle(sx, sy, Math.sin(a), Math.cos(a), 25, FX_RED);
  }

  /** A shot: `owner` 0 a boarder's (`by`, from gun `gun`), 1 the crew's. */
  private spawnBolt(x: number, y: number, dx: number, dy: number, speed: number, owner: number, dmg: number, by: Avatar | null, gun = -1): void {
    // (A mirror's own boarder's shots are flown there at once: every other mirror is told, with the gun for its look and reach.)
    if (this.mode === HOST) this.shots.push([r10(x), r10(y), Math.round(Math.atan2(dx, dy) * 1000), Math.round(speed), by ? by.id + 1 : 0, gun + 1]);
    for (let i = 0; i < BOLTS; i++) {
      if (this.blife[i] > 0) continue;
      this.bx[i] = x;
      this.by[i] = y;
      this.bvx[i] = dx * speed;
      this.bvy[i] = dy * speed;
      this.blife[i] = GUNS[gun]?.life ?? 1.2;
      this.bown[i] = owner;
      this.bdmg[i] = dmg;
      this.bfrom[i] = by;
      this.bgun[i] = gun;
      if (this.shotStop(x, y)) this.impact(i, x, y);
      return;
    }
  }

  private updateBolts(dt: number): void {
    for (let i = 0; i < BOLTS; i++) {
      if (this.blife[i] <= 0) continue;
      this.blife[i] -= dt;
      const vx = this.bvx[i], vy = this.bvy[i];
      const n = Math.max(1, Math.ceil(Math.hypot(vx, vy) * dt));
      const sx = (vx * dt) / n, sy = (vy * dt) / n;
      for (let k = 0; k < n && this.blife[i] > 0; k++) {
        const x = (this.bx[i] += sx), y = (this.by[i] += sy);
        if (this.shotStop(x, y)) {
          this.impact(i, x, y);
          break;
        }
        if (this.bown[i] === 0) {
          for (const c of this.crew) {
            if (c.state === ST_DEAD || c.state === ST_SURRENDER || c.state === ST_EGG) continue;
            const ex = c.x - x, ey = c.y - y, hr = this.bug(c) ? BUG_R[c.type - BUG_CRAWLER] : 2.7 * FIG_SIZE;
            if (ex * ex + ey * ey < hr * hr) {
              this.hitCrew(c, this.bdmg[i], this.bfrom[i], this.bvx[i], this.bvy[i]);
              this.blife[i] = 0;
              this.sparks(x, y, GUN_Z, 5, FX_GOLD);
              break;
            }
          }
        } else {
          for (const av of this.avatars) {
            if (av.dead || av.out) continue;
            const ex = av.x - x, ey = av.y - y;
            if (ex * ex + ey * ey < 2.4 * 2.4 * FIG_SIZE * FIG_SIZE) {
              this.hitPlayer(av, this.bdmg[i]);
              if (this.bgun[i] === GUN_ACID) this.splash(av.x, av.y);
              this.blife[i] = 0;
              this.sparks(x, y, GUN_Z, 5, FX_RED);
              break;
            }
          }
        }
      }
    }
  }

  private impact(i: number, x: number, y: number): void {
    this.blife[i] = 0;
    const back = 1 / (Math.hypot(this.bvx[i], this.bvy[i]) || 1);
    const ix = x - this.bvx[i] * back * 1.2, iy = y - this.bvy[i] * back * 1.2;
    this.sparks(ix, iy, GUN_Z, 6, this.bown[i] === 0 ? FX_SPARK : FX_RED);
    const t = this.tileAt(x, y);
    if (this.hive) {
      // In the hive a boarder's shot tears at a membrane or a clutch; a glob of acid splashes where it lands.
      if (this.bgun[i] === GUN_ACID) this.splash(ix, iy);
      else if (t >= 0 && this.bown[i] === 0) {
        const dmg = this.bdmg[i] * (GUNS[this.bgun[i]]?.wreck ?? 1);
        if (this.deck.tile[t] === T_DOOR) this.hitMembrane(this.deck.doorAt[t], dmg, this.bfrom[i]);
        else if (this.deck.machAt[t] >= 0) this.hitClutch(this.deck.machAt[t], dmg, this.bfrom[i]);
      }
      return;
    }
    if (t >= 0 && this.bown[i] === 0 && this.deck.machAt[t] >= 0) this.hitMachine(this.deck.machAt[t], this.bdmg[i] * (GUNS[this.bgun[i]]?.wreck ?? 1), this.bfrom[i]);
  }

  private fxSparks(x: number, y: number, z: number): void {
    for (let k = 0; k < 4; k++) {
      const a = this.fxr() * TAU, sp = 12 + this.fxr() * 30;
      this.particles.spawn(x, y, z, Math.cos(a) * sp, Math.sin(a) * sp, 10 + this.fxr() * 20, 0.3 + this.fxr() * 0.3, 1, FX_SPARK, 90, 2);
    }
    if (this.fxr() < 0.5) this.particles.spawn(x, y, z + 2, (this.fxr() - 0.5) * 4, (this.fxr() - 0.5) * 4, 6 + this.fxr() * 6, 1.2 + this.fxr(), 1.4, FX_SMOKE, 0, 0.4);
  }

  private sparks(x: number, y: number, z: number, n: number, rmp: Uint32Array): void {
    for (let k = 0; k < n; k++) {
      const a = this.rnd() * TAU, s = 15 + this.rnd() * 35;
      this.particles.spawn(x, y, z, Math.cos(a) * s, Math.sin(a) * s, 10 + this.rnd() * 25, 0.25 + this.rnd() * 0.25, 1.1, rmp, 90, 2);
    }
  }

  private hitCrew(c: Crew, dmg: number, by: Avatar | null, vx = 0, vy = 0): void {
    // (On a mirror a shot only shows: the host says what it did.)
    if (this.mode === MIRROR) return;
    if ((c.type === BUG_GUARDIAN || c.type === BUG_QUEEN) && (vx || vy)) {
      // Armoured in front: a shot coming at its face glances off. Take it from the side or behind.
      const v = Math.hypot(vx, vy), fx = Math.sin(c.yaw), fy = Math.cos(c.yaw);
      if ((vx * fx + vy * fy) / v < -0.45) {
        dmg *= c.type === BUG_GUARDIAN ? 0.15 : 0.5;
        this.sparks(c.x + fx * 3, c.y + fy * 3, GUN_Z, 4, FX_SPARK);
      }
    }
    c.hp -= dmg;
    c.inst.flash = 1;
    c.hitT = 0;
    if (c.hp <= 0) {
      c.state = ST_DEAD;
      c.inst.model = c.set.dead;
      c.inst.yaw = this.fallYaw(c.yaw);
      c.inst.flash = 0;
      (by ?? this.me).tally.kills++;
      this.snd('bKill');
      this.fxKill(c);
      if (this.bug(c)) {
        // A bug's bounty is its killer's; a spitter bursts in a splash of its own acid.
        const who = by ?? this.me, pay = Math.round(C_BOUNTY[c.type] * (0.8 + 0.2 * this.hpMul) / 5) * 5;
        who.tally.loot += pay;
        this.floater(c.x, c.y, pay, 'CR', GOLD);
        this.fxHatch(c.x, c.y);
        if (c.type === BUG_SPITTER || c.type === BUG_QUEEN) this.splash(c.x, c.y);
        if (c.type === BUG_QUEEN) this.big('THE QUEEN IS DEAD', GOLD);
        if (this.rnd() < 0.08) this.addPickup(PK_MEDKIT, MEDKIT_HP, c.x, c.y, this.rnd() * TAU, 9);
      } else {
        // What he carried spills from the body: some credits, now and then a medkit.
        if (this.rnd() < [0.6, 0.7, 0.9][c.type]) this.spillCredits(Math.round((10 + this.rnd() * [20, 35, 60][c.type]) / 5) * 5, c.x, c.y, this.rnd() * TAU, 2, 10);
        if (this.rnd() < [0.15, 0.4, 0.25][c.type]) this.addPickup(PK_MEDKIT, MEDKIT_HP, c.x, c.y, this.rnd() * TAU, 9);
      }
      if (this.mode === HOST) this.ev(['k', this.crew.indexOf(c), Math.round(c.inst.yaw * 100)]);
      return;
    }
    // With the bridge lost, a crewman shot near to death gives up rather than die for her.
    if (this.bridgeHeld && c.hp < this.crewHp(c.type) * 0.3) {
      this.yieldCrew(c);
      this.say('A CREWMAN SURRENDERS', GREEN, by ?? undefined);
      return;
    }
    if (c.state !== ST_COMBAT) {
      c.state = ST_COMBAT;
      c.alert = 1;
      c.fire = Math.max(c.fire, 0.15);
    }
    const from = by ?? this.me;
    c.lastX = from.x;
    c.lastY = from.y;
    c.seeT = 0;
    c.tgt = from;
  }

  private fxKill(c: Crew): void {
    this.sparks(c.x, c.y, FLOOR_Z + 6, 10, FX_SPARK);
    for (let k = 0; k < 6; k++) this.particles.spawn(c.x, c.y, FLOOR_Z + 4, (this.rnd() - 0.5) * 8, (this.rnd() - 0.5) * 8, 6 + this.rnd() * 6, 0.9, 1.6, FX_SMOKE, 0, 1);
  }

  /** Bodies fall across the view, not along it: lying head-up-screen, one would read as standing. */
  private fallYaw(yaw: number): number {
    return (Math.sin(yaw) >= 0 ? -Math.PI / 2 : Math.PI / 2) + (this.rnd() - 0.5) * 0.7;
  }

  private hitPlayer(av: Avatar, dmg: number): void {
    if (av === this.debugGod) return;
    if (av.dead || this.mode === MIRROR) return;
    if (this.setup.sim) {
      // The training deck's shots are light: they show, and hurt nobody.
      this.snd('bHurt', av);
      if (av === this.me && this.here) this.hitFlash = 0.5;
      av.inst.flash = 0.8;
      return;
    }
    av.suitT = 0;
    // (A hit stops a charge: no more until USE is let go and held again.)
    if (av.tapT > 0) av.tapLock = true;
    // Armour takes its share off every hit, before the suit and then the boarder take the rest.
    dmg *= ARMORS[av.armor].take;
    const absorbed = Math.min(av.suit, dmg);
    av.suit -= absorbed;
    av.hp -= dmg - absorbed;
    this.snd('bHurt', av);
    if (av === this.me && this.here) {
      this.hitFlash = 1;
      this.shake = Math.max(this.shake, 0.25);
    }
    av.inst.flash = 0.8;
    if (av.hp <= 0) this.kill(av, false);
  }

  private hitMachine(sys: number, dmg: number, by: Avatar | null = null): void {
    const m = this.machines.find((q) => q.sys === sys);
    if (!m || m.wrecked) return;
    if (this.mode === MIRROR || this.setup.sim) {
      // (Only the flash: the host says what is left of it. On the training deck nothing is wrecked, so no reactor goes up.)
      for (const inst of m.insts) inst.flash = 0.7;
      return;
    }
    m.hp -= dmg;
    m.hitT = 0;
    for (const inst of m.insts) inst.flash = 0.7;
    if (m.hp > 0) return;
    m.wrecked = true;
    this.snd('bBreak');
    m.hp = 0;
    this.fxWreck(m);
    if (this.here) this.shake = Math.max(this.shake, 0.7);
    this.result.destroyed.push(SYS[sys]);
    this.big(SYS_MSG[sys], sys === K_REACTOR ? ALERT : GREEN);
    if (this.alarmT <= 0) this.snd('bAlarm');
    this.alert(m.x, m.y, NOISE, true);
    if (sys === K_REACTOR) {
      this.result.overload = true;
      this.overTotal = this.overT = [30, 30, 40, 40, 50, 50][this.deck.ci];
      this.alarmT = 1e9;
      this.reactorBy = by ? by.id : -1;
    }
    this.ev(['M', sys, sys === K_REACTOR ? this.overTotal : 0]);
  }

  /** A machine goes up: its wreck in its place, debris, smoke, and a fire that stays. */
  private fxWreck(m: MachineRt): void {
    m.insts.forEach((inst, k) => {
      inst.model = m.wreck[k];
      inst.flash = 1;
      for (let n = 0; n < 26; n++) {
        const a = this.rnd() * TAU, s = 10 + this.rnd() * 40;
        this.particles.spawn(inst.x, inst.y, FLOOR_Z + 6 + this.rnd() * 6, Math.cos(a) * s, Math.sin(a) * s, 10 + this.rnd() * 40, 0.5 + this.rnd() * 0.6, 1.2 + this.rnd() * 1.2, n & 1 ? FX_FIRE : FX_DEBRIS, n & 1 ? 0 : 70, 1.5);
      }
      for (let n = 0; n < 12; n++) this.particles.spawn(inst.x + (this.rnd() - 0.5) * 8, inst.y + (this.rnd() - 0.5) * 8, FLOOR_Z + 8, (this.rnd() - 0.5) * 6, (this.rnd() - 0.5) * 6, 8 + this.rnd() * 10, 1.4 + this.rnd(), 2.2, FX_SMOKE, 0, 0.8);
      this.fires.push(inst.x, inst.y, 0.9);
    });
  }

  private kill(av: Avatar, reactor: boolean): void {
    if (av.dead || av === this.debugGod) return;
    av.dead = true;
    av.deathT = 0;
    av.blast = reactor;
    if (av === this.me) {
      this.hack = null;
      this.logOpen = false;
    }
    av.hp = 0;
    av.inst.model = av.set.dead;
    av.inst.yaw = this.fallYaw(av.yaw);
    if (reactor) {
      if (av === this.me && this.here) this.shake = 1.5;
      for (let n = 0; n < 160; n++) {
        const a = this.rnd() * TAU, s = 20 + this.rnd() * 90;
        this.particles.spawn(av.x + Math.cos(a) * 20, av.y + Math.sin(a) * 20, FLOOR_Z + 4, Math.cos(a) * s, Math.sin(a) * s, this.rnd() * 30, 0.6 + this.rnd(), 2.4 + this.rnd() * 2, FX_FIRE, 0, 0.8);
      }
    }
  }

  /** Fires, sparks and smoke from wrecked machines, hull damage and the reactor overload. */
  private updateFx(dt: number): void {
    const f = this.fires;
    for (let i = 0; i < f.length; i += 3) {
      const rate = f[i + 2];
      if (this.rnd() < rate * dt * 14) {
        this.particles.spawn(f[i] + (this.rnd() - 0.5) * 4, f[i + 1] + (this.rnd() - 0.5) * 4, FLOOR_Z + 1, (this.rnd() - 0.5) * 4, (this.rnd() - 0.5) * 4, 10 + this.rnd() * 12, 0.5 + this.rnd() * 0.4, 1 + this.rnd() * 0.9, FX_FIRE, 0, 0.5);
      }
      if (this.rnd() < rate * dt * 4) {
        this.particles.spawn(f[i] + (this.rnd() - 0.5) * 3, f[i + 1] + (this.rnd() - 0.5) * 3, FLOOR_Z + 8, (this.rnd() - 0.5) * 4, (this.rnd() - 0.5) * 4, 6 + this.rnd() * 6, 1.4 + this.rnd(), 1.6 + this.rnd() * 1.2, FX_SMOKE, 0, 0.4);
      }
      if (this.rnd() < rate * dt * 1.2) this.sparks(f[i], f[i + 1], FLOOR_Z + 6 + this.rnd() * 4, 3, FX_SPARK);
    }
    for (const m of this.machines) {
      m.hitT += dt;
      for (const inst of m.insts) inst.flash = Math.max(0, inst.flash - dt * 5);
      // Badly hurt, a machine spits sparks and smoke: it is close to going.
      if (!m.wrecked && m.hp < SYS_HP[m.sys] * 0.5 && this.fxr() < dt * (m.hp < SYS_HP[m.sys] * 0.25 ? 5 : 2)) {
        const inst = m.insts[(this.fxr() * m.insts.length) | 0] ?? m;
        this.fxSparks(inst.x + (this.fxr() - 0.5) * 6, inst.y + (this.fxr() - 0.5) * 6, FLOOR_Z + 6 + this.fxr() * 6);
      }
      // Live machines hum: the reactor and shields shed glowing motes.
      if (!m.wrecked && (m.sys === K_REACTOR || m.sys === K_SHIELDS) && this.rnd() < dt * 6) {
        const a = this.rnd() * TAU;
        this.particles.spawn(m.x + Math.cos(a) * 4, m.y + Math.sin(a) * 4, FLOOR_Z + 4 + this.rnd() * 8, 0, 0, 6 + this.rnd() * 6, 0.8, 1, m.sys === K_REACTOR ? FX_HEAL : FX_GOLD, 0, 0);
      }
    }
    // Breaches vent wisps of smoke and glittering debris out into space.
    for (const b of this.deck.breaches) {
      if (this.rnd() > dt * 3) continue;
      const W = this.deck.W, bx = ((b % W) + 0.5) * TILE, by = (((b / W) | 0) + 0.5) * TILE;
      let ox = 0, oy = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const i = this.tileAt(bx + dx * TILE, by + dy * TILE);
        if (i < 0 || this.deck.tile[i] === T_VOID) { ox = dx; oy = dy; }
      }
      this.particles.spawn(bx - ox * 4, by - oy * 4, FLOOR_Z + 3 + this.rnd() * 5, ox * 14 + (this.rnd() - 0.5) * 6, oy * 14 + (this.rnd() - 0.5) * 6, 0, 1.6, 1.2, this.rnd() < 0.5 ? FX_SMOKE : FX_DEBRIS, 0, 0.2);
    }
    this.updatePickups(dt);
  }

  /** A line on the feed: everyone's aboard, or (shared) one boarder's own. */
  private say(text: string, color: number, av?: Avatar): void {
    if (this.mode === HOST) {
      this.ev(['m', text, color, 0], av ? av.id : -1);
      if (!this.here || (av && av !== this.me)) return;
    }
    this.line(text, color);
  }

  private big(text: string, color: number): void {
    if (this.mode === HOST) {
      this.ev(['m', text, color, 1]);
      if (!this.here) return;
    }
    this.banner = { text, color, t: 3.5 };
    this.line(text, color);
  }

  private line(text: string, color: number): void {
    this.feed.push({ text, color, t: 3.2 });
    if (this.feed.length > 4) this.feed.shift();
  }

  /** A line from outside for the local boarder's feed (in a session: the world's news, a friend's chat). */
  note(text: string, color: number): void {
    if (this.here) this.line(text, color);
  }

  /** There is something to use where the boarder stands (the prompt names the use button): the touch USE lights. */
  get usable(): boolean {
    return !this.hack && !this.logOpen && this.prompt.startsWith(`${this.useKey()} - `);
  }

  /** The local player has a panel open (the hacking pads, the ship's log): Escape is its own. */
  get busy(): boolean {
    return this.hack !== null || this.logOpen;
  }

  // ------------------------------------------------------------------------------------------
  // The hive (setup.hive): eggs, membranes, the relic's cut, acid, and the bugs' way of fighting
  // ------------------------------------------------------------------------------------------

  /** A bug: the hive's crew. */
  private bug(c: Crew): boolean {
    return c.type >= BUG_CRAWLER;
  }

  /** The nearest boarder on their feet within `r` of a point (and, `sight`, in its line of sight), or null. */
  private nearestAvatar(x: number, y: number, r: number, sight: boolean): Avatar | null {
    let best: Avatar | null = null, bd = r;
    for (const av of this.avatars) {
      if (av.dead || av.out) continue;
      const d = Math.hypot(av.x - x, av.y - y);
      if (d < bd && (!sight || this.los(x, y, av.x, av.y))) { bd = d; best = av; }
    }
    return best;
  }

  /** An egg is still in this clutch. */
  private eggIn(k: number): boolean {
    for (const c of this.crew) if (c.state === ST_EGG && c.egg === k) return true;
    return false;
  }

  /**
   * The hive's own turn (single player and the host): a boarder near a clutch sets it wobbling and an
   * egg breaks out at the end of it; the relic's cut runs while someone stands by it; once the heart has
   * woken its walls give up their bugs one by one; acid on the floor burns.
   */
  private updateHive(dt: number): void {
    for (let k = 0; k < this.clutches.length; k++) {
      const cl = this.clutches[k];
      if (cl.burst) continue;
      cl.cool = Math.max(0, cl.cool - dt);
      if (cl.wob > 0) {
        cl.wob -= dt;
        if (cl.wob <= 0) {
          cl.wob = 0;
          const i = this.crew.findIndex((c) => c.state === ST_EGG && c.egg === k);
          if (i >= 0) this.hatch(i, cl);
        }
        continue;
      }
      if (cl.cool > 0 || !this.eggIn(k)) continue;
      if (this.nearestAvatar(cl.x, cl.y, HATCH_R, true)) {
        cl.wob = HATCH_WOB;
        this.ev(['hw', k]);
      }
    }
    const it = this.item;
    if (it && !it.taken && this.cut >= 0) {
      // (The cut is held, not keyed: it runs while anyone stands at the relic, and waits while nobody does.)
      this.cutBy = this.nearestAvatar(it.x, it.y, CUT_REACH, false);
      if (this.cutBy) {
        this.cut = Math.min(1, this.cut + dt / CUT_TIME);
        if (this.cut >= 1) this.relicFree(this.cutBy);
      }
    }
    if (this.woke > 0) {
      this.woke += dt;
      this.wakeT -= dt;
      if (this.wakeT <= 0) {
        this.wakeT = 1.2 + this.rnd() * 0.9;
        const i = this.crew.findIndex((c) => c.state === ST_EGG && c.egg === -2);
        if (i >= 0) this.hatch(i, null);
      }
    }
    this.updatePuddles(dt);
  }

  /** A bug comes out: from its clutch (toward whoever woke it), or out of the heart's wall where it lay. */
  private hatch(i: number, cl: ClutchRt | null): void {
    const c = this.crew[i];
    if (!c || c.state !== ST_EGG) return;
    const tgt = this.nearestAvatar(c.x, c.y, 1e9, false);
    if (cl) {
      const a = tgt ? Math.atan2(tgt.x - cl.x, tgt.y - cl.y) : this.rnd() * TAU;
      c.x = cl.x + Math.sin(a) * TILE;
      c.y = cl.y + Math.cos(a) * TILE;
      this.resolve(c, R_BODY);
      cl.cool = 2.2;
    }
    c.state = ST_COMBAT;
    c.alert = 1;
    c.fire = 0.5 + this.rnd() * 0.4;
    c.tgt = tgt;
    if (tgt) {
      c.lastX = tgt.x;
      c.lastY = tgt.y;
      c.yaw = Math.atan2(tgt.x - c.x, tgt.y - c.y);
    }
    this.place(c);
    this.fxHatch(c.x, c.y);
    this.snd('squish');
    this.ev(['hh', i, r10(c.x), r10(c.y)]);
  }

  private fxHatch(x: number, y: number): void {
    for (let n = 0; n < 16; n++) {
      const a = this.fxr() * TAU, s = 8 + this.fxr() * 26;
      this.particles.spawn(x, y, FLOOR_Z + 3, Math.cos(a) * s, Math.sin(a) * s, 8 + this.fxr() * 22, 0.4 + this.fxr() * 0.4, 1.3, n & 1 ? FX_HEAL : FX_DEBRIS, 80, 1.5);
    }
  }

  /** A shot hits a membrane: it gives way when its hp runs out (a sealed one shrugs it off). */
  private hitMembrane(k: number, dmg: number, by: Avatar | null): void {
    const dr = this.doors[k];
    if (!dr || !dr.locked) return;
    dr.leafA.flash = dr.leafB.flash = 0.7;
    if (this.mode === MIRROR) return;
    if (dr.seal >= 0) {
      if (by && dr.cool <= 0) { dr.cool = 4; this.say('SEALED - CLEAR THE EGG CHAMBER TO OPEN IT', ORANGE, by); }
      return;
    }
    dr.hp -= dmg;
    if (dr.hp <= 0) this.burstMembrane(k, true);
  }

  /** A membrane gives way (shot through, or withered when its nest was cleared): the neck is open for good. */
  private burstMembrane(k: number, shot: boolean): void {
    const dr = this.doors[k];
    if (!dr || !dr.locked) return;
    dr.locked = false;
    dr.hp = 0;
    dr.seal = -1;
    dr.stuck = 1;
    dr.open = 1;
    dr.lamp.model = this.memRim[2] ?? dr.lamp.model;
    for (let n = 0; n < 22; n++) {
      const a = this.fxr() * TAU, s = 6 + this.fxr() * 30;
      this.particles.spawn(dr.x, dr.y, FLOOR_Z + 2 + this.fxr() * 7, Math.cos(a) * s, Math.sin(a) * s, 4 + this.fxr() * 16, 0.5 + this.fxr() * 0.5, 1.4, n & 1 ? FX_HEAL : FX_DEBRIS, 70, 1.5);
    }
    this.snd('splat');
    if (this.mode === MIRROR) return;
    // The bugs beyond hear it go.
    this.alert(dr.x, dr.y, NOISE, false);
    this.ev(['hm', k, shot ? 1 : 0]);
  }

  /** A shot hits a clutch: it bursts when its hp runs out. */
  private hitClutch(k: number, dmg: number, by: Avatar | null): void {
    const cl = this.clutches[k];
    if (!cl || cl.burst) return;
    cl.inst.flash = 0.7;
    if (this.mode === MIRROR) return;
    cl.hp -= dmg;
    if (cl.hp <= 0) this.burstClutch(k, by);
  }

  /**
   * A clutch bursts: the eggs still in it die with it, and its resin is the shooter's. A nest with no
   * clutch left lets go of the membrane it held sealed.
   */
  private burstClutch(k: number, by: Avatar | null): void {
    const cl = this.clutches[k];
    if (!cl || cl.burst) return;
    cl.burst = true;
    cl.hp = 0;
    cl.wob = 0;
    if (this.clutchBurst) cl.inst.model = this.clutchBurst;
    // (A burst clutch is a low pool of shell: shots pass over it now. Only cover changes, which the deck's sig leaves out.)
    this.deck.cover[this.tileAt(cl.x, cl.y)] = 0;
    cl.inst.flash = 1;
    for (const c of this.crew) if (c.state === ST_EGG && c.egg === k) { c.state = ST_DEAD; c.gone = true; c.hp = 0; }
    this.fxHatch(cl.x, cl.y);
    this.snd('splat');
    if (this.mode === MIRROR) return;
    const who = by ?? this.me;
    const slot = who.tally.cargo.find((g) => g[0] === G_RESIN);
    if (slot) slot[1]++;
    else who.tally.cargo.push([G_RESIN, 1]);
    this.floater(cl.x, cl.y, 1, 'XENO RESIN', hex(0xc8ff6a));
    this.ev(['hc', k]);
    if (this.clutches.every((q) => q.room !== cl.room || q.burst)) {
      let opened = false;
      this.doors.forEach((dr, i) => {
        if (dr.seal === cl.room && dr.locked) { this.burstMembrane(i, false); opened = true; }
      });
      this.big(opened ? 'NEST CLEARED - THE SEALED MEMBRANE WITHERS' : 'NEST CLEARED', GREEN);
    }
  }

  /** E at the relic: the cut begins, and the heart wakes. */
  private startCut(av: Avatar): void {
    if (this.cut >= 0 || !this.item || this.item.taken) return;
    this.cut = 0;
    this.cutBy = av;
    this.woke = 1e-3;
    this.wakeT = 0.5;
    this.alarmT = 1e9;
    // Every bug in the cave hears it.
    this.alert(this.item.x, this.item.y, 1e9, true);
    this.snd('screech');
    this.big('THE HIVE WAKES - HOLD THE HEART', ALERT);
    this.ev(['hx']);
  }

  /** The cut is done: the relic is the cutter's. */
  private relicFree(av: Avatar): void {
    const it = this.item;
    if (!it || it.taken) return;
    it.taken = true;
    this.cut = 1;
    if (this.relicFreed) it.inst.model = this.relicFreed;
    av.tally.item = true;
    this.snd('bLoot', av);
    this.big(`${this.itemName()} CUT FREE - GET OUT`, GOLD);
    this.fxItem();
    this.ev(['I']);
  }

  /** Acid on the floor: it fades, and (single player and the host) burns whoever stands in it. */
  private updatePuddles(dt: number): void {
    for (let k = this.puddles.length - 1; k >= 0; k--) {
      const p = this.puddles[k];
      p.t -= dt;
      if (p.t <= 0) { this.puddles.splice(k, 1); continue; }
      if (this.fxr() < dt * 6) this.particles.spawn(p.x + (this.fxr() - 0.5) * 6, p.y + (this.fxr() - 0.5) * 6, FLOOR_Z + 0.5, 0, 0, 6 + this.fxr() * 6, 0.5, 1, FX_HEAL, 0, 0.6);
      if (this.mode === MIRROR) continue;
      for (const av of this.avatars) {
        if (av.dead || av.out || Math.hypot(av.x - p.x, av.y - p.y) > PUDDLE_R) continue;
        // (Burns come in bites of two, not a flicker of hurts every frame.)
        const acc = (this.burn.get(av.id) ?? 0) + PUDDLE_DPS * dt * this.dmgMul;
        if (acc >= 2) { this.burn.set(av.id, acc - 2); this.hitPlayer(av, 2); } else this.burn.set(av.id, acc);
      }
    }
  }
  private readonly burn = new Map<number, number>();

  /** A glob of acid lands: a splash, and a puddle that burns for a while. */
  private splash(x: number, y: number): void {
    if (this.puddles.length > 24) this.puddles.shift();
    this.puddles.push({ x, y, t: PUDDLE_T });
    for (let n = 0; n < 8; n++) {
      const a = this.fxr() * TAU, s = 6 + this.fxr() * 18;
      this.particles.spawn(x, y, FLOOR_Z + 2, Math.cos(a) * s, Math.sin(a) * s, 6 + this.fxr() * 14, 0.4, 1.2, FX_HEAL, 60, 1);
    }
  }

  /**
   * A bug in a fight that sees its boarder (or is in the middle of a strike): crawlers run in and bite,
   * guardians close and charge, spitters and the queen keep their distance and lob acid. Returns the
   * heading it wants.
   */
  private bugFight(c: Crew, P: Avatar, dist: number, dt: number): number {
    const sp = C_SPEED[c.type], dx = P.x - c.x, dy = P.y - c.y, ux = dx / (dist || 1), uy = dy / (dist || 1);
    c.fire -= dt;
    if (c.charge > 0) {
      // Head down and straight on, whatever is in the way: a wall ends it, and so does a boarder.
      c.charge -= dt;
      const ox = c.x, oy = c.y, v = sp * 3.2 * dt;
      this.move(c, c.chX * v, c.chY * v, R_BODY);
      c.moving = true;
      if (Math.hypot(c.x - ox, c.y - oy) < v * 0.3) c.charge = 0;
      for (const av of this.avatars) {
        if (av.dead || av.out || Math.hypot(av.x - c.x, av.y - c.y) > SPACING + 1.5) continue;
        this.hitPlayer(av, Math.round(C_DMG[c.type] * this.dmgMul));
        c.charge = 0;
        break;
      }
      return Math.atan2(c.chX, c.chY);
    }
    const yaw = Math.atan2(dx, dy);
    if (c.tele > 0) {
      c.tele -= dt;
      if (c.tele <= 0) this.bugStrike(c, P, dist, ux, uy);
      return yaw;
    }
    const melee = c.type === BUG_CRAWLER, guard = c.type === BUG_GUARDIAN;
    const reach = melee ? 2 * TILE : guard ? 6 * TILE : 9 * TILE;
    if (c.sees && c.fire <= 0 && dist <= reach && this.inView(c, P)) {
      c.tele = C_TELE[c.type];
      return yaw;
    }
    let mvx = 0, mvy = 0;
    if (melee || guard) {
      if (dist > (melee ? 1.3 : 2.5) * TILE) { mvx = ux; mvy = uy; }
      // (Crawlers come in on a weave, not a straight line.)
      if (melee) { const w = Math.sin(this.t * 5 + c.home * 1.7) * 0.6; mvx += -uy * w; mvy += ux * w; }
    } else {
      if (dist > 7 * TILE || !this.inView(c, P)) { mvx = ux; mvy = uy; }
      else if (dist < 4 * TILE) { mvx = -ux; mvy = -uy; }
      c.strafeT -= dt;
      if (c.strafeT <= 0) {
        c.strafeT = 1 + this.rnd() * 1.4;
        c.strafe = this.rnd() < 0.3 ? 0 : this.rnd() < 0.5 ? -1 : 1;
      }
      mvx += -uy * c.strafe * 0.8;
      mvy += ux * c.strafe * 0.8;
    }
    const ml = Math.hypot(mvx, mvy);
    if (ml > 0.01) {
      const v = sp / ml;
      const ox = c.x, oy = c.y;
      this.move(c, mvx * v * dt, mvy * v * dt, R_BODY);
      const moved = Math.hypot(c.x - ox, c.y - oy);
      if (moved < v * ml * dt * 0.3) c.strafe = -c.strafe;
      c.moving = moved > 0.01;
    }
    return yaw;
  }

  /** The end of a bug's wind-up: the bite, the charge, or the spit. */
  private bugStrike(c: Crew, P: Avatar, dist: number, ux: number, uy: number): void {
    c.fire = C_CD[c.type] + this.rnd() * 0.5;
    if (c.type === BUG_CRAWLER) {
      // A lunge: the bite lands if the boarder is still in reach.
      this.move(c, ux * TILE * 0.7, uy * TILE * 0.7, R_BODY);
      if (!P.dead && !P.out && Math.hypot(P.x - c.x, P.y - c.y) < 1.6 * TILE) this.hitPlayer(P, Math.round((C_DMG[c.type] + this.rnd() * 3) * this.dmgMul));
      this.snd('squish');
      return;
    }
    if (c.type === BUG_GUARDIAN) {
      c.charge = 0.8;
      c.chX = ux;
      c.chY = uy;
      this.snd('screech');
      return;
    }
    // Spitters (and the queen, three at a time): a glob of acid lobbed at the boarder, with a little lead.
    const lead = (dist / ACID_SPEED) * 0.5;
    const ax = P.x + P.lastMx * (P.moving ? SPEED : 0) * lead - c.x, ay = P.y + P.lastMy * (P.moving ? SPEED : 0) * lead - c.y;
    const n = C_BURST[c.type], base = Math.atan2(ax, ay);
    for (let k = 0; k < n; k++) {
      const a = base + (k - (n - 1) / 2) * 0.25 + (this.rnd() + this.rnd() - 1) * C_SPREAD[c.type];
      this.spawnBolt(c.x + Math.sin(a) * 3, c.y + Math.cos(a) * 3, Math.sin(a), Math.cos(a), ACID_SPEED, 1, Math.round(C_DMG[c.type] * this.dmgMul), null, GUN_ACID);
    }
    this.snd('spit');
    // The queen's shriek calls the walls as well.
    if (c.type === BUG_QUEEN && this.woke > 0 && this.rnd() < 0.4) this.wakeT = Math.min(this.wakeT, 0.1);
  }

  // ------------------------------------------------------------------------------------------
  // A shared interior: the host's side
  // ------------------------------------------------------------------------------------------

  /** A check that two machines built the same deck from the same setup. */
  get sig(): number {
    const d = this.deck;
    let h = (d.W * 73856093) ^ (d.H * 19349663) ^ (this.crew.length * 83492791) ^ (this.doors.length * 2971);
    for (let i = 0; i < d.tile.length; i++) h = (Math.imul(h, 16777619) ^ (d.tile[i] + d.block[i] * 7)) | 0;
    for (const c of this.crew) h = (Math.imul(h, 16777619) ^ (c.type + c.home * 5)) | 0;
    for (const t of d.taps) h = (Math.imul(h, 16777619) ^ ((t.ty * d.W + t.tx) * 4 + t.side)) | 0;
    return h;
  }

  /** How long the breached reactor has left (seconds; meaningful once `result.overload` is set). */
  get overTime(): number {
    return Math.max(0, this.overT);
  }

  avatar(id: number): Avatar | null {
    for (const av of this.avatars) if (av.id === id) return av;
    return null;
  }

  /** Shared: a pilot comes aboard through the airlock. `local`: they are this machine's player. */
  join(id: number, name: string, color: number, local = false, gear?: Gear): Avatar {
    const had = this.avatar(id);
    if (had) return had;
    const av = this.newAvatar(id, name, color, gear);
    this.avatars.push(av);
    // (Everyone aboard sees what they carry: the gun and the armour.)
    this.ev(['A+', id, name, color, av.gun, av.armor]);
    if (local) {
      this.me = av;
      this.here = true;
      this.camX = av.x;
      this.camY = av.y;
      this.titleT = 0;
    }
    return av;
  }

  /** A crew member's full health aboard her (guard, heavy, officer). */
  private crewHp(type: number): number {
    return Math.round(C_HP[type] * this.hpMul);
  }

  /** Shared: a boarder is off the deck (left, lost, or their pilot is gone from the session). */
  remove(id: number): void {
    const av = this.avatar(id);
    if (!av) return;
    this.avatars.splice(this.avatars.indexOf(av), 1);
    this.ev(['A-', id]);
    if (av === this.me) {
      this.here = false;
      this.hack = null;
      this.logOpen = false;
    }
  }

  /** Shared: a guest's newest controls for their avatar (frame `seq` of them). */
  control(id: number, c: FootControls, seq: number): void {
    const av = this.avatar(id);
    if (!av) return;
    const l = Math.hypot(c.ix, c.iy), k = l > 1 ? 1 / l : 1;
    av.ctl = { ix: l < 0.05 ? 0 : c.ix * k, iy: l < 0.05 ? 0 : c.iy * k, sprint: c.sprint, fire: c.fire, aim: c.aim, aimX: c.aimX, aimY: c.aimY, busy: c.busy, hold: !!c.hold };
    if (seq !== av.ack) { av.ack = seq; av.held = 0; }
  }

  /**
   * Shared: something a guest asks for their avatar: 'use' (E at the airlock 1, a locker 3, a cargo
   * pod 5, the quest item 6, with its index), 'hackOk' and 'hackFail' (the lock they were at: a
   * door's index, or -1 for the bridge console; the panel itself ran on their machine). Done only
   * if their avatar is really there, with some room for the line's delay.
   */
  act(id: number, what: string, a: number, b: number): void {
    const av = this.avatar(id);
    if (this.mode !== HOST || !av || av.dead || av.out) return;
    const SLACK = 9, d = this.deck;
    const near = (x: number, y: number, r: number): boolean => Math.hypot(x - av.x, y - av.y) < r + SLACK;
    if (what === 'use') {
      if (a === 1) {
        if (near(((d.hatch % d.W) + 0.5) * TILE, (((d.hatch / d.W) | 0) + 0.5) * TILE, USE + 1.5)) av.out = 'left';
      } else if (a === 3) {
        const l = this.lockers[b];
        if (l && !l.open && near(l.x, l.y, USE)) this.doUse(av, 3, b);
      } else if (a === 5) {
        const l = this.pods[b];
        if (l && !l.open && near(l.x, l.y, USE)) this.doUse(av, 5, b);
      } else if (a === 6) {
        if (this.item && !this.item.taken && near(this.item.x, this.item.y, USE)) this.doUse(av, 6, 0);
      }
    } else if (what === 'hackOk' || what === 'hackFail') {
      if (a >= 0) {
        const dr = this.doors[a];
        if (!dr || !dr.locked || !near(dr.x, dr.y, USE)) return;
      } else if (this.derelict || this.bridgeHeld || this.down[K_BRIDGE] || !near(this.consoleInst.x, this.consoleInst.y, USE + 1)) return;
      if (what === 'hackFail') this.hackFail(av, a);
      else if (a < 0 && this.bridgeCrew() > 0) this.say('CLEAR THE BRIDGE FIRST', ORANGE, av);
      else this.hackDone(av, a);
    }
  }

  /** Shared: what happened since this was last asked, each with whom it is for (-1: everyone aboard). */
  takeEvents(): { to: number; e: BoardEvent }[] {
    const o = this.out;
    this.out = [];
    return o;
  }

  /** Shared: the shots fired since this was last asked: x*10, y*10, heading*1000, speed, the boarder's pilot id + 1 (0: the crew's). */
  takeShots(): number[][] {
    const o = this.shots;
    this.shots = [];
    return o;
  }

  /** Shared: the interior as it stands, for a guest coming aboard. */
  stateWire(): BoardWire {
    return {
      setup: this.setup, sig: this.sig,
      doors: this.doors.map((dr) => (dr.locked ? 1 : 0)),
      mach: this.machines.map((m) => Math.max(0, Math.round(m.hp))),
      lockers: this.lockers.map((l) => (l.open ? 1 : 0)),
      taps: this.taps.map((t) => Math.round(t.cool * 10)),
      pods: this.pods.map((l) => (l.open ? 1 : 0)),
      item: this.item && this.item.taken ? 1 : 0,
      captured: this.captured ? 1 : this.bridgeHeld ? 2 : 0,
      over: this.result.overload ? [Math.round(this.overT * 10) / 10, this.overTotal] : [-1, 0],
      alarm: this.alarmT > 0 ? 1 : 0,
      pickups: this.pickups.filter((p) => !p.taken).map((p) => [p.id, p.kind, p.value, r10(p.x), r10(p.y)]),
      // (An egg that died in its clutch goes as dead with hp -1: a mirror leaves no body for it.)
      crew: this.crew.map((c) => [r10(c.x), r10(c.y), Math.round((c.state === ST_DEAD ? c.inst.yaw : c.yaw) * 100), c.state, c.gone ? -1 : Math.max(0, Math.round(c.hp))]),
      avatars: this.avatars.map((av) => [av.id, av.name, av.color, r10(av.x), r10(av.y), Math.round(av.yaw * 100), Math.max(0, Math.round(av.hp)), av.dead ? 1 : 0, av.gun, av.armor, av.cap, Math.round(av.charge)]),
      hive: this.hive ? { mem: this.doors.map((dr) => (dr.locked ? Math.round(dr.hp) : -1)), clu: this.clutches.map((c) => (c.burst ? -1 : Math.round(c.hp))), cut: Math.round(this.cut * 1000), woke: this.woke > 0 ? 1 : 0 } : undefined,
    };
  }

  /**
   * Shared: one guest's snapshot of the deck: [reactor seconds x10 (-1: sound), alarm, their own
   * avatar, the other boarders, the crew that changed, the machines' health, the shots fired].
   *   own:   [ack, held ms, x*10, y*10, hp, suit, stamina*100, flags (1 dead, 2 in the blast, 4 winded), kills, loot, charge*10]
   *   other: [pilot id, x*10, y*10, yaw*100, hp, flags (1 walking, 2 dead, 4 at a lock, 8 in the blast)]
   *   crew:  [index, x*10, y*10, yaw*20, hp, state | 8 walking | 16 sees a boarder | 32 alerted | 64 winding up]
   * A crewman is in it when something about him changed (twice over, since a snapshot may be lost;
   * the far ones one snapshot in four) and every two seconds regardless.
   */
  snapWire(id: number, shots: number[][], tick: number): unknown[] {
    const me = this.avatar(id);
    if (!me) return [];
    // (Their own place in hundredths: replayed from a tenth out, a small body grazing a corner slides round it
    // a frame early or late on the guest's screen, and the correction shows.)
    const own = [me.ack, Math.round(me.held * 1000), Math.round(me.x * 100), Math.round(me.y * 100), Math.max(0, Math.round(me.hp)), Math.round(me.suit), Math.round(me.stamina * 100), (me.dead ? 1 : 0) | (me.blast ? 2 : 0) | (me.winded ? 4 : 0), me.tally.kills, me.tally.loot, Math.round(me.charge * 10)];
    const others: number[][] = [];
    for (const av of this.avatars) {
      if (av === me) continue;
      others.push([av.id, r10(av.x), r10(av.y), Math.round(wrapAngle(av.yaw) * 100), Math.max(0, Math.round(av.hp)), (av.moving ? 1 : 0) | (av.dead ? 2 : 0) | (av.busy ? 4 : 0) | (av.blast ? 8 : 0)]);
    }
    const crew: number[][] = [];
    if (me.sentCrew.length < this.crew.length) { me.sentCrew = new Int32Array(this.crew.length); me.repCrew = new Uint8Array(this.crew.length); }
    for (let i = 0; i < this.crew.length; i++) {
      const c = this.crew[i];
      const f = c.state | (c.moving ? 8 : 0) | (c.sees ? 16 : 0) | (c.alert > 0 ? 32 : 0) | (c.tele > 0 ? 64 : 0);
      const x = r10(c.x), y = r10(c.y), yaw = Math.round(wrapAngle(c.yaw) * 20), hp = Math.max(0, Math.round(c.hp));
      const sig = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(yaw + 100, 83492791) ^ (hp << 8) ^ f) | 0;
      if (sig !== me.sentCrew[i]) { me.sentCrew[i] = sig; me.repCrew[i] = 2; }
      const far = Math.abs(c.x - me.x) > 260 || Math.abs(c.y - me.y) > 260;
      if (me.repCrew[i] > 0 ? !far || (i + tick) % 4 === 0 : (i + tick) % 40 === 0) {
        crew.push([i, x, y, yaw, hp, f]);
        if (me.repCrew[i] > 0) me.repCrew[i]--;
      }
    }
    // (The hive has no machines: its membranes', its clutches' and the relic's cut take their place.)
    const ms = this.hive ? [...this.doors.map((dr) => (dr.locked ? Math.max(0, Math.round(dr.hp)) : -1)), ...this.clutches.map((c) => Math.max(0, Math.round(c.hp))), Math.round(this.cut * 1000)] : this.machines.map((m) => Math.max(0, Math.round(m.hp)));
    const msig = ms.join();
    if (msig !== me.sentMach) { me.sentMach = msig; me.repMach = 3; }
    const mach = me.repMach > 0 || tick % 40 === 0 ? ms : 0;
    if (me.repMach > 0) me.repMach--;
    return [this.result.overload ? Math.round(this.overT * 10) : -1, this.alarmT > 0 ? 1 : 0, own, others, crew, mach, shots];
  }

  // ------------------------------------------------------------------------------------------
  // A guest's mirror of a shared interior
  // ------------------------------------------------------------------------------------------

  /** Mirror: the interior as the host has it now (on coming aboard), and which boarder is this machine's. */
  mirrorState(w: BoardWire, localId: number): void {
    this.mismatch = w.sig !== this.sig;
    if (!this.hive) w.doors.forEach((v, i) => {
      const dr = this.doors[i];
      if (!dr || dr.locked === (v === 1)) return;
      dr.locked = v === 1;
      dr.lamp.model = dr.locked ? this.lampRed : this.lampGreen;
    });
    w.mach.forEach((hp, i) => {
      const m = this.machines[i];
      if (!m) return;
      m.hp = hp;
      if (hp <= 0 && !m.wrecked) {
        m.wrecked = true;
        m.insts.forEach((inst, k) => { inst.model = m.wreck[k]; this.fires.push(inst.x, inst.y, 0.9); });
        if (!this.result.destroyed.includes(SYS[m.sys])) this.result.destroyed.push(SYS[m.sys]);
      }
    });
    w.taps?.forEach((v, i) => { const t = this.taps[i]; if (t) t.cool = v / 10; });
    w.lockers.forEach((v, i) => { const l = this.lockers[i]; if (l && v) { l.open = true; l.inst.model = this.lockOpenModel; } });
    w.pods.forEach((v, i) => { const l = this.pods[i]; if (l && v) { l.open = true; l.inst.model = this.podOpenModel; } });
    if (this.item && w.item) this.item.taken = true;
    // (2: the bridge is held, her crew still fighting.)
    if (w.captured) { this.bridgeHeld = true; this.consoleInst.model = this.consoleModels[1]; }
    if (w.captured === 1) this.captured = this.result.captured = true;
    if (w.over[0] >= 0) { this.result.overload = true; this.overT = w.over[0]; this.overTotal = w.over[1]; this.alarmT = 1e9; }
    else if (w.alarm) this.alarmT = 1;
    this.pickups.length = 0;
    for (const [id, kind, value, x, y] of w.pickups) this.mirrorPickup(id, kind, value, x / 10, y / 10, 0, 0, 0, 0, (id * 1.7) % TAU);
    w.crew.forEach(([x, y, yaw, state, hp], i) => {
      const c = this.crew[i];
      if (!c) return;
      c.x = x / 10; c.y = y / 10; c.yaw = yaw / 100; c.hp = Math.max(0, hp); c.state = state;
      c.gone = state === ST_DEAD && hp < 0;
      c.samples.length = 0;
      c.inst.model = state === ST_DEAD ? c.set.dead : state === ST_SURRENDER ? c.set.up : c.set.walk[0];
      this.place(c);
      if (state === ST_DEAD) c.inst.yaw = yaw / 100;
    });
    if (w.hive && this.hive) {
      // The hive: membranes burst or how much they have left, clutches burst, the cut and the heart.
      w.hive.mem.forEach((hp, i) => { const dr = this.doors[i]; if (!dr) return; if (hp < 0) this.burstMembrane(i, false); else dr.hp = hp; });
      w.hive.clu.forEach((hp, i) => { const cl = this.clutches[i]; if (!cl) return; if (hp < 0) this.burstClutch(i, null); else cl.hp = hp; });
      this.cut = w.hive.cut / 1000;
      if (w.hive.woke) this.woke = 1e-3;
      // (Bursting what had already gone threw its debris about: not news to someone just arriving.)
      this.particles.clear();
    }
    this.avatars.length = 0;
    for (const [id, name, color, x, y, yaw, hp, dead, gun, armor, cap, charge] of w.avatars) {
      const av = this.newAvatar(id, name, color, { ...defaultGear(), gun: gun ?? 0, armor: armor ?? 0 });
      if (cap > 0) { av.cap = cap; av.charge = clamp(charge ?? cap, 0, cap); }
      av.x = x / 10; av.y = y / 10; av.yaw = yaw / 100; av.hp = hp;
      this.avatars.push(av);
      this.pose(av, 0);
      if (dead) { av.dead = true; av.inst.model = av.set.dead; }
      if (id === localId) { this.me = av; this.here = true; }
    }
    this.camX = this.me.x;
    this.camY = this.me.y;
    this.pending.length = 0;
    this.corrX = this.corrY = 0;
  }

  /** Mirror: the host's clock now (ms), by this machine's reckoning: everyone else is shown a tenth of a second behind it. */
  mirrorNow(ms: number): void {
    this.hostMs = ms;
  }

  /** Mirror: something that happened aboard (see the `ev` calls for what each carries). */
  mirrorEvent(e: BoardEvent): void {
    const n = (i: number): number => (typeof e[i] === 'number' ? (e[i] as number) : 0);
    switch (e[0]) {
      case 'm':
        if (n(3)) this.banner = { text: String(e[1]), color: n(2), t: 3.5 };
        this.line(String(e[1]), n(2));
        break;
      case 's': sfx(e[1] as SfxName); break;
      case 'f': this.floater(n(1) / 10, n(2) / 10, n(3), String(e[4]), n(5)); break;
      case 'p+': this.mirrorPickup(n(1), n(2), n(3), n(4) / 10, n(5) / 10, n(6) / 10, n(7) / 10, n(8) / 10, n(9) / 10, n(10) / 100); break;
      case 'p-': {
        const p = this.pickups.find((q) => q.id === n(1)), av = this.avatar(n(2));
        if (!p) break;
        p.taken = true;
        if (p.kind === PK_MEDKIT || p.kind === PK_CELL) { if (av) this.fxHeal(av); } else this.fxCollect(p.x, p.y);
        break;
      }
      case 'U': {
        const dr = this.doors[n(1)];
        if (dr) { dr.locked = false; dr.lamp.model = this.lampGreen; }
        // (Someone else got it open first.)
        if (this.hack && this.hack.door === n(1)) this.hack = null;
        break;
      }
      case 'T': {
        // A charging point has filled someone's battery: it is coming back up.
        const t = this.taps[n(1)];
        if (t) t.cool = CHARGE_COOL;
        break;
      }
      case 'hf':
        if (n(1) >= 0) { const dr = this.doors[n(1)]; if (dr) dr.cool = 3; } else this.consoleCool = 3;
        this.alarmT = Math.max(this.alarmT, 6);
        break;
      case 'L': {
        const l = this.lockers[n(1)];
        if (!l || l.open) break;
        l.open = true;
        l.inst.model = this.lockOpenModel;
        const yaw = l.inst.yaw;
        if (l.credits > 0) this.fxBurst(l.x + Math.sin(yaw) * 2.5, l.y + Math.cos(yaw) * 2.5, 10, FX_GOLD);
        break;
      }
      case 'D': {
        const l = this.pods[n(1)];
        if (!l || l.open) break;
        l.open = true;
        l.inst.model = this.podOpenModel;
        this.fxBurst(l.x, l.y, 10, FX_SPARK);
        break;
      }
      case 'I':
        if (this.item && !this.item.taken) { this.item.taken = true; this.fxItem(); }
        break;
      case 'M': {
        const m = this.machines.find((q) => q.sys === n(1));
        if (!m || m.wrecked) break;
        m.wrecked = true;
        m.hp = 0;
        this.fxWreck(m);
        this.shake = Math.max(this.shake, 0.7);
        this.result.destroyed.push(SYS[m.sys]);
        if (m.sys === K_REACTOR) { this.result.overload = true; this.overTotal = this.overT = n(2); this.alarmT = 1e9; }
        break;
      }
      case 'B':
        this.bridgeHeld = true;
        this.consoleInst.model = this.consoleModels[1];
        if (this.hack && this.hack.door < 0) this.hack = null;
        break;
      case 'C':
        this.bridgeHeld = true;
        this.captured = this.result.captured = true;
        this.consoleInst.model = this.consoleModels[1];
        if (this.hack && this.hack.door < 0) this.hack = null;
        break;
      case 'k': {
        const c = this.crew[n(1)];
        if (c) { if (c.type === BUG_SPITTER || c.type === BUG_QUEEN) this.splash(c.x, c.y); this.mirrorDead(c, n(2) / 100); }
        break;
      }
      case 'hw': { const cl = this.clutches[n(1)]; if (cl && !cl.burst) cl.wob = HATCH_WOB; break; }
      case 'hh': {
        const c = this.crew[n(1)];
        if (!c || c.state !== ST_EGG) break;
        c.x = n(2) / 10; c.y = n(3) / 10;
        c.samples.length = 0;
        c.state = ST_COMBAT;
        this.place(c);
        this.fxHatch(c.x, c.y);
        break;
      }
      case 'hm': this.burstMembrane(n(1), n(2) === 1); break;
      case 'hc': this.burstClutch(n(1), null); break;
      case 'hx': this.cut = Math.max(0, this.cut); this.woke = Math.max(this.woke, 1e-3); this.alarmT = 1e9; break;
      case 'A+':
        if (!this.avatar(n(1))) this.avatars.push(this.newAvatar(n(1), String(e[2]), n(3), { ...defaultGear(), gun: n(4) > 0 ? n(4) : 0, armor: n(5) > 0 ? n(5) : 0 }));
        break;
      case 'A-': {
        const av = this.avatar(n(1));
        if (av && av !== this.me) this.avatars.splice(this.avatars.indexOf(av), 1);
        break;
      }
    }
  }

  private mirrorDead(c: Crew, fall: number): void {
    if (c.state === ST_DEAD) return;
    if (c.state === ST_EGG) { c.state = ST_DEAD; c.gone = true; return; }
    c.state = ST_DEAD;
    c.hp = 0;
    c.moving = false;
    // (He falls where the picture has him.)
    c.inst.model = c.set.dead;
    c.inst.yaw = fall;
    c.inst.flash = 0;
    this.fxKill(c);
  }

  /**
   * Mirror: a snapshot of the deck from the host (see `snapWire`), stamped with the host's clock.
   * The local boarder is put where the host has them and walked forward again through the frames it
   * had not seen; everyone else gets a sample to be drawn between.
   */
  mirrorSnap(rec: unknown[], at: number): void {
    if (!Array.isArray(rec) || rec.length < 7) return;
    const [over, alarm, own, others, crew, mach, shots] = rec as [number, number, number[], number[][], number[][], number[] | 0, number[][]];
    const me = this.me;
    if (over >= 0) {
      if (!this.result.overload) { this.result.overload = true; this.overTotal = Math.max(this.overTotal, over / 10); this.alarmT = 1e9; }
      if (Math.abs(this.overT - over / 10) > 0.35) this.overT = over / 10;
    } else if (alarm) this.alarmT = Math.max(this.alarmT, 0.3);
    else this.alarmT = 0;

    // This machine's own boarder.
    if (this.here && Array.isArray(own) && own.length >= 8) {
      const [ack, held, x, y, hp, suit, stam, fl] = own;
      if (hp + suit < me.hp + me.suit - 0.5 && !me.dead) {
        me.suitT = 0;
        if (me.tapT > 0) me.tapLock = true;
        this.hitFlash = 1;
        this.shake = Math.max(this.shake, 0.25);
        me.inst.flash = 0.8;
        sfx('bHurt');
      }
      me.hp = hp;
      me.suit = suit;
      // Breath runs on both machines; the host's word wins when they drift apart, and on being winded.
      if (Math.abs(me.stamina - stam / 100) > 0.12) me.stamina = stam / 100;
      if (fl & 4) me.winded = true;
      // The charge this machine spent on its own shots is not in the host's word yet: only a lower
      // figure, or a cell picked up (more by a few), is taken.
      if (own.length >= 11) {
        // (Filling at a charging point, the host is a beat behind: only a figure well below this machine's own is taken.)
        const hc = own[10] / 10, lag = me.tapAgo < 0.6 ? (me.cap / CHARGE_FILL) * 0.6 : 0;
        if (hc < me.charge - lag || hc > me.charge + 3) me.charge = hc;
      }
      if (own.length >= 10) { me.tally.kills = own[8]; me.tally.loot = own[9]; }
      if ((fl & 1) && !me.dead) this.kill(me, (fl & 2) !== 0);
      if (!me.dead) {
        while (this.pending.length && this.pending[0].seq < ack) this.pending.shift();
        const o = { x: x / 100, y: y / 100 };
        for (const p of this.pending) {
          const dt = p.seq === ack ? p.dt - held / 1000 : p.dt;
          if (dt > 0.0005) this.move(o, p.vx * dt, p.vy * dt, R_BODY);
        }
        const ex = o.x - me.x, ey = o.y - me.y;
        this.lastError = Math.hypot(ex, ey);
        if (this.lastError > 30) {
          me.x = o.x;
          me.y = o.y;
          this.corrX = this.corrY = 0;
        } else {
          this.corrX = ex;
          this.corrY = ey;
        }
      }
    }

    for (const r of others) {
      const av = this.avatar(r[0]);
      if (!av || av === me) continue;
      const fl = r[5];
      if (r[4] < av.hp) av.inst.flash = 0.8;
      av.hp = r[4];
      av.moving = (fl & 1) !== 0;
      av.busy = (fl & 4) !== 0;
      if ((fl & 2) && !av.dead) {
        // (He falls where the picture has him.)
        const s = av.samples[av.samples.length - 1];
        if (s) { av.x = s.x; av.y = s.y; }
        this.kill(av, (fl & 8) !== 0);
      }
      this.sample(av.samples, at, r[1] / 10, r[2] / 10, r[3] / 100);
    }

    for (const r of crew) {
      const c = this.crew[r[0]];
      if (!c) continue;
      const f = r[5], state = f & 7;
      if (r[4] < c.hp && state !== ST_DEAD) { c.hitT = 0; c.inst.flash = 1; }
      c.hp = r[4];
      this.sample(c.samples, at, r[1] / 10, r[2] / 10, r[3] / 20);
      if (state === ST_DEAD) {
        // (An egg that died in its clutch leaves no body.)
        if (c.state === ST_EGG) { c.state = ST_DEAD; c.gone = true; } else this.mirrorDead(c, this.fallYaw(r[3] / 20));
      } else if (c.state !== ST_DEAD) {
        if (c.state === ST_EGG && state !== ST_EGG) {
          // Hatched (the snapshot beat the event here).
          c.x = r[1] / 10; c.y = r[2] / 10;
          this.place(c);
          this.fxHatch(c.x, c.y);
        }
        c.state = state;
      }
      c.moving = (f & 8) !== 0;
      c.sees = (f & 16) !== 0;
      c.alert = f & 32 ? Math.max(c.alert, 0.2) : 0;
      c.tele = f & 64 ? Math.max(c.tele, 0.12) : 0;
    }

    if (Array.isArray(mach) && this.hive) {
      // The hive's: each membrane (-1 burst), each clutch, then the relic's cut in thousandths.
      const nd = this.doors.length, nc = this.clutches.length;
      mach.forEach((hp, i) => {
        if (i < nd) {
          const dr = this.doors[i];
          if (hp < 0) this.burstMembrane(i, false);
          else if (dr.locked) { if (hp < dr.hp) dr.leafA.flash = dr.leafB.flash = 0.7; dr.hp = hp; }
        } else if (i < nd + nc) {
          const cl = this.clutches[i - nd];
          if (cl.burst) return;
          if (hp < cl.hp) cl.inst.flash = 0.7;
          cl.hp = hp;
        } else if (hp >= 0) this.cut = hp / 1000;
      });
    } else if (Array.isArray(mach)) mach.forEach((hp, i) => {
      const m = this.machines[i];
      if (!m || m.wrecked) return;
      if (hp < m.hp) { m.hitT = 0; for (const inst of m.insts) inst.flash = 0.7; }
      m.hp = hp;
    });

    // Shots show when the picture of who fired them has caught up.
    if (Array.isArray(shots)) for (const w of shots) if (w[4] !== me.id + 1 || !this.here) this.lateShots.push({ at: at + B_INTERP, w });
  }

  /** How far the local boarder was from the host's word at the last snapshot (deck units), for tests. */
  lastError = 0;

  /** Mirror: a sample of where the host had someone. One who had been still gets a sample just before, so they are not shown setting off early. */
  private sample(list: { t: number; x: number; y: number; yaw: number }[], t: number, x: number, y: number, yaw: number): void {
    const last = list[list.length - 1];
    if (last) {
      if (t <= last.t) return;
      if (t - last.t > 120) list.push({ t: t - 55, x: last.x, y: last.y, yaw: last.yaw });
    }
    list.push({ t, x, y, yaw });
    while (list.length > 8) list.shift();
  }

  /** Where a list of samples puts someone at host time `t`. */
  private between(list: { t: number; x: number; y: number; yaw: number }[], t: number, o: { x: number; y: number; yaw: number }): void {
    if (!list.length) return;
    let b = list.length - 1;
    while (b > 0 && list[b - 1].t >= t) b--;
    const B = list[b], A = b > 0 ? list[b - 1] : null;
    if (!A || t >= B.t) { o.x = B.x; o.y = B.y; o.yaw = B.yaw; return; }
    const k = clamp((t - A.t) / (B.t - A.t), 0, 1);
    o.x = A.x + (B.x - A.x) * k;
    o.y = A.y + (B.y - A.y) * k;
    o.yaw = A.yaw + wrapAngle(B.yaw - A.yaw) * k;
  }

  /** Mirror: this frame's controls for the host, and the frame kept to be walked again from the host's next word. */
  private sendFoot(c: FootControls, dt: number): void {
    const me = this.me, seq = ++this.footSeq;
    const flags = (c.sprint ? 1 : 0) | (c.fire ? 2 : 0) | (c.aim ? 4 : 0) | (c.busy ? 8 : 0) | (c.hold ? 16 : 0);
    this.footMsg = [seq, Math.round(c.ix * 100), Math.round(c.iy * 100), flags, c.aim ? r10(c.aimX) : 0, c.aim ? r10(c.aimY) : 0];
    // What the avatar walked this frame (as fast as it was going), without what walls took off it.
    // (The speed stepAvatar walked at, sprint and armour and all: judged again here from the stamina left after it, it
    // could disagree at the bottom of the bar, and the replay walked a different path from the host's.)
    const sp = me.moving && dt > 0 ? this.footSpeed(me) : 0;
    this.pending.push({ seq, vx: c.ix * sp, vy: c.iy * sp, dt });
    if (this.pending.length > 120) this.pending.shift();
    // What is left of the host's last correction eases in.
    const k = 1 - Math.exp(-dt / 0.05);
    if (this.corrX || this.corrY) {
      this.move(me, this.corrX * k, this.corrY * k, R_BODY);
      this.corrX -= this.corrX * k;
      this.corrY -= this.corrY * k;
    }
  }

  /** Mirror: the frame's controls to send (unreliable), or null if the local boarder is not walking the deck. */
  takeControls(): number[] | null {
    const m = this.footMsg;
    this.footMsg = null;
    return m;
  }

  /** Mirror: what to ask the host since this was last asked (reliable): ['use', kind, index], ['hackOk', door], ['hackFail', door]. */
  takeRequests(): (number | string)[][] {
    const a = this.asks;
    this.asks = [];
    return a;
  }

  /** Mirror: the other boarders where the host had them a moment ago, and the shots whose moment has come. */
  private mirrorOthers(dt: number): void {
    const t = this.hostMs - B_INTERP, o = { x: 0, y: 0, yaw: 0 };
    for (const av of this.avatars) {
      if (av === this.me && this.here) continue;
      if (av.dead) { av.inst.flash = Math.max(0, av.inst.flash - dt * 6); continue; }
      o.x = av.x; o.y = av.y; o.yaw = av.yaw;
      this.between(av.samples, t, o);
      av.x = o.x; av.y = o.y; av.yaw = o.yaw;
      if (av.moving) av.walk += (dt * SPEED) / STRIDE;
      this.pose(av, dt);
    }
    let n = 0;
    while (n < this.lateShots.length && this.lateShots[n].at <= this.hostMs) {
      const [x, y, a, speed, who, gun] = this.lateShots[n++].w;
      const dx = Math.sin(a / 1000), dy = Math.cos(a / 1000);
      // (A crew shot with gun -1 on the wire is a spitter's glob of acid.)
      this.spawnBolt(x / 10, y / 10, dx, dy, speed, who ? 0 : 1, 0, null, who && gun > 0 ? gun - 1 : !who && gun === -1 ? GUN_ACID : -1);
      if (this.here) sfx(who ? 'bGun' : 'bGunEnemy');
      this.fxMuzzle(x / 10, y / 10, dx, dy, who ? 30 : 25, who ? FX_GOLD : FX_RED);
    }
    if (n) this.lateShots.splice(0, n);
  }

  /** Mirror: the crew where the host had them a moment ago, walking, winding up, hands up or fallen as it said. */
  private mirrorCrew(dt: number): void {
    const t = this.hostMs - B_INTERP, o = { x: 0, y: 0, yaw: 0 };
    for (const c of this.crew) {
      c.inst.flash = Math.max(0, c.inst.flash - dt * 6);
      if (c.state === ST_DEAD || c.state === ST_EGG) continue;
      c.hitT += dt;
      o.x = c.x; o.y = c.y; o.yaw = c.yaw;
      this.between(c.samples, t, o);
      c.x = o.x; c.y = o.y; c.yaw = o.yaw;
      if (c.state === ST_SURRENDER) c.inst.model = c.set.up;
      else {
        if (c.moving) c.walk += (dt * C_SPEED[c.type]) / STRIDE;
        c.inst.model = c.moving ? c.set.walk[walkFrame(c.walk)] : c.set.walk[0];
        // (A bug winding up rears to strike rather than showing a muzzle's glint.)
        if (c.tele > 0) { c.tele -= dt; if (this.bug(c)) c.inst.model = c.set.up; else this.fxWindUp(c); }
      }
      this.place(c);
    }
  }

  // ------------------------------------------------------------------------------------------
  // Drawing
  // ------------------------------------------------------------------------------------------

  /** Draws the WHOLE frame: it must overwrite every pixel of fb.color (space is not drawn while aboard). */
  draw(fb: FrameBuffer, stacks: StackRenderer, time: number): void {
    const W = fb.width, H = fb.height;
    const cam = this.cam, p = this.camP;
    // Frame the deck, not the void: zoom so the beam fills the view, and keep the camera within a
    // tile or so of the hull (centring the deck on an axis where it is smaller than the view).
    const sh = this.shake * 2.2;
    const zoom = H >= 200 ? ZOOM : 1.5;
    // Glide to the chosen view (a quarter of a second or so); the first frame starts there.
    const k = this.camReady ? 1 - Math.exp(-14 * Math.min(0.1, Math.max(0, time - this.drawT))) : 1;
    this.drawT = time;
    p.yaw += (VIEW_YAW[this.view] - p.yaw) * k;
    p.pitch += (VIEW_PITCH[this.view] - p.pitch) * k;
    if (Math.abs(p.yaw - VIEW_YAW[this.view]) < 1e-3) p.yaw = VIEW_YAW[this.view];
    if (Math.abs(p.pitch - VIEW_PITCH[this.view]) < 1e-3) p.pitch = VIEW_PITCH[this.view];
    // Clamp in the view's own axes (turned with it): a = across the screen, b = up it.
    const halfW = W / (2 * zoom), halfH = H / (2 * zoom * Math.sin(p.pitch));
    const dw = this.deck.W * TILE, dh = this.deck.H * TILE;
    const rx = Math.cos(p.yaw), ry = -Math.sin(p.yaw), fx = -ry, fy = rx;
    const span = (ux: number, uy: number): [number, number] => {
      const v = [0, dw * ux, dh * uy, dw * ux + dh * uy];
      return [Math.min(...v), Math.max(...v)];
    };
    const [a0, a1] = span(rx, ry), [b0, b1] = span(fx, fy);
    const ca = this.camX * rx + this.camY * ry, cb = this.camX * fx + this.camY * fy;
    const a = a1 - a0 <= 2 * halfW ? (a0 + a1) / 2 : clamp(ca, a0 + halfW, a1 - halfW);
    const b = b1 - b0 <= 2 * halfH ? (b0 + b1) / 2 : clamp(cb, b0 + halfH, b1 - halfH);
    const tx = a * rx + b * fx, ty = a * ry + b * fy;
    p.tx = tx + (sh > 0 ? (this.rnd() - 0.5) * sh : 0);
    p.ty = ty + (sh > 0 ? (this.rnd() - 0.5) * sh : 0);
    p.zoom = zoom;
    cam.set(p);
    cam.update(W, H);
    this.camReady = true;

    const saved = stacks.camera, sx = stacks.sunX, sy = stacks.sunY, sz = stacks.sunZ, light = stacks.light;
    stacks.camera = cam;
    stacks.setSun(0.3, -0.5, -1);
    stacks.light = 1;
    for (const list of this.chunks) {
      if (!stacks.visible(list[list.length > 1 ? 1 : 0])) continue;
      for (const inst of list) stacks.draw(inst);
    }
    for (const dr of this.doors) {
      if (!stacks.visible(dr.lamp)) continue;
      stacks.draw(dr.lamp);
      if (dr.open < 0.98) {
        stacks.draw(dr.leafA);
        stacks.draw(dr.leafB);
      }
    }
    for (const m of this.machines) for (const inst of m.insts) if (stacks.visible(inst)) stacks.draw(inst);
    if (!this.hive && stacks.visible(this.consoleInst)) stacks.draw(this.consoleInst);
    for (const cl of this.clutches) {
      if (!stacks.visible(cl.inst)) continue;
      // A clutch about to give up an egg shivers.
      const w = cl.wob > 0 ? Math.min(1, cl.wob * 2) : 0;
      cl.inst.roll = w * 0.12 * Math.sin(time * 47);
      cl.inst.pitch = w * 0.1 * Math.sin(time * 39 + 1);
      stacks.draw(cl.inst);
    }
    for (const l of this.lockers) if (stacks.visible(l.inst)) stacks.draw(l.inst);
    // (In the dark of a dead ship or a hive the charging points are drawn over it, lit by their own light.)
    if (!this.derelict && !this.hive) this.drawTaps(stacks, time);
    for (const l of this.pods) if (stacks.visible(l.inst)) stacks.draw(l.inst);
    for (const inst of this.wreckage) if (stacks.visible(inst)) stacks.draw(inst);
    for (const pk of this.pickups) if (!pk.taken && stacks.visible(pk.inst)) stacks.draw(pk.inst);
    for (let i = 0; i < this.crew.length; i++) {
      const c = this.crew[i];
      if (c.state === ST_EGG || c.gone || !stacks.visible(c.inst)) continue;
      if (c.state !== ST_DEAD && !this.bug(c)) this.drawShadow(stacks, c.x, c.y);
      // Hostile crew stand in a red ring; one who has given up loses it.
      const ring = this.crewRings[i];
      if (ring && c.state !== ST_DEAD && c.state !== ST_SURRENDER) {
        ring.x = c.x;
        ring.y = c.y;
        stacks.draw(ring);
      }
      // (Bugs are low to the ground: seen from above they read as they are, with no lean.)
      this.lean(c.inst, c.state !== ST_DEAD && !this.bug(c));
      stacks.draw(c.inst);
    }
    // The boarders, this machine's own last (each stands in a ring of their colour while on their feet).
    for (let pass = 0; pass < 2; pass++)
      for (const av of this.avatars) {
        if ((av === this.me) !== (pass === 1)) continue;
        if (!av.dead) {
          av.ring.x = av.x;
          av.ring.y = av.y;
          stacks.draw(av.ring);
        }
        this.lean(av.inst, !av.dead);
        stacks.draw(av.inst);
      }
    if (this.hive) {
      // The cave has no space round it: whatever the rock does not cover is rock in shadow.
      this.drawCaveBack(fb);
    } else {
      this.drawSpace(fb);
      this.drawDock(fb);
    }
    outlinePass(fb, cam);
    if (this.derelict || this.hive) this.lampMask(fb, time);
    this.drawGlows(fb, time);
    if (this.derelict || this.hive) this.drawTaps(stacks, time);
    if (this.hive) {
      // The growths glow over the dark; the relic (or the hollow it left) is lit by its own light.
      for (const g of this.growths) if (stacks.visible(g.inst)) stacks.draw(g.inst);
      if (this.item) {
        this.item.inst.z = FLOOR_Z;
        if (this.cut >= 0 && this.cut < 1) this.item.inst.flash = 0.3 + 0.3 * Math.sin(time * 18);
        stacks.draw(this.item.inst);
      }
    }
    if (this.derelict) {
      // Dead ship: the few lights that still burn sit on top of the darkness.
      for (const l of this.emLamps) if (stacks.visible(l.inst)) stacks.draw(l.inst);
      if (this.item && !this.item.taken) {
        this.item.inst.z = FLOOR_Z + 0.5;
        stacks.draw(this.item.inst);
      }
    }
    stacks.camera = saved;
    stacks.setSun(sx, sy, sz);
    stacks.light = light;

    this.particles.draw(fb, cam);
    for (let i = 0; i < BOLTS; i++) {
      if (this.blife[i] <= 0) continue;
      // Each gun's bolt looks its own: the arc rifle's long and blue-white, shotgun slugs short.
      const gun = this.bown[i] === 0 ? GUNS[this.bgun[i]] : undefined, arc = (gun?.draw ?? 0) > 0;
      const vx = this.bvx[i], vy = this.bvy[i], k = (arc ? 12 : gun && gun.pellets > 1 ? 4 : 7) / (Math.hypot(vx, vy) || 1);
      if (this.bgun[i] === GUN_ACID) {
        // A spitter's glob: a fat, glowing blob with a short drip of a trail.
        drawBeam(fb, cam, this.bx[i] - vx * k * 0.5, this.by[i] - vy * k * 0.5, GUN_Z - 1.4, this.bx[i], this.by[i], GUN_Z - 1.4, BOLT_SHADOW, BOLT_SHADOW, true);
        drawBeam(fb, cam, this.bx[i] - vx * k * 0.5, this.by[i] - vy * k * 0.5, GUN_Z, this.bx[i], this.by[i], GUN_Z, ACID_CORE, ACID_GLOW, true);
        drawBeam(fb, cam, this.bx[i] - vx * k * 0.15, this.by[i] - vy * k * 0.15, GUN_Z + 0.6, this.bx[i], this.by[i], GUN_Z + 0.6, ACID_CORE, ACID_CORE, true);
        continue;
      }
      const pl = this.bown[i] === 0;
      // A dark line under every bolt keeps it readable on any deck, gold or red or blue.
      drawBeam(fb, cam, this.bx[i] - vx * k, this.by[i] - vy * k, GUN_Z - 1.4, this.bx[i], this.by[i], GUN_Z - 1.4, BOLT_SHADOW, BOLT_SHADOW, true);
      drawBeam(fb, cam, this.bx[i] - vx * k, this.by[i] - vy * k, GUN_Z, this.bx[i], this.by[i], GUN_Z, arc ? hex(0xeaffff) : pl ? hex(0xfff6d0) : hex(0xffe0d8), arc ? hex(0x4a90ff) : pl ? hex(0xffb040) : hex(0xff3030), true);
    }

    this.drawWorldHud(fb, time);
    this.drawHud(fb, time);
    // Last, so no panel hides the way out.
    this.drawAirlockPointer(fb, time);
    this.drawChargePointer(fb, time);
  }

  /**
   * Seen from straight above a figure is only a helmet and shoulders, so a view steeper than LEAN_VIEW
   * leans the people back toward the screen's top (about their feet, whichever way they face), as top-down
   * games draw their people: they keep a body and a face. Bodies on the floor stay flat.
   */
  private lean(inst: StackInstance, standing: boolean): void {
    const t = standing ? Math.max(0, this.camP.pitch - LEAN_VIEW) : 0;
    if (t <= 0) {
      inst.pitch = inst.roll = 0;
      return;
    }
    // Model up must point along (sin t) * screen up + (cos t) * world up; worked out in the figure's own turn.
    const rel = inst.yaw - this.camP.yaw, st = Math.sin(t);
    inst.pitch = Math.asin(-st * Math.cos(rel));
    inst.roll = Math.atan2(-st * Math.sin(rel), Math.cos(t));
  }

  /** Queue a light for the darkness mask: world position, inner/outer radius (world units), peak 0..1. */
  private addLight(x: number, y: number, rIn: number, rOut: number, peak: number): void {
    if (!projectPoint(this.cam, x, y, FLOOR_Z, this.pp)) return;
    const z = this.cam.zoom, ro = rOut * z;
    if (this.pp.sx < -ro || this.pp.sy < -ro || this.pp.sx > this.cam.W + ro || this.pp.sy > this.cam.H + ro) return;
    this.lights.push(this.pp.sx, this.pp.sy, rIn * z, ro, peak);
  }

  /**
   * Derelict lighting: a dithered darkness over the frame, lifted around the pilot's helmet lamp,
   * flickering emergency lamps, fires and the hatch. Light falls off as a circle on the deck.
   */
  private lampMask(fb: FrameBuffer, time: number): void {
    const W = fb.width, H = fb.height, n = W * H;
    if (this.dark.length !== n) this.dark = new Uint8Array(n);
    const dk = this.dark;
    // (The hive is darker than a dead ship: rock, with no hull lights at all.)
    dk.fill(this.hive ? 44 : 62);
    const L = this.lights;
    L.length = 0;
    const flick = 0.92 + 0.08 * Math.sin(time * 23) * Math.sin(time * 7.3);
    for (const av of this.avatars) if (!av.dead) this.addLight(av.x, av.y, 2.6 * TILE, 7 * TILE, flick);
    for (const l of this.emLamps) this.addLight(l.inst.x, l.inst.y, 0, 2.4 * TILE, 0.39 + (l.phase % 1) * 0.08 + worldBeat.kick * 0.08);
    const f = this.fires;
    for (let i = 0; i < f.length; i += 3) this.addLight(f[i], f[i + 1], 0, 2 * TILE, 0.42 + 0.08 * Math.sin(time * 9 + i));
    const d = this.deck;
    if (this.hive) {
      // The cave: daylight in at the mouth, the growths' glow on the rock, the clutches and the acid faintly.
      const [hx, hy] = this.hatchXY();
      this.addLight(hx + TILE, hy, 2.5 * TILE, 8 * TILE, 1);
      for (const g of this.growths) this.addLight(g.inst.x, g.inst.y, 0, 2.9 * TILE, 0.5 + 0.06 * Math.sin(time * 1.3 + g.phase * 6) + worldBeat.kick * 0.05);
      for (const cl of this.clutches) if (!cl.burst) this.addLight(cl.x, cl.y, 0, 1.6 * TILE, 0.3 + (cl.wob > 0 ? 0.2 : 0));
      for (const p of this.puddles) this.addLight(p.x, p.y, 0, 1.3 * TILE, 0.36 * Math.min(1, p.t));
      if (this.item) this.addLight(this.item.x, this.item.y, 0, 2.6 * TILE, this.item.taken ? 0.3 : 0.6 + 0.12 * Math.sin(time * 4));
    } else this.addLight(((d.hatch % d.W) + 0.5) * TILE, (((d.hatch / d.W) | 0) + 0.5) * TILE, 0, 2.5 * TILE, 0.55);
    // Charging points light the dark round them (dim while they come back up, bright while one fills a battery).
    this.taps.forEach((t, i) => this.addLight(t.x, t.y, 0, 3 * TILE, this.tapUser(i) ? 0.8 : t.cool > 0 ? 0.3 : 0.62 + worldBeat.kick * 0.08));
    if (this.item && !this.item.taken) this.addLight(this.item.x, this.item.y, 0, 2 * TILE, 0.55 + 0.15 * Math.sin(time * 4));
    const iS = 1 / Math.sin(this.camP.pitch);
    for (let k = 0; k < L.length; k += 5) {
      const cx = L[k], cy = L[k + 1], ri = L[k + 2], ro = L[k + 3], pk = L[k + 4] * 255;
      const x0 = Math.max(0, Math.floor(cx - ro)), x1 = Math.min(W - 1, Math.ceil(cx + ro));
      const ry = ro / iS;
      const y0 = Math.max(0, Math.floor(cy - ry)), y1 = Math.min(H - 1, Math.ceil(cy + ry));
      const span = Math.max(1, ro - ri);
      for (let y = y0; y <= y1; y++) {
        const dy = (y - cy) * iS, dy2 = dy * dy;
        let idx = y * W + x0;
        for (let x = x0; x <= x1; x++, idx++) {
          const dx = x - cx, dd = Math.sqrt(dx * dx + dy2);
          if (dd >= ro) continue;
          const v = dd <= ri ? pk : (pk * (ro - dd)) / span;
          if (v > dk[idx]) dk[idx] = v;
        }
      }
    }
    // Apply in 8 dithered steps, shadows cooled toward blue.
    const col = fb.color;
    for (let y = 0; y < H; y++) {
      let idx = y * W;
      const brow = (y & 3) << 2;
      for (let x = 0; x < W; x++, idx++) {
        const v = dk[idx];
        if (v >= 250) continue;
        const q = Math.min(16, Math.floor((v * 16) / 255 + BAYER4[brow | (x & 3)])) / 16;
        const c = col[idx];
        const r0 = c & 255, g0 = (c >> 8) & 255, b0 = (c >> 16) & 255;
        const l = (r0 * 3 + g0 * 6 + b0) * 0.1, ds = (1 - q) * 0.75;
        const r = (r0 + (l - r0) * ds) * q, g = (g0 + (l - g0) * ds) * q, b = Math.min(255, (b0 + (l - b0) * ds) * Math.min(1, q * 1.2) + 10 * (1 - q));
        col[idx] = (0xff000000 | ((b | 0) << 16) | ((g | 0) << 8) | (r | 0)) >>> 0;
      }
    }
  }

  /** The charging points, each showing on its meter the battery filling at it, its coming back up, or full and ready. */
  private drawTaps(stacks: StackRenderer, time: number): void {
    this.taps.forEach((t, i) => {
      const by = this.tapUser(i);
      t.inst.model = by ? this.tapModels[0][clamp(Math.floor((by.charge / by.cap) * 4 + (time * 4) % 1), 0, 4)]
        : t.cool > 0 ? this.tapModels[1][clamp(Math.floor((1 - t.cool / CHARGE_COOL) * 4), 0, 3)] : this.tapModels[0][4];
      t.inst.flash = by ? 0.25 + 0.2 * Math.sin(time * 14) : t.cool > 0 ? 0 : 0.15 * worldBeat.kick;
      if (stacks.visible(t.inst)) stacks.draw(t.inst);
    });
  }

  /** Whether a point is inside the last drawn frame (crew never open fire from off screen). */
  private onScreen(x: number, y: number): boolean {
    if (!this.camReady) return true;
    if (!projectPoint(this.cam, x, y, GUN_Z, this.pp)) return false;
    return this.pp.sx > 2 && this.pp.sy > 2 && this.pp.sx < this.cam.W - 2 && this.pp.sy < this.cam.H - 2;
  }

  /**
   * Light thrown on the deck by emissive things: a dithered additive tint falling off with distance
   * (an ellipse on the floor), pulsing gently for the reactor. Crisp: three ordered-dither steps.
   */
  private drawGlows(fb: FrameBuffer, time: number): void {
    const glow = (x: number, y: number, rad: number, rgb: number, k: number): void => {
      if (!projectPoint(this.cam, x, y, FLOOR_Z, this.pp)) return;
      const W = fb.width, H = fb.height, R = rad * this.cam.zoom, iS = 1 / Math.sin(this.camP.pitch);
      const cx = this.pp.sx, cy = this.pp.sy, ry = R / iS;
      if (cx + R < 0 || cy + ry < 0 || cx - R > W || cy - ry > H) return;
      const cr = (rgb >> 16) & 255, cg = (rgb >> 8) & 255, cb = rgb & 255;
      const x0 = Math.max(0, Math.floor(cx - R)), x1 = Math.min(W - 1, Math.ceil(cx + R));
      const y0 = Math.max(0, Math.floor(cy - ry)), y1 = Math.min(H - 1, Math.ceil(cy + ry));
      const col = fb.color;
      for (let py = y0; py <= y1; py++) {
        const dy = (py - cy) * iS, dy2 = dy * dy, brow = (py & 3) << 2;
        let idx = py * W + x0;
        for (let px = x0; px <= x1; px++, idx++) {
          const dx = px - cx, d2 = (dx * dx + dy2) / (R * R);
          if (d2 >= 1) continue;
          const t = 1 - Math.sqrt(d2);
          const lv = Math.min(3, Math.floor(t * t * k * 2.6 + BAYER4[brow | (px & 3)]));
          if (lv <= 0) continue;
          const a = lv * 0.085, c = col[idx];
          const r = Math.min(255, (c & 255) + cr * a), g = Math.min(255, ((c >> 8) & 255) + cg * a), b = Math.min(255, ((c >> 16) & 255) + cb * a);
          col[idx] = (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
        }
      }
    };
    const T = TILE;
    for (const m of this.machines) {
      if (m.wrecked) {
        for (const inst of m.insts) glow(inst.x, inst.y, 1.6 * T, 0xff5a20, 0.5 + 0.2 * Math.sin(time * 7 + inst.x));
        continue;
      }
      const acc = accentColor(this.race, m.sys);
      if (m.sys === K_REACTOR) glow(m.x, m.y, 4.6 * T, acc, 1 + 0.35 * Math.sin(time * 2.2));
      else if (m.sys === K_SHIELDS) glow(m.x, m.y, 3.6 * T, acc, 0.95 + 0.15 * Math.sin(time * 3.1));
      else if (m.sys === K_ENGINES) for (const inst of m.insts) glow(inst.x, inst.y, 2.8 * T, acc, 0.8);
      else glow(m.x, m.y, 2.6 * T, acc, 0.75);
    }
    // Keep the captured console steady gold and let a live one breathe with the deck lights.
    const flick = this.bridgeHeld ? 0 : 0.14 * worldBeat.kick;
    if (this.consoleInst.model !== this.consoleModels[2]) glow(this.consoleInst.x, this.consoleInst.y - 2, 2.4 * T, this.bridgeHeld ? 0xffd86a : STYLES[this.race].glow, 0.8 + flick);
    // Lockers and cargo pods not yet opened glow faintly: a green lock light, the pod's stripe.
    for (const l of this.lockers) if (!l.open && this.onScreen(l.x, l.y)) glow(l.x, l.y, 0.8 * T, this.hivePal ? this.hivePal.glow : 0x40ff80, 0.35 + 0.1 * Math.sin(time * 2 + l.x));
    for (const p of this.pods) if (!p.open && this.onScreen(p.x, p.y)) glow(p.x, p.y, 1.1 * T, GOOD_COLORS[p.good] ?? 0xffffff, 0.45);
    // Charging points: pulsing on the beat when up, brighter as a battery fills at one, dim while they come back up.
    this.taps.forEach((t, i) => {
      if (!this.onScreen(t.x, t.y)) return;
      const by = this.tapUser(i), col = this.hivePal ? this.hivePal.vein : 0x5af0ff;
      const k = by ? 1.2 + 0.8 * (by.charge / by.cap) + 0.15 * Math.sin(time * 14) : t.cool > 0 ? 0.15 + 0.45 * (1 - t.cool / CHARGE_COOL) : 1.05 + 0.4 * worldBeat.kick;
      glow(t.x, t.y, (by ? 2.4 : 2) * T, t.cool > 0 && !by ? mixRGB(col, 0x302010, 0.5) : col, k);
    });
    if (this.hive) {
      const hp = this.hivePal!;
      // Daylight spilling in at the mouth; the growths' glow on the rock round them.
      const [hx, hy] = this.hatchXY();
      glow(hx + 1.5 * T, hy, 6 * T, hp.day, 1.5);
      glow(hx + 0.5 * T, hy, 2.6 * T, 0xfff4e0, 1.2);
      for (const g of this.growths) glow(g.inst.x, g.inst.y, 2.4 * T, hp.glow, 0.75 + 0.15 * Math.sin(time * 1.3 + g.phase * 6) + worldBeat.kick * 0.1);
      // Clutches pulse (fast while one wobbles); membranes show their resin, a sealed one red-veined and throbbing.
      for (const cl of this.clutches) if (!cl.burst && this.onScreen(cl.x, cl.y)) glow(cl.x, cl.y, 1.5 * T, 0xb8ff4a, 0.5 + 0.2 * Math.sin(time * (cl.wob > 0 ? 22 : 2.5) + cl.x));
      for (const dr of this.doors)
        if (dr.locked && this.onScreen(dr.x, dr.y)) glow(dr.x, dr.y, 1.3 * T, dr.seal >= 0 ? 0xff4a8a : hp.glow, dr.seal >= 0 ? 0.6 + 0.25 * Math.sin(time * 3) : 0.4);
      for (const p of this.puddles) glow(p.x, p.y, 1.3 * T, 0x9ae84a, 0.9 * Math.min(1, p.t));
      if (this.item) glow(this.item.x, this.item.y, 2.2 * T, this.item.taken ? hp.glow : 0xffe070, this.item.taken ? 0.4 : 0.85 + 0.2 * worldBeat.kick + (this.cut >= 0 ? 0.3 * Math.sin(time * 12) : 0));
    } else
    if (!this.derelict)
      for (const dr of this.doors) {
        const lc = dr.locked ? 0xff3030 : 0x40ff70;
        const ox = dr.spot.axis === 0 ? 4 : 0, oy = dr.spot.axis === 0 ? 0 : 4;
        glow(dr.x - ox, dr.y - oy, 1.1 * T, lc, 0.45);
        glow(dr.x + ox, dr.y + oy, 1.1 * T, lc, 0.45);
        if (this.alarmT > 0) glow(dr.x + oy * 2, dr.y + ox * 2, 0.85 * T, 0xff3020, 0.48 + 0.16 * worldBeat.kick);
      }
    else {
      for (const l of this.emLamps) glow(l.inst.x, l.inst.y, 1.8 * T, 0xff4020, 0.55 + worldBeat.kick * 0.13);
      if (this.item && !this.item.taken) glow(this.item.x, this.item.y, 1.8 * T, 0x8ff8ff, 0.8 + 0.16 * worldBeat.kick);
    }
    const f = this.fires;
    for (let i = 0; i < f.length; i += 3) glow(f[i], f[i + 1], 1.5 * T, 0xff7a20, 0.6 + 0.25 * Math.sin(time * 11 + i));
    // Pickups throw a little light of their own: gold for credits, red for a medkit's cross.
    for (const p of this.pickups) if (!p.taken) glow(p.x, p.y, (p.kind === PK_MEDKIT ? 1.1 : 1) * T, p.kind === PK_MEDKIT ? 0xff4058 : p.kind === PK_CELL ? 0x40d8ff : 0xffc040, 0.6 + 0.16 * worldBeat.kick);
  }

  private drawShadow(stacks: StackRenderer, x: number, y: number): void {
    this.shadow.x = x;
    this.shadow.y = y;
    stacks.draw(this.shadow);
  }

  /** The hive: past the edge of the painted rock is more rock, in deep shadow (a dark dither, no stars). */
  private drawCaveBack(fb: FrameBuffer): void {
    const W = fb.width, H = fb.height, col = fb.color, depth = fb.depth;
    const p = this.hivePal!, a = hex(mixRGB(p.rock, 0x000000, 0.5)), b = hex(mixRGB(p.rock, 0x000000, 0.3));
    for (let y = 0; y < H; y++) {
      let idx = y * W;
      const brow = (y & 3) << 2;
      for (let x = 0; x < W; x++, idx++) if (depth[idx] === Infinity) col[idx] = BAYER4[brow | (x & 3)] > 0.7 ? b : a;
    }
  }

  /**
   * Whatever is not deck is open space: the ship floats in it. Stars on two layers scroll slower than the
   * deck (far ones slowest), so the hull reads as an object with depth below the camera.
   */
  private drawSpace(fb: FrameBuffer): void {
    const W = fb.width, H = fb.height, col = fb.color, depth = fb.depth, sc = this.spaceCols;
    const z = this.cam.zoom;
    const ax = Math.round(this.cam.tx * z * 0.18), ay = Math.round(-this.cam.ty * z * 0.16);
    const bx = Math.round(this.cam.tx * z * 0.38), by = Math.round(-this.cam.ty * z * 0.34);
    for (let y = 0; y < H; y++) {
      let idx = y * W;
      const brow = (y & 3) << 2, band = (y / H) * 1.6;
      for (let x = 0; x < W; x++, idx++) {
        if (depth[idx] !== Infinity) continue;
        let n = Math.imul(x + ax, 374761393) ^ Math.imul(y + ay, 668265263);
        n = Math.imul(n ^ (n >>> 13), 1274126177);
        n = (n ^ (n >>> 16)) >>> 0;
        let c = band + BAYER4[brow | (x & 3)] > 1.25 ? sc[1] : sc[0];
        if (n % 157 === 0) c = sc[2 + ((n >>> 9) & 1)];
        let m = Math.imul(x + bx, 2246822519) ^ Math.imul(y + by, 3266489917);
        m = Math.imul(m ^ (m >>> 15), 668265263);
        m = (m ^ (m >>> 13)) >>> 0;
        if (m % 683 === 0) c = (m >>> 11) % 7 === 0 ? sc[6] : sc[4 + ((m >>> 10) & 1)];
        col[idx] = c;
      }
    }
  }

  /** The hatch's centre on the deck, in world units. */
  private hatchXY(): [number, number] {
    const d = this.deck;
    return [((d.hatch % d.W) + 0.5) * TILE, (((d.hatch / d.W) | 0) + 0.5) * TILE];
  }

  /**
   * When the way out is worth pointing at: for the first seconds aboard (so the pilot sees where
   * they came in), and from the moment it is time to leave (the reactor is going, or the bridge is
   * taken) until they do. 0 none, 1 arrival, 2 time to leave.
   */
  airlockCue(): number {
    if (this.me.dead || this.me.out) return 0;
    if (this.result.overload || this.captured || this.capturedBy >= 0 || (this.hive && this.item?.taken)) return 2;
    return this.titleT < 7 ? 1 : 0;
  }

  /**
   * The way home, painted into the space beyond the hatch: the boarding tube latched to the hull by a
   * hazard-striped collar with beacons, green guide lights running out along it, and the flank of the
   * pilot's own ship at its far end. Only space pixels are painted, so the hull always stays in front.
   */
  private drawDock(fb: FrameBuffer): void {
    const d = this.deck, pp = this.pp, dir = d.hatchDir;
    const [hx, hy] = this.hatchXY();
    const edge = hx + dir * TILE * 0.5;
    if (!projectPoint(this.cam, edge, hy, FLOOR_Z, pp)) return;
    const ox = pp.sx, oy = pp.sy;
    // Screen pixels per world unit along the deck's x and y (the view may be turned): inverted below to
    // find the floor point under each pixel.
    projectPoint(this.cam, edge + 1, hy, FLOOR_Z, pp);
    const ax = pp.sx - ox, ay = pp.sy - oy;
    projectPoint(this.cam, edge, hy + 1, FLOOR_Z, pp);
    const bx = pp.sx - ox, by = pp.sy - oy, det = ax * by - ay * bx;
    if (Math.abs(det) < 1e-6) return;
    const W = fb.width, H = fb.height, col = fb.color, depth = fb.depth;
    const SHIP = TUBE_LEN + 0.5, BEAM = 46, AFT = -70, FWD = 54, NOSE = 34;
    // The screen box the tube and ship can cover.
    let x0 = W, x1 = -1, y0 = H, y1 = -1;
    for (const u of [0, SHIP + BEAM])
      for (const v of [FWD + NOSE, AFT - 8]) {
        const sx = ox + dir * u * ax + v * bx, sy = oy + dir * u * ay + v * by;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
    x0 = Math.max(0, Math.floor(x0)); x1 = Math.min(W - 1, Math.ceil(x1));
    y0 = Math.max(0, Math.floor(y0)); y1 = Math.min(H - 1, Math.ceil(y1));
    if (x0 > x1 || y0 > y1) return;
    const P = DOCK_COLS;
    const flow = worldBeat.enabled ? (worldBeat.eighth % 2) * 3.5 : 0;
    const beacon = mix(P[9], P[8], (1 - worldBeat.kick) * 0.2);
    const nav = mix(P[10], P[2], (1 - worldBeat.kick) * 0.18);
    for (let y = y0; y <= y1; y++) {
      let idx = y * W + x0;
      for (let x = x0; x <= x1; x++, idx++) {
        if (depth[idx] !== Infinity) continue;
        const ex = x - ox, ey = y - oy;
        const u = (dir * (ex * by - ey * bx)) / det, v = (ax * ey - ay * ex) / det, av = Math.abs(v);
        let c = -1;
        if (u >= 0 && u < 2.4 && av < TUBE_HALF + 2.4) {
          // The collar: hazard stripes and two small beacons on the beat.
          if (av > TUBE_HALF + 0.8 && u > 0.5 && u < 1.9) c = beacon;
          else c = (Math.floor((u + v) * 0.8) & 1) === 0 ? P[8] : P[0];
        } else if (u >= 0 && u < SHIP && av < TUBE_HALF) {
          // The tube: a ribbed cylinder, lit down its middle, guide lights running out to the ship.
          if (av > TUBE_HALF - 1) c = P[0];
          else if (av < 0.9 && (((u - flow) % 7) + 7) % 7 < 1.6) c = P[10];
          else c = ((u % 3.5) + 3.5) % 3.5 < 0.9 ? P[3] : av < TUBE_HALF * 0.45 ? P[2] : P[1];
        } else if (u >= SHIP) {
          const a = u - SHIP;
          if (a > BEAM) continue;
          // The ship's flank, end-on to the tube: a long body, a tapering nose forward, engines aft.
          let half = BEAM / 2;
          if (v > FWD) half *= Math.pow(Math.max(0, 1 - (v - FWD) / NOSE), 0.6);
          const off = Math.abs(a - BEAM / 2);
          if (v < AFT) {
            if (v > AFT - 7 && (Math.abs(a - 11) < 6 || Math.abs(a - 35) < 6)) c = v < AFT - 5 ? P[11] : P[12];
          } else if (off <= half) {
            if (half - off < 1.2 || v < AFT + 1) c = P[0];
            else if (av < TUBE_HALF + 1.5 && a < 3) c = P[8];
            else if (v > FWD + NOSE * 0.55 && off < 2) c = nav;
            else if (a < 3) c = P[4];
            else if (a > 5 && a < 7) c = P[7];
            else if (a > 9 && a < 11 && v > AFT + 10 && v < FWD && ((v % 8) + 8) % 8 < 3) c = P[6];
            else if (((v % 12) + 12) % 12 < 0.8 || Math.abs(a - BEAM / 2) < 0.4) c = P[5];
            else c = (x + y) & 1 && a > BEAM * 0.7 ? P[5] : P[1];
          }
        }
        if (c >= 0) col[idx] = c;
      }
    }
  }

  /**
   * Where the way out is: a label over the hatch and over the pilot's ship whenever they are in
   * view; when the hatch is off screen and it matters (arrival, time to leave) an arrow at the
   * screen's edge pointing to it with the distance; and on arrival, rings closing on the hatch.
   */
  private drawAirlockPointer(fb: FrameBuffer, time: number): void {
    this.edgeArrowTo(fb, time, false);
  }

  /**
   * With the battery low (under LOW_BATT) or flat: BATTERY LOW over the nearest charging point when it is in
   * view, with the device's USE ('HOLD E HERE'); off screen, an arrow at the edge pointing the way with how far.
   */
  private drawChargePointer(fb: FrameBuffer, time: number): void {
    const me = this.me;
    if (me.dead || this.hack || this.logOpen || me.charge >= me.cap * LOW_BATT || this.tapNear < 0 || this.promptKind === 9) return;
    this.edgeArrowTo(fb, time, true);
  }

  /** The airlock's pointer, or (`tap`) the low battery's to the nearest charging point. */
  private edgeArrowTo(fb: FrameBuffer, time: number, tap: boolean): void {
    if (tap) {
      const me = this.me, t = this.taps[this.tapNear], W = fb.width, H = fb.height, pp = this.pp, pad = 14, d = this.deck;
      const blink = (time * 3) % 1 < 0.6, flat = me.charge <= 0;
      const col = flat ? (blink ? ALERT : WHITE) : blink ? CYAN : WHITE;
      const what = flat ? 'BATTERY FLAT' : 'BATTERY LOW';
      if (!projectPoint(this.cam, t.x, t.y, FLOOR_Z + WALL_Z, pp)) return;
      const px = pp.sx, py = pp.sy;
      if (px >= pad && px < W - pad && py >= pad + 10 && py < H - pad) {
        const msg = t.cool > 0 ? `${what} - CHARGING POINT BACK UP IN ${Math.ceil(t.cool)}` : `${what} - HOLD ${this.useKey()} HERE`;
        const tw = textWidth(msg), x = clamp(Math.round(px - tw / 2), 2, W - tw - 2), y = Math.round(py - 14);
        shadeRect(fb, x - 2, y - 2, tw + 4, 9, INK);
        drawText(fb, msg, x, y, col, INK);
        const ax = Math.round(px), ay = y + 8 + Math.round(Math.sin(time * 6));
        for (let r = 0; r < 3; r++) fillRect(fb, ax - 2 + r, ay + r, 5 - 2 * r, 1, col);
        return;
      }
      const cx = W / 2, cy = H / 2, dx = px - cx, dy = py - cy;
      const sc = Math.min((W / 2 - pad) / Math.max(1e-3, Math.abs(dx)), (H / 2 - pad) / Math.max(1e-3, Math.abs(dy)));
      let ex = cx + dx * sc, ey = cy + dy * sc;
      const ms = Math.min(2, (H * 0.32) / d.H, (W * 0.2) / d.W);
      if (ex < 116 && ey < 88) ey = 88;
      else if (ey < 64) ey = 64;
      if (ex > W - Math.ceil(d.W * ms) - 14 && ey < Math.ceil(d.H * ms) + 16) ey = Math.ceil(d.H * ms) + 16;
      // (Clear of the prompt line at the bottom.)
      if (ey > H - 50) ey = H - 50;
      const ang = Math.atan2(dy, dx), ca = Math.cos(ang), sa = Math.sin(ang);
      for (let j = -9; j <= 9; j++)
        for (let i = -9; i <= 9; i++) {
          const a = i * ca + j * sa, b = -i * sa + j * ca;
          const inT = (w: number) => a > -4 - w && a < 6 + w && Math.abs(b) < (6 + w - a) * 0.38;
          if (inT(0)) fillRect(fb, Math.round(ex + i), Math.round(ey + j), 1, 1, col);
          else if (inT(1.3)) fillRect(fb, Math.round(ex + i), Math.round(ey + j), 1, 1, INK);
        }
      const msg = `${what} - CHARGING POINT ${Math.max(1, this.tapDist)}M`, tw = textWidth(msg);
      const tx = clamp(Math.round(ex - ca * 14 - tw / 2), 2, W - tw - 2), ty = clamp(Math.round(ey - sa * 12 - 3), 2, H - 9);
      shadeRect(fb, tx - 2, ty - 2, tw + 4, 9, INK);
      drawText(fb, msg, tx, ty, col, INK);
      return;
    }

    const me = this.me, d = this.deck;
    if (me.dead) return;
    const cue = this.airlockCue();
    const [hx, hy] = this.hatchXY();
    const W = fb.width, H = fb.height, pp = this.pp;
    const blink = (time * 3) % 1 < 0.6;
    const col = cue === 2 ? (blink ? ALERT : WHITE) : GOLD;
    // The pilot's own ship, named in the space where it lies.
    if (!this.hive && projectPoint(this.cam, hx + d.hatchDir * (TUBE_LEN + 0.5 + 23), hy, FLOOR_Z, pp) && pp.sx > 20 && pp.sx < W - 20 && pp.sy > 10 && pp.sy < H - 10) {
      const t = 'YOUR SHIP';
      drawText(fb, t, Math.round(pp.sx - textWidth(t) / 2), Math.round(pp.sy - 3), GOLD, INK);
    }
    if (!projectPoint(this.cam, hx, hy, FLOOR_Z + WALL_Z, pp)) return;
    const px = pp.sx, py = pp.sy, pad = 14;
    if (px >= pad && px < W - pad && py >= pad + 10 && py < H - pad) {
      const way = this.hive ? 'THE MOUTH' : 'AIRLOCK';
      const msg = cue === 2 ? `${way} - LEAVE HERE` : cue === 1 ? `${way} - YOU CAME IN HERE` : way;
      const tw = textWidth(msg), x = clamp(Math.round(px - tw / 2), 2, W - tw - 2), y = Math.round(py - 14);
      if (cue) shadeRect(fb, x - 2, y - 2, tw + 4, 9, INK);
      drawText(fb, msg, x, y, cue ? col : mix(GOLD, INK, 0.25), INK);
      // A down-pointing chevron onto the hatch.
      const ax = Math.round(px), ay = y + 8 + (cue ? Math.round(Math.sin(time * 6)) : 0);
      for (let r = 0; r < 3; r++) fillRect(fb, ax - 2 + r, ay + r, 5 - 2 * r, 1, cue ? col : GOLD);
      // Arrival: rings closing in on the hatch, so the eye goes there first.
      if (cue === 1 && this.titleT < 4.5) {
        const f = (this.titleT * 0.8) % 1, rad = 6 + 34 * (1 - f);
        for (let k = 0; k < 40; k++) {
          const ang = (k / 40) * TAU;
          fillRect(fb, Math.round(px + Math.cos(ang) * rad), Math.round(py + 10 + Math.sin(ang) * rad * 0.8), 2, 2, (k & 1) === 0 ? GOLD : WHITE);
        }
      }
      return;
    }
    if (!cue) return;
    // Off screen: an arrow at the edge, pointing the way, with how far.
    const cx = W / 2, cy = H / 2, dx = px - cx, dy = py - cy;
    const sc = Math.min((W / 2 - pad) / Math.max(1e-3, Math.abs(dx)), (H / 2 - pad) / Math.max(1e-3, Math.abs(dy)));
    let ex = cx + dx * sc, ey = cy + dy * sc;
    // Keep it clear of the status panel (top left) and the deck map (top right).
    const ms = Math.min(2, (H * 0.32) / d.H, (W * 0.2) / d.W);
    // Clear of the countdown and room card (top centre) too.
    if (ex < 116 && ey < 88) ey = 88;
    else if (ey < 54) ey = 54;
    if (ex > W - Math.ceil(d.W * ms) - 14 && ey < Math.ceil(d.H * ms) + 16) ey = Math.ceil(d.H * ms) + 16;
    const ang = Math.atan2(dy, dx), ca = Math.cos(ang), sa = Math.sin(ang);
    for (let j = -8; j <= 8; j++)
      for (let i = -8; i <= 8; i++) {
        // A fat arrowhead: inside a triangle pointing along the angle, a dark rim round it.
        const a = i * ca + j * sa, b = -i * sa + j * ca;
        const inT = (w: number) => a > -5 - w && a < 6 + w && Math.abs(b) < (6 + w - a) * 0.6;
        if (inT(0)) fillRect(fb, Math.round(ex + i), Math.round(ey + j), 1, 1, col);
        else if (inT(1.3)) fillRect(fb, Math.round(ex + i), Math.round(ey + j), 1, 1, INK);
      }
    const dist = Math.round(Math.hypot(hx - me.x, hy - me.y) / TILE);
    const msg = `${this.hive ? 'THE MOUTH' : 'AIRLOCK'} ${dist}M`, tw = textWidth(msg);
    const tx = clamp(Math.round(ex - ca * 14 - tw / 2), 2, W - tw - 2), ty = clamp(Math.round(ey - sa * 12 - 3), 2, H - 9);
    shadeRect(fb, tx - 2, ty - 2, tw + 4, 9, INK);
    drawText(fb, msg, tx, ty, col, INK);
  }

  /** A hive chamber's line on its name card, as things stand. */
  private hiveHint(kind: number): string {
    if (kind === K_HEART) return !this.item ? 'A HOLLOW IN THE RESIN WHERE IT WAS' : this.item.taken ? `${this.itemName()} IS YOURS - BACK TO THE MOUTH` : this.cut >= 0 ? 'HOLD THE HEART UNTIL IT IS CUT FREE' : `${this.itemName()} IS SEALED IN THE RESIN HERE`;
    if (kind === K_NEST && this.roomAt >= 0 && this.clutches.every((c) => c.room !== this.roomAt || c.burst)) return 'NEST CLEARED';
    if (kind === K_MOUTH && this.item?.taken) return `LEAVE HERE WITH ${this.itemName()}`;
    if (kind === K_LARDER) return HIVE_HINT[3];
    return HIVE_HINT[kind - K_MOUTH] ?? '';
  }

  /** The room the pilot has just walked into, by name, with what its machine does while it runs. */
  private drawRoomCard(fb: FrameBuffer, time: number): void {
    const d = this.deck, me = this.me;
    const k = this.cellAt(me.x, me.y);
    if (k < 0) return;
    if (d.tile[k] === T_FLOOR) {
      const r = d.region[k];
      if (r !== this.roomAt) {
        this.roomAt = r;
        // Not over the title card on arrival: the airlock has its own label then.
        if (d.rooms[r].kind !== K_CORRIDOR && d.rooms[r].kind !== K_TUNNEL && this.titleT > 3.2) this.roomT0 = time;
      }
    }
    const age = time - this.roomT0;
    if (this.roomAt < 0 || age < 0 || age > 3 || me.dead) return;
    const kind = d.rooms[this.roomAt].kind, W = fb.width;
    const name = ROOM_NAME[kind] ?? '';
    let hint = this.hive ? this.hiveHint(kind) : this.derelict ? (kind === K_AIRLOCK ? ROOM_HINT[K_AIRLOCK] : '') : (ROOM_HINT[kind] ?? '');
    if (!this.derelict && !this.hive && kind < K_BRIDGE) {
      const m = this.machines.find((q) => q.sys === kind);
      if (!m || m.wrecked) hint = `${SYS_LABEL[kind]} DESTROYED`;
    } else if (kind === K_BRIDGE && !this.derelict && (this.bridgeHeld || this.down[K_BRIDGE])) {
      if (this.captured) hint = this.commandOffered ? 'SHE IS YOURS' : 'SHE IS YOURS - GET BACK TO THE AIRLOCK';
      else if (this.bridgeHeld) hint = 'BRIDGE HELD - DEFEAT THE REST OF HER CREW';
    }
    const fade = age > 2.4 ? (age - 2.4) / 0.6 : 0;
    const acc = this.hive ? hex(HIVE_ACCENT[kind - K_MOUTH] ?? 0xd8dce8) : kind <= K_AIRLOCK ? hex(ACCENT[kind]) : kind === K_ARMOURY ? hex(ACCENT[K_ARMOURY]) : hex(0xd8dce8);
    const y = this.result.overload ? 36 : 26;
    const nw = textWidth(name), hw = hint ? textWidth(hint) : 0, bw = Math.max(nw * 2, hw) + 12;
    const x0 = Math.round((W - bw) / 2);
    shadeRect(fb, x0, y - 3, bw, hint ? 24 : 17, INK);
    fillRect(fb, x0, y - 4, bw, 1, mix(acc, INK, fade));
    drawTextScaled(fb, name, Math.round((W - nw * 2) / 2), y, mix(acc, INK, fade), 2, INK);
    if (hint) drawText(fb, hint, Math.round((W - hw) / 2), y + 13, mix(WHITE, INK, Math.min(1, fade + 0.15)), INK);
  }

  /** Machine health bars and crew alert marks, pinned to the world. */
  private drawWorldHud(fb: FrameBuffer, time: number): void {
    const pp = this.pp;
    // A small highlight makes pickups easy to spot on a busy deck.
    const spark = WHITE, arm = hex(0xffe9a0);
    for (const p of this.pickups) {
      if (p.taken || !projectPoint(this.cam, p.x, p.y, FLOOR_Z + p.h + 3, pp)) continue;
      const x = Math.round(pp.sx + 1), y = Math.round(pp.sy - 1), r = worldBeat.kick > 0.55 ? 2 : 1;
      fillRect(fb, x - r, y, 2 * r + 1, 1, p.kind === PK_MEDKIT ? hex(0xffc0c8) : arm);
      fillRect(fb, x, y - r, 1, 2 * r + 1, p.kind === PK_MEDKIT ? hex(0xffc0c8) : arm);
      fillRect(fb, x, y, 1, 1, spark);
    }
    this.drawBadges(fb, time);
    // What was just picked up, rising and fading.
    for (const f of this.floaters) {
      if (!projectPoint(this.cam, f.x, f.y, FLOOR_Z + 7 + f.t * 10, pp)) continue;
      const w = textWidth(f.text), c = f.t > 1 ? mix(f.color, INK, Math.min(1, (f.t - 1) / 0.4) * 0.8) : f.color;
      drawText(fb, f.text, Math.round(pp.sx - w / 2), Math.round(pp.sy - 3), c, INK);
    }
    // Guide lights on the airlock floor, running in to the hatch one after another.
    const d = this.deck, [hx, hy] = this.hatchXY(), cue = this.airlockCue();
    for (let k = 1; k <= 3; k++) {
      const gx = hx - d.hatchDir * k * TILE, ti = Math.floor(hy / TILE) * d.W + Math.floor(gx / TILE);
      if (d.tile[ti] !== T_FLOOR || d.region[ti] !== d.airlock || !projectPoint(this.cam, gx, hy, FLOOR_Z, pp)) continue;
      const on = Math.floor(time * 4) % 4 === 3 - k;
      const c = on ? (cue === 2 ? ALERT : hex(0x40ff70)) : hex(cue ? 0x1c5a2c : 0x163a20);
      const x = Math.round(pp.sx), y = Math.round(pp.sy);
      // A chevron pointing at the hatch.
      for (let r = 0; r < 4; r++) {
        fillRect(fb, x + d.hatchDir * (r - 2), y - 3 + r, 2, 1, c);
        fillRect(fb, x + d.hatchDir * (r - 2), y + 3 - r, 2, 1, c);
      }
    }
    // The machines: what each is, and how much is left of it, while the pilot is near enough to care.
    for (const m of this.machines) {
      if (m.wrecked || this.derelict) continue;
      const near = Math.hypot(m.x - this.me.x, m.y - this.me.y) < 13 * TILE;
      if (!near && m.hitT > 2.5) continue;
      if (!projectPoint(this.cam, m.x, m.y, m.top + 2, pp)) continue;
      const w = 24, x = Math.round(pp.sx - w / 2), y = Math.round(pp.sy - 6), acc = hex(ACCENT[m.sys]);
      fillRect(fb, x - 1, y - 1, w + 2, 4, INK);
      fillRect(fb, x, y, Math.round((w * m.hp) / SYS_HP[m.sys]), 2, m.hp < SYS_HP[m.sys] * 0.35 && (time * 4) % 1 < 0.5 ? WHITE : acc);
      // Its pictogram, at the left end of the bar.
      badge(fb, SYS_GLYPH[m.sys], x - 7, y + 4, acc, mix(acc, INK, 0.45));
      if (near && (this.roomAt === this.deck.systemRoom[m.sys] || Math.hypot(m.x - this.me.x, m.y - this.me.y) < 6 * TILE)) {
        const t = `${SYS_LABEL[m.sys]} - SHOOT IT`, tw = textWidth(t);
        drawText(fb, t, Math.round(pp.sx - tw / 2), y - 8, acc, INK);
      }
    }
    // The bridge's command console, the one thing aboard that is hacked rather than shot.
    const ci = this.consoleInst;
    if (!this.derelict && !this.bridgeHeld && !this.down[K_BRIDGE] && Math.hypot(ci.x - this.me.x, ci.y - this.me.y) < 10 * TILE && projectPoint(this.cam, ci.x, ci.y, FLOOR_Z + 12, pp)) {
      const t = 'COMMAND CONSOLE - HACK IT', tw = textWidth(t), acc = hex(ACCENT[K_BRIDGE]);
      drawText(fb, t, Math.round(pp.sx - tw / 2), Math.round(pp.sy - 8), acc, INK);
      badge(fb, 'bridge', pp.sx, pp.sy - 10, acc, mix(acc, INK, 0.45));
    }
    // The rest of the party: each under their name.
    for (const av of this.avatars) {
      if (av === this.me || !projectPoint(this.cam, av.x, av.y, FLOOR_Z + (av.dead ? 6 : 17) * FIG_SIZE, pp)) continue;
      drawText(fb, av.name, Math.round(pp.sx - textWidth(av.name) / 2), Math.round(pp.sy - 6), av.dead ? DIM : hex(av.color), INK);
    }
    for (const c of this.crew) {
      if (c.state === ST_DEAD || c.state === ST_SURRENDER || c.state === ST_EGG) continue;
      if (!projectPoint(this.cam, c.x, c.y, FLOOR_Z + 15 * FIG_SIZE, pp)) continue;
      // Health once hurt (a heavy's bar is longer: there is more of him), the alert mark above it.
      const max = this.crewHp(c.type);
      if (c.hp < max && (c.hitT < 4 || c.state === ST_COMBAT)) {
        const w = c.type === 1 ? 16 : 10, x = Math.round(pp.sx - w / 2), y = Math.round(pp.sy - 2);
        fillRect(fb, x - 1, y - 1, w + 2, 4, INK);
        fillRect(fb, x, y, Math.max(1, Math.round((w * c.hp) / max)), 2, c.hitT < 0.15 ? WHITE : ALERT);
      }
      if (c.alert > 0) drawText(fb, '!', Math.round(pp.sx - 1), Math.round(pp.sy - 9), ALERT, INK);
    }
  }

  /**
   * What each thing aboard is, as a pictogram over it while the boarder is near: lockers and cargo
   * pods not yet opened, locked doors, medkits, battery cells, the quest item, and her crew by type
   * (a white flag over those who have given up: they are out of the fight). Further off, nothing:
   * the deck stays readable.
   */
  private drawBadges(fb: FrameBuffer, time: number): void {
    const pp = this.pp, me = this.me, R = 9 * TILE;
    // (Not right beside the boarder either: there the prompt says what it is, and a badge would sit on top of them.)
    const near = (x: number, y: number): boolean => Math.abs(x - me.x) < R && Math.abs(y - me.y) < R && Math.hypot(x - me.x, y - me.y) > USE + 1;
    const bob = (ph: number): number => Math.round(Math.sin(time * 3 + ph) * 0.8);
    const at = (x: number, y: number, z: number): boolean => projectPoint(this.cam, x, y, z, pp);
    for (const l of this.lockers) {
      if (l.open || !near(l.x, l.y) || !at(l.x, l.y, FLOOR_Z + 13)) continue;
      badge(fb, 'locker', pp.sx, pp.sy + bob(l.x), hex(0x8ff0c0), hex(0x2a6a50));
    }
    for (const p of this.pods) {
      if (p.open || !near(p.x, p.y) || !at(p.x, p.y, FLOOR_Z + 11)) continue;
      const c = hex(GOOD_COLORS[p.good] ?? 0xd0d0d0);
      badge(fb, 'pod', pp.sx, pp.sy + bob(p.y), c, mix(c, INK, 0.5));
    }
    if (!this.derelict)
      for (const dr of this.doors) {
        if (!dr.locked || (this.hive && dr.seal < 0) || !near(dr.x, dr.y) || !at(dr.x, dr.y, FLOOR_Z + 16)) continue;
        const c = dr.cool > 0 ? ORANGE : hex(0xff5a5a);
        badge(fb, 'lock', pp.sx, pp.sy, c, mix(c, INK, 0.5));
      }
    for (const p of this.pickups) {
      if (p.taken || p.kind === PK_CREDITS || !near(p.x, p.y) || !at(p.x, p.y, FLOOR_Z + p.h + 9)) continue;
      const c = p.kind === PK_MEDKIT ? hex(0xff5060) : hex(0x5af0ff);
      badge(fb, p.kind === PK_MEDKIT ? 'cross' : 'cell', pp.sx, pp.sy + bob(p.phase), c, mix(c, INK, 0.5));
    }
    if (this.item && !this.item.taken && near(this.item.x, this.item.y) && at(this.item.x, this.item.y, FLOOR_Z + 12)) badge(fb, 'star', pp.sx, pp.sy + bob(1), GOLD, hex(0x806020));
    for (const c of this.crew) {
      if (c.state === ST_DEAD || c.state === ST_EGG || !near(c.x, c.y) || !at(c.x, c.y, FLOOR_Z + 22 * FIG_SIZE)) continue;
      if (c.state === ST_SURRENDER) { badge(fb, 'flag', pp.sx, pp.sy + bob(c.x), WHITE, DIM); continue; }
      // Guard, heavy, officer: their mark in the colour of their ring, so a heavy is known before he is shot at.
      const col = [hex(0xd0d4dc), hex(0xff9a50), GOLD][c.type] ?? WHITE;
      badge(fb, CREW_GLYPH[c.type] ?? 'guard', pp.sx, pp.sy, col, mix(col, INK, 0.5));
    }
  }

  private drawHud(fb: FrameBuffer, time: number): void {
    const W = fb.width, H = fb.height;
    const blink = (time * 2.5) % 1 < 0.6;

    // Hit flash: red screen edges.
    const me = this.me;
    if (this.hitFlash > 0 && !me.dead) {
      const e = Math.round(3 + this.hitFlash * 6), red = hex(0xc01818);
      shadeRect(fb, 0, 0, W, e, red);
      shadeRect(fb, 0, H - e, W, e, red);
      shadeRect(fb, 0, e, e, H - 2 * e, red);
      shadeRect(fb, W - e, e, e, H - 2 * e, red);
      if (this.hitFlash > 0.5) {
        fillRect(fb, 0, 0, W, 1, red);
        fillRect(fb, 0, H - 1, W, 1, red);
      }
    }
    if (this.alarmT > 0 && !this.result.overload && blink) {
      const red = hex(0x901010);
      fillRect(fb, 0, 0, W, 2, red);
      fillRect(fb, 0, H - 2, W, 2, red);
    }

    // Top-left: ship, health, suit, objectives.
    const label = this.hive ? this.setup.label : `${this.derelict ? 'DERELICT' : 'BOARDING'}: ${this.setup.label}`;
    const itemLine = this.item ? `${this.itemName()}: ${this.item.taken ? 'RECOVERED' : 'ABOARD'}` : '';
    const holdout = this.bridgeHeld && !this.captured ? this.holdout() : 0;
    const top = (this.hive ? (this.item ? 62 : 55) : this.derelict ? (this.item ? 62 : 55) : 75 + (holdout ? 7 : 0)) + 18;
    shadeRect(fb, 0, 0, Math.max(106, textWidth(label) + 9, textWidth(itemLine) + 9), top, INK);
    drawText(fb, label, 4, 4, GOLD, INK);
    const bar = (y: number, name: string, v: number, max: number, col: number) => {
      drawText(fb, name, 4, y, DIM, INK);
      fillRect(fb, 22, y, 52, 5, INK);
      fillRect(fb, 23, y + 1, Math.round((50 * clamp(v, 0, max)) / max), 3, col);
      drawText(fb, `${Math.ceil(clamp(v, 0, max))}`, 78, y, WHITE, INK);
    };
    bar(12, 'HP', me.hp, 100, me.hp < 30 ? (blink ? ALERT : hex(0x802020)) : hex(0x5ae07a));
    // The suit's layer is life support: it rebuilds from the battery, so with the battery flat it reads grey.
    bar(19, 'SUIT', me.suit, 60, me.charge > 0 ? CYAN : hex(0x506070));
    const lowBatt = me.charge < me.cap * LOW_BATT, filling = me.tapT >= CHARGE_WIND && me.tapAt >= 0;
    bar(26, 'BATT', me.charge, me.cap, filling ? ((time * 6) % 1 < 0.5 ? WHITE : hex(0x9af8ff)) : lowBatt ? (blink ? ALERT : hex(0x806020)) : hex(0x5af0ff));
    if (filling) drawText(fb, '+', 17, 26, WHITE, INK);
    // Breath: a thin bar of its own under the three, red while winded (no sprinting until it is back past the mark).
    drawText(fb, 'RUN', 4, 33, DIM, INK);
    fillRect(fb, 22, 34, 52, 3, INK);
    fillRect(fb, 23, 35, Math.round(50 * clamp(me.stamina, 0, 1)), 1, me.winded ? (blink ? ALERT : hex(0x802020)) : hex(0xd8d8a0));
    fillRect(fb, 23 + Math.round(50 * WIND), 34, 1, 3, hex(0x404860));
    // What they carry.
    const g = GUNS[me.gun] ?? GUNS[0], arm = ARMORS[me.armor];
    // (By a hull breach the air comes from the battery: say so, and loudly once it is flat.)
    if (!me.dead && this.inVacuum(me)) drawText(fb, me.charge > 0 ? 'VACUUM - AIR FROM BATTERY' : 'VACUUM - NO AIR LEFT', 4, 39, me.charge > 0 ? ORANGE : blink ? ALERT : hex(0x802020), INK);
    else drawText(fb, `${g.name}${g.draw ? ` ${g.draw}/SHOT` : ''}${me.armor ? `  ${arm.name}` : ''}`, 4, 39, g.draw && me.charge < g.draw ? ALERT : DIM, INK);
    let y = 47;
    if (this.derelict) {
      // Salvage list instead of the five systems.
      const cnt = (list: LockerRt[]) => `${list.filter((l) => l.open).length}/${list.length}`;
      const allL = this.lockers.length > 0 && this.lockers.every((l) => l.open), allP = this.pods.length > 0 && this.pods.every((l) => l.open);
      drawText(fb, `LOCKERS ${cnt(this.lockers)}`, 4, y, allL ? GREEN : WHITE, INK);
      drawText(fb, `CARGO PODS ${cnt(this.pods)}`, 4, y + 7, allP ? GREEN : WHITE, INK);
      y += 14;
      if (this.item) {
        drawText(fb, itemLine, 4, y, this.item.taken ? GREEN : GOLD, INK);
        y += 7;
      }
      drawText(fb, `LOOT ${me.tally.loot} CR${me.tally.kills ? `  KILLS ${me.tally.kills}` : ''}`, 4, y + 1, DIM, INK);
    }
    if (this.hive) {
      // The hive's list: the clutches and cocoons, the relic, and what the brood has paid so far.
      const cl = this.clutches, burst = cl.filter((c) => c.burst).length;
      drawText(fb, `CLUTCHES ${burst}/${cl.length}`, 4, y, burst === cl.length && cl.length ? GREEN : WHITE, INK);
      const lk = this.lockers, open = lk.filter((l) => l.open).length;
      drawText(fb, `COCOONS ${open}/${lk.length}`, 4, y + 7, open === lk.length && lk.length ? GREEN : WHITE, INK);
      y += 14;
      if (this.item) {
        const it = this.item;
        drawText(fb, `${this.itemName()}: ${it.taken ? 'CUT FREE' : this.cut >= 0 ? `CUTTING ${Math.floor(this.cut * 100)}%` : 'IN THE HEART'}`, 4, y, it.taken ? GREEN : this.cut >= 0 && blink ? ORANGE : GOLD, INK);
        y += 7;
      }
      drawText(fb, `BOUNTY ${me.tally.loot} CR${me.tally.kills ? `  KILLS ${me.tally.kills}` : ''}`, 4, y + 1, DIM, INK);
    }
    for (let s = 0; s < 5 && !this.derelict && !this.hive; s++) {
      let state = 'ONLINE', col = ORANGE;
      if (s === K_BRIDGE) {
        if (this.captured) { state = 'CAPTURED'; col = GOLD; }
        else if (this.bridgeHeld) { state = 'HELD'; col = GREEN; }
        else if (this.down[K_BRIDGE]) { state = 'DESTROYED'; col = DIM; }
      } else {
        const m = this.machines.find((q) => q.sys === s);
        if (m && m.wrecked) { state = 'DESTROYED'; col = this.down[s] ? DIM : GREEN; }
      }
      fillRect(fb, 4, y + 1, 3, 3, hex(ACCENT[s]));
      drawText(fb, SYS_LABEL[s], 9, y, col === DIM ? DIM : WHITE, INK);
      drawText(fb, state, 41, y, col, INK);
      y += 7;
    }
    if (holdout) {
      // Taking her needs the bridge AND every one of her crew down or surrendered.
      drawText(fb, `${holdout} CREW STILL FIGHTING`, 4, y + 1, blink ? ORANGE : hex(0xc06040), INK);
      y += 7;
    }
    if (!this.derelict && !this.hive) drawText(fb, `KILLS ${me.tally.kills}  LOOT ${me.tally.loot} CR`, 4, y + 1, DIM, INK);
    if (this.mode !== SOLO) this.drawParty(fb, top, blink);

    this.drawMinimap(fb, blink);
    this.drawRoomCard(fb, time);

    // Reactor countdown.
    if (this.result.overload && !me.dead) {
      const s = Math.max(0, Math.ceil(this.overT));
      const txt = `REACTOR CRITICAL ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      const sc = W >= 360 ? 2 : 1;
      if (blink || this.overT < 10) drawTextScaled(fb, txt, Math.round((W - textWidth(txt) * sc) / 2), 16, blink ? ALERT : WHITE, sc, INK);
    } else if (this.alarmT > 0 && blink) {
      drawText(fb, 'ALARM', Math.round((W - textWidth('ALARM')) / 2), 16, ALERT, INK);
    }

    // Banner and message feed.
    if (this.banner.t > 0) {
      const offer = this.commandOffered && this.captureChoice() && this.promptKind === 8;
      const tw = textWidth(this.banner.text);
      const x = Math.max(2, Math.round((W - tw) / 2)), by = Math.round(H * 0.24);
      if (offer) fillRect(fb, x - 4, by - 3, tw + 8, 22, INK);
      else shadeRect(fb, x - 4, by - 3, tw + 8, 11, INK);
      drawText(fb, this.banner.text, x, by, this.banner.t < 0.6 ? mix(this.banner.color, INK, 0.5) : this.banner.color, INK);
      if (offer) {
        const choice = `${this.useKey()} - TAKE COMMAND`;
        const cx = Math.round((W - textWidth(choice)) / 2);
        drawText(fb, choice, cx, by + 10, WHITE, INK);
      }
    }
    for (let i = 0; i < this.feed.length; i++) {
      const l = this.feed[this.feed.length - 1 - i];
      drawText(fb, l.text, 4 + this.insetL, H - 10 - i * 7, l.t < 0.6 ? mix(l.color, INK, 0.55) : l.color, INK);
    }

    // Context prompt.
    if (this.prompt && !this.hack && !this.logOpen && !me.dead &&
        !(this.promptKind === 8 && this.commandOffered && this.captureChoice())) {
      const tw = textWidth(this.prompt), x = Math.round((W - tw) / 2), py = H - 40;
      if (this.promptKind === 8) fillRect(fb, x - 4, py - 3, tw + 8, 11, INK);
      else shadeRect(fb, x - 4, py - 3, tw + 8, 11, INK);
      drawText(fb, this.prompt, x, py, this.prompt.startsWith(`${this.useKey()} - `) ? WHITE : ORANGE, INK);
    }

    if (this.hack) this.drawHack(fb, time);
    if (this.logOpen) this.drawLog(fb, time);

    // Title card.
    if (this.titleT < 3.2 && !me.dead) {
      const t1 = this.hive ? `INTO ${this.setup.label}` : `BOARDING ${this.derelict ? 'DERELICT ' : ''}${this.setup.label}`, t2 = HINTS[this.controls].title;
      const sc = textWidth(t1) * 2 <= W - 8 ? 2 : 1;
      const by = Math.round(H * 0.32);
      shadeRect(fb, 0, by - 6, W, 30, INK);
      fillRect(fb, 0, by - 7, W, 1, GOLD);
      fillRect(fb, 0, by + 24, W, 1, GOLD);
      drawTextScaled(fb, t1, Math.round((W - textWidth(t1) * sc) / 2), by, GOLD, sc, INK);
      drawText(fb, t2, Math.round((W - textWidth(t2)) / 2), by + 14, WHITE, INK);
    }

    // Death beat.
    if (me.dead) {
      const k = clamp(me.deathT / 1.2, 0, 1);
      const c = fb.color;
      const flash = me.blast ? clamp(1 - me.deathT * 1.5, 0, 1) : 0;
      for (let i = 0; i < c.length; i++) {
        const v = c[i];
        let r = v & 255, g = (v >> 8) & 255, b = (v >> 16) & 255;
        r = r * (1 - k * 0.6) + 70 * k * 0.6;
        g = g * (1 - k * 0.85);
        b = b * (1 - k * 0.85);
        if (flash > 0) { r += (255 - r) * flash; g += (230 - g) * flash; b += (200 - b) * flash; }
        c[i] = (0xff000000 | ((b | 0) << 16) | ((g | 0) << 8) | (r | 0)) >>> 0;
      }
      if (me.deathT > 0.5) {
        const t = `YOU DIED ABOARD ${this.setup.label}`;
        const sc = textWidth(t) * 2 <= W - 8 ? 2 : 1;
        drawTextScaled(fb, t, Math.round((W - textWidth(t) * sc) / 2), Math.round(H / 2 - 5), ALERT, sc, INK);
      }
    }

    // Crosshair.
    if (this.pointerIn && !me.dead) {
      const x = Math.round(this.mx), y = Math.round(this.my), col = this.hack ? CYAN : WHITE;
      for (const [ax, ay, w, h] of [[x - 4, y, 3, 1], [x + 2, y, 3, 1], [x, y - 4, 1, 3], [x, y + 2, 1, 3]]) {
        fillRect(fb, ax + 1, ay + 1, w, h, INK);
        fillRect(fb, ax, ay, w, h, col);
      }
    }
  }

  /** Top-right deck map: the hull's silhouette, rooms filled in as they are entered, system rooms once seen. */
  private drawMinimap(fb: FrameBuffer, blink: boolean): void {
    const d = this.deck, W = fb.width, H = fb.height;
    const s = Math.min(2, (H * 0.32) / d.H, (W * 0.2) / d.W);
    const mw = Math.ceil(d.W * s), mh = Math.ceil(d.H * s);
    const x0 = W - mw - 5, y0 = 5;
    fillRect(fb, x0 - 3, y0 - 3, mw + 6, mh + 6, INK);
    fillRect(fb, x0 - 3, y0 + mh + 2, mw + 6, 1, hex(mixRGB(STYLES[this.race].trim, 0x101018, 0.5)));
    const col = fb.color, st = STYLES[this.race];
    const cFloor = hex(mixRGB(st.ramp[2], 0x8090a0, 0.4)), cWall = hex(mixRGB(st.ramp[3], 0xffffff, 0.3));
    const cHull = hex(mixRGB(st.ramp[2], 0x9098b0, 0.35)), cPlate = hex(mixRGB(st.ramp[1], 0x141826, 0.62));
    const cRed = hex(0xff4040), cGreen = hex(0x40e070), cHatch = hex(0xffd23a);
    const solid = (tx: number, ty: number) => tx >= 0 && ty >= 0 && tx < d.W && ty < d.H && d.tile[ty * d.W + tx] !== T_VOID;
    for (let j = 0; j < mh; j++) {
      const ty = d.H - 1 - Math.floor(j / s);
      if (ty < 0) continue;
      const row = (y0 + j) * W;
      for (let i = 0; i < mw; i++) {
        const tx = Math.floor(i / s);
        if (tx >= d.W) continue;
        const k = ty * d.W + tx, t = d.tile[k];
        if (t === T_VOID) continue;
        let c = cPlate;
        if (t === T_FLOOR) {
          const r = d.region[k], kind = d.rooms[r].kind;
          if (this.entered[r]) c = kind <= K_AIRLOCK ? hex(mixRGB(accentColor(this.race, kind), 0x303040, 0.45)) : cFloor;
          else if (this.seen[r] && kind <= K_AIRLOCK) c = hex(mixRGB(accentColor(this.race, kind), 0x101018, 0.7));
        } else if (t === T_DOOR) {
          const dr = this.doors[d.doorAt[k]];
          if (this.entered[dr.spot.a] || this.entered[dr.spot.b] || this.seen[dr.spot.a] || this.seen[dr.spot.b]) c = dr.locked ? cRed : cGreen;
        } else {
          // The hull's outline (where it meets space, at map resolution), walls of the rooms walked through.
          const e = Math.max(1, Math.round(1 / s));
          if (!solid(tx - e, ty) || !solid(tx + e, ty) || !solid(tx, ty - e) || !solid(tx, ty + e)) c = cHull;
          else
            for (let q = 0; q < 4; q++) {
              const xx = tx + (q === 2 ? -1 : q === 3 ? 1 : 0), yy = ty + (q === 0 ? -1 : q === 1 ? 1 : 0);
              const n = yy * d.W + xx;
              if (d.tile[n] === T_FLOOR && this.entered[d.region[n]]) { c = cWall; break; }
            }
        }
        if (k === d.hatch) c = cHatch;
        col[row + x0 + i] = c;
      }
    }
    // Charging points (cyan; dim while coming back up), the nearest blinking when the battery runs low.
    const low = this.me.charge < this.me.cap * LOW_BATT;
    this.taps.forEach((t, i) => {
      if (low && i === this.tapNear && !blink) return;
      const c = t.cool > 0 ? hex(0x2a6a80) : low && i === this.tapNear ? WHITE : CYAN;
      fillRect(fb, x0 + Math.floor((t.sx / TILE) * s) - 1, y0 + Math.floor((d.H - t.sy / TILE) * s) - 1, 2, 2, c);
    });
    // System room markers once seen.
    for (let sIdx = 0; sIdx < 5; sIdx++) {
      const r = d.systemRoom[sIdx];
      if (!this.seen[r]) continue;
      const rm = d.rooms[r];
      const mx = x0 + Math.floor(rm.cx * s) - 1, my = y0 + Math.floor((d.H - rm.cy) * s) - 1;
      fillRect(fb, mx, my, 2, 2, hex(ACCENT[sIdx]));
    }
    // Hostiles in sight, and the pilot.
    const hunt = this.bridgeHeld && !this.captured;
    for (const c of this.crew) {
      // (Once the bridge is held, all who still fight: the last of them are hunted, not searched for.)
      if (hunt ? !this.fighting(c) || !blink : c.state !== ST_COMBAT || !c.sees) continue;
      fillRect(fb, x0 + Math.floor((c.x / TILE) * s), y0 + Math.floor((d.H - c.y / TILE) * s), 1, 1, cRed);
    }
    // The rest of the boarding party, each in their colour.
    for (const av of this.avatars) if (av !== this.me) fillRect(fb, x0 + Math.floor((av.x / TILE) * s) - (s >= 1.5 ? 1 : 0), y0 + Math.floor((d.H - av.y / TILE) * s) - (s >= 1.5 ? 1 : 0), s >= 1.5 ? 2 : 1, s >= 1.5 ? 2 : 1, av.dead ? DIM : hex(av.color));
    if (blink || this.me.dead) fillRect(fb, x0 + Math.floor((this.me.x / TILE) * s) - (s >= 1.5 ? 1 : 0), y0 + Math.floor((d.H - this.me.y / TILE) * s) - (s >= 1.5 ? 1 : 0), s >= 1.5 ? 2 : 1, s >= 1.5 ? 2 : 1, WHITE);
  }

  /** A session's boarding party under the boarder's own panel: each name in its colour with their health, and how the boarder's own ship outside is faring. */
  private drawParty(fb: FrameBuffer, top: number, blink: boolean): void {
    const rows = this.avatars.length + (this.outside ? 1 : 0);
    shadeRect(fb, 0, top, 128, 3 + rows * 7, INK);
    let y = top + 2;
    for (const av of this.avatars) {
      const name = (av === this.me ? 'YOU' : av.name).slice(0, 9);
      drawText(fb, name, 4, y, av.dead ? DIM : hex(av.color), INK);
      fillRect(fb, 50, y, 32, 5, INK);
      if (!av.dead) fillRect(fb, 51, y + 1, Math.round((30 * clamp(av.hp, 0, 100)) / 100), 3, av.hp < 30 ? ALERT : hex(0x5ae07a));
      drawText(fb, av.dead ? 'DOWN' : av.busy ? 'HACK' : `${Math.ceil(clamp(av.hp, 0, 100))}`, 85, y, av.dead ? ALERT : WHITE, INK);
      // What each carries: the gun's tag, and a pip of plate per grade of armour.
      drawText(fb, (GUNS[av.gun] ?? GUNS[0]).tag, 102, y, (GUNS[av.gun]?.draw ?? 0) > 0 ? hex(0x7ad0ff) : DIM, INK);
      for (let k = 0; k < av.armor; k++) fillRect(fb, 118 + k * 3, y + 1, 2, 3, hex(0xb8c0d0));
      y += 7;
    }
    const o = this.outside;
    if (o) {
      // Their ship, latched outside in a space that has not stopped.
      if (o.lost) drawText(fb, 'SHIP LOST - POD AT AIRLOCK', 4, y, blink ? ALERT : ORANGE, INK);
      else {
        drawText(fb, o.fire && blink ? 'UNDER FIRE' : 'YOUR SHIP', 4, y, o.fire ? ALERT : DIM, INK);
        fillRect(fb, 50, y, 32, 5, INK);
        fillRect(fb, 51, y + 1, Math.round(30 * clamp(o.shield, 0, 1)), 1, CYAN);
        fillRect(fb, 51, y + 2, Math.round(30 * clamp(o.hull, 0, 1)), 2, o.hull < 0.3 ? ALERT : hex(0x5ae07a));
      }
    }
  }

  /** The ship's log, typed out line by line on emergency power. */
  private drawLog(fb: FrameBuffer, time: number): void {
    const W = fb.width, H = fb.height;
    const maxW = Math.min(W - 24, 300);
    const lines: string[] = [];
    for (const raw of this.setup.log ?? []) {
      let cur = '';
      for (const word of raw.toUpperCase().split(' ')) {
        const next = cur ? `${cur} ${word}` : word;
        if (textWidth(next) > maxW - 12 && cur) { lines.push(cur); cur = word; }
        else cur = next;
      }
      lines.push(cur);
    }
    const shown = lines.slice(0, Math.floor((H - 50) / 7));
    const pw = maxW, ph = 26 + shown.length * 7;
    const px = Math.round((W - pw) / 2), py = Math.max(4, Math.round((H - ph) / 2) - 10);
    fillRect(fb, px, py, pw, ph, PANEL);
    const edge = hex(0xffa020);
    fillRect(fb, px, py, pw, 1, edge);
    fillRect(fb, px, py + ph - 1, pw, 1, edge);
    fillRect(fb, px, py, 1, ph, edge);
    fillRect(fb, px + pw - 1, py, 1, ph, edge);
    const title = `SHIP'S LOG - ${this.setup.label}`;
    drawText(fb, title, px + 6, py + 4, hex(0xffa020), INK);
    // Typed out at a steady rate across the lines.
    let budget = Math.floor(this.logT * 45);
    for (let i = 0; i < shown.length && budget > 0; i++) {
      const t = shown[i].slice(0, budget);
      budget -= shown[i].length + 4;
      drawText(fb, t, px + 6, py + 14 + i * 7, hex(0xd8e0c8), INK);
      if (budget <= 0 && (time * 3) % 1 < 0.5) fillRect(fb, px + 6 + textWidth(t) + 1, py + 14 + i * 7, 3, 5, hex(0xd8e0c8));
    }
    const hint = HINTS[this.controls].log;
    drawText(fb, hint, px + pw - 6 - textWidth(hint), py + ph - 8, DIM, INK);
  }

  /** The hack panel: arrow row, timer bar, four clickable pads. */
  private drawHack(fb: FrameBuffer, time: number): void {
    const h = this.hack!;
    const W = fb.width, H = fb.height;
    const n = h.seq.length, cell = 13;
    // Pads in a cross: up, right, down, left (by touch big enough for a fingertip, a tenth of the screen).
    const S = this.controls === 'touch' ? Math.max(13, Math.round(H * 0.1)) : 13, g = S + 1;
    const pw = Math.max(150, n * cell + 20, 3 * g + 20), ph = 84 + 2 * (g - 14);
    const px = Math.round((W - pw) / 2), py = Math.round((H - ph) / 2) - 8;
    fillRect(fb, px, py, pw, ph, PANEL);
    const edge = h.err > 0 ? ALERT : CYAN;
    fillRect(fb, px, py, pw, 1, edge);
    fillRect(fb, px, py + ph - 1, pw, 1, edge);
    fillRect(fb, px, py, 1, ph, edge);
    fillRect(fb, px + pw - 1, py, 1, ph, edge);
    const title = h.door >= 0 ? 'BYPASSING DOOR LOCK' : 'COMMAND OVERRIDE';
    drawText(fb, title, Math.round(px + (pw - textWidth(title)) / 2), py + 4, CYAN, INK);
    const rx = Math.round(px + (pw - n * cell + 2) / 2), ry = py + 13;
    for (let k = 0; k < n; k++) {
      const x = rx + k * cell;
      const done = k < h.idx, cur = k === h.idx;
      const c = h.err > 0 ? ALERT : done ? GREEN : cur ? ((time * 4) % 1 < 0.6 ? WHITE : DIM) : DIM;
      fillRect(fb, x, ry, cell - 2, cell - 2, done ? hex(0x183a24) : hex(0x1c2236));
      drawArrow(fb, x + 2, ry + 2, h.seq[k], c);
    }
    const tw = pw - 20, frac = clamp(h.time / h.total, 0, 1);
    fillRect(fb, px + 10, ry + 15, tw, 3, INK);
    fillRect(fb, px + 10, ry + 15, Math.round(tw * frac), 3, frac < 0.3 ? ALERT : CYAN);
    const cx = Math.round(px + pw / 2), top = ry + 22, x0 = cx - (S >> 1);
    const pos = [[x0, top], [x0 + g, top + g], [x0, top + g], [x0 - g, top + g]];
    this.padS = S;
    for (let k = 0; k < 4; k++) {
      const [x, y] = pos[k];
      this.pads[k * 2] = x;
      this.pads[k * 2 + 1] = y;
      const hot = this.pointerIn && this.mx >= x && this.mx < x + S && this.my >= y && this.my < y + S;
      fillRect(fb, x, y, S, S, hot ? hex(0x2c3a5a) : hex(0x1c2236));
      drawArrow(fb, x + ((S - 7) >> 1), y + ((S - 7) >> 1), k, hot ? WHITE : DIM);
    }
    const hint = HINTS[this.controls].hack;
    drawText(fb, hint, Math.round(px + (pw - textWidth(hint)) / 2), py + ph - 8, DIM, INK);
  }
}

const figureSets = new Map<number, FigureSet>();
/** The boarder's figure: the single player's white and gold (0), or a party member's in their pilot's colour. */
function figureFor(color: number): FigureSet {
  let f = figureSets.get(color);
  if (!f) { f = buildFigureSet(color ? `pilot-${color.toString(16)}` : 'pilot', pilotLook(color || undefined)); figureSets.set(color, f); }
  return f;
}

const rings = new Map<number, StackModel>();
function ringFor(color: number): StackModel {
  let r = rings.get(color);
  if (!r) { r = buildPilotRing(color || undefined); rings.set(color, r); }
  return r;
}

/** Walk-cycle model index (1..WALK_FRAMES) for a phase counted in cycles. */
function walkFrame(phase: number): number {
  return 1 + (Math.floor(phase * WALK_FRAMES) % WALK_FRAMES);
}

/** Figures face one of sixteen headings: each is a clean, stable sprite rather than a shimmer of rotations. */
function facing(yaw: number): number {
  const step = Math.PI / 8;
  return Math.round(yaw / step) * step;
}

/** A 7x7 arrow glyph pointing up/right/down/left (0..3). */
function drawArrow(fb: FrameBuffer, x: number, y: number, dir: number, color: number): void {
  for (let v = 0; v < 7; v++)
    for (let u = 0; u < 7; u++) {
      // Up-pointing arrow in (u, v): head rows 0..3, stem rows 4..6.
      const on = v < 4 ? Math.abs(u - 3) <= v : u >= 2 && u <= 4;
      if (!on) continue;
      let sx = u, sy = v;
      if (dir === 1) { sx = 6 - v; sy = u; }
      else if (dir === 2) { sx = u; sy = 6 - v; }
      else if (dir === 3) { sx = v; sy = 6 - u; }
      fillRect(fb, x + sx, y + sy, 1, 1, color);
    }
}
