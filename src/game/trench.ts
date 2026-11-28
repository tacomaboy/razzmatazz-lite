/**
 * The Seam (docs/trench-plan.md): a run down the long cut in the Spindle's hull, a pre-collapse
 * megastructure in GRAXIS's ring, to put one shot through the Bellows, the vent its ward breathes by.
 *
 * The run is a planet surface of its own kind (world/surface.ts `trench`): a pseudo-sector the party
 * goes down to and comes up from together. Ships keep to the flight plane (z = 0) as everywhere; the
 * Spindle's hull is a plane HULL_Z above it, so the Seam is a slot with walls rising past the ships on
 * both sides and a floor far below. Everything here is plain 2D on the plane: the walls hold ships in,
 * the barriers block part of the Seam's width, the girders block all of it but the slot a barrel roll
 * slips through, the turrets on the rims fire on the beat, and Combine fighters drop in behind.
 *
 * The Bellows stands in a round well at the Seam's north end, its open face looking down the Seam.
 * Its shutter opens on the downbeat of every bar for a window (the difficulty's); a pilot's shot that
 * reaches the face while it is open hits it, and the ward falls. The cache wakes after a number of bars.
 *
 * The host runs all of it; a guest is told the run's state on the sector wire (`wire`/`mirror`), builds
 * the same layout from it, and works out the shutter from its own beat (guests keep the host's bars).
 */
import { mulberry32 } from '../core/noise';
import { TAU, clamp } from '../core/math';
import { BPM } from '../audio/music';
import { StackCanvas, StackModel, makeInstance, type StackInstance } from '../render/stack';
import { hex } from '../render/color';
import { C_FIGHTER, C_FRIGATE, R_HELIOS, topSpeed } from './races';
import { D_NORMAL } from './difficulty';
import type { SfxName, SfxOpts } from '../audio/sound';
import type { Pilot, Ship, World } from './world';

// ---- the geometry (world units, the trench surface's own space) ------------------------------------

/** The Seam's axis (it runs north, +y), its half-width, its closed south end and where it opens into the well. */
export const TRENCH_X = 5120, TRENCH_HW = 230, TRENCH_Y0 = 600, TRENCH_LEN = 7600;
export const TRENCH_YB = TRENCH_Y0 + TRENCH_LEN;
/** The Bellows' well: a round cut at the Seam's north end, the vent standing in its middle. */
export const WELL_R = 900;
export const WELL_Y = TRENCH_YB + Math.sqrt(WELL_R * WELL_R - TRENCH_HW * TRENCH_HW);
/** The hull's top (above the flight plane: the walls rise past the ships) and the Seam's floor, far below. */
export const HULL_Z = 90, FLOOR_Z = -520;
/** The Bellows: a column this wide; its open face looks south down the Seam (a shot must come from within FACE of it). */
export const VENT_R = 70;
const FACE = 0.5;
/** A barrier plate's thickness along the Seam, and a girder's. */
export const PLATE_T = 36, GIRDER_T = 26;
/** A girder's beams: above and below the slot a rolling ship slips through. */
export const GIRDER_SLOT = 16, GIRDER_BEAM = 46;
/** Where the party comes down, at the Seam's south end, flying north. */
export const TRENCH_START = { x: TRENCH_X, y: TRENCH_Y0 + 380, heading: 0 };
/** Seconds in a beat and a bar (the music's 116 BPM). */
const BEAT_S = 60 / BPM, BAR_S = BEAT_S * 4;

/** Whether a point on the plane is in the cut (the Seam or the well). */
export function inCut(x: number, y: number): boolean {
  if (y >= TRENCH_Y0 && y <= TRENCH_YB && Math.abs(x - TRENCH_X) <= TRENCH_HW) return true;
  const dx = x - TRENCH_X, dy = y - WELL_Y;
  return dx * dx + dy * dy <= WELL_R * WELL_R;
}

// ---- difficulty ----------------------------------------------------------------------------------

export interface TrenchTune {
  /** Turrets on the rims, how many beats between each one's shots, a shot's damage, how much of the motion it leads, its scatter. */
  turrets: number;
  every: number;
  dmg: number;
  lead: number;
  spread: number;
  /** Combine fighters in each wave that drops in behind. */
  chasers: number;
  /** The narrowest gap a barrier leaves (wider for a party's wider hull). */
  gap: number;
  /** Beats the Bellows stays open from each bar's downbeat. */
  window: number;
  /** Bars until the cache wakes (more if the party's slowest hull needs them). */
  bars: number;
  /** Girders across the Seam. */
  girders: number;
}

export const TRENCH_TUNE: TrenchTune[] = [
  // EASY
  { turrets: 10, every: 4, dmg: 9, lead: 0.2, spread: 0.12, chasers: 1, gap: 210, window: 1.5, bars: 64, girders: 1 },
  // NORMAL
  { turrets: 14, every: 4, dmg: 13, lead: 0.55, spread: 0.07, chasers: 2, gap: 160, window: 1, bars: 52, girders: 2 },
  // HARD
  { turrets: 18, every: 2, dmg: 14, lead: 0.8, spread: 0.05, chasers: 3, gap: 130, window: 0.75, bars: 46, girders: 3 },
  // ACE
  { turrets: 22, every: 2, dmg: 17, lead: 1, spread: 0.035, chasers: 4, gap: 110, window: 0.5, bars: 42, girders: 3 },
];

