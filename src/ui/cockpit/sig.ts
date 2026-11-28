/**
 * The signals the cockpit's lamps read (docs/dashboards.md). Every frame main.ts sets one byte per signal in
 * CockpitView.sig: a mode in the low three bits and a colour above them. A lamp painted onto a dash names the
 * signal it shows (Lamp.sig); the annunciator, the overhead panel, the arm plate and the master caution read
 * the same bytes, so one lamp never says something another contradicts.
 *
 * The colours have fixed meanings on every race's dash: red danger, amber caution, green ready, cyan shields,
 * violet jamming, gold boost, white a one-frame event. The race only shapes the lamp and its glass.
 */

export const S_LOCK = 0, S_MSL = 1, S_SHD = 2, S_HUL = 3, S_ARC = 4, S_BST = 5, S_JAM = 6, S_FUEL = 7;
export const S_WRP = 8, S_PROMPT = 9, S_SPC = 10, S_WNG = 11, S_COM = 12, S_AUTO = 13, S_PWR = 14, S_ENG = 15;
export const SIG_COUNT = 16;
export const SIG_NAMES = ['LOCK', 'MSL', 'SHD', 'HUL', 'ARC', 'BST', 'JAM', 'FUEL', 'WRP', 'PROMPT', 'SPC', 'WNG', 'COM', 'AUTO', 'PWR', 'ENG'];

/** Modes: dark; lit; pulsing on the beat (lit and steady with WORLD PULSE off); blinking at 4 Hz; a one-frame flash. */
export const M_OFF = 0, M_ON = 1, M_BEAT = 2, M_BLINK = 3, M_ONCE = 4;
/** Colours (an index into a lamp palette: ui/cockpit/live.ts). */
export const L_GLOW = 0, L_GREEN = 1, L_RED = 2, L_AMBER = 3, L_CYAN = 4, L_WHITE = 5, L_VIOLET = 6, L_GOLD = 7;

/** A signal's byte. */
export const sig = (mode: number, col: number): number => mode | (col << 3);
export const sigMode = (v: number): number => v & 7;
export const sigCol = (v: number): number => v >> 3;

/**
 * How lit a signal's lamp is now, 0..1. `beat`: the music's beat; `pulse`: WORLD PULSE is on (off, a beat lamp is
 * simply lit: only the ticking stops); `time`: seconds, for the 4 Hz blink, which never follows the music.
 */
export function sigLevel(v: number, time: number, beat: number, pulse: boolean): number {
  switch (v & 7) {
    case M_ON: case M_ONCE: return 1;
    case M_BEAT: {
      if (!pulse) return 1;
      const f = beat - Math.floor(beat);
      return f < 0.25 ? 1 : f < 0.5 ? 0.6 : 0.35;
    }
    case M_BLINK: return Math.floor(time * 8) % 2 === 0 ? 1 : 0;
    default: return 0;
  }
}
