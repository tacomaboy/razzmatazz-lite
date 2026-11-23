/**
 * A new game's flight school, played as an arcade flight sim (docs/tutorial-plan.md).
 *
 * After picking a starter hull, Razz sits down at STARHAND DELUXE, a sit-down cabinet in the arcade by
 * the flight deck that loads that very ship (ui/arcade.ts). The steps below then run as the
 * simulation: in flight, in the real sector, in that hull, with the cabinet's announcer on comms.
 * After the light hull's eight come two short lessons: a sim destroyer (her weight, her turrets,
 * targeting, a missile lock, knocking a holo frigate's shields down), then a small boarding of that
 * frigate on foot (BoardingSetup.sim: two crewmen, one locked door, nobody hurt), out at her airlock.
 * The world it runs in is a throwaway: World.startSim makes it a simulation (no traffic, Mara's call
 * held, nothing hurt and nothing earned), and when the sim ends main.ts drops it and starts the real
 * game in a fresh world exactly as a new game always began (beginReal). At a port the cabinet can
 * load one lesson set and return Razz to the docked world when the game ends.
 *
 * The world calls in here from a few places: update (each step's evidence), absorb (every hit),
 * dockAsked (Enter at a dock prompt), launcher (the training launcher), target (the waypoint), and for
 * the warship and boarding lessons gunFired, tooHeavy, picked, mayBoard and offDeck. The UI frame
 * reports the map and journal (`seen`), which stop the world while they are open, and steps the
 * lessons aboard (`aboard`), where the world is stopped too.
 */
import type { InputSource } from '../core/input';
import type { SaveData } from './save';
import { B_PD, BATTERY_SHORT, type Pilot, type Ship, type Station, type World } from './world';
import { CLASSES, C_DESTROYER, C_FRIGATE, R_HELIOS, R_MORVAK, R_OSSAR, starterCredits } from './races';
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
export type SimAction = 'steer' | 'boost' | 'fire' | 'missile' | 'special' | 'driver' | 'roll' | 'recharge' | 'instruments' | 'dock' | 'leave'
  | 'heavy' | 'turrets' | 'pick' | 'lock' | 'shields' | 'board' | 'walk' | 'use' | 'capture' | 'airlock';

