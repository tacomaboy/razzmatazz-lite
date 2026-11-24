/**
 * The bugs of LUMEN SHARD (docs/planet-plan.md, section 2 and phase 2): giant flying alien fauna, fought
 * from the cockpit over a planet's surface.
 *
 * A bug is an ordinary Ship with `fauna` set and the role ROLE_FAUNA, so bolts, damage, locks, missiles,
 * health bars, the kill and the network's ship records all work on it as they do on any hull. What makes
 * it a bug lives here: the BUGS table of numbers, its brain (thinkBug: World.think hands a bug over to it
 * and does nothing else), the skitters' boids, the bite, the spitter's acid and the corrosion it leaves,
 * the lancer's dive, the broodmother's three phases and her gland sacs, the wing beats, what is left when
 * one dies, its bounty and XENO RESIN, and the spawner that keeps the sky over the hive alive.
 *
 * A bug is nobody's: it never talks on comms, is never boarded or taken, never surrenders, never flees
 * (but for the broodmother sinking into the cloud between her phases) and moves nobody's standing. The
 * World's guards for that are each marked "(A bug ...)" where they stand.
 */
import { G_RESIN } from './economy';
import { C_CRUISER, C_FIGHTER, C_SHUTTLE, C_TRANSPORT, CLASSES } from './races';
import { mountPoints } from './weapons';
import { voxelModel, voxelSize } from './shipModels';
import { StackCanvas, StackModel, makeInstance, type StackInstance } from '../render/stack';
import { hex } from '../render/color';
import { TAU, clamp, wrapAngle } from '../core/math';
import { sfx, type SfxName, type SfxOpts } from '../audio/sound';
import type { Bolt, Pilot, Ship, World } from './world';

/** Fauna: hostile to everything with a hull, and to nothing of its own kind. */
export const ROLE_FAUNA = 5;
export const K_SKITTER = 0, K_SPITTER = 1, K_LANCER = 2, K_BROOD = 3;
export type BugKind = 'skitter' | 'spitter' | 'lancer' | 'brood';
export const BUG_KINDS: BugKind[] = ['skitter', 'spitter', 'lancer', 'brood'];
/** A bolt's kind (Bolt.k) for an acid glob. */
export const K_ACID = 7;

/** Wing poses, one model each (tools/models/bugs: three per bug, and the lancer's folded dive). */
export const POSE_UP = 0, POSE_MID = 1, POSE_DOWN = 2, POSE_FOLD = 3;
export const POSES = ['up', 'mid', 'down', 'fold'];
/** One beat of the wings: up, mid, down, mid. */
const BEAT = [POSE_UP, POSE_MID, POSE_DOWN, POSE_MID];

export interface BugDef {
  key: BugKind;
  name: string;
  /** Length in world units, and model length in texels (tools/voxelize.mjs BUG_LENGTH). */
  length: number;
  texels: number;
  /** The hull class it stands in for: its place on the size ladder (capital or not). */
  cls: number;
  /** Hull at a difficulty term of 1 (there are no shields on chitin). */
  hp: number;
  /** Top speed, how quickly it changes its velocity (1/s: insects turn on their wingtips), and turn rate (rad/s). */
  speed: number;
  agility: number;
  turn: number;
  /** A skitter's bite, a lancer's dive, the broodmother's charge: damage. */
  hit: number;
  /** Share of that hit that goes straight through shields. */
  pen: number;
  /** An acid glob's direct damage, splash radius and the corrosion it leaves (hull per second, for CORRODE_T). */
  acid: number;
  splash: number;
  corrode: number;
  /** Seconds between bites, globs (each of the broodmother's sacs) or dives. */
  reload: number;
  /** Credits for the kill (split among the party there), and XENO RESIN: odds of a drop and units in it. */
  bounty: number;
  resin: [number, number];
  /** Wing beats a second. */
  flap: number;
}

/**
 * The bugs (section 2.2). Numbers are for a difficulty term of 1; bugsScale lifts them with the
 * difficulty, the sector's threat and the party. The pilots' side's damage dealt and taken is scaled
 * as it is against any NPC (World.damage and difficulty.ts `dmg` / `taken`), so it is not scaled here.
 */
export const BUGS: BugDef[] = [
  { key: 'skitter', name: 'SKITTER', length: 14, texels: 16, cls: C_FIGHTER, hp: 30, speed: 175, agility: 3.2, turn: 6, hit: 5, pen: 0.3,
    acid: 0, splash: 0, corrode: 0, reload: 0.6, bounty: 15, resin: [0.06, 1], flap: 9 },
  { key: 'spitter', name: 'SPITTER', length: 27, texels: 30, cls: C_SHUTTLE, hp: 95, speed: 125, agility: 2.2, turn: 3.4, hit: 0, pen: 0,
    acid: 11, splash: 42, corrode: 3, reload: 2.4, bounty: 60, resin: [0.3, 1], flap: 5 },
  { key: 'lancer', name: 'LANCER', length: 36, texels: 40, cls: C_TRANSPORT, hp: 130, speed: 150, agility: 1.8, turn: 2.6, hit: 46, pen: 0.5,
    acid: 0, splash: 0, corrode: 0, reload: 6.5, bounty: 90, resin: [0.45, 2], flap: 3 },
  { key: 'brood', name: 'BROODMOTHER', length: 160, texels: 140, cls: C_CRUISER, hp: 2200, speed: 70, agility: 0.7, turn: 0.7, hit: 70, pen: 0.5,
    acid: 14, splash: 56, corrode: 5, reload: 2.8, bounty: 1500, resin: [1, 6], flap: 1.6 },
];

/** How long a lancer's dive takes to come down through the flight plane, and how fast it goes. */
const DIVE_DROP = 0.28, DIVE_SPEED = 480;
/** Seconds a splash of acid keeps eating a hull, whatever its shields. */
export const CORRODE_T = 4;
/** At most this many skitters alive at once (also the network's and a phone's budget). */
export const SKITTER_CAP = 24;
/** A lancer circles this high above the flight plane (drawn small and see-through below the high cloud). */
export const LANCER_Z = 140;
/** How deep the broodmother sinks into the low cloud between phases. */
const SINK_Z = -260;
/** The broodmother's phases begin at these shares of her hull. */
export const BROOD_PHASES = [1, 2 / 3, 1 / 3];

/** Per difficulty (difficulty.ts: EASY, NORMAL, HARD, ACE): hull, how many, how well they lead a shot, how quickly they reload. */
export const BUG_DIFF = [
  { hp: 0.8, count: 0.75, aim: 0.4, pace: 1.3 },
  { hp: 1, count: 1, aim: 0.75, pace: 1 },
  { hp: 1.12, count: 1.15, aim: 0.95, pace: 0.88 },
  { hp: 1.25, count: 1.3, aim: 1, pace: 0.78 },
];

export interface BugScale { hp: number; count: number; aim: number; pace: number }

/**
 * How hard the bugs are (section 2.4): the difficulty's numbers, times `0.8 + 0.25 * threat`, and for a
 * party more of them and a little tougher (as BoardingSetup.party does for crews), never more than 1.5x
 * hull per bug.
 */
export function bugsScale(level: number, threat: number, party: number): BugScale {
  const d = BUG_DIFF[level] ?? BUG_DIFF[1], term = 0.8 + 0.25 * threat, p = Math.max(1, party);
  return {
    hp: Math.min(1.5, d.hp * term * (1 + 0.12 * (p - 1))),
    count: d.count * (0.6 + 0.4 * term) * (1 + 0.4 * (p - 1)),
    aim: d.aim,
    pace: d.pace,
  };
}