// ---- the layout ------------------------------------------------------------------------------------

export interface Barrier {
  kind: 'plate' | 'girder';
  /** Its middle along the Seam, and its thickness. */
  y: number;
  t: number;
  /** The solid spans across the Seam ([x0, x1] each; a girder's one spans the whole width). */
  solids: [number, number][];
  /** A plate's gap (the way through), and the height its top stands at (it rises from the floor). */
  gap: [number, number];
  top: number;
  /** A girder can be shot apart. */
  hp: number;
  hpMax: number;
  alive: boolean;
}

export interface Turret {
  x: number;
  y: number;
  /** -1 on the west rim, 1 on the east, 0 on the well's rim. */
  side: number;
  /** Which beats it fires on (its beat number plus this, modulo the tune's `every`). */
  phase: number;
  hp: number;
  alive: boolean;
  /** Where its guns point (the stack's yaw), and the flash of its last shot. */
  inst: StackInstance;
  flash: number;
}

export interface TrenchLayout {
  barriers: Barrier[];
  turrets: Turret[];
}

/** The Seam's hazards, the same on every machine from the same difficulty and gap. */
export function buildLayout(seed: number, diff: number, gap: number, model: StackModel): TrenchLayout {
  const tune = TRENCH_TUNE[diff] ?? TRENCH_TUNE[D_NORMAL];
  const rnd = mulberry32(seed * 7 + 13 + diff * 1009);
  const barriers: Barrier[] = [];
  const W0 = TRENCH_X - TRENCH_HW, W1 = TRENCH_X + TRENCH_HW;
  const g = clamp(gap, 60, TRENCH_HW * 2 - 40);
  // Hazards from a little way in to short of the well: plates, and the tune's girders spread among them.
  const first = TRENCH_Y0 + 1300, last = TRENCH_YB - 650;
  const ys: number[] = [];
  for (let y = first; y < last; y += 470 + rnd() * 230) ys.push(Math.round(y));
  const girderAt = new Set<number>();
  for (let k = 0; k < tune.girders && ys.length > 2; k++) girderAt.add(Math.floor(((k + 1) / (tune.girders + 1)) * ys.length));
  let lastMid = TRENCH_X;
  ys.forEach((y, i) => {
    if (girderAt.has(i)) {
      barriers.push({ kind: 'girder', y, t: GIRDER_T, solids: [[W0, W1]], gap: [TRENCH_X, TRENCH_X], top: GIRDER_SLOT + GIRDER_BEAM, hp: 260, hpMax: 260, alive: true });
      return;
    }
    // The gap wanders from side to side, never further from the last than a light hull can slip in the spacing.
    const room = W1 - W0 - g;
    let mid: number;
    const roll = rnd();
    if (room < 30) mid = TRENCH_X;
    else if (roll < 0.38) mid = W0 + g / 2 + rnd() * room * 0.2;
    else if (roll < 0.76) mid = W1 - g / 2 - rnd() * room * 0.2;
    else mid = TRENCH_X + (rnd() - 0.5) * room * 0.3;
    // (Never the same side twice running when there is room: a slalom.)
    if (room >= 30 && Math.abs(mid - lastMid) < room * 0.25) mid = lastMid < TRENCH_X ? W1 - g / 2 - rnd() * room * 0.15 : W0 + g / 2 + rnd() * room * 0.15;
    mid = clamp(mid, W0 + g / 2, W1 - g / 2);
    lastMid = mid;
    const g0 = Math.round(mid - g / 2), g1 = Math.round(mid + g / 2);
    const solids: [number, number][] = [];
    if (g0 - W0 > 4) solids.push([W0, g0]);
    if (W1 - g1 > 4) solids.push([g1, W1]);
    barriers.push({ kind: 'plate', y, t: PLATE_T, solids, gap: [g0, g1], top: 30 + Math.round(rnd() * 50), hp: 0, hpMax: 0, alive: true });
  });
  // Turrets: along both rims (alternating, a little apart), and the rest round the well.
  const turrets: Turret[] = [];
  const rim = Math.max(2, Math.round(tune.turrets * 0.75)), well = tune.turrets - rim;
  for (let k = 0; k < rim; k++) {
    const side = k % 2 ? 1 : -1;
    const y = Math.round(TRENCH_Y0 + 1000 + ((k + 0.5) / rim) * (TRENCH_LEN - 1300) + (rnd() - 0.5) * 120);
    turrets.push(makeTurret(TRENCH_X + side * (TRENCH_HW + 14), y, side, k, model));
  }
  for (let k = 0; k < well; k++) {
    // Round the far side of the well (the near side is where the Seam comes in).
    const a = -1.9 + (k + 0.5) / well * 3.8;
    turrets.push(makeTurret(TRENCH_X + Math.sin(a) * (WELL_R + 14), WELL_Y + Math.cos(a) * (WELL_R + 14), 0, rim + k, model));
  }
  return { barriers, turrets };
}

