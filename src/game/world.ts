/**
 * Gameplay: a frontier sector of nine races. The pilot flies an inherited
 * courier, trades between race-owned stations, takes missions, upgrades to
 * bigger hulls at shipyards, and follows Corwin Vann's trail ("The Inheritance").
 *
 * Every ship has a race, a hull class and a role:
 *   merchants haul between stations and flee pirates; patrols guard their
 *   station and punish anyone who provokes them; pirates prey on everyone; the
 *   story spawns a tail, enforcers and the Ashgrave.
 * Standing with each race (-100..100) moves with what the pilot does and sets
 * prices and how patrols treat them. The simulation is 2D on the ecliptic, so
 * every camera view plays the same game.
 */
import { SECTOR, SECTORS, Sector, type StationDef } from '../world/sector';
import { ROCK_CRYSTAL, type Models, type RockModel } from './models';
import { makeInstance, type StackInstance, type StackModel, type StackRenderer } from '../render/stack';
import { Particles } from '../render/particles';
import { hex, shade } from '../render/color';
import { mulberry32 } from '../core/noise';
import { TAU, clamp, damp, wrapAngle } from '../core/math';
import {
  C_DESTROYER, C_FIGHTER, C_FREIGHTER, C_FRIGATE, C_SHUTTLE, C_TRANSPORT, C_CRUISER, C_DREADNOUGHT, C_BATTLECRUISER,
  CLASSES, RACES, R_HELIOS, factionName, modelId, type ClassDef,
} from './races';
import { voxelEngines, voxelModel, voxelSize } from './shipModels';
import { GOODS, G_CONTRABAND, G_MINERALS, G_TECH, G_WEAPONS, Market, ST_DEN, ST_MILITARY, generateMissions, type Mission } from './economy';
import { Story, type StoryHost } from './story';

export const ROLE_PLAYER = 0, ROLE_MERCHANT = 1, ROLE_PATROL = 2, ROLE_PIRATE = 3, ROLE_BOSS = 4;

export class Ship {
  inst: StackInstance;
  def: ClassDef;
  label: string;
  /** Hull geometry (world units): capsule half-length and radius; hardpoints in texels. */
  half: number;
  rad: number;
  length: number;
  guns: number[];
  engines: number[];
  x = 0; y = 0; z = 0;
  vx = 0; vy = 0;
  heading = 0;
  angVel = 0;
  throttle = 0;
  hull: number;
  hullMax: number;
  shield: number;
  shieldMax: number;
  shieldDelay = 0;
  cd1 = 0;
  cd2 = 0;
  gunSide = 0;
  alive = true;
  boost = 1;
  boosting = false;
  // AI
  target: Ship | null = null;
  home: Station | null = null;
  dest: Station | null = null;
  aiTimer = 0;
  orbit = 1;
  fleeing = 0;
  aiSteer = 0;
  aiThrust = 0;
  /** Seconds this lawful ship stays angry at the player after being shot. */
  provoked = 0;
  /** Story tag: 'tail' | 'enforcer' | 'boss' | ''. */
  tag = '';
  /** Index into World.missions for escorted freighters (-1 = none). */
  escortOf = -1;

  constructor(public race: number, public cls: number, public role: number, model: StackModel, id: number) {
    this.def = CLASSES[cls];
    this.inst = makeInstance(model, id);
    this.label = `${RACES[race].name} ${this.def.name}`;
    const mid = modelId(race, cls);
    const [w, l, h] = voxelSize(mid) ?? [16, 46, 10];
    this.length = l;
    this.half = l * 0.42;
    this.rad = Math.max(4, w * 0.36);
    this.guns = [];
    const n = this.def.guns;
    for (let k = 0; k < n; k++) {
      const side = n === 1 ? 0 : k % 2 === 0 ? -1 : 1;
      const row = Math.floor(k / 2), rows = Math.max(1, Math.ceil(n / 2) - 1);
      this.guns.push(side * w * 0.28, l * (0.34 - (0.4 * row) / rows), h * 0.2);
    }
    const e = voxelEngines(mid);
    this.engines = e.length ? e : [0, -l * 0.48, 0];
    this.hullMax = this.hull = this.def.hull;
    this.shieldMax = this.shield = this.def.shield;
  }

  get speed(): number {
    return Math.hypot(this.vx, this.vy);
  }
}

export class Station {
  readonly inst: StackInstance;
  readonly market: Market;
  missions: Mission[] = [];
  missionClock = -1;
  patrolTimer = 0;
  /** Docking range (world units). */
  readonly dockRange: number;

  constructor(readonly def: StationDef, readonly index: number, model: StackModel, id: number, seed: number) {
    this.inst = makeInstance(model, id);
    this.inst.x = def.x;
    this.inst.y = def.y;
    this.inst.z = -(model.height * 0.5 + 14);
    this.market = new Market(def.type, seed);
    this.dockRange = Math.max(60, model.radius * 0.45);
  }

  get x(): number { return this.def.x; }
  get y(): number { return this.def.y; }
  get lawful(): boolean { return this.def.type !== ST_DEN; }
}

/** A jump gate: an upright ring you fly through, linking sectors. */
export interface Gate {
  inst: StackInstance;
  x: number;
  y: number;
  /** Unit vector of the ring's through-axis (ships pass along it). */
  nx: number;
  ny: number;
  links: number[];
}

/** Jump sequence: 0 idle, 1 charging at the gate, 2 transit (screen flash), 3 arriving. */
export interface JumpState {
  phase: number;
  t: number;
  dest: number;
  /** Destination menu open at a hub gate, and its selection. */
  menu: boolean;
  sel: number;
}

export interface Rock {
  inst: StackInstance;
  rm: RockModel;
  x: number; y: number; z: number;
  vx: number; vy: number;
  r: number;
  hp: number;
  size: number;
  spinY: number; spinP: number; spinR: number;
  alive: boolean;
}

interface Bolt {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number;
  dmg: number;
  owner: Ship;
  core: number;
  glow: number;
  missile: StackInstance | null;
  target: Ship | null;
}

export interface Pickup {
  x: number; y: number; z: number;
  vx: number; vy: number;
  value: number;
  /** Commodity granted (-1 = credits only). */
  good: number;
  qty: number;
  t: number;
  inst: StackInstance;
}

export interface Message {
  text: string;
  color: number;
  age: number;
}

const ramp = (...c: number[]) => Uint32Array.from(c.map(hex));
const FIRE = ramp(0xffffff, 0xfff3b0, 0xffd04a, 0xff8a2e, 0xd8432b, 0x7a3a33, 0x4a4040);
const SMOKE = ramp(0x8a8a9a, 0x6a6a7c, 0x4e4e60, 0x383848);
const SPARK = ramp(0xffffff, 0xfff0a0, 0xffb040);
const DUST = ramp(0xb0a898, 0x8a8276, 0x625c54, 0x46423e);
const SALVAGE = ramp(0xffffff, 0x9ff8ff, 0x6ff3ff, 0x2a8aa0);
const MISSILE_SMOKE = ramp(0xffe8a0, 0xc8c8d0, 0x9a9aa8, 0x6c6c7c);
const EXHAUST_COOL = ramp(0xffffff, 0xaef8ff, 0x6fd8ff, 0x3a8fd8, 0x2a4f8a);
const EXHAUST_WARM = ramp(0xffffff, 0xffd080, 0xff7a3a, 0xc23a2a, 0x5a2a2a);

const LASER_PLAYER = [hex(0xfff6c8), hex(0xffb23f)];
const LASER_LAWFUL = [hex(0xd8f4ff), hex(0x3a9aff)];
const LASER_PIRATE = [hex(0xffd0d0), hex(0xff3b3b)];

const ROCK_HP = [22, 60, 130];
/** Distance from the gate's centre to the middle of its frame in the flight plane. */
const GATE_POST = 47;
const GRID = 128;
const GN = SECTOR / GRID;
const C = { gold: hex(0xf2d36b), cyan: hex(0x6ff3ff), red: hex(0xff5d5d), orange: hex(0xff7a3a), white: hex(0xeef2f6), green: hex(0x8fe08a) };

export class World implements StoryHost {
  readonly rnd = mulberry32(1234);
  readonly ships: Ship[] = [];
  readonly rocks: Rock[] = [];
  readonly bolts: Bolt[] = [];
  readonly pickups: Pickup[] = [];
  readonly stations: Station[] = [];
  readonly particles = new Particles(9000);
  readonly messages: Message[] = [];
  player!: Ship;
  credits = 1500;
  kills = 0;
  /** Standing with each race, -100..100 (hostile at -50). */
  readonly standing: number[] = RACES.map((_, i) => (i === R_HELIOS ? 20 : 0));
  /** Cargo hold, units per commodity. */
  readonly cargo: number[] = GOODS.map(() => 0);
  /** Active missions (max 3). */
  readonly missions: Mission[] = [];
  readonly story: Story;
  wave = 1;
  waveKills = 0;
  deadTimer = 0;
  docked: Station | null = null;
  dockPrompt: Station | null = null;
  /** Where the pilot last docked (sector index + station), for respawns. */
  lastDock: Station | null = null;
  private lastDockSector = 0;
  jammed = false;
  time = 0;
  /** Missile lock (hostile ship nearest the cursor). */
  lock: Ship | null = null;
  // Sectors and jump gates.
  sector!: Sector;
  sectorIndex = 0;
  gate!: Gate;
  /** True while the pilot is inside the current gate's ring and slow enough to jump. */
  gatePrompt = false;
  /** Inside the ring but moving too fast for the gate to lock on. */
  gateTooFast = false;
  readonly jump: JumpState = { phase: 0, t: 0, dest: 0, menu: false, sel: 0 };
  private sectorCache = new Map<number, Sector>();
  private routesOpen = SECTORS.map((d) => d.unlockBeat === 0);
  private nextId = 1;
  private tmp = { x: 0, y: 0, z: 0 };
  private steerCmd = { steer: 0, thrust: 0 };
  private grid: number[][] = [];
  private trafficTimer = 2;
  private raidTimer = 35;

