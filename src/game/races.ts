/**
 * The nine races of Razzmatazz and their five sub-factions (ported from the
 * original RaceRegistry), plus the ten hull classes and their handling, scaled
 * for the lite game. Ship models for every race x class pair are voxelized from
 * the original 3D art (see tools/voxelize.mjs).
 */

export const R_HELIOS = 0, R_NADIR = 1, R_VEX = 2, R_OSSAR = 3, R_THYREN = 4, R_KAELOS = 5, R_MORVAK = 6, R_DREYNE = 7, R_IXARA = 8;

export type FactionType = 'military' | 'civilian' | 'pirate' | 'religious' | 'rebel' | 'megacorp';

export interface RaceDef {
  key: string;
  name: string;
  tagline: string;
  /** Accent color (0xRRGGBB) for HUD, minimap and comms. */
  color: number;
  factions: { name: string; type: FactionType }[];
}

export const RACES: RaceDef[] = [
  {
    key: 'helios', name: 'HELIOS', color: 0xf2c14e,
    tagline: 'A solar empire built on conquest, faith, and the light of a dying star.',
    factions: [
      { name: 'Hegemony Guard', type: 'military' }, { name: 'Solaris Order', type: 'religious' },
      { name: 'Brightline Combine', type: 'megacorp' }, { name: 'Sunbreaker Corsairs', type: 'pirate' },
      { name: 'Outer Settlers', type: 'civilian' },
    ],
  },
  {
    key: 'nadir', name: 'NADIR', color: 0xb8b4cc,
    tagline: 'Void pragmatists; survivalists born in the deep dark between stars.',
    factions: [
      { name: 'Void Compact', type: 'military' }, { name: 'Eclipse Syndicate', type: 'megacorp' },
      { name: 'Pale Assembly', type: 'civilian' }, { name: 'Undertow', type: 'rebel' },
      { name: 'Null Church', type: 'religious' },
    ],
  },
  {
    key: 'vex', name: 'VEX', color: 0xff5f6e,
    tagline: 'Fast, aggressive, asymmetric: born for the intercept and the ambush.',
    factions: [
      { name: 'Swarm Fleet', type: 'military' }, { name: 'Hex Brokers', type: 'megacorp' },
      { name: 'Rogue Clutch', type: 'pirate' }, { name: 'Brood Faithful', type: 'religious' },
      { name: 'Free Hive', type: 'rebel' },
    ],
  },
  {
    key: 'ossar', name: 'OSSAR', color: 0x4ad8e0,
    tagline: 'Heavy-industry engineers who build worlds from the inside out, then arm them.',
    factions: [
      { name: 'Iron Compact', type: 'military' }, { name: 'Deep Forge Cartel', type: 'megacorp' },
      { name: 'Bedrock Assembly', type: 'civilian' }, { name: 'Rust Raiders', type: 'pirate' },
      { name: 'Stone Prophets', type: 'religious' },
    ],
  },
  {
    key: 'thyren', name: 'THYREN', color: 0xa880f0,
    tagline: 'Ancient biomechanical explorers; the ship is not their vessel, it is their body.',
    factions: [
      { name: 'Root Council', type: 'military' }, { name: 'Tendril Markets', type: 'megacorp' },
      { name: 'Blight Sect', type: 'religious' }, { name: 'Wild Offshoots', type: 'pirate' },
      { name: 'Wayfarers', type: 'civilian' },
    ],
  },
  {
    key: 'kaelos', name: 'KAELOS', color: 0x8ab4ff,
    tagline: 'Crystalline archivists. They remember everything. They forgive nothing.',
    factions: [
      { name: 'Resonance Authority', type: 'military' }, { name: 'Facet Consortium', type: 'megacorp' },
      { name: 'Shard Seekers', type: 'civilian' }, { name: 'Fracture Cell', type: 'rebel' },
      { name: 'Deep Cantors', type: 'religious' },
    ],
  },
  {
    key: 'morvak', name: 'MORVAK', color: 0xe0743a,
    tagline: "Scavengers and recyclers who build empires from the wreckage of everyone else's.",
    factions: [
      { name: 'Bonepile Navy', type: 'military' }, { name: 'Wreck Barons', type: 'megacorp' },
      { name: 'Freebooters', type: 'pirate' }, { name: 'Gutterborn', type: 'civilian' },
      { name: 'The Mended', type: 'religious' },
    ],
  },
  {
    key: 'dreyne', name: 'DREYNE', color: 0xf0e2c0,
    tagline: "Elegant aristocrats running the galaxy's oldest banking cartels from gilded hulls.",
    factions: [
      { name: 'Dreyne Admiralty', type: 'military' }, { name: 'House Consortium', type: 'megacorp' },
      { name: 'Open Charter', type: 'civilian' }, { name: 'Velvet Syndicate', type: 'pirate' },
      { name: 'The Refined', type: 'religious' },
    ],
  },
  {
    key: 'ixara', name: 'IXARA', color: 0x9ae8d8,
    tagline: 'Hive-mind collective. Individual identity is a malfunction to be corrected.',
    factions: [
      { name: 'Coherence', type: 'military' }, { name: 'Drift Fragment', type: 'rebel' },
      { name: 'Signal Choir', type: 'religious' }, { name: 'Transit Node', type: 'civilian' },
      { name: 'Deep Locus', type: 'megacorp' },
    ],
  },
];