export const PROMPTS: Record<PromptMode, Record<SimAction, string>> = {
  keys: {
    steer: 'A/D TURN - W THRUST', boost: 'HOLD W + SHIFT', fire: 'POINT MOUSE - HOLD LEFT CLICK',
    missile: 'AIM UNTIL THE TONE - PRESS F', special: 'PRESS Z', driver: 'HOLD Z UNTIL IT FIRES',
    roll: 'DOUBLE-TAP A OR D', recharge: 'LET BOOST RECHARGE', instruments: 'M MAP - J JOURNAL',
    dock: 'ENTER AT THE DOCK PROMPT', leave: 'ESC - LEAVE THE SIMULATOR',
    heavy: 'A/D TURN - DOUBLE-TAP A OR D TO TRY A ROLL', turrets: 'CURSOR ON THE FRIGATE - HOLD LEFT CLICK - A/D TURN',
    pick: 'MIDDLE CLICK THE FRIGATE - OR PRESS T', lock: 'KEEP HER TARGETED UNTIL THE TONE - PRESS F',
    shields: 'CURSOR ON HER - HOLD LEFT CLICK - F FOR MISSILES', board: 'ENTER AT THE BOARD PROMPT',
    walk: 'WASD WALK - HOLD SHIFT RUN - POINT AND CLICK TO FIRE', use: 'E AT THE PADLOCK - THEN THE ARROW KEYS SHOWN',
    capture: 'SHOOT THE CREW - E AT THE BRIDGE CONSOLE', airlock: 'FOLLOW THE ARROW - E AT THE AIRLOCK',
  },
  touch: {
    steer: 'PUSH THE FLIGHT STICK TOWARD THE BEACON', boost: 'PUSH THE STICK + HOLD BOOST', fire: 'HOLD THE AIM AREA - DRAG TO AIM',
    missile: 'TAP THE DRONE - WAIT FOR THE TONE - TAP MISSILE', special: 'TAP SPECIAL', driver: 'HOLD SPECIAL UNTIL IT FIRES',
    roll: 'FLICK THE FLIGHT STICK SIDEWAYS ACROSS THE BOW', recharge: 'LET BOOST RECHARGE', instruments: 'TAP MAP - TAP JOURNAL',
    dock: 'TAP DOCK', leave: 'PAUSE - LEAVE THE SIMULATOR',
    heavy: 'PUSH THE FLIGHT STICK SIDEWAYS - THEN FLICK IT', turrets: 'HOLD THE AIM AREA ON THE FRIGATE - STICK TO TURN',
    pick: 'TAP THE FRIGATE', lock: 'KEEP HER TARGETED UNTIL THE TONE - TAP MISSILE',
    shields: 'HOLD THE AIM AREA ON HER - TAP MISSILE', board: 'TAP BOARD',
    walk: 'THE STICK WALKS - ALL THE WAY RUNS - TAP THE DECK OR HOLD FIRE', use: 'TAP USE AT THE PADLOCK - THEN TAP THE ARROWS SHOWN',
    capture: 'HOLD FIRE ON THE CREW - USE AT THE BRIDGE CONSOLE', airlock: 'FOLLOW THE ARROW - USE AT THE AIRLOCK',
  },
  pad: {
    steer: 'PUSH THE LEFT STICK TOWARD THE BEACON', boost: 'PUSH THE LEFT STICK + HOLD LT', fire: 'AIM THE RIGHT STICK - HOLD RT',
    missile: 'AIM UNTIL THE TONE - PRESS B', special: 'PRESS X', driver: 'HOLD X UNTIL IT FIRES',
    roll: 'FLICK THE LEFT STICK SIDEWAYS ACROSS THE BOW', recharge: 'LET BOOST RECHARGE', instruments: 'D-PAD UP MAP - D-PAD DOWN JOURNAL',
    dock: 'PRESS A AT THE DOCK PROMPT', leave: 'START - LEAVE THE SIMULATOR',
    heavy: 'LEFT STICK TURNS - FLICK IT TO TRY A ROLL', turrets: 'AIM THE RIGHT STICK AT HER - HOLD RT - LEFT STICK TURNS',
    pick: 'PRESS R3 TO TARGET HER', lock: 'KEEP HER TARGETED UNTIL THE TONE - PRESS B',
    shields: 'AIM THE RIGHT STICK AT HER - HOLD RT - B FOR MISSILES', board: 'PRESS A AT THE BOARD PROMPT',
    walk: 'LEFT STICK WALKS - CLICK IT TO RUN - RIGHT STICK AIMS - RT FIRES', use: 'X AT THE PADLOCK - THEN THE D-PAD ARROWS SHOWN',
    capture: 'SHOOT THE CREW - X AT THE BRIDGE CONSOLE', airlock: 'FOLLOW THE ARROW - X AT THE AIRLOCK',
  },
};

/** Which table the prompts read from: the input the player last used (a pad, the touch controls, else keys and mouse). */
export function promptMode(source: InputSource, touchUi: boolean): PromptMode {
  return source === 'pad' ? 'pad' : touchUi ? 'touch' : 'keys';
}

// ---- the course ---------------------------------------------------------------------------------

export type StepId = 'helm' | 'boost' | 'guns' | 'missile' | 'special' | 'roll' | 'instruments' | 'dock'
  | 'warship' | 'turrets' | 'target' | 'lock' | 'shields'
  | 'board' | 'deck' | 'use' | 'capture' | 'airlock';
