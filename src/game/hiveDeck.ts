/**
 * The hive cave (docs/planet-plan.md 3.2): the bug warren under a hive world, laid out on the boarding
 * deck's tile grid and returned as a `Deck`, so Boarding walks, shoots, sees and finds paths through it
 * with the code it uses aboard a ship.
 *
 * The layout: chambers scattered over the grid and joined by winding tunnels as a tree from the mouth
 * (so every neck is the only way on), roughened by a few cellular-automaton passes and flood-filled from
 * the mouth. The deepest chamber by path is the heart (the relic, and the queen); two or three are egg
 * nests, one or two larders (cocoons, the loot). Necks into nests, larders and the heart (and some others)
 * are resin membranes: doors that never open, shot or burned through instead. One or two of them are
 * sealed and give way only when a nest on the near side has lost every one of its clutches: the cave's
 * keys and locks. Like generateDeck, it tries sub-seeds until every check passes.
 *
 * Rooms are chambers (Room.kind K_MOUTH ... K_HEART); a tunnel belongs to the chambers either side of its
 * membrane. The mouth stands in for the airlock: `hatch` is the rock at its open end, where the daylight is.
 */
import { StackCanvas, StackModel } from '../render/stack';
import { mulberry32 } from '../core/noise';
import { clamp } from '../core/math';
import type { PlanetKind } from '../world/sector';
import {
  B_FREE, B_MACHINE, B_PROP, CHUNK_T, SUB, SUB_FULL, T_DOOR, T_FLOOR, T_VOID, T_WALL, TILE, WALL_Z, wallShape,
  type CrewSpot, type Deck, type DeckModels, type DoorSpot, type LockerSpot, type Room,
} from './boardingDeck';
import { BUG_CRAWLER, BUG_GUARDIAN, BUG_QUEEN, BUG_SPITTER, hivePalette } from './hiveArt';
import { placeChargePoints } from './charge';

/** The hive's room kinds (after the ship's 0..10). */
export const K_MOUTH = 11, K_TUNNEL = 12, K_NEST = 13, K_LARDER = 14, K_HEART = 15;

/** A clutch of eggs on a nest floor. */
export interface Clutch {
  tx: number;
  ty: number;
  room: number;
}

/** What a cave has beyond a ship's deck (Deck.hive). */
export interface HiveInfo {
  kind: PlanetKind;
  mouth: number;
  heart: number;
  nests: number[];
  larders: number[];
  clutches: Clutch[];
  /** Per door: the nest whose clutches hold it sealed (-1: an ordinary membrane, shot through). */
  seal: number[];
  /**
   * Per crew spot: -1 awake from the start; a clutch's index (an egg in it, hatching when a boarder comes
   * near); -2 burrowed in the heart's walls (they wake when the relic is being cut free).
   */
  hatch: number[];
  /** Floor tiles with a crystal spire or a stalagmite (props: they block and give cover). */
  pillars: number[];
  /** The seed of the rock's height noise (hiveCapZ). */
  capSeed: number;
}

const W_ = 64, H_ = 44;
const D4X = [1, -1, 0, 0], D4Y = [0, 0, 1, -1];

interface Chamber {
  x: number;
  y: number;
  r: number;
  kind: number;
  parent: number;
  /** Path length from the mouth along the tree (tiles). */
  depth: number;
  /** The tunnel from the parent, parent end first. */
  path: number[];
}

/**
 * Generate the cave. `seed`: the same seed gives the same cave (host and guests build it alike); `party`
 * (1..4) and `count` (bugsScale(...).count: difficulty, threat and party together) muster the brood;
 * `brood`: a queen in the heart.
 */
export function generateHive(seed: number, party = 1, kind: PlanetKind = 'crystal', count = 1, brood = true): Deck {
  for (let a = 0; a < 400; a++) {
    const d = tryHive(mulberry32((seed + Math.imul(a, 0x9e3779b1)) >>> 0), clamp(Math.round(party), 1, 4), kind, clamp(count, 0.5, 3), brood, seed);
    if (d) return d;
  }
  throw new Error(`generateHive: no cave for seed ${seed}`);
}

