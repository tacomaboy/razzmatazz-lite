/**
 * Boarding deck: a capital ship's interior laid out on a tile grid from its hull class
 * and a seed (keel spine, side corridors, rooms placed by position along the keel,
 * doors and locks, system machines, props, lockers and crew posts), and painted into
 * sprite-stack chunks with a race-specific floor and wall pattern.
 *
 * Grid: x = across the beam, y = along the keel (0 = stern, H-1 = bow). One tile is
 * TILE voxels = TILE world units; tile (tx, ty) covers world [6tx, 6tx+6) x [6ty, 6ty+6).
 */
import { StackCanvas, StackModel } from '../render/stack';
import { mulberry32 } from '../core/noise';
import { BAYER4, clamp } from '../core/math';
import { STYLES, mixRGB, scaleRGB } from './boardingArt';
import type { HiveInfo } from './hiveDeck';
import { placeChargePoints, type ChargeSpot } from './charge';

export const TILE = 6;
/** Chunk size in tiles (one floor, wall and prop model per chunk). */
export const CHUNK_T = 10;
const CHUNK_V = CHUNK_T * TILE;
/** Top of the floor slab (characters and props stand here). */
export const FLOOR_Z = 2;
/** Top of the wall caps. */
export const WALL_Z = 11;

export const T_VOID = 0, T_WALL = 1, T_FLOOR = 2, T_DOOR = 3;

/**
 * Thin walls. The deck is laid out and shared on the tile grid (rooms, doors, paths, the `sig`), but a
 * whole tile of wall reads as a thick block. So each wall tile is split into a 3 x 3 grid of ninths
 * (SUB = 2 voxels, a third of a tile) and only some are solid: a post in the middle and an arm toward
 * every neighbour that is wall, door or space, so partitions run as thin lines through the tile centres.
 * The open ninths belong to the floor beside them (the room reaches up to the partition). Tiles on the
 * hull (space anywhere around them), breaches and buried masses stay whole: the hull keeps its skin.
 * Everything here is worked out from the tiles alone, so host and guests get the same shape for free.
 */
export const SUB = TILE / 3;
/** All nine ninths solid. */
export const SUB_FULL = 0x1ff;

/** Bit for a ninth: sx, sy in 0..2 (x east, y north; 1, 1 is the centre). */
export const subBit = (sx: number, sy: number): number => 1 << (sy * 3 + sx);

/** The solid ninths of every tile (0 for floor and doors; a door's own leaves are handled where it opens and shuts). */
export function wallShape(d: Deck): Uint16Array {
  const { W, H, tile } = d;
  const out = new Uint16Array(W * H);
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= W || y >= H ? T_VOID : tile[y * W + x]);
  const breach = new Set(d.breaches);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (tile[i] !== T_WALL) continue;
      let hull = breach.has(i);
      for (let dy = -1; dy <= 1 && !hull; dy++) for (let dx = -1; dx <= 1; dx++) if (at(x + dx, y + dy) === T_VOID) hull = true;
      if (hull) {
        out[i] = SUB_FULL;
        continue;
      }
      let m = subBit(1, 1);
      for (let sy = 0; sy < 3; sy++)
        for (let sx = 0; sx < 3; sx++) {
          const dx = sx - 1, dy = sy - 1;
          if (dx === 0 && dy === 0) continue;
          if (dx === 0 || dy === 0) {
            // An arm toward anything that is not floor.
            if (at(x + dx, y + dy) !== T_FLOOR) m |= subBit(sx, sy);
            continue;
          }
          const a = at(x + dx, y), b = at(x, y + dy), c = at(x + dx, y + dy);
          // A wall only touching this one at a corner, floor either side: join the two with a solid corner,
          // or the two floors would meet through the gap the tiles never had.
          const solid = a === T_FLOOR || b === T_FLOOR ? c !== T_FLOOR && a === T_FLOOR && b === T_FLOOR : c !== T_FLOOR;
          if (solid) m |= subBit(sx, sy);
        }
      out[i] = m;
    }
  return out;
}

/** The floor tile an open ninth of a wall tile belongs to (-1 when it is solid or has none). */
export function subOwner(d: Deck, shape: Uint16Array, i: number, sx: number, sy: number): number {
  if (shape[i] & subBit(sx, sy)) return -1;
  const W = d.W, x = i % W, y = (i / W) | 0, dx = sx - 1, dy = sy - 1;
  const fl = (tx: number, ty: number): number => (tx < 0 || ty < 0 || tx >= W || ty >= d.H || d.tile[ty * W + tx] !== T_FLOOR ? -1 : ty * W + tx);
  if (dx === 0 || dy === 0) return fl(x + dx, y + dy);
  const a = fl(x + dx, y);
  if (a >= 0) return a;
  const b = fl(x, y + dy);
  return b >= 0 ? b : fl(x + dx, y + dy);
}

/** The tile a world position stands on for the deck's tile logic: the floor that owns an open ninth of a wall tile. */
export function cellOf(d: Deck, shape: Uint16Array, x: number, y: number): number {
  const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
  if (tx < 0 || ty < 0 || tx >= d.W || ty >= d.H) return -1;
  const i = ty * d.W + tx;
  if (d.tile[i] !== T_WALL || shape[i] === SUB_FULL) return i;
  const sx = clamp(Math.floor((x - tx * TILE) / SUB), 0, 2), sy = clamp(Math.floor((y - ty * TILE) / SUB), 0, 2);
  const o = subOwner(d, shape, i, sx, sy);
  return o >= 0 ? o : i;
}
/** Room kinds; the first five match the ShipSystem order engines, shields, weapons, reactor, bridge. */
export const K_ENGINES = 0, K_SHIELDS = 1, K_WEAPONS = 2, K_REACTOR = 3, K_BRIDGE = 4, K_AIRLOCK = 5, K_QUARTERS = 6, K_CARGO = 7, K_MESS = 8, K_ARMOURY = 9, K_CORRIDOR = 10;
/** Room accent colours (0 = use the race trim). */
export const ACCENT = [0xff8a3a, 0x5ac8ff, 0xff4a4a, 0xa8ff5a, 0xf2d36b, 0xffd23a, 0, 0, 0, 0xff9a50, 0];
/** Movement blockers on floor tiles. */
export const B_FREE = 0, B_PROP = 1, B_MACHINE = 2;
export const P_CRATE = 0, P_PILE = 1, P_BUNK = 2, P_TABLE = 3, P_CONSOLE = 4, P_RACK = 5, P_SCREEN = 6, P_CHAIR = 7, P_AMMO = 8, P_TANK = 9, P_TOPPLED = 10, P_RACE_A = 11, P_RACE_B = 12;

export interface Room {
  kind: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  cells: number[];
  /** Centroid in tile units. */
  cx: number;
  cy: number;
  doors: number[];
  /** Floor cells just inside each door (kept clear). */
  inner: number[];
  locked: boolean;
}

export interface DoorSpot {
  tx: number;
  ty: number;
  /** 0: leaves span x (passage along y); 1: leaves span y (passage along x). */
  axis: number;
  locked: boolean;
  a: number;
  b: number;
  /** Arrows in the hack sequence. */
  hack: number;
}

/** A footprint on the tile grid; yaw turns the model when the footprint is rotated. */
export interface Part {
  tx: number;
  ty: number;
  w: number;
  h: number;
  yaw: number;
}

export interface MachineSpot {
  sys: number;
  room: number;
  parts: Part[];
}

/** A baked prop; `side` is the wall it backs onto (0 S, 1 N, 2 W, 3 E) and `len` its length in tiles along the wall. */
export interface PropSpot {
  kind: number;
  tx: number;
  ty: number;
  side: number;
  len: number;
}

export interface LockerSpot {
  tx: number;
  ty: number;
  side: number;
  room: number;
}

export interface CrewSpot {
  tx: number;
  ty: number;
  /** 0 guard, 1 heavy, 2 officer. */
  type: number;
  room: number;
}

export interface Deck {
  W: number;
  H: number;
  /** Class index 0..5 (frigate..dreadnought). */
  ci: number;
  tile: Uint8Array;
  region: Int16Array;
  block: Uint8Array;
  /** Tiles whose contents stop bolts (crates, racks, lockers, machines). */
  cover: Uint8Array;
  doorAt: Int16Array;
  /** System index of the machine on a tile, or -1. */
  machAt: Int8Array;
  rooms: Room[];
  doors: DoorSpot[];
  /** Indexed by system 0..3 (engines, shields, weapons, reactor). */
  machines: MachineSpot[];
  props: PropSpot[];
  lockers: LockerSpot[];
  medkits: number[];
  crew: CrewSpot[];
  /** Room index per system 0..4. */
  systemRoom: number[];
  airlock: number;
  spine: number;
  hatch: number;
  /** -1 the hatch is in the port (west) hull, +1 starboard. */
  hatchDir: number;
  console: number;
  chair: number;
  /** Sealed cargo pods (wall-backed, like lockers). */
  pods: LockerSpot[];
  /** A dead ship found adrift. */
  derelict: boolean;
  /** A hive cave (hiveDeck.ts): its nests, clutches, seals and brood; absent on a ship. */
  hive?: HiveInfo;
  /** Derelicts: hull-wall tiles blown open to space (still not walkable). */
  breaches: number[];
  /** Derelicts: floor tiles with loose debris / scorch marks. */
  debris: number[];
  scorch: number[];
  /** Derelicts: wall tiles carrying an emergency lamp on their cap. */
  lamps: number[];
  /** Derelicts: floor tile of the quest item, or -1. */
  itemCell: number;
  /** Hull decks: per voxel (W*TILE across), 1 where the ship's own footprint covers the deck (the painted outline). */
  skin: Uint8Array | null;
  /** The deck follows the boarded ship's real hull (false: the generic tapered hull). */
  fromHull: boolean;
  /** Charging points (charge.ts): wall taps aboard, crystal nodes in a hive. */
  taps: ChargeSpot[];
}

/**
 * Per class, frigate .. dreadnought, and last the largest deck there is (DECK_MASSIVE: a titan or a
 * massive derelict, titans.ts): her keel and beam in tiles, and her rooms.
 */
const LEN = [34, 40, 50, 62, 74, 86, 100];
const BEAM = [17, 19, 21, 23, 27, 29, 33];
const ROOMS = [7, 8, 10, 12, 14, 16, 20];
/** Crew aboard a live ship by class (frigate .. dreadnought, then massive): capital ships carry a real complement. */
const CREW = [6, 8, 14, 18, 22, 28, 36];
const DX = [0, 0, -1, 1], DY = [-1, 1, 0, 0];
/** Hull decks: keel length in tiles, the widest deck allowed, and the narrowest core beam kept walkable. */
const HULL_LEN = [44, 52, 62, 74, 86, 98, 114];
const HULL_WMAX = [27, 31, 37, 43, 49, 55, 61];
const HULL_CORE = [15, 15, 17, 17, 19, 19, 21];
/** The class to ask generateDeck for to get the largest deck (a titan or a massive derelict, whatever her hull). */
export const DECK_MASSIVE = 10;

interface Piece {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** A ship's plan seen from above: solid voxels per (x, y) column (x across the beam, y from stern to bow). */
export interface Footprint {
  sx: number;
  sy: number;
  cols: Uint8Array;
}

/** The hull silhouette on the deck grid. */
interface HullShape {
  W: number;
  H: number;
  /** 1 where the tile lies inside the hull. */
  hull: Uint8Array;
  /** Per voxel (W*TILE across): 1 where the model's footprint covers it (the fine outline the painter follows). */
  skin: Uint8Array;
}

/** Rooms laid out on the grid; what furnishing needs to know about them. */
interface Layout {
  W: number;
  H: number;
  tile: Uint8Array;
  region: Int16Array;
  rooms: Room[];
  eng: number;
  brg: number;
  spine: number;
  airlock: number;
  /** Rooms off the corridors that become the system rooms and the rest (quarters, cargo...). */
  sideRooms: number[];
  /** Hull side of the hatch: 0 port, 1 starboard. */
  side: number;
  hatch: number;
  /** Keel extent in rows (systems are placed by their position along it). */
  kLo: number;
  kHi: number;
  /** Walkable area relative to the generic deck of the class (crew scales with it). */
  scale: number;
}

/**
 * Generate the deck for a hull class (4..9). Given the boarded ship's footprint, the deck takes the shape of
 * her hull; without one (or if no layout fits it) it falls back to the generic tapered hull. Tries successive
 * sub-seeds until every check passes. `party`: in a session, how many boarders her crew musters against (1..4;
 * see BoardingSetup.party).
 */
export function generateDeck(cls: number, seed: number, damage: number, down: boolean[], derelict = false, footprint: Footprint | null = null, party = 1): Deck {
  const ci = clamp(Math.round(cls), 4, DECK_MASSIVE) - 4;
  const shape = footprint ? heldShape(footprint, ci) : null;
  if (shape)
    for (let a = 0; a < 40; a++) {
      const rnd = mulberry32((seed + Math.imul(a, 0x9e3779b1)) >>> 0);
      const lay = layoutHull(ci, rnd, shape);
      const d = lay && furnish(ci, rnd, lay, damage, down, derelict, shape.skin, party);
      if (d) return withTaps(d, seed);
    }
  for (let a = 0; a < 40; a++) {
    const rnd = mulberry32((seed + Math.imul(a, 0x9e3779b1)) >>> 0);
    const lay = layoutTaper(ci, rnd);
    const d = lay && furnish(ci, rnd, lay, damage, down, derelict, null, party);
    if (d) return withTaps(d, seed);
  }
  throw new Error('boarding: no valid deck layout');
}

/** A finished deck with its charging points (placed last, on their own random stream: the rest of the deck is laid out as it was). */
function withTaps(d: Deck, seed: number): Deck {
  d.taps = placeChargePoints(d, seed);
  return d;
}

/** Half-beam of the generic tapered hull at row y: full beam aft, tapering toward the bow, a chamfered stern. */
function taperHalf(ci: number, y: number): number {
  const H = LEN[ci], W = BEAM[ci];
  const t = (y + 0.5) / H;
  let h = W / 2;
  if (t > 0.58) h *= 1 - 0.58 * Math.pow((t - 0.58) / 0.42, 1.5);
  if (y === 0) h -= 1.2;
  return h;
}

/** Interior tiles of the generic tapered hull (the yardstick crew and room counts are scaled by). */
function taperArea(ci: number): number {
  const H = LEN[ci], W = BEAM[ci];
  const hull = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && Math.abs(x + 0.5 - W / 2) <= taperHalf(ci, y);
  let n = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let ok = hull(x, y);
      for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) if (!hull(x + dx, y + dy)) ok = false;
      if (ok) n++;
    }
  return n;
}

/** Morphological opening with a 3x3 square: keeps only cells some fully set 3x3 block covers. */
function open3(m: Uint8Array, W: number, H: number): Uint8Array {
  const er = new Uint8Array(W * H), out = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      let ok = 1;
      for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) if (!m[(y + dy) * W + x + dx]) { ok = 0; break; }
      er[y * W + x] = ok;
    }
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) if (er[y * W + x]) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) out[(y + dy) * W + x + dx] = 1;
  return out;
}

/** 4-connected components of the set cells of a mask (cell index lists). */
function components(m: Uint8Array, W: number, H: number): number[][] {
  const seen = new Uint8Array(W * H), out: number[][] = [];
  for (let s = 0; s < W * H; s++) {
    if (!m[s] || seen[s]) continue;
    const q = [s];
    seen[s] = 1;
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % W, y = (i / W) | 0;
      for (let k = 0; k < 4; k++) {
        const xx = x + DX[k], yy = y + DY[k];
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const n = yy * W + xx;
        if (m[n] && !seen[n]) { seen[n] = 1; q.push(n); }
      }
    }
    out.push(q);
  }
  return out;
}

/** The most floor a hull's deck may have, against the class's plain deck: a sickle or a fork round an open well, taken at full size, came out at up to twice it, and twice as long to board. */
const HULL_FLOOR_MAX = 1.4;

/** Tiles of the class's plain deck (walls and floor: every tile that is not void), the yardstick for HULL_FLOOR_MAX. */
function taperTiles(ci: number): number {
  const H = LEN[ci], W = BEAM[ci];
  let n = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.abs(x + 0.5 - W / 2) <= taperHalf(ci, y)) n++;
  return n;
}

/**
 * The hull's shape, scaled down evenly (her outline kept) until its deck is no more than HULL_FLOOR_MAX of
 * the plain deck. Measured on the shape as the deck gets it (gaps filled, the core thickened): every hull
 * tile is a deck tile. Only a function of the footprint, so host and guests build the same deck.
 */
