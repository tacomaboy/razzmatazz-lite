/**
 * A new game's flight school, played as an arcade flight sim (docs/tutorial-plan.md).
 *
 * After picking a starter hull, Razz sits down at STARHAND DELUXE, a sit-down cabinet in the arcade by
 * the flight deck that loads that very ship (ui/arcade.ts). The eight steps below then run as the
 * simulation: in flight, in the real sector, in that hull, with the cabinet's announcer on comms.
 * The world it runs in is a throwaway: World.startSim makes it a simulation (no traffic, Mara's call
 * held, nothing hurt and nothing earned), and when the sim ends main.ts drops it and starts the real
 * game in a fresh world exactly as a new game always began (beginReal). So nothing the sim did can
 * leak into the game, and a save written during the sim is the clean start (`checkpoint`).
 *
 * The world calls in here from a few places: update (each step's evidence), absorb (every hit),
 * dockAsked (Enter at a dock prompt), launcher (the training launcher), target (the waypoint). The UI
 * frame reports the map and journal (`seen`), which stop the world while they are open.
 */
import type { InputSource } from '../core/input';
import type { SaveData } from './save';
import type { Ship, Station, World } from './world';
import { CLASSES, R_HELIOS, R_MORVAK, R_OSSAR } from './races';
import { specialOf } from './specials';
import { MANEUVER_COST } from './maneuvers';
import { hex } from '../render/color';
import { sfx } from '../audio/sound';

/** The cabinet's sim (an original name). */
export const SIM_NAME = 'STARHAND DELUXE';
/** Who speaks on the sim's comms: the cabinet's announcer. */
export const SIM_VOICE = 'STARHAND';

// ---- control prompts: one action -> prompt table per input mode ---------------------------------

export type PromptMode = 'keys' | 'touch' | 'pad';
export type SimAction = 'steer' | 'boost' | 'fire' | 'missile' | 'special' | 'driver' | 'roll' | 'recharge' | 'instruments' | 'dock' | 'leave';

export const PROMPTS: Record<PromptMode, Record<SimAction, string>> = {
  keys: {
    steer: 'A/D TURN - W THRUST', boost: 'HOLD W + SHIFT', fire: 'POINT MOUSE - HOLD LEFT CLICK',
    missile: 'AIM UNTIL THE TONE - PRESS F', special: 'PRESS Z', driver: 'HOLD Z UNTIL IT FIRES',
    roll: 'DOUBLE-TAP A OR D', recharge: 'LET BOOST RECHARGE', instruments: 'M MAP - J JOURNAL',
    dock: 'ENTER AT THE DOCK PROMPT', leave: 'ESC - LEAVE THE SIMULATOR',
  },
  touch: {
    steer: 'PUSH THE FLIGHT STICK TOWARD THE BEACON', boost: 'PUSH THE STICK + HOLD BOOST', fire: 'HOLD THE AIM AREA - DRAG TO AIM',
    missile: 'TAP THE DRONE - WAIT FOR THE TONE - TAP MISSILE', special: 'TAP SPECIAL', driver: 'HOLD SPECIAL UNTIL IT FIRES',
    roll: 'FLICK THE FLIGHT STICK SIDEWAYS ACROSS THE BOW', recharge: 'LET BOOST RECHARGE', instruments: 'TAP MAP - TAP JOURNAL',
    dock: 'TAP DOCK', leave: 'PAUSE - LEAVE THE SIMULATOR',
  },
  pad: {
    steer: 'PUSH THE LEFT STICK TOWARD THE BEACON', boost: 'PUSH THE LEFT STICK + HOLD LT', fire: 'AIM THE RIGHT STICK - HOLD RT',
    missile: 'AIM UNTIL THE TONE - PRESS B', special: 'PRESS X', driver: 'HOLD X UNTIL IT FIRES',
    roll: 'FLICK THE LEFT STICK SIDEWAYS ACROSS THE BOW', recharge: 'LET BOOST RECHARGE', instruments: 'D-PAD UP MAP - D-PAD DOWN JOURNAL',
    dock: 'PRESS A AT THE DOCK PROMPT', leave: 'START - LEAVE THE SIMULATOR',
  },
};

/** Which table the prompts read from: the input the player last used (a pad, the touch controls, else keys and mouse). */
export function promptMode(source: InputSource, touchUi: boolean): PromptMode {
  return source === 'pad' ? 'pad' : touchUi ? 'touch' : 'keys';
}

// ---- the course ---------------------------------------------------------------------------------

export type StepId = 'helm' | 'boost' | 'guns' | 'missile' | 'special' | 'roll' | 'instruments' | 'dock';
export const STEPS: StepId[] = ['helm', 'boost', 'guns', 'missile', 'special', 'roll', 'instruments', 'dock'];

