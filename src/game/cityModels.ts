/**
 * The cities' building kits (docs/planet-plan.md, decision #7), drawn in code the way the crates and
 * the fallback stations are: a landing tower whose deck carries the pads (the station you dock at)
 * and a handful of buildings round it, tinted toward the owner race's colour, with lit windows and
 * beacons so a city reads as lights on the ground from high up.
 *
 * The ground stands at BAND_Z[CITY_BAND]; the tower's deck sits just under the flight plane, like a
 * station's, so the docking autopilot settles on its pads unchanged. Every building's roof stays
 * under the plane too: ships fly over a city, never into it.
 */
import { StackCanvas, StackModel, makeInstance, type StackInstance } from '../render/stack';
import { mulberry32 } from '../core/noise';
import { BAND_Z, CITY_BAND, type CityDef } from '../world/surface';
import { ST_MILITARY, ST_MINING, ST_REFINERY, ST_RESEARCH } from './economy';
import type { DockPointDef } from './stationParts';

/** World units per texel: the landing tower, and the buildings round it. */
export const TOWER_SCALE = 4, BUILD_SCALE = 6;
const GROUND = BAND_Z[CITY_BAND];
/** The tower's height in texels: its deck top lands 14 units under the flight plane. */
const TOWER_H = Math.round((-GROUND - 14) / TOWER_SCALE);
const DECK = 60, DECK_HALF = DECK / 2, PAD = 15;

/** Palette slots shared by every kit. */
const WALL = 0, TRIM = 1, DARK = 2, WINDOW = 3, BEACON = 4, PADMARK = 5, GLASS = 6, ROOF = 7, WARM = 8;
const EMISSIVE = [WINDOW, BEACON, PADMARK, WARM];

function palette(tint: number): number[] {
  const mixc = (c: number, a: number): number => {
    const tr = (tint >> 16) & 255, tg = (tint >> 8) & 255, tb = tint & 255;
    const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
    return (Math.round(r + (tr - r) * a) << 16) | (Math.round(g + (tg - g) * a) << 8) | Math.round(b + (tb - b) * a);
  };
  return [mixc(0xb4b8c0, 0.22), mixc(0xe8e8ee, 0.4), 0x40444e, 0xffd890, 0xff4a3a, 0x6ff3ff, 0x8ad8ff, mixc(0x7a808a, 0.15), 0xffb060];
}

const cache = new Map<string, StackModel>();
function kit(name: string, tint: number, build: () => StackCanvas): StackModel {
  const key = `${name}#${tint.toString(16)}`;
  let m = cache.get(key);
  if (!m) {
    m = new StackModel(key, build(), { colors: palette(tint), emissive: EMISSIVE });
    cache.set(key, m);
  }
  return m;
}

/** The landing tower: a column with a broad deck on top, four marked pads and red beacons at the corners. */
export function towerModel(tint: number): StackModel {
  return kit('city_tower', tint, () => {
    const S = DECK + 2, c = new StackCanvas(S, S, TOWER_H + 3);
    const m = S / 2;
    c.box(m - 7, m - 7, 0, m + 6, m + 6, TOWER_H - 6, WALL);
    // Lit floors up the column, and its struts out to the deck.
    for (let z = 6; z < TOWER_H - 8; z += 5)
      for (let k = -6; k <= 5; k += 2) { c.set(m + k, m - 8, z, WINDOW); c.set(m + k, m + 7, z, WINDOW); c.set(m - 8, m + k, z, WINDOW); c.set(m + 7, m + k, z, WINDOW); }
    c.cone(m, m, TOWER_H - 16, TOWER_H - 3, 7, DECK_HALF - 4, TRIM);
    c.box(1, 1, TOWER_H - 3, S - 2, S - 2, TOWER_H - 2, DARK);
    // The deck's top: pale paving in a grid, a striped hazard edge (it reads as a landing deck from above).
    for (let y = 1; y <= S - 2; y++)
      for (let x = 1; x <= S - 2; x++) {
        const edge = x <= 2 || y <= 2 || x >= S - 3 || y >= S - 3;
        c.set(x, y, TOWER_H - 1, edge ? (((x + y) >> 2) & 1 ? WARM : DARK) : (x - 1) % 10 === 0 || (y - 1) % 10 === 0 ? WALL : ROOF);
      }
    for (const [px, py] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const cx = m + px * PAD, cy = m + py * PAD;
      // A pad: a lit ring round a pale plate.
      for (let y = -6; y <= 6; y++)
        for (let x = -6; x <= 6; x++) {
          const d = Math.hypot(x, y);
          if (d <= 6.4) c.set(cx + x, cy + y, TOWER_H - 1, d > 5.2 ? PADMARK : TRIM);
        }
    }
    for (const [x, y] of [[1, 1], [S - 2, 1], [1, S - 2], [S - 2, S - 2]]) { c.set(x, y, TOWER_H, BEACON); c.set(x, y, TOWER_H + 1, BEACON); }
    c.box(m - 1, m - 1, TOWER_H, m, m, TOWER_H + 2, TRIM);
    return c;
  });
}