function makeTurret(x: number, y: number, side: number, k: number, model: StackModel): Turret {
  const inst = makeInstance(model, 0);
  inst.x = x; inst.y = y; inst.z = HULL_Z;
  inst.scale = 2.8;
  inst.yaw = side < 0 ? Math.PI / 2 : side > 0 ? -Math.PI / 2 : Math.atan2(TRENCH_X - x, WELL_Y - y);
  return { x, y, side, phase: (k * 3) % 4, hp: 150, alive: true, inst, flash: 0 };
}

/** A rim turret: a squat armoured base and a turned head with two barrels (nose toward +y). Code-painted. */
export function buildTurretModel(): StackModel {
  const W = 15, L = 17, H = 9;
  const c = new StackCanvas(W, L, H);
  const cx = (W - 1) / 2, cy = 7;
  const BASE = 0, DARK = 1, HEAD = 2, BARREL = 3, LAMP = 4, HAZ = 5;
  for (let z = 0; z < 3; z++)
    for (let y = 0; y < L; y++)
      for (let x = 0; x < W; x++) {
        const r = Math.hypot(x - cx, y - cy);
        if (r <= 6.8 - z * 0.6) c.set(x, y, z, z === 2 && ((x + y) & 3) === 0 ? HAZ : z === 0 ? DARK : BASE);
      }
  for (let z = 3; z < 7; z++)
    for (let y = 0; y < L; y++)
      for (let x = 0; x < W; x++) {
        const r = Math.hypot(x - cx, (y - cy) * 1.15);
        if (r <= 4.6 - (z - 3) * 0.5) c.set(x, y, z, z === 6 ? DARK : HEAD);
      }
  for (const bx of [cx - 1.5, cx + 1.5])
    for (let y = cy + 2; y < L; y++) c.set(Math.round(bx), y, 4, y >= L - 1 ? LAMP : BARREL);
  c.set(Math.round(cx), cy - 3, 6, LAMP);
  return new StackModel('trench_turret', c, {
    colors: [0x5a5e68, 0x2e3038, 0x7c8290, 0x3a3c44, 0xff5a3a, 0xe0b040],
    emissive: [LAMP],
    pivot: [W / 2, cy, 0],
  });
}

// ---- the run -----------------------------------------------------------------------------------------

/** What the trench needs of a World that is not its public face. */
export interface TrenchHooks {
  damage(s: Ship, dmg: number, x: number, y: number, z: number, attacker: Ship | null, pen?: number): void;
  hear(pilot: Pilot, name: SfxName, o?: SfxOpts): void;
  sparks(x: number, y: number, z: number, n: number, kind: 'spark' | 'dust'): void;
  explode(x: number, y: number, z: number, size: number): void;
  /** The music's beat now (the world's transport). */
  beat(): number;
  /** The phantom ship the rim guns' shots belong to (never in the world's list: it cannot be hit). */
  gunner(): Ship;
  climb(): void;
}

/** The run's phases: not in the Seam, flying it, the ward falling (the Bellows hit), the cache woken. */
export const TR_NONE = 0, TR_RUN = 1, TR_WON = 2, TR_LOST = 3;
/** Seconds the ward takes to fall, or the cache to wake, before the Spindle throws the party clear. */
export const WON_T = 5.5, LOST_T = 3.5;

/** The run on the sector wire: phase, bars left, difficulty, gap, turrets standing (bits), girders standing (bits), who hit the Bellows (pilot id + 1), the run's number. */
export type TrenchWire = number[];

export class Trench {
  phase = TR_NONE;
  /** In the Seam: this sector is the trench surface. */
  active = false;
  /** A run from the flight sim's page or the console: no story waits on it. */
  practice = false;
  diff = D_NORMAL;
  gap = 160;
  barsLeft = 0;
  barsTotal = 0;
  layout: TrenchLayout = { barriers: [], turrets: [] };
  /** Seconds into the present phase (the ward's fall, the cache's waking). */
  t = 0;
  /** Who hit the Bellows (and where), for the spectacle and the guests. */
  hitBy: Pilot | null = null;
  hitById = 0;
  /** Fighter waves sent in so far. */
  waves = 0;
  /** The HUD's count to the next opening: 3, 2, 1, 0 (NOW); and the beat it was last said on. */
  count = -1;
  private countBeat = -1;
  /** The last whole beat and bar seen (turret volleys, the countdown). */
  private lastBeat = -1;
  private lastBar = -1;
  /** A shot that met the shut Bellows, for the HUD's flash ("SHUT"). */
  shutFlash = 0;
  /** The Bellows has been hit this session: the ward is down (the hull in space shows it so). */
  wardDown = false;
  /** A run's number (a guest rebuilds its layout when it changes). */
  run = 0;
  /** The story's beat is the Seam (single player): being shot down ends the run (the beat goes back to waiting). */
  private storyRun = false;
  /** The story's retry count as the run began (story.ts retry): it changes when Razz is shot down on the run. */
  private storyTry = 0;
  private turretModel: StackModel;
  private scrape = new Map<Ship, number>();
  private said = new Map<string, number>();

