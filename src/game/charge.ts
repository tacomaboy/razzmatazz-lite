/**
 * Charging points aboard (docs/charge.md): wall-mounted power taps on a boarded ship's deck, glowing
 * crystal nodes in a hive. A boarder stands at one and holds USE: after a short wind-up the battery fills
 * while they stay (moving, letting go or a hit stops it). A point that has just filled a battery dims and
 * needs CHARGE_COOL seconds to come back up.
 *
 * Where they go is worked out from the finished deck on its own random stream (seeded from the deck's
 * seed), so the rest of the deck is laid out exactly as before and host and guests place them alike.
 */
import { mulberry32 } from '../core/noise';
import {
  B_FREE, K_AIRLOCK, K_ARMOURY, K_BRIDGE, K_CARGO, K_CORRIDOR, K_ENGINES, K_MESS, K_QUARTERS, K_REACTOR, K_SHIELDS, K_WEAPONS,
  T_DOOR, T_FLOOR, T_VOID, T_WALL, TILE, type Deck,
} from './boardingDeck';

/** A charging point: the floor tile a boarder stands on to use it, the wall it is mounted on (0 S, 1 N, 2 W, 3 E, as lockers), its room. */
export interface ChargeSpot {
  tx: number;
  ty: number;
  side: number;
  room: number;
}

/** Seconds an empty battery takes to fill (any size of cell: a bigger one draws faster). */
export const CHARGE_FILL = 5;
/** Seconds USE is held before the charge flows (a tap is not enough). */
export const CHARGE_WIND = 0.6;
/** Seconds a point needs to come back up after filling a battery. */
export const CHARGE_COOL = 20;
/** How near the point's standing tile (its middle) a boarder must stay, in deck units. */
export const CHARGE_REACH = 6.5;
/** Under this share of the battery the HUD says BATTERY LOW and points the way. */
export const LOW_BATT = 0.25;
/** No point within this many tiles of a hull breach (the air there runs on the battery). */
const BREACH_CLEAR = 5.5;

const DX = [0, 0, -1, 1], DY = [-1, 1, 0, 0];

/** How many points a deck of this class carries: one to three by size. */
export function chargeCount(d: Deck): number {
  if (d.hive) return 3;
  return d.ci <= 0 ? 1 : d.ci <= 2 ? 2 : 3;
}

/** Where a deck's power would be: the rooms a point prefers (0: never). */
function roomWeight(kind: number): number {
  switch (kind) {
    case K_ENGINES: case K_REACTOR: return 6;
    case K_QUARTERS: case K_ARMOURY: return 5;
    case K_SHIELDS: case K_WEAPONS: case K_MESS: return 4;
    case K_CARGO: return 3;
    case K_BRIDGE: return 2;
    case K_CORRIDOR: return 1;
    default: return 0;
  }
}

/** Hive chambers by kind (hiveDeck.ts K_MOUTH 11 .. K_HEART 15): side chambers first, larders next, a nest only when nothing else will do; never the mouth or the heart. */
function hiveWeight(kind: number): number {
  return kind === 12 ? 5 : kind === 14 ? 2 : kind === 13 ? 1 : 0;
}

/** Floor tiles reached from the entry room's first cell over floor and the doors `pass` lets through. */
export function reachFrom(d: Deck, start: number, pass: (door: number) => boolean): Uint8Array {
  const { W, H, tile, doorAt } = d;
  const seen = new Uint8Array(W * H), q = new Int32Array(W * H);
  let qh = 0, qt = 0;
  seen[start] = 1;
  q[qt++] = start;
  while (qh < qt) {
    const c = q[qh++], x = c % W, y = (c / W) | 0;
    for (let k = 0; k < 4; k++) {
      const xx = x + DX[k], yy = y + DY[k];
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const n = yy * W + xx;
      if (seen[n]) continue;
      if (tile[n] === T_FLOOR || (tile[n] === T_DOOR && pass(doorAt[n]))) {
        seen[n] = 1;
        q[qt++] = n;
      }
    }
  }
  return seen;
}

/** The entry room's index: the airlock aboard a ship, the mouth in a hive. */
export function entryRoom(d: Deck): number {
  return d.hive ? d.hive.mouth : d.airlock;
}

/** The doors a boarder walks through without a hack or a fight: unlocked doors aboard; in a hive, ordinary membranes (shot through), not sealed ones. */
export function openDoor(d: Deck, i: number): boolean {
  if (d.hive) return (d.hive.seal[i] ?? -1) < 0;
  return !d.doors[i]?.locked;
}

/**
 * The deck's charging points (generateDeck and generateHive call this last): in the rooms where her
 * power would be, reachable from the entry without a locked door, never in the entry room, spread apart.
 */