function heldShape(fp: Footprint, ci: number): HullShape | null {
  const limit = taperTiles(ci) * HULL_FLOOR_MAX;
  let k = 1, shape = hullShape(fp, ci, k);
  for (let a = 0; shape && a < 6; a++) {
    let n = 0;
    for (let i = 0; i < shape.hull.length; i++) n += shape.hull[i];
    if (n <= limit) break;
    // Area goes as the square of the scale; a little under, as rounding and the fixed core give some back.
    k *= Math.sqrt(limit / n) * 0.985;
    shape = hullShape(fp, ci, k);
  }
  return shape;
}

/**
 * Scale a ship's footprint onto the deck grid: the keel to the class's deck length, the main body toward the
 * class's beam (slim hulls are widened, broad ones squeezed, within limits), thin fins and struts dropped below
 * tile size (they stay in the voxel skin), gaps filled, and a minimum core beam kept so the deck stays playable.
 */
function hullShape(fp: Footprint, ci: number, k = 1): HullShape | null {
  const { sx, sy, cols } = fp;
  if (sx < 4 || sy < 8 || cols.length < sx * sy) return null;
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < sx && y < sy && cols[y * sx + x] > 0;
  let x0 = sx, x1 = -1, y0 = sy, y1 = -1;
  for (let y = 0; y < sy; y++)
    for (let x = 0; x < sx; x++)
      if (cols[y * sx + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 - x0 < 3 || y1 - y0 < 8) return null;
  const bw = x1 - x0 + 1, L = y1 - y0 + 1, mc = Math.round((x0 + x1) / 2);
  // The main body's beam: the solid run through the keel line, typical over the length.
  const widths: number[] = [];
  for (let y = y0; y <= y1; y++) {
    if (!solid(mc, y)) continue;
    let a = mc, b = mc;
    while (solid(a - 1, y)) a--;
    while (solid(b + 1, y)) b++;
    widths.push(b - a + 1);
  }
  widths.sort((p, q) => p - q);
  const body = widths.length ? widths[Math.floor(widths.length * 0.65)] : bw * 0.3;
  const ky0 = HULL_LEN[ci] / L;
  let kx = clamp(BEAM[ci] / Math.max(1, body), ky0 * 0.8, ky0 * 1.6);
  if (bw * kx > HULL_WMAX[ci]) kx = Math.max(HULL_WMAX[ci] / bw, ky0 * 0.6);
  // (k < 1: held down to its floor, heldShape. Both ways at once, so the outline keeps its proportions.)
  kx *= k;
  const ky = ky0 * k;
  const M = 3;
  let W = Math.round(bw * kx) + 2 * M;
  if (W % 2 === 0) W++;
  const H = Math.round(L * ky) + 2 * M, N = W * H;
  const ox = (W - bw * kx) / 2;
  const VW = W * TILE, VH = H * TILE;
  const skin = new Uint8Array(VW * VH);
  const colX = new Int32Array(VW);
  for (let vx = 0; vx < VW; vx++) colX[vx] = Math.floor(x0 + ((vx + 0.5) / TILE - ox) / kx);
  for (let vy = 0; vy < VH; vy++) {
    const my = Math.floor(y0 + ((vy + 0.5) / TILE - M) / ky);
    if (my < y0 || my > y1) continue;
    for (let vx = 0; vx < VW; vx++) if (solid(colX[vx], my)) skin[vy * VW + vx] = 1;
  }
  // Exactly symmetric about the keel.
  for (let vy = 0; vy < VH; vy++)
    for (let vx = 0; vx < VW >> 1; vx++) {
      const a = vy * VW + vx, b = vy * VW + VW - 1 - vx;
      if (skin[a] || skin[b]) skin[a] = skin[b] = 1;
    }
  const hull = new Uint8Array(N);
  for (let ty = 0; ty < H; ty++)
    for (let tx = 0; tx < W; tx++) {
      let n = 0;
      for (let ly = 0; ly < TILE; ly++) for (let lx = 0; lx < TILE; lx++) n += skin[(ty * TILE + ly) * VW + tx * TILE + lx];
      if (n >= 14) hull[ty * W + tx] = 1;
    }
  // Keep a playable core along the keel: thicken it where the hull is slimmer than that.
  const c = (W - 1) >> 1;
  let r0 = -1, r1 = -1, best = 0, hy0 = -1, hy1 = -1;
  for (let y = 0, run = 0; y < H; y++) {
    if (hull[y * W + c]) {
      run++;
      if (run > best) { best = run; r1 = y; r0 = y - run + 1; }
    } else run = 0;
    for (let x = 0; x < W; x++) if (hull[y * W + x]) { if (hy0 < 0) hy0 = y; hy1 = y; }
  }
  if (hy0 < 0) return null;
  // A hollow or short keel (twin hulls, a split bow): the core runs the whole length.
  if (best < Math.max((hy1 - hy0 + 1) * 0.5, 34)) { r0 = hy0; r1 = hy1; }
  const core = HULL_CORE[ci];
  const coreHalf = (y: number): number => {
    const t = (y - r0 + 0.5) / (r1 - r0 + 1);
    let h = core / 2;
    if (t > 0.6) h *= 1 - 0.62 * Math.pow(Math.min(1, (t - 0.6) / 0.4), 1.3);
    if (t < 0.03) h -= 1;
    return h;
  };
  for (let y = r0; y <= r1; y++) {
    const h = coreHalf(y);
    for (let x = 0; x < W; x++) if (Math.abs(x - c) <= h) hull[y * W + x] = 1;
    // The core's own smooth taper goes into the skin, so the painter trims it as finely as the real hull.
    for (let vy = y * TILE; vy < (y + 1) * TILE; vy++) {
      const hv = coreHalf((vy + 0.5) / TILE - 0.5) + 0.5;
      for (let vx = 0; vx < VW; vx++) if (Math.abs((vx + 0.5) / TILE - (c + 0.5)) <= hv) skin[vy * VW + vx] = 1;
    }
  }
  // Fill enclosed gaps (whatever the void outside cannot reach), then drop specks.
  const outside = new Uint8Array(N), q: number[] = [];
  for (let i = 0; i < N; i++) {
    const x = i % W, y = (i / W) | 0;
    if ((x === 0 || y === 0 || x === W - 1 || y === H - 1) && !hull[i]) { outside[i] = 1; q.push(i); }
  }
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % W, y = (i / W) | 0;
    for (let k = 0; k < 4; k++) {
      const xx = x + DX[k], yy = y + DY[k];
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const n = yy * W + xx;
      if (!hull[n] && !outside[n]) { outside[n] = 1; q.push(n); }
    }
  }
  for (let i = 0; i < N; i++) if (!outside[i]) hull[i] = 1;
  const main = (((r0 + r1) >> 1) * W) + c;
  for (const comp of components(hull, W, H)) if (comp.length < 8 && !comp.includes(main)) for (const i of comp) hull[i] = 0;
  return { W, H, hull, skin };
}

/**
 * Rooms inside a real hull outline: a keel spine from the engine room (stern) to the bridge (bow), cross
 * corridors out to the flanks, the airlock at the outer end of one of them, and everything else that is wide
 * enough to stand in carved into rooms (split until the room count is reached). Rooms no door could ever
 * reach are left as solid hull.
 */
function layoutHull(ci: number, rnd: () => number, shape: HullShape): Layout | null {
  const { W, H, hull } = shape, N = W * H;
  const at = (x: number, y: number) => y * W + x;
  const inner = new Uint8Array(N);
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      if (!hull[at(x, y)]) continue;
      let ok = 1;
      for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) if (!hull[at(x + dx, y + dy)]) { ok = 0; break; }
      inner[at(x, y)] = ok;
    }
  const walk = open3(inner, W, H);
  let area = 0;
  for (let i = 0; i < N; i++) area += walk[i];
  const region = new Int16Array(N).fill(-1);
  const rooms: Room[] = [];
  const newRoom = (kind: number): number => {
    rooms.push({ kind, x0: 1e9, y0: 1e9, x1: -1, y1: -1, cells: [], cx: 0, cy: 0, doors: [], inner: [], locked: false });
    return rooms.length - 1;
  };
  const c = (W - 1) >> 1, sx0 = c - 1, sx1 = c + 1;
  // The keel: the longest run of rows where the three middle columns are walkable.
  let k0 = 0, k1 = -1;
  for (let y = 0, run = 0; y < H; y++) {
    if (walk[at(sx0, y)] && walk[at(c, y)] && walk[at(sx1, y)]) {
      run++;
      if (run > k1 - k0 + 1) { k1 = y; k0 = y - run + 1; }
    } else run = 0;
  }
  const len = k1 - k0 + 1;
  if (len < 26) return null;
  const span = (y: number): number => {
    if (!walk[at(c, y)]) return 0;
    let a = c, b = c;
    while (a > 0 && walk[at(a - 1, y)]) a--;
    while (b < W - 1 && walk[at(b + 1, y)]) b++;
    return b - a + 1;
  };
  const eh = clamp(Math.round(len * 0.13), 5, 9), bh = clamp(Math.round(len * 0.13), 6, 10);
  let yBe = k1;
  while (yBe > k0 + len * 0.7 && span(yBe) < 7) yBe--;
  const yBs = yBe - bh + 1, yEe = k0 + eh - 1, yA = yEe + 2, yB = yBs - 2;
  if (yB - yA < 12) return null;
  /** Claim the walkable cells of a rectangle that connect to a seed cell. */
  const carveFrom = (x0: number, y0: number, x1: number, y1: number, sx: number, sy: number, r: number): number => {
    const s = at(sx, sy);
    if (!walk[s] || region[s] >= 0) return 0;
    const q = [s];
    region[s] = r;
    for (let h = 0; h < q.length; h++) {
      const i = q[h], x = i % W, y = (i / W) | 0;
      for (let k = 0; k < 4; k++) {
        const xx = x + DX[k], yy = y + DY[k];
        if (xx < x0 || xx > x1 || yy < y0 || yy > y1) continue;
        const n = at(xx, yy);
        if (walk[n] && region[n] < 0) { region[n] = r; q.push(n); }
      }
    }
    return q.length;
  };
  const eHalf = Math.max(6, Math.round(BEAM[ci] * 0.62)), bHalf = Math.max(5, Math.round(BEAM[ci] * 0.42));
  const eng = newRoom(K_ENGINES);
  if (carveFrom(c - eHalf, 0, c + eHalf, yEe, c, k0, eng) < 24) return null;
  const brg = newRoom(K_BRIDGE);
  if (carveFrom(c - bHalf, yBs, c + bHalf, yBe, c, yBe, brg) < 24) return null;
  const spine = newRoom(K_CORRIDOR);
  for (let y = yA; y <= yB; y++) for (let x = sx0; x <= sx1; x++) region[at(x, y)] = spine;

  // Cross corridors from the spine out to the flanks.
  /** Free walkable cells of the two rows yc, yc+1 running outward from the spine (pairs). */
  const corrCells = (yc: number, dir: number): number[] => {
    const cells: number[] = [];
    for (let x = dir < 0 ? sx0 - 1 : sx1 + 1; x > 0 && x < W - 1; x += dir) {
      const a = at(x, yc), b = at(x, yc + 1);
      if (!walk[a] || !walk[b] || region[a] >= 0 || region[b] >= 0) break;
      cells.push(a, b);
    }
    return cells.length >= 4 ? cells : [];
  };
  const cross: { y: number; dir: number; room: number }[] = [];
  const spineLen = yB - yA + 1;
  const nc = Math.max(1, Math.round(spineLen / 15));
  for (let k = 0; k < nc; k++) {
    const yc = yA + Math.round(((k + 1) * spineLen) / (nc + 1)) - 1;
    if (yc - yA < 4 || yB - yc - 1 < 4) continue;
    for (const dir of [-1, 1]) {
      const cells = corrCells(yc, dir);
      if (!cells.length) continue;
      const r = newRoom(K_CORRIDOR);
      for (const i of cells) region[i] = r;
      cross.push({ y: yc, dir, room: r });
    }
  }

  // The airlock: at the outer end of a corridor out to the flank, a hatch in the hull plating beyond it.
  const airlock = newRoom(K_AIRLOCK);
  let hatch = -1, side = 0;
  /** Try the airlock at the outer end of rows yc, yc+1 on one flank: along the cross corridor there, or a new one. */
  const site = (yc: number, dir: number): boolean => {
    const first = dir < 0 ? sx0 - 1 : sx1 + 1;
    const r0 = region[at(first, yc)];
    const corr = r0 >= 0 && r0 !== spine && rooms[r0].kind === K_CORRIDOR && region[at(first, yc + 1)] === r0 ? r0 : -1;
    const own = (i: number) => region[i] < 0 || (corr >= 0 && region[i] === corr);
    let xo = dir < 0 ? sx0 : sx1;
    for (let x = first; x > 0 && x < W - 1; x += dir) {
      const a = at(x, yc), b = at(x, yc + 1);
      if (!walk[a] || !walk[b] || !own(a) || !own(b)) break;
      // A new corridor may not run along another room's floor.
      if (corr < 0 && (region[at(x, yc - 1)] >= 0 || region[at(x, yc + 2)] >= 0)) break;
      xo = x;
    }
    if (Math.abs(xo - c) < (corr >= 0 ? 7 : 6)) return false;
    const cells: number[] = [];
    for (let k = 0; k < 4; k++)
      for (let y = yc - 1; y <= yc + 2; y++) {
        const i = at(xo - dir * k, y);
        if (!walk[i] || !own(i)) return false;
        cells.push(i);
      }
    // Nothing else may touch the airlock without a wall between.
    for (const i of cells) {
      const x = i % W, y = (i / W) | 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const n = region[at(x + dx, y + dy)];
          if (n >= 0 && n !== corr) return false;
        }
    }
    // The hatch: hull plating straight out from the corridor, open space beyond it.
    let h = -1;
    for (const y of [yc + 1, yc]) {
      const hx = xo + dir, bx = xo + 2 * dir;
      if (hx < 0 || hx >= W || !hull[at(hx, y)] || walk[at(hx, y)]) continue;
      if (bx >= 0 && bx < W && hull[at(bx, y)]) continue;
      if (!hull[at(hx, y - 1)] || !hull[at(hx, y + 1)]) continue;
      h = at(hx, y);
      break;
    }
    if (h < 0) return false;
    const wallX = xo - dir * 4;
    if (corr < 0 && wallX !== first) {
      const r = newRoom(K_CORRIDOR);
      for (let x = first; x !== wallX; x += dir) region[at(x, yc)] = region[at(x, yc + 1)] = r;
    }
    for (const i of cells) region[i] = airlock;
    region[at(wallX, yc)] = region[at(wallX, yc + 1)] = -1;
    hatch = h;
    side = dir < 0 ? 0 : 1;
    return true;
  };
  const yMid = k0 + len * 0.45;
  const pref = rnd() < 0.5 ? -1 : 1;
  const byMid = (a: number, b: number) => Math.abs(a - yMid) - Math.abs(b - yMid);
  const tries: number[] = cross.map((cr) => cr.y).sort(byMid);
  const rows: number[] = [];
  for (let y = yA + 1; y <= yB - 2; y++) rows.push(y);
  rows.sort(byMid);
  for (const yc of [...tries, ...rows]) {
    for (const dir of [pref, -pref]) if (site(yc, dir)) break;
    if (hatch >= 0) break;
  }
  if (hatch < 0) return null;

  // Everything else wide enough to stand in becomes rooms: a wall's width clear of what is already carved.
  const free = new Uint8Array(N);
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const i = at(x, y);
      if (!walk[i] || region[i] >= 0) continue;
      let ok = 1;
      for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) if (region[at(x + dx, y + dy)] >= 0) { ok = 0; break; }
      free[i] = ok;
    }
  const pieces = components(open3(free, W, H), W, H).filter((p) => p.length >= 10);
  const target = Math.round((ROOMS[ci] - 3) * clamp(area / taperArea(ci), 1, 1.9));
  const stuck = new Set<number[]>();
  const mask = new Uint8Array(N);
  while (pieces.length < target) {
    let bi = -1;
    pieces.forEach((p, i) => {
      if (stuck.has(p) || p.length < 24 || (bi >= 0 && p.length <= pieces[bi].length)) return;
      bi = i;
    });
    if (bi < 0) break;
    const p = pieces[bi];
    let px0 = W, px1 = 0, py0 = H, py1 = 0;
    for (const i of p) {
      const x = i % W, y = (i / W) | 0;
      px0 = Math.min(px0, x); px1 = Math.max(px1, x); py0 = Math.min(py0, y); py1 = Math.max(py1, y);
    }
    const w = px1 - px0 + 1, h = py1 - py0 + 1;
    if (w < 9 && h < 9) { stuck.add(p); continue; }
    const alongY = h >= 9 && (w < 9 || h >= w * 0.9);
    const s = alongY ? py0 + 4 + Math.floor(rnd() * (h - 8)) : px0 + 4 + Math.floor(rnd() * (w - 8));
    mask.fill(0);
    for (const i of p) if ((alongY ? (i / W) | 0 : i % W) !== s) mask[i] = 1;
    const parts = components(open3(mask, W, H), W, H).filter((q) => q.length >= 10);
    if (parts.length < 2) { stuck.add(p); continue; }
    pieces.splice(bi, 1, ...parts);
  }
  const base = rooms.length;
  pieces.forEach((p) => {
    const r = newRoom(K_QUARTERS);
    for (const i of p) region[i] = r;
  });

  // Keep only rooms a door could ever join to the spine (a straight wall between two floors, or open floor).
  const link: number[][] = rooms.map(() => []);
  const wallAt = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && region[at(x, y)] < 0;
  const reg = (x: number, y: number) => (x >= 0 && y >= 0 && x < W && y < H ? region[at(x, y)] : -1);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const r = region[at(x, y)];
      if (r >= 0) {
        for (const [a, b] of [[reg(x + 1, y), r], [reg(x, y + 1), r]]) if (a >= 0 && a !== b) { link[a].push(b); link[b].push(a); }
        continue;
      }
      if (!hull[at(x, y)]) continue;
      const pairs: [number, number, boolean][] = [[reg(x - 1, y), reg(x + 1, y), wallAt(x, y - 1) && wallAt(x, y + 1)], [reg(x, y - 1), reg(x, y + 1), wallAt(x - 1, y) && wallAt(x + 1, y)]];
      for (const [a, b, straight] of pairs) if (a >= 0 && b >= 0 && a !== b && straight) { link[a].push(b); link[b].push(a); }
    }
  const reach = new Uint8Array(rooms.length), rq = [spine];
  reach[spine] = 1;
  for (let h = 0; h < rq.length; h++) for (const n of link[rq[h]]) if (!reach[n]) { reach[n] = 1; rq.push(n); }
  if (!reach[eng] || !reach[brg] || !reach[airlock]) return null;
  const kept = pieces.filter((_, k) => reach[base + k]);
  for (let k = 0; k < pieces.length; k++) for (const i of pieces[k]) region[i] = -1;
  rooms.length = base;
  const sideRooms: number[] = [];
  for (const p of kept) {
    const r = newRoom(K_QUARTERS);
    for (const i of p) region[i] = r;
    sideRooms.push(r);
  }
  if (sideRooms.length < 3) return null;
  const tile = new Uint8Array(N);
  for (let i = 0; i < N; i++) tile[i] = region[i] >= 0 ? T_FLOOR : hull[i] ? T_WALL : T_VOID;
  return { W, H, tile, region, rooms, eng, brg, spine, airlock, sideRooms, side, hatch, kLo: k0, kHi: yBe, scale: area / taperArea(ci) };
}