  constructor(
    readonly models: Models,
    private stacks: StackRenderer,
  ) {
    for (let i = 0; i < GN * GN; i++) this.grid.push([]);
    // Corwin's courier: a Helios shuttle, launched from Kestrel Haven in Origin Reach.
    this.player = this.makeShip(R_HELIOS, C_SHUTTLE, ROLE_PLAYER);
    this.story = new Story(this);
    this.loadSector(0, false);
    this.lastDock = this.stations[0];
    this.respawnPlayer(false);
    this.say('RAZZMATAZZ LITE - THE INHERITANCE', C.gold);
    this.story.start();
  }

  // ------------------------------------------------------------------------------------------
  // Sectors + jump gates
  // ------------------------------------------------------------------------------------------

  /** Sector data is baked once and kept (nebula fields, asteroid layouts). */
  sectorAt(i: number): Sector {
    let s = this.sectorCache.get(i);
    if (!s) {
      s = new Sector(SECTORS[i]);
      this.sectorCache.set(i, s);
    }
    return s;
  }

  /** Whether the jump route to a sector is open (story progress, as in the original). */
  unlocked(i: number): boolean {
    return i === 0 || this.story.complete || this.story.beat >= SECTORS[i].unlockBeat;
  }

  /**
   * Swap the live sector. The pilot keeps their ship, credits, cargo, standing,
   * contracts and story; everything else (stations, traffic, rocks, shots) is rebuilt.
   */
  loadSector(i: number, viaGate: boolean): void {
    const def = SECTORS[i];
    this.sectorIndex = i;
    this.sector = this.sectorAt(i);
    this.stations.length = 0;
    def.stations.forEach((sd, k) => {
      const model = sd.model === 'den' ? this.models.den : voxelModel(sd.model) ?? this.models.station;
      const st = new Station(sd, k, model, this.id(), def.seed + 9100 + k * 37);
      if (sd.model === 'den') st.inst.z = -14;
      st.inst.yaw = (k * 1.7) % TAU;
      this.stations.push(st);
    });
    this.rocks.length = 0;
    for (const s of this.sector.rocks) this.addRock(s.x, s.y, s.size, null);
    // The rest of this frame's update still queries rocks: index the new ones now.
    this.rebuildGrid();
    // Escorted freighters cannot follow you through the gate.
    for (const s of this.ships) if (s.escortOf >= 0 && this.missions[s.escortOf]) {
      this.missions[s.escortOf].failed = true;
      this.say('ESCORT LEFT BEHIND - CONTRACT FAILED', C.red);
    }
    // Story hunters (the tail, enforcers, the Ashgrave) follow the pilot through the gate.
    const followers = viaGate ? this.ships.filter((s) => s.alive && s.tag && s !== this.player) : [];
    this.ships.length = 0;
    this.ships.push(this.player);
    this.bolts.length = 0;
    this.pickups.length = 0;
    this.particles.clear();
    this.docked = null;
    this.dockPrompt = null;
    this.lock = null;
    this.jammed = false;
    // The gate: the original JumpGateRing, standing upright across the flight plane.
    const g = def.gate;
    const inst = makeInstance(voxelModel('jump_gate') ?? this.models.station, this.id());
    inst.x = g.x; inst.y = g.y; inst.z = 0; inst.yaw = g.yaw;
    this.gate = { inst, x: g.x, y: g.y, nx: Math.cos(g.yaw), ny: -Math.sin(g.yaw), links: g.links };
    this.stacks.setSun(def.sun.travel[0], def.sun.travel[1], def.sun.travel[2]);
    this.stacks.light = def.sun.light;
    // Fresh traffic.
    this.trafficTimer = 2;
    this.raidTimer = viaGate ? 30 - def.threat * 4 : 35;
    for (const st of this.stations) st.patrolTimer = 0.5 + this.rnd() * 3;
    for (let k = 0; k < 5; k++) this.spawnMerchant(true);
    if (viaGate) {
      const p = this.player;
      p.x = g.x + this.gate.nx * 140;
      p.y = g.y + this.gate.ny * 140;
      p.heading = Math.atan2(this.gate.nx, this.gate.ny);
      p.vx = this.gate.nx * 60;
      p.vy = this.gate.ny * 60;
      p.angVel = 0;
      this.say(`ENTERING ${def.name}  -  THREAT ${def.threat}`, def.threat >= 3 ? C.red : C.cyan);
      // They come out of the ring a little behind you.
      followers.forEach((s, k) => {
        const side = (k - (followers.length - 1) / 2) * 70;
        s.x = g.x - this.gate.nx * (260 + k * 50) - this.gate.ny * side;
        s.y = g.y - this.gate.ny * (260 + k * 50) + this.gate.nx * side;
        s.vx = s.vy = 0;
        s.heading = p.heading;
        s.target = p;
        this.ships.push(s);
      });
      if (followers.length)
        this.say(followers.some((s) => s.tag === 'boss') ? 'THE ASHGRAVE FOLLOWED YOU THROUGH THE GATE' : 'HOSTILES FOLLOWED YOU THROUGH THE GATE', C.red);
    }
  }

  /** Ask to jump through the current gate (opens the route menu at hubs). */
  requestJump(): void {
    if (this.jump.phase !== 0 || !this.gatePrompt) return;
    const links = this.gate.links;
    if (links.length > 1) {
      this.jump.menu = true;
      this.jump.sel = Math.max(0, links.findIndex((l) => this.unlocked(l)));
      return;
    }
    this.startJump(links[0]);
  }

  startJump(dest: number): void {
    this.jump.menu = false;
    if (!this.unlocked(dest)) {
      this.say(`ROUTE TO ${SECTORS[dest].name} LOCKED`, C.red);
      return;
    }
    this.jump.phase = 1;
    this.jump.t = 0;
    this.jump.dest = dest;
    this.say(`JUMP DRIVE CHARGING - ${SECTORS[dest].name}`, C.cyan);
  }

  private updateJump(dt: number): void {
    const j = this.jump;
    const p = this.player;
    const gate = this.gate;
    // Inside the ring and slow: offer the jump.
    const dx = p.x - gate.x, dy = p.y - gate.y;
    const along = dx * gate.nx + dy * gate.ny;
    const across = Math.abs(dx * -gate.ny + dy * gate.nx);
    // The ring's opening is ~34 units in radius; its frame spans 34-60 (see GATE_POST).
    const inRing = p.alive && !this.docked && j.phase === 0 && Math.abs(along) < 40 && across < 30;
    this.gatePrompt = inRing && p.speed < 90;
    this.gateTooFast = inRing && p.speed >= 90;
    if (!this.gatePrompt) j.menu = false;
    // Choosing a route: the gate's tractor field holds the ship in the ring.
    if (j.menu) {
      p.vx *= Math.exp(-3 * dt);
      p.vy *= Math.exp(-3 * dt);
    }
    // The ring's field shimmers whenever the pilot is near enough to see it.
    if (Math.abs(dx) + Math.abs(dy) < 1800 && this.rnd() < dt * (j.phase === 1 ? 0 : 26)) {
      const a = this.rnd() * TAU, r = 29 + this.rnd() * 4;
      const ox = -gate.ny * Math.cos(a) * r, oy = gate.nx * Math.cos(a) * r, oz = Math.sin(a) * r;
      this.particles.spawn(gate.x + ox, gate.y + oy, oz, -ox * 0.5, -oy * 0.5, -oz * 0.5, 1.1, 1.2, SALVAGE, 0, 0.8);
    }
    gate.inst.bright = j.phase === 1 ? 1 + Math.min(1, j.t / 2.2) * (0.5 + 0.25 * Math.sin(j.t * 20)) : 1;
    // New routes open as the story advances (announced once).
    for (let i = 0; i < SECTORS.length; i++)
      if (!this.routesOpen[i] && this.unlocked(i)) {
        this.routesOpen[i] = true;
        this.say(`JUMP ROUTE OPEN: ${SECTORS[i].name}`, C.gold);
      }
    if (j.phase === 0) return;
    // Destroyed while the gate spun up: no jump.
    if (!p.alive && j.phase < 3) {
      j.phase = 0;
      j.t = 0;
      return;
    }
    j.t += dt;
    if (j.phase === 1) {
      // Charging: hold the ship in the ring while the gate spins up.
      p.x += (gate.x - p.x) * Math.min(1, dt * 3);
      p.y += (gate.y - p.y) * Math.min(1, dt * 3);
      p.vx *= Math.exp(-4 * dt);
      p.vy *= Math.exp(-4 * dt);
      if (this.particles.count < 8500)
        for (let k = 0; k < 6; k++) {
          const a = this.rnd() * TAU, r = 30 + this.rnd() * 4;
          // Sparks spiral in along the ring plane (vertical, across the through-axis).
          const ox = -gate.ny * Math.cos(a) * r, oy = gate.nx * Math.cos(a) * r, oz = Math.sin(a) * r;
          this.particles.spawn(gate.x + ox, gate.y + oy, oz, -ox * 1.6, -oy * 1.6, -oz * 1.6, 0.6, 1.6, SALVAGE, 0, 0.5);
        }
      if (j.t > 2.2) { j.phase = 2; j.t = 0; }
    } else if (j.phase === 2) {
      if (j.t > 0.55) {
        this.loadSector(j.dest, true);
        j.phase = 3;
        j.t = 0;
      }
    } else if (j.t > 1.1) {
      j.phase = 0;
    }
  }