  constructor(private w: World, private h: TrenchHooks) {
    this.turretModel = buildTurretModel();
  }

  get tune(): TrenchTune {
    return TRENCH_TUNE[this.diff] ?? TRENCH_TUNE[D_NORMAL];
  }

  /** Where the music is in its bar (0..4 beats). */
  inBar(): number {
    const b = this.h.beat();
    return b - Math.floor(b / 4) * 4;
  }

  /** The Bellows' shutter is open: from each bar's downbeat for the tune's window. */
  get open(): boolean {
    return this.phase === TR_RUN && this.inBar() < this.tune.window;
  }

  /** How far open the shutter is (0..1), easing at both ends of the window (drawn; the hit test is `open`). */
  get openness(): number {
    if (this.phase === TR_WON) return 1;
    if (this.phase !== TR_RUN) return 0;
    const k = this.inBar(), win = this.tune.window, edge = Math.min(0.12, win * 0.25);
    if (k < win) return clamp(Math.min(k / edge + 0.35, (win - k) / edge), 0, 1);
    return 0;
  }

  /** The party's widest and slowest hulls set the barriers' gaps and the clock. */
  private partyGap(): number {
    let r = 0;
    for (const q of this.w.pilots) r = Math.max(r, q.ship.rad);
    return Math.max(this.tune.gap, Math.round(r * 2 + 50));
  }

  private partyBars(): number {
    let slow = Infinity;
    for (const q of this.w.pilots) slow = Math.min(slow, topSpeed(q.ship.def));
    const run = (TRENCH_LEN + WELL_R) / Math.max(20, slow * 0.8);
    const need = Math.ceil((run / BAR_S) * 1.35) + 10;
    // (Corwin's recorder knows the Seam: on the story's run with it aboard, his line is in the nav and the clock has eight bars more.)
    const corwin = !this.w.mirror && this.w.story.active && this.w.story.current?.trigger === 'trench' && this.w.story.flags.has('hive:proof') ? 8 : 0;
    return Math.ceil(Math.max(this.tune.bars, need) / 4) * 4 + corwin;
  }

  /** The party has come down into the Seam (the host): lay it out and start the clock. */
  begin(diff: number): void {
    this.active = true;
    this.diff = diff;
    this.gap = this.partyGap();
    this.barsTotal = this.barsLeft = this.partyBars();
    this.run++;
    this.layout = buildLayout(this.run, this.diff, this.gap, this.turretModel);
    this.phase = TR_RUN;
    this.t = 0;
    this.hitBy = null;
    this.hitById = 0;
    this.waves = 0;
    this.count = -1;
    this.countBeat = -1;
    this.lastBeat = Math.floor(this.h.beat());
    this.lastBar = Math.floor(this.h.beat() / 4);
    this.scrape.clear();
    this.storyRun = !this.w.mirror && this.w.story.active && this.w.story.current?.trigger === 'trench';
    this.storyTry = this.w.story.retries;
    this.w.say(`THE CACHE WAKES IN ${this.barsLeft} BARS`, hex(0xff7a3a));
  }

  /** Out of the Seam (any other sector loaded). */
  end(): void {
    this.active = false;
    this.phase = TR_NONE;
    this.practice = false;
    this.layout = { barriers: [], turrets: [] };
    this.count = -1;
    // (Nor are the run's ships held on to once it is behind the party.)
    this.scrape.clear();
    this.hitBy = null;
  }

  /** The run as the host has it, for the sector wire. */
  wire(): TrenchWire | undefined {
    if (!this.active) return undefined;
    let tm = 0, gm = 0;
    this.layout.turrets.forEach((t, k) => { if (t.alive && k < 30) tm |= 1 << k; });
    this.layout.barriers.filter((b) => b.kind === 'girder').forEach((b, k) => { if (b.alive) gm |= 1 << k; });
    return [this.phase, this.barsLeft, this.diff, this.gap, tm, gm, this.hitById, this.run, this.barsTotal];
  }

  /** A guest: the host's run (laid out again when it is a new one). */
  mirror(wr: TrenchWire | undefined, inTrench: boolean): void {
    if (!wr || !inTrench) { if (this.active && !inTrench) this.end(); return; }
    const [phase, bars, diff, gap, tm, gm, hit, run, total] = wr;
    if (!this.active || run !== this.run || diff !== this.diff || gap !== this.gap) {
      this.active = true;
      this.diff = diff;
      this.gap = gap;
      this.run = run;
      this.layout = buildLayout(run, diff, gap, this.turretModel);
      this.lastBeat = Math.floor(this.h.beat());
    }
    if (phase !== this.phase) { this.phase = phase; this.t = 0; }
    if (phase === TR_WON) this.wardDown = true;
    this.barsLeft = bars;
    this.barsTotal = total ?? bars;
    this.layout.turrets.forEach((t, k) => { if (k < 30) { const up = (tm & (1 << k)) !== 0; if (t.alive && !up) this.h.explode(t.x, t.y, HULL_Z, 0.5); t.alive = up; } });
    this.layout.barriers.filter((b) => b.kind === 'girder').forEach((b, k) => { const up = (gm & (1 << k)) !== 0; if (b.alive && !up) this.breakGirder(b, false); b.alive = up; });
    this.hitById = hit;
  }