/** The generic deck: a tapered hull of the class's length and beam, a keel spine, side corridors on the bigger hulls. */
function layoutTaper(ci: number, rnd: () => number): Layout | null {
  const H = LEN[ci], W = BEAM[ci], N = W * H;
  const tile = new Uint8Array(N);
  const region = new Int16Array(N).fill(-1);
  const hull = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && Math.abs(x + 0.5 - W / 2) <= taperHalf(ci, y);
  const interior = new Uint8Array(N);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!hull(x, y)) continue;
      tile[y * W + x] = T_WALL;
      let ok = 1;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!hull(x + dx, y + dy)) ok = 0;
      interior[y * W + x] = ok;
    }

  const rooms: Room[] = [];
  const newRoom = (kind: number): number => {
    rooms.push({ kind, x0: 1e9, y0: 1e9, x1: -1, y1: -1, cells: [], cx: 0, cy: 0, doors: [], inner: [], locked: false });
    return rooms.length - 1;
  };
  const rowCount = (x0: number, x1: number, y: number): number => {
    let n = 0;
    if (y < 0 || y >= H) return 0;
    for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) if (interior[y * W + x] && tile[y * W + x] === T_WALL) n++;
    return n;
  };
  const carve = (x0: number, y0: number, x1: number, y1: number, r: number): void => {
    for (let y = y0; y <= y1; y++) {
      if (rowCount(x0, x1, y) < 2) continue;
      for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) {
        const i = y * W + x;
        if (interior[i] && tile[i] === T_WALL) {
          tile[i] = T_FLOOR;
          region[i] = r;
        }
      }
    }
  };
  const clipArea = (p: Piece): number => {
    let n = 0;
    for (let y = p.y0; y <= p.y1; y++) {
      const c = rowCount(p.x0, p.x1, y);
      if (c >= 2) n += c;
    }
    return n;
  };

  // Stern engine room, bow bridge, and the spine between them.
  const eh = clamp(Math.round(H * 0.15), 5, 9);
  const bh = clamp(Math.round(H * 0.15), 6, 10);
  const yA = eh + 2, yB = H - 3 - bh;
  const sx0 = Math.floor((W - 3) / 2), sx1 = sx0 + 2;
  const eng = newRoom(K_ENGINES);
  carve(0, 1, W - 1, eh, eng);
  const brg = newRoom(K_BRIDGE);
  carve(0, H - 1 - bh, W - 1, H - 2, brg);
  const spine = newRoom(K_CORRIDOR);
  carve(sx0, yA, sx1, yB, spine);

  // Side corridors branching off the spine on the bigger hulls.
  const cross: number[] = [];
  if (ci >= 3) {
    const nc = ci >= 4 ? 3 : 2, len = yB - yA + 1;
    for (let k = 0; k < nc; k++) {
      const yc = yA + Math.round(((k + 1) * len) / (nc + 1)) - 1;
      if ((yc + 1.5) / H > 0.78) continue;
      carve(1, yc, sx0 - 1, yc + 1, newRoom(K_CORRIDOR));
      carve(sx1 + 1, yc, W - 2, yc + 1, newRoom(K_CORRIDOR));
      cross.push(yc);
    }
  }

  // Blocks either side of the spine, between the side corridors.
  const pieces: (Piece & { side: number })[] = [];
  let s0 = yA;
  const segs: number[][] = [];
  for (const yc of cross) {
    segs.push([s0, yc - 2]);
    s0 = yc + 3;
  }
  segs.push([s0, yB]);
  for (const [y0, y1] of segs) {
    if (y1 - y0 < 2) continue;
    pieces.push({ x0: 1, x1: sx0 - 2, y0, y1, side: 0 });
    pieces.push({ x0: sx1 + 2, x1: W - 2, y0, y1, side: 1 });
  }

  // The airlock: a small room on one flank amidships, opening onto a corridor.
  const side = rnd() < 0.5 ? 0 : 1;
  const yMid = Math.round(H * 0.45);
  let src = -1;
  if (cross.length) {
    let best = cross[0];
    for (const yc of cross) if (Math.abs(yc - yMid) < Math.abs(best - yMid)) best = yc;
    src = pieces.findIndex((p) => p.side === side && p.y0 === best + 3);
  } else {
    let bd = 1e9;
    pieces.forEach((p, i) => {
      if (p.side !== side) return;
      const d = yMid < p.y0 ? p.y0 - yMid : yMid > p.y1 ? yMid - p.y1 : 0;
      if (d < bd) { bd = d; src = i; }
    });
  }
  if (src < 0) return null;
  const sp = pieces.splice(src, 1)[0];
  let ay0 = cross.length ? sp.y0 : clamp(yMid - 2, sp.y0, sp.y1 - 3), ay1 = Math.min(sp.y1, ay0 + 3);
  if (ay0 - sp.y0 < 4) ay0 = sp.y0;
  if (sp.y1 - ay1 - 1 < 3) ay1 = sp.y1;
  let ax0 = sp.x0, ax1 = sp.x1;
  if (side === 0 && sp.x1 - (sp.x0 + 4) - 1 >= 3) ax1 = sp.x0 + 4;
  if (side === 1 && sp.x1 - 4 - sp.x0 - 1 >= 3) ax0 = sp.x1 - 4;
  if (ay0 > sp.y0) pieces.push({ x0: sp.x0, x1: sp.x1, y0: sp.y0, y1: ay0 - 2, side });
  if (ay1 < sp.y1) pieces.push({ x0: sp.x0, x1: sp.x1, y0: ay1 + 2, y1: sp.y1, side });
  if (ax1 < sp.x1) pieces.push({ x0: ax1 + 2, x1: sp.x1, y0: ay0, y1: ay1, side });
  if (ax0 > sp.x0) pieces.push({ x0: sp.x0, x1: ax0 - 2, y0: ay0, y1: ay1, side });

  // Split the biggest blocks until the room count is reached.
  for (let i = pieces.length - 1; i >= 0; i--) if (clipArea(pieces[i]) < 10) pieces.splice(i, 1);
  const target = ROOMS[ci] - 3;
  while (pieces.length < target) {
    let bi = -1, ba = 0;
    pieces.forEach((p, i) => {
      const w = p.x1 - p.x0 + 1, h = p.y1 - p.y0 + 1;
      if (w < 9 && h < 9) return;
      const a = clipArea(p);
      if (a > ba) { ba = a; bi = i; }
    });
    if (bi < 0) break;
    const p = pieces[bi];
    const w = p.x1 - p.x0 + 1, h = p.y1 - p.y0 + 1;
    const alongY = h >= 9 && (w < 9 || h >= w * 0.9);
    const a = { ...p }, b = { ...p };
    if (alongY) {
      const s = p.y0 + 4 + Math.floor(rnd() * (h - 8));
      a.y1 = s - 1;
      b.y0 = s + 1;
    } else {
      const s = p.x0 + 4 + Math.floor(rnd() * (w - 8));
      a.x1 = s - 1;
      b.x0 = s + 1;
    }
    pieces.splice(bi, 1);
    for (const q of [a, b]) if (clipArea(q) >= 10) pieces.push(q);
  }
  if (pieces.length < 3) return null;

  const airlock = newRoom(K_AIRLOCK);
  carve(ax0, ay0, ax1, ay1, airlock);
  const sideRooms: number[] = [];
  for (const p of pieces) {
    const r = newRoom(K_QUARTERS);
    carve(p.x0, p.y0, p.x1, p.y1, r);
    sideRooms.push(r);
  }

  // The hatch: a hull-wall tile on the airlock's outer side.
  let ay = 1e9, by = -1, axMin = 1e9, axMax = -1;
  for (let i = 0; i < N; i++) {
    if (region[i] !== airlock) continue;
    const x = i % W, y = (i / W) | 0;
    ay = Math.min(ay, y); by = Math.max(by, y); axMin = Math.min(axMin, x); axMax = Math.max(axMax, x);
  }
  if (by < 0) return null;
  const hy = Math.round((ay + by) / 2);
  let hatch = -1;
  const hatchDir = side === 0 ? -1 : 1;
  for (let dy = 0; dy < 4 && hatch < 0; dy++)
    for (const yy of [hy + dy, hy - dy]) {
      if (hatch >= 0 || yy < 0 || yy >= H) continue;
      let x = side === 0 ? axMin : axMax;
      if (region[yy * W + x] !== airlock) continue;
      x += hatchDir;
      if (tile[yy * W + x] === T_WALL) hatch = yy * W + x;
    }
  if (hatch < 0) return null;
  return { W, H, tile, region, rooms, eng, brg, spine, airlock, sideRooms, side, hatch, kLo: 0, kHi: H, scale: 1 };
}

