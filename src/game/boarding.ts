/**
 * Boarding: the on-foot raid of an enemy capital ship whose shields are down.
 *
 * The pilot enters through an airlock on the flank, walks a deck generated from the
 * hull class and seed (boardingDeck.ts), fights the crew, hacks locked doors and takes
 * out the ship's systems: shoot the engines, shield generator, fire control or reactor
 * to wreck them, or hack the bridge's command console to make her strike her colours.
 * The mode owns its own camera, simulation and HUD; the host only calls update/draw
 * and reads `result` once `done` is set.
 */
import type { FrameBuffer } from '../render/framebuffer';
import type { StackRenderer } from '../render/stack';
import type { Input } from '../core/input';
import { makeInstance, type StackInstance, type StackModel } from '../render/stack';
import { Camera, type CamParams, type Ray } from '../render/camera';
import { Particles, drawBeam, projectPoint } from '../render/particles';
import { outlinePass } from '../render/post';
import { hex, mix, PAL } from '../render/color';
import { drawText, drawTextScaled, fillRect, shadeRect, textWidth } from '../ui/font';
import { BAYER4, DEG, TAU, clamp, damp, dampAngle } from '../core/math';
import { mulberry32 } from '../core/noise';
import { sfx } from '../audio/sound';
import { modelId } from './races';
import { voxelFootprint } from './shipModels';
import {
  ACCENT, B_FREE, B_MACHINE, FLOOR_Z, K_AIRLOCK, K_BRIDGE, K_ENGINES, K_REACTOR, K_SHIELDS, K_WEAPONS,
  T_DOOR, T_FLOOR, T_VOID, T_WALL, TILE, CHUNK_T, WALL_Z, accentColor, deckBackground, generateDeck, paintDeck,
  type Deck, type DoorSpot, type Part,
} from './boardingDeck';
import {
  FX_DEBRIS, FX_FIRE, FX_GOLD, FX_HEAL, FX_RED, FX_SMOKE, FX_SPARK, STYLES, buildCommandConsole, buildDoorLamp, buildDoorLeaf,
  buildEngine, buildFigureSet, buildLocker, buildMedkit, buildReactor, buildShadow, buildPilotRing, buildCargoPod, buildItemCase, buildEmergencyLamp, GOOD_COLORS, buildShields, buildWeapons, mixRGB, muzzleOffset,
  crewLook, pilotLook, scavLook, buildCredits, FIG_SCALE, STRIDE, WALK_FRAMES,
  type FigureSet, type MachinePalette,
} from './boardingArt';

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

const GOOD_NAMES = ['FUEL', 'MINERALS', 'WEAPONS', 'MEDICINE', 'CONTRABAND', 'TECH PARTS'];
const SYS: ShipSystem[] = ['engines', 'shields', 'weapons', 'reactor', 'bridge'];
const SYS_LABEL = ['ENGINES', 'SHIELDS', 'WEAPONS', 'REACTOR', 'BRIDGE'];
const SYS_HP = [160, 160, 160, 260];
const SYS_MSG = ['ENGINES DESTROYED - SHE IS DEAD IN SPACE', 'SHIELD GENERATOR DESTROYED', 'FIRE CONTROL DESTROYED - HER GUNS ARE SILENT', 'REACTOR BREACHED - GET OUT!'];

const PITCH = 65 * DEG;
/** Screen pixels per voxel: fine enough that the deck reads as detail rather than blocks, with plenty of it in view. */
const ZOOM = 2;
const GUN_Z = FLOOR_Z + 7.5;
const R_BODY = 2.2;
const SPEED = 34;
const PLAYER_DMG = 10;
const SEE = 14 * TILE, NOISE = 18 * TILE, ALARM = 25 * TILE;
/** Crew only open fire within this range (the wide view would otherwise let them shoot from the far side of a hold). */
const FIRE = 11 * TILE;
const USE = 9.5;

// Crew by type: guard, heavy, officer.
const C_HP = [30, 80, 45];
const C_SPEED = [22, 15, 20];
const C_TELE = [0.45, 0.55, 0.35];
const C_CD = [1.5, 2.5, 1.2];
const C_DMG = [8, 9, 12];
const C_SPREAD = [0.09, 0.13, 0.035];
const C_BURST = [1, 3, 1];

const ST_IDLE = 0, ST_COMBAT = 1, ST_SEARCH = 2, ST_SURRENDER = 3, ST_DEAD = 4;

const WHITE = hex(PAL.white), GOLD = hex(PAL.gold), CYAN = hex(PAL.cyan), ALERT = hex(PAL.alert), INK = hex(PAL.ink);
const DIM = hex(0x7c86a8), GREEN = hex(0x7cf08a), PANEL = hex(0x10131f), ORANGE = hex(0xff9a6a);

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
}

interface DoorRt {
  spot: DoorSpot;
  x: number;
  y: number;
  open: number;
  locked: boolean;
  cool: number;
  leafA: StackInstance;
  leafB: StackInstance;
  lamp: StackInstance;
  /** Derelicts: unpowered doors stuck at this openness (always passable); -1 = working door. */
  stuck: number;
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

const PK_CREDITS = 0, PK_MEDKIT = 1;
const MEDKIT_HP = 40;
/** Pickups are taken within this distance of the pilot; landed credits drift to her from MAGNET away. */
const PICK_R = 4.5, MAGNET = 15;

interface Hack {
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

export class Boarding {
  /** True once the pilot has left through the airlock, or is dead and the short death beat has played. */
  done = false;
  readonly result: BoardingResult = { destroyed: [], captured: false, overload: false, died: false, kills: 0, loot: 0, item: false, cargo: [] };

  private readonly setup: BoardingSetup;
  private readonly race: number;
  private readonly deck: Deck;
  private readonly rnd: () => number;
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
  private readonly camP: CamParams = { tx: 0, ty: 0, tz: FLOOR_Z, yaw: 0, pitch: PITCH, fov: 0, zoom: 2 };
  private camReady = false;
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
  private readonly playerSet: FigureSet;
  private readonly player: StackInstance;
  private px = 0;
  private py = 0;
  private pyaw = 0;
  private hp = 100;
  private suit = 60;
  private suitT = 99;
  private stamina = 1;
  private pwalk = 0;
  private pmoving = false;
  private fireCd = 0;
  private lastMx = 0;
  private lastMy = 1;
  private aimX = 0;
  private aimY = 0;
  private dead = false;
  private deathT = 0;
  private blast = false;
  private readonly crew: Crew[] = [];
  private readonly doors: DoorRt[] = [];
  private readonly machines: MachineRt[] = [];
  private readonly lockers: LockerRt[] = [];
  private readonly pickups: Pickup[] = [];
  private readonly medkit: StackModel;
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

  // Path finding scratch.
  private readonly prev: Int32Array;
  private readonly queue: Int32Array;
  private readonly stamp: Uint32Array;
  private gen = 1;

  // State.
  private t = 0;
  private titleT = 0;
  private captured = false;
  private consoleCool = 0;
  private overT = 0;
  private overTotal = 0;
  private fireSpread = 0;
  private alarmT = 0;
  private hitFlash = 0;
  private noiseCd = 0;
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
  private readonly entered: Uint8Array;
  private readonly seen: Uint8Array;
  private readonly feed: Line[] = [];
  private banner: Line = { text: '', color: 0, t: 0 };
  private readonly fx = { x: 0, y: 0 };

