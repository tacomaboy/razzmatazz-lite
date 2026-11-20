/**
 * Sectors: five 4096-unit regions of space linked by jump gates, after the
 * original game's SectorCatalog (Origin Reach, Ember Reach, Azure Spur, Cinder
 * Veil, The Maw). Each has its own star (one is a black hole), planets, race-owned
 * stations, nebulae, asteroid fields, traffic mix and threat tier. Origin Reach
 * holds the story's stations and the hub gate that reaches the other four; they
 * open as the story progresses, exactly as in the original.
 *
 * Ships fly on the ecliptic plane (z = 0). Planets hang far below it, asteroids
 * drift in the plane, stations sit just under it, and nebula gas pools in regions
 * whose density is baked into a texture used by the renderer, minimap and
 * gameplay (nebulae jam missile locks).
 */
import { Noise2D, mulberry32, smoothstep } from '../core/noise';

export const SECTOR = 4096;

/** Origin Reach's sun direction (light travel), kept for code that predates sectors. */
export const SUN: [number, number, number] = [0.55, -0.5, -0.67];

export type PlanetKind = 'gas' | 'ocean' | 'lava' | 'ice' | 'rock' | 'desert' | 'toxic' | 'crystal' | 'industrial' | 'inhabited' | 'blackhole';

export interface PlanetDef {
  name: string;
  x: number;
  y: number;
  z: number;
  r: number;
  kind: PlanetKind;
  /** Atmosphere rim color (0xRRGGBB) or -1 for none. */
  atmo: number;
  /** Spin rate (rad/s) and axial tilt (rad). */
  spin: number;
  tilt: number;
  seed: number;
  ring?: { inner: number; outer: number };
}

export interface NebulaRegion {
  x: number;
  y: number;
  r: number;
  /** Palette index (see NEBULA_PALETTES). */
  pal: number;
}

/** Dim -> bright emissive gas ramps. */
export const NEBULA_PALETTES: number[][] = [
  [0x2a1240, 0x4a1856, 0x7a2068, 0xb0306e, 0xe0607a, 0xffa8a8], // crimson
  [0x0e2a3a, 0x12404e, 0x1a6466, 0x2a9486, 0x5cc8a8, 0xb8f4dc], // teal
  [0x2e1a12, 0x4e2a16, 0x7a3e18, 0xb05a1e, 0xe08a30, 0xffd080], // amber
  [0x1c1238, 0x2e1a5a, 0x4a2a86, 0x7040b0, 0x9a6ad8, 0xd4b8ff], // violet
  [0x0a1e38, 0x123a62, 0x1a5a90, 0x2a86c0, 0x58b8e8, 0xb8ecff], // cyan
  [0x2a1028, 0x4a1a40, 0x7a2a5a, 0xb04a7a, 0xe07aa0, 0xffc0d8], // rose
];

export interface RockSpawn {
  x: number;
  y: number;
  /** 0 = small, 1 = medium, 2 = large. */
  size: number;
}

export interface StationDef {
  name: string;
  /** Station archetype (economy.ts ST_*). */
  type: number;
  /** Owning race (races.ts R_*). */
  race: number;
  /** Voxelized model id, or 'den' for the hand-built pirate den. */
  model: string;
  x: number;
  y: number;
  /** Races whose hulls the shipyard sells (empty = no shipyard). */
  yard: number[];
}

export interface FieldDef {
  x: number;
  y: number;
  r: number;
  count: number;
  /** Share of large rocks. */
  big: number;
}

export interface SunDef {
  /** Direction the light travels (from the star toward the scene). */
  travel: [number, number, number];
  disc: number;
  corona: number;
  /** Overall light level on hulls (1 = Origin Reach). */
  light: number;
  /** The Maw: the "sun" is a black hole, drawn as a planet-like body instead. */
  blackHole?: boolean;
}

