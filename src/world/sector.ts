/**
 * The sector: a 4096-unit square of space around a ringed gas giant.
 *
 * Ships fly on the ecliptic plane (z = 0). Planets hang far below it (so the
 * camera looks down on them in top-down and isometric views and sees them on
 * the horizon in third-person), asteroids drift in belts and clusters in the
 * plane, two starbases sit just under it, and nebula gas pools in a few regions
 * whose density is baked into a texture used by the renderer, minimap and
 * gameplay (nebulae jam missile locks, as in Razzmatazz).
 */
import { Noise2D, mulberry32, smoothstep } from '../core/noise';

export const SECTOR = 4096;

/** Direction sunlight travels (from the sun toward the scene). */
export const SUN: [number, number, number] = [0.55, -0.5, -0.67];

export type PlanetKind = 'gas' | 'ocean' | 'lava' | 'ice' | 'rock';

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
  [0x2a1240, 0x4a1856, 0x7a2068, 0xb0306e, 0xe0607a, 0xffa8a8], // crimson veil
  [0x0e2a3a, 0x12404e, 0x1a6466, 0x2a9486, 0x5cc8a8, 0xb8f4dc], // teal drift
  [0x2e1a12, 0x4e2a16, 0x7a3e18, 0xb05a1e, 0xe08a30, 0xffd080], // amber wisps
];

export interface RockSpawn {
  x: number;
  y: number;
  /** 0 = small, 1 = medium, 2 = large. */
  size: number;
}

export const NEB_RES = 4; // world units per nebula texel
export const NEB_W = SECTOR / NEB_RES;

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

export class Sector {
  /** Stations: index 0 is where the pilot starts; the story names the next four. */
  readonly stations: StationDef[] = [
    { name: 'KESTREL HAVEN', type: 0, race: 0, model: 'starbase_helios_small', x: 1300, y: 2000, yard: [] },
    { name: 'TRADINGPOST ALPHA', type: 0, race: 1, model: 'starbase_nadir_large', x: 2100, y: 850, yard: [1] },
    { name: 'OUTPOST KORREX', type: 1, race: 0, model: 'station_military', x: 3550, y: 760, yard: [] },
    { name: 'RESEARCH STATION HELIX', type: 2, race: 5, model: 'station_research', x: 700, y: 3350, yard: [] },
    { name: 'SHIPYARD DELTA', type: 3, race: 3, model: 'station_shipyard', x: 2150, y: 3700, yard: [3, 0, 7] },
    { name: 'BLOOMROOT DEPOT', type: 6, race: 4, model: 'starbase_thyren_small', x: 3300, y: 1880, yard: [4] },
    { name: 'HEX EXCHANGE', type: 4, race: 2, model: 'starbase_vex_small', x: 3780, y: 3820, yard: [2, 6] },
    { name: 'GLASSWAKE ARCHIVE', type: 5, race: 5, model: 'starbase_kaelos_small', x: 300, y: 2350, yard: [5, 8] },
    { name: 'SUNBREAKER DEN', type: 7, race: 0, model: 'den', x: 820, y: 880, yard: [] },
  ];
  /** Index of the pirate den in `stations`. */
  readonly denIndex = 8;

  readonly planets: PlanetDef[] = [
    { name: 'GRAXIS', x: 3300, y: 2900, z: -1300, r: 620, kind: 'gas', atmo: 0xf8d8a0, spin: 0.018, tilt: 0.22, seed: 11, ring: { inner: 790, outer: 1220 } },
    { name: 'VAEL', x: 760, y: 3300, z: -760, r: 330, kind: 'ocean', atmo: 0x8fd0ff, spin: 0.035, tilt: 0.4, seed: 22 },
    { name: 'VAEL-B', x: 1180, y: 3620, z: -520, r: 72, kind: 'rock', atmo: -1, spin: 0.01, tilt: 0.1, seed: 33 },
    { name: 'MORVAK FORGE', x: 3500, y: 620, z: -1050, r: 430, kind: 'lava', atmo: 0xff7040, spin: 0.012, tilt: 0.3, seed: 44 },
    { name: 'DREYNE', x: 3850, y: 3950, z: -1500, r: 260, kind: 'ice', atmo: 0xc8f0ff, spin: 0.02, tilt: 0.6, seed: 55 },
  ];

  readonly regions: NebulaRegion[] = [
    { x: 880, y: 1000, r: 720, pal: 0 },
    { x: 3420, y: 3420, r: 640, pal: 1 },
    { x: 2700, y: 1050, r: 420, pal: 2 },
  ];

  /** Nebula density 0..255 and palette index per texel. */
  readonly nebDensity = new Uint8Array(NEB_W * NEB_W);
  readonly nebPal = new Uint8Array(NEB_W * NEB_W);
  readonly rocks: RockSpawn[] = [];

  constructor(readonly seed: number) {
    this.bakeNebulae();
    this.placeRocks();
  }

  private bakeNebulae(): void {
    const warp = new Noise2D(this.seed + 1);
    const body = new Noise2D(this.seed + 2);
    const fil = new Noise2D(this.seed + 3);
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
    const rnd = mulberry32(this.seed + 7);
    const clear = (x: number, y: number) =>
      x > 80 && y > 80 && x < SECTOR - 80 && y < SECTOR - 80 &&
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
    // Belt around the gas giant.
    const gg = this.planets[0];
    for (let i = 0; i < 520; i++) {
      const a = rnd() * Math.PI * 2;
      const rad = 1030 + (rnd() + rnd() - 1) * 150;
      const clump = 0.5 + 0.5 * Math.sin(a * 5 + 1.3);
      if (rnd() > 0.25 + clump * 0.6) continue;
      add(gg.x + Math.cos(a) * rad, gg.y + Math.sin(a) * rad, sizeRoll(0.14));
    }
    // Pirate den cluster.
    const den = this.stations[this.denIndex];
    for (let i = 0; i < 70; i++) {
      const a = rnd() * Math.PI * 2, rad = 90 + rnd() * 420;
      add(den.x + Math.cos(a) * rad, den.y + Math.sin(a) * rad, sizeRoll(0.2));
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