  constructor(setup: BoardingSetup) {
    this.setup = setup;
    this.race = clamp(Math.round(setup.race) || 0, 0, STYLES.length - 1);
    // A derelict is dead throughout: every system counts as already down.
    this.derelict = !!setup.derelict;
    this.down = SYS.map((s) => this.derelict || setup.down.includes(s));
    this.rnd = mulberry32((setup.seed ^ 0x5bd1e995) >>> 0);
    const stripped = clamp(setup.stripped ?? 0, 0, 1);
    // The deck follows the boarded ship's own hull when her voxel model is loaded.
    const cls = clamp(Math.round(setup.cls) || 4, 4, 9);
    const d = (this.deck = generateDeck(cls, setup.seed >>> 0, clamp(setup.damage || 0, 0, 1), this.down, this.derelict, voxelFootprint(modelId(this.race, cls))));
    const st = STYLES[this.race];
    const N = d.W * d.H;
    this.prev = new Int32Array(N);
    this.queue = new Int32Array(N);
    this.stamp = new Uint32Array(N);
    this.entered = new Uint8Array(d.rooms.length);
    this.seen = new Uint8Array(d.rooms.length);
    const bg = deckBackground(this.race);

    // Deck chunks: floor, walls and props share ids so outlines only fall between the three layers.
    const dm = paintDeck(d, this.race);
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
    this.playerSet = buildFigureSet('pilot', pilotLook());
    // Crew in the boarded race's own look (guards, heavies, officers); scavengers on a derelict.
    const stolen = STYLES[(this.race + 1 + Math.floor(this.rnd() * 8)) % 9].trim;
    const sets = this.derelict
      ? [buildFigureSet('scav', scavLook(false, stolen)), buildFigureSet('scav-heavy', scavLook(true, stolen)), buildFigureSet('scav', scavLook(false, stolen))]
      : [0, 1, 2].map((type) => buildFigureSet(['guard', 'heavy', 'officer'][type], crewLook(this.race, type)));
    this.player = makeInstance(this.playerSet.walk[0], 1999);
    this.player.z = FLOOR_Z;
    this.player.scale = FIG_SCALE;
    this.pilotRing = makeInstance(buildPilotRing(), 1000);
    this.pilotRing.z = FLOOR_Z;
    this.pilotRing.scale = FIG_SCALE;
    // Open space around the hull: a deep tint of the race's darkness, far and near stars.
    {
      const deep = mixRGB(bg, 0x02030a, 0.55);
      this.spaceCols = [hex(deep), hex(mixRGB(deep, 0x0a0c1c, 0.5)), hex(0x3a4058), hex(0x6a7494), hex(0xa8b4d8), hex(0xf0f4ff), hex(mixRGB(st.glow, 0xffffff, 0.4))];
    }
    this.shadow = makeInstance(buildShadow(), 1000);
    this.shadow.z = FLOOR_Z;
    this.shadow.scale = FIG_SCALE;

    // Doors.
    const leaf = buildDoorLeaf(mixRGB(st.ramp[1], 0x40444c, 0.4), st.trim, 0x26262c);
    this.lampRed = buildDoorLamp(0xff3030);
    this.lampGreen = buildDoorLamp(0x40ff70);
    const lampDead = buildDoorLamp(0x2a2a30);
    d.doors.forEach((s, i) => {
      const x = (s.tx + 0.5) * TILE, y = (s.ty + 0.5) * TILE;
      const yaw = s.axis === 0 ? 0 : -Math.PI / 2;
      const a = makeInstance(leaf, 1100 + i), b = makeInstance(leaf, 1100 + i), lamp = makeInstance(s.locked ? this.lampRed : this.derelict ? lampDead : this.lampGreen, 1050);
      a.yaw = yaw;
      b.yaw = yaw + Math.PI;
      a.z = b.z = FLOOR_Z;
      lamp.x = x;
      lamp.y = y;
      lamp.z = WALL_Z;
      lamp.yaw = s.axis === 0 ? 0 : Math.PI / 2;
      // Unpowered derelict doors hang stuck somewhere between half and fully open.
      const stuck = this.derelict && !s.locked ? 0.5 + this.rnd() * 0.5 : -1;
      this.doors.push({ spot: s, x, y, open: Math.max(0, stuck), locked: s.locked, cool: 0, leafA: a, leafB: b, lamp, stuck });
    });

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
    const lockShut = buildLocker(mixRGB(st.ramp[1], 0x5a6070, 0.45), st.trim, false);
    const lockOpen = buildLocker(mixRGB(st.ramp[1], 0x5a6070, 0.45), st.trim, true);
    this.medkit = buildMedkit();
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
      const credits = this.rnd() < 0.7 ? Math.max(10, Math.round((40 + Math.floor(this.rnd() * 22) * 10) * (1 - 0.6 * stripped) / 10) * 10) : 0;
      if (!gone) this.lockers.push({ x: inst.x, y: inst.y, inst, open: false, credits, good: -1 });
      else this.wreckage.push(inst);
    });
    // Cargo pods: a stripe per good; stripped derelicts have fewer and emptier ones.
    const podOpen = buildCargoPod(0, true);
    const podShut = GOOD_COLORS.map((c) => buildCargoPod(c, false));
    d.pods.forEach((l, i) => {
      if (this.derelict && this.rnd() < stripped * 0.7) return;
      const good = Math.floor(this.rnd() * 6);
      const inst = makeInstance(podShut[good], 1450 + i);
      inst.x = (l.tx + 0.5) * TILE + [0, 0, -0.8, 0.8][l.side];
      inst.y = (l.ty + 0.5) * TILE + [-0.8, 0.8, 0, 0][l.side];
      inst.z = FLOOR_Z;
      inst.yaw = SIDE_YAW[l.side];
      const qty = Math.max(1, Math.round((2 + this.rnd() * 6) * (1 - 0.5 * stripped)));
      this.pods.push({ x: inst.x, y: inst.y, inst, open: false, credits: qty, good });
    });
    this.podOpenModel = podOpen;
    // Derelict extras: the quest item, flickering emergency lamps.
    if (this.derelict && setup.item && d.itemCell >= 0) {
      const inst = makeInstance(buildItemCase(), 1600);
      inst.x = ((d.itemCell % d.W) + 0.5) * TILE;
      inst.y = (((d.itemCell / d.W) | 0) + 0.5) * TILE;
      inst.z = FLOOR_Z;
      this.item = { inst, x: inst.x, y: inst.y, taken: false };
    }
    const emRed = buildEmergencyLamp(0xff3020), emAmber = buildEmergencyLamp(0xffa020);
    for (const w of d.lamps) {
      const inst = makeInstance(this.rnd() < 0.6 ? emRed : emAmber, 1060);
      inst.x = ((w % d.W) + 0.5) * TILE;
      inst.y = (((w / d.W) | 0) + 0.5) * TILE;
      inst.z = WALL_Z;
      this.emLamps.push({ inst, phase: this.rnd() * 100 });
    }
    this.lockOpenModel = lockOpen;
    for (const c of d.medkits) this.addPickup(PK_MEDKIT, MEDKIT_HP, ((c % d.W) + 0.5) * TILE, (((c / d.W) | 0) + 0.5) * TILE);

    // Crew.
    d.crew.forEach((c, i) => {
      const inst = makeInstance(sets[c.type].walk[0], 2000 + i);
      inst.z = FLOOR_Z;
      inst.scale = FIG_SCALE;
      const x = (c.tx + 0.5) * TILE, y = (c.ty + 0.5) * TILE;
      const cr: Crew = {
        type: c.type, x, y, yaw: this.rnd() * TAU, hp: C_HP[c.type], set: sets[c.type], inst, home: c.room, state: ST_IDLE,
        path: new Int32Array(512), pathLen: 0, pathI: 0, wait: 1 + this.rnd() * 4, think: this.rnd() * 0.3, sees: false, seeT: 0,
        lastX: x, lastY: y, fire: 0, tele: 0, burst: 0, burstT: 0, strafe: 1, strafeT: 0, alert: 0, hitT: 99, walk: 0, moving: false,
        stuckT: 0, stuckX: x, stuckY: y,
      };
      if (this.down[K_BRIDGE] && c.room === d.systemRoom[K_BRIDGE]) cr.state = ST_IDLE;
      this.crew.push(cr);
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
    this.px = (ix + 0.5) * TILE - d.hatchDir * 2;
    this.py = (iy + 0.5) * TILE;
    this.pyaw = d.hatchDir < 0 ? Math.PI / 2 : -Math.PI / 2;
    this.lastMx = -d.hatchDir;
    this.lastMy = 0;
    this.camX = this.px;
    this.camY = this.py;
    this.entered[d.airlock] = 1;
    this.seen[d.airlock] = 1;
  }

  private readonly lockOpenModel: StackModel;
  private readonly pilotRing: StackInstance;
  /** Space behind the hull: two background tones, star brightnesses, a race-tinted bright star. */
  private readonly spaceCols: number[];
  private readonly podOpenModel: StackModel;
  /** Already-looted lockers on a stripped derelict: scenery only. */
  private readonly wreckage: StackInstance[] = [];
  private readonly shadow: StackInstance;

  /**
   * Put a pickup on the deck at (x, y). With `spill` > 0 it is thrown out from there toward `dir` (a heading,
   * spread a little) at about that speed, hops, bounces once or twice and settles.
   */
  private addPickup(kind: number, value: number, x: number, y: number, dir = 0, spill = 0): void {
    const model = kind === PK_MEDKIT ? this.medkit : this.creditModels[value >= 60 ? 1 : 0];
    const inst = makeInstance(model, 1500 + (this.pickups.length % 90));
    inst.scale = FIG_SCALE;
    const a = dir + (this.rnd() - 0.5) * 1.5, s = spill * (0.55 + this.rnd() * 0.7);
    const p: Pickup = {
      kind, value, x, y, h: spill > 0 ? 3 : 0, vx: Math.sin(a) * s, vy: Math.cos(a) * s, vh: spill > 0 ? 16 + this.rnd() * 10 : 0,
      inst, taken: false, t: 0, phase: this.rnd() * TAU,
    };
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

  /** Pickups tumble out and settle; landed credits drift to a nearby pilot; anything in reach is taken. */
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
      } else if (!this.dead && p.kind === PK_CREDITS && p.t > 0.6) {
        const dx = this.px - p.x, dy = this.py - p.y, d = Math.hypot(dx, dy);
        if (d < MAGNET && d > 0.5 && this.los(p.x, p.y, this.px, this.py)) {
          const sp = Math.min(d / dt, 14 + (MAGNET - d) * 6) * dt;
          this.move(p, (dx / d) * sp, (dy / d) * sp, 1);
        }
      }
      if (!this.dead && p.t > 0.3 && Math.hypot(this.px - p.x, this.py - p.y) < PICK_R) this.collect(p);
      this.placePickup(p);
    }
    for (let i = this.pickups.length - 1; i >= 0; i--) if (this.pickups[i].taken) this.pickups.splice(i, 1);
    for (let i = this.floaters.length - 1; i >= 0; i--) if ((this.floaters[i].t += dt) > 1.4) this.floaters.splice(i, 1);
  }