export function placeChargePoints(d: Deck, seed: number): ChargeSpot[] {
  const { W, H, tile, rooms, block } = d;
  const rnd = mulberry32((seed ^ 0x7c4a12e5) >>> 0);
  const entry = entryRoom(d);
  const reach = reachFrom(d, rooms[entry].cells[0], (i) => openDoor(d, i));
  const busy = new Uint8Array(W * H);
  const mark = (tx: number, ty: number, r: number) => {
    for (let y = ty - r; y <= ty + r; y++) for (let x = tx - r; x <= tx + r; x++) if (x >= 0 && y >= 0 && x < W && y < H) busy[y * W + x] = 1;
  };
  for (const l of d.lockers) mark(l.tx, l.ty, 1);
  for (const l of d.pods) mark(l.tx, l.ty, 1);
  if (d.console >= 0) mark(d.console % W, (d.console / W) | 0, 1);
  if (d.itemCell >= 0) mark(d.itemCell % W, (d.itemCell / W) | 0, 2);
  for (const m of d.medkits) busy[m] = 1;
  for (const i of d.lamps) if (!d.hive) busy[i] = 1;
  const nearDoor = (x: number, y: number): boolean => {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < W && yy < H && tile[yy * W + xx] === T_DOOR) return true;
      }
    return false;
  };
  const nearMachine = (x: number, y: number): boolean => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (d.machAt[(y + dy) * W + x + dx] >= 0 && !d.hive) return true;
    return false;
  };
  const breachNear = (x: number, y: number): boolean =>
    d.breaches.some((b) => Math.hypot((b % W) - x, ((b / W) | 0) - y) < BREACH_CLEAR);
  const hatchX = d.hatch % W, hatchY = (d.hatch / W) | 0;

  /** The standing tiles of a room a point could go on, each with the wall it backs onto. */
  const spots = (r: number): ChargeSpot[] => {
    const out: ChargeSpot[] = [];
    for (const c of rooms[r].cells) {
      if (tile[c] !== T_FLOOR || block[c] !== B_FREE || !reach[c] || busy[c]) continue;
      const x = c % W, y = (c / W) | 0;
      if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
      if (nearDoor(x, y) || nearMachine(x, y) || breachNear(x, y) || rooms[r].inner.includes(c)) continue;
      if (Math.abs(x - hatchX) + Math.abs(y - hatchY) < 3) continue;
      // Room to stand: free floor on at least two sides.
      let open = 0;
      for (let k = 0; k < 4; k++) {
        const n = (y + DY[k]) * W + x + DX[k];
        if (tile[n] === T_FLOOR && block[n] === B_FREE) open++;
      }
      if (open < 2) continue;
      for (const k of [0, 1, 2, 3]) {
        const w = (y + DY[k]) * W + x + DX[k];
        if (!(tile[w] === T_WALL || (d.hive && tile[w] === T_VOID)) || w === d.hatch || d.breaches.includes(w)) continue;
        // A flat stretch of wall: the walls either side of it carry on.
        const px = DY[k] !== 0 ? 1 : 0, py = 1 - px;
        if (!d.hive && (tile[w + px + py * W] !== T_WALL || tile[w - px - py * W] !== T_WALL)) continue;
        out.push({ tx: x, ty: y, side: k, room: r });
        break;
      }
    }
    return out;
  };

  const weight = (r: number) => (d.hive ? hiveWeight(rooms[r].kind) : roomWeight(rooms[r].kind));
  const cands: { r: number; s: ChargeSpot[] }[] = [];
  rooms.forEach((rm, r) => {
    if (r === entry || rm.kind === K_AIRLOCK || weight(r) <= 0) return;
    const s = spots(r);
    if (s.length) cands.push({ r, s });
  });
  const want = chargeCount(d);
  const out: ChargeSpot[] = [];
  const ex = rooms[entry].cx, ey = rooms[entry].cy;
  while (out.length < want) {
    let best: ChargeSpot | null = null, bs = -1e9;
    // Corridors only when no room is left to take one.
    const roomsLeft = cands.some((c) => rooms[c.r].kind !== K_CORRIDOR && !out.some((o) => o.room === c.r));
    for (const c of cands) {
      if (out.some((o) => o.room === c.r)) continue;
      if (roomsLeft && rooms[c.r].kind === K_CORRIDOR) continue;
      for (const s of c.s) {
        // Spread out: far from the other points (and not crowding the entry).
        let near = Math.hypot(s.tx - ex, s.ty - ey) * 0.5;
        for (const o of out) near = Math.min(near, Math.hypot(s.tx - o.tx, s.ty - o.ty));
        const sc = weight(c.r) * 6 + Math.min(near, 18) + rnd() * 3;
        if (sc > bs) { bs = sc; best = s; }
      }
    }
    if (!best) break;
    out.push(best);
  }
  return out;
}

/** A point's standing place (deck units): the middle of its tile. */
export function chargeXY(s: ChargeSpot): [number, number] {
  return [(s.tx + 0.5) * TILE, (s.ty + 0.5) * TILE];
}

/**
 * Walking distance in tiles from a deck point to each charging point (through floor and the doors `pass`
 * lets through; -1: no way there).
 */
export function chargeDistances(d: Deck, spots: ChargeSpot[], x: number, y: number, pass: (door: number) => boolean): number[] {
  const { W, H, tile, doorAt } = d;
  const start = Math.floor(y / TILE) * W + Math.floor(x / TILE);
  const out = spots.map(() => -1);
  if (start < 0 || start >= W * H) return out;
  const dist = new Int32Array(W * H).fill(-1), q = new Int32Array(W * H);
  let qh = 0, qt = 0;
  dist[start] = 0;
  q[qt++] = start;
  while (qh < qt) {
    const c = q[qh++], cx = c % W, cy = (c / W) | 0;
    for (let k = 0; k < 4; k++) {
      const xx = cx + DX[k], yy = cy + DY[k];
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const n = yy * W + xx;
      if (dist[n] >= 0) continue;
      if (tile[n] === T_FLOOR || (tile[n] === T_DOOR && pass(doorAt[n]))) {
        dist[n] = dist[c] + 1;
        q[qt++] = n;
      }
    }
  }
  return spots.map((s) => dist[s.ty * W + s.tx]);
}

/** The nearest charging point by walking distance (ready ones first; `ready[i]` false: still coming back up), or -1. */
export function nearestCharge(dists: number[], ready: boolean[]): number {
  let best = -1, bd = Infinity;
  for (const pass of [true, false]) {
    for (let i = 0; i < dists.length; i++) {
      if (dists[i] < 0 || (pass && !ready[i])) continue;
      if (dists[i] < bd) { bd = dists[i]; best = i; }
    }
    if (best >= 0) return best;
  }
  return best;
}
