/**
 * The phone's buzz: `navigator.vibrate` where the browser has it (Android; iOS ignores it, harmlessly), for the
 * same events the pad's rumble kicks on (core/rumble.ts): hits taken, kills, a missile, the shield going down,
 * a landing, death. Never every shot. OPTIONS > VIBRATION switches it (on unless turned off), and only touch
 * play asks for it. Browsers only allow it after the player has touched the page, and not while it is hidden.
 */
export interface VibrateLike { vibrate?: (pattern: number | number[]) => boolean }

/** The game's buzzes (ms; an array alternates buzz, pause, buzz), by event. All short. */
export const BUZZES = {
  /** A hit taken, by its weight (0..1 of the hull's points). */
  hit: (w: number): number => Math.round(14 + 46 * Math.max(0, Math.min(1, w))),
  kill: [22, 30, 22] as number[],
  missile: 14,
  shieldDown: 55,
  landing: 40,
  death: [90, 40, 90, 40, 160] as number[],
} as const;

export class Buzz {
  /** The option (OPTIONS > VIBRATION). */
  on = true;
  /** Set while the game is played by touch (a pad or a keyboard player has no use for it). */
  touch = false;
  /** Buzzes sent (tests count them). */
  played = 0;
  /** True once the player has touched the page: a browser refuses vibration before that. */
  armed = false;
  private until = 0;

  constructor(
    private nav: VibrateLike | null = typeof navigator !== 'undefined' ? navigator : null,
    private visible: () => boolean = () => typeof document === 'undefined' || document.visibilityState !== 'hidden',
  ) {}

  /** A touch, click or key: from here on the browser will take a buzz. */
  arm(): void { this.armed = true; }

  /** Buzz now (`now`, ms): false when it is off, not touch play, hidden, not armed, unsupported, or a stronger one is running. */
  pulse(pattern: number | number[], now: number): boolean {
    if (!this.on || !this.touch || !this.armed || !this.nav || typeof this.nav.vibrate !== 'function' || !this.visible()) return false;
    const total = typeof pattern === 'number' ? pattern : pattern.reduce((a, b) => a + b, 0);
    // (A short one never cuts a longer one off: the same rule as the pad's.)
    if (now < this.until && total < this.until - now) return false;
    this.until = now + total;
    try { this.nav.vibrate(pattern); } catch { return false; }
    this.played++;
    return true;
  }
}
