/**
 * Planet surfaces (docs/planet-plan.md, section 1): a bounded square of air over a procedural,
 * height-banded terrain, flown on the same ecliptic plane as space (ships at z = 0, the ground
 * well below it). A surface loads like a sector: World.loadSector takes a pseudo-sector index
 * (SURFACE_BASE + the surface's number) whose SectorDef is built here from the planet, with no
 * planets or nebulae and a gate placed outside the bounds that leads nowhere.
 *
 * The inhabited planets with a port carry two to four cities each (the user's decision #7): each
 * city is a port of its own, with its own market (what it makes is cheap and only it sells it),
 * contracts and services, and the planet's main port is one of them. They are placed on the
 * terrain from the planet's seed, so every visit and every guest sees the same map.
 */
import { Noise2D, mulberry32, smoothstep } from '../core/noise';
import { SECTORS, type PlanetDef, type PlanetKind, type SectorDef, type StationDef } from './sector';
import { TRENCH_START } from '../game/trench';
import { G_FUEL, G_MEDICINE, G_MINERALS, G_TECH, G_WEAPONS, ST_MILITARY, ST_MINING, ST_REFINERY, ST_RESEARCH, ST_TRADING } from '../game/economy';

/** Pseudo-sector indices for surfaces start here (saves, missions and the network carry them as sector numbers). */
export const SURFACE_BASE = 100;
/** A surface's flight box is this square, from 0 (cities sit a minute or so apart at cruise). */
export const SURFACE_SPAN = 10240;
/** The height bands' planes (z), lowest (sea or lowland) first. Cities stand on CITY_BAND. */
export const BAND_Z = [-560, -505, -450, -395, -340];
export const BANDS = BAND_Z.length;
export const CITY_BAND = 2;
/** Heightfield cell (world units): the band masks are this coarse; textures carry the detail. */
export const CELL = 10;
export const CELLS = SURFACE_SPAN / CELL;

export type Weather = 'clear' | 'haze' | 'storm' | 'spores' | 'ash' | 'snow';

export interface CityDef {
  name: string;
  x: number;
  y: number;
  /** Station archetype (economy.ts ST_*): its market's price profile and its services. */
  type: number;
  race: number;
  /** Races whose hulls its shipyard sells (the main port keeps the planet's). */
  yard: number[];
  /** The planet's main port (the one you land at from orbit). */
  main: boolean;
  /** The good only this city makes on the planet (-1: none): cheap here, not sold in the others. */
  makes: number;
  /** One line for the port and the map. */
  blurb: string;
}

export interface SurfaceDef {
  /** PlanetDef.name it belongs to. */
  planet: string;
  /** The sector it hangs in, and the planet's index in that sector's list. */
  sector: number;
  planetIndex: number;
  seed: number;
  kind: PlanetKind;
  /** Sky and haze tint (0xRRGGBB). */
  atmo: number;
  span: number;
  cities: CityDef[];
  /** Obstacles in the flight plane (crystal shards adrift in the air), placed like asteroid fields. */
  spires: { x: number; y: number; r: number; count: number }[];
  weather: Weather;
  /** Where the party comes out of the cloud deck, and the heading it flies on. */
  descent: { x: number; y: number; heading: number };
  /** Sea level: band 0 is water (ocean and garden worlds) rather than lowland. */
  sea: boolean;
  /**
   * A bug world (bugs.ts): where the hive opens (its mouth, which the thickest swarms and the broodmother
   * guard), or null on a world with no bugs.
   */
  hive: { x: number; y: number } | null;
  /**
   * Not a planet at all: the Seam on the Spindle's hull (game/trench.ts, docs/trench-plan.md), a metal
   * megastructure with no air, flown as a surface of its own kind. Its ground is drawn by render/trench.ts.
   */
  trench?: boolean;
}