/** The hull's special, in the announcer's words. */
function specialLine(race: number, name: string): string {
  if (race === R_MORVAK) return 'FACE THE DRONE. CATCH IT WITH THE SALVAGE HARPOON.';
  if (race === R_HELIOS) return 'ENGAGE SOLAR VEIL. YOUR SIGNAL SHOULD DISAPPEAR. THE DRONE WILL PRETEND NOT TO MIND.';
  if (race === R_OSSAR) return 'HOLD THE MASS DRIVER CONTROL UNTIL THE SLUG CLEARS THE NOSE. THE DRONE CAN TAKE IT. IT IS NOT REALLY THERE.';
  return `USE THE ${name}. EVERY HULL HAS ONE TRICK. THIS IS YOURS.`;
}

/** Seconds of "STEP CLEAR" before the next step comes up. */
const CLEAR_PAUSE = 1.3;
/** How far ahead the drone hangs at its steps: on screen in the default view, well inside a harpoon's reach and cone. */
const DRONE_AHEAD = 180;

export class Tutorial {
  /** Index into STEPS. */
  step = 0;
  /** 'run' while the course is flown; 'card' once it is over (finished, or left), until main.ts starts the real game. */
  phase: 'run' | 'card' = 'run';
  /** The player left before the end. */
  left = false;
  /** Seconds in the sim (its clock stops while the map or journal is open), and practice hits on the drone. */
  time = 0;
  hits = 0;
  /** Seconds the end card has been up (main.ts counts it). */
  cardT = 0;
  /** Which prompt table the hints read (main.ts follows the input last used). */
  mode: PromptMode = 'keys';
  /** The practice target: a hologram (drawn as a ghost), unarmed, never hurt. */
  drone: Ship | null = null;
  /** The marker flown to at the first two steps. */
  beacon: { x: number; y: number; r: number } | null = null;
  /** The station the last step docks at. */
  home: Station | null = null;
  /** What the announcer is saying, how much of it has typed out, how long it has been up; and a count of lines said. */
  say = '';
  chars = 0;
  sayT = 0;
  serial = 0;
  /** Seconds left of the "step clear" beat (negative: none). */
  clear = -1;
  /** This step's evidence. */
  private ev = { steer: false, thrust: false, boostT: 0, crossed: false, hit: false, map: false, journal: false };

  constructor(
    private w: World,
    /** The hull picked in the opening, and the opening's answers (for Mara's call once the sim is over). */
    readonly ship: { race: number; cls: number },
    readonly flags: string[],
    readonly log: string[],
    /** The real game as it will begin: what a save written during the sim holds. */
    readonly checkpoint: SaveData,
    private makeDrone: () => Ship,
  ) {
    this.enter(0);
  }

  get id(): StepId { return STEPS[Math.min(this.step, STEPS.length - 1)]; }

  /** Only a hull without missiles gets the training launcher, and only for the launch step. */
  get launcher(): boolean {
    return this.phase === 'run' && this.id === 'missile' && CLASSES[this.ship.cls].missiles <= 0;
  }

  /** The objective line and the hint under it. */
  get objective(): { head: string; title: string; hint: string } {
    const head = `STEP ${Math.min(this.step, STEPS.length - 1) + 1}/${STEPS.length}`;
    const P = PROMPTS[this.mode];
    const sp = specialOf(this.ship.race);
    switch (this.id) {
      case 'helm': return { head, title: 'FLY TO THE BEACON', hint: P.steer };
      case 'boost': return { head, title: 'BOOST PAST THE BEACON', hint: P.boost };
      case 'guns': return { head, title: 'HIT THE PRACTICE DRONE', hint: P.fire };
      case 'missile': return { head, title: 'LOCK AND LAUNCH', hint: P.missile };
      case 'special': return { head, title: `USE ${sp.name}`, hint: sp.key === 'driver' ? P.driver : P.special };
      case 'roll': return { head, title: 'PERFORM A BARREL ROLL', hint: this.w.host.ship.boost < MANEUVER_COST.roll ? P.recharge : P.roll };
      case 'instruments': return { head, title: `${this.ev.map ? 'MAP OPENED' : 'OPEN MAP'} - ${this.ev.journal ? 'JOURNAL OPENED' : 'OPEN JOURNAL'}`, hint: P.instruments };
      case 'dock': return { head, title: `DOCK AT ${this.home?.def.name ?? 'THE STATION'}`, hint: P.dock };
    }
  }