function tryHive(rnd: () => number, party: number, kind: PlanetKind, count: number, brood: boolean, seed: number): Deck | null {
  const W = W_, H = H_, N = W * H;
  const at = (x: number, y: number): number => y * W + x;
  const inside = (x: number, y: number): boolean => x >= 2 && y >= 2 && x < W - 2 && y < H - 2;

  // ---- chambers, and the tree of tunnels between them
  const ch: Chamber[] = [{ x: 5 + rnd() * 2, y: H / 2 + (rnd() - 0.5) * 14, r: 3.4, kind: K_MOUTH, parent: -1, depth: 0, path: [] }];
  for (let guard = 0; ch.length < 9 && guard < 600; guard++) {
    const x = 13 + rnd() * (W - 20), y = 7 + rnd() * (H - 14);
    if (ch.every((c) => Math.hypot(c.x - x, c.y - y) > 12)) ch.push({ x, y, r: 3.4 + rnd() * 1.1, kind: K_TUNNEL, parent: -1, depth: 0, path: [] });
  }
  if (ch.length < 7) return null;
  // Prim's tree from the mouth.
  const inTree = [true, ...ch.slice(1).map(() => false)];
  for (let n = 1; n < ch.length; n++) {
    let best = Infinity, bi = -1, bj = -1;
    for (let i = 0; i < ch.length; i++) {
      if (!inTree[i]) continue;
      for (let j = 0; j < ch.length; j++) {
        if (inTree[j]) continue;
        const d = Math.hypot(ch[i].x - ch[j].x, ch[i].y - ch[j].y);
        if (d < best) { best = d; bi = i; bj = j; }
      }
    }
    inTree[bj] = true;
    ch[bj].parent = bi;
    ch[bj].depth = ch[bi].depth + best;
  }
  // The heart is the deepest chamber along the tunnels (as the bridge sits at the far end of the keel).
  let heart = 1;
  for (let i = 1; i < ch.length; i++) if (ch[i].depth > ch[heart].depth) heart = i;
  ch[heart].kind = K_HEART;
  ch[heart].r = 5.6;
  const rest = ch.map((_, i) => i).filter((i) => i !== 0 && i !== heart);
  for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  const nNest = ch.length >= 9 ? 3 : 2;
  const nests = rest.slice(0, nNest), larders = rest.slice(nNest, nNest + 2);
  for (const i of nests) { ch[i].kind = K_NEST; ch[i].r = 4.6; }
  for (const i of larders) { ch[i].kind = K_LARDER; ch[i].r = 4; }

  // ---- carve: noisy blobs for the chambers, winding two-wide tunnels along the tree
  const core = new Uint8Array(N);
  const blob = (c: Chamber): void => {
    const ph = [rnd() * 6.3, rnd() * 6.3, rnd() * 6.3];
    for (let y = Math.floor(c.y - c.r - 3); y <= c.y + c.r + 3; y++)
      for (let x = Math.floor(c.x - c.r - 3); x <= c.x + c.r + 3; x++) {
        if (!inside(x, y)) continue;
        const a = Math.atan2(y - c.y, x - c.x);
        const rr = c.r * (0.82 + 0.16 * Math.sin(a * 2 + ph[0]) + 0.1 * Math.sin(a * 3 + ph[1]) + 0.06 * Math.sin(a * 5 + ph[2]));
        if (Math.hypot(x - c.x, (y - c.y) * 1.1) < rr) core[at(x, y)] = 1;
      }
  };
  for (const c of ch) blob(c);
  for (let i = 1; i < ch.length; i++) {
    const a = ch[ch[i].parent], b = ch[i];
    let x = Math.round(a.x), y = Math.round(a.y), axis = 0, run = 0, guard = 0;
    const tx = Math.round(b.x), ty = Math.round(b.y), path: number[] = [at(x, y)];
    while ((x !== tx || y !== ty) && guard++ < 400) {
      if (run <= 0) {
        const ddx = Math.abs(tx - x), ddy = Math.abs(ty - y);
        axis = ddx === 0 ? 1 : ddy === 0 ? 0 : rnd() < ddx / (ddx + ddy) ? 0 : 1;
        run = 3 + Math.floor(rnd() * 4);
      }
      if (axis === 0 && x !== tx) x += Math.sign(tx - x);
      else if (axis === 1 && y !== ty) y += Math.sign(ty - y);
      else { run = 0; continue; }
      run--;
      path.push(at(x, y));
    }
    b.path = path;
    for (const p of path) {
      const px = p % W, py = (p / W) | 0;
      core[p] = 1;
      if (inside(px + 1, py)) core[p + 1] = 1;
      if (inside(px, py + 1)) core[p + W] = 1;
    }
  }

  // ---- roughen: speckle the rock beside the carving open, then a few cellular-automaton passes
  let open = new Uint8Array(N);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = at(x, y);
      if (!inside(x, y)) continue;
      if (core[i]) { open[i] = 1; continue; }
      let near = false;
      for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) if (inside(x + dx, y + dy) && core[at(x + dx, y + dy)]) { near = true; break; }
      if (near && rnd() < 0.42) open[i] = 1;
    }
  for (let pass = 0; pass < 4; pass++) {
    const next = new Uint8Array(N);
    for (let y = 2; y < H - 2; y++)
      for (let x = 2; x < W - 2; x++) {
        const i = at(x, y);
        if (core[i]) { next[i] = 1; continue; }
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && open[at(x + dx, y + dy)]) n++;
        next[i] = n >= 5 ? 1 : n <= 3 ? 0 : open[i];
      }
    open = next;
  }

  // ---- necks: a membrane across a straight stretch of each tunnel that wants one
  const tile = new Uint8Array(N);
  for (let i = 0; i < N; i++) tile[i] = open[i] ? T_FLOOR : T_VOID;
  const inBlob = (x: number, y: number): boolean => ch.some((c) => Math.hypot(x - c.x, y - c.y) < c.r + 2);
  const doorCells: { i: number; axis: number; child: number }[] = [];
  for (let k = 1; k < ch.length; k++) {
    const c = ch[k];
    const want = c.kind === K_NEST || c.kind === K_LARDER || c.kind === K_HEART || rnd() < 0.35;
    if (!want) continue;
    const p = c.path, L = p.length;
    let placed = false;
    const order: number[] = [];
    for (let j = Math.floor(L * 0.3); j <= Math.floor(L * 0.8); j++) order.push(j);
    for (let n = order.length - 1; n > 0; n--) { const m = Math.floor(rnd() * (n + 1)); [order[n], order[m]] = [order[m], order[n]]; }
    for (const j of order) {
      if (j < 1 || j >= L - 1) continue;
      const i = p[j], x = i % W, y = (i / W) | 0;
      if (inBlob(x, y)) continue;
      const dA = p[j] - p[j - 1], dB = p[j + 1] - p[j];
      if (dA !== dB) continue;
      // Travel along x (dA = +-1): the leaves span y (axis 1); along y: they span x (axis 0).
      const along = Math.abs(dA) === 1 ? 0 : 1;
      const px = along === 0 ? 0 : 1, py = along === 0 ? 1 : 0;
      const fx = along === 0 ? 1 : 0, fy = along === 0 ? 0 : 1;
      // Before and after must be open, and the rock must close within four tiles either side.
      if (tile[at(x + fx, y + fy)] !== T_FLOOR || tile[at(x - fx, y - fy)] !== T_FLOOR) continue;
      if (doorCells.some((d) => Math.abs((d.i % W) - x) + Math.abs(((d.i / W) | 0) - y) < 4)) continue;
      const fill: number[] = [];
      let ok = true;
      for (const s of [-1, 1]) {
        let m = 1;
        for (; m <= 5; m++) {
          const xx = x + px * s * m, yy = y + py * s * m;
          if (!inside(xx, yy) || tile[at(xx, yy)] !== T_FLOOR) break;
          fill.push(at(xx, yy));
        }
        if (m > 5) ok = false;
      }
      if (!ok) continue;
      for (const f of fill) tile[f] = T_VOID;
      tile[i] = T_DOOR;
      doorCells.push({ i, axis: along === 0 ? 1 : 0, child: k });
      placed = true;
      break;
    }
    if (!placed && c.kind !== K_TUNNEL) return null;
  }

  // ---- keep what the mouth reaches; the rest is rock
  const mouthCell = at(Math.round(ch[0].x), Math.round(ch[0].y));
  if (tile[mouthCell] !== T_FLOOR) return null;
  const reach = flood(tile, W, H, mouthCell, -1);
  for (let i = 0; i < N; i++) if (!reach[i] && (tile[i] === T_FLOOR || tile[i] === T_DOOR)) tile[i] = T_VOID;
  for (const d of doorCells) if (tile[d.i] !== T_DOOR) return null;
  // Every chamber is reached, and only through its own membrane: none can be walked round.
  for (const c of ch) { const i = at(Math.round(c.x), Math.round(c.y)); if (!reach[i] || tile[i] !== T_FLOOR) return null; }
  // (And which side of each membrane is the mouth's.)
  const nearSide: number[] = [];
  for (const d of doorCells) {
    const r = flood(tile, W, H, mouthCell, d.i);
    const c = ch[d.child];
    if (r[at(Math.round(c.x), Math.round(c.y))]) return null;
    const ax = d.axis === 1 ? 1 : 0, ay = d.axis === 1 ? 0 : 1;
    nearSide.push(r[d.i - ax - ay * W] ? -1 : 1);
  }

  // ---- rooms: each floor tile to the nearest chamber it can walk to without passing a membrane
  const region = new Int16Array(N).fill(-1);
  {
    const q = new Int32Array(N);
    let h = 0, t = 0;
    ch.forEach((c, k) => { const i = at(Math.round(c.x), Math.round(c.y)); region[i] = k; q[t++] = i; });
    while (h < t) {
      const i = q[h++], x = i % W, y = (i / W) | 0;
      for (let k = 0; k < 4; k++) {
        const j = at(x + D4X[k], y + D4Y[k]);
        if (tile[j] !== T_FLOOR || region[j] >= 0) continue;
        region[j] = region[i];
        q[t++] = j;
      }
    }
  }
  for (let i = 0; i < N; i++) if (tile[i] === T_FLOOR && region[i] < 0) tile[i] = T_VOID;
  // Rock that touches the cave is wall; the rest is the mass of the planet.
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = at(x, y);
      if (tile[i] !== T_VOID) continue;
      let touch = false;
      for (let dy = -1; dy <= 1 && !touch; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const t2 = tile[at(xx, yy)];
        if (t2 === T_FLOOR || t2 === T_DOOR) { touch = true; break; }
      }
      if (touch) tile[i] = T_WALL;
    }

  // a: the room on the mouth's side of the membrane, b: the one behind it.
  const doors: DoorSpot[] = doorCells.map((d, k) => {
    const x = d.i % W, y = (d.i / W) | 0;
    const ax = (d.axis === 1 ? 1 : 0) * nearSide[k], ay = (d.axis === 1 ? 0 : 1) * nearSide[k];
    return { tx: x, ty: y, axis: d.axis, locked: true, a: region[at(x + ax, y + ay)], b: region[at(x - ax, y - ay)], hack: 0 };
  });
  if (doors.some((d) => d.a < 0 || d.b < 0 || d.a === d.b)) return null;
  const doorAt = new Int16Array(N).fill(-1);
  doors.forEach((d, k) => { doorAt[at(d.tx, d.ty)] = k; });

  const rooms: Room[] = ch.map((c, k) => ({
    kind: c.kind, x0: W, y0: H, x1: 0, y1: 0, cells: [], cx: Math.round(c.x) + 0.5, cy: Math.round(c.y) + 0.5,
    doors: doors.map((d, n) => (d.a === k || d.b === k ? n : -1)).filter((n) => n >= 0), inner: [], locked: false,
  }));
  for (let i = 0; i < N; i++) {
    const r = region[i];
    if (r < 0) continue;
    const rm = rooms[r], x = i % W, y = (i / W) | 0;
    rm.cells.push(i);
    rm.x0 = Math.min(rm.x0, x); rm.y0 = Math.min(rm.y0, y); rm.x1 = Math.max(rm.x1, x); rm.y1 = Math.max(rm.y1, y);
  }
  // The cells just inside each membrane stay clear.
  const keep = new Uint8Array(N);
  for (const d of doors)
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const x = d.tx + dx, y = d.ty + dy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      keep[at(x, y)] = 1;
      if (Math.abs(dx) + Math.abs(dy) === 1 && tile[at(x, y)] === T_FLOOR) rooms[region[at(x, y)]].inner.push(at(x, y));
    }

  // ---- seals: one membrane into the heart (and, if it can, one into a larder) holds until a nest is cleared
  const seal = doors.map(() => -1);
  const ancestors = (k: number): number[] => { const out: number[] = []; for (let p = k; p >= 0; p = ch[p].parent) out.push(p); return out; };
  const doorInto = (k: number): number => doorCells.findIndex((d) => d.child === k);
  const sealable = (target: number, nest: number): boolean => {
    // The nest must be reachable without passing this membrane or any sealed one.
    const chain = ancestors(nest);
    if (chain.includes(target)) return false;
    for (const p of chain) { const di = doorInto(p); if (di >= 0 && seal[di] >= 0) return false; }
    return true;
  };
  const sealTo = (target: number): boolean => {
    const di = doorInto(target);
    if (di < 0) return false;
    const opts = nests.filter((n) => sealable(target, n) && !seal.includes(n));
    if (!opts.length) return false;
    seal[di] = opts[Math.floor(rnd() * opts.length)];
    // (Anything sealed behind this one must still find its nest: checked as each is added.)
    return true;
  };
  if (!sealTo(heart)) return null;
  for (const l of larders) if (rnd() < 0.7 && sealTo(l)) break;
  // A sealed membrane's nest must not lie behind another seal (checked again now that all are set).
  for (let k = 0; k < doors.length; k++) if (seal[k] >= 0 && !sealable(doorCells[k].child, seal[k])) return null;

  // ---- furnishing: clutches, cocoons, spires, medkits, growths, the relic and the brood
  const block = new Uint8Array(N), cover = new Uint8Array(N), machAt = new Int8Array(N).fill(-1);
  const free = (i: number, ring = 1): boolean => {
    const x = i % W, y = (i / W) | 0;
    if (tile[i] !== T_FLOOR || block[i] !== B_FREE || keep[i]) return false;
    for (let dy = -ring; dy <= ring; dy++) for (let dx = -ring; dx <= ring; dx++) {
      const j = at(x + dx, y + dy);
      if (tile[j] !== T_FLOOR || block[j] !== B_FREE) return false;
    }
    return true;
  };
  const shuffled = (list: number[]): number[] => {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  };
  const centre = (k: number): number => at(Math.round(ch[k].x), Math.round(ch[k].y));
  // The relic in the heart's middle, and room round it to hold.
  const itemCell = centre(heart);
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) keep[itemCell + dy * W + dx] = 1;
  block[itemCell] = B_MACHINE;
  cover[itemCell] = 1;

  const clutches: Clutch[] = [];
  for (const n of nests) {
    let placed = 0;
    const want = 3 + (party >= 3 ? 1 : 0);
    for (const i of shuffled(rooms[n].cells)) {
      if (placed >= want) break;
      if (!free(i)) continue;
      if (clutches.some((c) => Math.abs(c.tx - (i % W)) + Math.abs(c.ty - ((i / W) | 0)) < 3)) continue;
      block[i] = B_MACHINE;
      cover[i] = 1;
      machAt[i] = clutches.length;
      clutches.push({ tx: i % W, ty: (i / W) | 0, room: n });
      placed++;
    }
    if (placed < 2) return null;
  }

  const lockers: LockerSpot[] = [];
  const wallSide = (i: number): number => {
    const x = i % W, y = (i / W) | 0;
    // side: the wall it backs onto (0 S, 1 N, 2 W, 3 E), as a ship's lockers.
    const sides = [[0, -1], [0, 1], [-1, 0], [1, 0]];
    for (const s of shuffled([0, 1, 2, 3])) {
      const [dx, dy] = sides[s];
      if (tile[at(x + dx, y + dy)] === T_WALL || tile[at(x + dx, y + dy)] === T_VOID) {
        // The other three ways round it stay open.
        let ok = true;
        for (let k = 0; k < 4; k++) if (k !== s && tile[at(x + sides[k][0], y + sides[k][1])] !== T_FLOOR) ok = false;
        if (ok) return s;
      }
    }
    return -1;
  };
  rooms.forEach((rm, k) => {
    const want = rm.kind === K_LARDER ? 4 + Math.floor(rnd() * 2) : rm.kind === K_TUNNEL || rm.kind === K_NEST ? (rnd() < 0.5 ? 1 : 0) : 0;
    let placed = 0;
    for (const i of shuffled(rm.cells)) {
      if (placed >= want) break;
      if (tile[i] !== T_FLOOR || block[i] !== B_FREE || keep[i]) continue;
      const s = wallSide(i);
      if (s < 0) continue;
      if (lockers.some((l) => Math.abs(l.tx - (i % W)) + Math.abs(l.ty - ((i / W) | 0)) < 2)) continue;
      block[i] = B_PROP;
      cover[i] = 1;
      lockers.push({ tx: i % W, ty: (i / W) | 0, side: s, room: k });
      placed++;
    }
  });

  const pillars: number[] = [];
  rooms.forEach((rm) => {
    if (rm.kind === K_MOUTH) return;
    const want = rm.kind === K_HEART ? 4 : 1 + Math.floor(rnd() * 2);
    let placed = 0;
    for (const i of shuffled(rm.cells)) {
      if (placed >= want) break;
      if (!free(i)) continue;
      block[i] = B_PROP;
      cover[i] = 1;
      pillars.push(i);
      placed++;
    }
  });

  const medkits: number[] = [];
  for (const k of shuffled([...larders, ...rest.filter((i) => ch[i].kind === K_TUNNEL)]).slice(0, 2 + (party > 2 ? 1 : 0))) {
    const i = shuffled(rooms[k].cells).find((c) => free(c, 0));
    if (i !== undefined) medkits.push(i);
  }

  // Growths on the rock: a few to every chamber, more in the nests and the heart.
  const lamps: number[] = [];
  rooms.forEach((rm) => {
    const want = rm.kind === K_HEART ? 6 : rm.kind === K_NEST ? 4 : rm.kind === K_MOUTH ? 1 : 3;
    const walls = new Set<number>();
    for (const i of rm.cells) {
      const x = i % W, y = (i / W) | 0;
      for (let k = 0; k < 4; k++) { const j = at(x + D4X[k], y + D4Y[k]); if (tile[j] === T_WALL) walls.add(j); }
    }
    let placed = 0;
    for (const w of shuffled([...walls])) {
      if (placed >= want) break;
      if (lamps.some((l) => Math.abs((l % W) - (w % W)) + Math.abs(((l / W) | 0) - ((w / W) | 0)) < 3)) continue;
      if (doors.some((d) => Math.abs(d.tx - (w % W)) + Math.abs(d.ty - ((w / W) | 0)) < 2)) continue;
      lamps.push(w);
      placed++;
    }
  });

  // The brood. Awake from the start: a few in every chamber but the mouth, by kind.
  const crew: CrewSpot[] = [];
  const hatch: number[] = [];
  const add = (type: number, i: number, room: number, h: number): void => {
    crew.push({ tx: i % W, ty: (i / W) | 0, type, room });
    hatch.push(h);
  };
  const scale = count;
  const spot = (k: number): number | undefined => shuffled(rooms[k].cells).find((c) => tile[c] === T_FLOOR && block[c] === B_FREE && !keep[c] && !crew.some((q) => q.tx === c % W && q.ty === ((c / W) | 0)));
  rooms.forEach((rm, k) => {
    if (rm.kind === K_MOUTH) return;
    const list: number[] =
      rm.kind === K_HEART ? [BUG_GUARDIAN, BUG_SPITTER, BUG_CRAWLER] :
      rm.kind === K_NEST ? [BUG_SPITTER, BUG_CRAWLER, BUG_GUARDIAN] :
      rm.kind === K_LARDER ? [BUG_CRAWLER, BUG_SPITTER] : [BUG_CRAWLER, BUG_CRAWLER, BUG_SPITTER];
    const n = Math.max(1, Math.round(list.length * 0.75 * scale + (rm.kind === K_TUNNEL && rnd() < 0.4 ? -1 : 0)));
    for (let m = 0; m < n; m++) {
      const i = spot(k);
      if (i !== undefined) add(list[m % list.length], i, k, -1);
    }
  });
  if (brood) {
    const i = spot(heart);
    if (i !== undefined) add(BUG_QUEEN, i, heart, -1);
  }
  // An egg in every clutch (two in some, with more of the brood about), each hatching when a boarder comes near.
  clutches.forEach((c, k) => {
    const n = scale >= 1.25 || (scale >= 1 && rnd() < 0.5) ? 2 : 1;
    for (let m = 0; m < n; m++) add(BUG_CRAWLER, at(c.tx, c.ty), c.room, k);
  });
  // Burrowed in the heart's walls: they wake when the relic is cut.
  const burrow = shuffled(rooms[heart].cells.filter((i) => tile[i] === T_FLOOR && block[i] === B_FREE && [1, -1, W, -W].some((o) => tile[i + o] === T_WALL)));
  const nb = Math.round((3 + party) * scale);
  for (let m = 0; m < nb && burrow.length; m++) add(m % 4 === 3 ? BUG_SPITTER : BUG_CRAWLER, burrow[m % burrow.length], heart, -2);

  // The way out: the rock at the mouth's open (west) end.
  let inner = -1;
  for (const i of rooms[0].cells) {
    const x = i % W, y = (i / W) | 0;
    if (tile[i - 1] !== T_WALL) continue;
    if (inner < 0 || x < inner % W || (x === inner % W && Math.abs(y - ch[0].y) < Math.abs(((inner / W) | 0) - ch[0].y))) inner = i;
  }
  if (inner < 0) return null;
  if (block[inner] !== B_FREE) return null;

  // Everything that matters is walkable to, with the clutches, cocoons and spires in place.
  const walk = new Uint8Array(N);
  for (let i = 0; i < N; i++) walk[i] = (tile[i] === T_FLOOR && block[i] === B_FREE) || tile[i] === T_DOOR ? 1 : 0;
  const wr = floodMask(walk, W, H, inner);
  for (const k of rooms.keys()) if (!rooms[k].cells.some((c) => wr[c])) return null;
  for (const d of doors) if (!wr[at(d.tx, d.ty)]) return null;
  const touches = (i: number): boolean => [1, -1, W, -W].some((o) => wr[i + o]);
  if (!touches(itemCell)) return null;
  for (const c of clutches) if (!touches(at(c.tx, c.ty))) return null;
  for (const l of lockers) if (!touches(at(l.tx, l.ty))) return null;
  for (const m of medkits) if (!wr[m]) return null;
  // The heart is the deepest place in the cave (by walking distance through the membranes).
  const dist = bfsDist(walk, W, H, inner);
  const dh = Math.min(...[1, -1, W, -W].map((o) => (dist[itemCell + o] >= 0 ? dist[itemCell + o] : 1e9)));
  for (const rm of rooms) {
    if (rm.kind === K_HEART) continue;
    const c = at(Math.floor(rm.cx), Math.floor(rm.cy));
    if (dist[c] > dh) return null;
  }

  const hive: HiveInfo = { kind, mouth: 0, heart, nests, larders, clutches, seal, hatch, pillars, capSeed: (seed * 7 + 13) >>> 0 };
  const d: Deck = {
    W, H, ci: 2, tile, region, block, cover, doorAt, machAt, rooms, doors, machines: [], props: [], lockers, medkits, crew,
    systemRoom: [-1, -1, -1, -1, -1], airlock: 0, spine: -1, hatch: inner - 1, hatchDir: -1, console: -1, chair: -1, pods: [],
    derelict: false, breaches: [], debris: [], scorch: [], lamps, itemCell, skin: null, fromHull: false, hive, taps: [],
  };
  // Crystal nodes, the light the bugs feed on, in the side chambers (charge.ts; placed last, on their own stream).
  d.taps = placeChargePoints(d, seed);
  return d;
}