/** The Spindle: the pre-collapse hull in GRAXIS's ring that Corwin's cache is in, and the Seam down its back. */
export const SPINDLE = 'THE SPINDLE';
/** (Where it lies in the ring, and where the way down onto it is offered: world/spindle.ts.) */

/** City plans per planet: name, type, what it makes, its line. The first is the main port. */
interface CityPlan { name: string; type: number; makes: number; blurb: string; race?: number }
const PLANS: Record<string, { weather: Weather; cities: CityPlan[] }> = {
  'VELLARA PRIME': { weather: 'haze', cities: [
    { name: 'CROWNPORT', type: ST_TRADING, makes: -1, blurb: 'THE HELIOS CAPITAL. EVERYTHING PASSES THROUGH HERE.' },
    { name: 'SUNSPIRE', type: ST_RESEARCH, makes: G_MEDICINE, blurb: 'HOSPITAL TOWERS. THE ONLY CLINIC LABS ON VELLARA.' },
    { name: 'LOWMARSH', type: ST_MINING, makes: G_MINERALS, blurb: 'DREDGE TOWN ON THE DELTA. ORE BY THE BARGE.' },
    { name: 'AMBERFALL', type: ST_MILITARY, makes: G_WEAPONS, blurb: 'THE CROWN ARMOURY. ARMS UNDER LICENCE.' },
  ] },
  'KORREX IV': { weather: 'ash', cities: [
    { name: 'KORREX FOUNDRY', type: ST_REFINERY, makes: -1, blurb: 'OSSAR SMELTERS UNDER A BURNING SKY.' },
    { name: 'CRUCIBLE', type: ST_MINING, makes: G_MINERALS, blurb: 'OPEN PITS AS FAR AS THE ASH LETS YOU SEE.' },
    { name: 'IRONDEEP', type: ST_MILITARY, makes: G_WEAPONS, blurb: 'GUN SHOPS DUG INTO THE ROCK.' },
  ] },
  'SAHRN EXPANSE': { weather: 'haze', cities: [
    { name: 'SAHRN BAZAAR', type: ST_TRADING, makes: -1, blurb: 'MORVAK STALLS UNDER CANVAS. HAGGLE.' },
    { name: 'DUNEWELL', type: ST_REFINERY, makes: G_FUEL, blurb: 'DEEP WELLS AND CRACKING TOWERS IN THE SAND.' },
    { name: 'GLASSHOLLOW', type: ST_RESEARCH, makes: G_TECH, blurb: 'A CRATER OF FUSED GLASS AND QUIET WORKSHOPS.' },
  ] },
  THALASSA: { weather: 'storm', cities: [
    { name: 'TIDEHALL', type: ST_RESEARCH, makes: -1, blurb: 'KAELOS SEA LABS ON STILTS.' },
    { name: 'REEFWATCH', type: ST_MILITARY, makes: G_WEAPONS, blurb: 'THE REEF GUARD. PATROL WINGS AND SPARES.' },
    { name: 'SALTMERE', type: ST_TRADING, makes: G_MEDICINE, blurb: 'KELP FARMS. THE BEST REMEDIES IN THE SPUR.' },
    { name: 'DEEPCURRENT', type: ST_REFINERY, makes: G_FUEL, blurb: 'TIDAL CRACKERS PULLING FUEL OUT OF THE SEA.' },
  ] },
  'NEW HALCYON': { weather: 'clear', cities: [
    { name: 'HALCYON GATEWAY', type: ST_TRADING, makes: -1, blurb: 'NADIR TRADE CAPITAL. THE BOARDS NEVER SLEEP.' },
    { name: 'VERDANCE', type: ST_RESEARCH, makes: G_MEDICINE, blurb: 'GARDEN CITY OF THE BIOLOGISTS.' },
    { name: 'STILLWATER', type: ST_REFINERY, makes: G_FUEL, blurb: 'LAKESIDE REFINERIES. CHEAP FUEL, CLEAN AIR.' },
    { name: 'NORTHREACH', type: ST_MINING, makes: G_TECH, race: 7, blurb: 'DREYNE FABRICATORS IN THE HIGHLANDS.' },
  ] },
  REDOUBT: { weather: 'haze', cities: [
    { name: 'REDOUBT GARRISON', type: ST_MILITARY, makes: -1, blurb: 'THYREN FORTRESS. PAPERS READY.' },
    { name: 'DUSTWALL', type: ST_MINING, makes: G_MINERALS, blurb: 'A MINING CAMP BEHIND THE GREAT WALL.' },
  ] },
  ASHPORT: { weather: 'ash', cities: [
    { name: 'ASHPORT DOCKS', type: ST_TRADING, makes: -1, blurb: 'MORVAK DOCKS. NO QUESTIONS AT THE GATE.' },
    { name: 'CINDERHOLM', type: ST_REFINERY, makes: G_FUEL, blurb: 'FUEL STACKS BELCHING INTO THE ASH.' },
    { name: 'SOOTVALE', type: ST_RESEARCH, makes: G_TECH, blurb: 'SCRAP LABS. SALVAGED TECH, REWORKED.' },
  ] },
};

