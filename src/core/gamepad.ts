/**
 * Game controllers (the browser's Gamepad API, standard layout), on desktop and on phones with a
 * Bluetooth pad. Read once a frame. Flight uses the same "point to fly" as touch (core/controls.ts);
 * menus get the arrows, Enter and Esc as if typed, so every screen that reads keys works with a pad.
 *
 * In flight:
 *   left stick  point to fly (direction on screen = heading, push = throttle, pull back = brake);
 *               a flick sideways rolls, a flick back flips 180
 *   right stick aim          RT fire        LT boost
 *   A  the prompt (dock, land, board, jump...)    B missile    X special (held)
 *   Y  change view (a tap); held, a carrier or dreadnought launches her fighter wing
 *   LB / RB jink left / right (flares)    L3 reverse kick
 *   d-pad: up map, down journal, left / right turn the camera
 *   START pause    BACK chat (in a session)
 * On foot aboard a ship:
 *   left stick  walk (pushed all the way, or clicked in, runs)    right stick aim
 *   RT or A fire (with no aim, at the nearest crewman in sight)    X use (E)
 *   d-pad the hacking panel's arrows    B backs out of the panel    START pause    BACK chat
 * In menus: d-pad or left stick move, A chooses, B or START goes back, LB / RB change a setting.
 */
import { Flick } from './controls';
import type { ManeuverCall } from '../game/maneuvers';
import type { FootDevice } from '../game/boarding';

/** What the reader needs of a pad (a browser Gamepad, or a test's stand-in). */
export interface PadLike {
  connected: boolean;
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value: number }[];
}
/** Where pretend key presses go (core/input.ts). */
export interface KeySink {
  tapKey(code: string): void;
  holdKey(code: string, on: boolean): void;
}

export interface PadFrame {
  /** A pad was touched this frame. */
  active: boolean;
  /** Left stick: direction on screen (unit, y down) and push (0..1); null at rest. */
  stick: { x: number; y: number; push: number } | null;
  /** Right stick: the aim's direction on screen from the ship (unit, y down); null at rest. */
  aim: { x: number; y: number } | null;
  fire: boolean;
  boost: boolean;
  missile: boolean;
  special: boolean;
  /** A flick of the left stick this frame: its angle on screen. */
  flick: number | null;
  /** A maneuver called by a button (jink, kick). */
  call: ManeuverCall | null;
  /** On foot: running, X (use), a d-pad arrow (0 up, 1 right, 2 down, 3 left; -1 none), B (out of a panel). */
  run: boolean;
  use: boolean;
  key: number;
  back: boolean;
}

/** What the pad is working: the ship, the boarder on foot, or the menus (false). */
export type PadMode = boolean | 'deck';
/** A left stick pushed this far (0..1) runs on foot. */
export const PAD_RUN = 0.95;

export const PAD_DEAD = 0.2;
const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
/** In flight, the buttons that stand for keys. */
const FLIGHT_KEYS: [number, string][] = [[B.A, 'Enter'], [B.UP, 'KeyM'], [B.DOWN, 'KeyJ'], [B.LEFT, 'KeyQ'], [B.RIGHT, 'KeyE'], [B.START, 'Escape'], [B.BACK, 'KeyY'], [B.R3, 'KeyT']];
/** Y held this long launches the fighter wing (L) instead of changing the view (C) on release. */
export const PAD_HOLD = 0.45;
/** On foot, the buttons that stand for keys (the rest the deck reads itself); Y swaps the deck's view, as it does flight's. */
const DECK_KEYS: [number, string][] = [[B.START, 'Escape'], [B.BACK, 'KeyY'], [B.Y, 'KeyC']];
const MENU_KEYS: [number, string][] = [[B.A, 'Enter'], [B.B, 'Escape'], [B.START, 'Escape'], [B.LB, 'ArrowLeft'], [B.RB, 'ArrowRight']];
const MENU_HOLD: [number, string][] = [[B.UP, 'ArrowUp'], [B.DOWN, 'ArrowDown'], [B.LEFT, 'ArrowLeft'], [B.RIGHT, 'ArrowRight']];

function stickOf(x: number, y: number): { x: number; y: number; push: number } | null {
  const d = Math.hypot(x, y);
  if (d < PAD_DEAD) return null;
  return { x: x / d, y: y / d, push: Math.min(1, (d - PAD_DEAD) / (1 - PAD_DEAD * 1.5)) };
}

export class PadReader {
  private was: boolean[] = [];
  private held = new Set<string>();
  private flicks = new Flick();
  /** The left stick as menu arrows: which way, and when it next repeats. */
  private navDir = '';
  private navNext = 0;
  /** When Y went down in flight (-1: it is up, or its hold has already launched the wing). */
  private yDown = -1;
  /** On foot: the left stick was clicked in, so the boarder runs until the stick is let go. */
  private runLatch = false;