/** The tower's docking points (model-local texels, as the station sidecars give them): four pads, four berths alongside for capital ships. */
export function towerPoints(): DockPointDef[] {
  const pts: DockPointDef[] = [];
  const top = TOWER_H - 1;
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy], k) => {
    const a = Math.atan2(-sy, sx);
    pts.push({ name: `pad${k + 1}`, at: [sx * PAD, sy * PAD, top], cap: false, yaw: a, app: a + Math.PI });
  });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2, lx = Math.cos(a), ly = -Math.sin(a), r = DECK_HALF + 22;
    pts.push({ name: `berth${i + 1}`, at: [lx * r, ly * r, top - 2], cap: true, yaw: a - Math.PI / 2, app: a - Math.PI / 2 });
  }
  return pts;
}

/** A tower block: walls with rows of lit windows, a roof cap and a mast. */
function block(tint: number, w: number, h: number): StackModel {
  return kit(`city_block${w}x${h}`, tint, () => {
    const c = new StackCanvas(w + 2, w + 2, h + 6);
    c.box(1, 1, 0, w, w, h - 1, WALL);
    for (let z = 3; z < h - 2; z += 3)
      for (let k = 2; k < w; k += 2) {
        const lit = (k * 7 + z * 3) % 5 !== 0;
        const col = lit ? WINDOW : DARK;
        c.set(k, 0 + 1, z, col); c.set(k, w, z, col); c.set(1, k, z, col); c.set(w, k, z, col);
      }
    c.box(2, 2, h, w - 1, w - 1, h, ROOF);
    c.box(0, 0, h - 1, w + 1, w + 1, h - 1, TRIM);
    const m = (w + 2) >> 1;
    c.box(m, m, h + 1, m, m, h + 4, TRIM);
    c.set(m, m, h + 5, BEACON);
    return c;
  });
}

/** A long low hall (warehouses, barracks): ribbed roof, a band of warm light along its flanks. */
function hall(tint: number, l: number, w: number, h: number): StackModel {
  return kit(`city_hall${l}x${w}x${h}`, tint, () => {
    const c = new StackCanvas(w + 2, l + 2, h + 2);
    c.box(1, 1, 0, w, l, h - 1, WALL);
    for (let y = 2; y < l; y += 3) c.box(1, y, h, w, y, h, ROOF);
    for (let y = 2; y < l; y += 2) { c.set(0 + 1, y, 2, WARM); c.set(w, y, 2, WARM); }
    return c;
  });
}

/** A glass dome on a plinth (labs, gardens): a glowing ring round its foot. */
function dome(tint: number, r: number): StackModel {
  return kit(`city_dome${r}`, tint, () => {
    const S = r * 2 + 3, c = new StackCanvas(S, S, r + 4);
    const m = S / 2;
    c.cone(m, m, 0, 2, r + 1, r + 1, WALL);
    c.ellipsoid(m, m, 3, r, r, r, (x, y, z) => ((x + y + z) % 4 === 0 ? TRIM : GLASS));
    for (let a = 0; a < 32; a++) c.set(m + Math.cos(a / 32 * Math.PI * 2) * (r + 0.6), m + Math.sin(a / 32 * Math.PI * 2) * (r + 0.6), 2, WINDOW);
    return c;
  });
}

