/**
 * The rare giants: titans, massive derelicts, and the fighter wing a pilot's carrier or dreadnought
 * launches on command. World does the flying, the fighting and the saving; the numbers, the names
 * and the dice are here, so the tests and the galleries can read the same ones.
 *
 * A titan is a faction flagship: a dreadnought or carrier hull drawn far larger (only her scale
 * changes, never her voxel model), with a long battery, a fighter wing, a few escorts and a slow
 * patrol loop. She is an event, not a fixture: now and then a sector holds one for a visit.
 *
 * A massive derelict is a dead capital hull, the same one in the same place every visit, kept in
 * the save with the other wrecks (found, and how far stripped).
 */
import { C_CARRIER, C_CRUISER, C_DESTROYER, C_DREADNOUGHT, C_FRIGATE, R_DREYNE, R_MORVAK, R_THYREN } from './races';
import { mulberry32 } from '../core/noise';

// ---- titans -----------------------------------------------------------------------------------

export const TITAN = {
  /** How much larger than her class she is drawn (and fights: hull, reach and wing follow her size). */
  grow: { [C_DREADNOUGHT]: 1.7, [C_CARRIER]: 2.1 } as Record<number, number>,
  /** Her drive and helm against a stock hull of her class: a titan is stately (capital hulls were made faster to fly,
   *  and she kept their pace until this), so she patrols at half her class's speed and turns as slowly. */
  pace: 0.5,
  /** Her hull and shields against a stock hull of her class. */
  hull: 2.6,
  shield: 2.2,
  /** Odds a sector holds one for a visit, by the sector's threat (0 home space .. 4 lawless). */
  odds: [0.05, 0.08, 0.1, 0.12, 0.15],
  /** Gate jumps after one before another can turn up (the first few jumps of a game never have one). */
  gap: 4,
  /** Fighters she keeps in the air (a carrier's stock wing is four). */
  wing: 6,
  /** Escort classes, in order (the first few, by threat). */
  escorts: [C_CRUISER, C_DESTROYER, C_DESTROYER, C_FRIGATE],
  /** Her loop: waypoints, how far out, and how close counts as there. */
  waypoints: 5,
  loop: 2600,
  reach: 700,
  /** Her bounty (on top of what her hull is worth), and twice it for bringing her in whole. */
  bounty: 9000,
};

export const TITAN_NAMES = [
  'SOVEREIGN DAWN', 'IRON CHORUS', 'LAST LIGHT', 'WORLDBREAKER', 'THE LONG NIGHT', 'HEART OF STARS', 'UNBROKEN',
  'MOTHER OF STORMS', 'GRAVE TIDE', 'PALE MAJESTY', 'THE ANVIL', 'NINEFOLD CROWN',
];

/** Does this visit to a sector of `threat` hold a titan? `jumps`: gate jumps since the last one. */
export function titanRoll(threat: number, jumps: number, r: number): boolean {
  if (jumps < TITAN.gap) return false;
  return r < TITAN.odds[Math.max(0, Math.min(TITAN.odds.length - 1, threat))];
}

/** Whether a titan here flies for the law or for a gang: home space is lawful, the deep lanes are not, the middle is a coin. */
export function titanLawful(threat: number, r: number): boolean {
  return threat <= 1 ? true : threat >= 3 ? false : r < 0.5;
}

// ---- massive derelicts ------------------------------------------------------------------------

export interface MassiveWreck {
  sector: number;
  race: number;
  cls: number;
  /** Drawn this much larger than her class (a titan's own size for the largest). */
  grow: number;
  name: string;
}

/** The few great dead hulls, one to a sector at most. Their key in the save is `${sector}:${MASSIVE_KEY}`. */
export const MASSIVE_WRECKS: MassiveWreck[] = [
  { sector: 1, race: R_MORVAK, cls: C_CARRIER, grow: 1, name: 'HOLLOW QUEEN' },
  { sector: 3, race: R_THYREN, cls: C_DREADNOUGHT, grow: 1, name: 'SILENT VIGIL' },
  { sector: 4, race: R_DREYNE, cls: C_DREADNOUGHT, grow: 1.7, name: 'DROWNED EMPEROR' },
];
/** Its index in a wreck key (ordinary wrecks are 0..4). */
export const MASSIVE_KEY = 9;
/** What a massive derelict's lockers and pods hold against an ordinary wreck's. */
export const MASSIVE_LOOT = 2.5;

/** Where a sector's massive derelict lies: far from the gate and every base, out at the edge of the chart. */
export function massiveWreckSpot(seed: number, size: number, clear: (x: number, y: number) => boolean): [number, number] {
  const r = mulberry32(seed * 53 + 11);
  let x = 0, y = 0;
  for (let tries = 0; tries < 80; tries++) {
    // Out in the outer band, where nobody flies on the way to anywhere.
    const a = r() * Math.PI * 2, d = size * (0.34 + r() * 0.1);
    x = size / 2 + Math.sin(a) * d;
    y = size / 2 + Math.cos(a) * d;
    if (clear(x, y)) break;
  }
  return [x, y];
}

// ---- a pilot's fighter wing -------------------------------------------------------------------

export const WING = {
  /** Fighters launched by a carrier and by a dreadnought. */
  carrier: 6,
  dreadnought: 4,
  /** Seconds they fly before they come home, and the recharge, which starts at launch. */
  dur: 45,
  cd: 90,
};

/** Fighters a pilot's hull launches on command (0: none). */
export function wingSize(cls: number): number {
  return cls === C_CARRIER ? WING.carrier : cls === C_DREADNOUGHT ? WING.dreadnought : 0;
}