/** Surfaces with no cities (the bug planets of phase 2). */
const WILD: Record<string, Weather> = { 'LUMEN SHARD': 'spores' };
/** The wild surfaces with a hive (docs/planet-plan.md, decision #2). */
const HIVES = new Set(['LUMEN SHARD']);

function findPlanet(name: string): { sector: number; index: number; pl: PlanetDef } | null {
  for (const s of SECTORS) {
    const i = s.planets.findIndex((p) => p.name === name);
    if (i >= 0) return { sector: s.id, index: i, pl: s.planets[i] };
  }
  return null;
}

/**
 * Place the cities: the main port near the middle, the others round it, each 3,600 to 6,000 units
 * from its nearest neighbour (a minute or so at a light hull's cruise) and clear of the walls.
 */
function placeCities(seed: number, n: number): { x: number; y: number }[] {
  const rnd = mulberry32(seed * 7 + 3);
  const S = SURFACE_SPAN, M = 1500;
  for (let attempt = 0; attempt < 400; attempt++) {
    const pts = [{ x: S / 2 + (rnd() - 0.5) * 1600, y: S / 2 + (rnd() - 0.5) * 1600 }];
    let ok = true;
    for (let k = 1; k < n && ok; k++) {
      ok = false;
      for (let tries = 0; tries < 60; tries++) {
        const a = rnd() * Math.PI * 2, r = 3800 + rnd() * 1800;
        const from = pts[Math.floor(rnd() * pts.length)];
        const x = from.x + Math.cos(a) * r, y = from.y + Math.sin(a) * r;
        if (x < M || y < M || x > S - M || y > S - M) continue;
        const near = Math.min(...pts.map((p) => Math.hypot(p.x - x, p.y - y)));
        if (near < 3600 || near > 6000) continue;
        pts.push({ x: Math.round(x), y: Math.round(y) });
        ok = true;
        break;
      }
    }
    if (ok) return pts.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }));
  }
  // (Never reached with these numbers; a line of cities if it were.)
  return Array.from({ length: n }, (_, k) => ({ x: 2000 + k * 4000, y: S / 2 }));
}

/**
 * Where a hive opens: 2,800 to 3,600 out from where the party comes down, on a seeded bearing kept off the
 * one it flies in on (the first minute is the swarms coming to meet it, not the broodmother), and well in
 * from the storm wall.
 */
function hiveSite(seed: number, d: { x: number; y: number; heading: number }): { x: number; y: number } {
  const rnd = mulberry32(seed + 77);
  const a = d.heading + (rnd() < 0.5 ? -1 : 1) * (0.7 + rnd() * 0.8), r = 2800 + rnd() * 800, m = 1400;
  return {
    x: Math.round(Math.min(SURFACE_SPAN - m, Math.max(m, d.x + Math.sin(a) * r))),
    y: Math.round(Math.min(SURFACE_SPAN - m, Math.max(m, d.y + Math.cos(a) * r))),
  };
}