  private id(): number {
    return this.nextId++;
  }

  say(text: string, color: number): void {
    this.messages.push({ text, color, age: 0 });
    if (this.messages.length > 6) this.messages.shift();
  }

  // ------------------------------------------------------------------------------------------
  // Ships
  // ------------------------------------------------------------------------------------------

  makeShip(race: number, cls: number, role: number): Ship {
    const model = voxelModel(modelId(race, cls)) ?? (role >= ROLE_PIRATE ? this.models.corsair : this.models.player);
    return new Ship(race, cls, role, model, this.id());
  }

  private placeShip(s: Ship, x: number, y: number, heading: number): Ship {
    s.x = clamp(x, 150, SECTOR - 150);
    s.y = clamp(y, 150, SECTOR - 150);
    s.heading = heading;
    s.orbit = this.rnd() < 0.5 ? -1 : 1;
    s.aiTimer = this.rnd() * 2;
    s.inst.x = s.x; s.inst.y = s.y; s.inst.yaw = heading;
    this.ships.push(s);
    return s;
  }

  hostile(a: Ship, b: Ship): boolean {
    if (a === b) return false;
    const pa = a.role >= ROLE_PIRATE, pb = b.role >= ROLE_PIRATE;
    if (pa && pb) return false;
    if (pa || pb) return true;
    if (a.role === ROLE_PLAYER) return b.provoked > 0 || this.standing[b.race] <= -50;
    if (b.role === ROLE_PLAYER) return a.provoked > 0 || this.standing[a.race] <= -50;
    return false;
  }

  /** Distance from a point to the ship's hull capsule (negative = inside). */
  private hullDist(s: Ship, px: number, py: number): number {
    const fx = Math.sin(s.heading), fy = Math.cos(s.heading);
    const dx = px - s.x, dy = py - s.y;
    const t = clamp(dx * fx + dy * fy, -s.half, s.half);
    return Math.hypot(dx - fx * t, dy - fy * t) - s.rad;
  }

  respawnPlayer(lose: boolean): void {
    // Recover at the last station docked in this sector, else at the sector's gate.
    const at = this.lastDock && this.lastDockSector === this.sectorIndex ? this.lastDock : null;
    const name = at ? at.def.name : `${this.sector.name} GATE`;
    if (lose) {
      const lost = Math.floor(this.credits * 0.1);
      this.credits -= lost;
      this.cargo.fill(0);
      this.say(`RECOVERED AT ${name}  -${lost} CR, CARGO LOST`, C.red);
    }
    const p = this.player;
    p.alive = true;
    p.hull = p.hullMax;
    p.shield = p.shieldMax;
    p.boost = 1;
    if (at) {
      p.x = at.x + at.dockRange + 40;
      p.y = at.y;
      p.heading = Math.PI / 2;
    } else {
      p.x = this.gate.x + this.gate.nx * 140;
      p.y = this.gate.y + this.gate.ny * 140;
      p.heading = Math.atan2(this.gate.nx, this.gate.ny);
    }
    p.vx = p.vy = 0;
    p.angVel = 0;
    if (!this.ships.includes(p)) this.ships.unshift(p);
  }

  /** Swap the player into a new hull, keeping position. */
  private setPlayerShip(race: number, cls: number): void {
    const old = this.player;
    const n = this.makeShip(race, cls, ROLE_PLAYER);
    n.x = old.x; n.y = old.y; n.heading = old.heading;
    this.ships[this.ships.indexOf(old)] = n;
    this.player = n;
  }

  // ------------------------------------------------------------------------------------------
  // Asteroids
  // ------------------------------------------------------------------------------------------

  private addRock(x: number, y: number, size: number, from: Rock | null): Rock {
    const list = this.models.rocks[size];
    const rm = list[Math.floor(this.rnd() * list.length)];
    const inst = makeInstance(rm.model, this.id());
    const scale = 0.85 + this.rnd() * 0.3;
    inst.scale = scale;
    inst.yaw = this.rnd() * TAU;
    inst.pitch = this.rnd() * TAU;
    inst.roll = this.rnd() * TAU;
    const drift = from ? 22 : 5;
    const rock: Rock = {
      inst, rm, x, y, z: (this.rnd() - 0.5) * 16,
      vx: (from ? from.vx : 0) + (this.rnd() - 0.5) * drift,
      vy: (from ? from.vy : 0) + (this.rnd() - 0.5) * drift,
      r: rm.radius * scale,
      hp: ROCK_HP[size] * scale,
      size,
      spinY: (this.rnd() - 0.5) * 0.5, spinP: (this.rnd() - 0.5) * 0.4, spinR: (this.rnd() - 0.5) * 0.4,
      alive: true,
    };
    this.rocks.push(rock);
    return rock;
  }

  private rebuildGrid(): void {
    for (const cell of this.grid) cell.length = 0;
    for (let i = 0; i < this.rocks.length; i++) {
      const r = this.rocks[i];
      const gi = clamp(Math.floor(r.x / GRID), 0, GN - 1), gj = clamp(Math.floor(r.y / GRID), 0, GN - 1);
      this.grid[gj * GN + gi].push(i);
    }
  }

  private nearRocks(x: number, y: number, fn: (r: Rock) => boolean | void): void {
    const gi = Math.floor(x / GRID), gj = Math.floor(y / GRID);
    for (let j = gj - 1; j <= gj + 1; j++) {
      if (j < 0 || j >= GN) continue;
      for (let i = gi - 1; i <= gi + 1; i++) {
        if (i < 0 || i >= GN) continue;
        for (const ri of this.grid[j * GN + i]) {
          const r = this.rocks[ri];
          if (r.alive && fn(r) === true) return;
        }
      }
    }
  }

  private updateRocks(dt: number): void {
    for (const r of this.rocks) {
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      if (r.x < 60 || r.x > SECTOR - 60) r.vx = -r.vx * 0.8;
      if (r.y < 60 || r.y > SECTOR - 60) r.vy = -r.vy * 0.8;
      r.x = clamp(r.x, 60, SECTOR - 60);
      r.y = clamp(r.y, 60, SECTOR - 60);
      const i = r.inst;
      i.yaw += r.spinY * dt;
      i.pitch += r.spinP * dt;
      i.roll += r.spinR * dt;
      i.x = r.x; i.y = r.y; i.z = r.z;
      i.flash = Math.max(0, i.flash - dt * 5);
    }
  }

  private damageRock(r: Rock, dmg: number, byPlayer: boolean): void {
    r.hp -= dmg;
    r.inst.flash = 0.5;
    if (r.hp > 0 || !r.alive) return;
    r.alive = false;
    this.debris(r.inst, r.x, r.y, r.z, 26 + r.size * 22, r.vx, r.vy);
    for (let i = 0; i < 14 + r.size * 10; i++) {
      const a = this.rnd() * TAU, sp = 10 + this.rnd() * 40;
      this.particles.spawn(r.x, r.y, r.z, Math.cos(a) * sp, Math.sin(a) * sp, (this.rnd() - 0.5) * 20, 0.9 + this.rnd() * 1.2, 2 + r.size, DUST, 0, 1.4);
    }
    if (r.size > 0) {
      for (let k = 0; k < 2; k++) {
        const a = this.rnd() * TAU;
        this.addRock(r.x + Math.cos(a) * r.r * 0.4, r.y + Math.sin(a) * r.r * 0.4, r.size - 1, r);
      }
    }
    if (!byPlayer) return;
    const crystal = r.rm.kind === ROCK_CRYSTAL;
    const drops = crystal ? 2 : this.rnd() < 0.35 + r.size * 0.15 ? 1 : 0;
    for (let k = 0; k < drops; k++) this.dropPickup(r.x, r.y, r.vx, r.vy, G_MINERALS, crystal ? 3 : 1 + r.size, crystal ? 40 : 0);
  }

