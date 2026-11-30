/**
 * Saved games: three slots and an autosave, kept in the browser's local storage.
 *
 * A save holds what is the pilot's (see World.saveState): their hull, purse, cargo, standing,
 * fuel, story progress, open routes, contracts and side jobs, wrecks found, where they were.
 * Everything else (traffic, rocks, raiders) is rebuilt when the sector loads.
 */
import { sectorName } from '../world/surface';
import { SECTORS, SPREAD, layoutScale, type SectorDef } from '../world/sector';
import { CLASSES, RACES } from './races';
import type { StorySave } from './story';
import type { SavedUpgrades } from './outfit';
import type { Gear } from './gear';

/**
 * 2: sectors spread out (sector.ts SPREAD): a pilot keeps the layout their coordinates were written at
 * (`layout`), and version 1 saves (none) are moved out to the spread layout as they load (spreadPilot).
 * Older versions are still read.
 */
export const SAVE_VERSION = 2;
/** Whether a save of this version can be read (and moved up to this one as it loads). */
export const readable = (v: unknown): boolean => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= SAVE_VERSION;
export type SlotId = 'auto' | '1' | '2' | '3';
export const SLOTS: SlotId[] = ['auto', '1', '2', '3'];

/**
 * One pilot's own state (World.pilotState / loadPilot). A single-player save is the host's, flat
 * in SaveData; a hosted session will keep one of these per friend, by name.
 */
export interface PilotSave {
  /** Who it belongs to (not written into a single-player save). */
  name?: string;
  race: number;
  cls: number;
  hull: number;
  /** What the hull was out of (older saves have none: they were out of LEGACY_HULL, from before the balance pass). */
  hullMax?: number;
  credits: number;
  kills: number;
  standing: number[];
  cargo: number[];
  cargoCost: number[];
  fuel: number;
  x: number;
  y: number;
  heading: number;
  /** Station index the pilot was docked at when saved, or -1 in flight. */
  dockedAt: number;
  lastDock: number;
  lastDockSector: number;
  missions: unknown[];
  /** What is fitted to each hardpoint (older saves have none: the hull's defaults). */
  fits?: ({ weapon: number; tier: number } | null)[];
  /** Debug fittings may exceed the hardpoint size and include an override for the built-in rack. */
  debugFits?: true;
  /** Spare guns in the armory. */
  armory?: { weapon: number; tier: number }[];
  /** The player's look choice (older saves have none, defaulting to today's look). */
  razzLook?: 'm' | 'f';
  /** Razz's skin tone (an index; older saves have none: the default tone). */
  razzTone?: number;
  /** The hull's finish from a shipyard's paint shop (metal.ts; older saves have none: stock paint). */
  paint?: number;
  /** Fitted shield, engine, thruster and boost levels. Older saves share the engine level with thrusters. */
  upgrades?: SavedUpgrades;
  /** Personal gear for boarding (gear.ts; older saves have none: the pistol, no armour, a charged standard cell; the default is not written). */
  gear?: Gear;
  /** The layout spread (sector.ts SPREAD) the positions here were written at: the pilot's and their jobs' (older saves have none: 1, from before the spread). */
  layout?: number;
  /**
   * A guest's story payouts in hosted campaigns ('<campaign>:beat:<id>', '<campaign>:<beat>:<reply>'), kept with
   * the purse they went into, so a host's older save replaying a beat does not pay them twice (World.storyPayees).
   * None is not written.
   */
  storyPaid?: string[];
}

/** The most story payouts a pilot keeps a record of (the oldest go first). */
export const STORY_PAID_MAX = 200;

/** Within this of a station, planet or the gate (as the layout was, before `k`), a pilot keeps their offset from it rather than having it spread too. */
const KEEP_NEAR = 3000;

/**
 * Where a spot saved in a layout `k` times smaller lies in this one: by the nearest landmark (base,
 * planet, gate) when it is close to one, so a pilot who was 700 units off a station's dock is 700 units
 * off it again (not 700 times k), else simply spread.
 */
export function spreadSpot(def: SectorDef | undefined, x: number, y: number, k: number): [number, number] {
  let best: { x: number; y: number } | null = null, bd = KEEP_NEAR;
  if (def) for (const q of [...def.stations, ...def.planets, def.gate]) {
    const d = Math.hypot(q.x / k - x, q.y / k - y);
    if (d < bd) { bd = d; best = q; }
  }
  return best ? [best.x + (x - best.x / k), best.y + (y - best.y / k)] : [x * k, y * k];
}

/**
 * A saved pilot with the positions in it moved to this build's layout (sector.ts SPREAD), from the
 * one it was written at: where they were (if `sector`, where they were saved, is a real sector; a
 * planet's surface is never spread, and -1 means unknown), and each contract's or side job's place and
 * markers in the sector it names. Sizes and ranges do not change, so a pilot who was flying near a
 * station is near it again (docked pilots come back at their station either way).
 */
export function spreadPilot<T extends PilotSave>(d: T, sector: number): T {
  const from = typeof d.layout === 'number' && Number.isFinite(d.layout) && d.layout > 0 ? d.layout : 1;
  if (from === SPREAD) return d;
  const k = (i: number): number => (layoutScale(i) === 1 ? 1 : SPREAD / from);
  const ks = k(sector), out: T = { ...d, layout: SPREAD };
  if (sector >= 0 && ks !== 1) [out.x, out.y] = spreadSpot(SECTORS[sector], d.x, d.y, ks);
  out.missions = (d.missions ?? []).map((raw) => {
    const m = raw as { sector?: unknown; x?: number; y?: number; points?: { x: number; y: number; done: boolean }[] } | null;
    if (!m || typeof m !== 'object' || typeof m.sector !== 'number') return raw;
    const km = k(m.sector);
    if (km === 1) return raw;
    const q = { ...m };
    if (typeof m.x === 'number') q.x = Math.round(m.x * km);
    if (typeof m.y === 'number') q.y = Math.round(m.y * km);
    if (Array.isArray(m.points)) q.points = m.points.map((p) => ({ ...p, x: Math.round(p.x * km), y: Math.round(p.y * km) }));
    return q;
  });
  return out;
}