  /** `flight`: true while the ship is being flown, 'deck' on foot aboard (else the pad works the menus). `t` in seconds. */
  poll(pads: ArrayLike<PadLike | null> | null, t: number, flight: PadMode, keys: KeySink, tabs = false): PadFrame {
    const out: PadFrame = { active: false, stick: null, aim: null, fire: false, boost: false, missile: false, special: false, flick: null, call: null, run: false, use: false, key: -1, back: false };
    let pad: PadLike | null = null;
    if (pads) for (let i = 0; i < pads.length; i++) { const p = pads[i]; if (p && p.connected && p.buttons.length >= 16) { pad = p; break; } }
    const want = new Set<string>();
    if (!pad) { this.release(want, keys); this.was.length = 0; return out; }
    const btn = (i: number): boolean => { const b = pad!.buttons[i]; return !!b && (b.pressed || b.value > 0.5); };
    const now = pad.buttons.map((_, i) => btn(i));
    const edge = (i: number): boolean => now[i] && !this.was[i];
    const ax = (i: number): number => pad!.axes[i] ?? 0;
    out.active = now.some((v) => v) || Math.hypot(ax(0), ax(1)) > PAD_DEAD || Math.hypot(ax(2), ax(3)) > PAD_DEAD;
    const left = stickOf(ax(0), ax(1));
    if (flight === 'deck') {
      for (const [i, code] of DECK_KEYS) if (edge(i)) keys.tapKey(code);
      out.stick = left;
      const right = stickOf(ax(2), ax(3));
      out.aim = right && right.push > 0.15 ? { x: right.x, y: right.y } : null;
      out.fire = btn(B.RT) || btn(B.A);
      if (!left) this.runLatch = false;
      else if (edge(B.L3)) this.runLatch = true;
      out.run = !!left && (this.runLatch || left.push >= PAD_RUN);
      out.use = edge(B.X);
      out.back = edge(B.B);
      out.key = edge(B.UP) ? 0 : edge(B.RIGHT) ? 1 : edge(B.DOWN) ? 2 : edge(B.LEFT) ? 3 : -1;
      this.flicks.update(false, 0, 0, 0, t);
      this.navDir = '';
    } else if (flight) {
      for (const [i, code] of FLIGHT_KEYS) if (edge(i)) keys.tapKey(code);
      // Y: a tap changes the view, a hold launches the fighter wing (there is no button left for it of its own).
      if (edge(B.Y)) this.yDown = t;
      if (now[B.Y] && this.yDown >= 0 && t - this.yDown >= PAD_HOLD) { keys.tapKey('KeyL'); this.yDown = -1; }
      if (!now[B.Y] && this.was[B.Y] && this.yDown >= 0) keys.tapKey('KeyC');
      if (!now[B.Y]) this.yDown = -1;
      out.stick = left;
      const right = stickOf(ax(2), ax(3));
      out.aim = right && right.push > 0.15 ? { x: right.x, y: right.y } : null;
      out.fire = btn(B.RT);
      out.boost = btn(B.LT);
      out.missile = btn(B.B);
      out.special = btn(B.X);
      const f = this.flicks.update(left !== null, left?.x ?? 0, left?.y ?? 0, left?.push ?? 0, t);
      out.flick = f.flick;
      if (edge(B.LB)) out.call = { kind: 'jink', dir: -1 };
      else if (edge(B.RB)) out.call = { kind: 'jink', dir: 1 };
      else if (edge(B.L3)) out.call = { kind: 'kick', dir: 0 };
      this.navDir = '';
    } else {
      for (const [i, code] of MENU_KEYS) if (edge(i)) {
        keys.tapKey(tabs && i === B.LB ? 'KeyQ' : tabs && i === B.RB ? 'KeyE' : code);
      }
      for (const [i, code] of MENU_HOLD) if (now[i]) want.add(code);
      // The left stick steps through a menu, repeating while held.
      const dir = left && left.push > 0.5 ? (Math.abs(left.x) > Math.abs(left.y) ? (left.x > 0 ? 'ArrowRight' : 'ArrowLeft') : left.y > 0 ? 'ArrowDown' : 'ArrowUp') : '';
      if (dir !== this.navDir) { this.navDir = dir; if (dir) { keys.tapKey(dir); this.navNext = t + 0.4; } }
      else if (dir && t >= this.navNext) { keys.tapKey(dir); this.navNext = t + 0.14; }
      this.flicks.update(false, 0, 0, 0, t);
    }
    this.release(want, keys);
    this.was = now;
    return out;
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
    use: f.use, key: f.key, back: f.back, taps: [],
  };
}
