/**
 * Gameplay: a Helios Lancer patrolling a frontier sector against Sunbreaker
 * Corsair pirates. Momentum flight with banking, lasers and homing missiles,
 * tumbling asteroids to dodge and mine for ore, a repair starbase, a pirate den,
 * nebulae that jam missile locks, and escalating pirate waves. The simulation
 * is 2D on the ecliptic plane, which keeps it independent of the camera: every
 * view plays the same game.
 */
import { SECTOR, type Sector } from '../world/sector';
import { ROCK_CRYSTAL, type Models, type RockModel } from './models';
import { makeInstance, type StackInstance, type StackModel, type StackRenderer } from '../render/stack';
import { Particles } from '../render/particles';
import { hex, shade } from '../render/color';
import { mulberry32 } from '../core/noise';
import { TAU, clamp, damp, wrapAngle } from '../core/math';

export const TEAM_PLAYER = 0;
export const TEAM_PIRATE = 1;

interface ShipClass {
  name: string;
  model: StackModel;
  accel: number;
  drag: number;
  latDrag: number;
  turn: number;
  turnResp: number;
  bankMax: number;
  hull: number;
  shield: number;
  radius: number;
  /** Model-space engine nozzle positions (x, y, z texel units relative to pivot). */
  engines: number[];
  /** Model-space muzzles. */
  guns: number[];
  bounty: number;
}

export class Ship {
  inst: StackInstance;
  x = 0; y = 0; z = 0;
  vx = 0; vy = 0;
  heading = 0;
  angVel = 0;
  throttle = 0;
  hull: number;
  shield: number;
  shieldDelay = 0;
  cd1 = 0;
  cd2 = 0;
  gunSide = 0;
  alive = true;
  boost = 1;
  boosting = false;
  // AI
  aiTimer = 0;
  orbit = 1;
  fleeing = 0;
  aiSteer = 0;
  aiThrust = 0;
  constructor(public cls: ShipClass, public team: number, id: number) {
    this.inst = makeInstance(cls.model, id);
    this.hull = cls.hull;
    this.shield = cls.shield;
  }
  get speed(): number {
    return Math.hypot(this.vx, this.vy);
  }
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
  team: number;
  core: number;
  glow: number;
  missile: StackInstance | null;
  target: Ship | null;
}

export interface Pickup {
  x: number; y: number; z: number;
  vx: number; vy: number;
  value: number;
  t: number;
  ore: boolean;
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
const EXHAUST_HELIOS = ramp(0xffffff, 0xaef8ff, 0x6fd8ff, 0x3a8fd8, 0x2a4f8a);
const EXHAUST_PIRATE = ramp(0xffffff, 0xffd080, 0xff7a3a, 0xc23a2a, 0x5a2a2a);
const SALVAGE = ramp(0xffffff, 0x9ff8ff, 0x6ff3ff, 0x2a8aa0);
const MISSILE_SMOKE = ramp(0xffe8a0, 0xc8c8d0, 0x9a9aa8, 0x6c6c7c);

const LASER_P = [hex(0xfff6c8), hex(0xffb23f)];
const LASER_E = [hex(0xffd0d0), hex(0xff3b3b)];
const FLAK_E = [hex(0xffe0a0), hex(0xff7a2a)];

const ROCK_HP = [22, 60, 130];
const GRID = 128;
const GN = SECTOR / GRID;

export class World {
  readonly rnd = mulberry32(1234);
  readonly classes: Record<'lancer' | 'corsair' | 'marauder', ShipClass>;
  readonly player: Ship;
  readonly enemies: Ship[] = [];
  readonly rocks: Rock[] = [];
  readonly bolts: Bolt[] = [];
  readonly pickups: Pickup[] = [];
  readonly station: StackInstance;
  readonly den: StackInstance;
  readonly particles = new Particles(7000);
  readonly messages: Message[] = [];
  credits = 0;
  kills = 0;
  ore = 0;
  wave = 1;
  waveKills = 0;
  spawnTimer = 3;
  deadTimer = 0;
  docked = false;
  jammed = false;
  time = 0;
  /** Missile lock (enemy nearest the cursor). */
  lock: Ship | null = null;
  private nextId = 1;
  private tmp = { x: 0, y: 0, z: 0 };
  private steerCmd = { steer: 0, thrust: 0 };
  /** Uniform grid of rock indices, rebuilt every step. */
  private grid: number[][] = [];