  // ------------------------------------------------------------------------------------------
  // Player input
  // ------------------------------------------------------------------------------------------

  control(steer: number, thrust: number, boost: boolean, fire: boolean, missile: boolean, aimX: number, aimY: number, aimValid: boolean): void {
    const p = this.player;
    if (!p.alive || this.docked || this.jump.phase > 0) {
      this.lock = null;
      this.steerCmd.steer = 0;
      this.steerCmd.thrust = 0;
      return;
    }
    p.boosting = boost && p.boost > 0.02 && thrust > 0;
    this.steerCmd.steer = steer;
    this.steerCmd.thrust = thrust;
    // Missile lock: hostile ship nearest the aim point (jammed inside nebulae).
    this.lock = null;
    if (!this.jammed) {
      let best = 130;
      for (const e of this.ships) {
        if (e === p || !this.hostile(p, e) || this.sector.nebulaAt(e.x, e.y) > 70) continue;
        const d = aimValid ? Math.hypot(e.x - aimX, e.y - aimY) : Math.hypot(e.x - p.x, e.y - p.y) * 0.4;
        if (d < best && Math.hypot(e.x - p.x, e.y - p.y) < 750) { best = d; this.lock = e; }
      }
    }
    let ax = Math.sin(p.heading), ay = Math.cos(p.heading);
    if (aimValid) {
      const dx = aimX - p.x, dy = aimY - p.y, l = Math.hypot(dx, dy);
      if (l > 8) { ax = dx / l; ay = dy / l; }
    }
    if (fire && p.cd1 <= 0) {
      p.cd1 = p.def.gunCd;
      this.fireGun(p, ax, ay, 560, p.def.gunDmg, LASER_PLAYER, 0.02);
    }
    if (missile && p.cd2 <= 0) {
      if (p.def.missiles > 0) {
        p.cd2 = 1.1 / p.def.missiles;
        this.fireMissile(p, this.lock);
      } else {
        p.cd2 = 1;
        this.say('NO MISSILE LAUNCHER ON THIS HULL', C.orange);
      }
    }
  }

  // ------------------------------------------------------------------------------------------
  // Docking, trading, shipyard, missions
  // ------------------------------------------------------------------------------------------

  dock(st: Station): void {
    const p = this.player;
    this.docked = st;
    this.lastDock = st;
    this.lastDockSector = this.sectorIndex;
    p.vx = p.vy = 0;
    p.hull = p.hullMax;
    p.shield = p.shieldMax;
    p.boost = 1;
    if (st.missionClock < 0 || this.time - st.missionClock > 90) {
      st.missions = generateMissions(st.index, this.sector.stations, 777 + st.index * 13 + Math.floor(this.time) + this.sectorIndex * 1000, this.sectorIndex);
      st.missionClock = this.time;
    }
    // Deliveries due here.
    for (const m of this.missions) {
      if (m.kind !== 'deliver' || m.done || m.sector !== this.sectorIndex || m.target !== st.index) continue;
      if (this.cargo[m.good] >= m.qty) {
        this.cargo[m.good] -= m.qty;
        this.completeMission(m);
      }
    }
    this.pruneMissions();
    this.say(`DOCKED AT ${st.def.name}`, C.cyan);
  }

  undock(): void {
    const st = this.docked;
    if (!st) return;
    this.docked = null;
    const p = this.player;
    p.x = st.x + Math.sin(p.heading) * (st.dockRange + 20);
    p.y = st.y + Math.cos(p.heading) * (st.dockRange + 20);
  }

  cargoUsed(): number {
    return this.cargo.reduce((a, b) => a + b, 0);
  }

  buy(good: number, qty: number): string {
    const st = this.docked;
    if (!st) return '';
    const price = st.market.buyPrice(good, this.standing[st.def.race]);
    const room = this.player.def.cargo - this.cargoUsed();
    const n = Math.min(qty, st.market.stock[good], room, Math.floor(this.credits / price));
    if (n <= 0) return room <= 0 ? 'HOLD FULL' : st.market.stock[good] <= 0 ? 'SOLD OUT' : 'NOT ENOUGH CREDITS';
    this.credits -= n * price;
    this.cargo[good] += n;
    st.market.stock[good] -= n;
    return `BOUGHT ${n} ${GOODS[good]} FOR ${n * price} CR`;
  }

  sell(good: number, qty: number): string {
    const st = this.docked;
    if (!st) return '';
    const n = Math.min(qty, this.cargo[good]);
    if (n <= 0) return `NO ${GOODS[good]} ABOARD`;
    const reserved = this.missions.filter((m) => m.kind === 'deliver' && !m.done && m.good === good).reduce((a, m) => a + m.qty, 0);
    if (this.cargo[good] - n < reserved) return 'THAT CARGO IS PROMISED TO A CONTRACT';
    const price = st.market.sellPrice(good, this.standing[st.def.race]);
    this.credits += n * price;
    this.cargo[good] -= n;
    st.market.stock[good] += n;
    if (good === G_CONTRABAND && st.def.type === ST_MILITARY) {
      this.adjustStanding(st.def.race, -20, 'CONTRABAND SEIZED');
      return 'CONTRABAND! THE GARRISON TAKES NOTE';
    }
    return `SOLD ${n} ${GOODS[good]} FOR ${n * price} CR`;
  }

  /** Current hull's trade-in value. */
  tradeIn(): number {
    return Math.round(this.player.def.price * 0.6);
  }

  buyShip(race: number, cls: number): string {
    const def = CLASSES[cls];
    const p = this.player;
    if (race === p.race && cls === p.cls) return 'YOU ALREADY FLY THAT HULL';
    const cost = def.price - this.tradeIn();
    if (this.credits < cost) return `NEED ${cost - this.credits} MORE CR`;
    if (this.cargoUsed() > def.cargo) return 'CLEAR YOUR HOLD FIRST';
    this.credits -= cost;
    this.setPlayerShip(race, cls);
    this.say(`NEW HULL: ${RACES[race].name} ${def.name}`, C.gold);
    return `PURCHASED ${RACES[race].name} ${def.name}`;
  }

  acceptMission(st: Station, i: number): string {
    const m = st.missions[i];
    if (!m) return '';
    if (this.missions.length >= 3) return 'CONTRACT LIMIT REACHED (3)';
    if (m.kind === 'deliver') {
      if (this.player.def.cargo - this.cargoUsed() < m.qty) return 'NOT ENOUGH HOLD SPACE';
      this.cargo[m.good] += m.qty;
    }
    if (m.kind === 'escort') {
      const target = this.stations[m.target];
      const f = this.placeShip(this.makeShip(st.def.race, C_FREIGHTER, ROLE_MERCHANT), st.x + st.dockRange + 30, st.y - 40, Math.atan2(target.x - st.x, target.y - st.y));
      f.home = st;
      f.dest = target;
      f.escortOf = this.missions.length;
      f.label = `ESCORT: ${f.label}`;
    }
    st.missions.splice(i, 1);
    this.missions.push(m);
    return `ACCEPTED: ${m.title}`;
  }

  private completeMission(m: Mission): void {
    if (m.done) return;
    m.done = true;
    this.credits += m.reward;
    this.adjustStanding(this.stations[m.giver].def.race, m.standing, '');
    this.say(`CONTRACT COMPLETE  +${m.reward} CR`, C.gold);
  }

  private pruneMissions(): void {
    for (let i = this.missions.length - 1; i >= 0; i--) {
      if (!this.missions[i].done && !this.missions[i].failed) continue;
      this.missions.splice(i, 1);
      for (const s of this.ships) if (s.escortOf > i) s.escortOf--;
    }
  }

  adjustStanding(race: number, delta: number, reason: string): void {
    const before = this.standing[race];
    const after = clamp(before + delta, -100, 100);
    this.standing[race] = after;
    if (before > -50 && after <= -50) this.say(`${RACES[race].name} NOW HOSTILE${reason ? '  ' + reason : ''}`, C.red);
    else if (before <= -50 && after > -50) this.say(`${RACES[race].name} NO LONGER HOSTILE`, C.green);
    else if (before < 50 && after >= 50) this.say(`${RACES[race].name} NOW ALLIED`, C.green);
  }

  // ------------------------------------------------------------------------------------------
  // StoryHost
  // ------------------------------------------------------------------------------------------

  spawnStoryShips(kind: 'tail' | 'enforcers' | 'boss'): void {
    const p = this.player;
    const at = (d: number) => {
      const a = this.rnd() * TAU;
      return [p.x + Math.sin(a) * d, p.y + Math.cos(a) * d];
    };
    if (kind === 'tail') {
      const [x, y] = at(520);
      const s = this.placeShip(this.makeShip(R_HELIOS, C_FIGHTER, ROLE_PIRATE), x, y, 0);
      s.tag = 'tail';
      s.label = 'SHADOW (UNKNOWN)';
      s.target = p;
    } else if (kind === 'enforcers') {
      for (let i = 0; i < 3; i++) {
        const [x, y] = at(560 + i * 40);
        const s = this.placeShip(this.makeShip(R_HELIOS, i === 0 ? C_FRIGATE : C_FIGHTER, ROLE_PIRATE), x, y, 0);
        s.tag = 'enforcer';
        s.label = `COMBINE ENFORCER (${s.def.name})`;
        s.target = p;
      }
    } else {
      const [x, y] = at(950);
      const s = this.placeShip(this.makeShip(R_HELIOS, C_DREADNOUGHT, ROLE_BOSS), x, y, 0);
      s.tag = 'boss';
      s.label = 'ASHGRAVE (HALVARN)';
      s.hullMax = s.hull = 1500;
      s.shieldMax = s.shield = 500;
      s.target = p;
      this.say('WARNING: CAPITAL SHIP INBOUND - ASHGRAVE', C.red);
    }
  }

