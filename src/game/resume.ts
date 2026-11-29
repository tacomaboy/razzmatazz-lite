/** Browser recovery lives outside the save slots and uses the same pilot and world data. */
import { latestSave, readable, type SaveData } from './save';
import type { World } from './world';
import { validSector } from '../world/surface';

const RESUME = 'razz.resume';
const SESSION = 'razz.resumeSession';

export interface ResumeMotion {
  vx: number;
  vy: number;
  angVel: number;
  z: number;
}

export interface ResumeData extends SaveData {
  motion: ResumeMotion;
}

/** Keep a co-op tab on the title after reload, even if another tab has a solo game open. */
export function markResumeSession(active: boolean): void {
  try {
    if (active) sessionStorage.setItem(SESSION, '1');
    else sessionStorage.removeItem(SESSION);
  } catch { /* storage is unavailable */ }
}

export function saveResume(world: World): boolean {
  const me = world.local, p = me.ship;
  if (world.multiplayer || world.tutorial || world.combatTest || !p.alive) return false;
  // The save can place the ship in the current sector, but a drive, dive or approach is over on reload.
  const steady = !me.docked && !me.boarding && me.boardSeq.phase === 0 && me.hiveSeq.phase === 0
    && me.dockSeq.phase === 0 && me.warp.phase === 0 && world.jump.phase === 0 && world.descent.phase === 0;
  const { vx, vy, angVel, z } = p;
  const motion = steady ? { vx, vy, angVel, z } : { vx: 0, vy: 0, angVel: 0, z: me.docked ? z : 0 };
  try {
    const data: ResumeData = { ...world.saveState(), motion };
    localStorage.setItem(RESUME, JSON.stringify(data));
    return true;
  } catch { return false; }
}

export function latestResume(): ResumeData | null {
  try { if (sessionStorage.getItem(SESSION)) return null; } catch { /* storage is unavailable */ }
  try {
    const raw = localStorage.getItem(RESUME);
    if (!raw) return null;
    const d = JSON.parse(raw) as ResumeData;
    if (!d || !readable(d.v) || !validSector(d.sector) || !d.motion
      || ![d.at, d.x, d.y, d.heading, d.motion.vx, d.motion.vy, d.motion.angVel, d.motion.z].every(Number.isFinite)) return null;
    return d.at > (latestSave()?.data.at ?? -Infinity) ? d : null;
  } catch { return null; }
}

export function clearResume(): void {
  try { localStorage.removeItem(RESUME); } catch { /* storage is unavailable */ }
}
