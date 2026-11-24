/**
 * How hard the world fights: how well the NPCs fly and shoot, and (within reason) how hard they hit and how
 * much they take. The player's own numbers never change. Picked on a new game's last page and in OPTIONS (any
 * time); saved with the game; in a session the host's setting rules (guests are told it and see it).
 *
 * Every level flies the same AI (world.ts `think`): light hulls turn and fight, gangs split to draw and
 * flank. The level sets how well. See docs/balance.md, "Difficulty", for what each does to a fight.
 */
export const D_EASY = 0, D_NORMAL = 1, D_HARD = 2, D_ACE = 3;
export const DIFFICULTY_NAMES = ['EASY', 'NORMAL', 'HARD', 'ACE'];
export const DIFFICULTY_BLURBS = [
  'PIRATES SHOOT WIDE, TURN SLOWLY AND GIVE UP EASILY. FOR THE STORY.',
  'THEY FIGHT BACK. A FRIGATE IS A REAL THREAT TO A LONE FIGHTER.',
  'SHARP AIM, QUICK TURNS, AND GANGS THAT FLANK. UPGRADES MATTER.',
  'THEY HIT HARDER, TAKE MORE, AND NEVER LET UP. YOU WERE WARNED.',
];

export interface Difficulty {
  /** NPC aim scatter (radians either side) for nose guns, and a turret's error multiplier. */
  spread: number;
  /** Turret aim error multiplier (1 = the game's own lead and lay). */
  turret: number;
  /** A nose gunner fires when her foe is within this many radians of her nose. */
  arc: number;
  /** How much of her foe's motion she leads when she steers her nose (0: at where her foe is now). */
  lead: number;
  /** Steering gain (how sharply she brings her nose round), and seconds between her rethinks. */
  steer: number;
  think: number;
  /** Below this share of her hull, with her shields down, a light hull breaks off to get them back. */
  breakAt: number;
  /** Gangs split up: the first draws, the others swing round to her flank and tail. */
  team: boolean;
  /** She uses her boost to close and to shake a tail; and jinks out of a pilot's arc when she is the one chased. */
  boost: boolean;
  evade: number;
  /** NPC fire rate (reload multiplier, lower is faster) and missile reload multiplier. */
  reload: number;
  missile: number;
  /**
   * Damage, on the pilots' side (NPC on NPC is as it is): what NPC light hulls deal the pilots (dmg), what NPC
   * warships deal the pilots' light hulls (wdmg), and what the pilots deal NPC light hulls (taken: 1 / her
   * toughness); what gets through an NPC warship's shields to her hull from a pilot's light hull (armour: a fighter
   * must work for a frigate); and warship on warship, what NPCs deal pilots (cap; and pilots deal NPCs 1 / cap).
   */
  dmg: number;
  wdmg: number;
  taken: number;
  armour: number;
  cap: number;
  /**
   * The story's finale (tuned with the balance sim: docs/balance.md, "The finale"): the Ashgrave's hull and
   * shields as shares of a Helios dreadnought's; seconds her shields stay out after the Bellows hit (the
   * boarding window); how many of the enforcers' fighters come at once (pack: two fighters, then the frigate), and
   * whether a fighter rides with the frigate (escort).
   */
  ashHull: number;
  ashShield: number;
  /** What the Ashgrave's guns deal Razz's side (on top of cap and wdmg). */
  ashDmg: number;
  bellows: number;
  pack: number;
  /** The enforcers' hull and shields, as shares of their class's. */
  enfHull: number;
  escort: boolean;
}

export const DIFFICULTIES: Difficulty[] = [
  // EASY
  { spread: 0.12, turret: 1.6, arc: 0.22, lead: 0, steer: 1.6, think: 1.2, breakAt: 0.6, team: false, boost: true, evade: 0, reload: 1.15, missile: 1.3, dmg: 1.3, wdmg: 0.85, taken: 1.25, armour: 0.3, cap: 0.85, ashHull: 0.4, ashShield: 0.45, ashDmg: 0.4, bellows: 60, pack: 1, enfHull: 0.6, escort: false },
  // NORMAL
  { spread: 0.08, turret: 1, arc: 0.3, lead: 0.6, steer: 2.4, think: 0.75, breakAt: 0.35, team: true, boost: true, evade: 0.35, reload: 1, missile: 1, dmg: 1.65, wdmg: 0.92, taken: 1.2, armour: 0.25, cap: 1, ashHull: 0.5, ashShield: 0.6, ashDmg: 0.55, bellows: 45, pack: 1, enfHull: 0.75, escort: false },
  // HARD
  { spread: 0.05, turret: 0.8, arc: 0.34, lead: 0.9, steer: 3, think: 0.5, breakAt: 0.3, team: true, boost: true, evade: 0.7, reload: 0.9, missile: 0.85, dmg: 1.85, wdmg: 1.1, taken: 1.1, armour: 0.22, cap: 1.15, ashHull: 0.5, ashShield: 0.7, ashDmg: 0.65, bellows: 35, pack: 2, enfHull: 0.9, escort: false },
  // ACE
  { spread: 0.035, turret: 0.6, arc: 0.36, lead: 1, steer: 3.4, think: 0.35, breakAt: 0.25, team: true, boost: true, evade: 1, reload: 0.8, missile: 0.75, dmg: 1.9, wdmg: 1.4, taken: 1, armour: 0.2, cap: 1.3, ashHull: 0.6, ashShield: 0.8, ashDmg: 0.8, bellows: 25, pack: 2, enfHull: 1, escort: true },
];

export function cleanDifficulty(v: unknown): number {
  return Number.isInteger(v) && (v as number) >= 0 && (v as number) < DIFFICULTIES.length ? (v as number) : D_NORMAL;
}