export interface SectorDef {
  id: number;
  name: string;
  /** One line for the jump-route menu. */
  blurb: string;
  /** 0 = home space ... 4 = lawless. Drives pirate pressure and hull sizes. */
  threat: number;
  /** Story beat index at which the gate to this sector opens (0 = always). */
  unlockBeat: number;
  sun: SunDef;
  /** Skybox: seed and four nebula hue ramps (dark -> bright). */
  sky: { seed: number; hues: number[][] };
  planets: PlanetDef[];
  stations: StationDef[];
  regions: NebulaRegion[];
  fields: FieldDef[];
  /** Asteroid ring around a planet (index into planets). */
  belt?: { planet: number; radius: number; spread: number; count: number };
  gate: { x: number; y: number; yaw: number; links: number[] };
  /** Races whose merchants and visitors fly here, and the pirate gangs that raid. */
  traffic: number[];
  pirates: number[];
  seed: number;
}

// Race ids (see races.ts): 0 Helios, 1 Nadir, 2 Vex, 3 Ossar, 4 Thyren, 5 Kaelos, 6 Morvak, 7 Dreyne, 8 Ixara.
// Station types (see economy.ts): 0 trading, 1 military, 2 research, 3 shipyard, 4 refinery, 5 sensor, 6 mining, 7 den.
export const SECTORS: SectorDef[] = [
  {
    id: 0, name: 'ORIGIN REACH', blurb: 'HELIOS HOME SPACE. TRADE LANES AND PATROLS.', threat: 0, unlockBeat: 0, seed: 20261119,
    sun: { travel: [0.55, -0.5, -0.67], disc: 0xfffbe8, corona: 0xffb050, light: 1 },
    sky: { seed: 4711, hues: [[0x12123a, 0x2c2470, 0x5e4aa8], [0x220e34, 0x5a1a58, 0xa04480], [0x08202c, 0x154a56, 0x34867e], [0x24161c, 0x523024, 0x92603c]] },
    planets: [
      { name: 'GRAXIS', x: 3300, y: 2900, z: -1300, r: 620, kind: 'gas', atmo: 0xf8d8a0, spin: 0.018, tilt: 0.22, seed: 11, ring: { inner: 790, outer: 1220 } },
      { name: 'VELLARA PRIME', x: 760, y: 3300, z: -760, r: 330, kind: 'inhabited', atmo: 0x8fd0ff, spin: 0.035, tilt: 0.4, seed: 22 },
      { name: 'VELLARA B', x: 1180, y: 3620, z: -520, r: 72, kind: 'rock', atmo: -1, spin: 0.01, tilt: 0.1, seed: 33 },
      { name: 'KORREX IV', x: 3500, y: 620, z: -1050, r: 430, kind: 'industrial', atmo: 0xffa060, spin: 0.012, tilt: 0.3, seed: 44 },
      { name: 'DUST BASIN', x: 3850, y: 3950, z: -1500, r: 260, kind: 'desert', atmo: 0xe8c890, spin: 0.02, tilt: 0.6, seed: 55 },
    ],
    stations: [
      { name: 'KESTREL HAVEN', type: 0, race: 0, model: 'starbase_helios_small', x: 1300, y: 2000, yard: [] },
      { name: 'TRADINGPOST ALPHA', type: 0, race: 1, model: 'starbase_nadir_large', x: 2100, y: 850, yard: [1] },
      { name: 'OUTPOST KORREX', type: 1, race: 0, model: 'station_military', x: 3550, y: 760, yard: [] },
      { name: 'RESEARCH STATION HELIX', type: 2, race: 5, model: 'station_research', x: 700, y: 3350, yard: [] },
      { name: 'SHIPYARD DELTA', type: 3, race: 3, model: 'station_shipyard', x: 2150, y: 3700, yard: [3, 0, 7] },
      { name: 'BLOOMROOT DEPOT', type: 6, race: 4, model: 'starbase_thyren_small', x: 3300, y: 1880, yard: [4] },
      { name: 'HEX EXCHANGE', type: 4, race: 2, model: 'starbase_vex_small', x: 3780, y: 3820, yard: [2, 6] },
      { name: 'GLASSWAKE ARCHIVE', type: 5, race: 5, model: 'starbase_kaelos_small', x: 300, y: 2350, yard: [5, 8] },
      { name: 'SUNBREAKER DEN', type: 7, race: 0, model: 'den', x: 820, y: 880, yard: [] },
    ],
    regions: [
      { x: 880, y: 1000, r: 720, pal: 3 }, // Veil of Ash (hides the den)
      { x: 3420, y: 3420, r: 640, pal: 1 },
      { x: 2700, y: 1050, r: 420, pal: 2 },
    ],
    fields: [
      { x: 820, y: 880, r: 500, count: 70, big: 0.2 }, // around the den
    ],
    belt: { planet: 0, radius: 1030, spread: 150, count: 520 },
    gate: { x: 2650, y: 3550, yaw: 2.05, links: [1, 2, 3, 4] },
    traffic: [0, 0, 1, 3, 4, 5, 2],
    pirates: [0, 2, 3, 4, 6, 7],
  },
  {
    id: 1, name: 'EMBER REACH', blurb: 'OSSAR FORGES AND MORVAK SALVAGE YARDS.', threat: 1, unlockBeat: 3, seed: 7101,
    sun: { travel: [-0.62, -0.25, -0.55], disc: 0xffd6a0, corona: 0xff6a2a, light: 0.82 },
    sky: { seed: 5101, hues: [[0x2a1010, 0x6a2214, 0xc0582a], [0x24140c, 0x5a3016, 0xa8642a], [0x1c0c10, 0x4a1a22, 0x8a3a3a], [0x201410, 0x4a2a18, 0x8a5428]] },
    planets: [
      { name: 'CINDERFALL', x: 3400, y: 3300, z: -900, r: 380, kind: 'lava', atmo: 0xff7040, spin: 0.014, tilt: 0.3, seed: 109 },
      { name: 'PYRE', x: 700, y: 900, z: -1100, r: 300, kind: 'lava', atmo: 0xff5030, spin: 0.02, tilt: 0.5, seed: 110 },
      { name: 'SAHRN EXPANSE', x: 2000, y: 300, z: -1300, r: 420, kind: 'desert', atmo: 0xf0b070, spin: 0.012, tilt: 0.2, seed: 113 },
      { name: 'OLD THUNDER', x: 3950, y: 600, z: -1700, r: 640, kind: 'gas', atmo: 0xffc080, spin: 0.016, tilt: 0.35, seed: 118, ring: { inner: 820, outer: 1100 } },
    ],
    stations: [
      { name: 'FORGEYARD OMEGA', type: 3, race: 3, model: 'station_shipyard', x: 3300, y: 1500, yard: [3, 6] },
      { name: 'WAYSTATION EMBER', type: 0, race: 6, model: 'starbase_ossar_large', x: 900, y: 2900, yard: [] },
      { name: 'SLAGWORKS', type: 4, race: 3, model: 'starbase_ossar_small', x: 2300, y: 3750, yard: [] },
    ],
    regions: [{ x: 800, y: 900, r: 760, pal: 2 }], // Emberfog
    fields: [{ x: 2900, y: 2450, r: 620, count: 120, big: 0.15 }], // Ember Drift
    gate: { x: 3650, y: 1150, yaw: 2.2, links: [0] },
    traffic: [3, 3, 6, 6, 2, 0],
    pirates: [3, 6],
  },
  {
    id: 2, name: 'AZURE SPUR', blurb: 'KAELOS, NADIR AND DREYNE OCEAN WORLDS.', threat: 2, unlockBeat: 6, seed: 7201,
    sun: { travel: [0.35, 0.6, -0.72], disc: 0xf0f8ff, corona: 0x8ab8ff, light: 1.12 },
    sky: { seed: 5201, hues: [[0x08183a, 0x163a7a, 0x3a72c8], [0x0a2030, 0x14506a, 0x2a90b0], [0x101438, 0x26306e, 0x5060b0], [0x0c1a2a, 0x1e4060, 0x4a80a8]] },
    planets: [
      { name: 'THALASSA', x: 3200, y: 3300, z: -1000, r: 420, kind: 'ocean', atmo: 0x8fd0ff, spin: 0.03, tilt: 0.3, seed: 105 },
      { name: 'MERIDIAN DEEP', x: 900, y: 3400, z: -1300, r: 330, kind: 'ocean', atmo: 0x7ac0ff, spin: 0.025, tilt: 0.5, seed: 106 },
      { name: 'LUMEN SHARD', x: 3500, y: 700, z: -900, r: 260, kind: 'crystal', atmo: 0xb8a0ff, spin: 0.04, tilt: 0.7, seed: 115 },
      { name: 'NEW HALCYON', x: 1300, y: 600, z: -1200, r: 450, kind: 'inhabited', atmo: 0x9ad8ff, spin: 0.03, tilt: 0.25, seed: 119 },
    ],
    stations: [
      { name: 'OBSERVATORY CETI', type: 2, race: 5, model: 'station_research', x: 2000, y: 3500, yard: [] },
      { name: 'FREEPORT NADIR', type: 0, race: 1, model: 'starbase_nadir_large', x: 3500, y: 2100, yard: [1, 7] },
      { name: 'BLUEWATCH ARRAY', type: 5, race: 7, model: 'starbase_kaelos_large', x: 600, y: 1700, yard: [] },
    ],
    regions: [{ x: 1250, y: 2450, r: 800, pal: 4 }], // The Cyan Reach
    fields: [{ x: 2800, y: 900, r: 700, count: 140, big: 0.12 }], // Outer Scatter
    gate: { x: 1500, y: 3650, yaw: 2.64, links: [0] },
    traffic: [5, 5, 1, 1, 7, 7, 0],
    pirates: [7, 2],
  },
  {
    id: 3, name: 'CINDER VEIL', blurb: 'THYREN BASTION, IXARA MINES. PIRATE LANES.', threat: 3, unlockBeat: 9, seed: 7301,
    sun: { travel: [0.2, -0.75, -0.5], disc: 0xffb090, corona: 0xc0402a, light: 0.66 },
    sky: { seed: 5301, hues: [[0x200c18, 0x501a34, 0x8a2a50], [0x180c1c, 0x3a1a40, 0x6a2a6a], [0x1c1010, 0x401c1c, 0x7a3030], [0x120e1c, 0x2a2040, 0x4a3a6a]] },
    planets: [
      { name: 'HOARFROST', x: 3300, y: 900, z: -1100, r: 380, kind: 'ice', atmo: 0xc8f0ff, spin: 0.02, tilt: 0.6, seed: 107 },
      { name: "KEL'S REST", x: 700, y: 2800, z: -1300, r: 300, kind: 'ice', atmo: 0xd0e8ff, spin: 0.018, tilt: 0.2, seed: 108 },
      { name: 'MIREBLOOM', x: 1800, y: 3650, z: -1000, r: 420, kind: 'toxic', atmo: 0xb8e060, spin: 0.022, tilt: 0.4, seed: 112 },
      { name: 'REDOUBT', x: 3700, y: 3700, z: -1500, r: 330, kind: 'desert', atmo: 0xe0a070, spin: 0.015, tilt: 0.3, seed: 114 },
    ],
    stations: [
      { name: 'BASTION KRYLL', type: 1, race: 4, model: 'station_military', x: 3400, y: 2400, yard: [4] },
      { name: 'DEEPHOLD', type: 6, race: 8, model: 'starbase_vex_large', x: 1000, y: 900, yard: [8] },
    ],
    regions: [{ x: 3150, y: 3300, r: 700, pal: 5 }], // Rosewake
    fields: [{ x: 1200, y: 2000, r: 650, count: 110, big: 0.18 }], // Graxis Trailing Rocks
    gate: { x: 3550, y: 1700, yaw: 2.6, links: [0] },
    traffic: [4, 4, 8, 8, 6],
    pirates: [4, 6, 2],
  },
  {
    id: 4, name: 'THE MAW', blurb: 'A BLACK HOLE. VEX GARRISON. NO LAW AT ALL.', threat: 4, unlockBeat: 11, seed: 7401,
    sun: { travel: [-0.1, 0.55, -0.82], disc: 0x101018, corona: 0xfff0d0, light: 0.6, blackHole: true },
    sky: { seed: 5401, hues: [[0x08080e, 0x181820, 0x30303c], [0x0c0a10, 0x201a24, 0x403440], [0x0a0c10, 0x1a2028, 0x343c48], [0x100c0c, 0x281e1c, 0x483634]] },
    planets: [
      { name: 'THE MAW', x: 2000, y: 2100, z: -2600, r: 300, kind: 'blackhole', atmo: -1, spin: 0.08, tilt: 0.42, seed: 199, ring: { inner: 470, outer: 1300 } },
      { name: 'VERIDIA SUMP', x: 3400, y: 3500, z: -1000, r: 380, kind: 'toxic', atmo: 0xa0d050, spin: 0.02, tilt: 0.3, seed: 111 },
      { name: 'VIOLACEUM', x: 700, y: 2600, z: -1100, r: 300, kind: 'crystal', atmo: 0xc890ff, spin: 0.035, tilt: 0.5, seed: 116 },
      { name: "TITAN'S MAW", x: 3650, y: 500, z: -1500, r: 600, kind: 'gas', atmo: 0xc0d0e0, spin: 0.014, tilt: 0.2, seed: 117 },
      { name: 'ASHPORT', x: 1100, y: 900, z: -1200, r: 340, kind: 'industrial', atmo: 0xff9050, spin: 0.02, tilt: 0.25, seed: 120 },
    ],
    stations: [
      { name: 'GARRISON THORN', type: 1, race: 2, model: 'station_military', x: 3300, y: 1900, yard: [2, 8] },
      { name: 'EVENT HORIZON WATCH', type: 5, race: 8, model: 'starbase_thyren_large', x: 1400, y: 3300, yard: [] },
    ],
    regions: [],
    fields: [
      { x: 2600, y: 3400, r: 650, count: 130, big: 0.2 }, // Cinder Belt
      { x: 700, y: 1700, r: 700, count: 150, big: 0.2 }, // Maw Scatter
    ],
    gate: { x: 3500, y: 1550, yaw: 2.74, links: [0] },
    traffic: [2, 2, 8, 8, 7],
    pirates: [2, 0, 6, 7, 4, 3],
  },
];