  // ---- every frame --------------------------------------------------------------------------------

  update(dt: number): void {
    if (!this.active) return;
    this.t += dt;
    this.shutFlash = Math.max(0, this.shutFlash - dt);
    for (const t of this.layout.turrets) t.flash = Math.max(0, t.flash - dt * 4);
    // The walls and the barriers hold everyone (a guest flies only its own ship: `containOwn`).
    if (!this.w.mirror) for (const s of this.w.ships) if (s.alive && !s.stowed) this.contain(s, dt);
    this.countdownHud();
    if (this.w.mirror) { this.aimTurrets(); return; }
    const beat = Math.floor(this.h.beat()), bar = Math.floor(this.h.beat() / 4);
    // Shot down on the story's run: the beat goes back to waiting for Razz (story.ts retry), and the Spindle throws Razz clear.
    if (this.phase === TR_RUN && this.storyRun && !this.practice && (this.w.story.current?.trigger !== 'trench' || this.w.story.retries !== this.storyTry)) {
      this.phase = TR_LOST;
      this.t = 0;
      this.w.say('SHOT DOWN IN THE SEAM - THE SPINDLE THROWS YOU CLEAR', hex(0xff3b3b));
    }
    if (this.phase === TR_RUN) {
      if (beat !== this.lastBeat) this.volley(beat);
      if (bar !== this.lastBar && this.lastBar >= 0) this.tickBar();
      this.sendWaves();
      this.steerChasers(dt);
      this.shots();
    } else if (this.phase === TR_WON) {
      this.wardFalling(dt);
      if (this.t > WON_T) { this.phase = TR_NONE; this.h.climb(); }
    } else if (this.phase === TR_LOST) {
      if (this.t > LOST_T) { this.phase = TR_NONE; this.h.climb(); }
    }
    this.lastBeat = beat;
    this.lastBar = bar;
    this.aimTurrets();
  }

  /** A guest flies its own ship: the walls hold it here too, so the host's push-back never fights its prediction. */
  containOwn(s: Ship, dt: number): void {
    if (this.active && s.alive) this.contain(s, dt, true);
  }

  /** The 3, 2, 1, NOW count to the next opening, said on each beat of the bar's last three (and the opening). */
  private countdownHud(): void {
    if (this.phase !== TR_RUN) { this.count = -1; return; }
    const b = this.h.beat(), whole = Math.floor(b), k = this.inBar();
    const next = this.open ? 0 : Math.ceil(4 - k);
    if (next > 3) { this.count = -1; return; }
    if (whole !== this.countBeat && next !== this.count) {
      this.countBeat = whole;
      this.count = next;
      // Only a pilot near enough to the well to use it hears the count.
      for (const q of this.w.pilots) {
        if (q !== this.w.local && !(!this.w.mirror && q === this.w.host)) continue;
        if (q.ship.y < WELL_Y - WELL_R - 2600) continue;
        this.h.hear(q, next === 0 ? 'lockOn' : 'bCountdown', { pitch: next === 0 ? 1 : 0.9 + (3 - next) * 0.08 });
      }
    } else if (next !== this.count && next === 0) this.count = 0;
  }

  /** A bar went by: one less until the cache wakes. */
  private tickBar(): void {
    this.barsLeft = Math.max(0, this.barsLeft - 1);
    const n = this.barsLeft;
    if (n > 0 && (n % 8 === 0 || n <= 4)) this.w.say(`THE CACHE WAKES IN ${n} BAR${n === 1 ? '' : 'S'}`, n <= 8 ? hex(0xff5a3a) : hex(0xff9a5a));
    if (n === 0) this.woke();
  }

  /** The cache woke before the Bellows was hit: Halvarn has it, and the Spindle throws everyone clear. */
  private woke(): void {
    this.phase = TR_LOST;
    this.t = 0;
    this.w.say('THE CACHE IS AWAKE - THE WARD HOLDS', hex(0xff3b3b));
    for (const q of this.w.pilots) this.h.hear(q, 'missionFail');
    if (!this.practice) this.w.story.onEvent('woke');
  }

  /** The Bellows was hit while it was open: the ward falls. */
  private vent(by: Pilot | null, x: number, y: number): void {
    this.phase = TR_WON;
    this.wardDown = true;
    this.t = 0;
    this.hitBy = by;
    this.hitById = by ? by.id + 1 : 0;
    this.h.explode(x, y, 0, 1.4);
    this.w.say(`${by ? `${by.name} HIT THE BELLOWS` : 'THE BELLOWS IS HIT'} - THE WARD IS FALLING`, hex(0x6ff3ff));
    for (const q of this.w.pilots) this.h.hear(q, 'objective');
    // The Combine fighters still in the Seam break off: the Spindle is coming apart round them.
    for (const s of this.w.ships) if (s.alive && s.tag === 'trench') s.target = null;
    if (!this.practice) this.w.story.onEvent('vent');
  }