export type ArcadeScores = Partial<Record<import('./tutorial').Lesson, number>>;

export interface SaveData extends PilotSave {
  arcadeScores?: ArcadeScores;
  v: number;
  /** When it was written (ms since 1970). */
  at: number;
  sector: number;
  /** Where the story is on the original twelve-beat scale (saves from before it branched have only this), and whether it is over. */
  beat: number;
  complete: boolean;
  /** The story's beat, flags, clock and record (missing in saves from before the story branched). */
  story?: StorySave;
  routes: boolean[];
  wreckLoot: [string, number][];
  wreckFound: string[];
  /** For the slot list. */
  chapter: string;
  /** How hard the world fights (difficulty.ts; missing in older saves: NORMAL). */
  difficulty?: number;
}

const key = (slot: SlotId): string => `razz.save.${slot}`;

export function writeSave(slot: SlotId, d: SaveData): boolean {
  try { localStorage.setItem(key(slot), JSON.stringify(d)); return true; } catch { return false; }
}

/** Throwaway worlds can never write a pilot slot, including autosave. */
export function saveWorld(slot: SlotId, world: import('./world').World): boolean {
  return !world.tutorial && !world.combatTest && !world.multiplayer && writeSave(slot, world.saveState());
}

export function readSave(slot: SlotId): SaveData | null {
  try {
    const raw = localStorage.getItem(key(slot));
    if (!raw) return null;
    const d = JSON.parse(raw) as SaveData;
    return d && readable(d.v) ? d : null;
  } catch { return null; }
}

// ---- hosted sessions ----------------------------------------------------------------------------

/** A friend's pilot in a saved session: theirs by name, with the sector they were in when it was written. */
export interface SessionPilot extends PilotSave {
  name: string;
  sector: number;
  /** When this pilot was as written (ms since 1970; older saves have none: the save's own `at`), to set against a guest's own copy. */
  at?: number;
  /** The key the host gave this pilot (net/session.ts): whoever joins under the name needs it to have them back. Older saves have none. */
  secret?: string;
}

/** A session slot: the four, and the autosave a new session moved aside (so starting one never loses the last). */
export type SessionSlot = SlotId | 'prev';
export const SESSION_SLOTS: SessionSlot[] = ['auto', 'prev', '1', '2', '3'];

/**
 * A hosted session, saved by its host: the world and the host's own pilot exactly as a single-player
 * save has them, the host's name, and every friend's pilot by name (those flying when it was
 * written, and those who had been in the session and left). Kept in slots of its own
 * (razz.session.auto|1|2|3), so single-player saves are untouched.
 */
export interface SessionSave extends SaveData {
  session: true;
  hostName: string;
  pilots: SessionPilot[];
  /** The code it was hosted under (older saves have none), so hosting it again can ask for the same one. */
  code?: string;
}

const sessionKey = (slot: SessionSlot): string => `razz.session.${slot}`;

export function writeSession(slot: SessionSlot, d: SessionSave): boolean {
  try { localStorage.setItem(sessionKey(slot), JSON.stringify(d)); return true; } catch { return false; }
}

export function readSession(slot: SessionSlot): SessionSave | null {
  try {
    const raw = localStorage.getItem(sessionKey(slot));
    if (!raw) return null;
    const d = JSON.parse(raw) as SessionSave;
    return d && readable(d.v) && d.session === true && Array.isArray(d.pilots) ? d : null;
  } catch { return null; }
}

/** A saved session for the slot list: where the party was, who was in it (the host first), and when. */
export function describeSession(d: SessionSave): { title: string; detail: string; when: string } {
  return { title: sectorName(d.sector), detail: [d.hostName, ...d.pilots.map((p) => p.name)].join(', '), when: describe(d).when };
}

/** The newest save of all (for CONTINUE). */
export function latestSave(): { slot: SlotId; data: SaveData } | null {
  let best: { slot: SlotId; data: SaveData } | null = null;
  for (const s of SLOTS) {
    const d = readSave(s);
    if (d && (!best || d.at > best.data.at)) best = { slot: s, data: d };
  }
  return best;
}

/** One line about a save for the slot list: "CH 2 OLD DEBTS - OSSAR FREIGHTER - 4520 CR - EMBER REACH". */
export function describe(d: SaveData): { title: string; detail: string; when: string } {
  const ship = `${RACES[d.race]?.name ?? '?'} ${CLASSES[d.cls]?.name ?? '?'}`;
  const where = sectorName(d.sector);
  const t = new Date(d.at);
  const pad = (n: number): string => String(n).padStart(2, '0');
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  return {
    title: d.chapter,
    detail: `${ship}  ${d.credits} CR  ${where}`,
    when: `${t.getDate()} ${months[t.getMonth()]} ${pad(t.getHours())}:${pad(t.getMinutes())}`,
  };
}

/** Each class's hull before the balance pass (docs/balance.md): what an older save's hull was out of. */
export const LEGACY_HULL = [45, 60, 95, 200, 300, 560, 1100, 2000, 2800, 4200];

/** A saved hull on the hull it loads into, keeping the share of it that was whole. */
export function loadedHull(saved: number, savedMax: number | undefined, cls: number, max: number): number {
  const of = savedMax && savedMax > 0 ? savedMax : LEGACY_HULL[cls] ?? max;
  return Math.max(1, Math.min(max, Math.round((saved / of) * max)));
}