  distanceTo(name: string, kind: 'station' | 'planet'): number {
    const p = this.player;
    if (kind === 'station') {
      const st = this.stations.find((s) => s.def.name === name);
      return st ? Math.hypot(st.x - p.x, st.y - p.y) : Infinity;
    }
    const pl = this.sector.planets.find((q) => q.name === name);
    return pl ? Math.hypot(pl.x - p.x, pl.y - p.y) - (pl.r + 380) : Infinity;
  }

  storyReward(credits: number, text: string): void {
    this.credits += credits;
    this.say(`${text}  +${credits} CR`, C.gold);
  }

  /** Where the current objective points (for the HUD waypoint), or null. */
  objectivePos(): { x: number; y: number; label: string } | null {
    const b = this.story.current;
    if (!b) return null;
    if (b.trigger === 'station') {
      const st = this.stations.find((s) => s.def.name === b.target);
      if (st) return { x: st.x, y: st.y, label: st.def.name };
    }
    if (b.trigger === 'planet') {
      const pl = this.sector.planets.find((q) => q.name === b.target);
      if (pl) return { x: pl.x, y: pl.y, label: pl.name };
    }
    if (b.trigger === 'station' || b.trigger === 'planet') {
      // The story lives in Origin Reach: from anywhere else, head for the gate home.
      return { x: this.gate.x, y: this.gate.y, label: 'GATE TO ORIGIN REACH' };
    }
    if (b.trigger === 'pirates' || b.trigger === 'boss') {
      const tag = b.trigger === 'boss' ? 'boss' : b.spawn === 'enforcers' ? 'enforcer' : 'tail';
      const s = this.ships.find((q) => q.tag === tag && q.alive);
      if (s) return { x: s.x, y: s.y, label: s.label };
    }
    return null;
  }

  // ------------------------------------------------------------------------------------------
  // Simulation
  // ------------------------------------------------------------------------------------------

  update(dt: number): void {
    this.time += dt;
    for (const m of this.messages) m.age += dt;
    while (this.messages.length && this.messages[0].age > 4) this.messages.shift();
    for (const st of this.stations) {
      st.inst.yaw += (st.def.type === ST_DEN ? 0.01 : 0.03) * dt;
      st.market.restock(dt);
    }

    this.rebuildGrid();
    const p = this.player;
    if (p.alive) {
      const jam = this.sector.nebulaAt(p.x, p.y) > 70;
      if (jam && !this.jammed) this.say('NEBULA - SENSORS JAMMED', hex(0xe0607a));
      this.jammed = jam;
      this.dockPrompt = null;
      if (!this.docked && this.jump.phase === 0) {
        for (const st of this.stations) {
          if (!st.lawful || this.standing[st.def.race] <= -50) continue;
          if (Math.hypot(st.x - p.x, st.y - p.y) < st.dockRange && p.speed < 70) this.dockPrompt = st;
        }
      } else if (this.docked) {
        p.x = this.docked.x; p.y = this.docked.y; p.vx = p.vy = 0;
      }
    } else {
      this.deadTimer -= dt;
      if (this.deadTimer <= 0) this.respawnPlayer(true);
    }
    this.updateJump(dt);
    this.gate.inst.yaw = SECTORS[this.sectorIndex].gate.yaw;

    for (const s of this.ships) {
      if (s === p) {
        if (p.alive) this.fly(p, this.steerCmd.steer, this.steerCmd.thrust, dt);
        continue;
      }
      this.think(s, dt);
      this.fly(s, s.aiSteer, s.aiThrust, dt);
    }
    if (this.docked) { p.x = this.docked.x; p.y = this.docked.y; p.z = 8; p.inst.x = p.x; p.inst.y = p.y; }
    this.updateRocks(dt);
    this.updateBolts(dt);
    this.updatePickups(dt);
    this.traffic(dt);
    for (let i = this.ships.length - 1; i >= 0; i--) if (!this.ships[i].alive && this.ships[i] !== p) this.ships.splice(i, 1);
    for (let i = this.rocks.length - 1; i >= 0; i--) if (!this.rocks[i].alive) this.rocks.splice(i, 1);
    this.particles.update(dt, () => -1e9);
    this.story.update(dt);
    for (const m of this.missions) if (m.kind === 'bounty' && !m.done && m.progress >= m.count) this.completeMission(m);
    this.pruneMissions();
  }

  private fly(s: Ship, steer: number, thrust: number, dt: number): void {
    const c = s.def;
    s.cd1 -= dt;
    s.cd2 -= dt;
    if (s.provoked > 0) s.provoked -= dt;
    s.angVel = damp(s.angVel, steer * c.turn, c.turnResp, dt);
    s.heading = wrapAngle(s.heading + s.angVel * dt);
    const fx = Math.sin(s.heading), fy = Math.cos(s.heading);
    let accel = c.accel;
    if (s.boosting) {
      accel *= 1.8;
      s.boost = Math.max(0, s.boost - 0.4 * dt);
    } else {
      s.boost = Math.min(1, s.boost + 0.18 * dt);
    }
    const a = thrust >= 0 ? thrust * accel : thrust * accel * 0.55;
    s.vx += fx * a * dt;
    s.vy += fy * a * dt;
    const fwd = s.vx * fx + s.vy * fy;
    let lx = s.vx - fwd * fx, ly = s.vy - fwd * fy;
    const fd = Math.exp(-c.drag * dt), ld = Math.exp(-(c.drag + c.latDrag) * dt);
    lx *= ld; ly *= ld;
    s.vx = fwd * fd * fx + lx;
    s.vy = fwd * fd * fy + ly;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    const m = 120;
    if (s.x < m) s.vx += (m - s.x) * 3 * dt;
    if (s.y < m) s.vy += (m - s.y) * 3 * dt;
    if (s.x > SECTOR - m) s.vx -= (s.x - SECTOR + m) * 3 * dt;
    if (s.y > SECTOR - m) s.vy -= (s.y - SECTOR + m) * 3 * dt;

    this.nearRocks(s.x, s.y, (r) => this.collide(s, r));
    if (this.sector.denIndex >= 0) {
      const den = this.stations[this.sector.denIndex];
      this.collideStatic(s, den.x, den.y, 26);
    }
    // The gate ring's two sides, where its frame crosses the flight plane. A hull lined up
    // with the opening is never blocked (carriers are wider than the gap between the posts);
    // one off to the side is pushed out, or funnelled into the opening if it is close.
    const g = this.gate;
    const gdx = s.x - g.x, gdy = s.y - g.y;
    if (Math.abs(gdx) + Math.abs(gdy) < 260 && Math.abs(gdx * -g.ny + gdy * g.nx) > 30) {
      this.collideStatic(s, g.x - g.ny * GATE_POST, g.y + g.nx * GATE_POST, 14);
      this.collideStatic(s, g.x + g.ny * GATE_POST, g.y - g.nx * GATE_POST, 14);
    }

    s.throttle = damp(s.throttle, Math.max(0, thrust) * (s.boosting ? 1.5 : 1), 6, dt);
    if (s.shieldDelay > 0) s.shieldDelay -= dt;
    else s.shield = Math.min(s.shieldMax, s.shield + s.shieldMax * 0.12 * dt);

    const inst = s.inst;
    inst.x = s.x; inst.y = s.y; inst.z = s.z + Math.sin(this.time * 1.7 + inst.id) * 0.8;
    inst.yaw = s.heading;
    inst.roll = damp(inst.roll, clamp(s.angVel / c.turn, -1, 1) * c.bankMax, 6, dt);
    inst.pitch = damp(inst.pitch, thrust * 0.05 - (s.boosting ? 0.04 : 0), 4, dt);
    inst.flash = Math.max(0, inst.flash - dt * 4);

    if (s.throttle > 0.15 && this.particles.count < 8000) {
      const e = s.engines;
      const rampC = s.role >= ROLE_PIRATE ? EXHAUST_WARM : EXHAUST_COOL;
      const size = 1.1 + Math.min(4, s.length / 40);
      for (let i = 0; i < e.length; i += 3) {
        if (this.rnd() > 0.3 + s.throttle * 0.5) continue;
        this.stacks.localToWorld(inst, e[i], e[i + 1], e[i + 2], this.tmp);
        const sp = 30 + 40 * s.throttle;
        this.particles.spawn(
          this.tmp.x, this.tmp.y, this.tmp.z,
          s.vx * 0.4 - fx * sp + (this.rnd() - 0.5) * 8, s.vy * 0.4 - fy * sp + (this.rnd() - 0.5) * 8, (this.rnd() - 0.5) * 4,
          0.25 + this.rnd() * 0.25 * s.throttle, size + s.throttle * 0.6, rampC, 0, 2,
        );
      }
    }
  }