  /** The ward coming down: the well blowing out, the vent's column bursting up through it. */
  private wardFalling(dt: number): void {
    const n = Math.min(3, Math.floor(this.t * 3) - Math.floor((this.t - dt) * 3));
    for (let k = 0; k < n; k++) {
      const a = this.w.rnd() * TAU, r = this.w.rnd() * WELL_R * 0.8;
      this.h.explode(TRENCH_X + Math.sin(a) * r, WELL_Y + Math.cos(a) * r, -40, 0.6 + this.w.rnd() * 0.8);
    }
  }

  // ---- walls and barriers ----------------------------------------------------------------------------

  /**
   * Hold a ship inside the cut: the Seam's walls (by how far her hull reaches across, so a long one
   * yawed across it scrapes), the well's round wall, the closed south end; then the barriers in her way
   * and the Bellows' column. A hard contact scrapes her (shields first), and a long hull is nudged back
   * onto the Seam's axis so she is never wedged.
   */
  private contain(s: Ship, dt: number, own = false): void {
    const sh = Math.sin(s.heading), ch = Math.cos(s.heading);
    // Her points: the middle and toward each end (a long hull is a chain of circles).
    const reach = s.half * 0.82, r = s.rad;
    let hard = 0;
    for (let k = -1; k <= 1; k++) {
      const px = s.x + sh * reach * k, py = s.y + ch * reach * k;
      let ox = 0, oy = 0;
      // Where she may be: the Seam (run on up to the well's middle, all of it inside the well) or the well.
      const lo = TRENCH_X - TRENCH_HW + r, hi = TRENCH_X + TRENCH_HW - r, y0 = TRENCH_Y0 + r;
      const dx = px - TRENCH_X, dy = py - WELL_Y, d = Math.hypot(dx, dy) || 0.01, lim = Math.max(10, WELL_R - r);
      const inSeam = px >= lo && px <= hi && py >= y0 && py <= WELL_Y;
      if (!inSeam && d > lim) {
        // Out: back to the nearer of the two.
        const rx = clamp(px, lo, hi), ry = clamp(py, y0, WELL_Y), cr = Math.hypot(rx - px, ry - py);
        if (cr <= d - lim) { ox = rx - px; oy = ry - py; }
        else { ox = (dx / d) * (lim - d); oy = (dy / d) * (lim - d); }
      }
      if (ox || oy) {
        s.x += ox; s.y += oy;
        const l = Math.hypot(ox, oy), nx = ox / l, ny = oy / l;
        const vn = s.vx * nx + s.vy * ny;
        if (vn < 0) { s.vx -= vn * nx * 1.3; s.vy -= vn * ny * 1.3; hard = Math.max(hard, -vn); }
        // A long hull is turned back along the Seam rather than left wedged across it.
        if (k !== 0 && s.half > 60) {
          const want = py < TRENCH_YB ? (ch >= 0 ? 0 : Math.PI) : s.heading;
          s.angVel += clamp(Math.atan2(Math.sin(want - s.heading), Math.cos(want - s.heading)), -1, 1) * dt * 2;
        }
      }
    }
    // The barriers: a plate's solid spans, a girder's whole width (a barrel roll goes through the slot).
    const rolling = !!s.pilot?.maneuver && s.pilot.maneuver.kind === 'roll';
    for (const b of this.layout.barriers) {
      if (!b.alive || Math.abs(s.y - b.y) > s.half + r + b.t) continue;
      if (b.kind === 'girder' && (rolling || (!s.pilot && s.cls < C_FRIGATE))) continue;
      for (const [x0, x1] of b.solids) {
        for (let k = -1; k <= 1; k++) {
          const px = s.x + sh * reach * k, py = s.y + ch * reach * k;
          const qx = clamp(px, x0, x1), qy = clamp(py, b.y - b.t / 2, b.y + b.t / 2);
          const dx = px - qx, dy = py - qy, d2 = dx * dx + dy * dy;
          if (d2 >= r * r) continue;
          const d = Math.sqrt(d2) || 0.01;
          // Inside the plate itself: out the way she came (back along the Seam).
          const nx = d2 > 0.0001 ? dx / d : 0, ny = d2 > 0.0001 ? dy / d : (s.vy > 0 ? -1 : 1);
          const push = r - (d2 > 0.0001 ? d : 0);
          s.x += nx * push; s.y += ny * push;
          const vn = s.vx * nx + s.vy * ny;
          if (vn < 0) { s.vx -= vn * nx * 1.4; s.vy -= vn * ny * 1.4; hard = Math.max(hard, -vn * 1.5); }
        }
      }
    }
    // The Bellows' column.
    {
      const dx = s.x - TRENCH_X, dy = s.y - WELL_Y, d = Math.hypot(dx, dy), lim = VENT_R + r;
      if (d < lim && d > 0.01) {
        s.x += (dx / d) * (lim - d); s.y += (dy / d) * (lim - d);
        const vn = (s.vx * dx + s.vy * dy) / d;
        if (vn < 0) { s.vx -= (vn * dx / d) * 1.3; s.vy -= (vn * dy / d) * 1.3; hard = Math.max(hard, -vn); }
      }
    }
    if (own || this.w.mirror || hard < 35) return;
    // A scrape, not more often than every third of a second: shields first.
    const last = this.scrape.get(s) ?? -1;
    if (this.w.time - last < 0.33) return;
    this.scrape.set(s, this.w.time);
    const dmg = (s.hullMax + s.shieldMax) * clamp(hard / 2400, 0.012, 0.12);
    this.h.damage(s, dmg, s.x, s.y, 0, null, 0.3);
    this.h.sparks(s.x, s.y, 0, 10, 'spark');
    if (s.pilot && this.once(`scrape${s.pilot.id}`, 6)) this.w.tell(s.pilot, 'SCRAPING THE SEAM', hex(0xff9a5a));
  }