function buildSurface(name: string): SurfaceDef | null {
  const f = findPlanet(name);
  if (!f) return null;
  const { pl } = f;
  const plan = PLANS[name];
  const cities: CityDef[] = [];
  if (plan && pl.port) {
    const at = placeCities(pl.seed, plan.cities.length);
    plan.cities.forEach((c, k) => {
      const main = k === 0;
      cities.push({
        name: c.name, x: at[k].x, y: at[k].y, type: main ? pl.port!.type : c.type,
        race: c.race ?? pl.port!.race, yard: main ? pl.port!.yard : [], main, makes: c.makes, blurb: c.blurb,
      });
    });
  }
  // Come out of the cloud deck south-west of the main port (or the middle), flying toward it.
  const goal = cities[0] ?? { x: SURFACE_SPAN / 2, y: SURFACE_SPAN / 2 };
  const dx = goal.x > SURFACE_SPAN / 2 ? -1 : 1, dy = goal.y > SURFACE_SPAN / 2 ? -1 : 1;
  const descent = { x: goal.x + dx * 1300, y: goal.y + dy * 1300, heading: Math.atan2(-dx, -dy) };
  const spires: SurfaceDef['spires'] = [];
  if (pl.kind === 'crystal') {
    const rnd = mulberry32(pl.seed + 51);
    for (let k = 0; k < 5; k++) spires.push({ x: 1800 + rnd() * (SURFACE_SPAN - 3600), y: 1800 + rnd() * (SURFACE_SPAN - 3600), r: 500 + rnd() * 400, count: 6 + Math.floor(rnd() * 5) });
  }
  return {
    planet: name, sector: f.sector, planetIndex: f.index, seed: pl.seed * 131 + 17, kind: pl.kind, atmo: pl.atmo,
    span: SURFACE_SPAN, cities, spires, weather: plan?.weather ?? WILD[name] ?? 'clear', descent,
    sea: pl.kind === 'ocean' || pl.kind === 'inhabited',
    hive: HIVES.has(name) ? hiveSite(pl.seed, descent) : null,
  };
}

/** The Spindle's hull: it hangs on GRAXIS (the party comes back up over the gas giant's ring). */
function buildSpindle(): SurfaceDef {
  const k = Math.max(0, SECTORS[0].planets.findIndex((p) => p.name === 'GRAXIS'));
  return {
    planet: SPINDLE, sector: 0, planetIndex: k, seed: 90517, kind: 'industrial', atmo: -1, span: SURFACE_SPAN,
    cities: [], spires: [], weather: 'clear', descent: { ...TRENCH_START }, sea: false, hive: null, trench: true,
  };
}

/** Every flyable surface: the planets with ports (cities), then the wild ones, then the Spindle's hull. */
export const SURFACES: SurfaceDef[] = [...[...Object.keys(PLANS), ...Object.keys(WILD)]
  .map(buildSurface).filter((s): s is SurfaceDef => s !== null), buildSpindle()];

/** The Spindle's hull as a pseudo-sector index. */
export const TRENCH_SURFACE = SURFACE_BASE + SURFACES.findIndex((s) => s.trench);

/** Whether a sector index is the Seam. */
export function isTrench(i: number): boolean {
  return i === TRENCH_SURFACE;
}

export function isSurface(i: number): boolean {
  return i >= SURFACE_BASE && i < SURFACE_BASE + SURFACES.length;
}

export function surfaceDefOf(i: number): SurfaceDef | null {
  return isSurface(i) ? SURFACES[i - SURFACE_BASE] : null;
}