  private collide(s: Ship, r: Rock): boolean {
    const d = this.hullDist(s, r.x, r.y) - r.r;
    if (d >= 0) return false;
    // Push the ship out along the line from the rock centre.
    const dx = s.x - r.x, dy = s.y - r.y, l = Math.hypot(dx, dy) || 1;
    const nx = dx / l, ny = dy / l;
    s.x -= nx * d;
    s.y -= ny * d;
    const vn = (s.vx - r.vx) * nx + (s.vy - r.vy) * ny;
    if (vn < 0) {
      s.vx -= 1.5 * vn * nx;
      s.vy -= 1.5 * vn * ny;
      r.vx += vn * nx * 0.08 * (40 / Math.max(40, s.length));
      r.vy += vn * ny * 0.08 * (40 / Math.max(40, s.length));
      const hit = -vn - 28;
      if (hit > 0) {
        this.damage(s, hit * 0.35, s.x - nx * s.rad, s.y - ny * s.rad, s.z, null);
        this.damageRock(r, hit * 0.2 * (1 + s.length / 40), s === this.player);
      }
    }
    return false;
  }

  private collideStatic(s: Ship, ox: number, oy: number, or: number): void {
    const d = this.hullDist(s, ox, oy) - or;
    if (d >= 0) return;
    const dx = s.x - ox, dy = s.y - oy, l = Math.hypot(dx, dy) || 1;
    s.x -= (dx / l) * d;
    s.y -= (dy / l) * d;
    const vn = s.vx * (dx / l) + s.vy * (dy / l);
    if (vn < 0) { s.vx -= 1.5 * vn * (dx / l); s.vy -= 1.5 * vn * (dy / l); }
  }

  // ------------------------------------------------------------------------------------------
  // Traffic director: merchants, patrols, pirate raids
  // ------------------------------------------------------------------------------------------

  private lawfulStations(): Station[] {
    return this.stations.filter((s) => s.lawful);
  }

  private spawnMerchant(anywhere: boolean): void {
    const ls = this.lawfulStations();
    if (ls.length < 2) return;
    const from = ls[Math.floor(this.rnd() * ls.length)];
    let to = from;
    while (to === from) to = ls[Math.floor(this.rnd() * ls.length)];
    const mix = this.sector.def.traffic;
    const race = this.rnd() < 0.55 ? from.def.race : mix[Math.floor(this.rnd() * mix.length)];
    const cls = [C_SHUTTLE, C_TRANSPORT, C_TRANSPORT, C_FREIGHTER, C_FREIGHTER][Math.floor(this.rnd() * 5)];
    const s = this.makeShip(race, cls, ROLE_MERCHANT);
    const t = anywhere ? 0.15 + this.rnd() * 0.7 : 0;
    const ang = Math.atan2(to.x - from.x, to.y - from.y);
    const sx = from.x + (to.x - from.x) * t + Math.sin(ang) * (anywhere ? 0 : from.dockRange + 30);
    const sy = from.y + (to.y - from.y) * t + Math.cos(ang) * (anywhere ? 0 : from.dockRange + 30);
    this.placeShip(s, sx, sy, ang);
    s.home = from;
    s.dest = to;
    s.label = `${RACES[race].name} ${s.def.name} (${factionName(race, 'civilian').toUpperCase()})`;
  }

  private spawnPirates(n: number, x: number, y: number, prey: Ship | null): void {
    const gangs = this.sector.def.pirates;
    const race = gangs[Math.floor(this.rnd() * gangs.length)];
    const fname = factionName(race, 'pirate').toUpperCase();
    const threat = this.sector.def.threat;
    for (let i = 0; i < n; i++) {
      // Deeper, more lawless sectors field heavier pirate hulls.
      let cls = this.rnd() < 0.6 - threat * 0.08 ? C_FIGHTER : C_FRIGATE;
      if (this.rnd() < 0.06 + threat * 0.1 + Math.max(0, this.wave - 2) * 0.05) cls = C_DESTROYER;
      if (threat >= 2 && this.rnd() < threat * 0.05) cls = C_CRUISER;
      if (threat >= 4 && this.rnd() < 0.06) cls = C_BATTLECRUISER;
      const s = this.makeShip(race, cls, ROLE_PIRATE);
      const a = this.rnd() * TAU;
      this.placeShip(s, x + Math.sin(a) * 60, y + Math.cos(a) * 60, this.rnd() * TAU);
      s.label = `${fname} ${s.def.name}`;
      s.target = prey;
    }
  }

  private traffic(dt: number): void {
    const p = this.player;
    let merchants = 0, pirates = 0;
    for (const s of this.ships) {
      if (s.role === ROLE_MERCHANT && s.escortOf < 0) merchants++;
      if (s.role === ROLE_PIRATE && s.tag === '') pirates++;
    }
    this.trafficTimer -= dt;
    if (this.trafficTimer <= 0) {
      this.trafficTimer = 4 + this.rnd() * 4;
      if (merchants < 7 - this.sector.def.threat) this.spawnMerchant(false);
    }
    // Station patrols.
    for (const st of this.stations) {
      if (!st.lawful) continue;
      st.patrolTimer -= dt;
      if (st.patrolTimer > 0) continue;
      st.patrolTimer = 25 + this.rnd() * 15;
      const want = st.def.type === ST_MILITARY ? 3 : 1;
      const have = this.ships.filter((s) => s.role === ROLE_PATROL && s.home === st).length;
      if (have >= want) continue;
      const cls = st.def.type === ST_MILITARY ? (this.rnd() < 0.3 ? C_CRUISER : C_DESTROYER) : this.rnd() < 0.5 ? C_FRIGATE : C_FIGHTER;
      const s = this.makeShip(st.def.race, cls, ROLE_PATROL);
      const a = this.rnd() * TAU;
      this.placeShip(s, st.x + Math.sin(a) * (st.dockRange + 80), st.y + Math.cos(a) * (st.dockRange + 80), a + Math.PI / 2);
      s.home = st;
      s.label = `${RACES[st.def.race].name} ${s.def.name} (${factionName(st.def.race, 'military').toUpperCase()})`;
    }
    // Pirate raids: on the pilot out in the open, or on a merchant in the lanes.
    this.raidTimer -= dt;
    const threat = this.sector.def.threat;
    if (this.raidTimer <= 0 && pirates < 3 + threat * 2 + this.wave) {
      this.raidTimer = 26 - threat * 3 + this.rnd() * 16 - Math.min(8, this.wave * 1.5);
      const nearStation = this.stations.some((st) => st.lawful && Math.hypot(st.x - p.x, st.y - p.y) < 500);
      const n = 1 + Math.floor(this.rnd() * Math.min(4, 1 + threat * 0.6 + this.wave * 0.4));
      if (p.alive && !this.docked && !nearStation && this.rnd() < 0.6) {
        const a = this.rnd() * TAU;
        this.spawnPirates(n, p.x + Math.sin(a) * 520, p.y + Math.cos(a) * 520, p);
      } else {
        const prey = this.ships.filter((s) => s.role === ROLE_MERCHANT);
        const m = prey[Math.floor(this.rnd() * prey.length)];
        if (m) this.spawnPirates(n, m.x + 380, m.y + 380, m);
      }
    }
  }

  // ------------------------------------------------------------------------------------------
  // AI
  // ------------------------------------------------------------------------------------------