// Brain states.
const M_SWARM = 0, M_RUN = 1, M_LOOP = 2, M_HOLD = 3, M_CIRCLE = 4, M_MARK = 5, M_FLARE = 6, M_DIVE = 7, M_CLIMB = 8, M_FIGHT = 9, M_SINK = 10, M_RISE = 11, M_CHARGE = 12;
/** The brain states by name (tools/bugs/test.ts reads them). */
export const BUG_MODE = { swarm: M_SWARM, run: M_RUN, loop: M_LOOP, hold: M_HOLD, circle: M_CIRCLE, mark: M_MARK, flare: M_FLARE, dive: M_DIVE, climb: M_CLIMB, fight: M_FIGHT, sink: M_SINK, rise: M_RISE, charge: M_CHARGE };

/** A broodmother's gland sac: her weak point, on her back, swelling before it spits. */
export interface Sac { lx: number; ly: number; lz: number; hp: number; hpMax: number; cd: number; inst: StackInstance; alive: boolean }

/** A pack of skitters: the centre they flock round, drifting toward the nearest pilot, and home. */
export interface Swarm { x: number; y: number; vx: number; vy: number; hx: number; hy: number; target: Ship | null; look: number; members: Ship[]; guard: boolean }

export interface BugState {
  kind: number;
  def: BugDef;
  /** Wing beat (0..1) and the pose drawn now. */
  flap: number;
  pose: number;
  mode: number;
  /** Seconds in this mode, until it can bite, spit or dive again, and until it next looks for prey. */
  t: number;
  cd: number;
  look: number;
  swarm: Swarm | null;
  /** Home: where it hangs about with nothing to chase. */
  hx: number;
  hy: number;
  /** The dive's line: where it aims to come through the flight plane, and which way. */
  ax: number;
  ay: number;
  dx: number;
  dy: number;
  /** Hulls the current dive or charge has hit (each once). */
  struck: Ship[];
  /** The broodmother: phase 0..2, seconds stunned, until her next skitter wave and her next charge; her sacs. */
  phase: number;
  stun: number;
  wave: number;
  charge: number;
  sacs: Sac[];
  /** What a guest is told (bugWord), and on a guest what it was told. */
  word: number;
}

export function bugModelId(kind: number, pose: number): string {
  return `bug_${BUG_KINDS[kind]}_${POSES[pose]}`;
}

/** Every bug model the game loads at boot (main.ts). */
export const BUG_MODEL_IDS: string[] = [
  ...BUG_KINDS.flatMap((_, i) => (i === K_LANCER ? POSES : POSES.slice(0, 3)).map((_p, j) => bugModelId(i, j))),
  'bug_sac',
];

// ---- stand-in models (until the Blender ones are voxelized: section 2.3's fallback) ---------------------

const standIns = new Map<string, StackModel>();

/** A code-painted bug: segmented body, eyes, wings at the pose's angle. Same size as the real one. */
function standIn(kind: number, pose: number): StackModel {
  const id = bugModelId(kind, pose);
  let m = standIns.get(id);
  if (m) return m;
  const L = BUGS[kind].texels, W = Math.round(L * (kind === K_BROOD ? 0.8 : 1.1)), H = Math.max(6, Math.round(L * 0.4));
  const c = new StackCanvas(W, L, H);
  const SHELL = 0, LIGHT = 1, DARK = 2, EYE = 3, SAC = 4, WING = 5;
  const cx = (W - 1) / 2, cz = H * 0.45;
  // Head, thorax, abdomen: three ellipsoids nose (+y) to tail.
  const segs = [[0.86, 0.1, 0.32], [0.62, 0.15, 0.4], [0.3, 0.2, 0.36]];
  for (const [fy, ry, rz] of segs)
    for (let y = 0; y < L; y++) for (let x = 0; x < W; x++) for (let z = 0; z < H; z++) {
      const u = (y - fy * L) / (ry * L), v = (x - cx) / (rz * L * 0.75), w = (z - cz) / (rz * L * 0.55);
      if (u * u + v * v + w * w <= 1) c.set(x, y, z, z > cz + 1 ? SHELL : z > cz - 1 ? LIGHT : DARK);
    }
  for (const sx of [-1, 1]) {
    c.set(cx + sx * L * 0.06, L * 0.93, cz + 1, EYE);
    if (kind !== K_SKITTER) c.set(cx + sx * L * 0.12, L * 0.3, cz + L * 0.12, SAC);
    // A wing from the thorax, raised, level or lowered.
    const lift = pose === POSE_UP ? 0.5 : pose === POSE_DOWN ? -0.35 : pose === POSE_FOLD ? 0.1 : 0.05;
    const span = pose === POSE_FOLD ? 0.18 : 0.5;
    for (let k = 0; k <= W * span; k++) for (let y = L * 0.45; y < L * 0.65; y++)
      c.set(cx + sx * (L * 0.12 + k), y - (pose === POSE_FOLD ? k * 0.8 : 0), cz + 1 + k * lift, WING);
  }
  m = new StackModel(id, c, { colors: [0x3d5a4a, 0x6f8f5a, 0x1e2a26, 0xfff27a, 0xb8ff4a, 0x9ab8a8], emissive: [EYE, SAC], pivot: [W / 2, L / 2, cz] });
  standIns.set(id, m);
  return m;
}

function standInSac(): StackModel {
  let m = standIns.get('bug_sac');
  if (m) return m;
  const c = new StackCanvas(7, 7, 7);
  for (let x = 0; x < 7; x++) for (let y = 0; y < 7; y++) for (let z = 0; z < 7; z++) {
    const d = Math.hypot(x - 3, y - 3, z - 3);
    if (d <= 3.2) c.set(x, y, z, d > 2.4 ? 1 : 0);
  }
  m = new StackModel('bug_sac', c, { colors: [0xd8ff6a, 0x6fbf3a], emissive: [0, 1], pivot: [3.5, 3.5, 1] });
  standIns.set('bug_sac', m);
  return m;
}

/** A bug's model in a pose: the voxelized Blender one, or the stand-in. */
export function bugModel(kind: number, pose: number): StackModel {
  if (kind !== K_LANCER && pose === POSE_FOLD) pose = POSE_MID;
  return voxelModel(bugModelId(kind, pose)) ?? standIn(kind, pose);
}

export function sacModel(): StackModel {
  return voxelModel('bug_sac') ?? standInSac();
}

/** Model size in texels [width, length, height]. */
function bugSize(kind: number): [number, number, number] {
  const v = voxelSize(bugModelId(kind, POSE_MID));
  if (v) return v;
  const L = BUGS[kind].texels;
  return [Math.round(L * (kind === K_BROOD ? 0.8 : 1.1)), L, Math.max(6, Math.round(L * 0.4))];
}

/**
 * Where her four sacs sit on her back (turret seats, as mountPoints finds them for a battery: `side` is a share of
 * her width there, wings and all, so the front pair sit well in), over broodmother.py's sockets.
 */
const SAC_SEATS = [
  { weapon: -1, along: 0.34, side: -0.25, arc: 0, half: 0 }, { weapon: -1, along: 0.34, side: 0.25, arc: 0, half: 0 },
  { weapon: -1, along: -0.18, side: -0.75, arc: 0, half: 0 }, { weapon: -1, along: -0.18, side: 0.75, arc: 0, half: 0 },
];

/**
 * Make a ship a bug of `kind`: its model, size, hull and handling, and no guns, engines, shields or cargo
 * (it flies on wings: World.fly moves it, thinkBug sets its velocity). `hpMul`: bugsScale's hull.
 */