  constructor(
    readonly sector: Sector,
    readonly models: Models,
    private stacks: StackRenderer,
  ) {
    this.classes = {
      lancer: {
        name: 'HELIOS LANCER', model: models.player, accel: 135, drag: 1.15, latDrag: 3.2, turn: 2.3, turnResp: 7,
        bankMax: 0.55, hull: 100, shield: 60, radius: 15,
        engines: [-7.5, -23, 0, 7.5, -23, 0], guns: [-5, 8, -1, 5, 8, -1], bounty: 0,
      },
      corsair: {
        name: 'CORSAIR', model: models.corsair, accel: 150, drag: 1.35, latDrag: 3.6, turn: 2.6, turnResp: 8,
        bankMax: 0.75, hull: 34, shield: 0, radius: 11,
        engines: [0, -14, 0], guns: [-10, 9, 0.5, 10, 9, 0.5], bounty: 30,
      },
      marauder: {
        name: 'MARAUDER', model: models.marauder, accel: 70, drag: 1.0, latDrag: 2.5, turn: 1.1, turnResp: 4,
        bankMax: 0.3, hull: 140, shield: 40, radius: 18,
        engines: [-11, -17, -0.5, 11, -17, -0.5, 0, -18, 0], guns: [0, 10, 6], bounty: 110,
      },
    };

    this.station = makeInstance(models.station, this.id());
    this.station.x = sector.stationX;
    this.station.y = sector.stationY;
    this.station.z = -16;
    this.den = makeInstance(models.den, this.id());
    this.den.x = sector.denX;
    this.den.y = sector.denY;
    this.den.z = -14;
    this.den.yaw = 0.6;

    for (const s of sector.rocks) this.addRock(s.x, s.y, s.size, null);
    for (let i = 0; i < GN * GN; i++) this.grid.push([]);

    this.player = new Ship(this.classes.lancer, TEAM_PLAYER, this.id());
    this.respawnPlayer();
    this.say('RAZZMATAZZ LITE - BRIGHTLINE SECTOR', hex(0xf2d36b));
    this.say('PRESS 1 2 3 OR C TO CHANGE VIEW', hex(0x6ff3ff));
  }

  private id(): number {
    return this.nextId++;
  }