/** Everything after the rooms: system rooms, doors and locks, machines, props, lockers, crew, derelict dressing. */
function furnish(ci: number, rnd: () => number, lay: Layout, damage: number, down: boolean[], derelict: boolean, skin: Uint8Array | null, party = 1): Deck | null {
  const { W, H, tile, region, rooms, eng, brg, spine, airlock, sideRooms, side, hatch, kLo, kHi } = lay;
  const N = W * H;
  // Room statistics.
  for (let i = 0; i < N; i++) {
    const r = region[i];
    if (r < 0) continue;
    const rm = rooms[r], x = i % W, y = (i / W) | 0;
    rm.cells.push(i);
    rm.x0 = Math.min(rm.x0, x);
    rm.x1 = Math.max(rm.x1, x);
    rm.y0 = Math.min(rm.y0, y);
    rm.y1 = Math.max(rm.y1, y);
    rm.cx += x + 0.5;
    rm.cy += y + 0.5;
  }
  for (const rm of rooms) {
    if (!rm.cells.length) return null;
    rm.cx /= rm.cells.length;
    rm.cy /= rm.cells.length;
  }
  if (rooms[airlock].cells.length < 8) return null;

  // System rooms by position along the keel (and close to it on a broad hull).
  const along = (f: number) => kLo + (kHi - kLo) * f;
  const dims = (r: number) => Math.min(rooms[r].x1 - rooms[r].x0 + 1, rooms[r].y1 - rooms[r].y0 + 1);
  const off = (r: number) => Math.max(0, Math.abs(rooms[r].cx - W / 2) - 9) * 0.8;
  const take = (score: (r: number) => number): number => {
    let bi = -1, bs = -1e9;
    for (const r of sideRooms) {
      if (rooms[r].kind !== K_QUARTERS) continue;
      const s = score(r);
      if (s > bs) { bs = s; bi = r; }
    }
    return bi;
  };
  const reactor = take((r) => (dims(r) >= 5 ? 60 : dims(r) * 8) - Math.abs(rooms[r].cy - along(0.36)) * 1.2 - off(r));
  rooms[reactor].kind = K_REACTOR;
  const shields = take((r) => (dims(r) >= 4 ? 40 : 0) - Math.abs(rooms[r].cy - along(0.5)) * 1.2 - off(r));
  rooms[shields].kind = K_SHIELDS;
  const sideOf = (r: number) => (rooms[r].cx < W / 2 ? 0 : 1);
  const weapons = take((r) => (dims(r) >= 4 ? 40 : 0) - Math.abs(rooms[r].cy - along(0.6)) * 1.2 + (sideOf(r) !== sideOf(shields) ? 6 : 0) - off(r));
  rooms[weapons].kind = K_WEAPONS;
  const fillers = sideRooms.filter((r) => rooms[r].kind === K_QUARTERS);
  for (let i = fillers.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [fillers[i], fillers[j]] = [fillers[j], fillers[i]];
  }
  const cycle = [K_QUARTERS, K_CARGO, K_MESS];
  fillers.forEach((r, i) => (rooms[r].kind = i === 0 ? K_ARMOURY : cycle[(i - 1) % 3]));

  // Doors: every room opens onto a corridor where it can, otherwise onto a reachable neighbour.
  const doors: DoorSpot[] = [];
  const doorAt = new Int16Array(N).fill(-1);
  const isCorr = (q: number) => rooms[q].kind === K_CORRIDOR;
  const candidates = (r: number, accept: (q: number) => boolean) => {
    const out: { i: number; axis: number; q: number; d: number }[] = [];
    for (const c of rooms[r].cells) {
      const x = c % W, y = (c / W) | 0;
      for (let k = 0; k < 4; k++) {
        const wx = x + DX[k], wy = y + DY[k], bx = x + 2 * DX[k], by = y + 2 * DY[k];
        if (bx < 0 || by < 0 || bx >= W || by >= H) continue;
        const w = wy * W + wx, b = by * W + bx;
        if (tile[w] !== T_WALL || tile[b] !== T_FLOOR || region[b] === r || region[b] < 0) continue;
        // Straight 1-tile wall: the wall continues on both sides of the doorway.
        const px = DY[k] !== 0 ? 1 : 0, py = 1 - px;
        if (tile[w + px + py * W] !== T_WALL || tile[w - px - py * W] !== T_WALL) continue;
        if (doorAt[w + px + py * W] >= 0 || doorAt[w - px - py * W] >= 0 || doorAt[w] >= 0 || w === hatch) continue;
        if (!accept(region[b])) continue;
        out.push({ i: w, axis: DY[k] !== 0 ? 0 : 1, q: region[b], d: Math.hypot(wx + 0.5 - rooms[r].cx, wy + 0.5 - rooms[r].cy) });
      }
    }
    out.sort((a, b) => a.d - b.d);
    return out;
  };
  const addDoor = (r: number, c: { i: number; axis: number; q: number }) => {
    const idx = doors.length;
    doors.push({ tx: c.i % W, ty: (c.i / W) | 0, axis: c.axis, locked: false, a: r, b: c.q, hack: 5 });
    doorAt[c.i] = idx;
    tile[c.i] = T_DOOR;
    rooms[r].doors.push(idx);
    rooms[c.q].doors.push(idx);
  };
  for (let r = 0; r < rooms.length; r++) {
    if (isCorr(r)) continue;
    const c = candidates(r, isCorr);
    if (c.length) addDoor(r, c[0]);
  }
  const passAll = () => true;
  for (let guard = 0; ; guard++) {
    if (guard > rooms.length + 40) return null;
    const reach = flood(tile, region, W, H, rooms[spine].cells[0], doorAt, passAll);
    const seen = new Uint8Array(rooms.length);
    for (let i = 0; i < N; i++) if (reach[i] && region[i] >= 0) seen[region[i]] = 1;
    let added = false, lost = false;
    for (let r = 0; r < rooms.length && !added; r++) {
      if (seen[r]) continue;
      lost = true;
      const c = candidates(r, (q) => seen[q] === 1);
      if (c.length) { addDoor(r, c[0]); added = true; }
    }
    if (!lost) break;
    if (!added) return null;
  }

  // Locks.
  const pLock = 0.25 + 0.08 * ci;
  for (const rm of rooms) {
    const k = rm.kind;
    rm.locked = k === K_REACTOR || k === K_BRIDGE || ((k === K_ENGINES || k === K_SHIELDS || k === K_WEAPONS || k === K_ARMOURY) && rnd() < pLock);
    if (k <= K_BRIDGE && down[k]) rm.locked = false;
  }
  for (const d of doors) {
    const ka = rooms[d.a].kind, kb = rooms[d.b].kind;
    d.locked = ka !== K_AIRLOCK && kb !== K_AIRLOCK && (derelict ? kb === K_BRIDGE || ka === K_BRIDGE || rnd() < 0.15 : rooms[d.a].locked || rooms[d.b].locked);
    const big = ka === K_REACTOR || kb === K_REACTOR || ka === K_BRIDGE || kb === K_BRIDGE;
    d.hack = big ? 7 + (ci >= 3 ? 1 : 0) : clamp(5 + (rnd() < 0.3 + ci * 0.1 ? 1 : 0) + (ci >= 4 && rnd() < 0.5 ? 1 : 0), 5, 8);
  }
  // The airlock must reach the spine without a hack.
  const open = flood(tile, region, W, H, rooms[airlock].cells[0], doorAt, (d) => !doors[d].locked);
  if (!open[rooms[spine].cells[0]]) return null;
  for (const d of doors) {
    for (const r of [d.a, d.b]) {
      const di = d.ty * W + d.tx;
      for (let k = 0; k < 4; k++) {
        const n = di + DX[k] + DY[k] * W;
        if (region[n] === r && rooms[r].kind !== K_CORRIDOR) rooms[r].inner.push(n);
      }
    }
  }
  const hatchDir = side === 0 ? -1 : 1;

  // Machines, props, lockers.
  const block = new Uint8Array(N), cover = new Uint8Array(N);
  const machAt = new Int8Array(N).fill(-1);
  const nearDoor = (i: number): boolean => {
    const x = i % W, y = (i / W) | 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < W && yy < H && tile[yy * W + xx] === T_DOOR) return true;
      }
    return i === hatch + (side === 0 ? 1 : -1);
  };
  const free = (i: number, r: number) => tile[i] === T_FLOOR && region[i] === r && block[i] === B_FREE;
  const queue = new Int32Array(N), mark = new Uint8Array(N);
  /** All free floor of a room stays connected to its first door. */
  const roomOk = (r: number): boolean => {
    const rm = rooms[r];
    const start = rm.inner.find((i) => free(i, r)) ?? rm.cells.find((i) => free(i, r));
    if (start === undefined) return false;
    for (const c of rm.cells) mark[c] = 0;
    let qh = 0, qt = 0, n = 0;
    queue[qt++] = start;
    mark[start] = 1;
    while (qh < qt) {
      const c = queue[qh++];
      n++;
      const x = c % W, y = (c / W) | 0;
      for (let k = 0; k < 4; k++) {
        const xx = x + DX[k], yy = y + DY[k];
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const nb = yy * W + xx;
        if (!mark[nb] && free(nb, r)) {
          mark[nb] = 1;
          queue[qt++] = nb;
        }
      }
    }
    let total = 0;
    for (const c of rm.cells) if (free(c, r)) total++;
    for (const c of rm.cells) mark[c] = 0;
    return n === total && rm.inner.every((i) => free(i, r));
  };
  const reserved = new Uint8Array(N);
  // Things used with E (lockers, pods, the console) must keep a free tile beside them.
  const access: number[] = [];
  const accessOk = (): boolean => access.every((a) => DX.some((dx, k) => tile[a + dx + DY[k] * W] === T_FLOOR && block[a + dx + DY[k] * W] === B_FREE));
  const tryBlock = (r: number, x: number, y: number, w: number, h: number, kind: number, isCover: boolean): boolean => {
    const cells: number[] = [];
    for (let yy = y; yy < y + h; yy++)
      for (let xx = x; xx < x + w; xx++) {
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) return false;
        const i = yy * W + xx;
        if (!free(i, r) || nearDoor(i) || reserved[i]) return false;
        cells.push(i);
      }
    for (const i of cells) block[i] = kind;
    if (!roomOk(r) || !accessOk()) {
      for (const i of cells) block[i] = B_FREE;
      return false;
    }
    for (const i of cells) cover[i] = isCover ? 1 : 0;
    return true;
  };
  const OFFS = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [1, -1], [-1, 1], [-2, 0], [2, 0], [0, 2], [0, -2]];
  const centred = (r: number, w: number, h: number): Part | null => {
    const rm = rooms[r];
    const bx = Math.round(rm.cx - w / 2), by = Math.round(rm.cy - h / 2);
    for (const [ox, oy] of OFFS) if (tryBlock(r, bx + ox, by + oy, w, h, B_MACHINE, true)) return { tx: bx + ox, ty: by + oy, w, h, yaw: 0 };
    // An odd-shaped room: the nearest spot to its middle where the machine fits.
    const near = rm.cells.slice().sort((a, b) => Math.hypot((a % W) + 0.5 - rm.cx, ((a / W) | 0) + 0.5 - rm.cy) - Math.hypot((b % W) + 0.5 - rm.cx, ((b / W) | 0) + 0.5 - rm.cy));
    for (const c of near.slice(0, 48)) {
      const x = c % W, y = (c / W) | 0;
      if (tryBlock(r, x, y, w, h, B_MACHINE, true)) return { tx: x, ty: y, w, h, yaw: 0 };
    }
    return null;
  };
  const machines: MachineSpot[] = [];
  const systemRoom = [eng, shields, weapons, reactor, brg];
  // Engines: two or three thrust couplings against the stern bulkhead.
  {
    const parts: Part[] = [];
    const rm = rooms[eng], ew = rm.x1 - rm.x0 + 3;
    const n = ew >= 23 ? 3 : 2;
    for (let k = 0; k < n; k++) {
      const bx = rm.x0 - 1 + Math.round((ew * (k + 1)) / (n + 1)) - 1;
      // The stern bulkhead behind these columns.
      let base = H;
      for (const c of rm.cells) if (Math.abs((c % W) - bx - 0.5) <= 2.5) base = Math.min(base, (c / W) | 0);
      let placed = false;
      for (const oy of [base, base + 1])
        for (const ox of [0, -1, 1, -2, 2]) {
          if (placed) break;
          if (tryBlock(eng, bx + ox, oy, 2, 3, B_MACHINE, true)) {
            parts.push({ tx: bx + ox, ty: oy, w: 2, h: 3, yaw: 0 });
            placed = true;
          }
        }
    }
    if (!parts.length) return null;
    machines.push({ sys: K_ENGINES, room: eng, parts });
  }
  {
    const p = centred(shields, 2, 2);
    if (!p) return null;
    machines.push({ sys: K_SHIELDS, room: shields, parts: [p] });
  }
  {
    const rm = rooms[weapons];
    const w = rm.x1 - rm.x0 + 1, h = rm.y1 - rm.y0 + 1;
    let p: Part | null = null;
    if (w >= h && w >= 5) p = centred(weapons, 3, 2);
    else if (h > w && h >= 5) {
      p = centred(weapons, 2, 3);
      if (p) p.yaw = Math.PI / 2;
    }
    if (!p) p = centred(weapons, 2, 2);
    if (!p) return null;
    machines.push({ sys: K_WEAPONS, room: weapons, parts: [p] });
  }
  {
    const p = (dims(reactor) >= 5 ? centred(reactor, 3, 3) : null) ?? centred(reactor, 2, 2);
    if (!p) return null;
    machines.push({ sys: K_REACTOR, room: reactor, parts: [p] });
  }
  for (const m of machines) for (const p of m.parts) for (let y = p.ty; y < p.ty + p.h; y++) for (let x = p.tx; x < p.tx + p.w; x++) machAt[y * W + x] = m.sys;

  const props: PropSpot[] = [];
  const lockers: LockerSpot[] = [];
  // Bridge: command console with the chair behind it, main screen on the bow bulkhead.
  let consoleTile = -1, chairTile = -1;
  {
    const rm = rooms[brg];
    const cands = rm.cells.slice().sort((a, b) => {
      const da = Math.hypot((a % W) + 0.5 - rm.cx, ((a / W) | 0) + 0.5 - rm.cy - 0.6);
      const db = Math.hypot((b % W) + 0.5 - rm.cx, ((b / W) | 0) + 0.5 - rm.cy - 0.6);
      return da - db;
    });
    for (const c of cands) {
      const x = c % W, y = (c / W) | 0;
      if (tryBlock(brg, x, y - 1, 1, 2, B_MACHINE, false)) {
        consoleTile = c;
        access.push(c);
        chairTile = c - W;
        break;
      }
    }
    if (consoleTile < 0) return null;
    props.push({ kind: P_CHAIR, tx: chairTile % W, ty: (chairTile / W) | 0, side: 0, len: 1 });
    // Keep the deck around the command console open so it reads as the bridge's focal point.
    const cx0 = consoleTile % W, cy0 = (consoleTile / W) | 0;
    for (let dy = -2; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (cx0 + dx >= 0 && cx0 + dx < W && cy0 + dy >= 0 && cy0 + dy < H) reserved[(cy0 + dy) * W + cx0 + dx] = 1;
    const top = rm.cells.filter((c) => tile[c + W] === T_WALL || tile[c + W] === T_VOID).sort((a, b) => Math.abs((a % W) + 0.5 - rm.cx) - Math.abs((b % W) + 0.5 - rm.cx));
    let screens = 0;
    for (const c of top) {
      if (screens >= 3) break;
      if (tryBlock(brg, c % W, (c / W) | 0, 1, 1, B_PROP, false)) {
        props.push({ kind: P_SCREEN, tx: c % W, ty: (c / W) | 0, side: 1, len: 1 });
        screens++;
      }
    }
  }

  /** Wall-adjacent free cells of a room with the wall side, shuffled. */
  const wallCells = (r: number): { i: number; side: number }[] => {
    const out: { i: number; side: number }[] = [];
    for (const c of rooms[r].cells) {
      if (!free(c, r) || nearDoor(c)) continue;
      const x = c % W, y = (c / W) | 0;
      let nearMach = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (machAt[(y + dy) * W + x + dx] >= 0) nearMach = true;
      if (nearMach) continue;
      for (let k = 0; k < 4; k++) {
        const t = tile[(y + DY[k]) * W + x + DX[k]];
        if (t === T_WALL || t === T_VOID) {
          out.push({ i: c, side: k });
          break;
        }
      }
    }
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  const UX = [1, -1, 0, 0], UY = [0, 0, -1, 1];
  const placeWall = (r: number, kind: number, count: number, len = 1): void => {
    let n = 0;
    for (const c of wallCells(r)) {
      if (n >= count) break;
      const x = c.i % W, y = (c.i / W) | 0;
      if (len === 2) {
        const x2 = x + UX[c.side], y2 = y + UY[c.side];
        const j = y2 * W + x2;
        const t = tile[j + DX[c.side] + DY[c.side] * W];
        if (!(t === T_WALL || t === T_VOID)) continue;
        if (!tryBlock(r, Math.min(x, x2), Math.min(y, y2), Math.abs(x2 - x) + 1, Math.abs(y2 - y) + 1, B_PROP, false)) continue;
      } else if (!tryBlock(r, x, y, 1, 1, B_PROP, kind === P_CRATE || kind === P_TOPPLED || kind === P_RACK || kind === P_AMMO || kind === P_TANK || kind < 0)) continue;
      if (kind === -1) lockers.push({ tx: x, ty: y, side: c.side, room: r });
      else if (kind === -2) pods.push({ tx: x, ty: y, side: c.side, room: r });
      if (kind < 0) access.push(y * W + x);
      else props.push({ kind, tx: x, ty: y, side: c.side, len });
      n++;
    }
  };
  const placeInterior = (r: number, kind: number, count: number): void => {
    let n = 0;
    const cells = rooms[r].cells.slice();
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    for (const c of cells) {
      if (n >= count) break;
      const x = c % W, y = (c / W) | 0;
      const horiz = kind !== P_TABLE || rnd() < 0.5;
      const w = kind === P_TABLE ? (horiz ? 2 : 1) : kind === P_PILE ? 2 : 1;
      const h = kind === P_TABLE ? (horiz ? 1 : 2) : kind === P_PILE ? 2 : 1;
      // Interior props keep a free ring around them.
      let ok = true;
      for (let yy = y - 1; yy <= y + h && ok; yy++)
        for (let xx = x - 1; xx <= x + w && ok; xx++) {
          const i = yy * W + xx;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H || !free(i, r) || machAt[i] >= 0) ok = false;
        }
      if (!ok || !tryBlock(r, x, y, w, h, B_PROP, kind !== P_TABLE)) continue;
      props.push({ kind, tx: x, ty: y, side: kind === P_TABLE && !horiz ? 3 : 0, len: kind === P_TABLE ? 2 : 1 });
      n++;
    }
  };
  const medkits: number[] = [];
  const pods: LockerSpot[] = [];
  // Derelicts were left with about twice the lockers (their crews never came back for them).
  const L = (n: number) => (derelict ? n * 2 : n);
  for (let r = 0; r < rooms.length; r++) {
    const rm = rooms[r], a = rm.cells.length;
    switch (rm.kind) {
      case K_BRIDGE:
        placeWall(r, P_CONSOLE, 2 + (ci >> 1));
        break;
      case K_ENGINES:
        placeWall(r, P_TANK, 1 + (rnd() < 0.5 ? 1 : 0));
        placeWall(r, P_CONSOLE, 1);
        placeWall(r, P_CRATE, 1);
        break;
      case K_REACTOR:
        placeWall(r, P_CONSOLE, 2);
        placeWall(r, P_TANK, 1);
        break;
      case K_SHIELDS:
        placeWall(r, P_CONSOLE, 1 + (a > 30 ? 1 : 0));
        break;
      case K_WEAPONS:
        placeWall(r, P_AMMO, 2);
        placeWall(r, P_RACK, 1);
        break;
      case K_AIRLOCK:
        if (rnd() < 0.7) placeWall(r, -1, L(1));
        break;
      case K_QUARTERS:
        placeWall(r, P_BUNK, Math.min(4, 1 + Math.round(a / 14)), 2);
        placeWall(r, -1, L(1 + (a > 30 ? 1 : 0)));
        break;
      case K_CARGO:
        if (a > 30) placeInterior(r, P_PILE, 1);
        placeWall(r, P_CRATE, Math.min(7, Math.round(a / 6)));
        placeWall(r, -1, L(1));
        break;
      case K_MESS:
        placeInterior(r, P_TABLE, 1 + (a > 34 ? 1 : 0));
        placeWall(r, P_CONSOLE, 1);
        break;
      case K_ARMOURY:
        placeWall(r, P_RACK, 2 + (a > 30 ? 1 : 0));
        placeWall(r, -1, L(2));
        break;
    }
    // Every room carries the race's own furnishings.
    if (rm.kind !== K_CORRIDOR) {
      placeWall(r, P_RACE_A, a > 30 ? 2 : 1);
      if (rm.kind !== K_AIRLOCK) placeWall(r, P_RACE_B, 1);
    }
    // Cargo pods: a couple in a live ship's hold, a hold full of them on a derelict.
    if (rm.kind === K_CARGO) placeWall(r, -2, derelict ? 3 + Math.floor(rnd() * 3) : 1 + (rnd() < 0.5 ? 1 : 0));
    else if (derelict && rm.kind >= K_QUARTERS && rm.kind !== K_CORRIDOR && rnd() < 0.4) placeWall(r, -2, 1);
    if (derelict && rm.kind !== K_CORRIDOR && rm.kind !== K_AIRLOCK && rnd() < 0.55) placeWall(r, P_TOPPLED, 1);
    if (rm.kind >= K_QUARTERS && rm.kind !== K_CORRIDOR && rnd() < 0.55) {
      const c = rm.cells.find((i) => free(i, r) && !nearDoor(i) && rnd() < 0.3);
      if (c !== undefined) medkits.push(c);
    }
  }

  // Crew posts: officers and guards on the bridge, most of the rest in the system rooms.
  const crew: CrewSpot[] = [];
  const used = new Uint8Array(N);
  const spot = (r: number): number => {
    const cells = rooms[r].cells.filter((i) => free(i, r) && !nearDoor(i) && !used[i]);
    if (!cells.length) return -1;
    const c = cells[Math.floor(rnd() * cells.length)];
    used[c] = 1;
    return c;
  };
  // Derelicts: about 40% are silent; the rest hold scavengers clustered around the best loot.
  const scav = derelict ? (rnd() < 0.4 ? 0 : Math.round([2, 3, 4, 5, 6, 7, 9][ci] + rnd() * 1.4)) : 0;
  // Against a bigger party she musters more of her crew: about 60% more for each boarder past the first.
  const more = derelict ? 0 : clamp(Math.round(party), 1, 4) - 1;
  const total = derelict ? scav : Math.max(3, Math.round(CREW[ci] * clamp(Math.sqrt(lay.scale), 1, 1.4) * (1 - 0.3 * clamp(damage, 0, 1)) * (1 + 0.6 * more)));
  const addCrew = (r: number, type: number): boolean => {
    const c = spot(r);
    if (c < 0) return false;
    crew.push({ tx: c % W, ty: (c / W) | 0, type, room: r });
    return true;
  };
  if (!derelict) {
    const officers = [1, 1, 2, 2, 3, 3, 4][ci];
    for (let i = 0; i < officers; i++) addCrew(brg, 2);
    for (let i = 0; i < (ci >= 2 ? 2 : 1); i++) addCrew(brg, 0);
  }
  const weights = rooms.map((rm): number => {
    if (rm.kind === K_AIRLOCK || rm.kind === K_CORRIDOR) return 0;
    if (derelict) return rm.kind === K_CARGO || rm.kind === K_ARMOURY || rm.kind === K_BRIDGE ? 3 : 0.5;
    if (rm.kind === K_BRIDGE) return 0;
    if (rm.kind <= K_REACTOR) return down[rm.kind] ? 1.2 : 3;
    return 1;
  });
  const wsum = weights.reduce((a, b) => a + b, 0);
  for (let guard = 0; crew.length < total && guard < 200; guard++) {
    let pick = rnd() * wsum, r = 0;
    for (; r < rooms.length - 1; r++) {
      pick -= weights[r];
      if (pick <= 0 && weights[r] > 0) break;
    }
    if (!weights[r]) continue;
    if (crew.filter((c) => c.room === r).length >= Math.max(1, Math.floor(rooms[r].cells.length / (more ? 5 : 7)))) continue;
    const heavy = rnd() < 0.16 + 0.03 * ci + 0.05 * more + (rooms[r].kind === K_REACTOR || rooms[r].kind === K_WEAPONS ? 0.12 : 0);
    addCrew(r, heavy ? 1 : 0);
  }

  // Derelict dressing: hull breaches, debris and scorch, emergency lamps, the room the quest item hides in.
  const breaches: number[] = [], debris: number[] = [], scorch: number[] = [], lamps: number[] = [];
  let itemCell = -1;
  if (derelict) {
    const cand: number[] = [];
    for (let i = 0; i < N; i++) {
      if (tile[i] !== T_WALL || i === hatch) continue;
      const x = i % W, y = (i / W) | 0;
      for (let k = 0; k < 4; k++) {
        const ox = x - DX[k], oy = y - DY[k], ix = x + DX[k], iy = y + DY[k];
        const outside = ox < 0 || oy < 0 || ox >= W || oy >= H || tile[oy * W + ox] === T_VOID;
        if (!outside || ix < 0 || iy < 0 || ix >= W || iy >= H) continue;
        const j = iy * W + ix, r = region[j];
        if (tile[j] === T_FLOOR && r >= 0 && rooms[r].kind !== K_AIRLOCK && rooms[r].kind !== K_CORRIDOR && rooms[r].kind !== K_BRIDGE) cand.push(i);
      }
    }
    const usedRoom = new Set<number>();
    for (let n = 0; n < 40 && breaches.length < (ci >= 3 ? 3 : 2) && cand.length; n++) {
      const i = cand[Math.floor(rnd() * cand.length)];
      const x = i % W, y = (i / W) | 0;
      let r = -1;
      for (let k = 0; k < 4; k++) {
        const j = (y + DY[k]) * W + x + DX[k];
        if (j >= 0 && j < N && tile[j] === T_FLOOR) r = region[j];
      }
      if (r < 0 || usedRoom.has(r)) continue;
      usedRoom.add(r);
      breaches.push(i);
      const pair = [i + 1, i - 1, i + W, i - W].find((j) => cand.includes(j) && Math.abs((j % W) - x) <= 1);
      if (pair !== undefined) breaches.push(pair);
    }
    for (let i = 0; i < N; i++) {
      if (tile[i] !== T_FLOOR) continue;
      if (rnd() < 0.07) debris.push(i);
      if (rnd() < 0.035) scorch.push(i);
    }
    for (const b of breaches) {
      const x = b % W, y = (b / W) | 0;
      for (let k = 0; k < 4; k++) {
        const j = (y + DY[k]) * W + x + DX[k];
        if (j >= 0 && j < N && tile[j] === T_FLOOR) scorch.push(j);
      }
    }
    // Emergency lamps on wall caps along corridors.
    for (let i = 0; i < N; i++) {
      if (tile[i] !== T_WALL) continue;
      const x = i % W, y = (i / W) | 0;
      let corr = false;
      for (let k = 0; k < 4; k++) {
        const xx = x + DX[k], yy = y + DY[k];
        if (xx >= 0 && yy >= 0 && xx < W && yy < H && tile[yy * W + xx] === T_FLOOR && rooms[region[yy * W + xx]].kind === K_CORRIDOR) corr = true;
      }
      if (corr && rnd() < 0.06) lamps.push(i);
    }
    // The item goes in the room farthest from the airlock by walking distance, preferring the bridge.
    const dist = new Int32Array(N).fill(-1);
    const q = [rooms[airlock].cells[0]];
    dist[q[0]] = 0;
    for (let h = 0; h < q.length; h++) {
      const c = q[h], x = c % W, y = (c / W) | 0;
      for (let k = 0; k < 4; k++) {
        const xx = x + DX[k], yy = y + DY[k];
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const n = yy * W + xx;
        if (dist[n] >= 0 || (tile[n] !== T_FLOOR && tile[n] !== T_DOOR)) continue;
        dist[n] = dist[c] + 1;
        q.push(n);
      }
    }
    const roomDist = rooms.map((rm) => (rm.kind === K_CORRIDOR ? -1 : Math.min(...rm.cells.map((c) => (dist[c] < 0 ? 1e9 : dist[c])))));
    const far = Math.max(...roomDist.map((v) => (v >= 1e9 ? -1 : v)));
    let target = roomDist[brg] >= far * 0.75 ? brg : roomDist.indexOf(far);
    if (target < 0) target = brg;
    const cells = rooms[target].cells.filter((c) => free(c, target) && !nearDoor(c) && !used[c] && c !== consoleTile);
    itemCell = cells.length ? cells[Math.floor(rnd() * cells.length)] : -1;
    if (itemCell < 0) return null;
  }

  return {
    W, H, ci, tile, region, block, cover, doorAt, machAt, rooms, doors, machines, props, lockers, pods, medkits, crew,
    systemRoom, airlock, spine, hatch, hatchDir, console: consoleTile, chair: chairTile, derelict, breaches, debris, scorch, lamps, itemCell, skin, fromHull: skin !== null, taps: [],
  };
}