export function dressBug(s: Ship, kind: number, hpMul: number): void {
  const d = BUGS[kind];
  s.role = ROLE_FAUNA;
  s.inst.model = bugModel(kind, POSE_MID);
  const [w, l] = bugSize(kind);
  s.texLen = l;
  s.scale = d.length / l;
  s.inst.scale = s.scale;
  s.length = d.length;
  s.half = d.length * 0.36;
  s.rad = Math.max(3.5, d.length * (kind === K_BROOD ? 0.2 : 0.22));
  s.beam = w * s.scale;
  s.takesBerth = false;
  s.rangeMul = 1;
  s.guns = []; s.engines = []; s.retros = []; s.fixed = []; s.mounts = [];
  // (World.fly's thrust is never used: drag small enough that the wings' own steering holds the speed.)
  s.def = { ...CLASSES[d.cls], key: d.key, name: d.name, length: d.length, accel: 0, drag: 0.15, latDrag: 0, turn: d.turn, turnResp: 8,
    bankMax: kind === K_BROOD ? 0.25 : 0.6, hull: d.hp, shield: 0, guns: 0, gunDmg: 0, gunCd: 99, missiles: 0, cargo: 0, price: 0, repair: 0 };
  s.hullMax = s.hull = Math.round(d.hp * hpMul);
  s.shieldMax = s.shield = 0;
  s.label = d.name;
  const sacs: Sac[] = [];
  if (kind === K_BROOD) {
    const pts = mountPoints(s.inst.model, SAC_SEATS);
    for (let k = 0; k < SAC_SEATS.length; k++) {
      const inst = makeInstance(sacModel(), s.inst.id);
      inst.scale = s.scale * 1.6;
      const hp = Math.round(s.hullMax * 0.1);
      sacs.push({ lx: pts[k * 3], ly: pts[k * 3 + 1], lz: pts[k * 3 + 2] - 1, hp, hpMax: hp, cd: 1.5 + k * 0.6, inst, alive: true });
    }
  }
  s.fauna = {
    kind, def: d, flap: Math.random(), pose: POSE_MID, mode: kind === K_SKITTER ? M_SWARM : kind === K_SPITTER ? M_HOLD : kind === K_LANCER ? M_CIRCLE : M_FIGHT,
    t: 0, cd: d.reload * Math.random(), look: 0, swarm: null, hx: s.x, hy: s.y, ax: 0, ay: 0, dx: 0, dy: 1, struck: [],
    phase: 0, stun: 0, wave: 6, charge: 6, sacs, word: 0,
  };
  if (kind === K_LANCER) s.z = LANCER_Z;
}

// ---- what a guest is told ----------------------------------------------------------------------------

/** Snapshot word: bits 0-3 her live sacs, 4-5 the look (1 a telegraph, 2 a dive or charge, 3 sunk out of reach), 6-7 the phase. */
export function bugWord(f: BugState): number {
  let sacs = 0;
  f.sacs.forEach((c, k) => { if (c.alive) sacs |= 1 << k; });
  const look = f.mode === M_FLARE ? 1 : f.mode === M_DIVE || f.mode === M_CHARGE ? 2 : f.mode === M_SINK || f.mode === M_RISE ? 3 : 0;
  return sacs | (look << 4) | (f.phase << 6);
}

// ---- the World's side --------------------------------------------------------------------------------

/** What the bugs need of a World that is not its public face. */
export interface BugHooks {
  damage(s: Ship, dmg: number, x: number, y: number, z: number, attacker: Ship | null, pen?: number): void;
  leech(s: Ship, amount: number, by: Ship): number;
  canHit(owner: Ship, s: Ship): boolean;
  hullDist(s: Ship, x: number, y: number): number;
  hear(pilot: Pilot, name: SfxName, o?: SfxOpts): void;
  toWorld(s: Ship, lx: number, ly: number, lz: number, out: { x: number; y: number; z: number }): void;
  drop(x: number, y: number, vx: number, vy: number, good: number, qty: number, value: number): void;
  debris(inst: StackInstance, x: number, y: number, z: number, count: number, vx: number, vy: number): void;
  id(): number;
}

const ramp = (...c: number[]): Uint32Array => Uint32Array.from(c.map(hex));
const ACID = ramp(0xf4ffc0, 0xd8ff6a, 0x9ae84a, 0x5fa83a, 0x2f5a2a);
const ICHOR = ramp(0xe8ffb0, 0xa8e05a, 0x6a9a3a, 0x3a5a2a, 0x1f2f1a);
const CHITIN = ramp(0x9ab89a, 0x5a7a62, 0x3a4a40, 0x26302a);
/** An acid glob's colours (World's bolt palette takes them in). */
export const ACID_CORE = hex(0xe8ff8a), ACID_GLOW = hex(0x6fd83a);
const GREEN = hex(0x9aff5a), ORANGE = hex(0xff7a3a), GOLD = hex(0xf2d36b);

/** A splat of ichor on the ground where a bug fell: drawn by the terrain pass, drying over SPLAT_T. */
export interface Splat { x: number; y: number; r: number; t: number; seed: number }
const SPLAT_T = 30;

export class Bugs {
  readonly swarms: Swarm[] = [];
  readonly splats: Splat[] = [];
  /** Hulls eaten by acid: seconds left, hull a second, whose acid. */
  readonly corrosion = new Map<Ship, { t: number; dps: number; by: Ship }>();
  /** Seconds until the spawner next looks at what is in the air. */
  private spawnT = 0;
  /** The broodmother of this visit has risen (and once she is dead she stays dead until the party comes back). */
  broodUp = false;
  /** Killed this visit, by kind (a test reads it; the story will). */
  readonly tally = [0, 0, 0, 0];
  /** Whether the ambient spawner runs (tests of one bug turn it off). */
  ambient = true;
  private tmp = { x: 0, y: 0, z: 0 };
  private saidT = new Map<string, number>();

  constructor(private w: World, private h: BugHooks) {}

  /** A new flight space: nothing carries over (World.loadSector). */
  reset(): void {
    this.swarms.length = 0;
    this.splats.length = 0;
    this.corrosion.clear();
    this.spawnT = 1;
    this.broodUp = false;
    this.tally.fill(0);
  }

  get scale(): BugScale {
    const w = this.w;
    return bugsScale(w.difficulty, w.sector.def.threat, w.pilots.length);
  }

  /** Make a bug and put it in the air. */
  spawn(kind: number, x: number, y: number, heading = this.w.rnd() * TAU): Ship {
    const w = this.w, d = BUGS[kind];
    const s = w.makeShip(0, d.cls, ROLE_FAUNA);
    dressBug(s, kind, this.scale.hp);
    w.placeShip(s, x, y, heading);
    s.fauna!.hx = s.x; s.fauna!.hy = s.y;
    if (kind === K_LANCER) s.z = LANCER_Z;
    return s;
  }

  /** A pack of `n` skitters round (x, y), at home there (guarding it, on the hive's mouth) or roaming. */
  spawnSwarm(n: number, x: number, y: number, guard = false, target: Ship | null = null): Swarm {
    const sw: Swarm = { x, y, vx: 0, vy: 0, hx: x, hy: y, target, look: 0, members: [], guard };
    const room = Math.max(0, SKITTER_CAP - this.count(K_SKITTER));
    for (let k = 0; k < Math.min(n, room); k++) {
      const a = (k / n) * TAU, r = 30 + this.w.rnd() * 60;
      const s = this.spawn(K_SKITTER, x + Math.sin(a) * r, y + Math.cos(a) * r, a);
      s.fauna!.swarm = sw;
      s.fauna!.mode = M_SWARM;
      sw.members.push(s);
    }
    this.swarms.push(sw);
    return sw;
  }

  /** The broodmother, risen out of the cloud at (x, y). */
  spawnBrood(x: number, y: number): Ship {
    const s = this.spawn(K_BROOD, x, y);
    this.broodUp = true;
    const f = s.fauna!;
    f.mode = M_RISE; f.t = 0; s.z = SINK_Z;
    this.shriek(s, 'THE BROODMOTHER RISES FROM THE CLOUD');
    return s;
  }

  count(kind: number): number {
    let n = 0;
    for (const s of this.w.ships) if (s.alive && s.fauna && s.fauna.kind === kind) n++;
    return n;
  }