/** Tiles reachable from `start` over floor and doors (`shut`: a door taken as closed). */
function flood(tile: Uint8Array, W: number, H: number, start: number, shut: number): Uint8Array {
  const m = new Uint8Array(W * H);
  for (let i = 0; i < m.length; i++) m[i] = (tile[i] === T_FLOOR || tile[i] === T_DOOR) && i !== shut ? 1 : 0;
  return floodMask(m, W, H, start);
}

function floodMask(m: Uint8Array, W: number, H: number, start: number): Uint8Array {
  const seen = new Uint8Array(W * H), q = new Int32Array(W * H);
  if (!m[start]) return seen;
  let h = 0, t = 0;
  q[t++] = start;
  seen[start] = 1;
  while (h < t) {
    const i = q[h++], x = i % W, y = (i / W) | 0;
    for (let k = 0; k < 4; k++) {
      const xx = x + D4X[k], yy = y + D4Y[k];
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const j = yy * W + xx;
      if (!m[j] || seen[j]) continue;
      seen[j] = 1;
      q[t++] = j;
    }
  }
  return seen;
}

/** Steps from `start` over a walkable mask (-1: not reached). */
export function bfsDist(m: Uint8Array, W: number, H: number, start: number): Int32Array {
  const d = new Int32Array(W * H).fill(-1), q = new Int32Array(W * H);
  let h = 0, t = 0;
  q[t++] = start;
  d[start] = 0;
  while (h < t) {
    const i = q[h++], x = i % W, y = (i / W) | 0;
    for (let k = 0; k < 4; k++) {
      const xx = x + D4X[k], yy = y + D4Y[k];
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const j = yy * W + xx;
      if (!m[j] || d[j] >= 0) continue;
      d[j] = d[i] + 1;
      q[t++] = j;
    }
  }
  return d;
}