/** The surface index (a pseudo-sector) of a planet in a sector, or -1 when it has none. */
export function surfaceIndexOf(sector: number, planet: string): number {
  const k = SURFACES.findIndex((s) => s.sector === sector && s.planet === planet);
  return k < 0 ? -1 : SURFACE_BASE + k;
}

/** Whether a number is a sector a save, mission or wire may name: a real one or a surface. */
export function validSector(i: unknown): i is number {
  return typeof i === 'number' && Number.isInteger(i) && ((i >= 0 && i < SECTORS.length) || isSurface(i));
}

/** The sector a surface hangs in (a real sector is its own). */
export function parentSector(i: number): number {
  return surfaceDefOf(i)?.sector ?? i;
}

const pseudo = new Map<number, SectorDef>();

/**
 * The SectorDef for a sector index: a real one, or a surface's pseudo-sector (its cities as stations,
 * the parent sector's sun, sky and traffic, no planets or nebulae, a dead gate outside the bounds).
 */
export function sectorDef(i: number): SectorDef {
  const sd = surfaceDefOf(i);
  if (!sd) return SECTORS[i];
  let d = pseudo.get(i);
  if (!d) {
    const par = SECTORS[sd.sector];
    const stations: StationDef[] = sd.cities.map((c) => ({ name: c.name, type: c.type, race: c.race, x: c.x, y: c.y, yard: c.yard }));
    d = {
      id: i, name: sd.trench ? 'THE SEAM' : `${sd.planet} SURFACE`, blurb: sd.trench ? "A CUT DOWN THE SPINDLE'S HULL, UNDER ITS WARD." : sd.cities.length ? `${sd.cities.length} CITIES UNDER ${sd.planet}'S SKY.` : 'NO ONE LIVES HERE.',
      threat: sd.cities.length ? Math.max(0, par.threat - 1) : par.threat, unlockBeat: 0, sun: par.sun, sky: par.sky, planets: [], stations,
      regions: [], fields: sd.spires.map((s) => ({ ...s, big: 0.4 })), gate: { x: -20000, y: -20000, yaw: 0, links: [] },
      traffic: [...new Set([...sd.cities.map((c) => c.race), ...par.traffic])], pirates: par.pirates, seed: sd.seed, strays: 0,
    };
    pseudo.set(i, d);
  }
  return d;
}

/** A display name for any sector index ('?' for none). */
export function sectorName(i: number): string {
  const sd = surfaceDefOf(i);
  if (sd) return sd.trench ? 'THE SEAM' : `${sd.planet} SURFACE`;
  return SECTORS[i]?.name ?? '?';
}

// ------------------------------------------------------------------------------------------------
// The terrain itself
// ------------------------------------------------------------------------------------------------

/**
 * Per-kind terrain: the share of the ground at or below each band's top (the last band takes the
 * rest), so an ocean world is mostly sea with island cities and a desert mostly mesa.
 */
const SHARE: Partial<Record<PlanetKind, number[]>> = {
  ocean: [0.56, 0.74, 0.9, 0.97], inhabited: [0.24, 0.46, 0.74, 0.92], desert: [0.04, 0.3, 0.72, 0.93],
  industrial: [0.06, 0.34, 0.68, 0.9], crystal: [0.05, 0.2, 0.5, 0.78],
};
const SHARE_DEFAULT = [0.08, 0.35, 0.7, 0.9];

/**
 * A surface's heightfield, baked once: a band index per cell (0..BANDS-1, with the PAVED bit set
 * round the cities) and a tone per cell that breaks up the tiling. Cities stand on flattened
 * ground at CITY_BAND, so their towers' feet meet it.
 */
export class Surface {
  static readonly PAVED = 0x80;
  readonly band: Uint8Array;
  readonly tone: Uint8Array;