  /** Can a shot touch it now (a lancer high above, the broodmother sunk in the cloud: no). */
  hittable(s: Ship): boolean {
    const f = s.fauna;
    if (!f) return true;
    if (f.kind === K_LANCER) return s.z < 70;
    if (f.kind === K_BROOD) return s.z > -60 && f.mode !== M_SINK;
    return true;
  }

  // ---- each step ---------------------------------------------------------------------------------------

  /** The host's step: the spawner, corrosion, swarms; then what shows (tick). */
  update(dt: number): void {
    const w = this.w;
    for (const sw of this.swarms) this.flock(sw, dt);
    for (let i = this.swarms.length - 1; i >= 0; i--) {
      const sw = this.swarms[i];
      for (let k = sw.members.length - 1; k >= 0; k--) if (!sw.members[k].alive) sw.members.splice(k, 1);
      if (!sw.members.length) this.swarms.splice(i, 1);
    }
    for (const [s, c] of this.corrosion) {
      c.t -= dt;
      if (!s.alive || c.t <= 0) { this.corrosion.delete(s); continue; }
      this.h.leech(s, c.dps * dt, c.by);
      if (w.rnd() < dt * 14) w.particles.spawn(s.x + (w.rnd() - 0.5) * s.rad * 2, s.y + (w.rnd() - 0.5) * s.rad * 2, s.z + 2, (w.rnd() - 0.5) * 8, (w.rnd() - 0.5) * 8, 6 + w.rnd() * 8, 0.6, 1.4, ACID, 0, 1.5);
    }
    const hive = w.surface?.def.hive;
    if (hive && this.ambient) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) { this.spawnT = 4; this.ambientSpawn(hive); }
    }
    this.tick(dt);
  }

  /** What shows, on the host and on a guest: globs' arcs, splats drying, sacs on her back. */
  tick(dt: number): void {
    const w = this.w;
    for (const b of w.bolts) if (b.k === K_ACID) {
      // The glob arcs: it climbs and drops back to the flight plane over its flight.
      const life0 = b.arc ?? 1, u = clamp(1 - b.life / life0, 0, 1);
      b.z = Math.sin(Math.PI * u) * Math.min(60, life0 * 22);
      b.vz = 0;
      if (w.rnd() < dt * 30) w.particles.spawn(b.x, b.y, b.z, (w.rnd() - 0.5) * 10, (w.rnd() - 0.5) * 10, -8, 0.35, 1.3, ACID, 0, 2);
    }
    for (let i = this.splats.length - 1; i >= 0; i--) if ((this.splats[i].t -= dt) <= 0) this.splats.splice(i, 1);
  }

  /** Splat fade, 1 fresh to 0 dry. */
  fade(p: Splat): number {
    return Math.min(1, p.t / (SPLAT_T * 0.6));
  }

  /** Each frame a bug is drawn (World.shipFx, host and guest): its wing beat and its parts. */
  show(s: Ship, dt: number): void {
    const f = s.fauna!, w = this.w;
    if (w.mirror) this.lookFromWord(s, f);
    // Wings beat faster in a hurry; the lancer folds them to dive and flares them to warn.
    const busy = f.mode === M_RUN || f.mode === M_CHARGE || f.mode === M_RISE ? 1.5 : 1;
    f.flap = (f.flap + f.def.flap * busy * dt) % 1;
    let pose = BEAT[Math.floor(f.flap * 4) % 4];
    if (f.kind === K_LANCER && f.mode === M_DIVE) pose = POSE_FOLD;
    if (f.mode === M_FLARE) pose = POSE_UP;
    if (f.stun > 0) pose = POSE_DOWN;
    if (pose !== f.pose) { f.pose = pose; s.inst.model = bugModel(f.kind, pose); }
    // A telegraph glows: the warning is in the light as well as the screech.
    if (f.mode === M_FLARE) s.inst.flash = Math.max(s.inst.flash, 0.45 + 0.35 * Math.sin(w.time * 30));
    for (const c of f.sacs) {
      if (!c.alive) continue;
      this.h.toWorld(s, c.lx, c.ly, c.lz, this.tmp);
      c.inst.x = this.tmp.x; c.inst.y = this.tmp.y; c.inst.z = this.tmp.z;
      c.inst.yaw = s.inst.yaw; c.inst.roll = s.inst.roll; c.inst.pitch = s.inst.pitch;
      // Swelling before it spits.
      const swell = f.mode === M_FIGHT && f.stun <= 0 ? clamp(1 - c.cd / 0.7, 0, 1) : 0;
      c.inst.scale = s.scale * (1.6 + 0.7 * swell + 0.08 * Math.sin(w.time * 5 + c.lx));
      c.inst.flash = swell * 0.6;
    }
  }

  /** A guest's bug, from the host's word: the mode its look calls for, and which sacs are gone. */
  private lookFromWord(s: Ship, f: BugState): void {
    const look = (f.word >> 4) & 3;
    const mode = look === 1 ? M_FLARE : look === 2 ? (f.kind === K_LANCER ? M_DIVE : M_CHARGE) : look === 3 ? M_SINK : f.kind === K_BROOD ? M_FIGHT : M_SWARM;
    if (mode === M_FLARE && f.mode !== M_FLARE) sfx('screech', { x: s.x, y: s.y, size: s.length });
    f.mode = mode;
    f.phase = (f.word >> 6) & 3;
    f.sacs.forEach((c, k) => {
      const alive = ((f.word >> k) & 1) !== 0;
      if (c.alive && !alive) this.burstFx(s, c);
      c.alive = alive;
    });
  }

  // ---- brains --------------------------------------------------------------------------------------------

  /** A bug's think (World.think hands it over): it sets its own velocity; World.fly carries it. */
  think(s: Ship, dt: number): void {
    const f = s.fauna!;
    f.t += dt;
    f.cd -= dt;
    s.aiThrust = 0;
    if (f.kind === K_SKITTER) this.skitter(s, f, dt);
    else if (f.kind === K_SPITTER) this.spitter(s, f, dt);
    else if (f.kind === K_LANCER) this.lancer(s, f, dt);
    else this.brood(s, f, dt);
  }

  /** Ease the velocity toward (vx, vy) and turn to face (fx, fy) (its way of going when that is zero). */
  private wing(s: Ship, vx: number, vy: number, agility: number, dt: number, fx = 0, fy = 0): void {
    const sp = Math.hypot(vx, vy), top = s.fauna!.def.speed * (s.fauna!.mode === M_RUN ? 1.25 : 1);
    if (sp > top) { vx *= top / sp; vy *= top / sp; }
    const k = 1 - Math.exp(-agility * dt);
    s.vx += (vx - s.vx) * k;
    s.vy += (vy - s.vy) * k;
    if (!fx && !fy) { fx = s.vx; fy = s.vy; }
    if (Math.abs(fx) + Math.abs(fy) > 1e-3) s.aiSteer = clamp(wrapAngle(Math.atan2(fx, fy) - s.heading) * 3, -1, 1);
    else s.aiSteer = 0;
  }

  /** The nearest hull it can hurt within `range` of (x, y): pilots first (they are what the bugs are drawn to). */
  private prey(s: Ship, x: number, y: number, range: number): Ship | null {
    let best: Ship | null = null, bd = range;
    for (const o of this.w.ships) {
      if (!o.alive || o.stowed || o.fauna || o.cloaked || (o.pilot && (o.pilot.landed || o.pilot.berthed)) || !this.h.canHit(s, o)) continue;
      const d = Math.hypot(o.x - x, o.y - y) * (o.pilot ? 1 : 1.6);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  /** The swarm's centre: toward its prey (a guard swarm keeps within reach of home), else a slow wander about home. */
  private flock(sw: Swarm, dt: number): void {
    const w = this.w, lead = sw.members[0];
    if (!lead) return;
    sw.look -= dt;
    if (sw.look <= 0) {
      sw.look = 0.5;
      const t = this.prey(lead, sw.x, sw.y, sw.guard ? 1700 : 2400);
      sw.target = t && (!sw.guard || Math.hypot(t.x - sw.hx, t.y - sw.hy) < 2800) ? t : null;
    }
    let gx: number, gy: number, sp: number;
    if (sw.target) { gx = sw.target.x; gy = sw.target.y; sp = 150; }
    else {
      const a = w.time * 0.15 + sw.hx * 0.01;
      gx = sw.hx + Math.sin(a) * 380; gy = sw.hy + Math.cos(a * 1.3) * 380; sp = 60;
    }
    const dx = gx - sw.x, dy = gy - sw.y, d = Math.hypot(dx, dy) || 1;
    const k = 1 - Math.exp(-1.5 * dt);
    sw.vx += ((dx / d) * Math.min(sp, d) - sw.vx) * k;
    sw.vy += ((dy / d) * Math.min(sp, d) - sw.vy) * k;
    sw.x += sw.vx * dt; sw.y += sw.vy * dt;
  }

  /**
   * A skitter: boids round its swarm's centre (separation, alignment, cohesion, and a swirl so the pack
   * boils rather than balls up), with runs at the prey in turns, each ending in a bite or a miss and a loop
   * back out. Alone, it is a swarm of one.
   */
  private skitter(s: Ship, f: BugState, dt: number): void {
    const w = this.w;
    let sw = f.swarm;
    if (!sw) { sw = this.spawnSwarmOf(s); }
    const t = sw.target;
    let vx = 0, vy = 0, n = 0, ax = 0, ay = 0, sx = 0, sy = 0;
    for (const o of sw.members) {
      if (o === s || !o.alive) continue;
      const dx = s.x - o.x, dy = s.y - o.y, d2 = dx * dx + dy * dy;
      if (d2 < 120 * 120) { ax += o.vx; ay += o.vy; n++; }
      if (d2 < 30 * 30 && d2 > 1e-4) { const d = Math.sqrt(d2); sx += (dx / d) * (30 - d); sy += (dy / d) * (30 - d); }
    }
    const cx = sw.x - s.x, cy = sw.y - s.y, cd = Math.hypot(cx, cy) || 1;
    // Cohesion, and a swirl round the centre (each its own way round).
    vx = (cx / cd) * Math.min(160, cd * 1.4) + (cy / cd) * 60 * s.orbit;
    vy = (cy / cd) * Math.min(160, cd * 1.4) - (cx / cd) * 60 * s.orbit;
    if (n) { vx += (ax / n) * 0.45; vy += (ay / n) * 0.45; }
    vx += sx * 9; vy += sy * 9;
    vx += sw.vx; vy += sw.vy;
    const near = t ? Math.hypot(t.x - s.x, t.y - s.y) : Infinity;
    if (f.mode === M_SWARM && t && near < 460 && f.cd <= 0 && w.rnd() < dt * 1.4) { f.mode = M_RUN; f.t = 0; }
    if (f.mode === M_RUN) {
      if (!t || f.t > 1.8 || near > 700) { f.mode = M_LOOP; f.t = 0; }
      else {
        // At the prey, leading it a little; nearly all of its will goes into the run.
        const lt = Math.min(0.5, near / 260) * this.scale.aim;
        const px = t.x + t.vx * lt - s.x, py = t.y + t.vy * lt - s.y, pd = Math.hypot(px, py) || 1;
        vx = (px / pd) * f.def.speed * 1.3 + sx * 4; vy = (py / pd) * f.def.speed * 1.3 + sy * 4;
        if (f.cd <= 0 && this.h.hullDist(t, s.x, s.y) < s.rad + 1.5) this.bite(s, f, t);
      }
    } else if (f.mode === M_LOOP) {
      // Out past the prey and round again.
      vx = s.vx * 1.2 + (cx / cd) * 40; vy = s.vy * 1.2 + (cy / cd) * 40;
      if (f.t > 0.9 + (s.inst.id % 7) * 0.12) { f.mode = M_SWARM; f.t = 0; }
    }
    // (Anything it blunders into it bites, whether or not it is its prey.)
    if (f.cd <= 0 && f.mode !== M_RUN) {
      const o = this.prey(s, s.x, s.y, 40);
      if (o && this.h.hullDist(o, s.x, s.y) < s.rad + 1) this.bite(s, f, o);
    }
    this.wing(s, vx, vy, f.def.agility, dt);
  }

  private spawnSwarmOf(s: Ship): Swarm {
    const sw: Swarm = { x: s.x, y: s.y, vx: 0, vy: 0, hx: s.fauna!.hx, hy: s.fauna!.hy, target: null, look: 0, members: [s], guard: false };
    s.fauna!.swarm = sw;
    this.swarms.push(sw);
    return sw;
  }

  /** Jaws on a hull: damage, part of it through the shields, and away again. */
  private bite(s: Ship, f: BugState, o: Ship): void {
    f.cd = f.def.reload * this.scale.pace;
    this.h.damage(o, f.def.hit, s.x, s.y, s.z, s, f.def.pen);
    this.w.particles.spawn(s.x, s.y, s.z, (this.w.rnd() - 0.5) * 30, (this.w.rnd() - 0.5) * 30, 10, 0.3, 1.2, ICHOR, 0, 3);
    const dx = s.x - o.x, dy = s.y - o.y, d = Math.hypot(dx, dy) || 1;
    s.vx = o.vx + (dx / d) * 140; s.vy = o.vy + (dy / d) * 140;
    if (f.mode === M_RUN) { f.mode = M_LOOP; f.t = 0; }
  }

  /** A spitter: holds 350 to 550 out from its prey, strafing round it, and spits when it has the angle. */
  private spitter(s: Ship, f: BugState, dt: number): void {
    const w = this.w;
    f.look -= dt;
    if (f.look <= 0 || !s.target || !s.target.alive) {
      f.look = 0.5;
      s.target = this.prey(s, s.x, s.y, 1500);
    }
    const t = s.target;
    if (!t) { this.drift(s, f, dt); return; }
    const dx = t.x - s.x, dy = t.y - s.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    const radial = d > 550 ? f.def.speed : d < 350 ? -f.def.speed * 0.9 : (450 - d) * -0.6;
    // Strafes round it, swapping sides now and then.
    if (w.rnd() < dt * 0.15) s.orbit = -s.orbit;
    const side = f.def.speed * 0.7 * s.orbit;
    this.wing(s, ux * radial + uy * side, uy * radial - ux * side, f.def.agility, dt, dx, dy);
    if (f.cd <= 0 && d < 700 && d > 200 && Math.abs(wrapAngle(Math.atan2(dx, dy) - s.heading)) < 0.45) {
      f.cd = f.def.reload * this.scale.pace * (0.8 + w.rnd() * 0.4);
      const fx = Math.sin(s.heading), fy = Math.cos(s.heading);
      this.glob(s, t, s.x + fx * s.half, s.y + fy * s.half, f.def);
    }
  }

  /** With nothing to chase: a slow drift about home. */
  private drift(s: Ship, f: BugState, dt: number): void {
    const a = this.w.time * 0.2 + s.inst.id;
    const gx = f.hx + Math.sin(a) * 300 - s.x, gy = f.hy + Math.cos(a * 0.8) * 300 - s.y, g = Math.hypot(gx, gy) || 1;
    this.wing(s, (gx / g) * Math.min(f.def.speed * 0.5, g), (gy / g) * Math.min(f.def.speed * 0.5, g), f.def.agility * 0.5, dt);
  }

  /**
   * A lancer: circles high (out of reach, its shadow on the ground under it), moves over its prey's line
   * and marks where it will strike, flares its wings and screeches (the 0.8 s warning), then folds them and
   * rams straight down through the flight plane. A barrel roll or a fast 180 (their i-frames) takes the
   * dive harmlessly; so does being somewhere else.
   */
  private lancer(s: Ship, f: BugState, dt: number): void {
    // (Its prey is dropped once it cannot be had: dead, cloaked, stowed, or gone down to land, into the hive or aboard a ship.)
    const o = s.target, keep = o && o.alive && !o.cloaked && !o.stowed && this.hostileTo(s, o);
    const t = keep ? o : (s.target = this.prey(s, s.x, s.y, 1800));
    const z0 = s.z;
    if (f.mode === M_CIRCLE) {
      s.z += (LANCER_Z - s.z) * Math.min(1, dt * 2);
      if (!t) { this.drift(s, f, dt); return; }
      const dx = s.x - t.x, dy = s.y - t.y, d = Math.hypot(dx, dy) || 1;
      // Round it at 320, each its own way.
      const r = 320, tx = t.x + (dx / d) * r, ty = t.y + (dy / d) * r;
      this.wing(s, (tx - s.x) * 1.5 + (dy / d) * 140 * s.orbit + t.vx, (ty - s.y) * 1.5 - (dx / d) * 140 * s.orbit + t.vy, f.def.agility, dt);
      if (f.cd <= 0 && f.t > 2.5) { f.mode = M_MARK; f.t = 0; }
    } else if (f.mode === M_MARK) {
      // Over the prey's line, a little ahead of it: its shadow is the mark.
      if (!t) { f.mode = M_CIRCLE; f.t = 0; return; }
      const mx = t.x + t.vx * 0.9, my = t.y + t.vy * 0.9;
      this.wing(s, (mx - s.x) * 3 + t.vx, (my - s.y) * 3 + t.vy, 3, dt);
      if (f.t > 1.2) {
        // Where it will come through: where the prey will be when it gets there, if it holds its course.
        const lt = (0.8 + DIVE_DROP) * this.scale.aim;
        f.ax = t.x + t.vx * lt; f.ay = t.y + t.vy * lt;
        const v = Math.hypot(t.vx, t.vy);
        // Head on along its line, or straight down on it if it is barely moving.
        if (v > 30) { f.dx = -t.vx / v; f.dy = -t.vy / v; }
        else { const dx = f.ax - s.x, dy = f.ay - s.y, d = Math.hypot(dx, dy) || 1; f.dx = dx / d; f.dy = dy / d; }
        f.mode = M_FLARE; f.t = 0;
        sfx('screech', { x: s.x, y: s.y, size: s.length });
      }
    } else if (f.mode === M_FLARE) {
      // Hanging where it will start its dive, wings flared, screeching.
      const sx = f.ax - f.dx * DIVE_SPEED * DIVE_DROP, sy = f.ay - f.dy * DIVE_SPEED * DIVE_DROP;
      this.wing(s, (sx - s.x) * 5, (sy - s.y) * 5, 6, dt, f.dx, f.dy);
      if (f.t > 0.8) {
        f.mode = M_DIVE; f.t = 0; f.struck.length = 0;
        s.x = sx; s.y = sy; s.heading = Math.atan2(f.dx, f.dy);
        s.vx = f.dx * DIVE_SPEED; s.vy = f.dy * DIVE_SPEED;
      }
    } else if (f.mode === M_DIVE) {
      s.vx = f.dx * DIVE_SPEED; s.vy = f.dy * DIVE_SPEED;
      s.heading = Math.atan2(f.dx, f.dy); s.aiSteer = 0;
      s.z = LANCER_Z * Math.max(0, 1 - f.t / DIVE_DROP);
      if (s.z < 45) this.ram(s, f, s.rad + 3);
      if (f.t > DIVE_DROP + 0.45) { f.mode = M_CLIMB; f.t = 0; f.cd = f.def.reload * this.scale.pace; }
    } else {
      // Pulling out and climbing back to the high cloud.
      this.wing(s, s.vx * 0.98, s.vy * 0.98, 0.8, dt);
      s.z = Math.min(LANCER_Z, s.z + LANCER_Z * dt / 1.3);
      if (s.z >= LANCER_Z - 1) { f.mode = M_CIRCLE; f.t = 0; }
    }
    if (s.z !== z0 && Math.abs(s.z) < 0.01) s.z = 0;
  }

  /** A dive or charge through the flight plane: each hull it meets is hit once, unless that pilot is mid-roll. */
  private ram(s: Ship, f: BugState, reach: number): void {
    for (const o of this.w.ships) {
      // (A pilot mid-roll is in reach as far as the dive goes: the roll's i-frames are what save them.)
      if (!o.alive || o.stowed || o.fauna || f.struck.includes(o) || !this.w.hostile(s, o) || (o.pilot && (o.pilot.landed || o.pilot.berthed))) continue;
      const gap = f.kind === K_BROOD ? this.h.hullDist(s, o.x, o.y) - o.rad : this.h.hullDist(o, s.x, s.y);
      const reachOf = reach - (f.kind === K_BROOD ? 0 : s.rad);
      // (A pilot who rolled or flipped clear of it, close by, is told they did: the sidestep is the dodge.)
      if (gap > reachOf && !(gap < reachOf + 45 && o.pilot && o.pilot.maneuver)) continue;
      f.struck.push(o);
      if (o.pilot && (o.pilot.dodging || gap > reachOf)) {
        this.h.hear(o.pilot, 'shieldUp');
        this.say(o.pilot, f.kind === K_LANCER ? 'DODGED THE LANCER' : 'DODGED HER CHARGE', GREEN);
        continue;
      }
      if (!this.h.canHit(s, o)) continue;
      this.h.damage(o, f.def.hit, o.x, o.y, o.z, s, f.def.pen);
      // Knocked aside.
      const nx = Math.sin(s.heading), ny = Math.cos(s.heading);
      o.vx += nx * 160 + (o.x - s.x) * 0.5; o.vy += ny * 160 + (o.y - s.y) * 0.5;
    }
  }

  /** Whether a bug's jaws or dive can touch this hull (canHit without the lancer's height). */
  private hostileTo(s: Ship, o: Ship): boolean {
    return this.h.canHit(s, o) && !(o.pilot && (o.pilot.landed || o.pilot.berthed));
  }

  /**
   * The broodmother: three phases at 100, 66 and 33% of her hull. She hangs back from her prey, her sacs
   * spitting acid in turn (two at once in the second phase, three in the third) and skitters pouring out of
   * her in waves; between phases she shrieks, sinks into the low cloud and comes up somewhere else; in the
   * third she charges like a lancer. Bursting a sac stuns her and takes a chunk off her hull.
   */
  private brood(s: Ship, f: BugState, dt: number): void {
    const w = this.w, sc = this.scale;
    f.look -= dt;
    if (f.look <= 0 || !s.target || !s.target.alive) {
      f.look = 1;
      const home = w.surface?.def.hive ?? { x: f.hx, y: f.hy };
      const t = this.prey(s, s.x, s.y, 2600);
      s.target = t && Math.hypot(t.x - home.x, t.y - home.y) < 4500 ? t : null;
    }
    const t = s.target;
    if (f.mode === M_SINK) {
      s.z += (SINK_Z - s.z) * Math.min(1, dt * 1.8);
      this.wing(s, s.vx * 0.9, s.vy * 0.9, 1, dt);
      if (f.t > 1.8) {
        // Up somewhere else, round her prey (or home).
        const c = t ?? { x: f.hx, y: f.hy, heading: 0 };
        const a = w.rnd() * TAU, r = 1100 + w.rnd() * 400;
        s.x = clamp(c.x + Math.sin(a) * r, 400, w.span - 400); s.y = clamp(c.y + Math.cos(a) * r, 400, w.span - 400);
        s.vx = s.vy = 0;
        f.phase = Math.min(2, f.phase + 1);
        f.mode = M_RISE; f.t = 0;
        f.wave = 0.5;
      }
      return;
    }
    if (f.mode === M_RISE) {
      s.z += (0 - s.z) * Math.min(1, dt * 1.6);
      if (Math.abs(s.z) < 2) { s.z = 0; f.mode = M_FIGHT; f.t = 0; f.charge = 4; }
      this.wing(s, 0, 0, 1, dt, t ? t.x - s.x : 0, t ? t.y - s.y : 0);
      return;
    }
    if (f.stun > 0) {
      f.stun -= dt;
      this.wing(s, 0, 0, 0.6, dt, Math.sin(s.heading + 0.4), Math.cos(s.heading + 0.4));
      return;
    }
    if (f.mode === M_FLARE) {
      // The charge's warning: she turns square on and screeches.
      if (t) this.wing(s, 0, 0, 2, dt, t.x - s.x, t.y - s.y);
      if (f.t > 1.1) { f.mode = M_CHARGE; f.t = 0; f.struck.length = 0; f.dx = Math.sin(s.heading); f.dy = Math.cos(s.heading); }
      return;
    }
    if (f.mode === M_CHARGE) {
      s.vx = f.dx * 360; s.vy = f.dy * 360; s.aiSteer = 0;
      this.ram(s, f, 6);
      if (f.t > 1.4) { f.mode = M_FIGHT; f.t = 0; f.charge = 8 * sc.pace; }
      return;
    }
    // Fighting: hanging back, side on, at 600 to 800.
    if (t) {
      const dx = t.x - s.x, dy = t.y - s.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
      const radial = d > 800 ? f.def.speed : d < 600 ? -f.def.speed : 0;
      this.wing(s, ux * radial + uy * 30 * s.orbit, uy * radial - ux * 30 * s.orbit, f.def.agility, dt, dx, dy);
      if (f.phase === 2) {
        f.charge -= dt;
        if (f.charge <= 0 && d < 950) {
          f.mode = M_FLARE; f.t = 0;
          this.shriek(s, '');
        }
      }
    } else this.drift(s, f, dt);
    // Her sacs, in turn.
    const live = f.sacs.filter((c) => c.alive);
    for (const c of live) {
      c.cd -= dt;
      if (c.cd > 0 || !t) continue;
      c.cd = f.def.reload * sc.pace * (f.phase === 0 ? 1 : 0.8) + live.length * 0.25;
      if (Math.hypot(t.x - s.x, t.y - s.y) > 1000) continue;
      this.h.toWorld(s, c.lx, c.ly, c.lz, this.tmp);
      const n = f.phase + 1;
      for (let k = 0; k < n; k++) this.glob(s, t, this.tmp.x, this.tmp.y, f.def, (k - (n - 1) / 2) * 0.22);
    }
    // (With every sac gone she spits from her mouth, slowly.)
    if (!live.length && t && f.cd <= 0) {
      f.cd = f.def.reload * sc.pace * 1.6;
      this.glob(s, t, s.x + Math.sin(s.heading) * s.half, s.y + Math.cos(s.heading) * s.half, f.def);
    }
    // Skitters pour out of her in waves.
    f.wave -= dt;
    if (f.wave <= 0 && t) {
      f.wave = [14, 11, 9][f.phase] * sc.pace;
      const n = Math.round([3, 5, 6][f.phase] * Math.min(1.6, sc.count));
      const bx = s.x - Math.sin(s.heading) * s.half, by = s.y - Math.cos(s.heading) * s.half;
      const sw = this.spawnSwarm(n, bx, by, false, t);
      for (const m of sw.members) { m.vx = s.vx - Math.sin(s.heading) * 80; m.vy = s.vy - Math.cos(s.heading) * 80; }
    }
  }

  /**
   * After a hit on a bug (World.damage, before the kill): the broodmother cannot be shot through a phase.
   * At its line she holds there and sinks into the cloud.
   */
  guard(s: Ship): void {
    const f = s.fauna!;
    if (f.kind !== K_BROOD || f.mode === M_SINK || f.mode === M_RISE || f.phase >= 2) return;
    const line = s.hullMax * BROOD_PHASES[f.phase + 1];
    if (s.hull > line) return;
    s.hull = Math.max(1, line - 1);
    f.mode = M_SINK; f.t = 0; f.stun = 0;
    this.shriek(s, 'THE BROODMOTHER SHRIEKS AND SINKS INTO THE CLOUD');
  }

  /** A hit on her: on a sac it is the sac's (and a little of hers); elsewhere her hide takes half. Returns what her hull takes. */
  hitBrood(s: Ship, dmg: number, x: number, y: number): number {
    const f = s.fauna!;
    for (const c of f.sacs) {
      if (!c.alive) continue;
      this.h.toWorld(s, c.lx, c.ly, c.lz, this.tmp);
      const r = 5 * c.inst.scale;
      if (Math.hypot(x - this.tmp.x, y - this.tmp.y) > r + 4) continue;
      c.hp -= dmg;
      c.inst.flash = 1;
      if (c.hp <= 0) {
        c.alive = false;
        f.stun = 2.2;
        this.burstFx(s, c);
        // The burst takes a chunk out of her.
        return dmg * 0.25 + s.hullMax * 0.06;
      }
      return dmg * 0.25;
    }
    return dmg * 0.5;
  }

  private burstFx(s: Ship, c: Sac): void {
    const w = this.w;
    this.h.toWorld(s, c.lx, c.ly, c.lz, this.tmp);
    for (let i = 0; i < 40; i++) {
      const a = w.rnd() * TAU, sp = 20 + w.rnd() * 90;
      w.particles.spawn(this.tmp.x, this.tmp.y, this.tmp.z, Math.cos(a) * sp, Math.sin(a) * sp, w.rnd() * 60, 0.5 + w.rnd() * 0.6, 2 + w.rnd() * 2, ACID, -60, 1.5);
    }
    sfx('squish', { x: s.x, y: s.y, size: 120 });
    if (!w.mirror) for (const p of w.pilots) if (Math.hypot(p.ship.x - s.x, p.ship.y - s.y) < 2500) this.say(p, 'A GLAND SAC BURSTS - SHE REELS', GREEN);
  }

  private shriek(s: Ship, text: string): void {
    sfx('screech', { x: s.x, y: s.y, size: s.length * 3 });
    if (!text || this.w.mirror) return;
    for (const p of this.w.pilots) if (Math.hypot(p.ship.x - s.x, p.ship.y - s.y) < 4000) this.say(p, text, ORANGE);
  }

  /** A line in a pilot's feed (the narration's, not a bug's: a bug says nothing), each no more than once every few seconds. */
  private say(p: Pilot, text: string, color: number): void {
    const key = `${p.id}:${text}`, t = this.saidT.get(key) ?? -99;
    if (this.w.time - t < 2.5) return;
    this.saidT.set(key, this.w.time);
    this.w.tell(p, text, color);
  }

  // ---- acid ----------------------------------------------------------------------------------------------

  /** Spit a glob at `t` from (x, y): slow, arcing, led by the difficulty's aim, `spread` radians off. */
  private glob(s: Ship, t: Ship, x: number, y: number, d: BugDef, spread = 0): void {
    const w = this.w, speed = 230;
    const dist = Math.hypot(t.x - x, t.y - y), lt = (dist / speed) * this.scale.aim;
    const px = t.x + t.vx * lt, py = t.y + t.vy * lt;
    const a = Math.atan2(px - x, py - y) + spread + (w.rnd() - 0.5) * 0.06;
    const life = Math.min(4, Math.hypot(px - x, py - y) / speed + 0.25);
    w.bolts.push({
      x, y, z: 0, vx: Math.sin(a) * speed, vy: Math.cos(a) * speed, vz: 0, life, arc: life, dmg: d.acid, pen: 0, thick: true, len: 0.05,
      owner: s, core: ACID_CORE, glow: ACID_GLOW, missile: null, target: null, k: K_ACID,
    });
    sfx('spit', { x, y, size: s.length });
  }

  /**
   * A glob comes down (World.updateBolts: on a hull, a rock, or at the end of its flight): a splash that
   * hurts every hull it can within its radius but the one it hit (World.damage has had that one), and the
   * corrosion it leaves on all of them. The host's numbers; a guest only sees it.
   */
  splash(b: Bolt, hit: Ship | null): void {
    const w = this.w, f = b.owner.fauna, d = f ? f.def : BUGS[K_SPITTER];
    for (let i = 0; i < 26; i++) {
      const a = w.rnd() * TAU, sp = 15 + w.rnd() * 70;
      w.particles.spawn(b.x, b.y, b.z, Math.cos(a) * sp, Math.sin(a) * sp, w.rnd() * 30, 0.4 + w.rnd() * 0.4, 1.6 + w.rnd() * 1.4, ACID, -40, 2);
    }
    sfx('splat', { x: b.x, y: b.y, size: 40 });
    if (w.mirror) return;
    const pace = d.corrode * (BUG_DIFF[w.difficulty] ?? BUG_DIFF[1]).hp;
    for (const o of w.ships) {
      if (!o.alive || o.stowed || o.fauna || !this.hostileTo(b.owner, o)) continue;
      const gap = this.h.hullDist(o, b.x, b.y);
      if (gap > d.splash) continue;
      if (o !== hit) this.h.damage(o, b.dmg * 0.5 * (1 - Math.max(0, gap) / d.splash), b.x, b.y, b.z, b.owner);
      if (!o.alive) continue;
      this.corrosion.set(o, { t: CORRODE_T, dps: pace, by: b.owner });
      if (o.pilot) this.say(o.pilot, 'ACID - HULL CORRODING', GREEN);
    }
  }

  // ---- the kill ------------------------------------------------------------------------------------------

  /**
   * A bug dies (World.kill, instead of a ship's): chitin and acid instead of a fireball, a splat on the
   * ground; and if a pilot killed it, its bounty split among the party near it and perhaps some XENO RESIN.
   * Nothing else: no standing, no grudge, no tally of pirates, no gun crate.
   */
  killed(s: Ship, pilot: Pilot | null): void {
    const w = this.w, f = s.fauna!, d = f.def;
    this.burst(s);
    this.corrosion.delete(s);
    this.tally[f.kind]++;
    // (A story's bugs count toward its beat, as its raiders do. Any broodmother brought down is the story's: one
    // risen again after a climb to orbit and back carries no tag.)
    const tag = s.tag || (f.kind === K_BROOD ? 'brood' : '');
    if (tag) w.story.onKill(tag, 'destroyed');
    if (!pilot) return;
    pilot.kills++;
    // Split among the party in the fight (as boarding prize money is): every pilot alive within 3,000.
    const share = w.pilots.filter((p) => p === pilot || (p.ship.alive && !p.ship.stowed && Math.hypot(p.ship.x - s.x, p.ship.y - s.y) < 3000));
    const each = share.length > 1 ? Math.max(5, Math.round(d.bounty / share.length / 5) * 5) : d.bounty;
    for (const p of share) {
      p.credits += each;
      this.h.hear(p, 'credits');
      w.tell(p, `${d.name} KILLED  +${each} CR${share.length > 1 ? ` (A ${share.length}-WAY SPLIT)` : ''}`, GOLD);
    }
    const [odds, qty] = d.resin;
    if (w.rnd() < odds) for (let k = 0; k < (f.kind === K_BROOD ? 3 : 1); k++) this.h.drop(s.x, s.y, s.vx, s.vy, G_RESIN, f.kind === K_BROOD ? 2 : qty, 0);
  }

  /** What a bug's death looks like (host and guest): a burst of chitin and acid, a splat below. */
  burst(s: Ship): void {
    const w = this.w, f = s.fauna!, size = clamp(s.length / 30, 0.5, 5);
    sfx('squish', { x: s.x, y: s.y, size: s.length });
    for (let i = 0; i < 30 * size; i++) {
      const a = w.rnd() * TAU, e = (w.rnd() - 0.3) * 1.2, sp = (20 + w.rnd() * 70) * Math.sqrt(size);
      w.particles.spawn(s.x, s.y, s.z, Math.cos(a) * Math.cos(e) * sp + s.vx * 0.3, Math.sin(a) * Math.cos(e) * sp + s.vy * 0.3, Math.sin(e) * sp, 0.4 + w.rnd() * 0.6, (1.5 + w.rnd() * 2) * size * 0.6, ACID, -50, 2);
    }
    for (let i = 0; i < 12 * size; i++) {
      const a = w.rnd() * TAU, sp = w.rnd() * 30;
      w.particles.spawn(s.x, s.y, s.z, Math.cos(a) * sp, Math.sin(a) * sp, -20 - w.rnd() * 30, 1 + w.rnd(), 1.4 * size, CHITIN, -80, 0.6);
    }
    this.h.debris(s.inst, s.x, s.y, s.z, Math.floor(40 * size), s.vx, s.vy);
    for (const c of f.sacs) if (c.alive) { c.alive = false; this.burstFx(s, c); }
    this.splats.push({ x: s.x + s.vx * 0.4, y: s.y + s.vy * 0.4, r: Math.max(10, s.length * 0.8), t: SPLAT_T, seed: s.inst.id % 97 });
    if (this.splats.length > 60) this.splats.shift();
  }

  // ---- the spawner ---------------------------------------------------------------------------------------

  /**
   * The sky over a hive (section 2.4): at its mouth a guard swarm and spitters, roaming packs, spitters and
   * lancers over the rest, each kind kept to a budget (skitters never more than SKITTER_CAP) and topped up out
   * of every pilot's sight. The broodmother rises when a pilot comes near the mouth, once a visit.
   */
  private ambientSpawn(hive: { x: number; y: number }): void {
    const w = this.w, sc = this.scale;
    const pilots = w.pilots.filter((p) => p.ship.alive && !p.ship.stowed && !p.landed && p.hiveSeq.phase === 0);
    if (!pilots.length) return;
    const unseen = (x: number, y: number, r = 1900): boolean => pilots.every((p) => Math.hypot(p.ship.x - x, p.ship.y - y) > r);
    // Somewhere out of sight: near the hive for the guards, else anywhere 2,000 to 3,500 from a pilot.
    const spot = (nearHive: boolean): { x: number; y: number } | null => {
      for (let k = 0; k < 12; k++) {
        const c = nearHive ? hive : pilots[Math.floor(w.rnd() * pilots.length)].ship;
        const a = w.rnd() * TAU, r = nearHive ? w.rnd() * 500 : 2000 + w.rnd() * 1500;
        const x = clamp(c.x + Math.sin(a) * r, 500, w.span - 500), y = clamp(c.y + Math.cos(a) * r, 500, w.span - 500);
        if (unseen(x, y)) return { x, y };
      }
      return null;
    };
    const guard = this.swarms.find((s) => s.guard);
    if (!guard) {
      const at = spot(true);
      if (at) this.spawnSwarm(Math.round(clamp(12 * sc.count, 8, 14)), at.x, at.y, true);
    }
    const roaming = this.swarms.filter((s) => !s.guard).length;
    if (roaming < Math.round(1 + sc.count) && this.count(K_SKITTER) < SKITTER_CAP - 6) {
      const at = spot(false);
      if (at) this.spawnSwarm(Math.round(clamp(8 + 4 * w.rnd(), 8, 14) * Math.min(1.2, sc.count)), at.x, at.y);
    }
    if (this.count(K_SPITTER) < Math.round(3 * sc.count)) {
      const at = spot(this.count(K_SPITTER) < 1);
      if (at) this.spawn(K_SPITTER, at.x, at.y);
    }
    if (this.count(K_LANCER) < Math.round(2 * sc.count)) {
      const at = spot(false);
      if (at) this.spawn(K_LANCER, at.x, at.y);
    }
    if (!this.broodUp && !pilots.every((p) => Math.hypot(p.ship.x - hive.x, p.ship.y - hive.y) > 1600)) this.spawnBrood(hive.x, hive.y);
  }
}

