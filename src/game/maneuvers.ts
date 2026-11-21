/**
 * Evasive maneuvers for light hulls, called with quick rhythms on the flight keys:
 *
 * - A A / D D: barrel roll left / right. A full roll with a sharp sideways dodge; shots pass
 *   through the ship through the middle of it.
 * - W W S: fast 180. A half loop that turns the ship round in a moment, keeping most of its speed;
 *   shots pass through at the top of the loop.
 * - S S: reverse kick. A burst of the retros straight back, out of the line of fire ahead.
 * - A D A / D A D: jink. A quick weave that throws out flares: missiles locked on the ship may
 *   lose their track.
 *
 * Holding a key to steer or thrust never calls one: they need taps (a press let go quickly),
 * close together. Each costs some of the boost meter, and the flares need a few seconds to reload.
 */
import type { Input } from '../core/input';

export type ManeuverKind = 'roll' | 'flip' | 'kick' | 'jink';
export interface ManeuverCall { kind: ManeuverKind; dir: number }

/** Seconds each maneuver takes on a fighter (heavier hulls take longer). */
export const MANEUVER_DUR: Record<ManeuverKind, number> = { roll: 0.5, flip: 0.65, kick: 0.45, jink: 0.6 };
/** Share of the boost meter each one burns. */
export const MANEUVER_COST: Record<ManeuverKind, number> = { roll: 0.15, flip: 0.2, kick: 0.1, jink: 0.2 };
/** Names for the feed. */
export const MANEUVER_NAME: Record<ManeuverKind, string> = { roll: 'BARREL ROLL', flip: 'FAST 180', kick: 'REVERSE KICK', jink: 'JINK - FLARES' };

type Key = 'W' | 'A' | 'S' | 'D';
const KEYS: Key[] = ['W', 'A', 'S', 'D'];
const CODES: Record<Key, string[]> = { W: ['KeyW', 'ArrowUp'], A: ['KeyA', 'ArrowLeft'], S: ['KeyS', 'ArrowDown'], D: ['KeyD', 'ArrowRight'] };
/** A tap is a press let go within TAP seconds; a double tap's second press comes within GAP of the first's release; a three-key combo fits in SPAN. */
const TAP = 0.22, GAP = 0.25, SPAN = 0.65;

interface Tap { k: Key; down: number; up: number }

export class ComboReader {
  private taps: Tap[] = [];

  /** Read this frame's key edges; returns a maneuver when a combo completes. `now` in seconds. */
  read(input: Input, now: number, active: boolean): ManeuverCall | null {
    if (!active) {
      this.taps.length = 0;
      return null;
    }
    let call: ManeuverCall | null = null;
    for (const k of KEYS) {
      const codes = CODES[k];
      // The press first, then the release: a quick tap can land both in one frame.
      if (codes.some((c) => input.pressed(c))) {
        call = call ?? this.match(k, now);
        this.taps.push({ k, down: now, up: -1 });
        if (this.taps.length > 6) this.taps.shift();
      }
      if (codes.some((c) => input.released(c))) {
        for (let i = this.taps.length - 1; i >= 0; i--) if (this.taps[i].k === k && this.taps[i].up < 0) { this.taps[i].up = now; break; }
      }
    }
    if (call) this.taps.length = 0;
    return call;
  }

  private match(k: Key, now: number): ManeuverCall | null {
    const t = this.taps, a = t[t.length - 1], b = t[t.length - 2];
    const tap = (e: Tap | undefined): e is Tap => !!e && e.up >= 0 && e.up - e.down <= TAP;
    // W W S: a fast 180.
    if (k === 'S' && tap(a) && tap(b) && a.k === 'W' && b.k === 'W' && now - b.down <= SPAN) return { kind: 'flip', dir: 0 };
    // A D A / D A D: a jink, leading with the first key's side.
    if ((k === 'A' || k === 'D') && tap(a) && tap(b) && b.k === k && a.k === (k === 'A' ? 'D' : 'A') && now - b.down <= SPAN)
      return { kind: 'jink', dir: k === 'A' ? -1 : 1 };
    // Double taps.
    if (tap(a) && a.k === k && now - a.up <= GAP) {
      if (k === 'A') return { kind: 'roll', dir: -1 };
      if (k === 'D') return { kind: 'roll', dir: 1 };
      if (k === 'S') return { kind: 'kick', dir: 0 };
    }
    return null;
  }
}