/** Flood fill over floor and the doors `pass` accepts, from one cell. */
function flood(tile: Uint8Array, _region: Int16Array, W: number, H: number, start: number, doorAt: Int16Array, pass: (d: number) => boolean): Uint8Array {
  const seen = new Uint8Array(W * H);
  const q = new Int32Array(W * H);
  let qh = 0, qt = 0;
  q[qt++] = start;
  seen[start] = 1;
  while (qh < qt) {
    const c = q[qh++];
    const x = c % W, y = (c / W) | 0;
    for (let k = 0; k < 4; k++) {
      const xx = x + DX[k], yy = y + DY[k];
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const n = yy * W + xx;
      if (seen[n]) continue;
      const t = tile[n];
      if (t === T_FLOOR || (t === T_DOOR && pass(doorAt[n]))) {
        seen[n] = 1;
        q[qt++] = n;
      }
    }
  }
  return seen;
}


// --------------------------------------------------------------------------------------------
// Painting the deck into chunk models
// --------------------------------------------------------------------------------------------

/** Per-race deck colours (0xRRGGBB): floor tones, inlay, seam, walls, cap, roof, background. */
interface DeckPalette {
  fa: number;
  fb: number;
  inlay: number;
  seam: number;
  wa: number;
  wb: number;
  cap: number;
  bg: number;
}

const DECK: DeckPalette[] = [
  { fa: 0x6e604a, fb: 0x655842, inlay: 0xc9a040, seam: 0x4a3e2c, wa: 0xb8ac8e, wb: 0x9a8a68, cap: 0xf2eadb, bg: 0x0e0b07 }, // Helios: gilded inlays
  { fa: 0x26262f, fb: 0x20202a, inlay: 0x3c3c4c, seam: 0x15151c, wa: 0x34343f, wb: 0x2a2a34, cap: 0x60607a, bg: 0x050508 }, // Nadir: slit-lit dark plate
  { fa: 0x3e1218, fb: 0x320d13, inlay: 0x64202a, seam: 0x1c0608, wa: 0x701c26, wb: 0x5a161e, cap: 0xa83434, bg: 0x0c0304 }, // Vex: chitin scales
  { fa: 0x4c463e, fb: 0x423c35, inlay: 0x7a6e5c, seam: 0x2a2620, wa: 0x786c5e, wb: 0x665c50, cap: 0x9a8e7e, bg: 0x0a0907 }, // Ossar: riveted plate
  { fa: 0x2e1c3e, fb: 0x281836, inlay: 0x3a8a70, seam: 0x180c22, wa: 0x52366e, wb: 0x442c5c, cap: 0x7a5a96, bg: 0x08040c }, // Thyren: vines
  { fa: 0x1e3660, fb: 0x182c50, inlay: 0x4a78c0, seam: 0x0e1a34, wa: 0x3e64a6, wb: 0x30508a, cap: 0x86b0f4, bg: 0x040814 }, // Kaelos: crystal facets
  { fa: 0x48321f, fb: 0x3a2818, inlay: 0x5e4226, seam: 0x22160c, wa: 0x664628, wb: 0x55391f, cap: 0x8a6842, bg: 0x0a0704 }, // Morvak: patchwork
  { fa: 0x3a1a30, fb: 0x2e1226, inlay: 0xb89a5a, seam: 0x1c0a16, wa: 0x582844, wb: 0x4a2038, cap: 0x84466a, bg: 0x0a0408 }, // Dreyne: deco chevrons
  { fa: 0x6e7c7c, fb: 0x667474, inlay: 0x48b8a0, seam: 0x4e5a5a, wa: 0xb4c2c0, wb: 0x92a2a2, cap: 0xecf4f2, bg: 0x0a0e0e }, // Ixara: hex lattice
];

/** Background colour behind the deck for a race. */
export function deckBackground(race: number): number {
  return DECK[race].bg;
}

// Shared deck palette indices. Indices below V_N also exist as shadowed, dimmed and lit variants.
const C_SUB = 0, C_FA = 1, C_FB = 2, C_INLAY = 3, C_SEAM = 4, C_SHADOW = 5, C_HAZD = 6, C_HAZY = 7, C_RUNNER = 8;
const C_WA = 9, C_WB = 10, C_WTRIM = 11, C_CAP = 12, C_CAPEDGE = 13, C_ROOF = 14, C_GLOW = 15, C_PIPE = 16, C_PIPEB = 17;
const C_ACC = 18, C_ACCG = 29, C_HATCH = 40, C_HATCHD = 41, C_LIGHT = 43;
const C_MD = 44, C_MM = 45, C_ML = 46, C_CRA = 47, C_CRB = 48, C_CRBAND = 49, C_BLANKET = 50, C_PILLOW = 51, C_TABLE = 52, C_CHAIR = 53, C_CHAIRT = 54, C_GUN = 55, C_SCRG = 56, C_RED = 57, C_GRN = 58, C_AMMO = 59, C_TANK = 60;
const C_RP1 = 61, C_RP2 = 62, C_RP3 = 63, C_RPG = 64;
const PAL_N = 65, V_N = 44, V_SH = PAL_N, V_DIM = PAL_N + V_N, V_LIT = PAL_N + 2 * V_N;

/** Race prop colours: main, second, detail, glow. */
const RACE_PROP: number[][] = [
  [0xd8a838, 0x7a5a30, 0x3a3028, 0xffb040], // Helios: gold standards, bronze braziers
  [0x5a6878, 0x3a4048, 0xc83a3a, 0x9ad4ff], // Nadir: blue-grey tanks, pipe manifolds, red valves
  [0xc87a28, 0x6a1e24, 0x2a0a0c, 0xffb030], // Vex: amber resin, brood comb
  [0x3e4044, 0xb08840, 0xc03a2a, 0x7af0ff], // Ossar: anvil steel, brass, red wheel, gauge
  [0x7a46a0, 0x2e6a42, 0x1a2a1c, 0x6af0b0], // Thyren: pods, vines
  [0x6a9ae8, 0x2a3a5a, 0x1a2440, 0xa8f8ff], // Kaelos: crystal
  [0x8a5a2a, 0x5a5a32, 0x8a3a1a, 0xffa040], // Morvak: rusted junk, olive tarp
  [0x7a1e54, 0xe0b860, 0x2a0a1a, 0xffe090], // Dreyne: velvet, gilt
  [0xdce6e4, 0x8aa0a0, 0x3a4a4a, 0x5af0d0], // Ixara: hex pods
];

/** Room accent colour (paint) for a race. */
export function accentColor(race: number, kind: number): number {
  const st = STYLES[race];
  if (kind === K_CORRIDOR) return st.trim;
  if (ACCENT[kind]) return ACCENT[kind];
  return mixRGB(st.trim, DECK[race].cap, 0.35);
}

const BASE_EMISSIVE = [C_GLOW, ...Array.from({ length: 11 }, (_, k) => C_ACCG + k), C_HATCH, 42, C_LIGHT, C_SCRG, C_RED, C_GRN, C_RPG];
const DECK_EMISSIVE = [...BASE_EMISSIVE, ...BASE_EMISSIVE.filter((k) => k < V_N).flatMap((k) => [k + V_SH, k + V_DIM, k + V_LIT])];

function deckColors(race: number, derelict: boolean): number[] {
  const st = STYLES[race], d = DECK[race];
  const cols: number[] = [
    scaleRGB(d.seam, 0.7), d.fa, d.fb, d.inlay, d.seam, mixRGB(d.fb, 0x000000, 0.35), 0x222226, 0xe8b830, mixRGB(st.trim, d.fa, 0.45),
    d.wa, d.wb, st.trim, d.cap, mixRGB(d.cap, st.trim, 0.5), mixRGB(d.cap, d.wa, 0.55), st.glow, mixRGB(d.wb, 0x8a8a90, 0.4), mixRGB(st.trim, 0x303030, 0.4),
  ];
  for (let k = 0; k <= K_CORRIDOR; k++) cols.push(mixRGB(accentColor(race, k), d.fa, 0.25));
  // A derelict's light strips are dead: the glow entries become unlit glass.
  const dead = (c: number) => (derelict ? mixRGB(c, d.wb, 0.8) : c);
  cols[15] = dead(st.glow);
  for (let k = 0; k <= K_CORRIDOR; k++) cols.push(dead(k === K_CORRIDOR ? st.glow : mixRGB(accentColor(race, k), 0xffffff, 0.15)));
  cols.push(0xffcc30, 0x26262c, st.screen, dead(0xf4f0e0));
  const metal = mixRGB(d.wb, 0x6a6e78, 0.5);
  cols.push(
    scaleRGB(metal, 0.6), metal, mixRGB(metal, 0xffffff, 0.3), 0x8a6a3a, 0x6e5432, 0x34343c, mixRGB(st.trim, 0x302830, 0.45), 0xd8d4c8,
    mixRGB(d.cap, d.wb, 0.5), mixRGB(st.ramp[1], 0x202020, 0.3), st.trim, 0x26282e, mixRGB(st.glow, 0xffffff, 0.2), 0xff3a3a, 0x5aff7a, 0xd8a030, mixRGB(st.trim, 0x4a6a5a, 0.6),
  );
  cols.push(...RACE_PROP[race]);
  if (derelict) cols[C_RPG] = mixRGB(cols[C_RPG], cols[C_RP2], 0.6);
  // Lighting variants of the floor/wall colours: cast shadow (cool), dim, lit (warm).
  const emissive = new Set(BASE_EMISSIVE);
  const vary = [
    (c: number) => mixRGB(scaleRGB(c, 0.56), 0x0c1430, 0.14),
    (c: number) => mixRGB(scaleRGB(c, 0.8), 0x0c1430, 0.05),
    (c: number) => mixRGB(scaleRGB(c, 1.17), 0xfff0c8, 0.1),
  ];
  for (const f of vary) for (let k = 0; k < V_N; k++) cols.push(emissive.has(k) ? cols[k] : f(cols[k]));
  return cols;
}