  /** Where the waypoint points (World.objectivePos). */
  target(): { x: number; y: number; label: string } | null {
    if (this.phase !== 'run') return null;
    if (this.beacon) return { x: this.beacon.x, y: this.beacon.y, label: 'BEACON' };
    if (this.drone && this.drone.alive) return { x: this.drone.x, y: this.drone.y, label: 'PRACTICE DRONE' };
    if (this.home) return { x: this.home.x, y: this.home.y, label: this.home.def.name };
    return null;
  }

  private speak(text: string): void {
    this.say = text;
    this.chars = 0;
    this.sayT = 0;
    this.serial++;
    sfx('comm');
  }

  /** Ahead of the pilot's nose (turned by `off`), `d` out. */
  private ahead(d: number, off = 0): { x: number; y: number } {
    const p = this.w.host.ship, a = p.heading + off;
    return { x: p.x + Math.sin(a) * d, y: p.y + Math.cos(a) * d };
  }

  /** The drone, at rest in front of the nose. */
  private placeDrone(): void {
    if (!this.drone || !this.drone.alive) this.drone = this.makeDrone();
    const d = this.drone, at = this.ahead(DRONE_AHEAD);
    d.x = at.x; d.y = at.y; d.vx = d.vy = 0; d.angVel = 0;
    d.heading = this.w.host.ship.heading + Math.PI;
    d.inst.x = d.x; d.inst.y = d.y; d.inst.yaw = d.heading;
  }

  /** The hologram switches off: gone, with nothing left to lock or chase. */
  private dropDrone(): void {
    const d = this.drone;
    if (!d) return;
    d.alive = false;
    const q = this.w.host;
    if (q.lock === d || q.lockOn === d) { q.lock = null; q.lockOn = null; q.lockT = 0; }
    if (q.selected === d) q.selected = null;
    this.drone = null;
  }

  /** Into a step: set its scene, and the announcer says its line once. */
  goto(i: number): void { this.enter(i); }

  private enter(i: number): void {
    this.step = i;
    this.clear = -1;
    this.ev = { steer: false, thrust: false, boostT: 0, crossed: false, hit: false, map: false, journal: false };
    this.beacon = null;
    const p = this.w.host.ship, sp = specialOf(this.ship.race);
    switch (this.id) {
      case 'helm': {
        const at = this.ahead(650, 0.5);
        this.beacon = { ...at, r: 80 };
        this.speak(`WELCOME TO ${SIM_NAME}. YOUR OWN SHIP, TO THE RIVET. TURN TOWARD THE BEACON. GIVE IT SOME THRUST.`);
        break;
      }
      case 'boost': {
        const at = this.ahead(1300);
        this.beacon = { ...at, r: 130 };
        this.speak('KEEP THRUST ON. ADD BOOST. THERE IS ROOM. THERE IS ALWAYS ROOM IN HERE.');
        break;
      }
      case 'guns':
        this.placeDrone();
        this.speak('TRAINING DRONE AHEAD. IT IS MADE OF LIGHT AND HOLDS NO GRUDGES. POINT THE NOSE AT IT. ONE HIT WILL DO.');
        break;
      case 'missile':
        if (!this.drone || !this.drone.alive || Math.hypot(this.drone.x - p.x, this.drone.y - p.y) > 1400) this.placeDrone();
        this.speak(this.launcher
          ? 'THIS HULL HAS NO LAUNCHER. SIMULATED LAUNCHER ONLINE FOR THIS EXERCISE. KEEP THE DRONE IN YOUR SIGHT UNTIL THE LOCK TONE. THEN LAUNCH.'
          : 'KEEP THE DRONE IN YOUR SIGHT UNTIL THE LOCK TONE. THEN LAUNCH.');
        break;
      case 'special':
        // Back in the harpoon's arc and reach, and the special ready to go.
        this.placeDrone();
        p.spCd = 0;
        this.speak(specialLine(this.ship.race, sp.name));
        break;
      case 'roll':
        this.dropDrone();
        this.speak('ROLL ONCE. THE SEAT IS BOLTED DOWN.');
        break;
      case 'instruments':
        this.speak('OPEN THE SECTOR MAP TO FIND PORT. THE JOURNAL KEEPS YOUR ORDERS. LOOK AT BOTH, THEN CLOSE THEM.');
        break;
      case 'dock': {
        // The nearest station that would take Razz in.
        let best = Infinity;
        for (const st of this.w.stations) {
          if (!st.lawful || st.planet) continue;
          const d = Math.hypot(st.x - p.x, st.y - p.y);
          if (d < best) { best = d; this.home = st; }
        }
        const name = this.home?.def.name ?? 'THE STATION';
        this.speak(`LAST ONE. APPROACH ${name}. REQUEST DOCKING WHEN THE STATION ANSWERS. THE CABINET WILL HANDLE THE CLAMPS.`);
        break;
      }
    }
  }