  private nearestHostile(s: Ship, range: number): Ship | null {
    let best: Ship | null = null, bd = range;
    for (const o of this.ships) {
      if (!o.alive || o === s || !this.hostile(s, o)) continue;
      if (o === this.player && this.docked) continue;
      const d = Math.hypot(o.x - s.x, o.y - s.y);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  private think(s: Ship, dt: number): void {
    s.aiTimer -= dt;
    if (s.aiTimer <= 0) {
      s.aiTimer = 0.5 + this.rnd() * 0.5;
      if (this.rnd() < 0.15) s.orbit = -s.orbit;
      if (s.role === ROLE_PIRATE || s.role === ROLE_BOSS) {
        const keep = s.target && s.target.alive && Math.hypot(s.target.x - s.x, s.target.y - s.y) < 900 && !(s.target === this.player && this.docked);
        if (!keep) s.target = this.nearestHostile(s, s.tag ? 4000 : 800);
      } else if (s.role === ROLE_PATROL) {
        const t = this.nearestHostile(s, 650);
        s.target = t && s.home && Math.hypot(t.x - s.home.x, t.y - s.home.y) < 1100 ? t : null;
      } else if (s.role === ROLE_MERCHANT) {
        s.target = s.provoked > 0 && this.player.alive ? this.player : this.nearestHostile(s, 280);
      }
    }
    if (s.target && !s.target.alive) s.target = null;

    let tx: number, ty: number, mode: 'go' | 'fight' | 'flee' = 'go';
    if (s.role === ROLE_MERCHANT) {
      const dest = s.dest ?? this.stations[0];
      tx = dest.x; ty = dest.y;
      if (s.target && s.target.role >= ROLE_PIRATE) mode = 'flee';
      if (Math.hypot(dest.x - s.x, dest.y - s.y) < dest.dockRange) {
        s.alive = false; // docked at its destination
        if (s.escortOf >= 0 && this.missions[s.escortOf]) this.completeMission(this.missions[s.escortOf]);
        return;
      }
    } else if (s.target) {
      tx = s.target.x; ty = s.target.y; mode = 'fight';
    } else if (s.role === ROLE_PATROL && s.home) {
      const a = this.time * 0.15 * s.orbit + s.inst.id;
      tx = s.home.x + Math.sin(a) * (s.home.dockRange + 150);
      ty = s.home.y + Math.cos(a) * (s.home.dockRange + 150);
    } else {
      // Idle pirates drift back toward the den.
      const den = this.sector.denIndex >= 0 ? this.stations[this.sector.denIndex] : null;
      const hx = den ? den.x : SECTOR / 2, hy = den ? den.y : SECTOR / 2;
      tx = hx + Math.sin(s.inst.id) * 300; ty = hy + Math.cos(s.inst.id) * 300;
    }

    const dx = tx - s.x, dy = ty - s.y;
    const dist = Math.hypot(dx, dy);
    const toT = Math.atan2(dx, dy);
    const big = s.cls >= C_DESTROYER;
    const standoff = 120 + s.length * 1.2;
    let desired = toT;
    if (mode === 'flee') {
      const fx = s.target!.x - s.x, fy = s.target!.y - s.y;
      desired = Math.atan2(-fx, -fy) * 0.6 + toT * 0.4;
      s.boosting = s.boost > 0.2;
    } else if (mode === 'fight') {
      if (s.hull < s.hullMax * 0.2 && s.role === ROLE_PIRATE && !s.tag && s.fleeing <= 0) s.fleeing = 3;
      if (s.fleeing > 0) {
        s.fleeing -= dt;
        desired = toT + Math.PI;
      } else if (dist < standoff) {
        desired = toT + s.orbit * (big ? 1.35 : 1.05);
      } else if (dist < standoff * 2) {
        desired = toT + s.orbit * 0.35;
      }
      s.boosting = false;
    } else {
      s.boosting = false;
    }
    // Avoid rocks ahead.
    const fx = Math.sin(s.heading), fy = Math.cos(s.heading);
    let avoid = 0;
    this.nearRocks(s.x + fx * 60, s.y + fy * 60, (r) => {
      const rx = r.x - s.x, ry = r.y - s.y;
      const ahead = rx * fx + ry * fy;
      if (ahead < 0 || ahead > 140 + s.length) return;
      const side = rx * fy - ry * fx;
      if (Math.abs(side) < r.r + s.rad + 12) avoid += side > 0 ? -1.2 : 1.2;
    });
    s.aiSteer = clamp(wrapAngle(desired - s.heading) * 2.2 + avoid, -1, 1);
    s.aiThrust = mode === 'go' ? (dist > 200 ? 1 : 0.5) : dist > standoff || mode === 'flee' ? 1 : 0.55;

    // Weapons.
    const t = s.target;
    if (!t || mode === 'flee' && s.role !== ROLE_MERCHANT) return;
    const tdist = Math.hypot(t.x - s.x, t.y - s.y);
    const range = 340 + s.length;
    if (tdist > range) return;
    const aimErr = Math.abs(wrapAngle(toT - s.heading));
    const turreted = s.def.guns >= 3;
    const colors = s.role >= ROLE_PIRATE ? LASER_PIRATE : LASER_LAWFUL;
    if (s.cd1 <= 0 && (turreted || aimErr < 0.3)) {
      s.cd1 = s.def.gunCd * (s.role === ROLE_BOSS ? 1.6 : 2.6) * (0.8 + this.rnd() * 0.4);
      const lead = tdist / 420;
      const ax = t.x + t.vx * lead - s.x, ay = t.y + t.vy * lead - s.y;
      const ang = Math.atan2(ax, ay) + (this.rnd() - 0.5) * 0.07;
      this.fireGun(s, Math.sin(ang), Math.cos(ang), 420, s.def.gunDmg * (s.role === ROLE_BOSS ? 1.2 : 0.8), colors, 0);
    }
    if (s.def.missiles > 0 && s.cd2 <= 0 && tdist > 160 && this.rnd() < 0.5) {
      s.cd2 = (s.role === ROLE_BOSS ? 2.2 : 4.5) / s.def.missiles;
      this.fireMissile(s, t);
    }
  }

  // ------------------------------------------------------------------------------------------
  // Weapons
  // ------------------------------------------------------------------------------------------

  private fireGun(s: Ship, ax: number, ay: number, speed: number, dmg: number, col: number[], jitter: number): void {
    const g = s.guns;
    const n = g.length / 3;
    const gi = (s.gunSide = (s.gunSide + 1) % n);
    this.stacks.localToWorld(s.inst, g[gi * 3], g[gi * 3 + 1], g[gi * 3 + 2], this.tmp);
    const a = Math.atan2(ax, ay) + (this.rnd() - 0.5) * jitter;
    const vx = Math.sin(a) * speed + s.vx * 0.5, vy = Math.cos(a) * speed + s.vy * 0.5;
    this.bolts.push({
      x: this.tmp.x, y: this.tmp.y, z: this.tmp.z, vx, vy, vz: -this.tmp.z * 2,
      life: 0.95, dmg, owner: s, core: col[0], glow: col[1], missile: null, target: null,
    });
    for (let i = 0; i < 3; i++)
      this.particles.spawn(this.tmp.x, this.tmp.y, this.tmp.z, vx * 0.05 + (this.rnd() - 0.5) * 20, vy * 0.05 + (this.rnd() - 0.5) * 20, (this.rnd() - 0.5) * 10, 0.12, 1.6, SPARK, 0, 6);
  }

  private fireMissile(s: Ship, target: Ship | null): void {
    this.stacks.localToWorld(s.inst, 0, s.length * 0.1, -2, this.tmp);
    const inst = makeInstance(this.models.missile, this.id());
    const fx = Math.sin(s.heading), fy = Math.cos(s.heading);
    this.bolts.push({
      x: this.tmp.x, y: this.tmp.y, z: this.tmp.z,
      vx: fx * 160 + s.vx, vy: fy * 160 + s.vy, vz: 0,
      life: 3.6, dmg: 45, owner: s, core: 0, glow: 0, missile: inst, target,
    });
  }

  private canHit(owner: Ship, s: Ship): boolean {
    if (s === owner || !s.alive) return false;
    if (s === this.player && this.docked) return false;
    if (owner === this.player) return true; // the pilot can shoot anyone (and live with it)
    return this.hostile(owner, s);
  }

  private updateBolts(dt: number): void {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      if (b.missile) {
        const sp = Math.hypot(b.vx, b.vy);
        let ang = Math.atan2(b.vx, b.vy);
        if (b.target && b.target.alive && this.sector.nebulaAt(b.x, b.y) <= 70) {
          const want = Math.atan2(b.target.x - b.x, b.target.y - b.y);
          ang += clamp(wrapAngle(want - ang), -3.6 * dt, 3.6 * dt);
          b.vz = (b.target.z - b.z) * 2;
        }
        const ns = Math.min(330, sp + 260 * dt);
        b.vx = Math.sin(ang) * ns;
        b.vy = Math.cos(ang) * ns;
        b.missile.yaw = ang;
        if (this.rnd() < 0.8)
          this.particles.spawn(b.x, b.y, b.z, (this.rnd() - 0.5) * 6, (this.rnd() - 0.5) * 6, (this.rnd() - 0.5) * 3, 0.7, 1.8, MISSILE_SMOKE, 0, 1.5);
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      if (Math.abs(b.z) < 0.5) b.vz = 0;
      if (b.missile) { b.missile.x = b.x; b.missile.y = b.y; b.missile.z = b.z; }

      let dead = b.life <= 0;
      if (dead && b.missile) this.explode(b.x, b.y, b.z, 0.6, null);
      if (!dead) {
        this.nearRocks(b.x, b.y, (r) => {
          const dx = b.x - r.x, dy = b.y - r.y;
          if (dx * dx + dy * dy > r.r * r.r) return false;
          this.damageRock(r, b.dmg, b.owner === this.player);
          this.sparks(b.x, b.y, b.z, 5, DUST);
          if (b.missile) this.explode(b.x, b.y, b.z, 0.7, null);
          dead = true;
          return true;
        });
      }
      if (!dead) {
        for (const s of this.ships) {
          if (!this.canHit(b.owner, s)) continue;
          if (Math.abs(b.x - s.x) > s.half + s.rad || Math.abs(b.y - s.y) > s.half + s.rad) continue;
          if (this.hullDist(s, b.x, b.y) > 0) continue;
          this.damage(s, b.dmg, b.x, b.y, b.z, b.owner);
          dead = true;
          if (b.missile) this.explode(b.x, b.y, b.z, 0.7, null);
          break;
        }
      }
      if (dead) this.bolts.splice(i, 1);
    }
  }

  private damage(s: Ship, dmg: number, x: number, y: number, z: number, attacker: Ship | null): void {
    s.inst.flash = 1;
    s.shieldDelay = 2.5;
    let rest = dmg;
    if (s.shield > 0) {
      const absorbed = Math.min(s.shield, rest);
      s.shield -= absorbed;
      rest -= absorbed;
      if (s === this.player && s.shield <= 0) this.say('SHIELDS DOWN', C.red);
    }
    s.hull -= rest;
    this.sparks(x, y, z, rest > 0 ? 8 : 4, SPARK);
    // Shooting lawful ships has consequences.
    if (attacker === this.player && (s.role === ROLE_MERCHANT || s.role === ROLE_PATROL)) {
      if (s.provoked <= 0) this.say(`${s.label} RETURNS FIRE`, C.orange);
      s.provoked = 25;
      this.adjustStanding(s.race, -0.6, '');
      for (const o of this.ships)
        if (o.role === ROLE_PATROL && o.race === s.race && Math.hypot(o.x - s.x, o.y - s.y) < 800) o.provoked = 25;
    }
    if (s.target === null && attacker && attacker !== s && s.role !== ROLE_PLAYER && this.hostile(s, attacker)) s.target = attacker;
    if (s.hull <= 0 && s.alive) this.kill(s, attacker);
  }

  private kill(s: Ship, killer: Ship | null): void {
    s.alive = false;
    const size = clamp(0.7 + s.length / 70, 0.8, 2.6);
    this.explode(s.x, s.y, s.z, size, s);
    if (s === this.player) {
      this.deadTimer = 3.5;
      this.docked = null;
      this.say('YOUR SHIP WAS DESTROYED', C.red);
      return;
    }
    const byPlayer = killer === this.player;
    const hostileShip = s.role >= ROLE_PIRATE;
    if (hostileShip && (byPlayer || s.tag)) this.story.onKill(true, s.tag === 'boss', s.tag === 'enforcer');
    if (s.escortOf >= 0 && this.missions[s.escortOf]) {
      this.missions[s.escortOf].failed = true;
      this.say('ESCORT LOST - CONTRACT FAILED', C.red);
    }
    if (!byPlayer) return;
    if (hostileShip) {
      const bounty = s.role === ROLE_BOSS ? 2500 : 30 + s.cls * 25;
      this.kills++;
      this.waveKills++;
      this.credits += bounty;
      this.say(`${s.label} DESTROYED  +${bounty} CR`, C.gold);
      for (const m of this.missions) if (m.kind === 'bounty' && !m.done) m.progress++;
      // Grateful locals.
      let near: Station | null = null, nd = Infinity;
      for (const st of this.stations) {
        if (!st.lawful) continue;
        const d = Math.hypot(st.x - s.x, st.y - s.y);
        if (d < nd) { nd = d; near = st; }
      }
      if (near) this.adjustStanding(near.def.race, 3, '');
      const drops = s.cls >= C_DESTROYER ? 3 : this.rnd() < 0.6 ? 1 : 0;
      for (let i = 0; i < drops; i++) {
        const g = this.rnd() < 0.5 ? -1 : this.rnd() < 0.5 ? G_WEAPONS : this.rnd() < 0.5 ? G_TECH : G_CONTRABAND;
        this.dropPickup(s.x, s.y, s.vx, s.vy, g, 2 + Math.floor(this.rnd() * 3), 15 + Math.floor(this.rnd() * 30));
      }
      if (this.waveKills >= 4 + this.wave) {
        this.wave++;
        this.waveKills = 0;
        this.say(`PIRATE ACTIVITY RISING (THREAT ${this.wave})`, C.orange);
      }
    } else {
      this.adjustStanding(s.race, -15, `KILLED A ${RACES[s.race].name} SHIP`);
      this.say(`YOU DESTROYED A ${s.label}`, C.red);
    }
  }

  // ------------------------------------------------------------------------------------------
  // Pickups + FX
  // ------------------------------------------------------------------------------------------

  private dropPickup(x: number, y: number, vx: number, vy: number, good: number, qty: number, value: number): void {
    const inst = makeInstance(good === G_MINERALS ? this.models.ore : this.models.crate, this.id());
    const a = this.rnd() * TAU, sp = 10 + this.rnd() * 25;
    this.pickups.push({
      x: x + Math.cos(a) * 8, y: y + Math.sin(a) * 8, z: 0,
      vx: vx * 0.3 + Math.cos(a) * sp, vy: vy * 0.3 + Math.sin(a) * sp,
      value, good, qty, t: 0, inst,
    });
  }

  private updatePickups(dt: number): void {
    const p = this.player;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const c = this.pickups[i];
      c.t += dt;
      c.vx *= Math.exp(-0.8 * dt);
      c.vy *= Math.exp(-0.8 * dt);
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.z = Math.sin(c.t * 2.2) * 2;
      if (p.alive && !this.docked) {
        const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy);
        if (d < 90 + p.rad && d > 0.1) {
          const pull = (1 - d / (90 + p.rad)) * 240 * dt;
          c.x += (dx / d) * pull;
          c.y += (dy / d) * pull;
        }
        if (this.hullDist(p, c.x, c.y) < 6) {
          let text = '';
          if (c.value > 0) { this.credits += c.value; text = `+${c.value} CR`; }
          if (c.good >= 0) {
            const room = p.def.cargo - this.cargoUsed();
            const n = Math.min(c.qty, room);
            if (n > 0) { this.cargo[c.good] += n; text += `${text ? '  ' : ''}+${n} ${GOODS[c.good]}`; }
            else if (!c.value) { this.credits += c.qty * 8; text = `HOLD FULL  +${c.qty * 8} CR`; }
          }
          this.say(text || 'SALVAGE', hex(0x6ff3ff));
          for (let k = 0; k < 14; k++)
            this.particles.spawn(c.x, c.y, c.z, (this.rnd() - 0.5) * 60, (this.rnd() - 0.5) * 60, (this.rnd() - 0.5) * 40, 0.6, 1.4, SALVAGE, 0, 2);
          this.pickups.splice(i, 1);
          continue;
        }
      }
      if (c.t > 60) { this.pickups.splice(i, 1); continue; }
      c.inst.x = c.x; c.inst.y = c.y; c.inst.z = c.z;
      c.inst.yaw = c.t * 1.4;
      c.inst.roll = Math.sin(c.t * 0.9) * 0.4;
    }
  }