export const STEPS: StepId[] = [
  // The light hull Razz picked.
  'helm', 'boost', 'guns', 'missile', 'special', 'roll', 'instruments', 'dock',
  // A sim destroyer, against a holo frigate.
  'warship', 'turrets', 'target', 'lock', 'shields',
  // Aboard that frigate, on foot.
  'board', 'deck', 'use', 'capture', 'airlock',
];
const at = (id: StepId): number => STEPS.indexOf(id);
/** The first step in the sim's warship. */
export const WARSHIP_FROM = at('warship');
const BOARDING_FROM = at('board');
export type Lesson = 'all' | 'flight' | 'warship' | 'boarding';
// End is exclusive. Deck shots never hit the flight hologram, so boarding grades use time alone.
const COURSES = {
  all: { start: 0, end: STEPS.length, aceTime: 330, parTime: 600, aceHits: 6 },
  flight: { start: 0, end: WARSHIP_FROM, aceTime: 150, parTime: 270, aceHits: 1 },
  warship: { start: WARSHIP_FROM, end: BOARDING_FROM, aceTime: 90, parTime: 150, aceHits: 6 },
  boarding: { start: BOARDING_FROM, end: STEPS.length, aceTime: 90, parTime: 180, aceHits: 0 },
};

/** What the world hands the sim to build its scenes with (World.startSim). */
export interface SimHooks {
  /** The practice drone (a light hologram). */
  drone: () => Ship;
  /** The warship lessons' hologram frigate. */
  target: () => Ship;
  /** Put Razz in this hull (the sim's warship). */
  hull: (race: number, cls: number) => void;
}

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
/** How far out the frigate hangs off the destroyer's starboard side: on screen with her in the default view. */
const TARGET_OUT = 260;
/**
 * Where off the bow (radians to starboard): for the turrets lesson just inside the starboard battery's
 * arc, so a small turn brings her into the helm gun's as well (the arcs meet 40 degrees off the bow);
 * after it on the beam, where the launcher aft bears too.
 */
const TARGET_TURRETS = (55 * Math.PI) / 180;
const TARGET_BEAM = Math.PI / 2;
/** The frigate's shields for the shields lesson: a few volleys' worth, not a siege. */
const TARGET_SHIELD = 60;
/** The warship lesson: this much turning (radians) on the helm. */
const TURN_NEEDED = Math.PI / 2;
/** The deck lesson: how far to walk (deck units: a couple of seconds), and how low the breath bar must run (a second or so of sprint). */
const WALK_NEEDED = 40;
const BREATH_NEEDED = 0.75;

