/**
 * What Enter does at a port or over a planet, in words: main.ts draws the line (its `say` turns ENTER into the
 * pad's button, or drops it on a touch screen) and labels the touch screen's context button from `button`.
 *
 * - DOCK AT a station.
 * - LAND AT a city, down on a planet's surface (a planet's main city is its port).
 * - LAND ON a planet from orbit: its port, where it has no surface to fly (or for a guest, who cannot lead the
 *   party down).
 * - DESCEND TO a planet with a surface: the host takes the party down to fly over it (World.descendsTo).
 */
import type { Pilot } from '../game/pilot';
import { hex } from '../render/color';
import { surfaceDefOf } from '../world/surface';

export interface LandPrompt {
  /** The prompt line, keyboard words ("ENTER - ..."). */
  line: string;
  /** The touch screen's context button ('' for none: nothing to press). */
  button: string;
  /** The line's colour (undefined: the prompt's own). */
  color?: number;
  /** Only advice (nothing for Enter to do yet): any other line the HUD has goes first. */
  hint?: boolean;
}

const DOWN = hex(0x8fd0ff);

/** Enter's dock, landing or descent offer for this pilot (`host`: the party's leader), or null when there is none. */
export function landPrompt(me: Pilot, host: Pilot): LandPrompt | null {
  const st = me.dockPrompt;
  if (st) {
    if (st.planet) return { line: `ENTER - LAND ON ${st.def.name}`, button: 'LAND' };
    if (st.city) return { line: `ENTER - LAND AT ${st.def.name}`, button: 'LAND' };
    return { line: `ENTER - DOCK AT ${st.def.name}`, button: 'DOCK' };
  }
  if (me.descendPrompt >= 0) {
    if (me !== host) return { line: `${host.name} TAKES THE PARTY DOWN`, button: '', color: DOWN };
    return { line: `ENTER - DESCEND TO ${surfaceDefOf(me.descendPrompt)?.planet ?? ''}`, button: 'DESCEND', color: DOWN };
  }
  // (Over it, too fast to go down: the host is told to slow. A guest is not leading the party anywhere.)
  if (me.descendTooFast && me === host) return { line: 'SLOW DOWN TO DESCEND', button: '', color: DOWN, hint: true };
  return null;
}