  private collect(p: Pickup): void {
    if (p.kind === PK_MEDKIT) {
      // A medkit stays where it is until the pilot actually needs it.
      if (this.hp >= 100) return;
      p.taken = true;
      this.floater(p.x, p.y, this.heal(p.value), 'HP', GREEN);
      return;
    }
    p.taken = true;
    this.result.loot += p.value;
    sfx('pickup');
    this.floater(p.x, p.y, p.value, 'CR', GOLD);
    for (let n = 0; n < 8; n++) this.particles.spawn(p.x, p.y, FLOOR_Z + 2, (this.rnd() - 0.5) * 16, (this.rnd() - 0.5) * 16, 8 + this.rnd() * 12, 0.45, 1, FX_GOLD, 30, 1);
  }

  /** Announce a pickup; several taken together add up into one rising total. */
  private floater(x: number, y: number, amount: number, unit: string, color: number): void {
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

  /** Whether a bolt stops in this tile. */
  private shotStop(i: number): boolean {
    if (i < 0) return true;
    const d = this.deck, t = d.tile[i];
    if (t === T_WALL || t === T_VOID) return true;
    if (t === T_DOOR) return this.doorOpen(d.doorAt[i]) < 0.6;
    return d.cover[i] === 1;
  }

  /** Line of sight on the tile grid (walls and closed doors block). */
  private los(x0: number, y0: number, x1: number, y1: number): boolean {
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
    const n = Math.ceil(len / 2);
    const d = this.deck;
    for (let k = 1; k < n; k++) {
      const i = this.tileAt(x0 + (dx * k) / n, y0 + (dy * k) / n);
      if (i < 0) return false;
      const t = d.tile[i];
      if (t === T_WALL || t === T_VOID) return false;
      if (t === T_DOOR && this.doorOpen(d.doorAt[i]) < 0.5) return false;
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
          const x0 = tx * TILE + ins, x1 = (tx + 1) * TILE - ins, y0 = ty * TILE + ins, y1 = (ty + 1) * TILE - ins;
          const cx = clamp(o.x, x0, x1), cy = clamp(o.y, y0, y1);
          const ex = o.x - cx, ey = o.y - cy, d2 = ex * ex + ey * ey;
          if (d2 >= r * r) continue;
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
    }
  }

  /** Breadth-first path over walkable tiles and unlocked doors; writes tile indices (next..goal) into `out`. */
  private findPath(x0: number, y0: number, x1: number, y1: number, out: Int32Array): number {
    const d = this.deck, W = d.W;
    const s = this.tileAt(x0, y0), g = this.tileAt(x1, y1);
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

  /** One step of input + simulation. (mx, my) is the pointer in framebuffer pixels, (-100,-100) when outside. */
  update(dt: number, input: Input, mx: number, my: number): void {
    if (this.done) return;
    dt = clamp(dt, 0, 0.05);
    this.t += dt;
    this.titleT += dt;
    this.mx = mx;
    this.my = my;
    this.pointerIn = mx > -50 && my > -50;
    this.hitFlash = Math.max(0, this.hitFlash - dt * 2.5);
    this.shake = Math.max(0, this.shake - dt * 1.8);
    this.alarmT = Math.max(0, this.alarmT - dt);
    this.noiseCd -= dt;
    this.consoleCool = Math.max(0, this.consoleCool - dt);
    this.banner.t -= dt;
    for (let i = this.feed.length - 1; i >= 0; i--) if ((this.feed[i].t -= dt) <= 0) this.feed.splice(i, 1);

    if (this.dead) {
      this.deathT += dt;
      if (this.deathT >= 2) {
        this.result.died = true;
        this.done = true;
      }
    } else this.updatePlayer(dt, input);

    if (this.result.overload && !this.dead) {
      const overSec = Math.ceil(this.overT);
      this.overT -= dt;
      if (Math.ceil(this.overT) !== overSec) sfx('bCountdown');
      this.shake = Math.max(this.shake, 0.25 + 0.5 * (1 - this.overT / this.overTotal));
      this.fireSpread -= dt;
      if (this.fireSpread <= 0 && this.fires.length < 150) {
        this.fireSpread = 0.35;
        const m = this.machines.find((q) => q.sys === K_REACTOR)!;
        const rad = (2 + (this.overTotal - this.overT) * 0.6) * TILE;
        const a = this.rnd() * TAU, r = this.rnd() * rad;
        const i = this.tileAt(m.x + Math.cos(a) * r, m.y + Math.sin(a) * r);
        if (i >= 0 && this.deck.tile[i] === T_FLOOR) this.fires.push(m.x + Math.cos(a) * r, m.y + Math.sin(a) * r, 0.6);
      }
      if (this.overT <= 0) this.kill(true);
    }

    this.updateDoors(dt);
    this.updateCrew(dt);
    this.updateBolts(dt);
    this.updateFx(dt);
    this.particles.update(dt, () => FLOOR_Z);

    // Camera follow with a little lead toward the aim.
    const lx = clamp((this.aimX - this.px) * 0.15, -10, 10), ly = clamp((this.aimY - this.py) * 0.15, -8, 8);
    const useLead = this.pointerIn && !this.dead && !this.hack;
    this.camX = damp(this.camX, this.px + (useLead ? lx : 0), 7, dt);
    this.camY = damp(this.camY, this.py + (useLead ? ly : 0), 7, dt);

    // Rooms are revealed on the minimap as they are entered and spotted.
    const here = this.tileAt(this.px, this.py);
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
        if (Math.hypot(x - this.px, y - this.py) < SEE && this.los(this.px, this.py, x, y)) this.seen[r] = 1;
      });
    }
  }

  private updatePlayer(dt: number, input: Input): void {
    // Aim: the floor point under the pointer, else the last move direction.
    if (this.pointerIn && this.camReady) {
      const t = this.cam.planeDepthAt(this.mx + 0.5, this.my + 0.5, GUN_Z, this.ray);
      if (!Number.isNaN(t)) {
        this.aimX = this.ray.ox + this.ray.dx * t;
        this.aimY = this.ray.oy + this.ray.dy * t;
      }
    }
    this.suitT += dt;
    if (this.suitT > 4) this.suit = Math.min(60, this.suit + 18 * dt);
    this.fireCd -= dt;

    if (this.logOpen) {
      this.logT += dt;
      this.pmoving = false;
      if (input.pressed('Escape') || input.pressed('KeyE')) this.logOpen = false;
    } else if (this.hack) {
      this.updateHack(dt, input);
      this.pmoving = false;
    } else {
      let ix = 0, iy = 0;
      if (input.down('KeyD') || input.down('ArrowRight')) ix += 1;
      if (input.down('KeyA') || input.down('ArrowLeft')) ix -= 1;
      if (input.down('KeyW') || input.down('ArrowUp')) iy += 1;
      if (input.down('KeyS') || input.down('ArrowDown')) iy -= 1;
      const il = Math.hypot(ix, iy);
      this.pmoving = il > 0;
      const sprint = this.pmoving && (input.down('ShiftLeft') || input.down('ShiftRight')) && this.stamina > 0.02;
      this.stamina = clamp(this.stamina + (sprint ? -dt / 3.5 : dt / 5), 0, 1);
      if (this.pmoving) {
        ix /= il;
        iy /= il;
        this.lastMx = ix;
        this.lastMy = iy;
        const sp = SPEED * (sprint ? 1.5 : 1);
        const o = { x: this.px, y: this.py };
        this.move(o, ix * sp * dt, iy * sp * dt, R_BODY);
        this.px = o.x;
        this.py = o.y;
        this.pwalk += (dt * sp) / STRIDE;
      }
      // Face the aim point; with the pointer outside, face the way we walk.
      if (this.pointerIn) {
        const ax = this.aimX - this.px, ay = this.aimY - this.py;
        if (ax * ax + ay * ay > 1) this.pyaw = Math.atan2(ax, ay);
      } else if (this.pmoving) this.pyaw = Math.atan2(this.lastMx, this.lastMy);

      const firing = (this.pointerIn && input.mouseDown(0)) || input.down('Space');
      if (firing && this.fireCd <= 0) {
        this.fireCd = 0.25;
        this.titleT = Math.max(this.titleT, 3);
        const fx = Math.sin(this.pyaw), fy = Math.cos(this.pyaw);
        const mo = muzzleOffset(0);
        const sx = this.px + fx * mo[1] * 0.8 + fy * mo[0], sy = this.py + fy * mo[1] * 0.8 - fx * mo[0];
        let dx = fx, dy = fy;
        if (this.pointerIn) {
          const ax = this.aimX - sx, ay = this.aimY - sy, al = Math.hypot(ax, ay);
          if (al > 4) { dx = ax / al; dy = ay / al; }
        }
        this.spawnBolt(sx, sy, dx, dy, 210, 0, PLAYER_DMG);
        sfx('bGun');
        for (let k = 0; k < 4; k++) this.particles.spawn(sx, sy, GUN_Z, dx * 30 + (this.rnd() - 0.5) * 30, dy * 30 + (this.rnd() - 0.5) * 30, this.rnd() * 10, 0.12, 1.6, FX_GOLD, 0, 4);
        if (this.noiseCd <= 0) {
          this.noiseCd = 0.5;
          this.alert(this.px, this.py, NOISE, false);
        }
      }

      this.findUse();
      if (input.pressed('KeyE')) this.use();
    }

    const inst = this.player;
    inst.model = this.pmoving ? this.playerSet.walk[walkFrame(this.pwalk)] : this.playerSet.walk[0];
    inst.x = this.px;
    inst.y = this.py;
    inst.yaw = facing(this.pyaw);
    inst.flash = Math.max(0, inst.flash - dt * 6);
  }

  /** Heal up to `amount` (never past full); returns the health actually given back. */
  private heal(amount: number): number {
    const before = this.hp;
    this.hp = Math.min(100, this.hp + amount);
    sfx('bMedkit');
    for (let k = 0; k < 14; k++) this.particles.spawn(this.px + (this.rnd() - 0.5) * 5, this.py + (this.rnd() - 0.5) * 5, FLOOR_Z + 2 + this.rnd() * 8, 0, 0, 8 + this.rnd() * 8, 0.7, 1.4, FX_HEAL, 0, 1);
    return Math.max(1, Math.round(this.hp - before));
  }

  /** Pick the nearest thing E acts on and set the prompt. */
  private findUse(): void {
    const d = this.deck;
    let best = USE, kind = 0, idx = -1;
    const hx = ((d.hatch % d.W) + 0.5) * TILE, hy = (((d.hatch / d.W) | 0) + 0.5) * TILE;
    const dh = Math.hypot(hx - this.px, hy - this.py);
    if (dh < best + 1.5) { best = dh; kind = 1; }
    this.doors.forEach((dr, i) => {
      if (!dr.locked) return;
      const dd = Math.hypot(dr.x - this.px, dr.y - this.py);
      if (dd < best) { best = dd; kind = 2; idx = i; }
    });
    this.lockers.forEach((l, i) => {
      if (l.open) return;
      const dd = Math.hypot(l.x - this.px, l.y - this.py);
      if (dd < best - 1) { best = dd; kind = 3; idx = i; }
    });
    this.pods.forEach((l, i) => {
      if (l.open) return;
      const dd = Math.hypot(l.x - this.px, l.y - this.py);
      if (dd < best - 1) { best = dd; kind = 5; idx = i; }
    });
    if (this.item && !this.item.taken) {
      const dd = Math.hypot(this.item.x - this.px, this.item.y - this.py);
      if (dd < best) { best = dd; kind = 6; }
    }
    const canLog = this.derelict && (this.setup.log?.length ?? 0) > 0;
    if (canLog || (!this.derelict && !this.captured && !this.down[K_BRIDGE])) {
      const dd = Math.hypot(this.consoleInst.x - this.px, this.consoleInst.y - this.py);
      if (dd < best + 1) { best = dd; kind = canLog ? 7 : 4; }
    }
    this.promptKind = kind;
    this.promptIdx = idx;
    if (kind === 1) this.prompt = 'E - RETURN TO SHIP';
    else if (kind === 2) this.prompt = this.doors[idx].cool > 0 ? `LOCK RESETTING ${this.doors[idx].cool.toFixed(1)}` : 'E - HACK DOOR';
    else if (kind === 3) this.prompt = 'E - OPEN LOCKER';
    else if (kind === 4) this.prompt = this.bridgeCrew() > 0 ? 'CLEAR THE BRIDGE FIRST' : this.consoleCool > 0 ? `CONSOLE RESETTING ${this.consoleCool.toFixed(1)}` : 'E - HACK COMMAND CONSOLE';
    else if (kind === 5) this.prompt = 'E - OPEN CARGO POD';
    else if (kind === 6) this.prompt = `E - TAKE ${this.itemName()}`;
    else if (kind === 7) this.prompt = "E - READ THE SHIP'S LOG";
    else this.prompt = '';
  }

  private itemName(): string {
    return (this.setup.item ?? '').toUpperCase();
  }

  /** Hostile crew standing on the bridge. */
  private bridgeCrew(): number {
    const br = this.deck.systemRoom[K_BRIDGE];
    let n = 0;
    for (const c of this.crew) {
      if (c.state === ST_DEAD || c.state === ST_SURRENDER) continue;
      const i = this.tileAt(c.x, c.y);
      if (i >= 0 && this.deck.region[i] === br) n++;
    }
    return n;
  }

  private use(): void {
    const k = this.promptKind, i = this.promptIdx;
    if (k === 1) {
      this.done = true;
    } else if (k === 2 && this.doors[i].cool <= 0) {
      this.startHack(i, this.doors[i].spot.hack);
    } else if (k === 3) {
      const l = this.lockers[i];
      l.open = true;
      sfx('bLoot');
      l.inst.model = this.lockOpenModel;
      // Whatever was inside spills out onto the deck in front of it, to be picked up.
      const yaw = l.inst.yaw, ox = l.x + Math.sin(yaw) * 2.5, oy = l.y + Math.cos(yaw) * 2.5;
      if (l.credits > 0) {
        this.spillCredits(l.credits, ox, oy, yaw, 1.2, 16);
        if (this.rnd() < 0.2) this.addPickup(PK_MEDKIT, MEDKIT_HP, ox, oy, yaw, 12);
        for (let n = 0; n < 10; n++) this.particles.spawn(ox, oy, FLOOR_Z + 6, (this.rnd() - 0.5) * 20, (this.rnd() - 0.5) * 20, 10 + this.rnd() * 10, 0.6, 1.2, FX_GOLD, 30, 1);
      } else this.addPickup(PK_MEDKIT, MEDKIT_HP, ox, oy, yaw, 12);
    } else if (k === 4 && this.bridgeCrew() === 0 && this.consoleCool <= 0) {
      this.startHack(-1, 8);
    } else if (k === 5) {
      const p = this.pods[i];
      p.open = true;
      sfx('bLoot');
      p.inst.model = this.podOpenModel;
      const slot = this.result.cargo.find((c) => c[0] === p.good);
      if (slot) slot[1] += p.credits;
      else this.result.cargo.push([p.good, p.credits]);
      this.say(`+${p.credits} ${GOOD_NAMES[p.good]}`, hex(GOOD_COLORS[p.good]));
      for (let n = 0; n < 10; n++) this.particles.spawn(p.x, p.y, FLOOR_Z + 6, (this.rnd() - 0.5) * 20, (this.rnd() - 0.5) * 20, 10 + this.rnd() * 10, 0.6, 1.2, FX_SPARK, 30, 1);
    } else if (k === 6 && this.item) {
      this.item.taken = true;
      sfx('bLoot');
      this.result.item = true;
      this.big(`${this.itemName()} RECOVERED`, GOLD);
      for (let n = 0; n < 20; n++) this.particles.spawn(this.item.x, this.item.y, FLOOR_Z + 4, (this.rnd() - 0.5) * 20, (this.rnd() - 0.5) * 20, 10 + this.rnd() * 20, 0.8, 1.2, FX_GOLD, 20, 1);
    } else if (k === 7) {
      this.logOpen = true;
      this.logT = 0;
    }
  }

  private startHack(door: number, len: number): void {
    const seq: number[] = [];
    for (let k = 0; k < len; k++) seq.push(Math.floor(this.rnd() * 4));
    const total = 1.6 + len * 0.55 - this.deck.ci * 0.05 * len;
    this.hack = { door, seq, idx: 0, time: total, total, err: 0 };
    const tx = door >= 0 ? this.doors[door].x : this.consoleInst.x, ty = door >= 0 ? this.doors[door].y : this.consoleInst.y;
    this.pyaw = Math.atan2(tx - this.px, ty - this.py);
  }

  /** Arrow sequence input: keys or the four clickable pads; Escape cancels. */
  private updateHack(dt: number, input: Input): void {
    const h = this.hack!;
    h.time -= dt;
    h.err = Math.max(0, h.err - dt * 3);
    if (input.pressed('Escape')) {
      this.hack = null;
      return;
    }
    let dir = -1;
    if (input.pressed('ArrowUp') || input.pressed('KeyW')) dir = 0;
    else if (input.pressed('ArrowRight') || input.pressed('KeyD')) dir = 1;
    else if (input.pressed('ArrowDown') || input.pressed('KeyS')) dir = 2;
    else if (input.pressed('ArrowLeft') || input.pressed('KeyA')) dir = 3;
    else if (input.mousePressed(0) && this.padS > 0) {
      for (let k = 0; k < 4; k++) {
        const x = this.pads[k * 2], y = this.pads[k * 2 + 1];
        if (this.mx >= x && this.mx < x + this.padS && this.my >= y && this.my < y + this.padS) dir = k;
      }
    }
    if (dir >= 0) {
      if (dir === h.seq[h.idx]) {
        h.idx++;
        sfx('hackKey');
        if (h.idx >= h.seq.length) {
          this.hackDone();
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
      if (h.door >= 0) this.doors[h.door].cool = 3;
      else this.consoleCool = 3;
      this.say('HACK FAILED - ALARM', ALERT);
      sfx('hackFail');
      if (this.alarmT <= 0) sfx('bAlarm');
      this.alert(this.px, this.py, ALARM, true);
      this.alarmT = 6;
    }
  }

  private hackDone(): void {
    const h = this.hack!;
    this.hack = null;
    sfx('hackOk');
    if (h.door >= 0) {
      const dr = this.doors[h.door];
      dr.locked = false;
      dr.lamp.model = this.lampGreen;
      this.say('DOOR UNLOCKED', GREEN);
      return;
    }
    this.captured = true;
    this.result.captured = true;
    this.consoleInst.model = this.consoleModels[1];
    this.big(`BRIDGE TAKEN - ${this.setup.label} STRIKES HER COLOURS`, GOLD);
    for (const c of this.crew) if (c.state !== ST_DEAD) {
      c.state = ST_SURRENDER;
      c.burst = 0;
      c.tele = 0;
    }
  }

  /** Put crew within `radius` on alert toward a point (gunfire, alarms, explosions). */
  private alert(x: number, y: number, radius: number, alarm: boolean): void {
    for (const c of this.crew) {
      if (c.state === ST_DEAD || c.state === ST_SURRENDER || c.state === ST_COMBAT) continue;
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
    for (const dr of this.doors) {
      dr.cool = Math.max(0, dr.cool - dt);
      const wasOpen = dr.open;
      let want = false;
      if (!dr.locked) {
        if (!this.dead && Math.abs(this.px - dr.x) < 10 && Math.abs(this.py - dr.y) < 10) want = true;
        for (let k = 0; k < this.crew.length && !want; k++) {
          const c = this.crew[k];
          if (c.state !== ST_DEAD && Math.abs(c.x - dr.x) < 10 && Math.abs(c.y - dr.y) < 10) want = true;
        }
      }
      dr.open = dr.stuck >= 0 ? dr.stuck : clamp(dr.open + (want ? dt : -dt) * 4, 0, 1);
      if (wasOpen <= 0 && dr.open > 0) sfx('bDoor');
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

  private updateCrew(dt: number): void {
    const P = { x: this.px, y: this.py };
    for (const c of this.crew) {
      c.inst.flash = Math.max(0, c.inst.flash - dt * 6);
      if (c.state === ST_DEAD) continue;
      c.alert = Math.max(0, c.alert - dt);
      c.hitT += dt;
      c.moving = false;
      if (c.state === ST_SURRENDER) {
        c.inst.model = c.set.up;
        this.place(c);
        continue;
      }
      const dx = P.x - c.x, dy = P.y - c.y, dist = Math.hypot(dx, dy);
      c.think -= dt;
      if (c.think <= 0) {
        c.think = 0.2 + this.rnd() * 0.1;
        c.sees = !this.dead && dist <= SEE && this.los(c.x, c.y + 0, P.x, P.y);
        if (c.sees) {
          c.lastX = P.x;
          c.lastY = P.y;
          c.seeT = 0;
          if (c.state !== ST_COMBAT) {
            c.state = ST_COMBAT;
            c.alert = 1;
            c.fire = Math.max(c.fire, 0.2 + this.rnd() * 0.35);
          }
        }
      }
      if (this.dead) c.sees = false;
      const sp = C_SPEED[c.type];
      let wantYaw = c.yaw;

      if (c.state === ST_COMBAT) {
        if (c.sees) {
          wantYaw = Math.atan2(dx, dy);
          const ux = dx / (dist || 1), uy = dy / (dist || 1);
          let mvx = 0, mvy = 0;
          if (dist > 8 * TILE || !this.onScreen(c.x, c.y)) { mvx = ux; mvy = uy; }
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
      c.fire -= dt;
      if (c.tele > 0) {
        c.tele -= dt;
        if (!c.sees || c.state !== ST_COMBAT) {
          c.tele = 0;
          c.fire = 0.4;
        } else {
          this.muzzle(c);
          if ((Math.floor(this.t * 30) & 1) === 0) this.particles.spawn(this.fx.x, this.fx.y, GUN_Z, 0, 0, 0, 0.06, 1.6 + (C_TELE[c.type] - c.tele) * 3, FX_RED, 0, 0);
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
      } else if (c.state === ST_COMBAT && c.sees && c.fire <= 0 && dist <= FIRE && this.onScreen(c.x, c.y)) c.tele = C_TELE[c.type];

      c.yaw = dampAngle(c.yaw, wantYaw, 12, dt);
      if (c.moving) c.walk += (dt * sp) / STRIDE;
      c.inst.model = c.moving ? c.set.walk[walkFrame(c.walk)] : c.set.walk[0];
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

    // Bodies keep apart from each other and from the pilot.
    const n = this.crew.length;
    for (let i = 0; i < n; i++) {
      const a = this.crew[i];
      if (a.state === ST_DEAD) continue;
      for (let j = i + 1; j < n; j++) {
        const b = this.crew[j];
        if (b.state === ST_DEAD) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
        if (d2 > 4.2 * 4.2 || d2 < 1e-6) continue;
        const dd = Math.sqrt(d2), push = (4.2 - dd) * 0.5;
        a.x -= (dx / dd) * push; a.y -= (dy / dd) * push;
        b.x += (dx / dd) * push; b.y += (dy / dd) * push;
        this.resolve(a, R_BODY);
        this.resolve(b, R_BODY);
      }
      if (!this.dead) {
        const dx = a.x - this.px, dy = a.y - this.py, d2 = dx * dx + dy * dy;
        if (d2 < 4.4 * 4.4 && d2 > 1e-6) {
          const dd = Math.sqrt(d2);
          a.x += (dx / dd) * (4.4 - dd);
          a.y += (dy / dd) * (4.4 - dd);
          this.resolve(a, R_BODY);
        }
      }
      this.place(a);
    }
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
    this.muzzle(c);
    const sx = this.fx.x, sy = this.fx.y;
    let ax = this.px, ay = this.py;
    if (c.type === 2) {
      // Officers lead a moving target a little.
      const lead = Math.hypot(ax - sx, ay - sy) / 120;
      ax += this.lastMx * (this.pmoving ? SPEED : 0) * lead * 0.6;
      ay += this.lastMy * (this.pmoving ? SPEED : 0) * lead * 0.6;
    }
    const a = Math.atan2(ax - sx, ay - sy) + (this.rnd() + this.rnd() - 1) * C_SPREAD[c.type];
    const dmg = C_DMG[c.type] + Math.floor(this.rnd() * (c.type === 2 ? 3 : 4));
    this.spawnBolt(sx, sy, Math.sin(a), Math.cos(a), c.type === 2 ? 125 : 110, 1, dmg);
    sfx('bGunEnemy');
    for (let k = 0; k < 4; k++) this.particles.spawn(sx, sy, GUN_Z, Math.sin(a) * 25 + (this.rnd() - 0.5) * 25, Math.cos(a) * 25 + (this.rnd() - 0.5) * 25, this.rnd() * 10, 0.12, 1.6, FX_RED, 0, 4);
  }

  private spawnBolt(x: number, y: number, dx: number, dy: number, speed: number, owner: number, dmg: number): void {
    for (let i = 0; i < BOLTS; i++) {
      if (this.blife[i] > 0) continue;
      this.bx[i] = x;
      this.by[i] = y;
      this.bvx[i] = dx * speed;
      this.bvy[i] = dy * speed;
      this.blife[i] = 1.2;
      this.bown[i] = owner;
      this.bdmg[i] = dmg;
      if (this.shotStop(this.tileAt(x, y))) this.impact(i, x, y);
      return;
    }
  }

  private updateBolts(dt: number): void {
    for (let i = 0; i < BOLTS; i++) {
      if (this.blife[i] <= 0) continue;
      this.blife[i] -= dt;
      const vx = this.bvx[i], vy = this.bvy[i];
      const n = Math.max(1, Math.ceil((Math.hypot(vx, vy) * dt) / 1.5));
      const sx = (vx * dt) / n, sy = (vy * dt) / n;
      for (let k = 0; k < n && this.blife[i] > 0; k++) {
        const x = (this.bx[i] += sx), y = (this.by[i] += sy);
        if (this.shotStop(this.tileAt(x, y))) {
          this.impact(i, x, y);
          break;
        }
        if (this.bown[i] === 0) {
          for (const c of this.crew) {
            if (c.state === ST_DEAD || c.state === ST_SURRENDER) continue;
            const ex = c.x - x, ey = c.y - y;
            if (ex * ex + ey * ey < 2.7 * 2.7) {
              this.hitCrew(c, this.bdmg[i]);
              this.blife[i] = 0;
              this.sparks(x, y, GUN_Z, 5, FX_GOLD);
              break;
            }
          }
        } else if (!this.dead) {
          const ex = this.px - x, ey = this.py - y;
          if (ex * ex + ey * ey < 2.4 * 2.4) {
            this.hitPlayer(this.bdmg[i]);
            this.blife[i] = 0;
            this.sparks(x, y, GUN_Z, 5, FX_RED);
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
    if (t >= 0 && this.bown[i] === 0 && this.deck.machAt[t] >= 0) this.hitMachine(this.deck.machAt[t], this.bdmg[i]);
  }

  private sparks(x: number, y: number, z: number, n: number, rmp: Uint32Array): void {
    for (let k = 0; k < n; k++) {
      const a = this.rnd() * TAU, s = 15 + this.rnd() * 35;
      this.particles.spawn(x, y, z, Math.cos(a) * s, Math.sin(a) * s, 10 + this.rnd() * 25, 0.25 + this.rnd() * 0.25, 1.1, rmp, 90, 2);
    }
  }

  private hitCrew(c: Crew, dmg: number): void {
    c.hp -= dmg;
    c.inst.flash = 1;
    c.hitT = 0;
    if (c.hp <= 0) {
      c.state = ST_DEAD;
      c.inst.model = c.set.dead;
      c.inst.yaw = this.fallYaw(c.yaw);
      c.inst.flash = 0;
      this.result.kills++;
      sfx('bKill');
      this.sparks(c.x, c.y, FLOOR_Z + 6, 10, FX_SPARK);
      for (let k = 0; k < 6; k++) this.particles.spawn(c.x, c.y, FLOOR_Z + 4, (this.rnd() - 0.5) * 8, (this.rnd() - 0.5) * 8, 6 + this.rnd() * 6, 0.9, 1.6, FX_SMOKE, 0, 1);
      // What he carried spills from the body: some credits, now and then a medkit.
      if (this.rnd() < [0.6, 0.7, 0.9][c.type]) this.spillCredits(Math.round((10 + this.rnd() * [20, 35, 60][c.type]) / 5) * 5, c.x, c.y, this.rnd() * TAU, 2, 10);
      if (this.rnd() < [0.15, 0.4, 0.25][c.type]) this.addPickup(PK_MEDKIT, MEDKIT_HP, c.x, c.y, this.rnd() * TAU, 9);
      return;
    }
    if (c.state !== ST_COMBAT) {
      c.state = ST_COMBAT;
      c.alert = 1;
      c.fire = Math.max(c.fire, 0.15);
    }
    c.lastX = this.px;
    c.lastY = this.py;
    c.seeT = 0;
  }

  /** Bodies fall across the view, not along it: lying head-up-screen, one would read as standing. */
  private fallYaw(yaw: number): number {
    return (Math.sin(yaw) >= 0 ? -Math.PI / 2 : Math.PI / 2) + (this.rnd() - 0.5) * 0.7;
  }

  private hitPlayer(dmg: number): void {
    if (this.dead) return;
    this.suitT = 0;
    const absorbed = Math.min(this.suit, dmg);
    this.suit -= absorbed;
    this.hp -= dmg - absorbed;
    sfx('bHurt');
    this.hitFlash = 1;
    this.shake = Math.max(this.shake, 0.25);
    this.player.flash = 0.8;
    if (this.hp <= 0) this.kill(false);
  }

  private hitMachine(sys: number, dmg: number): void {
    const m = this.machines.find((q) => q.sys === sys);
    if (!m || m.wrecked) return;
    m.hp -= dmg;
    m.hitT = 0;
    for (const inst of m.insts) inst.flash = 0.7;
    if (m.hp > 0) return;
    m.wrecked = true;
    sfx('bBreak');
    m.hp = 0;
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
    this.shake = Math.max(this.shake, 0.7);
    this.result.destroyed.push(SYS[sys]);
    this.big(SYS_MSG[sys], sys === K_REACTOR ? ALERT : GREEN);
    if (this.alarmT <= 0) sfx('bAlarm');
    this.alert(m.x, m.y, NOISE, true);
    if (sys === K_REACTOR) {
      this.result.overload = true;
      this.overTotal = this.overT = [30, 30, 40, 40, 50, 50][this.deck.ci];
      this.alarmT = 1e9;
    }
  }

  private kill(reactor: boolean): void {
    if (this.dead) return;
    this.dead = true;
    this.deathT = 0;
    this.blast = reactor;
    this.hack = null;
    this.logOpen = false;
    this.hp = 0;
    this.player.model = this.playerSet.dead;
    this.player.yaw = this.fallYaw(this.pyaw);
    if (reactor) {
      this.shake = 1.5;
      for (let n = 0; n < 160; n++) {
        const a = this.rnd() * TAU, s = 20 + this.rnd() * 90;
        this.particles.spawn(this.px + Math.cos(a) * 20, this.py + Math.sin(a) * 20, FLOOR_Z + 4, Math.cos(a) * s, Math.sin(a) * s, this.rnd() * 30, 0.6 + this.rnd(), 2.4 + this.rnd() * 2, FX_FIRE, 0, 0.8);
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

  private say(text: string, color: number): void {
    this.feed.push({ text, color, t: 3.2 });
    if (this.feed.length > 4) this.feed.shift();
  }

  private big(text: string, color: number): void {
    this.banner = { text, color, t: 3.5 };
    this.say(text, color);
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
    const halfW = W / (2 * zoom), halfH = H / (2 * zoom * Math.sin(PITCH));
    const dw = this.deck.W * TILE, dh = this.deck.H * TILE, mg = 0;
    const tx = dw + 2 * mg <= 2 * halfW ? dw / 2 : clamp(this.camX, halfW - mg, dw + mg - halfW);
    const ty = dh + 2 * mg <= 2 * halfH ? dh / 2 : clamp(this.camY, halfH - mg, dh + mg - halfH);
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
    if (stacks.visible(this.consoleInst)) stacks.draw(this.consoleInst);
    for (const l of this.lockers) if (stacks.visible(l.inst)) stacks.draw(l.inst);
    for (const l of this.pods) if (stacks.visible(l.inst)) stacks.draw(l.inst);
    for (const inst of this.wreckage) if (stacks.visible(inst)) stacks.draw(inst);
    for (const pk of this.pickups) if (!pk.taken && stacks.visible(pk.inst)) stacks.draw(pk.inst);
    for (const c of this.crew) {
      if (!stacks.visible(c.inst)) continue;
      if (c.state !== ST_DEAD) this.drawShadow(stacks, c.x, c.y);
      stacks.draw(c.inst);
    }
    if (!this.dead) {
      this.pilotRing.x = this.px;
      this.pilotRing.y = this.py;
      stacks.draw(this.pilotRing);
    }
    stacks.draw(this.player);
    this.drawSpace(fb);
    outlinePass(fb, cam);
    if (this.derelict) this.lampMask(fb, time);
    this.drawGlows(fb, time);
    if (this.derelict) {
      // Dead ship: the few lights that still burn sit on top of the darkness.
      for (const l of this.emLamps) if (this.lampOn(l.phase, time) && stacks.visible(l.inst)) stacks.draw(l.inst);
      if (this.item && !this.item.taken) {
        this.item.inst.z = FLOOR_Z + 0.5 + Math.sin(time * 3) * 0.4;
        stacks.draw(this.item.inst);
      }
    }
    stacks.camera = saved;
    stacks.setSun(sx, sy, sz);
    stacks.light = light;

    this.particles.draw(fb, cam);
    for (let i = 0; i < BOLTS; i++) {
      if (this.blife[i] <= 0) continue;
      const vx = this.bvx[i], vy = this.bvy[i], k = 7 / (Math.hypot(vx, vy) || 1);
      const pl = this.bown[i] === 0;
      drawBeam(fb, cam, this.bx[i] - vx * k, this.by[i] - vy * k, GUN_Z, this.bx[i], this.by[i], GUN_Z, pl ? hex(0xfff6d0) : hex(0xffe0d8), pl ? hex(0xffb040) : hex(0xff3030), true);
    }

    if (this.result.overload && !this.dead) this.tint(fb, 0.5 + 0.5 * Math.sin(time * 7));
    this.drawWorldHud(fb, time);
    this.drawHud(fb, time);
  }

  /** Whether a flickering emergency lamp is lit this frame. */
  private lampOn(phase: number, time: number): boolean {
    const n = Math.floor(time * 12 + phase);
    return ((Math.imul(n, 2654435761) >>> 0) % 10) > 1 && Math.sin(time * 0.9 + phase) > -0.55;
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
    dk.fill(62);
    const L = this.lights;
    L.length = 0;
    const flick = 0.92 + 0.08 * Math.sin(time * 23) * Math.sin(time * 7.3);
    if (!this.dead) this.addLight(this.px, this.py, 2.6 * TILE, 7 * TILE, flick);
    for (const l of this.emLamps) if (this.lampOn(l.phase, time)) this.addLight(l.inst.x, l.inst.y, 0, 2.4 * TILE, 0.5);
    const f = this.fires;
    for (let i = 0; i < f.length; i += 3) this.addLight(f[i], f[i + 1], 0, 2 * TILE, 0.42 + 0.08 * Math.sin(time * 9 + i));
    const d = this.deck;
    this.addLight(((d.hatch % d.W) + 0.5) * TILE, (((d.hatch / d.W) | 0) + 0.5) * TILE, 0, 2.5 * TILE, 0.55);
    if (this.item && !this.item.taken) this.addLight(this.item.x, this.item.y, 0, 2 * TILE, 0.55 + 0.15 * Math.sin(time * 4));
    const iS = 1 / Math.sin(PITCH);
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
      const W = fb.width, H = fb.height, R = rad * this.cam.zoom, iS = 1 / Math.sin(PITCH);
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
    if (this.consoleInst.model !== this.consoleModels[2]) glow(this.consoleInst.x, this.consoleInst.y - 2, 2.4 * T, this.captured ? 0xffd86a : STYLES[this.race].glow, 0.8);
    if (!this.derelict)
      for (const dr of this.doors) {
        const lc = dr.locked ? 0xff3030 : 0x40ff70;
        const ox = dr.spot.axis === 0 ? 4 : 0, oy = dr.spot.axis === 0 ? 0 : 4;
        glow(dr.x - ox, dr.y - oy, 1.1 * T, lc, 0.45);
        glow(dr.x + ox, dr.y + oy, 1.1 * T, lc, 0.45);
      }
    else {
      for (const l of this.emLamps) if (this.lampOn(l.phase, time)) glow(l.inst.x, l.inst.y, 1.8 * T, 0xff4020, 0.7);
      if (this.item && !this.item.taken) glow(this.item.x, this.item.y, 1.8 * T, 0x8ff8ff, 0.8 + 0.3 * Math.sin(time * 4));
    }
    const f = this.fires;
    for (let i = 0; i < f.length; i += 3) glow(f[i], f[i + 1], 1.5 * T, 0xff7a20, 0.6 + 0.25 * Math.sin(time * 11 + i));
    // Pickups throw a little light of their own: gold for credits, red for a medkit's cross.
    for (const p of this.pickups) if (!p.taken) glow(p.x, p.y, (p.kind === PK_MEDKIT ? 1.1 : 1) * T, p.kind === PK_MEDKIT ? 0xff4058 : 0xffc040, 0.6 + 0.2 * Math.sin(time * 4 + p.phase));
  }

  private drawShadow(stacks: StackRenderer, x: number, y: number): void {
    this.shadow.x = x;
    this.shadow.y = y;
    stacks.draw(this.shadow);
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

  /** Pulsing red alarm light over the whole frame. */
  private tint(fb: FrameBuffer, p: number): void {
    const c = fb.color, k = 0.12 + 0.2 * p;
    for (let i = 0; i < c.length; i++) {
      const v = c[i];
      const r = v & 255, g = (v >> 8) & 255, b = (v >> 16) & 255;
      c[i] = (0xff000000 | ((b * (1 - k)) << 16) | ((g * (1 - k)) << 8) | Math.min(255, r + (255 - r) * k * 0.5)) >>> 0;
    }
  }

  /** Machine health bars and crew alert marks, pinned to the world. */
  private drawWorldHud(fb: FrameBuffer, time: number): void {
    const pp = this.pp;
    // Pickups glint now and then so they catch the eye on a busy deck.
    const spark = WHITE, arm = hex(0xffe9a0);
    for (const p of this.pickups) {
      const ph = (time * 0.75 + p.phase / TAU) % 1.6;
      if (ph > 0.32 || !projectPoint(this.cam, p.x, p.y, FLOOR_Z + p.h + 3, pp)) continue;
      const k = 1 - Math.abs(ph - 0.16) / 0.16, x = Math.round(pp.sx + 1), y = Math.round(pp.sy - 1), r = k > 0.55 ? 2 : 1;
      fillRect(fb, x - r, y, 2 * r + 1, 1, p.kind === PK_MEDKIT ? hex(0xffc0c8) : arm);
      fillRect(fb, x, y - r, 1, 2 * r + 1, p.kind === PK_MEDKIT ? hex(0xffc0c8) : arm);
      fillRect(fb, x, y, 1, 1, spark);
    }
    // What was just picked up, rising and fading.
    for (const f of this.floaters) {
      if (!projectPoint(this.cam, f.x, f.y, FLOOR_Z + 7 + f.t * 10, pp)) continue;
      const w = textWidth(f.text), c = f.t > 1 ? mix(f.color, INK, Math.min(1, (f.t - 1) / 0.4) * 0.8) : f.color;
      drawText(fb, f.text, Math.round(pp.sx - w / 2), Math.round(pp.sy - 3), c, INK);
    }
    for (const m of this.machines) {
      if (m.wrecked || m.hitT > 2.5) continue;
      if (!projectPoint(this.cam, m.x, m.y, m.top + 2, pp)) continue;
      const w = 24, x = Math.round(pp.sx - w / 2), y = Math.round(pp.sy - 6);
      fillRect(fb, x - 1, y - 1, w + 2, 4, INK);
      fillRect(fb, x, y, Math.round((w * m.hp) / SYS_HP[m.sys]), 2, hex(ACCENT[m.sys]));
    }
    for (const c of this.crew) {
      if (c.state === ST_DEAD || c.state === ST_SURRENDER) continue;
      if (!projectPoint(this.cam, c.x, c.y, FLOOR_Z + 15, pp)) continue;
      if (c.alert > 0) drawText(fb, '!', Math.round(pp.sx - 1), Math.round(pp.sy - 6), ALERT, INK);
      else if (c.hitT < 2 && c.hp < C_HP[c.type]) {
        const w = 10, x = Math.round(pp.sx - w / 2), y = Math.round(pp.sy - 2);
        fillRect(fb, x - 1, y - 1, w + 2, 3, INK);
        fillRect(fb, x, y, Math.max(1, Math.round((w * c.hp) / C_HP[c.type])), 1, ALERT);
      }
    }
  }

  private drawHud(fb: FrameBuffer, time: number): void {
    const W = fb.width, H = fb.height;
    const blink = (time * 2.5) % 1 < 0.6;

    // Hit flash: red screen edges.
    if (this.hitFlash > 0 && !this.dead) {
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
    const label = `${this.derelict ? 'DERELICT' : 'BOARDING'}: ${this.setup.label}`;
    const itemLine = this.item ? `${this.itemName()}: ${this.item.taken ? 'RECOVERED' : 'ABOARD'}` : '';
    shadeRect(fb, 0, 0, Math.max(106, textWidth(label) + 9, textWidth(itemLine) + 9), this.derelict ? (this.item ? 62 : 55) : 75, INK);
    drawText(fb, label, 4, 4, GOLD, INK);
    const bar = (y: number, name: string, v: number, max: number, col: number) => {
      drawText(fb, name, 4, y, DIM, INK);
      fillRect(fb, 22, y, 52, 5, INK);
      fillRect(fb, 23, y + 1, Math.round((50 * clamp(v, 0, max)) / max), 3, col);
      drawText(fb, `${Math.ceil(clamp(v, 0, max))}`, 78, y, WHITE, INK);
    };
    bar(12, 'HP', this.hp, 100, this.hp < 30 ? (blink ? ALERT : hex(0x802020)) : hex(0x5ae07a));
    bar(19, 'SUIT', this.suit, 60, CYAN);
    if (this.stamina < 1) fillRect(fb, 23, 25, Math.round(50 * this.stamina), 1, hex(0xd8d8a0));
    let y = 29;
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
      drawText(fb, `LOOT ${this.result.loot} CR${this.result.kills ? `  KILLS ${this.result.kills}` : ''}`, 4, y + 1, DIM, INK);
    }
    for (let s = 0; s < 5 && !this.derelict; s++) {
      let state = 'ONLINE', col = ORANGE;
      if (s === K_BRIDGE) {
        if (this.captured) { state = 'CAPTURED'; col = GOLD; }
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
    if (!this.derelict) drawText(fb, `KILLS ${this.result.kills}  LOOT ${this.result.loot} CR`, 4, y + 1, DIM, INK);

    this.drawMinimap(fb, blink);

    // Reactor countdown.
    if (this.result.overload && !this.dead) {
      const s = Math.max(0, Math.ceil(this.overT));
      const txt = `REACTOR CRITICAL ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      const sc = W >= 360 ? 2 : 1;
      if (blink || this.overT < 10) drawTextScaled(fb, txt, Math.round((W - textWidth(txt) * sc) / 2), 16, blink ? ALERT : WHITE, sc, INK);
    } else if (this.alarmT > 0 && blink) {
      drawText(fb, 'ALARM', Math.round((W - textWidth('ALARM')) / 2), 16, ALERT, INK);
    }

    // Banner and message feed.
    if (this.banner.t > 0) {
      const tw = textWidth(this.banner.text);
      const x = Math.max(2, Math.round((W - tw) / 2)), by = Math.round(H * 0.24);
      shadeRect(fb, x - 4, by - 3, tw + 8, 11, INK);
      drawText(fb, this.banner.text, x, by, this.banner.t < 0.6 ? mix(this.banner.color, INK, 0.5) : this.banner.color, INK);
    }
    for (let i = 0; i < this.feed.length; i++) {
      const l = this.feed[this.feed.length - 1 - i];
      drawText(fb, l.text, 4, H - 10 - i * 7, l.t < 0.6 ? mix(l.color, INK, 0.55) : l.color, INK);
    }

    // Context prompt.
    if (this.prompt && !this.hack && !this.logOpen && !this.dead) {
      const tw = textWidth(this.prompt), x = Math.round((W - tw) / 2), py = H - 40;
      shadeRect(fb, x - 4, py - 3, tw + 8, 11, INK);
      drawText(fb, this.prompt, x, py, this.prompt.startsWith('E') ? WHITE : ORANGE, INK);
    }

    if (this.hack) this.drawHack(fb, time);
    if (this.logOpen) this.drawLog(fb, time);

    // Title card.
    if (this.titleT < 3.2 && !this.dead) {
      const t1 = `BOARDING ${this.derelict ? 'DERELICT ' : ''}${this.setup.label}`, t2 = 'WASD MOVE  MOUSE AIM  LMB FIRE  E USE';
      const sc = textWidth(t1) * 2 <= W - 8 ? 2 : 1;
      const by = Math.round(H * 0.32);
      shadeRect(fb, 0, by - 6, W, 30, INK);
      fillRect(fb, 0, by - 7, W, 1, GOLD);
      fillRect(fb, 0, by + 24, W, 1, GOLD);
      drawTextScaled(fb, t1, Math.round((W - textWidth(t1) * sc) / 2), by, GOLD, sc, INK);
      drawText(fb, t2, Math.round((W - textWidth(t2)) / 2), by + 14, WHITE, INK);
    }

    // Death beat.
    if (this.dead) {
      const k = clamp(this.deathT / 1.2, 0, 1);
      const c = fb.color;
      const flash = this.blast ? clamp(1 - this.deathT * 1.5, 0, 1) : 0;
      for (let i = 0; i < c.length; i++) {
        const v = c[i];
        let r = v & 255, g = (v >> 8) & 255, b = (v >> 16) & 255;
        r = r * (1 - k * 0.6) + 70 * k * 0.6;
        g = g * (1 - k * 0.85);
        b = b * (1 - k * 0.85);
        if (flash > 0) { r += (255 - r) * flash; g += (230 - g) * flash; b += (200 - b) * flash; }
        c[i] = (0xff000000 | ((b | 0) << 16) | ((g | 0) << 8) | (r | 0)) >>> 0;
      }
      if (this.deathT > 0.5) {
        const t = `YOU DIED ABOARD ${this.setup.label}`;
        const sc = textWidth(t) * 2 <= W - 8 ? 2 : 1;
        drawTextScaled(fb, t, Math.round((W - textWidth(t) * sc) / 2), Math.round(H / 2 - 5), ALERT, sc, INK);
      }
    }

    // Crosshair.
    if (this.pointerIn && !this.dead) {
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
    // System room markers once seen.
    for (let sIdx = 0; sIdx < 5; sIdx++) {
      const r = d.systemRoom[sIdx];
      if (!this.seen[r]) continue;
      const rm = d.rooms[r];
      const mx = x0 + Math.floor(rm.cx * s) - 1, my = y0 + Math.floor((d.H - rm.cy) * s) - 1;
      fillRect(fb, mx, my, 2, 2, hex(ACCENT[sIdx]));
    }
    // Hostiles in sight, and the pilot.
    for (const c of this.crew) {
      if (c.state !== ST_COMBAT || !c.sees) continue;
      fillRect(fb, x0 + Math.floor((c.x / TILE) * s), y0 + Math.floor((d.H - c.y / TILE) * s), 1, 1, cRed);
    }
    if (blink || this.dead) fillRect(fb, x0 + Math.floor((this.px / TILE) * s) - (s >= 1.5 ? 1 : 0), y0 + Math.floor((d.H - this.py / TILE) * s) - (s >= 1.5 ? 1 : 0), s >= 1.5 ? 2 : 1, s >= 1.5 ? 2 : 1, WHITE);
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
    const hint = 'E / ESC CLOSE';
    drawText(fb, hint, px + pw - 6 - textWidth(hint), py + ph - 8, DIM, INK);
  }

  /** The hack panel: arrow row, timer bar, four clickable pads. */
  private drawHack(fb: FrameBuffer, time: number): void {
    const h = this.hack!;
    const W = fb.width, H = fb.height;
    const n = h.seq.length, cell = 13;
    const pw = Math.max(150, n * cell + 20), ph = 84;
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
    // Pads in a cross: up, right, down, left.
    const S = 13, cx = Math.round(px + pw / 2), top = ry + 22;
    const pos = [[cx - 6, top], [cx + 8, top + 14], [cx - 6, top + 14], [cx - 20, top + 14]];
    this.padS = S;
    for (let k = 0; k < 4; k++) {
      const [x, y] = pos[k];
      this.pads[k * 2] = x;
      this.pads[k * 2 + 1] = y;
      const hot = this.pointerIn && this.mx >= x && this.mx < x + S && this.my >= y && this.my < y + S;
      fillRect(fb, x, y, S, S, hot ? hex(0x2c3a5a) : hex(0x1c2236));
      drawArrow(fb, x + 3, y + 3, k, hot ? WHITE : DIM);
    }
    const hint = 'ARROWS/WASD OR CLICK  ESC CANCEL';
    drawText(fb, hint, Math.round(px + (pw - textWidth(hint)) / 2), py + ph - 8, DIM, INK);
  }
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