  constructor(readonly def: SurfaceDef) {
    // The noise is worked at twice the cell (it is the slow part) and the band contours drawn at the
    // cell from it, bilinearly: smooth diagonal shores and cliff lines, not a staircase of big squares.
    const N = CELLS, C = N >> 1;
    this.band = new Uint8Array(N * N);
    this.tone = new Uint8Array(N * N);
    // (The Spindle's hull is metal, not ground: render/trench.ts draws it, and there is nothing to bake.)
    if (def.trench) return;
    const n1 = new Noise2D(def.seed), n2 = new Noise2D(def.seed + 1), n3 = new Noise2D(def.seed + 2);
    const hc = new Float32Array((C + 1) * (C + 1)), tc = new Float32Array((C + 1) * (C + 1));
    for (let v = 0; v <= C; v++)
      for (let u = 0; u <= C; u++) {
        const x = u * 0.006, y = v * 0.006;
        const wx = x + 0.6 * n2.fbm(x * 0.7, y * 0.7, 3), wy = y + 0.6 * n2.fbm(x * 0.7 + 5.2, y * 0.7 - 1.3, 3);
        hc[v * (C + 1) + u] = n1.fbm(wx, wy, 5) + n3.ridged(x * 1.6, y * 1.6, 3) * 0.25;
        tc[v * (C + 1) + u] = n3.fbm(u * 0.05, v * 0.05, 2);
      }
    const h = new Float32Array(N * N);
    for (let v = 0; v < N; v++)
      for (let u = 0; u < N; u++) {
        const fu = u / 2, fv = v / 2, u0 = Math.floor(fu), v0 = Math.floor(fv), au = fu - u0, av = fv - v0;
        const i00 = v0 * (C + 1) + u0, i01 = i00 + 1, i10 = i00 + C + 1, i11 = i10 + 1;
        const lerp2 = (a: Float32Array): number => (a[i00] * (1 - au) + a[i01] * au) * (1 - av) + (a[i10] * (1 - au) + a[i11] * au) * av;
        h[v * N + u] = lerp2(hc);
        this.tone[v * N + u] = Math.max(0, Math.min(255, Math.round(128 + lerp2(tc) * 220)));
      }
    // Band thresholds from the planet kind's shares (quantiles of this heightfield).
    const sorted = Float32Array.from(hc).sort();
    const cut = (SHARE[def.kind] ?? SHARE_DEFAULT).map((q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]);
    const lo = cut[CITY_BAND - 1], hi = cut[CITY_BAND] ?? lo + 0.1, flat = (lo + hi) / 2;
    const town = def.cities.map((c) => ({ x: c.x / CELL, y: c.y / CELL }));
    for (let v = 0; v < N; v++)
      for (let u = 0; u < N; u++) {
        const i = v * N + u;
        let dmin = Infinity;
        for (const t of town) dmin = Math.min(dmin, Math.hypot(u - t.x, v - t.y));
        const city = dmin * CELL;
        // Flatten the ground round each city to its band, easing back into the hills.
        const k = smoothstep(560, 1200, city);
        const hh = flat + (h[i] - flat) * k;
        let b = 0;
        while (b < cut.length && hh > cut[b]) b++;
        this.band[i] = b | (city < 520 ? Surface.PAVED : 0);
      }
  }

  /** The band (0..BANDS-1) under a world point; outside the bounds the ground mirrors on to the horizon. */
  bandAt(x: number, y: number): number {
    return this.band[this.cellOf(x, y)] & 0x7f;
  }

  /** The ground's height (z) under a world point. */
  groundZ(x: number, y: number): number {
    return BAND_Z[this.bandAt(x, y)];
  }

  cellOf(x: number, y: number): number {
    const N = CELLS, P = N * 2;
    let u = Math.floor(x / CELL) % P, v = Math.floor(y / CELL) % P;
    if (u < 0) u += P;
    if (v < 0) v += P;
    if (u >= N) u = P - 1 - u;
    if (v >= N) v = P - 1 - v;
    return v * N + u;
  }
}