/** A step's evidence, fresh. */
function freshEvidence() {
  return {
    steer: false, thrust: false, boostT: 0, crossed: false, hit: false, map: false, journal: false,
    // The warship lessons: turning done on the helm, a stunt refused, the batteries fired (a bit each), the frigate picked by hand.
    turned: 0, heavy: false, bats: 0, picked: false,
  };
}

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
  /** The practice target: a hologram (drawn as a ghost), unarmed, never hurt. A drone, then from the warship lessons the frigate. */
  drone: Ship | null = null;
  /** The marker flown to at the first two steps. */
  beacon: { x: number; y: number; r: number } | null = null;
  /** The station the last light-hull step docks at. */
  home: Station | null = null;
  /** What the announcer is saying, how much of it has typed out, how long it has been up; and a count of lines said. */
  say = '';
  chars = 0;
  sayT = 0;
  serial = 0;
  /** Seconds left of the "step clear" beat (negative: none). */
  clear = -1;
  /** Razz is in the sim's destroyer (from the warship lessons on). */
  warship = false;
  /** This step's evidence. */
  private ev = freshEvidence();
  /** The heading last frame (the warship lesson adds up the turning). */
  private lastHeading = 0;
  /** The hull Razz really starts in, when it is not the one the sim flies (a warship starter: the cabinet flies her race's fighter). */
  real: { race: number; cls: number } | null = null;

  constructor(
    private w: World,
    /** The hull picked in the opening, and the opening's answers (for Mara's call once the sim is over). */
    readonly ship: { race: number; cls: number },
    readonly flags: string[],
    readonly log: string[],
    /** A clean opening snapshot, without training progress. */
    readonly checkpoint: SaveData,
    private hooks: SimHooks,
    readonly lesson: Lesson = 'all',
  ) {
    this.enter(COURSES[lesson].start);
  }

  get id(): StepId { return STEPS[Math.min(this.step, STEPS.length - 1)]; }
  get stepNumber(): number { return this.step - COURSES[this.lesson].start + 1; }
  get stepCount(): number { return COURSES[this.lesson].end - COURSES[this.lesson].start; }

  /** Only a hull without missiles gets the training launcher, and only for the launch step. */
  get launcher(): boolean {
    return this.phase === 'run' && this.id === 'missile' && CLASSES[this.ship.cls].missiles <= 0;
  }

  /** The objective line and the hint under it. */
  get objective(): { head: string; title: string; hint: string } {
    const head = `STEP ${this.stepNumber}/${this.stepCount}`;
    const P = PROMPTS[this.mode];
    const sp = specialOf(this.ship.race);
    const ev = this.ev, b = this.w.host.boarding, drill = b?.drill;
    const tick = (ok: boolean, yes: string, no: string): string => (ok ? yes : no);
    switch (this.id) {
      case 'helm': return { head, title: 'FLY TO THE BEACON', hint: P.steer };
      case 'boost': return { head, title: 'BOOST PAST THE BEACON', hint: P.boost };
      case 'guns': return { head, title: 'HIT THE PRACTICE DRONE', hint: P.fire };
      case 'missile': return { head, title: 'LOCK AND LAUNCH', hint: P.missile };
      case 'special': return { head, title: `USE ${sp.name}`, hint: sp.key === 'driver' ? P.driver : P.special };
      case 'roll': return { head, title: 'PERFORM A BARREL ROLL', hint: this.w.host.ship.boost < MANEUVER_COST.roll ? P.recharge : P.roll };
      case 'instruments': return { head, title: `${this.ev.map ? 'MAP OPENED' : 'OPEN MAP'} - ${this.ev.journal ? 'JOURNAL OPENED' : 'OPEN JOURNAL'}`, hint: P.instruments };
      case 'dock': return { head, title: `DOCK AT ${this.home?.def.name ?? 'THE STATION'}`, hint: P.dock };
      case 'warship': return { head, title: `${tick(ev.turned >= TURN_NEEDED, 'TURNED', 'TURN A QUARTER CIRCLE')} - ${tick(ev.heavy, 'TOO HEAVY', 'TRY A ROLL')}`, hint: P.heavy };
      case 'turrets': {
        const n = this.batteries();
        return { head, title: `HIT HER WITH TWO BATTERIES ${Math.min(2, n.length)}/2${n.length ? ` (${n.join(' ')})` : ''}`, hint: P.turrets };
      }
      case 'target': return { head, title: 'TARGET THE FRIGATE', hint: P.pick };
      case 'lock': return { head, title: this.drone && this.w.host.lock === this.drone ? 'LOCKED - LAUNCH' : 'LOCK HER AND LAUNCH', hint: P.lock };
      case 'shields': {
        const d = this.drone, pct = d && d.shieldMax > 0 ? Math.ceil((d.shield / d.shieldMax) * 100) : 0;
        return { head, title: `KNOCK DOWN HER SHIELDS - ${pct}%`, hint: P.shields };
      }
      case 'board': return { head, title: 'BOARD THE FRIGATE', hint: P.board };
      case 'deck': return {
        head, hint: P.walk,
        title: `${tick((drill?.walked ?? 0) >= WALK_NEEDED, 'WALKED', 'WALK')} - ${tick((drill?.breath ?? 1) <= BREATH_NEEDED, 'RAN', 'RUN')} - ${tick(!!drill?.fired, 'FIRED', 'FIRE')}`,
      };
      case 'use': return { head, title: 'HACK THE LOCKED DOOR', hint: P.use };
      case 'capture': return { head, title: `TAKE THE BRIDGE${b?.bridgeHeld ? ' (HELD)' : ''} - CREW LEFT ${b ? b.holdout() : '-'}`, hint: P.capture };
      case 'airlock': return { head, title: 'BACK TO THE AIRLOCK', hint: P.airlock };
    }
  }

  /** Where the waypoint points (World.objectivePos). */
  target(): { x: number; y: number; label: string } | null {
    if (this.phase !== 'run') return null;
    if (this.beacon) return { x: this.beacon.x, y: this.beacon.y, label: 'BEACON' };
    if (this.drone && this.drone.alive) return { x: this.drone.x, y: this.drone.y, label: this.drone.label };
    if (this.home && !this.warship) return { x: this.home.x, y: this.home.y, label: this.home.def.name };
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
    if (!this.drone || !this.drone.alive) this.drone = this.hooks.drone();
    const d = this.drone, at = this.ahead(DRONE_AHEAD);
    d.x = at.x; d.y = at.y; d.vx = d.vy = 0; d.angVel = 0;
    d.heading = this.w.host.ship.heading + Math.PI;
    d.inst.x = d.x; d.inst.y = d.y; d.inst.yaw = d.heading;
  }

  /**
   * The holo frigate, at rest `out` from the destroyer, `bearing` off her bow to starboard, lying
   * parallel to her (close alongside for the boarding), with these shields.
   */
  private placeTarget(out: number, shield: number, bearing = TARGET_BEAM): void {
    if (this.drone && this.drone.cls < C_FRIGATE) this.dropDrone();
    if (!this.drone || !this.drone.alive) this.drone = this.hooks.target();
    const d = this.drone, p = this.w.host.ship, pos = this.ahead(out, bearing);
    d.x = pos.x; d.y = pos.y; d.vx = d.vy = 0; d.angVel = 0;
    d.heading = p.heading;
    d.inst.x = d.x; d.inst.y = d.y; d.inst.yaw = d.heading;
    d.shieldMax = Math.max(1, shield);
    d.shield = shield;
    d.shieldDelay = 3;
  }

  /** The batteries (by short name) fired so far at the turrets lesson. */
  private batteries(): string[] {
    return BATTERY_SHORT.filter((_, i) => (this.ev.bats >> i) & 1);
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
    this.ev = freshEvidence();
    this.beacon = null;
    // (The cabinet's destroyer goes in first, even when a later step is the first one played: `goto`.)
    if (i >= WARSHIP_FROM && !this.warship) this.intoWarship();
    const pilot = this.w.host, p = pilot.ship, sp = specialOf(this.ship.race);
    this.lastHeading = p.heading;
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
        this.speak(`LAST ONE IN THIS HULL. APPROACH ${name}. REQUEST DOCKING WHEN THE STATION ANSWERS. THE CABINET WILL HANDLE THE CLAMPS.`);
        break;
      }
      case 'warship':
        this.speak('BONUS ROUND. NEW CARTRIDGE: A DESTROYER. SHE TURNS LIKE A CATHEDRAL AND DOES NO STUNTS. TURN HER A QUARTER CIRCLE, THEN TRY A ROLL AND HEAR WHAT SHE SAYS.');
        break;
      case 'turrets':
        this.placeTarget(TARGET_OUT, TARGET_SHIELD, TARGET_TURRETS);
        this.speak('HOLO FRIGATE OFF YOUR STARBOARD BOW. YOUR TURRETS AIM AT THE CURSOR AND FIRE ON THE BEAT OF THE MUSIC. THE DOTTED ARCS SHOW WHICH GUNS BEAR. THE WEAPONS LIST, LOWER LEFT, NAMES EVERY BATTERY. HOLD FIRE ON HER AND TURN TOWARD HER UNTIL A SECOND BATTERY JOINS IN.');
        break;
      case 'target':
        // (A lock made by pointing at her picks her as well: this step wants the pick made by hand.)
        pilot.selected = pilot.lock = pilot.lockOn = null;
        pilot.lockT = 0;
        // (On the beam from here on: the launcher aft bears there, for the next step.)
        this.placeTarget(TARGET_OUT, TARGET_SHIELD);
        this.speak('POINTING IS NOT TARGETING. MIDDLE CLICK HER TO MAKE HER YOUR TARGET. T STEPS THROUGH EVERYTHING NEAR, NEAREST FIRST.');
        break;
      case 'lock':
        if (!this.drone || !this.drone.alive) this.placeTarget(TARGET_OUT, TARGET_SHIELD);
        this.speak('SHE CARRIES A LAUNCHER AFT. KEEP THE FRIGATE TARGETED UNTIL THE LOCK TONE. THE WEAPONS LIST WILL SAY LOCK. THEN LAUNCH.');
        break;
      case 'shields':
        this.placeTarget(TARGET_OUT, TARGET_SHIELD);
        this.speak('NOBODY BOARDS A WARSHIP WITH HER SHIELDS UP. KNOCK THEM DOWN. GUNS, MISSILES, ANYTHING. HER HULL IS NOT REALLY THERE, SO ONLY THE SHIELDS GO.');
        break;
      case 'board':
        // Alongside, shields down, both stopped: the board prompt comes up at once.
        p.vx = p.vy = 0; p.angVel = 0;
        this.placeTarget(p.rad + 70, 0);
        this.speak('SHIELDS DOWN. THE CABINET BRINGS HER ALONGSIDE. REQUEST BOARDING AT THE PROMPT. THIS PART IS ON FOOT.');
        break;
      case 'deck':
        this.speak('YOU ARE ABOARD. WALK. RUN UNTIL THE BREATH BAR DIPS: IT COMES BACK AS YOU WALK. THEN FIRE YOUR SIDEARM. HER CREW ARE HOLOGRAMS TOO. NOTHING IN HERE CAN HURT YOU.');
        break;
      case 'use':
        this.speak(`${this.useName()} USES WHAT IS NEAR. A PADLOCK MARKS A LOCKED DOOR: ${this.useName()} STARTS THE HACK, THEN ${this.mode === 'touch' ? 'TAP' : this.mode === 'pad' ? 'THE D-PAD PRESSES' : 'PRESS'} THE ARROWS AS THEY SHOW. THE LITTLE SCREEN MARKS THE BRIDGE CONSOLE. GREEN IS A LOCKER. A WHITE FLAG IS A CREWMAN WHO HAS GIVEN UP. THE BRIDGE DOOR IS LOCKED. OPEN IT.`);
        break;
      case 'capture':
        this.speak('TO TAKE A SHIP YOU NEED HER BRIDGE AND EVERY ONE OF HER CREW. CLEAR THE BRIDGE, HACK ITS CONSOLE, AND DEFEAT BOTH CREWMEN, IN EITHER ORDER.');
        break;
      case 'airlock':
        this.speak(`SHE IS YOURS. FOR PRETEND. THE ARROW POINTS TO THE AIRLOCK. ${this.useName()} AT THE HATCH TAKES YOU BACK TO YOUR SHIP.`);
        break;
    }
  }

  /**
   * The cabinet swaps cartridges: Razz in a destroyer of the race picked, out in clear space and
   * stopped. (This world is thrown away after the sim, so the hull Razz chose is untouched.)
   */
  private intoWarship(): void {
    this.warship = true;
    this.dropDrone();
    this.hooks.hull(this.ship.race, C_DESTROYER);
    const pilot = this.w.host, p = pilot.ship;
    pilot.selected = pilot.lock = pilot.lockOn = null;
    pilot.lockT = 0;
    // Well clear of the nearest station (the dock step left Razz at one), facing away from it.
    let near: Station | null = null, nd = Infinity;
    for (const st of this.w.stations) {
      const d = Math.hypot(st.x - p.x, st.y - p.y);
      if (d < nd) { nd = d; near = st; }
    }
    if (near && nd < 1800) {
      const a = nd > 1 ? Math.atan2(p.x - near.x, p.y - near.y) : p.heading;
      p.x = near.x + Math.sin(a) * 1800;
      p.y = near.y + Math.cos(a) * 1800;
      p.heading = a;
    }
    p.vx = p.vy = 0; p.angVel = 0;
    p.inst.x = p.x; p.inst.y = p.y; p.inst.yaw = p.heading;
  }

  /** The step is done: a short beat, then the next (after the last, the end card). */
  private done(): void {
    if (this.clear >= 0) return;
    sfx('objective');
    if (this.step + 1 >= COURSES[this.lesson].end) { this.finish(false); return; }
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

  /** The clock, the typewriter and the "step clear" beat; false while that beat runs (no evidence is taken then). */
  private tick(dt: number): boolean {
    this.time += dt;
    this.sayT += dt;
    this.chars = Math.min(this.say.length, this.chars + dt * 48);
    if (this.clear >= 0) {
      this.clear -= dt;
      if (this.clear < 0) this.enter(this.step + 1);
      return false;
    }
    return true;
  }

  /** What the announcer calls the use button aboard, by the controls in use. */
  private useName(): string {
    return this.mode === 'touch' ? 'USE' : this.mode === 'pad' ? 'X' : 'E';
  }

  /**
   * Each frame aboard the holo frigate (main.ts: the world is stopped then): the clock, and the deck
   * lessons' evidence from the training deck (Boarding.drill, the capture).
   */
  aboard(dt: number): void {
    const b = this.w.host.boarding;
    if (this.phase !== 'run' || !b || !this.tick(dt)) return;
    const drill = b.drill;
    switch (this.id) {
      case 'board': this.done(); break;
      case 'deck': if (drill.walked >= WALK_NEEDED && drill.breath <= BREATH_NEEDED && drill.fired) this.done(); break;
      case 'use': if (drill.door) this.done(); break;
      case 'capture': if (b.result.captured) this.done(); break;
      default: break;
    }
  }

  /** Each world step (world.update): the clock, the typewriter, and the current step's evidence. */
  update(dt: number): void {
    if (this.phase !== 'run' || !this.tick(dt)) return;
    const pilot = this.w.host, p = pilot.ship, ev = this.ev, d = this.drone;
    const near = (b: { x: number; y: number; r: number }): boolean => Math.hypot(b.x - p.x, b.y - p.y) < b.r + p.rad;
    // Once knocked down the frigate's shields stay down (boarding wants them so).
    if (d && this.step > at('shields')) { d.shield = 0; d.shieldDelay = 3; }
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
      case 'warship': {
        // Turning done on the helm (not drift), either way round.
        const turn = Math.abs(Math.atan2(Math.sin(p.heading - this.lastHeading), Math.cos(p.heading - this.lastHeading)));
        if (pilot.steerCmd.steer !== 0) ev.turned += turn;
        if (ev.turned >= TURN_NEEDED && ev.heavy) this.done();
        break;
      }
      case 'turrets':
        if (ev.hit && this.batteries().length >= 2) this.done();
        break;
      case 'target':
        if (ev.picked) this.done();
        break;
      case 'lock':
        // A missile homing on the frigate while the lock on her holds (her launcher would fire at her blind, without one).
        if (d && pilot.lock === d && this.w.bolts.some((b) => b.missile && b.owner === p && b.target === d)) this.done();
        break;
      case 'shields':
        if (d && d.shield <= 0) this.done();
        break;
      case 'board':
        // (Aboard, the world stops: `aboard` sees the rest.)
        if (pilot.boarding) this.done();
        break;
      default:
        break;
    }
    this.lastHeading = p.heading;
  }

  /** One of Razz's warship guns fired (World.updateMounts): the turrets lesson counts the batteries. */
  gunFired(pilot: Pilot, battery: number): void {
    if (this.phase !== 'run' || pilot !== this.w.host || this.id !== 'turrets' || this.clear >= 0 || battery === B_PD) return;
    this.ev.bats |= 1 << battery;
  }

  /** A stunt refused for weight (World.startManeuver): the warship lesson wants Razz to hear it. */
  tooHeavy(pilot: Pilot): void {
    if (this.phase === 'run' && pilot === this.w.host && this.id === 'warship') this.ev.heavy = true;
  }

  /** A ship picked by hand (World.pick: the middle button, a tap, T). */
  picked(pilot: Pilot, s: Ship | null): void {
    if (this.phase === 'run' && pilot === this.w.host && this.id === 'target' && s !== null && s === this.drone) this.ev.picked = true;
  }

  /** Only the frigate may be boarded, and only at its step (World.beginBoard asks). */
  mayBoard(s: Ship): boolean {
    return this.phase === 'run' && this.id === 'board' && this.clear < 0 && s === this.drone;
  }

  /**
   * Off the training deck (World.endBoarding): through the airlock after the capture, the last step
   * is done; out before it, the boarding starts over from the prompt (she can be boarded again).
   */
  offDeck(): void {
    if (this.phase !== 'run') return;
    if (this.id === 'airlock') { this.clear = -1; this.done(); return; }
    if (this.step > at('board')) {
      this.enter(at('board'));
      this.speak('BACK OUT ALREADY? THE FRIGATE WILL WAIT. BOARD HER AGAIN WHEN YOU ARE READY.');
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
   * Razz's hits and takes nothing (at the shields lesson the frigate's shields go, never her hull);
   * Razz takes nothing; and nothing Razz hits is hurt (no kills, standing or loot).
   */
  absorb(s: Ship, attacker: Ship | null, dmg = 0): boolean {
    const me = this.w.host.ship;
    if (s === this.drone) {
      if (attacker === me && this.phase === 'run') {
        this.hits++;
        this.ev.hit = true;
        if (this.id === 'shields') { s.shield = Math.max(0, s.shield - dmg); s.shieldDelay = 4; }
      }
      return true;
    }
    return s === me || attacker === me;
  }

  /** Enter at a dock prompt (World.beginDock asks first): the dock step's goal; before it, not yet. Never a real docking. */
  dockAsked(): void {
    if (this.phase !== 'run') return;
    if (this.id === 'dock' && this.clear < 0) { sfx('dockClamp'); this.done(); return; }
    this.w.tell(this.w.host, this.step < at('dock') ? 'SIMULATOR: DOCKING COMES LATER' : 'SIMULATOR: NO DOCKING IN THIS EXERCISE', hex(0xffb84a));
  }

  /** The arcade's verdict, by time and hits. */
  get rank(): string {
    if (this.left) return 'ROOKIE';
    const { aceTime, parTime, aceHits } = COURSES[this.lesson];
    if (this.time <= aceTime && this.hits >= aceHits) return 'ACE';
    if (this.time <= parTime || (aceHits > 0 && this.hits >= aceHits)) return 'HOTSHOT';
    return 'ROOKIE';
  }

  get score(): number {
    // The replay board rewards finishing quickly. Camping a practice drone stops paying after six hits.
    const hits = this.lesson === 'all' ? this.hits : Math.min(6, this.hits);
    return hits * 100 + (this.left ? 0 : 1000 + Math.max(0, Math.round(COURSES[this.lesson].parTime - this.time)) * 10);
  }
}

/** The real game, begun as a new game always has: Razz in the hull picked, and Mara's first call (after the sim, in a fresh world). */
export function beginReal(w: World, ship: { race: number; cls: number }, flags: string[], log: string[]): void {
  w.chooseStarter(w.local, ship.race, ship.cls);
  // Money to match: a light hull comes with Corwin's modest sum, a warship with little more than her fuel (races.ts).
  w.local.credits = starterCredits(ship.cls);
  w.story.begin(flags, log);
}