/** Refinery and foundry stacks: tanks round a chimney with a burning lip. */
function stacks(tint: number, h: number): StackModel {
  return kit(`city_stack${h}`, tint, () => {
    const c = new StackCanvas(20, 20, h + 2);
    c.cone(10, 10, 0, h - 1, 4, 3, DARK);
    c.cone(10, 10, h - 1, h, 3.4, 3.4, WARM);
    for (const [x, y] of [[4, 4], [16, 5], [5, 15]]) { c.cone(x, y, 0, 8, 3, 3, WALL); c.cone(x, y, 8, 9, 2, 2, ROOF); }
    for (let z = 4; z < h - 2; z += 6) c.cone(10, 10, z, z, 4.2, 4.2, TRIM);
    return c;
  });
}

/** A stepped spire (research and the capitals' landmarks), its tip lit. */
function spire(tint: number, h: number): StackModel {
  return kit(`city_spire${h}`, tint, () => {
    const c = new StackCanvas(18, 18, h + 2);
    const steps = 4;
    for (let s = 0; s < steps; s++) {
      const r = 8 - s * 1.8, z0 = Math.floor((s / steps) * h), z1 = Math.floor(((s + 1) / steps) * h) - 1;
      c.cone(9, 9, z0, z1, r, r - 0.8, s % 2 ? TRIM : WALL);
      c.cone(9, 9, z1, z1, r + 0.4, r + 0.4, WINDOW);
    }
    c.box(9, 9, h, 9, 9, h + 1, BEACON);
    return c;
  });
}

/**
 * The buildings round a city's tower: seeded from the city, in rings out from the landing tower,
 * the kind of city choosing its kits (stacks for refineries and mines, domes and spires for labs,
 * halls for garrisons, towers everywhere).
 */
export function cityScenery(city: CityDef, tint: number, seed: number, nextId: () => number): StackInstance[] {
  const rnd = mulberry32(seed);
  const out: StackInstance[] = [];
  const placed: { x: number; y: number; r: number }[] = [{ x: 0, y: 0, r: 190 }];
  const count = city.main ? 16 : 11 + Math.floor(rnd() * 3);
  const pick = (): StackModel => {
    const t = city.type, r = rnd();
    if ((t === ST_REFINERY || t === ST_MINING) && r < 0.4) return stacks(tint, 34 + Math.floor(rnd() * 3) * 10);
    if (t === ST_RESEARCH && r < 0.35) return r < 0.18 ? dome(tint, 9 + Math.floor(rnd() * 2) * 3) : spire(tint, 44 + Math.floor(rnd() * 2) * 12);
    if (t === ST_MILITARY && r < 0.4) return hall(tint, 26, 10, 8);
    if (r < 0.62) return block(tint, 10 + Math.floor(rnd() * 2) * 4, 28 + Math.floor(rnd() * 3) * 16);
    if (r < 0.78) return hall(tint, 18 + Math.floor(rnd() * 2) * 8, 10, 7);
    if (r < 0.9) return dome(tint, 9);
    return spire(tint, 50);
  };
  for (let k = 0, tries = 0; k < count && tries < 400; tries++) {
    const model = pick();
    const rad = model.radius * BUILD_SCALE * 0.75;
    const a = rnd() * Math.PI * 2, d = 200 + rnd() * (city.main ? 360 : 300);
    const x = Math.cos(a) * d, y = Math.sin(a) * d;
    if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + rad + 14)) continue;
    placed.push({ x, y, r: rad });
    const inst = makeInstance(model, nextId());
    inst.x = city.x + x; inst.y = city.y + y; inst.z = GROUND;
    inst.scale = BUILD_SCALE;
    inst.yaw = Math.floor(rnd() * 4) * (Math.PI / 2);
    out.push(inst);
    k++;
  }
  return out;
}
