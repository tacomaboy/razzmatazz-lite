/**
 * Game controllers (the browser's Gamepad API), on desktop and on phones with a Bluetooth pad. Read once
 * a frame. Flight uses the same "point to fly" as touch (core/controls.ts), or the classic stick (sideways
 * turns, up and down the throttle); menus get the arrows, Enter and Esc as if typed, so every screen that
 * reads keys works with a pad. The full map per mode is in docs/controllers.md.
 *
 * In flight (the default bindings; OPTIONS > CONTROLLER swaps the action buttons):
 *   left stick  point to fly / classic (by view);  a flick sideways jinks (flares), a flick back flips 180
 *   right stick aim (pulled onto a hostile near it)    RT fire        LT boost
 *   A  the prompt (dock, land, board, jump...)    B missile    X special (held)
 *   Y  change view (a tap); held, a carrier or dreadnought launches her fighter wing
 *   LB / RB turn the camera left / right (Q / E); in a cockpit, the left and right screens' pages    L3 journal    R3 next target
 *   d-pad (the helm's): up fast 180, left / right barrel roll, down reverse kick
 *   BACK: a tap the map, held the help (in a session: chat); held with the d-pad up / down, zoom; with left / right, a
 *         cockpit screen back a page (, and .)
 *   START pause
 * On foot aboard a ship:
 *   left stick  walk (pushed all the way, or clicked in, runs)    right stick aim
 *   RT or A fire (with no aim, at the nearest crewman in sight)    X use (E)
 *   d-pad the hacking panel's arrows    B backs out of the panel    START pause    BACK chat
 * In menus: d-pad or left stick move, A chooses, B or START goes back, LB / RB change a setting (or the
 * tab), X the screen's second action (F), Y the next page (Tab). On the few screens with targets only a
 * click reaches (main.ts says which), a deliberate push of the right stick brings up a pointer
 * (ui/padPointer.ts): A then clicks; any d-pad or left-stick step puts it away and moves the highlight.
 */
import { Flick } from './controls';
import type { ManeuverCall } from '../game/maneuvers';
import type { FootDevice } from '../game/boarding';

/** A pad's rumble motor (the browser's GamepadHapticActuator, or a test's stand-in). */
export interface RumbleLike {
  playEffect(type: 'dual-rumble', params: { duration: number; startDelay?: number; strongMagnitude: number; weakMagnitude: number }): unknown;
}
/** What the reader needs of a pad (a browser Gamepad, or a test's stand-in). */
export interface PadLike {
  connected: boolean;
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value: number }[];
  id?: string;
  index?: number;
  mapping?: string;
  vibrationActuator?: RumbleLike | null;
}
/** Where pretend key presses go (core/input.ts). */
export interface KeySink {
  tapKey(code: string): void;
  holdKey(code: string, on: boolean): void;
}

