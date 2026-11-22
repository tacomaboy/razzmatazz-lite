import { ST_DEN, ST_TRADING } from './economy';
import { C_FRIGATE } from './races';
import type { Lesson } from './tutorial';
import type { Station, World } from './world';

export const PLAY_COST = 5, BEST_PRIZE = 10;
export const CABINET_COURSES = ['flight', 'warship', 'boarding'] as const;
export type CabinetCourse = typeof CABINET_COURSES[number];

export function hasArcade(st: Station): boolean {
  return st.planet ? st.planet.kind === 'inhabited' : st.def.type === ST_TRADING || st.def.type === ST_DEN;
}

/** Keep the live port in memory. Loading a save would regenerate its traffic and reset its clocks. */
export class ArcadePlay {
  private constructor(readonly port: World, readonly sim: World, readonly lesson: Lesson) {}

  static start(port: World, makeWorld: () => World, lesson: CabinetCourse, starter: { race: number; cls: number }): ArcadePlay | null {
    const p = port.local;
    if (port.multiplayer || port.tutorial || !p.docked || !hasArcade(p.docked) || p.credits < PLAY_COST) return null;
    const hull = p.ship.cls < C_FRIGATE ? p.ship : starter;
    const sim = makeWorld();
    sim.startSim(hull.race, hull.cls, [], [], lesson);
    p.credits -= PLAY_COST;
    return new ArcadePlay(port, sim, lesson);
  }

  finish(): boolean {
    const run = this.sim.tutorial;
    if (!run || run.phase !== 'card' || run.left || run.score <= (this.port.arcadeScores[this.lesson] ?? 0)) return false;
    this.port.arcadeScores[this.lesson] = run.score;
    this.port.local.credits += BEST_PRIZE;
    return true;
  }
}