// --------------------------------------------------------------------------------------------
// Painting
// --------------------------------------------------------------------------------------------

/** Integer hash in [0,1). */
function hh(x: number, y: number, s: number): number {
  let n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2246822519);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise in [0,1) on a lattice `cell` voxels apart. */
function vnoise(x: number, y: number, cell: number, s: number): number {
  const fx = x / cell, fy = y / cell, x0 = Math.floor(fx), y0 = Math.floor(fy);
  const ax = fx - x0, ay = fy - y0, sx = ax * ax * (3 - 2 * ax), sy = ay * ay * (3 - 2 * ay);
  const a = hh(x0, y0, s), b = hh(x0 + 1, y0, s), c = hh(x0, y0 + 1, s), d = hh(x0 + 1, y0 + 1, s);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}

/**
 * The height of the rock's top at a voxel (uneven: WALL_Z give or take three), for the walls and for
 * what sits on them (the growths). Host and guests paint the same rock from the seed.
 */
export function hiveCapZ(seed: number, vx: number, vy: number): number {
  return clamp(Math.round(WALL_Z - 3 + 6 * (vnoise(vx, vy, 14, seed) * 0.75 + vnoise(vx, vy, 5, seed + 1) * 0.25)), WALL_Z - 3, WALL_Z + 3);
}