/** Integer hash in [0,1). */
function hh(x: number, y: number): number {
  let n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** 4x4 ordered-dither threshold for a voxel. */
const bayer = (x: number, y: number): number => BAYER4[((y & 3) << 2) | (x & 3)];

/** The race's floor pattern at a voxel. */
function floorMotif(m: string, vx: number, vy: number, tx: number, ty: number, lx: number, ly: number): number {
  switch (m) {
    case 'sun': {
      const odd = (tx + ty) & 1;
      if (lx === 0 || ly === 0) return C_SEAM;
      if (!odd && (lx === ly || lx === 6 - ly)) return C_INLAY;
      if (odd && ((lx === 3 && ly >= 2 && ly <= 4) || (ly === 3 && lx >= 2 && lx <= 4))) return C_INLAY;
      return odd ? C_FB : C_FA;
    }
    case 'slit': {
      const px = vx % 12, py = vy % 12;
      if (px === 0 || py === 0) return C_SEAM;
      if (py === 6 && px >= 3 && px <= 9) return hh((vx / 12) | 0, (vy / 12) | 0) < 0.35 ? C_GLOW : C_SEAM;
      return (((vx / 12) | 0) + ((vy / 12) | 0)) & 1 ? C_FB : C_FA;
    }
    case 'chitin': {
      const row = Math.floor(vy / 5), px = (vx + (row & 1) * 4) % 8, py = vy % 5;
      const d = Math.hypot(px - 3.5, (py + 1.2) * 1.15);
      if (d > 4.3) return C_SEAM;
      if (d > 3.3) return C_INLAY;
      return py >= 2 ? C_FA : C_FB;
    }
    case 'rivet': {
      const px = vx % 12, py = vy % 12;
      if (px === 0 || py === 0) return C_SEAM;
      if ((px === 2 || px === 10) && (py === 2 || py === 10)) return C_INLAY;
      if (px > 3 && px < 9 && py > 3 && py < 9 && ((px + py) & 1) === 0) return C_FB;
      return C_FA;
    }
    case 'vine': {
      const a = Math.sin(vx * 0.29 + 2.4 * Math.sin(vy * 0.11));
      const b = Math.sin(vy * 0.23 + 2.0 * Math.sin(vx * 0.13 + 1.7));
      if (Math.abs(a) < 0.12) return hh(vx, vy) < 0.1 ? C_GLOW : C_INLAY;
      if (Math.abs(b) < 0.09) return C_INLAY;
      return hh((vx / 5) | 0, (vy / 5) | 0) < 0.5 ? C_FA : C_FB;
    }
    case 'facet': {
      const px = vx % 8, py = vy % 8, flip = ((vx >> 3) + (vy >> 3)) & 1;
      if (px === 0 || py === 0) return C_SEAM;
      if (flip ? px === py : px + py === 8) return C_INLAY;
      return (flip ? px > py : px + py > 8) ? C_FA : C_FB;
    }
    case 'patch': {
      const by = Math.floor(vy / 7), off = Math.floor(hh(by, 3) * 9);
      if ((vx + off) % 9 === 0 || vy % 7 === 0) return C_SEAM;
      if (hh(vx, vy) < 0.03) return C_SEAM;
      const h = hh(Math.floor((vx + off) / 9), by);
      return h < 0.4 ? C_FA : h < 0.75 ? C_FB : C_INLAY;
    }
    case 'deco': {
      const p = (vy + Math.abs((vx % 12) - 6)) % 8;
      if (p === 0) return C_INLAY;
      if (p === 1) return C_SEAM;
      return ((vx / 12) | 0) & 1 ? C_FB : C_FA;
    }
    default: {
      // Hex lattice: centres on a staggered grid, borders where two cells are about equally near.
      let d1 = 1e9, d2 = 1e9, best = 0;
      const j0 = Math.round(vy / 7);
      for (let j = j0 - 1; j <= j0 + 1; j++) {
        const ox = (j & 1) * 4, i0 = Math.round((vx - ox) / 8);
        for (let i = i0 - 1; i <= i0 + 1; i++) {
          const d = Math.hypot(vx - (i * 8 + ox), (vy - j * 7) * 1.1);
          if (d < d1) { d2 = d1; d1 = d; best = i * 131 + j; }
          else if (d < d2) d2 = d;
        }
      }
      if (d2 - d1 < 1.1) return C_INLAY;
      return hh(best, 7) < 0.5 ? C_FA : C_FB;
    }
  }
}

/** The race's wall pattern on an exposed face; u runs along the wall. */
function wallMotif(m: string, u: number, z: number): number {
  switch (m) {
    case 'sun': return z === 8 ? C_WTRIM : u % 12 === 0 ? C_WB : C_WA;
    case 'slit': return u % 6 === 3 && z >= 3 && z <= 8 ? C_GLOW : C_WA;
    case 'chitin': return u % 4 === 0 ? C_WB : z === 9 ? C_WB : C_WA;
    case 'rivet': return (z === 3 || z === 8) && u % 3 === 0 ? C_INLAY : u % 12 === 0 ? C_SEAM : C_WA;
    case 'vine': return Math.abs(Math.sin(u * 0.5 + z * 0.9)) < 0.2 ? C_WTRIM : C_WA;
    case 'facet': return (u + z) % 6 < 3 ? C_WA : C_WB;
    case 'patch': return hh((u / 5) | 0, (z / 4) | 0) < 0.5 ? C_WA : C_WB;
    case 'deco': return z === 8 || (u % 8 === 0 && z >= 3) ? C_WTRIM : z < 3 ? C_WB : C_WA;
    default: return z === 8 ? C_WTRIM : C_WA;
  }
}

export interface DeckModels {
  /** Per chunk (row-major, nx across): floor, walls and baked props; null where empty. */
  floor: (StackModel | null)[];
  walls: (StackModel | null)[];
  props: (StackModel | null)[];
  nx: number;
  ny: number;
}

/** Tiles a baked prop covers. */
function propCells(p: PropSpot): [number, number][] {
  if (p.kind === P_PILE) return [[p.tx, p.ty], [p.tx + 1, p.ty], [p.tx, p.ty + 1], [p.tx + 1, p.ty + 1]];
  if (p.kind === P_TABLE) return p.side === 3 ? [[p.tx, p.ty], [p.tx, p.ty + 1]] : [[p.tx, p.ty], [p.tx + 1, p.ty]];
  if (p.kind === P_BUNK) return [[p.tx, p.ty], [p.tx + [1, -1, 0, 0][p.side], p.ty + [0, 0, -1, 1][p.side]]];
  return [[p.tx, p.ty]];
}

/** Rough height (voxels above the floor) of a prop, for its cast shadow. */
function propHeight(p: PropSpot): number {
  const tall = hh(p.tx * 7 + p.kind, p.ty * 13) > 0.7;
  return [tall ? 9 : 5, 8, 8, 4, 5, 11, 10, 6, 4, 8, 4, 8, 7][p.kind] ?? 5;
}

/** Paint the whole deck (floor, walls, baked props) into per-chunk sprite-stack models. */
export function paintDeck(d: Deck, race: number): DeckModels {
  const { W, H, tile, region, rooms } = d;
  const motif = STYLES[race].motif;
  const nx = Math.ceil(W / CHUNK_T), ny = Math.ceil(H / CHUNK_T);
  const fl: StackCanvas[] = [], wl: StackCanvas[] = [], pr: StackCanvas[] = [];
  for (let i = 0; i < nx * ny; i++) {
    fl.push(new StackCanvas(CHUNK_V, CHUNK_V, 2));
    wl.push(new StackCanvas(CHUNK_V, CHUNK_V, 12));
    pr.push(new StackCanvas(CHUNK_V, CHUNK_V, 16));
  }
  const put = (set: StackCanvas[], vx: number, vy: number, z: number, c: number): void => {
    if (vx < 0 || vy < 0) return;
    const cx = (vx / CHUNK_V) | 0, cy = (vy / CHUNK_V) | 0;
    if (cx >= nx || cy >= ny) return;
    set[cy * nx + cx].set(vx - cx * CHUNK_V, vy - cy * CHUNK_V, z, c);
  };
  const wallish = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= W || y >= H) return true;
    const t = tile[y * W + x];
    return t === T_WALL || t === T_VOID;
  };
  const floorRegion = (x: number, y: number): number => {
    if (x < 0 || y < 0 || x >= W || y >= H) return -1;
    const i = y * W + x;
    if (tile[i] === T_FLOOR) return region[i];
    return tile[i] === T_DOOR ? -2 : -1;
  };
  const kindOf = (r: number) => (r >= 0 ? rooms[r].kind : K_CORRIDOR);
  const bridge = rooms[d.systemRoom[K_BRIDGE]];
  const runnerX = bridge.doors.length ? d.doors[bridge.doors[0]].tx : -1;
  const consoleY = (d.console / W) | 0;
  const conX = ((d.console % W) + 0.5) * TILE, conY = (consoleY + 0.5) * TILE;
  const inner = d.hatch - d.hatchDir;
  const scorchSet = new Set(d.scorch), breach = new Set(d.breaches);
  // Recessed corridors: darker than the rooms on most decks, the reverse on the bright ones.
  const brightCorridors = race === 0 || race === 8;

  // Height map of everything that casts a shadow on the deck (voxels above the floor).
  const VW = W * TILE, VH = H * TILE;
  const hm = new Uint8Array(VW * VH);
  const raise = (tx: number, ty: number, h: number, inset = 0): void => {
    for (let y = ty * TILE + inset; y < (ty + 1) * TILE - inset; y++)
      for (let x = tx * TILE + inset; x < (tx + 1) * TILE - inset; x++) if (h > hm[y * VW + x]) hm[y * VW + x] = h;
  };
  // Which floor (or door) tile owns each voxel: -1 under solid wall or out in space. The open ninths of the
  // thin walls belong to the floor beside them, so the rooms are painted right up to the partitions.
  const shape = wallShape(d);
  const own = new Int32Array(VW * VH).fill(-1);
  for (let ty = 0; ty < H; ty++)
    for (let tx = 0; tx < W; tx++) {
      const i = ty * W + tx, t = tile[i];
      if (t === T_VOID || (t === T_WALL && shape[i] === SUB_FULL)) continue;
      for (let sy = 0; sy < 3; sy++)
        for (let sx = 0; sx < 3; sx++) {
          const o = t === T_WALL ? subOwner(d, shape, i, sx, sy) : i;
          if (o < 0) continue;
          for (let y = 0; y < SUB; y++) for (let x = 0; x < SUB; x++) own[(ty * TILE + sy * SUB + y) * VW + tx * TILE + sx * SUB + x] = o;
        }
    }
  for (let v = 0; v < VW * VH; v++) {
    if (own[v] >= 0) continue;
    const i = (((v / VW) | 0) / TILE | 0) * W + (((v % VW) / TILE) | 0);
    if (tile[i] === T_WALL && !breach.has(i)) hm[v] = WALL_Z - FLOOR_Z;
  }
  // How far each floor voxel is from the nearest wall (chessboard distance, 0 = touching): two passes.
  const dist = new Uint8Array(VW * VH);
  for (let v = 0; v < VW * VH; v++) dist[v] = own[v] < 0 ? 0 : 10;
  for (let y = 0; y < VH; y++)
    for (let x = 0; x < VW; x++) {
      const v = y * VW + x;
      if (!dist[v]) continue;
      let m = dist[v];
      if (x > 0) m = Math.min(m, dist[v - 1] + 1);
      if (y > 0) {
        m = Math.min(m, dist[v - VW] + 1);
        if (x > 0) m = Math.min(m, dist[v - VW - 1] + 1);
        if (x < VW - 1) m = Math.min(m, dist[v - VW + 1] + 1);
      }
      dist[v] = m;
    }
  for (let y = VH - 1; y >= 0; y--)
    for (let x = VW - 1; x >= 0; x--) {
      const v = y * VW + x;
      if (!dist[v]) continue;
      let m = dist[v];
      if (x < VW - 1) m = Math.min(m, dist[v + 1] + 1);
      if (y < VH - 1) {
        m = Math.min(m, dist[v + VW] + 1);
        if (x < VW - 1) m = Math.min(m, dist[v + VW + 1] + 1);
        if (x > 0) m = Math.min(m, dist[v + VW - 1] + 1);
      }
      dist[v] = m;
    }
  for (const m of d.machines)
    for (const p of m.parts)
      for (let y = p.ty; y < p.ty + p.h; y++) for (let x = p.tx; x < p.tx + p.w; x++) raise(x, y, [13, 16, 13, 15][m.sys], 1);
  raise(d.console % W, consoleY, 9, 1);
  for (const p of d.props) for (const [x, y] of propCells(p)) raise(x, y, propHeight(p), 1);
  for (const l of d.lockers) raise(l.tx, l.ty, 9, 1);
  for (const l of d.pods) raise(l.tx, l.ty, 6, 1);

  // Floor: race motif, room treatments, markings, then baked light (pools, corners, cast shadows).
  const roomMach = (kind: number) => d.machines.find((m) => m.sys === kind && rooms[m.room].kind === kind);
  for (let ty = 0; ty < H; ty++)
    for (let tx = 0; tx < W; tx++) {
      const i = ty * W + tx, t = tile[i];
      if (t !== T_FLOOR && t !== T_DOOR) continue;
      const r = region[i], kind = kindOf(r), rm = r >= 0 ? rooms[r] : null;
      const wW = wallish(tx - 1, ty), wE = wallish(tx + 1, ty), wS = wallish(tx, ty - 1), wN = wallish(tx, ty + 1);
      const parts: Part[] = [];
      for (const m of d.machines) for (const p of m.parts) if (tx >= p.tx - 1 && tx <= p.tx + p.w && ty >= p.ty - 1 && ty <= p.ty + p.h) parts.push(p);
      const runner = r === d.systemRoom[K_BRIDGE] && tx === runnerX && ty < consoleY;
      const scorched = scorchSet.has(i);
      const mach = kind <= K_REACTOR ? roomMach(kind) : undefined;
      // Room light pool: brightest at the centre, corners fall off.
      const rcx = rm ? rm.cx * TILE : 0, rcy = rm ? rm.cy * TILE : 0;
      const rR = rm ? Math.max(rm.x1 - rm.x0 + 1, rm.y1 - rm.y0 + 1) * TILE * 0.62 : 1;
      const big = rm !== null && rm.cells.length >= 25 && kind >= K_QUARTERS && kind !== K_CORRIDOR;
      const grate = kind !== K_CORRIDOR && kind !== K_AIRLOCK && kind !== K_BRIDGE && t === T_FLOOR && !wW && !wE && !wS && !wN && hh(tx, ty * 3 + 1) < 0.1;
      // The tile and any open ninths of the walls around it that it owns.
      for (let ly = -SUB; ly < TILE + SUB; ly++)
        for (let lx = -SUB; lx < TILE + SUB; lx++) {
          const vx = tx * TILE + lx, vy = ty * TILE + ly;
          if (vx < 0 || vy < 0 || vx >= VW || vy >= VH || own[vy * VW + vx] !== i) continue;
          let c = floorMotif(motif, vx, vy, tx, ty, lx, ly);
          const dd = Math.min(9, dist[vy * VW + vx] - 1);
          const stripe = ((vx + vy) >> 1) & 1;
          const b = bayer(vx, vy);
          // Floor treatment per room kind.
          switch (kind) {
            case K_ENGINES: {
              // Heavy grating, with cable trenches running forward from each coupling.
              c = vx % 4 === 0 || vy % 4 === 0 ? C_SEAM : ((vx >> 2) + (vy >> 2)) & 1 ? C_FB : C_FA;
              if (mach) for (const p of mach.parts) {
                const pcx = (p.tx + p.w / 2) * TILE;
                if (vy >= (p.ty + p.h) * TILE && Math.abs(vx + 0.5 - pcx) < 1.6) c = vy % 3 === 0 ? C_PIPEB : C_SUB;
              }
              break;
            }
            case K_REACTOR: {
              // Concentric containment rings and radial spokes around the core.
              if (mach) {
                const p = mach.parts[0], mx = (p.tx + p.w / 2) * TILE, my = (p.ty + p.h / 2) * TILE;
                const rr = Math.hypot(vx + 0.5 - mx, vy + 0.5 - my);
                const ang = Math.atan2(vy + 0.5 - my, vx + 0.5 - mx);
                if (rr > p.w * 3 + 3 && Math.abs(rr % 6 - 3) < 0.6) c = C_INLAY;
                else if (rr > p.w * 3 + 3 && Math.abs(((ang / (Math.PI / 4)) % 1 + 1) % 1 - 0.5) > 0.47) c = C_SUB;
              }
              break;
            }
            case K_SHIELDS: {
              // Power cables radiating from the emitter to the walls.
              if (mach) {
                const p = mach.parts[0], mx = (p.tx + p.w / 2) * TILE, my = (p.ty + p.h / 2) * TILE;
                const ax = Math.abs(vx + 0.5 - mx), ay = Math.abs(vy + 0.5 - my);
                if ((ax < 1 || ay < 1) && Math.hypot(ax, ay) > 7) c = (vx + vy) % 4 === 0 ? C_PIPEB : C_SUB;
                else if (Math.abs(Math.hypot(ax, ay) - 10) < 0.5) c = C_ACC + kind;
              }
              break;
            }
            case K_WEAPONS:
              // A painted range grid for the fire-control crews.
              if (dd >= 2 && mach && Math.hypot(vx - (mach.parts[0].tx + mach.parts[0].w / 2) * TILE, vy - (mach.parts[0].ty + mach.parts[0].h / 2) * TILE) < 22 && (vx % 12 === 6 || vy % 12 === 6) && (vx + vy) % 2 === 0) c = C_ACC + kind;
              break;
            case K_BRIDGE: {
              const rr = Math.hypot(vx + 0.5 - conX, vy + 0.5 - conY);
              if (Math.abs(rr - 10) < 0.55 || Math.abs(rr - 16) < 0.55) c = C_INLAY;
              else if (rr < 10) c = C_FA;
              break;
            }
            case K_CARGO: {
              // Painted loading bays.
              const px = vx % 12, py = vy % 12;
              if (dd >= 2 && (px === 1 || px === 10 || py === 1 || py === 10) && (px + py) % 3 !== 0) c = C_HAZY;
              break;
            }
            case K_MESS:
              c = ((vx >> 2) + (vy >> 2)) & 1 ? C_FA : C_FB;
              break;
            case K_ARMOURY:
              c = vx % 2 === 0 && vy % 2 === 0 ? C_SEAM : ((vx >> 3) + (vy >> 3)) & 1 ? C_FB : C_FA;
              break;
            case K_QUARTERS:
              if (hh(tx >> 1, ty >> 1) < 0.5 && lx >= 1 && lx <= 4 && ly >= 1 && ly <= 4) c = lx === 1 || lx === 4 || ly === 1 || ly === 4 ? C_INLAY : C_RUNNER;
              break;
            case K_CORRIDOR: {
              // Access plates, walkway chevrons toward the bow, a cable trench along one side.
              if (ty % 4 === 0 && dd >= 2 && (lx === 0 || ly === 0 || lx === 5 || ly === 5)) c = C_SEAM;
              else if (ty % 4 === 0 && dd >= 2 && (lx === 1 || lx === 4) && (ly === 1 || ly === 4)) c = C_INLAY;
              if (ty % 3 === 1 && !wW && !wE && ly === 1 + Math.round(Math.abs(lx - 2.5))) c = C_ACC + K_CORRIDOR;
              if (wW && lx === 2) c = vy % 4 === 0 ? C_PIPEB : C_SUB;
              break;
            }
          }
          if (grate && lx >= 1 && lx <= 4 && ly >= 1 && ly <= 4) c = lx === 1 || lx === 4 || ly === 1 || ly === 4 ? C_SEAM : ly % 2 === 0 ? C_SUB : C_SEAM;
          if (big) {
            const rr = Math.hypot(vx + 0.5 - rcx, vy + 0.5 - rcy);
            if (Math.abs(rr - 8) < 0.6) c = C_INLAY;
            else if (rr < 3 && (Math.abs(vx + 0.5 - rcx) < 0.6 || Math.abs(vy + 0.5 - rcy) < 0.6)) c = C_ACC + kind;
          }
          // Markings.
          if (t === T_DOOR) c = stripe ? C_HAZD : C_ACC + K_CORRIDOR;
          else if (kind === K_AIRLOCK && dd >= 1 && dd <= 2) c = stripe ? C_HAZY : C_HAZD;
          else if (kind === K_CORRIDOR && dd === 1) c = (vx + vy) % 6 < 4 ? C_ACCG + K_CORRIDOR : C_SEAM;
          else if (kind !== K_CORRIDOR && dd === 1) c = C_ACC + kind;
          if (runner && lx >= 1 && lx <= 4) c = lx === 1 || lx === 4 ? C_ACC + K_BRIDGE : C_RUNNER;
          if (i === inner) {
            const rr = Math.hypot(lx - 2.5, ly - 2.5);
            if (rr > 1.6 && rr < 2.9) c = C_HATCH;
          }
          for (const p of parts) {
            const e = Math.max(p.tx * TILE - vx, vx - ((p.tx + p.w) * TILE - 1), p.ty * TILE - vy, vy - ((p.ty + p.h) * TILE - 1));
            if (e <= 0) c = C_SEAM;
            else if (e <= 2) c = stripe ? C_ACC + kind : C_HAZD;
            else if (e === 4 && (vx + vy) % 3 !== 0) c = C_ACC + kind;
          }
          if (dd === 0) c = C_SHADOW;
          if (scorched) {
            const s = Math.hypot(lx - 2.5, ly - 2.5) + hh(vx, vy) * 1.6;
            if (s < 2.6) c = hh(vy, vx) < 0.5 ? C_SUB : C_SHADOW;
          }
          // Light: recessed corridors, room pools and dark corners, wear, cast shadows.
          let L = 0;
          if (kind === K_CORRIDOR || t === T_DOOR) {
            if (!brightCorridors) L = -1;
            if (dd >= 1 && dd <= 2 && b < 0.6) L = brightCorridors ? 1 : 0;
          } else if (rm) {
            if (brightCorridors) L = -1;
            const s = Math.hypot(vx + 0.5 - rcx, vy + 0.5 - rcy) / rR;
            if (s < 0.5 || (s < 0.75 && (0.75 - s) * 4 > b)) L += 1;
            else if (s > 0.85 && (s - 0.85) * 4 > b) L -= 1;
          }
          const sx = vx >> 4, sy = vy >> 4;
          if (hh(sx, sy + 99) < 0.28) {
            const ox = (sx << 4) + 4 + hh(sx, sy) * 8, oy = (sy << 4) + 4 + hh(sy, sx) * 8;
            const st = 1 - Math.hypot(vx - ox, vy - oy) / (2.5 + hh(sx + 5, sy) * 3);
            if (st * 1.4 > b) L -= 1;
          }
          for (let k = 1; k <= 15; k++) {
            const oy = vy + Math.round(k * 0.5), ox = vx - Math.round(k * 0.3);
            if (oy >= VH || ox < 0) break;
            const h = hm[oy * VW + ox];
            if (h < k) continue;
            L = Math.min(L, (h - k) / 3 > b ? -2 : -1);
            break;
          }
          if (L > 1) L = 1;
          if (L < -2) L = -2;
          if (c < V_N && L !== 0) c += L === -2 ? V_SH : L === -1 ? V_DIM : V_LIT;
          put(fl, vx, vy, 0, C_SUB);
          put(fl, vx, vy, 1, c);
        }
    }

  // The hull's silhouette at voxel resolution: on a real hull the ship's own footprint trims the outer plating
  // and adds the fins and spars too slim for a tile; the generic hull gets its corners chamfered instead.
  // Per voxel column: 2 full height (walls, floors), 1 a low fin, 0 open space.
  const skin = d.skin;
  const solid = new Uint8Array(VW * VH);
  const voidT = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || tile[y * W + x] === T_VOID;
  const allWall = (x: number, y: number) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!wallish(x + dx, y + dy)) return false;
    return true;
  };
  for (let ty = 0; ty < H; ty++)
    for (let tx = 0; tx < W; tx++) {
      const i = ty * W + tx, t = tile[i];
      if (t === T_VOID) {
        if (skin)
          for (let ly = 0; ly < TILE; ly++)
            for (let lx = 0; lx < TILE; lx++) {
              const v = (ty * TILE + ly) * VW + tx * TILE + lx;
              if (skin[v]) solid[v] = 1;
            }
        continue;
      }
      let edge = false, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (voidT(tx + dx, ty + dy)) edge = true;
      const outer = t === T_WALL && edge && allWall(tx, ty) && !breach.has(i);
      if (outer && skin) for (let ly = 0; ly < TILE; ly++) for (let lx = 0; lx < TILE; lx++) n += skin[(ty * TILE + ly) * VW + tx * TILE + lx];
      const trim = outer && skin !== null && n >= 14;
      for (let ly = 0; ly < TILE; ly++)
        for (let lx = 0; lx < TILE; lx++) {
          const v = (ty * TILE + ly) * VW + tx * TILE + lx;
          let keep = true;
          if (trim) keep = skin![v] === 1;
          else if (outer)
            for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
              if (!voidT(tx + dx, ty) || !voidT(tx, ty + dy) || !voidT(tx + dx, ty + dy)) continue;
              const cx = dx < 0 ? lx : 5 - lx, cy = dy < 0 ? ly : 5 - ly;
              if (cx + cy < 3) keep = false;
            }
          solid[v] = keep ? 2 : 0;
        }
    }
  /** Hull plating seen from above: staggered plates in three tones, seams and rivets. */
  const plating = (vx: number, vy: number): number => {
    const row = Math.floor(vy / 9), sx = vx + (row & 1) * 7, px = sx % 14, py = vy % 9;
    if (px === 0 || py === 0) return C_SEAM;
    if ((px === 2 || px === 12) && (py === 2 || py === 7)) return C_CAPEDGE;
    const h = hh(Math.floor(sx / 14), row);
    return h < 0.35 ? C_ROOF + V_DIM : h < 0.82 ? C_ROOF : C_ROOF + V_LIT;
  };
  /** The hull's outer skin seen from the side: dark keel band, seams, a trim line, a row of lit ports. */
  const skinSide = (u: number, z: number): number => {
    if (z <= 1) return C_SEAM + V_SH;
    if (z === 6) return C_CAPEDGE;
    if ((z === 7 || z === 8) && u % 10 >= 4 && u % 10 <= 5) return C_GLOW;
    if (u % 8 === 0) return C_SEAM;
    return z >= 7 ? C_WA : C_WB + V_DIM;
  };
  const rimAt = (vx: number, vy: number) =>
    vx <= 0 || vy <= 0 || vx >= VW - 1 || vy >= VH - 1 || solid[vy * VW + vx - 1] < 2 || solid[vy * VW + vx + 1] < 2 || solid[(vy - 1) * VW + vx] < 2 || solid[(vy + 1) * VW + vx] < 2;
  // Fins and spars: low plating where the footprint covers open grid.
  const FIN = 4;
  for (let vy = 0; vy < VH; vy++)
    for (let vx = 0; vx < VW; vx++) {
      if (solid[vy * VW + vx] !== 1) continue;
      const rim = vx <= 0 || vy <= 0 || vx >= VW - 1 || vy >= VH - 1 || !solid[vy * VW + vx - 1] || !solid[vy * VW + vx + 1] || !solid[(vy - 1) * VW + vx] || !solid[(vy + 1) * VW + vx];
      const top = plating(vx, vy);
      for (let z = 0; z <= FIN; z++) put(wl, vx, vy, z, z === FIN ? (rim ? C_CAPEDGE : top === C_ROOF ? C_ROOF + V_DIM : top) : z === 0 ? C_SEAM : C_WB);
    }

  // Walls: motif faces, a room-coloured light strip and cap edge, hull plating over solid masses, the outer skin.
  for (let ty = 0; ty < H; ty++)
    for (let tx = 0; tx < W; tx++) {
      const i = ty * W + tx;
      if (tile[i] !== T_WALL) continue;
      const rW = floorRegion(tx - 1, ty), rE = floorRegion(tx + 1, ty), rS = floorRegion(tx, ty - 1), rN = floorRegion(tx, ty + 1);
      const buried = allWall(tx, ty);
      let deep = true;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (voidT(tx + dx, ty + dy) || !wallish(tx + dx, ty + dy)) deep = false;
      const hot = [rW, rE, rS, rN].some((r) => r >= 0 && (rooms[r].kind === K_ENGINES || rooms[r].kind === K_REACTOR));
      const isHatch = i === d.hatch, thin = shape[i] !== SUB_FULL;
      if (breach.has(i)) {
        // A ragged hole to space: only a scorched stub of the wall remains around the rim.
        for (let ly = 0; ly < TILE; ly++)
          for (let lx = 0; lx < TILE; lx++) {
            const rr = Math.hypot(lx - 2.5, ly - 2.5), hv = hh(tx * TILE + lx, ty * TILE + ly);
            if (rr < 2.4 || hv < 0.35) continue;
            const top = Math.floor(hv * 7);
            for (let z = 0; z <= top; z++) put(wl, tx * TILE + lx, ty * TILE + ly, z, z === top ? C_SHADOW : C_SEAM);
          }
        continue;
      }
      // Greebles on solid hull: a vent grille, a hatch box, a beacon, a pipe run.
      const g = deep ? hh(tx * 5 + 1, ty * 7 + 3) : 1;
      for (let ly = 0; ly < TILE; ly++)
        for (let lx = 0; lx < TILE; lx++) {
          const vx = tx * TILE + lx, vy = ty * TILE + ly;
          if (solid[vy * VW + vx] !== 2 || own[vy * VW + vx] >= 0) continue;
          // A face is any wall voxel with floor beside it (on a thin wall, both sides of the partition).
          let fr = -1, u = 0, faced = false;
          for (let k = 0; k < 4 && !faced; k++) {
            const nx = vx + DX[k], ny = vy + DY[k];
            const o = nx < 0 || ny < 0 || nx >= VW || ny >= VH ? -1 : own[ny * VW + nx];
            if (o < 0) continue;
            fr = tile[o] === T_FLOOR ? region[o] : -2;
            u = k < 2 ? vx : vy;
            faced = true;
          }
          const ext = !faced && (vy === 0 || solid[(vy - 1) * VW + vx] < 2);
          for (let z = 0; z < WALL_Z; z++) {
            let c = faced ? wallMotif(motif, u, z) : ext ? skinSide(vx, z) : C_WA;
            if (faced) {
              if (z <= 2) c = C_WB + (z <= 1 ? V_SH : 0);
              const k = kindOf(fr);
              if (z === 6 && fr !== -2 && (k <= K_REACTOR || k === K_CORRIDOR) && u % 12 >= 2 && u % 12 <= 9) c = C_ACCG + k;
              // Faces lit just above the strip, darker toward the foot.
              else if (z === 7 && fr !== -2 && (k <= K_REACTOR || k === K_CORRIDOR) && u % 12 >= 2 && u % 12 <= 9 && c < V_N) c += V_LIT;
              else if (z === 3 && c < V_N) c += V_DIM;
            }
            if (z === WALL_Z - 1) {
              c = buried ? (rimAt(vx, vy) ? C_CAPEDGE : plating(vx, vy)) : (lx === 0 && wallish(tx - 1, ty)) || (ly === 0 && wallish(tx, ty - 1)) ? C_CAP + V_DIM : C_CAP;
              if (g < 0.1 && lx >= 1 && lx <= 4 && ly >= 1 && ly <= 4) c = lx === 1 || lx === 4 ? C_SEAM : ly % 2 ? C_SHADOW : C_SUB;
              // A thin partition's cap stays plain and bright: with both its voxels faced it would be all trim.
              if (faced) c = thin ? (fr >= 0 && (vx + vy) % 4 === 0 ? C_ACC + kindOf(fr) : C_CAP) : fr >= 0 ? C_ACC + kindOf(fr) : C_CAPEDGE;
              if (isHatch) c = (((vx + vy) >> 1) & 1) ? C_HAZY : C_HAZD;
            }
            put(wl, vx, vy, z, c);
          }
          // Raised details on top of the caps.
          if (isHatch) {
            const rr = Math.hypot(lx - 2.5, ly - 2.5);
            if (rr > 1.4 && rr < 2.9) put(wl, vx, vy, WALL_Z, C_HATCH);
            else if (rr <= 1.4) put(wl, vx, vy, WALL_Z, C_HATCHD);
          } else if (g >= 0.1 && g < 0.17 && lx >= 1 && lx <= 3 && ly >= 2 && ly <= 3) put(wl, vx, vy, WALL_Z, lx === 3 ? C_MD : C_MM);
          else if (g >= 0.17 && g < 0.21 && lx === 2 && ly === 2) put(wl, vx, vy, WALL_Z, C_GLOW);
          else if (g >= 0.21 && g < 0.27 && ly === 3) put(wl, vx, vy, WALL_Z, vx % 6 === 0 ? C_PIPEB : C_PIPE);
          else if (!buried && motif === 'chitin' && (vx % 4 === 0 || vy % 4 === 0) && !faced) put(wl, vx, vy, WALL_Z, C_CAP);
          else if (!buried && hot && !faced) {
            const along = rS >= 0 || rN >= 0 ? ly : lx;
            const run = rS >= 0 || rN >= 0 ? vx : vy;
            if (along === 2 || along === 3) put(wl, vx, vy, WALL_Z, run % 6 === 0 ? C_PIPEB : C_PIPE);
          }
        }
    }

  // Props.
  for (const p of d.props) paintProp(pr, put, p, motif);
  // Loose debris on a derelict deck (low, never in the way).
  for (const i of d.debris) {
    const ox = (i % W) * TILE, oy = ((i / W) | 0) * TILE;
    for (let n = 0; n < 5; n++) {
      const x = ox + Math.floor(hh(i, n) * 6), y = oy + Math.floor(hh(n, i) * 6);
      put(pr, x, y, FLOOR_Z, [C_MD, C_MM, C_CRBAND, C_SEAM][n & 3]);
      if (n === 0) put(pr, x + 1, y, FLOOR_Z, C_MM);
    }
  }

  const colors = deckColors(race, d.derelict);
  const compile = (list: StackCanvas[], tag: string): (StackModel | null)[] =>
    list.map((c, i) => (c.data.some((v) => v !== 0) ? new StackModel(`deck-${tag}${i}`, c, { colors, emissive: DECK_EMISSIVE, pivot: [CHUNK_V / 2, CHUNK_V / 2, 0] }) : null));
  return { floor: compile(fl, 'f'), walls: compile(wl, 'w'), props: compile(pr, 'p'), nx, ny };
}