/** Which face buttons the pad has: Xbox letters (and most pads), PlayStation shapes, Nintendo letters. */
export type PadKind = 'xbox' | 'ps' | 'nintendo';
export function padKind(id: string | undefined): PadKind {
  const s = (id ?? '').toLowerCase();
  if (/054c|dualshock|dualsense|playstation|ps[345]\b/.test(s)) return 'ps';
  if (/057e|nintendo|switch|joy-?con|pro controller/.test(s)) return 'nintendo';
  return 'xbox';
}
/** A pad's name for a toast: the part before the vendor codes, trimmed. */
export function padName(id: string | undefined): string {
  const k = padKind(id);
  if (k === 'ps') return 'PLAYSTATION PAD';
  if (k === 'nintendo') return 'NINTENDO PAD';
  const s = (id ?? '').replace(/\(.*$/, '').replace(/[^A-Za-z0-9 ]+/g, ' ').trim().toUpperCase();
  return s && s.length <= 26 ? s : 'CONTROLLER';
}

export interface PadFrame {
  /** A pad was touched this frame. */
  active: boolean;
  /** Left stick: direction on screen (unit, y down) and push (0..1, the sensitivity's curve applied); null at rest. */
  stick: { x: number; y: number; push: number } | null;
  /** Right stick: the aim's direction on screen from the ship (unit, y down); null at rest. */
  aim: { x: number; y: number } | null;
  /** Right stick with its push (-1..1 each, the curve applied; the invert option is the caller's): pans a first-person aim, moves the pointer. */
  look: { x: number; y: number } | null;
  fire: boolean;
  boost: boolean;
  missile: boolean;
  special: boolean;
  /** A flick of the left stick this frame: its angle on screen. */
  flick: number | null;
  /** A maneuver called by a button (the d-pad: flip, rolls, kick). */
  call: ManeuverCall | null;
  /** On foot: running, X (use), a d-pad arrow (0 up, 1 right, 2 down, 3 left; -1 none), B (out of a panel). */
  run: boolean;
  use: boolean;
  /** On foot: X held (a charging point fills the battery while it is). */
  useHeld: boolean;
  key: number;
  back: boolean;
  /** Standard-layout buttons that went down this frame (any mode). */
  edges: number[];
  /** A menu step (d-pad or left stick, repeating while held): 0 up, 1 right, 2 down, 3 left; -1 none. */
  nav: number;
  /** That step came from the left stick (not the d-pad). */
  navStick: boolean;
  /** Pointer mode: A pressed (a click where the pointer is). */
  click: boolean;
  /** Flight: BACK held with the d-pad up / down zooms (+1 in, -1 out; 0 none). */
  zoom: number;
  /** Flight: BACK pressed and let go alone, quickly (the map). */
  backTap: boolean;
  /** Flight: BACK held alone (the help; in a session the chat). Once per hold. */
  backHold: boolean;
  /** A pad came or went this frame (its id). */
  plugged: string | null;
  unplugged: string | null;
}

/** What the pad is working: the ship, the boarder on foot, the menus (false), or the on-screen keyboard. */
export type PadMode = boolean | 'deck' | 'osk';
/** A left stick pushed this far (0..1) runs on foot. */
export const PAD_RUN = 0.95;

/** The dead zone by default (OPTIONS > CONTROLLER: 0.1 to 0.4). */
export const PAD_DEAD = 0.2;
export const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

/** The flight actions whose buttons can be swapped round (OPTIONS > CONTROLLER). */
export type PadAction = 'fire' | 'boost' | 'missile' | 'special' | 'use' | 'view' | 'camL' | 'camR';
export const PAD_ACTIONS: PadAction[] = ['fire', 'boost', 'missile', 'special', 'use', 'view', 'camL', 'camR'];
export const PAD_ACTION_NAMES: Record<PadAction, string> = { fire: 'FIRE', boost: 'BOOST', missile: 'MISSILE', special: 'SPECIAL', use: 'USE / PROMPT', view: 'VIEW / WING', camL: 'CAMERA LEFT', camR: 'CAMERA RIGHT' };
export type PadBinds = Record<PadAction, number>;
/** (A map saved before the camera took LB / RB names jinkL / jinkR: it fails cleanBinds and loads as these.) */
export const DEFAULT_BINDS: PadBinds = { fire: B.RT, boost: B.LT, missile: B.B, special: B.X, use: B.A, view: B.Y, camL: B.LB, camR: B.RB };
/** The buttons the actions share out between them. */
export const BIND_BUTTONS = [B.A, B.B, B.X, B.Y, B.LB, B.RB, B.LT, B.RT];

/** Give `action` the button `btn`; whichever action had it takes the old one (a swap, so every action keeps a button). */
export function bindSwap(binds: PadBinds, action: PadAction, btn: number): PadBinds {
  const out = { ...binds };
  const other = PAD_ACTIONS.find((a) => out[a] === btn);
  if (other && other !== action) out[other] = out[action];
  out[action] = btn;
  return out;
}
/** A saved map, checked: every action a distinct button of the eight, else the defaults. */
export function cleanBinds(b: unknown): PadBinds {
  if (!b || typeof b !== 'object') return { ...DEFAULT_BINDS };
  const o = b as Record<string, unknown>, seen = new Set<number>(), out = { ...DEFAULT_BINDS };
  for (const a of PAD_ACTIONS) {
    const v = o[a];
    if (typeof v !== 'number' || !BIND_BUTTONS.includes(v) || seen.has(v)) return { ...DEFAULT_BINDS };
    seen.add(v); out[a] = v;
  }
  return out;
}

/** How flight takes the left stick: by the view (AUTO), always point to fly, or always classic. */
export type FlightMap = 'auto' | 'point' | 'classic';
export interface PadSettings {
  /** Radial dead zone, 0.1..0.4. */
  dead: number;
  /** Stick response, 0.5 (gentle) .. 2 (quick); 1 is linear. */
  sens: number;
  /** The right stick's up and down, inverted, where it pans a view (first person, the turret). */
  invert: boolean;
  flight: FlightMap;
  /** 0..1. */
  rumble: number;
  binds: PadBinds;
}
export const DEFAULT_PAD: PadSettings = { dead: PAD_DEAD, sens: 1, invert: false, flight: 'auto', rumble: 1, binds: { ...DEFAULT_BINDS } };

/** Y (the view button) held this long launches the fighter wing (L) instead of changing the view (C) on release; BACK held this long is the help, not the map. */
export const PAD_HOLD = 0.45;
/** On foot, the buttons that stand for keys (the rest the deck reads itself); Y swaps the deck's view, as it does flight's. */
const DECK_KEYS: [number, string][] = [[B.START, 'Escape'], [B.BACK, 'KeyY'], [B.Y, 'KeyC']];
/** In menus (LB / RB are the tabs at a port counter). */
const MENU_KEYS: [number, string][] = [[B.A, 'Enter'], [B.B, 'Escape'], [B.START, 'Escape'], [B.LB, 'ArrowLeft'], [B.RB, 'ArrowRight'], [B.X, 'KeyF'], [B.Y, 'Tab']];
const MENU_HOLD: [number, string][] = [[B.UP, 'ArrowUp'], [B.DOWN, 'ArrowDown'], [B.LEFT, 'ArrowLeft'], [B.RIGHT, 'ArrowRight']];
const ARROWS = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'];
/** A stick (after its rest drift is taken off) this far out counts as the player's hand, not drift. */
const ACTIVE_PUSH = 0.5;

/** Curve a push (0..1) by the sensitivity: below 1 gentler near the centre, above 1 quicker. */
export function curve(push: number, sens: number): number {
  return Math.pow(Math.max(0, Math.min(1, push)), 1 / Math.max(0.25, sens));
}
export function stickOf(x: number, y: number, dead = PAD_DEAD, sens = 1): { x: number; y: number; push: number } | null {
  const d = Math.hypot(x, y);
  if (d < dead) return null;
  return { x: x / d, y: y / d, push: curve(Math.min(1, (d - dead) / (1 - dead * 1.5)), sens) };
}

/** One pad's buttons and sticks on the standard layout, whatever its own mapping. */
interface Norm { btn: boolean[]; axes: [number, number, number, number] }
/** The resting offsets of a pad's four stick axes, learned while they sit still near the centre. */
interface Rest { off: number[]; last: number[]; /** When the sticks last moved (seconds). */ still: number }
/** Triggers on axes (a pad without the standard mapping) rest at -1 once touched; before, many browsers report 0. */
const trig = (v: number | undefined, seen: boolean): number => (v === undefined || !seen ? 0 : (v + 1) / 2);

export function normalize(p: PadLike, rest?: Rest, trigSeen?: boolean[]): Norm {
  const b = (i: number): boolean => { const q = p.buttons[i]; return !!q && (q.pressed || q.value > 0.5); };
  const a = (i: number): number => { const v = p.axes[i]; return typeof v === 'number' && isFinite(v) ? v : 0; };
  const btn: boolean[] = [];
  let axes: [number, number, number, number];
  if (p.mapping === 'standard' || p.mapping === undefined || p.buttons.length >= 16) {
    for (let i = 0; i < 17; i++) btn.push(b(i));
    axes = [a(0), a(1), a(2), a(3)];
  } else {
    // No standard mapping: the first buttons are usually the face buttons and shoulders; the right stick
    // on axes 3 and 4 with the triggers on 2 and 5 (an XInput-style pad), else on 2 and 3; a hat on 6 / 7 or 9.
    for (let i = 0; i < 17; i++) btn.push(i < Math.min(12, p.buttons.length) ? b(i) : false);
    const six = p.axes.length >= 6;
    axes = six ? [a(0), a(1), a(3), a(4)] : [a(0), a(1), a(2), a(3)];
    if (six && trigSeen) {
      // (An axis seen resting at -1 is a trigger; until then it reads nothing.)
      if (a(2) <= -0.9) trigSeen[0] = true;
      if (a(5) <= -0.9) trigSeen[1] = true;
      btn[B.LT] ||= trig(a(2), trigSeen[0]) > 0.5;
      btn[B.RT] ||= trig(a(5), trigSeen[1]) > 0.5;
    }
    if (p.axes.length >= 8 && p.axes.length < 10) {
      btn[B.LEFT] ||= a(6) < -0.5; btn[B.RIGHT] ||= a(6) > 0.5; btn[B.UP] ||= a(7) < -0.5; btn[B.DOWN] ||= a(7) > 0.5;
    } else if (p.axes.length >= 10) {
      // A hat switch: -1 up, then clockwise in steps of 2/7; above 1 at rest.
      const h = a(9);
      if (h >= -1.05 && h <= 1.05) {
        const k = Math.round((h + 1) * 3.5) % 8;
        btn[B.UP] ||= k === 0 || k === 1 || k === 7; btn[B.RIGHT] ||= k >= 1 && k <= 3;
        btn[B.DOWN] ||= k >= 3 && k <= 5; btn[B.LEFT] ||= k >= 5 && k <= 7;
      }
    }
  }
  if (rest) for (let i = 0; i < 4; i++) axes[i] = Math.max(-1, Math.min(1, axes[i] - rest.off[i]));
  return { btn, axes };
}

export class PadReader {
  /** The options (OPTIONS > CONTROLLER); main.ts keeps it current. */
  settings: PadSettings = { ...DEFAULT_PAD, binds: { ...DEFAULT_BINDS } };
  /** Menus: the pointer is up (ui/padPointer.ts), so A clicks where it is rather than choosing the highlight. */
  pointer = false;
  /** Menus: this screen's own keys for buttons (OUTFIT's upgrade, the journal's give-up...), over the usual ones. main.ts sets it each frame. */
  extra: Record<number, string> = {};
  /** The pad being read (the one last pressed), for its kind and its rumble motor. */
  current: PadLike | null = null;
  private currentKey = '';
  private was: boolean[] = [];
  private held = new Set<string>();
  private flicks = new Flick();
  /** The left stick as menu steps: which way, and when it next repeats. */
  private navDir = -1;
  private navNext = 0;
  /** When the view button went down in flight (-1: it is up, or its hold has already launched the wing). */
  private yDown = -1;
  /** On foot: the left stick was clicked in, so the boarder runs until the stick is let go. */
  private runLatch = false;
  /** Flight: BACK has been used (as a shift, for its hold, or outside flight) since it went down, so letting it go is not a tap. */
  private backUsed = false;
  /** When BACK went down in flight (-1: up). */
  private backDown = -1;
  /** The mode last polled (null before the first poll). */
  private lastMode: PadMode | null = null;
  /** Buttons held when the pad changed mode: unheard until let go, so the press that closed a menu does not fire, boost or launch in flight. */
  private stale = new Set<number>();
  /** Every pad seen (by index and id): its rest offsets, triggers seen, last buttons. */
  private known = new Map<string, { rest: Rest; trig: boolean[]; last: boolean[] }>();

  /** `flight`: true while the ship is being flown, 'deck' on foot aboard, 'osk' on the keyboard (else the pad works the menus). `t` in seconds. */
  poll(pads: ArrayLike<PadLike | null> | null, t: number, flight: PadMode, keys: KeySink, tabs = false): PadFrame {
    const out: PadFrame = { active: false, stick: null, aim: null, look: null, fire: false, boost: false, missile: false, special: false, flick: null, call: null, run: false, use: false, useHeld: false, key: -1, back: false, edges: [], nav: -1, navStick: false, click: false, zoom: 0, backTap: false, backHold: false, plugged: null, unplugged: null };
    const want = new Set<string>();
    const pad = this.choose(pads, t, out);
    if (!pad) { this.release(want, keys); this.was.length = 0; this.current = null; return out; }
    this.current = pad;
    const k = this.known.get(this.currentKey)!;
    const n = normalize(pad, k.rest, k.trig);
    const S = this.settings, dead = Math.max(0.05, Math.min(0.5, S.dead));
    const now = n.btn;
    // A mode change (a menu closing onto flight, flight opening a menu): what is held stays unheard until let go.
    if (this.lastMode !== null && flight !== this.lastMode) for (let i = 0; i < now.length; i++) if (now[i] && this.was[i]) this.stale.add(i);
    this.lastMode = flight;
    for (const i of [...this.stale]) if (!now[i]) this.stale.delete(i);
    const btn = (i: number): boolean => now[i] && !this.stale.has(i);
    const edge = (i: number): boolean => now[i] && !this.was[i];
    for (let i = 0; i < now.length; i++) if (edge(i)) out.edges.push(i);
    const [lx, ly, rx, ry] = n.axes;
    out.active = now.some((v) => v) || Math.hypot(lx, ly) > Math.max(dead, ACTIVE_PUSH) || Math.hypot(rx, ry) > Math.max(dead, ACTIVE_PUSH);
    const left = stickOf(lx, ly, dead, S.sens);
    const right = stickOf(rx, ry, dead, S.sens);
    out.look = right ? { x: right.x * right.push, y: right.y * right.push } : null;
    const bd = S.binds;
    // Menu steps (d-pad or the left stick pushed well over), repeating while held.
    const dpad = now[B.UP] ? 0 : now[B.RIGHT] ? 1 : now[B.DOWN] ? 2 : now[B.LEFT] ? 3 : -1;
    const sdir = left && left.push > 0.5 ? (Math.abs(left.x) > Math.abs(left.y) ? (left.x > 0 ? 1 : 3) : left.y > 0 ? 2 : 0) : -1;
    const dir = dpad >= 0 ? dpad : sdir;
    if (dir !== this.navDir) { this.navDir = dir; if (dir >= 0) { out.nav = dir; this.navNext = t + 0.4; } }
    else if (dir >= 0 && t >= this.navNext) { out.nav = dir; this.navNext = t + 0.14; }
    out.navStick = out.nav >= 0 && dpad < 0;
    // (BACK pressed outside flight belongs to that mode: letting it go in flight is not the map.)
    if (flight !== true && now[B.BACK]) this.backUsed = true;
    // (A hold begun in flight ends with it: the view button held on through a menu does not launch the wing on the way back.)
    if (flight !== true) { this.yDown = -1; this.backDown = -1; }
    if (flight === 'deck') {
      for (const [i, code] of DECK_KEYS) if (edge(i)) keys.tapKey(code);
      out.stick = left;
      out.aim = right && right.push > 0.15 ? { x: right.x, y: right.y } : null;
      out.fire = btn(bd.fire) || btn(B.A);
      if (!left) this.runLatch = false;
      else if (edge(B.L3)) this.runLatch = true;
      out.run = !!left && (this.runLatch || left.push >= PAD_RUN);
      out.use = edge(B.X);
      out.useHeld = btn(B.X);
      out.back = edge(B.B);
      out.key = edge(B.UP) ? 0 : edge(B.RIGHT) ? 1 : edge(B.DOWN) ? 2 : edge(B.LEFT) ? 3 : -1;
      this.flicks.update(false, 0, 0, 0, t);
    } else if (flight === 'osk') {
      // The on-screen keyboard reads the frame (edges, steps) itself; START is its DONE, so nothing here.
      this.flicks.update(false, 0, 0, 0, t);
    } else if (flight) {
      // BACK: a tap is the map; held alone, the help (or chat); held with the d-pad up / down, the zoom (and the
      // d-pad's maneuvers wait while it is held).
      const shift = btn(B.BACK);
      if (edge(B.BACK) && shift) { this.backUsed = false; this.backDown = t; }
      if (shift && (now[B.UP] || now[B.DOWN] || now[B.LEFT] || now[B.RIGHT])) { this.backUsed = true; if (now[B.UP] || now[B.DOWN]) out.zoom = now[B.UP] ? 1 : -1; }
      // (Held with the d-pad's left or right: the cockpit's left or right screen back a page, as , and . do.)
      if (shift && edge(B.LEFT) && btn(B.LEFT)) keys.tapKey('Comma');
      if (shift && edge(B.RIGHT) && btn(B.RIGHT)) keys.tapKey('Period');
      if (shift && !this.backUsed && this.backDown >= 0 && t - this.backDown >= PAD_HOLD) { this.backUsed = true; out.backHold = true; }
      if (!now[B.BACK] && this.was[B.BACK] && !this.backUsed && this.backDown >= 0) out.backTap = true;
      if (!now[B.BACK]) this.backDown = -1;
      const fixed: [number, string][] = [[bd.use, 'Enter'], [bd.camL, 'KeyQ'], [bd.camR, 'KeyE'], [B.START, 'Escape'], [B.R3, 'KeyT'], [B.L3, 'KeyJ']];
      for (const [i, code] of fixed) if (edge(i) && btn(i)) keys.tapKey(code);
      // The view button: a tap changes the view, a hold launches the fighter wing (there is no button left for it of its own).
      const v = bd.view;
      if (edge(v) && btn(v)) this.yDown = t;
      if (now[v] && this.yDown >= 0 && t - this.yDown >= PAD_HOLD) { keys.tapKey('KeyL'); this.yDown = -1; }
      if (!now[v] && this.was[v] && this.yDown >= 0) keys.tapKey('KeyC');
      if (!now[v]) this.yDown = -1;
      out.stick = left;
      out.aim = right && right.push > 0.15 ? { x: right.x, y: right.y } : null;
      out.fire = btn(bd.fire);
      out.boost = btn(bd.boost);
      out.missile = btn(bd.missile);
      out.special = btn(bd.special);
      const f = this.flicks.update(left !== null, left?.x ?? 0, left?.y ?? 0, left?.push ?? 0, t);
      out.flick = f.flick;
      // The d-pad's maneuvers: up the fast 180, left / right a barrel roll, down the reverse kick.
      if (!shift) {
        if (edge(B.UP) && btn(B.UP)) out.call = { kind: 'flip', dir: 0 };
        else if (edge(B.LEFT) && btn(B.LEFT)) out.call = { kind: 'roll', dir: -1 };
        else if (edge(B.RIGHT) && btn(B.RIGHT)) out.call = { kind: 'roll', dir: 1 };
        else if (edge(B.DOWN) && btn(B.DOWN)) out.call = { kind: 'kick', dir: 0 };
      }
    } else {
      for (const [i, code] of MENU_KEYS) if (edge(i) && !(i in this.extra)) {
        if (i === B.A && this.pointer) { out.click = true; continue; }
        keys.tapKey(tabs && i === B.LB ? 'KeyQ' : tabs && i === B.RB ? 'KeyE' : code);
      }
      for (const k in this.extra) if (edge(+k)) keys.tapKey(this.extra[+k]);
      // A trigger held is SHIFT (ten at a time at the market), unless the screen gave it a key of its own.
      if ((now[B.LT] && !(B.LT in this.extra)) || (now[B.RT] && !(B.RT in this.extra))) want.add('ShiftLeft');
      // The d-pad and the left stick always move the menu's own highlight (and put the pointer away: ui/padPointer.ts).
      for (const [i, code] of MENU_HOLD) if (now[i]) want.add(code);
      if (out.nav >= 0) keys.tapKey(ARROWS[out.nav]);
      this.flicks.update(false, 0, 0, 0, t);
    }
    this.release(want, keys);
    this.was = now;
    return out;
  }

  /** The pad to read: the one last pressed, kept until another is pressed or it goes. Notes pads coming and going. */
  private choose(pads: ArrayLike<PadLike | null> | null, t: number, out: PadFrame): PadLike | null {
    const seen = new Set<string>();
    let pick: PadLike | null = null, pickKey = '', fallback: PadLike | null = null, fallbackKey = '';
    if (pads) for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (!p || !p.connected || p.buttons.length < 2) continue;
      const key = `${p.index ?? i}:${p.id ?? ''}`;
      seen.add(key);
      let k = this.known.get(key);
      const raw = normalize(p);
      if (!k) {
        // First sight: what the sticks read now, near the centre, is their rest (a worn stick's drift).
        const off = raw.axes.map((v) => (Math.abs(v) < 0.15 ? v : 0));
        k = { rest: { off, last: raw.axes.slice(), still: t }, trig: [false, false], last: raw.btn };
        this.known.set(key, k);
        if (this.known.size > 1 || t > 0.5) out.plugged = p.id ?? 'CONTROLLER';
      } else {
        // Sitting still near the centre for a second and a half: that is the new rest.
        const moved = raw.axes.some((v, j) => Math.abs(v - k!.rest.last[j]) > 0.02);
        if (moved) k.rest.still = t;
        k.rest.last = raw.axes.slice();
        if (t - k.rest.still > 1.5 && raw.axes.every((v) => Math.abs(v) < 0.15)) k.rest.off = raw.axes.slice();
      }
      const pressedNew = raw.btn.some((v, j) => v && !k!.last[j]);
      k.last = raw.btn;
      if (key === this.currentKey) { if (!pick) { pick = p; pickKey = key; } }
      if (pressedNew && key !== this.currentKey && pads !== null) { pick = p; pickKey = key; }
      if (!fallback) { fallback = p; fallbackKey = key; }
    }
    for (const key of [...this.known.keys()]) if (!seen.has(key)) {
      out.unplugged = key.slice(key.indexOf(':') + 1) || 'CONTROLLER';
      this.known.delete(key);
    }
    if (!pick) { pick = fallback; pickKey = fallbackKey; }
    if (pickKey !== this.currentKey) { this.currentKey = pickKey; this.was = []; }
    return pick;
  }

  /** Hold exactly the keys in `want`. */
  private release(want: Set<string>, keys: KeySink): void {
    for (const c of this.held) if (!want.has(c)) keys.holdKey(c, false);
    for (const c of want) if (!this.held.has(c)) keys.holdKey(c, true);
    this.held = want;
  }
}

/** A pad frame (polled in 'deck' mode) as the deck's controls (game/boarding.ts): the trigger with no aim of its own goes at the nearest crewman in sight. */
export function deckPad(f: PadFrame): FootDevice {
  return {
    stick: f.stick, run: f.run, aimAt: null, aimDir: f.aim, fire: f.fire, assist: f.fire && !f.aim,
    use: f.use, useHeld: f.useHeld, key: f.key, back: f.back, taps: [],
  };
}