  // ---- shots: the walls, the barriers, the turrets, the Bellows ---------------------------------------

  private shots(): void {
    const bolts = this.w.bolts, g = this.h.gunner();
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      if (b.life <= 0) continue;
      // A rim gun's shot levels out on the flight plane.
      if (b.owner === g && b.z <= 0) { b.z = 0; b.vz = 0; }
      const byPilot = b.by ?? b.owner.pilot;
      // The Bellows: a pilot's shot at its column.
      const dx = b.x - TRENCH_X, dy = b.y - WELL_Y, d = Math.hypot(dx, dy);
      if (d < VENT_R + 6) {
        bolts.splice(i, 1);
        if (b.missile) this.h.explode(b.x, b.y, 0, 0.7);
        const face = -dy / Math.max(1, d) > FACE;
        if (byPilot && this.phase === TR_RUN && face && this.open) this.vent(byPilot, b.x, b.y);
        else {
          this.h.sparks(b.x, b.y, 0, 5, 'spark');
          if (byPilot && face && this.phase === TR_RUN) {
            this.shutFlash = 0.5;
            if (this.once(`shut${byPilot.id}`, 3)) this.w.tell(byPilot, 'THE BELLOWS IS SHUT - WAIT FOR THE DOWNBEAT', hex(0xff9a5a));
          } else if (byPilot && !face && this.phase === TR_RUN && this.once(`face${byPilot.id}`, 4)) this.w.tell(byPilot, 'ARMOURED - HIT ITS FACE FROM DOWN THE SEAM', hex(0xff9a5a));
        }
        continue;
      }
      // A turret on the rim: a pilot's shot at the wall where it stands.
      let gone = false;
      if (byPilot) for (const t of this.layout.turrets) {
        if (!t.alive || Math.abs(b.x - t.x) > 30 || Math.abs(b.y - t.y) > 30) continue;
        t.hp -= b.dmg;
        this.h.sparks(b.x, b.y, 0, 4, 'spark');
        if (t.hp <= 0) { t.alive = false; this.h.explode(t.x, t.y, HULL_Z, 0.6); if (this.once(`tk${byPilot.id}`, 2)) this.w.tell(byPilot, 'RIM GUN DOWN', hex(0x9ad8ff)); }
        gone = true;
        break;
      }
      if (!gone) for (const br of this.layout.barriers) {
        if (!br.alive || Math.abs(b.y - br.y) > br.t / 2) continue;
        if (!br.solids.some(([x0, x1]) => b.x >= x0 && b.x <= x1)) continue;
        if (br.kind === 'girder' && byPilot) {
          br.hp -= b.dmg;
          if (br.hp <= 0) this.breakGirder(br, true);
        }
        this.h.sparks(b.x, b.y, 0, 4, br.kind === 'girder' ? 'spark' : 'dust');
        gone = true;
        break;
      }
      // Into a wall (a shot fired at the rim from below comes down past it: those from above the plane fly on).
      if (!gone && Math.abs(b.z) < 30 && !inCut(b.x, b.y)) { this.h.sparks(b.x, b.y, 0, 3, 'dust'); gone = true; }
      if (gone) { bolts.splice(i, 1); if (b.missile) this.h.explode(b.x, b.y, 0, 0.7); }
    }
  }

  private breakGirder(b: Barrier, host: boolean): void {
    b.alive = false;
    for (let k = 0; k < 4; k++) this.h.explode(TRENCH_X - TRENCH_HW + (k + 0.5) * (TRENCH_HW / 2), b.y, GIRDER_SLOT + 10, 0.5);
    if (host && this.once('girder', 1)) this.w.say('GIRDER DOWN', hex(0x9ad8ff));
  }

  // ---- the rim guns ------------------------------------------------------------------------------------

  /** A beat went by: the turrets whose beat it is fire at the nearest pilot in reach (down the Seam). */
  private volley(beat: number): void {
    const tune = this.tune, g = this.h.gunner();
    for (const t of this.layout.turrets) {
      if (!t.alive || ((beat + t.phase) % tune.every) !== 0) continue;
      let best: Ship | null = null, bd = 1300;
      for (const q of this.w.pilots) {
        const s = q.ship;
        if (!s.alive || s.stowed || s.cloaked) continue;
        const d = Math.hypot(s.x - t.x, s.y - t.y);
        if (d < bd) { bd = d; best = s; }
      }
      if (!best) continue;
      const speed = 560, lt = (bd / speed) * tune.lead;
      const ax = best.x + best.vx * lt, ay = best.y + best.vy * lt;
      const a = Math.atan2(ax - t.x, ay - t.y) + (this.w.rnd() - 0.5) * 2 * tune.spread;
      // From the turret's lip on the rim, down to the flight plane by the time it is in the Seam.
      const sx = t.x + Math.sin(a) * 26, sy = t.y + Math.cos(a) * 26, flight = Math.max(0.15, bd / speed);
      g.x = t.x; g.y = t.y;
      this.w.bolts.push({
        x: sx, y: sy, z: HULL_Z, vx: Math.sin(a) * speed, vy: Math.cos(a) * speed, vz: -HULL_Z / Math.min(flight, 0.5), life: 2.6,
        dmg: tune.dmg, pen: 0.1, thick: true, len: 0.05, owner: g, core: hex(0xffe0b0), glow: hex(0xff7a2f), missile: null, target: null, k: 3,
      });
      t.flash = 1;
      t.inst.yaw = a;
      for (const q of this.w.pilots) if (Math.hypot(q.ship.x - t.x, q.ship.y - t.y) < 900) this.h.hear(q, 'cannon', { x: t.x, y: t.y, size: 60 });
    }
  }

  /** Each turret's head follows the nearest pilot between shots. */
  private aimTurrets(): void {
    for (const t of this.layout.turrets) {
      if (!t.alive) continue;
      let best: Ship | null = null, bd = 1600;
      for (const q of this.w.pilots) {
        const d = Math.hypot(q.ship.x - t.x, q.ship.y - t.y);
        if (q.ship.alive && d < bd) { bd = d; best = q.ship; }
      }
      if (best) t.inst.yaw = Math.atan2(best.x - t.x, best.y - t.y);
    }
  }

  // ---- the Combine's fighters --------------------------------------------------------------------------

  /** Fighters drop in behind the party: as the run starts, past the halfway mark, and in the well. */
  private sendWaves(): void {
    let lead = -Infinity, tail = Infinity;
    for (const q of this.w.pilots) if (q.ship.alive) { lead = Math.max(lead, q.ship.y); tail = Math.min(tail, q.ship.y); }
    if (lead === -Infinity) return;
    const marks = [this.t > 5 ? -Infinity : Infinity, TRENCH_Y0 + TRENCH_LEN * 0.5, TRENCH_YB + 200];
    if (this.waves >= marks.length || lead < marks[this.waves]) return;
    this.waves++;
    const party = this.w.pilots.length;
    const n = this.tune.chasers + Math.max(0, party - 1) - (this.waves === 3 ? 1 : 0);
    if (n <= 0) return;
    const by = Math.max(TRENCH_Y0 + 80, Math.min(TRENCH_YB - 100, tail - 900));
    for (let k = 0; k < n; k++) {
      const x = TRENCH_X + (k - (n - 1) / 2) * 70;
      const s = this.w.placeShip(this.w.makeShip(R_HELIOS, C_FIGHTER, 3 /* ROLE_PIRATE */), x, by - (k % 2) * 90, 0);
      s.tag = 'trench';
      s.label = 'COMBINE INTERCEPTOR (FIGHTER)';
      s.committed = true;
      s.vy = 120;
      let tgt: Ship | null = null, td = Infinity;
      for (const q of this.w.pilots) if (q.ship.alive && Math.abs(q.ship.y - by) < td) { td = Math.abs(q.ship.y - by); tgt = q.ship; }
      s.target = tgt;
    }
    this.w.say(this.waves === 1 ? 'COMBINE INTERCEPTORS DROPPING IN BEHIND YOU' : 'MORE INTERCEPTORS IN THE SEAM', hex(0xff3b3b));
  }

  /** The fighters know the Seam: each eases toward the gap of the next barrier ahead of her. */
  private steerChasers(dt: number): void {
    for (const s of this.w.ships) {
      if (!s.alive || s.pilot || s.y > TRENCH_YB) continue;
      const fwd = s.vy >= 0 ? 1 : -1;
      let next: Barrier | null = null;
      for (const b of this.layout.barriers) {
        if (!b.alive || b.kind !== 'plate') continue;
        const ahead = (b.y - s.y) * fwd;
        if (ahead > 0 && ahead < 420 && (!next || Math.abs(b.y - s.y) < Math.abs(next.y - s.y))) next = b;
      }
      if (!next) continue;
      const mid = (next.gap[0] + next.gap[1]) / 2;
      s.vx += clamp((mid - s.x) * 2.2, -260, 260) * dt;
    }
  }

  private once(key: string, sec: number): boolean {
    const t = this.said.get(key) ?? -1e9;
    if (this.w.time - t < sec) return false;
    this.said.set(key, this.w.time);
    return true;
  }
}