type Put = (set: StackCanvas[], vx: number, vy: number, z: number, c: number) => void;

/** Paint one baked prop; (u, v) are along the wall / out from the wall, z above the floor. */
function paintProp(pr: StackCanvas[], put: Put, p: PropSpot, motif: string): void {
  const ox = p.tx * TILE, oy = p.ty * TILE;
  const L = (u: number, v: number, z: number, c: number): void => {
    let vx: number, vy: number;
    switch (p.side) {
      case 0: vx = ox + u; vy = oy + v; break;
      case 1: vx = ox + 5 - u; vy = oy + 5 - v; break;
      case 2: vx = ox + v; vy = oy + 5 - u; break;
      default: vx = ox + 5 - v; vy = oy + u; break;
    }
    put(pr, vx, vy, FLOOR_Z + z, c);
  };
  const B = (u0: number, v0: number, z0: number, u1: number, v1: number, z1: number, c: number | ((u: number, v: number, z: number) => number)): void => {
    for (let z = z0; z <= z1; z++)
      for (let v = v0; v <= v1; v++)
        for (let u = u0; u <= u1; u++) L(u, v, z, typeof c === 'number' ? c : c(u, v, z));
  };
  /** Solid of revolution around (cu, cv): radius per layer, colour per layer. */
  const R = (cu: number, cv: number, z0: number, z1: number, rad: (z: number) => number, col: (z: number, u: number, v: number) => number): void => {
    for (let z = z0; z <= z1; z++) {
      const r = rad(z);
      if (r <= 0) continue;
      for (let v = Math.floor(cv - r); v <= Math.ceil(cv + r); v++)
        for (let u = Math.floor(cu - r); u <= Math.ceil(cu + r); u++) if ((u - cu) ** 2 + (v - cv) ** 2 <= r * r + 0.2) L(u, v, z, col(z, u, v));
    }
  };
  const crate = (u0: number, v0: number, z0: number, s: number, h: number, col: number) =>
    B(u0, v0, z0, u0 + s - 1, v0 + s - 1, z0 + h - 1, (u, v, z) => (u === u0 || u === u0 + s - 1) && (v === v0 || v === v0 + s - 1) ? C_CRBAND : z === z0 + h - 1 && (u + v) % 4 === 0 ? C_CRBAND : col);
  const seed = hh(p.tx * 7 + p.kind, p.ty * 13);
  switch (p.kind) {
    case P_CRATE:
      crate(seed < 0.5 ? 0 : 1, 0, 0, 5, 4 + (seed < 0.3 ? 1 : 0), seed < 0.6 ? C_CRA : C_CRB);
      // Stacked two high, or a small one on top.
      if (seed > 0.7) crate(seed > 0.85 ? 0 : 1, 0, 5, 5, 4, seed > 0.8 ? C_CRA : C_CRB);
      else if (seed > 0.45) crate(1, 1, 5, 3, 3, C_CRB);
      break;
    case P_PILE:
      for (let k = 0; k < 4; k++) {
        const s = hh(p.tx + k, p.ty * 3);
        crate((k & 1) * 6 + (s < 0.5 ? 0 : 1), (k >> 1) * 6, 0, 5, 3 + Math.floor(s * 3), s < 0.5 ? C_CRA : C_CRB);
      }
      crate(3, 3, 5, 5, 3, C_CRA);
      break;
    case P_BUNK:
      for (const [u, v] of [[0, 0], [11, 0], [0, 4], [11, 4]]) B(u, v, 0, u, v, 8, C_MD);
      B(0, 0, 2, 11, 4, 2, C_MM);
      B(1, 0, 3, 10, 4, 3, C_BLANKET);
      B(1, 1, 4, 2, 3, 4, C_PILLOW);
      B(0, 0, 6, 11, 4, 6, C_MM);
      B(1, 0, 7, 10, 4, 7, C_BLANKET);
      B(1, 1, 8, 2, 3, 8, C_PILLOW);
      break;
    case P_TABLE:
      for (const [u, v] of [[1, 1], [10, 1], [1, 4], [10, 4]]) B(u, v, 0, u, v, 3, C_MD);
      B(1, 1, 4, 10, 4, 4, C_TABLE);
      B(3, 2, 5, 3, 2, 5, C_ML);
      B(7, 3, 5, 8, 3, 5, C_RED);
      B(5, 2, 5, 5, 2, 5, C_GRN);
      break;
    case P_CONSOLE:
      B(0, 0, 0, 5, 3, 2, C_MM);
      B(0, 0, 3, 5, 0, 5, C_MD);
      B(1, 0, 3, 4, 2, 3, C_SCRG);
      B(1, 0, 4, 4, 0, 4, C_SCRG);
      B(1, 3, 3, 4, 3, 3, (u) => (u & 1 ? C_RED : C_GRN));
      break;
    case P_RACK:
      B(0, 0, 0, 5, 1, 10, C_MD);
      for (const u of [1, 3]) B(u, 2, 1, u, 2, 8, C_GUN);
      B(5, 2, 1, 5, 2, 8, C_GUN);
      B(0, 0, 10, 5, 1, 10, C_ML);
      B(2, 1, 10, 3, 1, 10, C_GRN);
      break;
    case P_SCREEN:
      B(0, 0, 0, 5, 1, 11, C_MD);
      B(0, 2, 0, 5, 3, 2, C_MM);
      B(1, 2, 3, 4, 2, 10, C_SCRG);
      B(1, 3, 3, 4, 3, 3, (u) => (u & 1 ? C_RED : C_GRN));
      break;
    case P_CHAIR:
      B(2, 2, 0, 3, 3, 1, C_MD);
      B(1, 1, 2, 4, 4, 2, C_CHAIR);
      B(1, 0, 3, 4, 0, 6, C_CHAIR);
      B(1, 0, 6, 4, 0, 6, C_CHAIRT);
      B(0, 1, 3, 0, 4, 3, C_CHAIRT);
      B(5, 1, 3, 5, 4, 3, C_CHAIRT);
      break;
    case P_AMMO:
      B(0, 0, 0, 4, 3, 2, C_MD);
      B(0, 0, 3, 4, 3, 3, (u, v) => ((u + v) & 1 ? C_AMMO : C_MD));
      B(0, 3, 1, 4, 3, 1, C_AMMO);
      break;
    case P_TOPPLED: {
      // A crate knocked over at an angle, and its smaller neighbour on its side.
      const a = 0.6, ca = Math.cos(a), sa = Math.sin(a);
      for (let v = 0; v <= 5; v++)
        for (let u = 0; u <= 5; u++) {
          const ru = (u - 2.5) * ca - (v - 2.2) * sa, rv = (u - 2.5) * sa + (v - 2.2) * ca;
          if (Math.abs(ru) > 2 || Math.abs(rv) > 2) continue;
          const edge = Math.abs(ru) > 1.4 || Math.abs(rv) > 1.4;
          for (let z = 0; z <= 3; z++) L(u, v, z, edge && (z === 0 || z === 3) ? C_CRBAND : C_CRB);
        }
      B(0, 4, 0, 2, 5, 1, C_CRA);
      break;
    }
    case P_TANK:
      for (const cu of [1.5, 4]) {
        for (let z = 0; z <= 7; z++)
          for (let v = 0; v <= 4; v++)
            for (let u = 0; u <= 5; u++) if (Math.hypot(u - cu, v - 2) <= 1.4) L(u, v, z, z === 2 || z === 5 ? C_MD : C_TANK);
        L(Math.round(cu), 2, 8, C_RED);
      }
      break;
    case P_RACE_A:
    case P_RACE_B:
      paintRaceProp(motif, p.kind === P_RACE_A, seed, L, B, R);
      break;
  }
}