  private sparks(x: number, y: number, z: number, n: number, rampC: Uint32Array): void {
    if (this.particles.count > 8000) return;
    for (let i = 0; i < n; i++)
      this.particles.spawn(x, y, z, (this.rnd() - 0.5) * 90, (this.rnd() - 0.5) * 90, (this.rnd() - 0.5) * 60, 0.2 + this.rnd() * 0.25, 1.2, rampC, 0, 3);
  }

  /** Voxel debris made from the object's own colored texels, flung outward in zero-g. */
  private debris(inst: StackInstance, x: number, y: number, z: number, count: number, vx: number, vy: number): void {
    const m = inst.model, r = this.rnd;
    for (let i = 0; i < count; i++) {
      const vi = Math.floor(r() * m.count);
      this.stacks.localToWorld(inst, m.vx[vi], m.vy[vi], m.vz[vi], this.tmp);
      const c = m.shades[m.col[vi] * 6 + 3];
      const deb = Uint32Array.of(c, c, c, shade(c, 0.7), shade(c, 0.45));
      const dx = this.tmp.x - x, dy = this.tmp.y - y, dz = this.tmp.z - z;
      this.particles.spawn(this.tmp.x, this.tmp.y, this.tmp.z, dx * 3 + vx * 0.5 + (r() - 0.5) * 40, dy * 3 + vy * 0.5 + (r() - 0.5) * 40, dz * 3 + (r() - 0.5) * 40, 2 + r() * 2, 1.1, deb, 0, 0.5);
    }
  }

  private explode(x: number, y: number, z: number, size: number, ship: Ship | null): void {
    const r = this.rnd;
    for (let i = 0; i < 46 * size; i++) {
      const a = r() * TAU, e = (r() - 0.5) * Math.PI, sp = (25 + r() * 75) * size;
      this.particles.spawn(x, y, z, Math.cos(a) * Math.cos(e) * sp, Math.sin(a) * Math.cos(e) * sp, Math.sin(e) * sp, 0.35 + r() * 0.7, (2 + r() * 2.5) * size, FIRE, 0, 2.6);
    }
    for (let i = 0; i < 18 * size; i++) {
      const a = r() * TAU, sp = r() * 25 * size;
      this.particles.spawn(x, y, z, Math.cos(a) * sp, Math.sin(a) * sp, (r() - 0.5) * 14, 1.4 + r() * 1.4, (3 + r() * 3) * size, SMOKE, 0, 1.2);
    }
    if (ship) this.debris(ship.inst, x, y, z, Math.floor(60 * size), ship.vx, ship.vy);
  }
}