  say(text: string, color: number): void {
    this.messages.push({ text, color, age: 0 });
    if (this.messages.length > 6) this.messages.shift();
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

  /** Calls fn for every rock whose grid cell is near (x, y). */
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
      // Gentle containment so the sector never empties.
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

  private damageRock(r: Rock, dmg: number): void {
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
    const crystal = r.rm.kind === ROCK_CRYSTAL;
    const drops = crystal ? 2 : this.rnd() < 0.3 + r.size * 0.12 ? 1 : 0;
    for (let k = 0; k < drops; k++) this.dropPickup(r.x, r.y, r.vx, r.vy, true, crystal ? 30 + Math.floor(this.rnd() * 20) : 10 + Math.floor(this.rnd() * 15));
  }

  // ------------------------------------------------------------------------------------------
  // Player
  // ------------------------------------------------------------------------------------------

  respawnPlayer(): void {
    const p = this.player;
    p.alive = true;
    p.hull = p.cls.hull;
    p.shield = p.cls.shield;
    p.boost = 1;
    p.x = this.station.x;
    p.y = this.station.y - 10;
    p.z = 0;
    p.vx = p.vy = 0;
    p.heading = 0.75;
    p.angVel = 0;
  }

  /** Per-frame player intent (from input). */
  control(steer: number, thrust: number, boost: boolean, fire: boolean, missile: boolean, aimX: number, aimY: number, aimValid: boolean): void {
    const p = this.player;
    if (!p.alive) return;
    p.boosting = boost && p.boost > 0.02 && thrust > 0;
    this.steerCmd.steer = steer;
    this.steerCmd.thrust = thrust;
    // Missile lock: enemy nearest the aim point (jammed inside nebulae).
    this.lock = null;
    if (!this.jammed) {
      let best = 110;
      for (const e of this.enemies) {
        if (this.sector.nebulaAt(e.x, e.y) > 70) continue;
        const d = aimValid ? Math.hypot(e.x - aimX, e.y - aimY) : Math.hypot(e.x - p.x, e.y - p.y) * 0.4;
        if (d < best && Math.hypot(e.x - p.x, e.y - p.y) < 650) { best = d; this.lock = e; }
      }
    }
    // Aim direction: toward the cursor on the flight plane, or straight ahead.
    let ax = Math.sin(p.heading), ay = Math.cos(p.heading);
    if (aimValid) {
      const dx = aimX - p.x, dy = aimY - p.y, l = Math.hypot(dx, dy);
      if (l > 8) { ax = dx / l; ay = dy / l; }
    }
    if (fire && p.cd1 <= 0) {
      p.cd1 = 0.2;
      this.fireGun(p, ax, ay, 540, 9, LASER_P, 0.02);
    }
    if (missile && p.cd2 <= 0) {
      p.cd2 = 1.1;
      this.fireMissile(p, this.lock);
    }
  }

  // ------------------------------------------------------------------------------------------
  // Simulation
  // ------------------------------------------------------------------------------------------

  update(dt: number): void {
    this.time += dt;
    for (const m of this.messages) m.age += dt;
    while (this.messages.length && this.messages[0].age > 3.6) this.messages.shift();
    this.station.yaw += 0.06 * dt;

    this.rebuildGrid();
    const p = this.player;
    if (p.alive) {
      this.fly(p, this.steerCmd.steer, this.steerCmd.thrust, dt);
      this.updateDocking(dt);
      const jam = this.sector.nebulaAt(p.x, p.y) > 70;
      if (jam && !this.jammed) this.say('NEBULA - SENSORS JAMMED', hex(0xe0607a));
      this.jammed = jam;
    } else {
      this.deadTimer -= dt;
      if (this.deadTimer <= 0) {
        this.respawnPlayer();
        this.say('LANCER RELAUNCHED FROM BRIGHTLINE STATION', hex(0x6ff3ff));
      }
    }

    for (const e of this.enemies) this.think(e, dt);
    for (const e of this.enemies) this.fly(e, e.aiSteer, e.aiThrust, dt);
    this.updateRocks(dt);
    this.updateBolts(dt);
    this.updatePickups(dt);
    this.spawnPirates(dt);
    for (let i = this.enemies.length - 1; i >= 0; i--) if (!this.enemies[i].alive) this.enemies.splice(i, 1);
    for (let i = this.rocks.length - 1; i >= 0; i--) if (!this.rocks[i].alive) this.rocks.splice(i, 1);
    this.particles.update(dt, () => -1e9);
  }

  private fly(s: Ship, steer: number, thrust: number, dt: number): void {
    const c = s.cls;
    s.cd1 -= dt;
    s.cd2 -= dt;
    // Angular momentum with response lag (heavier ships turn lazily).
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
    // Linear drag + extra lateral damping (keeps drift readable).
    const fwd = s.vx * fx + s.vy * fy;
    let lx = s.vx - fwd * fx, ly = s.vy - fwd * fy;
    const fd = Math.exp(-c.drag * dt), ld = Math.exp(-(c.drag + c.latDrag) * dt);
    lx *= ld; ly *= ld;
    s.vx = fwd * fd * fx + lx;
    s.vy = fwd * fd * fy + ly;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    // Soft sector boundary.
    const m = 120;
    if (s.x < m) s.vx += (m - s.x) * 3 * dt;
    if (s.y < m) s.vy += (m - s.y) * 3 * dt;
    if (s.x > SECTOR - m) s.vx -= (s.x - SECTOR + m) * 3 * dt;
    if (s.y > SECTOR - m) s.vy -= (s.y - SECTOR + m) * 3 * dt;

    // Asteroids (and the den's rock) are solid.
    this.nearRocks(s.x, s.y, (r) => this.collide(s, r.x, r.y, r.r, r.vx, r.vy, r));
    this.collide(s, this.den.x, this.den.y, 24, 0, 0, null);

    s.throttle = damp(s.throttle, Math.max(0, thrust) * (s.boosting ? 1.5 : 1), 6, dt);
    if (s.shieldDelay > 0) s.shieldDelay -= dt;
    else s.shield = Math.min(c.shield, s.shield + 10 * dt);

    // Visual attitude: bank into turns, nose dips under thrust, gentle bob.
    const inst = s.inst;
    inst.x = s.x; inst.y = s.y; inst.z = s.z + Math.sin(this.time * 1.7 + s.inst.id) * 0.8;
    inst.yaw = s.heading;
    inst.roll = damp(inst.roll, clamp(s.angVel / c.turn, -1, 1) * c.bankMax, 6, dt);
    inst.pitch = damp(inst.pitch, thrust * 0.05 - (s.boosting ? 0.04 : 0), 4, dt);
    inst.flash = Math.max(0, inst.flash - dt * 4);

    // Engine exhaust.
    if (s.throttle > 0.15) {
      const e = c.engines;
      const rampC = s.team === TEAM_PLAYER ? EXHAUST_HELIOS : EXHAUST_PIRATE;
      for (let i = 0; i < e.length; i += 3) {
        if (this.rnd() > 0.35 + s.throttle * 0.6) continue;
        this.stacks.localToWorld(inst, e[i], e[i + 1], e[i + 2], this.tmp);
        const sp = 30 + 40 * s.throttle;
        this.particles.spawn(
          this.tmp.x, this.tmp.y, this.tmp.z,
          s.vx * 0.4 - fx * sp + (this.rnd() - 0.5) * 8, s.vy * 0.4 - fy * sp + (this.rnd() - 0.5) * 8, (this.rnd() - 0.5) * 4,
          0.25 + this.rnd() * 0.25 * s.throttle, 1.3 + s.throttle * 0.6, rampC, 0, 2,
        );
      }
    }
  }

  /** Push a ship out of a round obstacle; hard impacts hurt. */
  private collide(s: Ship, ox: number, oy: number, or: number, ovx: number, ovy: number, rock: Rock | null): boolean {
    const dx = s.x - ox, dy = s.y - oy;
    const minD = s.cls.radius * 0.8 + or;
    const d2 = dx * dx + dy * dy;
    if (d2 >= minD * minD || d2 < 1e-6) return false;
    const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
    s.x = ox + nx * minD;
    s.y = oy + ny * minD;
    const vn = (s.vx - ovx) * nx + (s.vy - ovy) * ny;
    if (vn < 0) {
      s.vx -= 1.5 * vn * nx;
      s.vy -= 1.5 * vn * ny;
      if (rock) { rock.vx += vn * nx * 0.08; rock.vy += vn * ny * 0.08; }
      const hit = -vn - 28;
      if (hit > 0) {
        this.damage(s, hit * 0.35, s.x - nx * s.cls.radius * 0.8, s.y - ny * s.cls.radius * 0.8, s.z);
        if (rock) this.damageRock(rock, hit * 0.2);
      }
    }
    return false;
  }

  private updateDocking(dt: number): void {
    const p = this.player;
    const d = Math.hypot(p.x - this.station.x, p.y - this.station.y);
    const was = this.docked;
    this.docked = d < 48 && p.speed < 80;
    if (this.docked) {
      p.hull = Math.min(p.cls.hull, p.hull + 18 * dt);
      p.shield = Math.min(p.cls.shield, p.shield + 30 * dt);
      p.boost = Math.min(1, p.boost + 0.5 * dt);
      if (!was && (p.hull < p.cls.hull || p.shield < p.cls.shield)) this.say('DOCKED AT BRIGHTLINE STATION', hex(0x6ff3ff));
    }
  }

  // ------------------------------------------------------------------------------------------
  // Pirates
  // ------------------------------------------------------------------------------------------

  private spawnPirates(dt: number): void {
    const p = this.player;
    if (!p.alive) return;
    this.spawnTimer -= dt;
    const want = Math.min(2 + this.wave, 8);
    if (this.enemies.length >= want || this.spawnTimer > 0) return;
    // Nobody jumps you right on the station's doorstep.
    if (Math.hypot(p.x - this.station.x, p.y - this.station.y) < 260) return;
    this.spawnTimer = 2.4 + this.rnd() * 2.4;
    const heavy = this.wave >= 3 && this.rnd() < 0.18 + this.wave * 0.02;
    const cls = heavy ? this.classes.marauder : this.classes.corsair;
    const e = new Ship(cls, TEAM_PIRATE, this.id());
    const a = this.rnd() * TAU;
    const dist = 420 + this.rnd() * 160;
    e.x = clamp(p.x + Math.sin(a) * dist, 150, SECTOR - 150);
    e.y = clamp(p.y + Math.cos(a) * dist, 150, SECTOR - 150);
    e.heading = Math.atan2(p.x - e.x, p.y - e.y);
    e.orbit = this.rnd() < 0.5 ? -1 : 1;
    e.aiTimer = this.rnd() * 2;
    this.enemies.push(e);
    if (heavy) this.say('MARAUDER GUNSHIP INBOUND', hex(0xff7a3a));
  }

  /** Simple pirate brain: close in, strafe in a circle, shoot when lined up, flee when hurt, dodge rocks. */
  private think(e: Ship, dt: number): void {
    const p = this.player;
    e.aiTimer -= dt;
    let tx = p.x, ty = p.y;
    if (!p.alive) {
      tx = this.den.x;
      ty = this.den.y;
    }
    const dx = tx - e.x, dy = ty - e.y;
    const dist = Math.hypot(dx, dy);
    const toP = Math.atan2(dx, dy);
    if (e.aiTimer <= 0) {
      e.aiTimer = 1.5 + this.rnd() * 2.5;
      if (this.rnd() < 0.3) e.orbit = -e.orbit;
    }
    const heavy = e.cls === this.classes.marauder;
    if (e.hull < e.cls.hull * 0.25 && e.fleeing <= 0 && !heavy) e.fleeing = 2.5;
    let desired = toP;
    if (e.fleeing > 0) {
      e.fleeing -= dt;
      desired = toP + Math.PI;
    } else if (dist < (heavy ? 230 : 170)) {
      desired = toP + e.orbit * (heavy ? 1.3 : 1.0);
    } else if (dist < 320) {
      desired = toP + e.orbit * 0.35;
    }
    // Rock avoidance: steer away from the nearest rock ahead.
    const fx = Math.sin(e.heading), fy = Math.cos(e.heading);
    let avoid = 0;
    this.nearRocks(e.x + fx * 50, e.y + fy * 50, (r) => {
      const rx = r.x - e.x, ry = r.y - e.y;
      const ahead = rx * fx + ry * fy;
      if (ahead < 0 || ahead > 120) return;
      const side = rx * fy - ry * fx;
      if (Math.abs(side) < r.r + e.cls.radius + 10) avoid += side > 0 ? -1.2 : 1.2;
    });
    const err = wrapAngle(desired - e.heading);
    e.aiSteer = clamp(err * 2.2 + avoid, -1, 1);
    e.aiThrust = dist > 140 || e.fleeing > 0 ? 1 : 0.55;
    e.boosting = false;

    if (!p.alive) return;
    const aimErr = Math.abs(wrapAngle(toP - e.heading));
    if (heavy) {
      // Turret: fires a flak spread at the player regardless of heading.
      if (dist < 360 && e.cd1 <= 0) {
        e.cd1 = 1.5 + this.rnd() * 0.6;
        const lead = dist / 300;
        const ax = p.x + p.vx * lead - e.x, ay = p.y + p.vy * lead - e.y, l = Math.hypot(ax, ay) || 1;
        for (let s = -1; s <= 1; s++) {
          const ang = Math.atan2(ax / l, ay / l) + s * 0.09;
          this.fireGun(e, Math.sin(ang), Math.cos(ang), 300, 7, FLAK_E, 0, 2);
        }
      }
    } else if (aimErr < 0.28 && dist < 330 && e.cd1 <= 0) {
      e.cd1 = 0.55 + this.rnd() * 0.35;
      const ang = toP + (this.rnd() - 0.5) * 0.08;
      this.fireGun(e, Math.sin(ang), Math.cos(ang), 400, 5, LASER_E, 0);
    }
  }

  // ------------------------------------------------------------------------------------------
  // Weapons
  // ------------------------------------------------------------------------------------------

  private fireGun(s: Ship, ax: number, ay: number, speed: number, dmg: number, col: number[], jitter: number, gunIndex = -1): void {
    const g = s.cls.guns;
    const n = g.length / 3;
    const gi = gunIndex >= 0 ? gunIndex % n : (s.gunSide = (s.gunSide + 1) % n);
    this.stacks.localToWorld(s.inst, g[gi * 3], g[gi * 3 + 1], g[gi * 3 + 2], this.tmp);
    const a = Math.atan2(ax, ay) + (this.rnd() - 0.5) * jitter;
    const vx = Math.sin(a) * speed + s.vx * 0.5, vy = Math.cos(a) * speed + s.vy * 0.5;
    this.bolts.push({
      x: this.tmp.x, y: this.tmp.y, z: this.tmp.z, vx, vy, vz: -this.tmp.z * 2,
      life: 0.95, dmg, team: s.team, core: col[0], glow: col[1], missile: null, target: null,
    });
    for (let i = 0; i < 3; i++)
      this.particles.spawn(this.tmp.x, this.tmp.y, this.tmp.z, vx * 0.05 + (this.rnd() - 0.5) * 20, vy * 0.05 + (this.rnd() - 0.5) * 20, (this.rnd() - 0.5) * 10, 0.12, 1.6, SPARK, 0, 6);
  }

  private fireMissile(s: Ship, target: Ship | null): void {
    this.stacks.localToWorld(s.inst, 0, 4, -3, this.tmp);
    const inst = makeInstance(this.models.missile, this.id());
    const fx = Math.sin(s.heading), fy = Math.cos(s.heading);
    this.bolts.push({
      x: this.tmp.x, y: this.tmp.y, z: this.tmp.z,
      vx: fx * 160 + s.vx, vy: fy * 160 + s.vy, vz: 0,
      life: 3.6, dmg: 45, team: s.team, core: 0, glow: 0, missile: inst, target,
    });
  }

  private updateBolts(dt: number): void {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      if (b.missile) {
        // Homing (lost inside nebulae): turn toward the target, accelerate to cruise speed.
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
      // Rock hits.
      if (!dead) {
        this.nearRocks(b.x, b.y, (r) => {
          const dx = b.x - r.x, dy = b.y - r.y;
          if (dx * dx + dy * dy > r.r * r.r) return false;
          this.damageRock(r, b.dmg);
          this.sparks(b.x, b.y, b.z, 5, DUST);
          if (b.missile) this.explode(b.x, b.y, b.z, 0.7, null);
          dead = true;
          return true;
        });
      }
      // Ship hits.
      if (!dead) {
        const targets = b.team === TEAM_PLAYER ? this.enemies : this.player.alive ? [this.player] : [];
        for (const s of targets) {
          if (!s.alive) continue;
          const r = s.cls.radius;
          if (Math.abs(b.x - s.x) > r || Math.abs(b.y - s.y) > r) continue;
          if (Math.hypot(b.x - s.x, b.y - s.y) > r) continue;
          this.damage(s, b.dmg, b.x, b.y, b.z);
          dead = true;
          if (b.missile) this.explode(b.x, b.y, b.z, 0.7, null);
          break;
        }
      }
      if (dead) this.bolts.splice(i, 1);
    }
  }

  private damage(s: Ship, dmg: number, x: number, y: number, z: number): void {
    s.inst.flash = 1;
    s.shieldDelay = 2.5;
    let rest = dmg;
    if (s.shield > 0) {
      const absorbed = Math.min(s.shield, rest);
      s.shield -= absorbed;
      rest -= absorbed;
      if (s === this.player && s.shield <= 0) this.say('SHIELDS DOWN', hex(0xff5d5d));
    }
    s.hull -= rest;
    this.sparks(x, y, z, rest > 0 ? 8 : 4, SPARK);
    if (s.hull <= 0 && s.alive) this.kill(s);
  }

  private kill(s: Ship): void {
    s.alive = false;
    const big = s.cls === this.classes.marauder || s === this.player;
    this.explode(s.x, s.y, s.z, big ? 1.6 : 1, s);
    if (s === this.player) {
      this.deadTimer = 3.5;
      const lost = Math.floor(this.credits * 0.1);
      this.credits -= lost;
      this.say(lost > 0 ? `LANCER DESTROYED  -${lost} CR` : 'LANCER DESTROYED', hex(0xff5d5d));
      return;
    }
    this.kills++;
    this.waveKills++;
    this.credits += s.cls.bounty;
    this.say(`${s.cls.name} DESTROYED  +${s.cls.bounty} CR`, hex(0xf2d36b));
    const drops = s.cls === this.classes.marauder ? 3 : this.rnd() < 0.6 ? 1 : 0;
    for (let i = 0; i < drops; i++) this.dropPickup(s.x, s.y, s.vx, s.vy, false, 15 + Math.floor(this.rnd() * 30));
    if (this.waveKills >= 4 + this.wave) {
      this.wave++;
      this.waveKills = 0;
      this.say(`WAVE ${this.wave} - PIRATE ACTIVITY RISING`, hex(0xff7a3a));
    }
  }

  // ------------------------------------------------------------------------------------------
  // Pickups + FX
  // ------------------------------------------------------------------------------------------

  private dropPickup(x: number, y: number, vx: number, vy: number, ore: boolean, value: number): void {
    const inst = makeInstance(ore ? this.models.ore : this.models.crate, this.id());
    const a = this.rnd() * TAU, sp = 10 + this.rnd() * 25;
    this.pickups.push({
      x: x + Math.cos(a) * 8, y: y + Math.sin(a) * 8, z: 0,
      vx: vx * 0.3 + Math.cos(a) * sp, vy: vy * 0.3 + Math.sin(a) * sp,
      value, t: 0, ore, inst,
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
      if (p.alive) {
        const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy);
        if (d < 90 && d > 0.1) {
          const pull = (1 - d / 90) * 240 * dt;
          c.x += (dx / d) * pull;
          c.y += (dy / d) * pull;
        }
        if (d < 18) {
          this.credits += c.value;
          if (c.ore) this.ore++;
          this.say(`+${c.value} CR ${c.ore ? 'ORE' : 'SALVAGE'}`, hex(0x6ff3ff));
          for (let k = 0; k < 14; k++)
            this.particles.spawn(c.x, c.y, c.z, (this.rnd() - 0.5) * 60, (this.rnd() - 0.5) * 60, (this.rnd() - 0.5) * 40, 0.6, 1.4, SALVAGE, 0, 2);
          this.pickups.splice(i, 1);
          continue;
        }
      }
      if (c.t > 50) { this.pickups.splice(i, 1); continue; }
      c.inst.x = c.x; c.inst.y = c.y; c.inst.z = c.z;
      c.inst.yaw = c.t * 1.4;
      c.inst.roll = Math.sin(c.t * 0.9) * 0.4;
    }
  }

  private sparks(x: number, y: number, z: number, n: number, rampC: Uint32Array): void {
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

  /** Fireball + smoke + (for ships) debris. */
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
    if (ship) this.debris(ship.inst, x, y, z, Math.floor(70 * size), ship.vx, ship.vy);
  }
}