type PL = (u: number, v: number, z: number, c: number) => void;
type PB = (u0: number, v0: number, z0: number, u1: number, v1: number, z1: number, c: number | ((u: number, v: number, z: number) => number)) => void;
type PR = (cu: number, cv: number, z0: number, z1: number, rad: (z: number) => number, col: (z: number, u: number, v: number) => number) => void;

/** The two prop kinds each race furnishes every room with (backed onto a wall, one tile). */
function paintRaceProp(m: string, a: boolean, seed: number, L: PL, B: PB, R: PR): void {
  switch (m) {
    case 'sun':
      if (a) {
        // Brazier: bronze bowl on a stand, burning.
        R(2.5, 2.5, 0, 1, () => 1.6, () => C_RP2);
        B(2, 2, 2, 3, 3, 4, C_RP2);
        R(2.5, 2.5, 5, 6, (z) => (z === 5 ? 2 : 2.6), (z, u, v) => (z === 6 && Math.hypot(u - 2.5, v - 2.5) < 1.8 ? C_RPG : C_RP1));
        R(2.5, 2.5, 7, 9, (z) => 1.6 - (z - 7) * 0.6, () => C_RPG);
      } else {
        // Sun standard: a gilded pole crowned with a rayed disc.
        B(2, 1, 0, 3, 2, 1, C_RP2);
        B(2, 1, 2, 2, 1, 10, C_RP1);
        R(2.5, 1.5, 11, 11, () => 2.6, (_z, u, v) => (Math.hypot(u - 2.5, v - 1.5) < 1 ? C_RPG : (Math.round(Math.atan2(v - 1.5, u - 2.5) * 2.5) & 1 ? C_RP1 : C_RP3)));
      }
      break;
    case 'slit':
      if (a) {
        // Air tanks racked against the wall.
        for (const cu of [1, 3, 5]) R(cu, 1.5, 0, 8, () => 1.1, (z) => (z === 2 || z === 6 ? C_RP2 : z === 8 ? C_RP3 : C_RP1));
        B(0, 0, 4, 5, 0, 4, C_RP2);
      } else {
        // Pipe manifold with valve wheels and a pressure light.
        B(0, 0, 0, 5, 1, 1, C_RP2);
        for (const z of [3, 6]) B(0, 1, z, 5, 1, z, C_RP1);
        for (const u of [1, 4]) B(u, 0, 0, u, 1, 9, C_RP1);
        B(1, 2, 3, 1, 2, 3, C_RP3);
        B(4, 2, 6, 4, 2, 6, C_RP3);
        L(3, 1, 8, C_RPG);
      }
      break;
    case 'chitin':
      if (a) {
        // Resin sac: a glossy amber blob with glowing veins.
        R(2.5, 2.5, 0, 5, (z) => 2.4 * Math.sqrt(Math.max(0, 1 - ((z - 2) / 3.5) ** 2)), (z, u, v) => ((u + v + z) % 4 === 0 ? C_RPG : z >= 4 ? C_RP1 : C_RP2));
      } else {
        // Brood comb grown onto the wall: hexagonal cells, a few still glowing.
        B(0, 0, 0, 5, 2, 8, (u, v, z) => (v === 2 && (u + (z >> 1)) % 2 === 0 ? (seed * 9 + u + z) % 5 < 1 ? C_RPG : C_RP3 : C_RP2));
      }
      break;
    case 'rivet':
      if (a) {
        // Anvil on a block.
        B(1, 1, 0, 4, 4, 2, C_MD);
        B(0, 2, 3, 5, 3, 4, C_RP1);
        L(5, 2, 5, C_RP1);
      } else {
        // Steam valve: a brass riser with a red hand wheel and a gauge.
        B(2, 0, 0, 3, 1, 10, C_RP2);
        R(2.5, 2.5, 5, 5, () => 1.9, (_z, u, v) => (Math.hypot(u - 2.5, v - 2.5) > 1.2 ? C_RP3 : C_RP2));
        B(2, 2, 8, 3, 2, 8, C_RPG);
      }
      break;
    case 'vine':
      if (a) {
        // Pod: an organic bulb with a glowing core band, rooted to the deck.
        R(2.5, 2.5, 0, 7, (z) => 2.3 * Math.sin(((z + 0.5) / 8) * Math.PI) + 0.3, (z) => (z === 3 || z === 4 ? C_RPG : C_RP1));
        for (const [u, v] of [[0, 2], [5, 3], [2, 5]]) L(u, v, 0, C_RP2);
      } else {
        // Vine curtain hanging down the wall.
        for (let u = 0; u <= 5; u++) {
          const h = 4 + Math.floor(hh(u, Math.floor(seed * 99)) * 7);
          for (let z = 10 - h; z <= 10; z++) L(u, (u + z) % 3 === 0 ? 1 : 0, z, (u * 3 + z) % 7 === 0 ? C_RPG : C_RP2);
        }
      }
      break;
    case 'facet':
      if (a) {
        // Crystal cluster: spires of different heights with glowing tips.
        for (const [cu, cv, h] of [[2.5, 2.5, 11], [1, 3.5, 7], [4, 1.5, 6], [4.2, 4, 4]]) {
          R(cu, cv, 0, h, (z) => 1.4 * (1 - z / (h + 1)) + 0.3, (z) => (z >= h - 1 ? C_RPG : z % 3 === 0 ? C_RP2 : C_RP1));
        }
      } else {
        // Floating shard over a pedestal.
        R(2.5, 2.5, 0, 2, () => 1.8, (z) => (z === 2 ? C_RP3 : C_RP2));
        R(2.5, 2.5, 5, 11, (z) => (z < 8 ? (z - 4) * 0.5 : (12 - z) * 0.4), (z) => (z === 8 ? C_RPG : C_RP1));
      }
      break;
    case 'patch':
      if (a) {
        // Junk pile: scrap of every colour, heaped against the wall.
        for (let v = 0; v <= 5; v++)
          for (let u = 0; u <= 5; u++) {
            const h = Math.floor((5 - v * 0.6 - Math.abs(u - 2.5) * 0.5) * (0.6 + hh(u * 7, v + Math.floor(seed * 50)) * 0.6));
            for (let z = 0; z <= h; z++) L(u, v, z, [C_RP1, C_MD, C_RP3, C_MM, C_RP1][(u + v * 3 + z) % 5]);
          }
      } else {
        // Crates under a lashed tarp.
        B(0, 0, 0, 5, 4, 5, (u, v, z) => (z === 5 || u === 0 || u === 5 || v === 4 ? ((u + z) % 4 === 0 ? C_RP3 : C_RP2) : C_CRB));
        B(0, 2, 6, 5, 2, 6, C_RP3);
      }
      break;
    case 'deco':
      if (a) {
        // Strongbox: banded in gilt, a glowing lock.
        B(0, 0, 0, 5, 4, 4, (u, _v, z) => (u === 0 || u === 5 || z === 4 || z === 2 ? C_RP2 : C_RP3));
        B(2, 4, 2, 3, 4, 3, C_RPG);
      } else {
        // Velvet seat with gilded arms.
        B(1, 1, 0, 4, 4, 1, C_RP2);
        B(1, 1, 2, 4, 4, 2, C_RP1);
        B(1, 0, 3, 4, 0, 7, C_RP1);
        B(1, 0, 7, 4, 0, 7, C_RP2);
        B(0, 1, 3, 0, 4, 4, C_RP2);
        B(5, 1, 3, 5, 4, 4, C_RP2);
      }
      break;
    default:
      if (a) {
        // Hex pod: a white hexagonal cell with a teal window band.
        R(2.5, 2.5, 0, 8, (z) => (z === 8 ? 1.6 : 2.6), (z, u) => (z >= 3 && z <= 4 && (u === 0 || u === 5) ? C_RPG : z === 8 ? C_RP2 : C_RP1));
      } else {
        // Wall of honeycomb cells, some lit from within.
        B(0, 0, 0, 5, 1, 9, (u, v, z) => (v === 1 && ((u + (z % 2) * 1) % 2 === 0) ? ((u * 5 + z) % 6 === 0 ? C_RPG : C_RP3) : C_RP1));
      }
      break;
  }
}