export const NEB_RES = 4; // world units per nebula texel
export const NEB_W = SECTOR / NEB_RES;

export class Sector {
  readonly def: SectorDef;
  readonly stations: StationDef[];
  readonly planets: PlanetDef[];
  readonly regions: NebulaRegion[];
  /** Index of the pirate den in `stations` (-1 if none). */
  readonly denIndex: number;

  /** Nebula density 0..255 and palette index per texel. */
  readonly nebDensity = new Uint8Array(NEB_W * NEB_W);
  readonly nebPal = new Uint8Array(NEB_W * NEB_W);
  readonly rocks: RockSpawn[] = [];

  constructor(def: SectorDef) {
    this.def = def;
    this.stations = def.stations;
    this.planets = def.planets;
    this.regions = def.regions;
    this.denIndex = def.stations.findIndex((s) => s.model === 'den');
    this.bakeNebulae();
    this.placeRocks();
  }

  get name(): string {
    return this.def.name;
  }

  private bakeNebulae(): void {
    const seed = this.def.seed;
    const warp = new Noise2D(seed + 1);
    const body = new Noise2D(seed + 2);
    const fil = new Noise2D(seed + 3);
    for (const reg of this.regions) {
      const t0 = Math.max(0, Math.floor((reg.x - reg.r) / NEB_RES)), t1 = Math.min(NEB_W - 1, Math.ceil((reg.x + reg.r) / NEB_RES));
      const s0 = Math.max(0, Math.floor((reg.y - reg.r) / NEB_RES)), s1 = Math.min(NEB_W - 1, Math.ceil((reg.y + reg.r) / NEB_RES));
      for (let v = s0; v <= s1; v++)
        for (let u = t0; u <= t1; u++) {
          const x = (u + 0.5) * NEB_RES, y = (v + 0.5) * NEB_RES;
          const wx = x + 140 * warp.fbm(x * 0.0021, y * 0.0021, 3);
          const wy = y + 140 * warp.fbm(x * 0.0021 + 9.1, y * 0.0021 - 3.7, 3);
          const d = Math.hypot(wx - reg.x, wy - reg.y) / reg.r;
          const fall = 1 - smoothstep(0.3, 1, d);
          if (fall <= 0) continue;
          const b = body.fbm(wx * 0.004, wy * 0.004, 4) * 0.5 + 0.5;
          const f = fil.ridged(wx * 0.0055, wy * 0.0055, 4);
          const dens = Math.max(0, Math.min(1, (b * 0.75 + f * f * 0.8) * fall * 1.35 - 0.35));
          const idx = v * NEB_W + u;
          const val = Math.round(dens * 255);
          if (val > this.nebDensity[idx]) {
            this.nebDensity[idx] = val;
            this.nebPal[idx] = reg.pal;
          }
        }
    }
  }