/** Name of a race's faction of the given type (falls back to the first faction). */
export function factionName(race: number, type: FactionType): string {
  const r = RACES[race];
  return (r.factions.find((f) => f.type === type) ?? r.factions[0]).name;
}

/** Races that field pirate gangs (the rest send rebels or nobody). */
export const PIRATE_RACES = RACES.map((r, i) => (r.factions.some((f) => f.type === 'pirate') ? i : -1)).filter((i) => i >= 0);

// --------------------------------------------------------------------------------------------
// Hull classes
// --------------------------------------------------------------------------------------------

export const C_FIGHTER = 0, C_SHUTTLE = 1, C_TRANSPORT = 2, C_FREIGHTER = 3, C_FRIGATE = 4, C_DESTROYER = 5, C_CRUISER = 6, C_BATTLECRUISER = 7, C_CARRIER = 8, C_DREADNOUGHT = 9;

export interface ClassDef {
  key: string;
  name: string;
  /** Thrust (u/s^2), linear drag (1/s), lateral damping, peak turn (rad/s), turn response, max bank (rad). */
  accel: number;
  drag: number;
  latDrag: number;
  turn: number;
  turnResp: number;
  bankMax: number;
  hull: number;
  shield: number;
  /** Laser hardpoints, damage per bolt, cooldown between shots, missile launchers. */
  guns: number;
  gunDmg: number;
  gunCd: number;
  missiles: number;
  cargo: number;
  price: number;
}

// Bigger hulls are slower in every way: lower top speed (accel / drag), weaker thrust and
// slower turns, from a 135 u/s fighter down to a 35 u/s dreadnought (cruise speeds:
// fighter 135, shuttle 115, transport 92, freighter 68, frigate 98, destroyer 80,
// cruiser 64, battlecruiser 52, carrier 43, dreadnought 35).
export const CLASSES: ClassDef[] = [
  { key: 'fighter', name: 'FIGHTER', accel: 175, drag: 1.3, latDrag: 3.8, turn: 3.1, turnResp: 9, bankMax: 0.85, hull: 45, shield: 25, guns: 2, gunDmg: 6, gunCd: 0.17, missiles: 1, cargo: 4, price: 1400 },
  { key: 'shuttle', name: 'SHUTTLE', accel: 135, drag: 1.17, latDrag: 3.4, turn: 2.5, turnResp: 8, bankMax: 0.7, hull: 60, shield: 30, guns: 2, gunDmg: 5, gunCd: 0.22, missiles: 0, cargo: 12, price: 1200 },
  { key: 'transport', name: 'TRANSPORT', accel: 90, drag: 0.98, latDrag: 3.0, turn: 1.6, turnResp: 6, bankMax: 0.55, hull: 95, shield: 40, guns: 2, gunDmg: 6, gunCd: 0.24, missiles: 0, cargo: 30, price: 2600 },
  { key: 'freighter', name: 'FREIGHTER', accel: 50, drag: 0.74, latDrag: 2.6, turn: 0.9, turnResp: 3.5, bankMax: 0.42, hull: 160, shield: 50, guns: 2, gunDmg: 7, gunCd: 0.28, missiles: 0, cargo: 70, price: 4600 },
  { key: 'frigate', name: 'FRIGATE', accel: 95, drag: 0.97, latDrag: 3.2, turn: 1.45, turnResp: 5.5, bankMax: 0.5, hull: 150, shield: 80, guns: 2, gunDmg: 9, gunCd: 0.2, missiles: 1, cargo: 16, price: 6000 },
  { key: 'destroyer', name: 'DESTROYER', accel: 68, drag: 0.85, latDrag: 3.0, turn: 0.95, turnResp: 4, bankMax: 0.45, hull: 240, shield: 120, guns: 3, gunDmg: 11, gunCd: 0.2, missiles: 1, cargo: 20, price: 11000 },
  { key: 'cruiser', name: 'CRUISER', accel: 46, drag: 0.72, latDrag: 2.8, turn: 0.62, turnResp: 3, bankMax: 0.38, hull: 380, shield: 180, guns: 4, gunDmg: 12, gunCd: 0.2, missiles: 2, cargo: 30, price: 18500 },
  { key: 'battlecruiser', name: 'BATTLECRUISER', accel: 34, drag: 0.65, latDrag: 2.4, turn: 0.46, turnResp: 2.4, bankMax: 0.3, hull: 540, shield: 250, guns: 5, gunDmg: 14, gunCd: 0.2, missiles: 2, cargo: 36, price: 29000 },
  { key: 'carrier', name: 'CARRIER', accel: 25, drag: 0.58, latDrag: 2.2, turn: 0.36, turnResp: 2, bankMax: 0.24, hull: 680, shield: 320, guns: 4, gunDmg: 12, gunCd: 0.2, missiles: 3, cargo: 50, price: 38000 },
  { key: 'dreadnought', name: 'DREADNOUGHT', accel: 19, drag: 0.54, latDrag: 2.0, turn: 0.27, turnResp: 1.6, bankMax: 0.18, hull: 950, shield: 420, guns: 6, gunDmg: 17, gunCd: 0.2, missiles: 3, cargo: 40, price: 56000 },
];

/** Cruise speed (u/s) a hull settles at under full thrust. */
export function topSpeed(c: ClassDef): number {
  return c.accel / c.drag;
}

export function modelId(race: number, cls: number): string {
  return `${RACES[race].key}_${CLASSES[cls].key}`;
}