// Cave palette indices.
const R_LOW = 0, R_MID = 1, R_TOP = 2, R_TOP2 = 3, R_VEIN = 4, F_RESIN = 5, F_RESIN2 = 6, F_PLATE = 7, F_EDGE = 8, F_ROCK = 9, F_GLOW = 10, F_DAY = 11;
const P_RUBBLE = 12, P_SPIRE = 13, P_TIP = 14, F_SLICK = 15, R_RESIN = 16;
const CAVE_EMISSIVE = [R_VEIN, F_GLOW, P_TIP];

/** Paint the cave (floor, rock, spires and rubble) into per-chunk sprite-stack models, as paintDeck does a ship. */
export function paintHive(d: Deck): DeckModels {
  const hv = d.hive!;
  const p = hivePalette(hv.kind);
  const crystal = hv.kind === 'crystal' || hv.kind === 'ice';
  const { W, H, tile } = d;
  const V = CHUNK_T * TILE, nx = Math.ceil(W / CHUNK_T), ny = Math.ceil(H / CHUNK_T);
  const ZT = WALL_Z + 5;
  const fl: StackCanvas[] = [], wl: StackCanvas[] = [], pr: StackCanvas[] = [];
  for (let i = 0; i < nx * ny; i++) {
    fl.push(new StackCanvas(V, V, 2));
    wl.push(new StackCanvas(V, V, ZT));
    pr.push(new StackCanvas(V, V, 16));
  }
  const put = (set: StackCanvas[], vx: number, vy: number, z: number, c: number): void => {
    if (vx < 0 || vy < 0) return;
    const cx = (vx / V) | 0, cy = (vy / V) | 0;
    if (cx >= nx || cy >= ny) return;
    set[cy * nx + cx].set(vx - cx * V, vy - cy * V, z, c);
  };
  const shape = wallShape(d);
  const VW = W * TILE, VH = H * TILE;
  const solid = new Uint8Array(VW * VH);
  for (let vy = 0; vy < VH; vy++)
    for (let vx = 0; vx < VW; vx++) {
      const tx = (vx / TILE) | 0, ty = (vy / TILE) | 0, i = ty * W + tx, t = tile[i];
      if (t === T_VOID) { solid[vy * VW + vx] = 1; continue; }
      if (t !== T_WALL) continue;
      const m = shape[i];
      if (m === SUB_FULL) { solid[vy * VW + vx] = 1; continue; }
      const sx = clamp(Math.floor((vx - tx * TILE) / SUB), 0, 2), sy = clamp(Math.floor((vy - ty * TILE) / SUB), 0, 2);
      if (m & (1 << (sy * 3 + sx))) solid[vy * VW + vx] = 1;
    }
  // Distance (voxels, chessboard, up to 8) from open floor, for the rock, and from rock, for the floor.
  const near = new Uint8Array(VW * VH).fill(8);
  const far = new Uint8Array(VW * VH).fill(8);
  for (let v = 0; v < VW * VH; v++) { if (!solid[v]) near[v] = 0; else far[v] = 0; }
  for (const g of [near, far])
    for (let pass = 0; pass < 2; pass++)
      for (let k = 0; k < VW * VH; k++) {
        const v = pass ? VW * VH - 1 - k : k, x = v % VW, y = (v / VW) | 0;
        if (!g[v]) continue;
        let m = g[v];
        const o = pass ? 1 : -1;
        if (x + o >= 0 && x + o < VW) m = Math.min(m, g[v + o] + 1);
        if (y + o >= 0 && y + o < VH) {
          m = Math.min(m, g[v + o * VW] + 1);
          if (x - 1 >= 0) m = Math.min(m, g[v + o * VW - 1] + 1);
          if (x + 1 < VW) m = Math.min(m, g[v + o * VW + 1] + 1);
        }
        g[v] = m;
      }
  const nests = new Set(hv.nests), clutchV = hv.clutches.map((c) => [(c.tx + 0.5) * TILE, (c.ty + 0.5) * TILE]);
  const hx = ((d.hatch % W) + 1) * TILE, hy = (((d.hatch / W) | 0) + 0.5) * TILE;
  for (let vy = 0; vy < VH; vy++)
    for (let vx = 0; vx < VW; vx++) {
      const v = vy * VW + vx;
      const n1 = vnoise(vx, vy, 7, hv.capSeed + 5), n2 = hh(vx, vy, hv.capSeed);
      if (solid[v]) {
        // The rock: a column up to its uneven cap, resin creeping up its foot where it meets the floor.
        const top = hiveCapZ(hv.capSeed, vx, vy);
        const edge = near[v] <= 1;
        for (let z = 0; z <= top; z++) {
          // (The top is dark; its lip over the cave is a shade lighter, so the edge of the floor reads in the dark.)
          let c = z >= top ? (near[v] <= 1 || n2 < 0.06 ? R_TOP2 : R_TOP) : z >= top - 3 ? R_MID : R_LOW;
          if (edge && z < 2 + n1 * 5 && z < top) c = R_RESIN;
          // Crystal worlds: lit veins in the rock (on its faces and its top).
          if (crystal && near[v] <= 3 && (z === top || edge) && Math.abs(vnoise(vx + z * 3, vy - z * 2, 9, hv.capSeed + 9) - 0.5) < 0.016) c = R_VEIN;
          put(wl, vx, vy, z, c);
        }
        continue;
      }
      const tx = (vx / TILE) | 0, ty = (vy / TILE) | 0, i = ty * W + tx, r = d.region[i];
      // The floor: rock trodden over with resin, chitin plates in the nests, glowing spores, the day at the mouth.
      let c = n1 < 0.38 ? F_ROCK : n1 < 0.7 ? F_RESIN : F_RESIN2;
      if (r >= 0 && nests.has(r) && hh(vx >> 1, vy >> 1, 3) < 0.35) c = F_PLATE;
      for (const [cx, cy] of clutchV) if (Math.hypot(vx - cx, vy - cy) < 9 + n1 * 3) c = F_SLICK;
      if (far[v] <= 1) c = F_EDGE;
      if (crystal && Math.abs(vnoise(vx, vy, 11, hv.capSeed + 3) - 0.5) < 0.012) c = R_VEIN;
      else if (n2 < 0.006) c = F_GLOW;
      const dd = Math.hypot(vx - hx, vy - hy);
      if (dd < 14 + n1 * 6 && n2 < 0.8 - dd / 30) c = F_DAY;
      put(fl, vx, vy, 0, F_ROCK);
      put(fl, vx, vy, 1, c);
      // Rubble and resin lumps at the foot of the rock.
      if (far[v] === 1 && n2 > 0.86) put(pr, vx, vy, 2, n1 < 0.5 ? P_RUBBLE : R_RESIN);
      if (far[v] === 1 && n2 > 0.95) put(pr, vx, vy, 3, P_RUBBLE);
    }
  // Spires: crystal on crystal worlds, stalagmites elsewhere.
  for (const i of hv.pillars) {
    const cx = (i % W) * TILE + 3, cy = ((i / W) | 0) * TILE + 3, k = hh(i, 7, hv.capSeed);
    const top = 9 + Math.round(k * 5);
    for (let z = 2; z <= top; z++) {
      const rr = (crystal ? 2.4 : 2.8) * (1 - (z - 2) / (top - 1)) + 0.5;
      for (let y = -3; y <= 3; y++)
        for (let x = -3; x <= 3; x++) {
          const ex = crystal ? Math.max(Math.abs(x), Math.abs(y) * 0.8) : Math.hypot(x, y);
          if (ex <= rr) put(pr, cx + x, cy + y, z, crystal && z >= top - 2 ? P_TIP : P_SPIRE);
        }
    }
  }
  const colors = [
    p.rock, mixC(p.rock, p.rock2, 0.6), mixC(p.rock, 0x000000, 0.25), mixC(p.rock2, p.resin2, 0.3), p.vein, p.resin, p.resin2, p.chitin,
    mixC(p.rock, 0x000000, 0.4), mixC(p.rock, p.rock2, 0.4), p.glow, mixC(p.day, p.resin2, 0.45), mixC(p.rock2, p.resin, 0.3),
    crystal ? mixC(p.vein, p.rock2, 0.55) : mixC(p.rock2, 0x8a7a6a, 0.3), p.vein, mixC(p.resin2, p.glow, 0.25), mixC(p.resin, p.rock, 0.35),
  ];
  const mk = (list: StackCanvas[], tag: string): (StackModel | null)[] =>
    list.map((c, i) => (c.data.some((v) => v !== 0) ? new StackModel(`hive-${tag}${i}`, c, { colors, emissive: CAVE_EMISSIVE, pivot: [V / 2, V / 2, 0] }) : null));
  return { floor: mk(fl, 'f'), walls: mk(wl, 'w'), props: mk(pr, 'p'), nx, ny };
}

function mixC(a: number, b: number, t: number): number {
  const ch = (s: number): number => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