  private placeRocks(): void {
    const def = this.def;
    const rnd = mulberry32(def.seed + 7);
    const gate = def.gate;
    const clear = (x: number, y: number) =>
      x > 80 && y > 80 && x < SECTOR - 80 && y < SECTOR - 80 &&
      Math.hypot(x - gate.x, y - gate.y) > 260 &&
      this.stations.every((s, i) => Math.hypot(x - s.x, y - s.y) > (i === this.denIndex ? 70 : 300));
    const add = (x: number, y: number, size: number) => {
      if (!clear(x, y)) return;
      for (const r of this.rocks) if (Math.hypot(r.x - x, r.y - y) < 26 + size * 14 + r.size * 14) return;
      this.rocks.push({ x, y, size });
    };
    const sizeRoll = (big: number) => {
      const r = rnd();
      return r < big ? 2 : r < big + 0.35 ? 1 : 0;
    };
    if (def.belt) {
      const p = this.planets[def.belt.planet];
      for (let i = 0; i < def.belt.count; i++) {
        const a = rnd() * Math.PI * 2;
        const rad = def.belt.radius + (rnd() + rnd() - 1) * def.belt.spread;
        const clump = 0.5 + 0.5 * Math.sin(a * 5 + 1.3);
        if (rnd() > 0.25 + clump * 0.6) continue;
        add(p.x + Math.cos(a) * rad, p.y + Math.sin(a) * rad, sizeRoll(0.14));
      }
    }
    for (const f of def.fields)
      for (let i = 0; i < f.count; i++) {
        const a = rnd() * Math.PI * 2, rad = Math.sqrt(rnd()) * f.r;
        add(f.x + Math.cos(a) * rad, f.y + Math.sin(a) * rad, sizeRoll(f.big));
      }
    // Strays.
    for (let i = 0; i < 40; i++) add(200 + rnd() * (SECTOR - 400), 200 + rnd() * (SECTOR - 400), sizeRoll(0.1));
  }

  /** Nebula density (0..255) under a world position. */
  nebulaAt(x: number, y: number): number {
    const u = Math.floor(x / NEB_RES), v = Math.floor(y / NEB_RES);
    if (u < 0 || v < 0 || u >= NEB_W || v >= NEB_W) return 0;
    return this.nebDensity[v * NEB_W + u];
  }
}
