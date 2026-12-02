/**
 * The pad's rumble (docs/controllers.md): `Gamepad.vibrationActuator.playEffect('dual-rumble', ...)`
 * where the browser has it, silent where it does not. Events ask for a kick (weak and strong motors,
 * 0..1, and how long); a new kick plays only if it is at least as strong as what is still running, or
 * that has run out, so a stream of shots does not drown a hit. OPTIONS > CONTROLLER scales it (0: off).
 */
import type { RumbleLike } from './gamepad';

export interface Kick { weak: number; strong: number; ms: number }
/** The game's kicks, by event. */
export const KICKS = {
  /** A shot of the pilot's own (light). */
  shot: { weak: 0.18, strong: 0, ms: 45 },
  /** A shot on the beat: a touch more. */
  shotBeat: { weak: 0.32, strong: 0.08, ms: 60 },
  missile: { weak: 0.3, strong: 0.25, ms: 110 },
  /** A kill of the pilot's own: a short firm thump. */
  kill: { weak: 0.3, strong: 0.4, ms: 80 },
  boost: { weak: 0.25, strong: 0.12, ms: 140 },
  /** A hit taken, by its weight (0..1 of the hull's points). */
  hit: (w: number): Kick => ({ weak: 0.25 + 0.5 * w, strong: 0.15 + 0.85 * w, ms: 90 + 260 * w }),
  shieldDown: { weak: 0.6, strong: 0.7, ms: 300 },
  /** An explosion, by how near (1 on top of the ship, 0 at the edge of hearing). */
  blast: (near: number): Kick => ({ weak: 0.3 * near, strong: 0.8 * near, ms: 160 + 240 * near }),
  warpPulse: { weak: 0.35, strong: 0.45, ms: 90 },
  landing: { weak: 0.4, strong: 0.55, ms: 220 },
  death: { weak: 1, strong: 1, ms: 600 },
  ui: { weak: 0.15, strong: 0, ms: 30 },
} as const;

export class Rumble {
  /** 0..1 (the option). */
  strength = 1;
  /** The pad's motor (null: none, or no pad). */
  motor: RumbleLike | null = null;
  /** Kicks made (tests count them). */
  played = 0;
  private until = 0;
  private level = 0;

  /** Ask for a kick at time `now` (ms). Returns whether it went to the motor. */
  kick(k: Kick, now: number): boolean {
    if (!this.motor || this.strength <= 0 || k.ms <= 0) return false;
    const weak = Math.min(1, k.weak * this.strength), strong = Math.min(1, k.strong * this.strength);
    const level = Math.max(weak, strong);
    if (level < 0.02) return false;
    if (now < this.until && level < this.level) return false;
    this.until = now + k.ms;
    this.level = level;
    try {
      const r = this.motor.playEffect('dual-rumble', { duration: Math.round(k.ms), startDelay: 0, weakMagnitude: weak, strongMagnitude: strong });
      // (A promise that rejects on a pad that cannot: nothing to do.)
      if (r && typeof (r as Promise<unknown>).catch === 'function') (r as Promise<unknown>).catch(() => undefined);
    } catch { this.motor = null; return false; }
    this.played++;
    return true;
  }
}