  /** The step is done: a short beat, then the next (after the last, the end card). */
  private done(): void {
    if (this.clear >= 0) return;
    sfx('objective');
    if (this.step + 1 >= STEPS.length) { this.finish(false); return; }
    this.clear = CLEAR_PAUSE;
  }

  private finish(left: boolean): void {
    if (this.phase !== 'run') return;
    this.left = left;
    this.phase = 'card';
    this.cardT = 0;
    this.beacon = null;
    this.dropDrone();
  }

  /** ESC / the pause menu's LEAVE THE SIMULATOR: straight to the end card. */
  leave(): void {
    if (this.phase !== 'run') return;
    sfx('uiBack');
    this.finish(true);
  }

  /** Each world step (world.update): the clock, the typewriter, and the current step's evidence. */
  update(dt: number): void {
    if (this.phase !== 'run') return;
    this.time += dt;
    this.sayT += dt;
    this.chars = Math.min(this.say.length, this.chars + dt * 48);
    if (this.clear >= 0) {
      this.clear -= dt;
      if (this.clear < 0) this.enter(this.step + 1);
      return;
    }
    const pilot = this.w.host, p = pilot.ship, ev = this.ev;
    const near = (b: { x: number; y: number; r: number }): boolean => Math.hypot(b.x - p.x, b.y - p.y) < b.r + p.rad;
    switch (this.id) {
      case 'helm':
        if (pilot.steerCmd.steer !== 0) ev.steer = true;
        if (pilot.steerCmd.thrust > 0) ev.thrust = true;
        if (ev.steer && ev.thrust && this.beacon && near(this.beacon)) this.done();
        break;
      case 'boost':
        if (p.boosting) ev.boostT += dt;
        if (this.beacon && near(this.beacon)) ev.crossed = true;
        if (ev.boostT >= 0.5 && ev.crossed) this.done();
        break;
      case 'guns':
        if (ev.hit) this.done();
        break;
      case 'missile':
        // A missile in flight, launched from Razz's ship and homing on the drone (so the lock was complete).
        if (this.drone && this.w.bolts.some((b) => b.missile && b.owner === p && b.target === this.drone)) this.done();
        break;
      case 'special':
        // A special that went off starts its recharge (a harpoon that found nothing, an early release of the driver, do not).
        if (p.spCd > 0) this.done();
        break;
      case 'roll':
        if (pilot.maneuver?.kind === 'roll') this.done();
        break;
      default:
        break;
    }
  }

  /** The UI frame: whether the sector map and the journal are open (they stop the world, so update cannot see them). */
  seen(map: boolean, journal: boolean): void {
    if (this.phase !== 'run' || this.id !== 'instruments' || this.clear >= 0) return;
    if (map) this.ev.map = true;
    if (journal) this.ev.journal = true;
    if (this.ev.map && this.ev.journal && !map && !journal) this.done();
  }

  /**
   * Any hit in the sim (World.damage asks first). True: the world only shows it. The drone counts
   * Razz's hits and takes nothing; Razz takes nothing; and nothing Razz hits is hurt (no kills, standing or loot).
   */
  absorb(s: Ship, attacker: Ship | null): boolean {
    const me = this.w.host.ship;
    if (s === this.drone) {
      if (attacker === me && this.phase === 'run') { this.hits++; this.ev.hit = true; }
      return true;
    }
    return s === me || attacker === me;
  }

  /** Enter at a dock prompt (World.beginDock asks first): the last step's goal; before it, not yet. Never a real docking. */
  dockAsked(): void {
    if (this.phase !== 'run') return;
    if (this.id === 'dock' && this.clear < 0) { sfx('dockClamp'); this.done(); return; }
    this.w.tell(this.w.host, 'SIMULATOR: DOCKING COMES LAST', hex(0xffb84a));
  }

  /** The arcade's verdict, by time and hits. */
  get rank(): string {
    if (this.left) return 'ROOKIE';
    if (this.time <= 150 && this.hits >= 6) return 'ACE';
    if (this.time <= 300 || this.hits >= 6) return 'HOTSHOT';
    return 'ROOKIE';
  }

  get score(): number {
    return this.hits * 100 + (this.left ? 0 : 1000 + Math.max(0, Math.round(300 - this.time)) * 10);
  }
}

/** The real game, begun as a new game always has: Razz in the hull picked, and Mara's first call (after the sim, in a fresh world). */
export function beginReal(w: World, ship: { race: number; cls: number }, flags: string[], log: string[]): void {
  w.chooseStarter(w.local, ship.race, ship.cls);
  w.story.begin(flags, log);
}
