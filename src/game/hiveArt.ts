/**
 * The hive's art (docs/planet-plan.md 3.2): the bugs on foot, painted in code like the crews in
 * boardingArt.ts (a FigureSet each: a crawl cycle, a rear-up attack pose and a dead pose, at FIG_SCALE),
 * and the cave's things: resin membranes in the necks, egg clutches, cocoons, the relic sealed in resin
 * and the glowing growths that light the dark.
 *
 * The bugs are the same species that fills the sky over a hive world (bugs.ts): grey-green chitin, a
 * yellow-green acid glow. The cave's resin and growths take the planet's colours (hivePalette).
 */
import { StackCanvas, StackModel } from '../render/stack';
import type { PlanetKind } from '../world/sector';
import { WALK_FRAMES, mixRGB, type FigureSet } from './boardingArt';

/** A hive world's cave colours: rock, resin, chitin floor plates, the glow of its growths and veins. */
export interface HivePalette {
  rock: number;
  rock2: number;
  resin: number;
  resin2: number;
  chitin: number;
  glow: number;
  vein: number;
  /** The daylight at the mouth. */
  day: number;
}

const PALETTES: Partial<Record<PlanetKind, HivePalette>> = {
  // LUMEN SHARD: violet resin over pale crystal, cyan veins, violet fungus.
  crystal: { rock: 0x1a1830, rock2: 0x2e2a4e, resin: 0x4a2466, resin2: 0x6e3a8e, chitin: 0x34283e, glow: 0xc47aff, vein: 0x7af0ff, day: 0xd8c8ff },
  toxic: { rock: 0x1a2014, rock2: 0x2c3420, resin: 0x3a4a1c, resin2: 0x5a6a26, chitin: 0x2a3020, glow: 0xb8ff40, vein: 0xe8ff6a, day: 0xe0f0b0 },
  lava: { rock: 0x1c1210, rock2: 0x34201a, resin: 0x4a1e14, resin2: 0x6e2c1a, chitin: 0x30201c, glow: 0xff8a30, vein: 0xffc040, day: 0xffd0a0 },
  ice: { rock: 0x16202c, rock2: 0x2a3a4e, resin: 0x2e4a5e, resin2: 0x4a6e86, chitin: 0x26303a, glow: 0x7af0ff, vein: 0xd8f8ff, day: 0xe8f4ff },
};
const PAL_ROCK: HivePalette = { rock: 0x1e1812, rock2: 0x362a1e, resin: 0x4a3018, resin2: 0x6e4820, chitin: 0x30281e, glow: 0xffb040, vein: 0xffe08a, day: 0xffe8c0 };

export function hivePalette(kind: PlanetKind): HivePalette {
  return PALETTES[kind] ?? PAL_ROCK;
}

// --------------------------------------------------------------------------------------------
// The bugs on foot
// --------------------------------------------------------------------------------------------

/** Bug crew types (Crew.type, after the ship's guard 0, heavy 1, officer 2). */
export const BUG_CRAWLER = 3, BUG_SPITTER = 4, BUG_GUARDIAN = 5, BUG_QUEEN = 6;

/** Bug figure palette indices. */
const B_DARK = 0, B_MID = 1, B_LIGHT = 2, B_BELLY = 3, B_EYE = 4, B_ACID = 5, B_JAW = 6, B_PLATE = 7, B_ICHOR = 8, B_SAC = 9;
const BUG_COLORS = [0x34443a, 0x5a7e60, 0x8eb06c, 0xb4ceb8, 0xfff27a, 0xd8ff6a, 0x1a1a14, 0xa8c48a, 0x6a9a3a, 0xb8ff4a];

/** Bug canvases (texels, at FIG_SCALE): x across, y forward, z up; the pivot sits in the middle. */
const BW = 40, BD = 44, BH = 24;

/** A round-ended 3D stroke of radius r from one point to another. */
function seg(c: StackCanvas, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r: number, col: number): void {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0, z1 - z0) * 2));
  for (let k = 0; k <= n; k++) {
    const t = k / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, z = z0 + (z1 - z0) * t;
    if (r <= 0.6) c.set(x, y, z, col);
    else c.ellipsoid(x, y, z, r, r, r, col);
  }
}

interface BugSpec {
  /** Body half-width, abdomen length, and how tall it stands. */
  w: number;
  len: number;
  h: number;
  /** A front crest plate (the guardian's armour), a raised acid sac (the spitter), a crown (the queen). */
  crest: boolean;
  sac: boolean;
  crown: boolean;
}

const SPECS: Record<number, BugSpec> = {
  [BUG_CRAWLER]: { w: 4, len: 7, h: 5, crest: false, sac: false, crown: false },
  [BUG_SPITTER]: { w: 4, len: 7, h: 5, crest: false, sac: true, crown: false },
  [BUG_GUARDIAN]: { w: 6, len: 8, h: 7, crest: true, sac: false, crown: false },
  [BUG_QUEEN]: { w: 6, len: 9, h: 7, crest: true, sac: true, crown: true },
};

/**
 * One frame of a bug: frame 0 standing, 1..WALK_FRAMES the crawl (a tripod gait: three legs down while
 * the other three swing through), 'up' rearing to strike, 'dead' on its back with its legs curled.
 */
function bug(name: string, type: number, frame: number, pose: '' | 'up' | 'dead'): StackModel {
  const s = SPECS[type] ?? SPECS[BUG_CRAWLER];
  const c = new StackCanvas(BW, BD, BH);
  const cx = BW / 2, cy = BD / 2;
  const dead = pose === 'dead', up = pose === 'up';
  const ph = frame > 0 ? ((frame - 1) / WALK_FRAMES) * Math.PI * 2 : 0;
  // Body: abdomen behind, thorax, head forward. Rearing lifts the front; dead lies flat, belly up.
  const bz = dead ? 2.5 : s.h;
  const lift = up ? 5 : 0;
  const abY = cy - s.len * 0.75, thY = cy + 2, hdY = cy + 2 + s.w + 1.5;
  const bob = frame > 0 ? Math.abs(Math.sin(ph)) * 0.6 : 0;
  // The abdomen: banded chitin plates on top (or the pale belly, dead).
  c.ellipsoid(cx, abY, bz + bob + (s.sac && !dead ? 1 : 0), s.w + 1.5, s.len, s.h * (dead ? 0.5 : 0.8), (_x, y, z) => {
    if (dead) return z > bz ? B_BELLY : B_MID;
    if (z < bz - 1) return B_DARK;
    return (Math.floor(y) & 3) === 0 ? B_PLATE : y < abY - s.len * 0.6 ? B_LIGHT : B_MID;
  });
  if (s.sac && !dead) {
    // The acid sac rides high on the abdomen, glowing through its skin; striking, it swings forward over the head.
    const sy = up ? abY + 6 : abY - 1, sz = up ? bz + s.h + 5 : bz + s.h * 0.9;
    c.ellipsoid(cx, sy, sz, s.w * 0.9, s.w + 1, s.w * 0.9, (x, y, z) => ((Math.floor(x + y + z) & 3) === 0 ? B_ACID : B_SAC));
  }
  c.ellipsoid(cx, thY, bz + lift * 0.5 + bob, s.w, s.w + 0.5, s.h * 0.65, (_x, _y, z) => (dead ? B_BELLY : z > bz + lift * 0.5 + 1 ? B_LIGHT : B_MID));
  const hz = bz + lift + bob;
  c.ellipsoid(cx, hdY, hz, s.w * 0.75, s.w * 0.7, s.h * 0.55, dead ? B_MID : B_DARK);
  if (!dead) {
    // Eyes, and the jaws (wide open when it strikes).
    c.set(cx - 2, hdY + s.w * 0.55, hz + 1, B_EYE);
    c.set(cx + 1, hdY + s.w * 0.55, hz + 1, B_EYE);
    const spread = up ? 3 : 1.2;
    for (const side of [-1, 1]) {
      seg(c, cx + side * 1.5, hdY + s.w * 0.6, hz - 1, cx + side * (1.5 + spread), hdY + s.w * 0.6 + 4, hz - 1 + (up ? 1 : 0), 0.5, B_JAW);
      seg(c, cx + side * (1.5 + spread), hdY + s.w * 0.6 + 4, hz - 1 + (up ? 1 : 0), cx + side * 0.8, hdY + s.w * 0.6 + 6, hz - 1, 0.5, B_JAW);
    }
    // Antennae.
    for (const side of [-1, 1]) seg(c, cx + side, hdY + 1, hz + 2, cx + side * 4, hdY + 4, hz + 6, 0.5, B_LIGHT);
  }
  if (s.crest && !dead) {
    // The guardian's armour: a broad plate over its head and shoulders, the face of the bug that bullets glance off.
    c.ellipsoid(cx, hdY - 1, hz + 2, s.w + 3, 2, s.h * 0.8, (_x, _y, z) => (z > hz + s.h * 0.5 ? B_LIGHT : B_PLATE));
    for (const side of [-1, 1]) seg(c, cx + side * (s.w + 2), hdY - 1, hz + 3, cx + side * (s.w + 5), hdY + 1, hz + 7, 0.7, B_LIGHT);
  }
  if (s.crown && !dead) for (let k = -2; k <= 2; k++) seg(c, cx + k * 2, hdY - 2, hz + s.h, cx + k * 3, hdY - 3 - Math.abs(k), hz + s.h + 5 - Math.abs(k), 0.6, B_EYE);
  // Legs: three pairs off the thorax. A tripod gait: legs 0 and 2 on one side swing with leg 1 on the other.
  const legY = [thY - 3, thY, thY + 3];
  for (let k = 0; k < 3; k++)
    for (const side of [-1, 1]) {
      const grp = (k + (side < 0 ? 0 : 1)) & 1;
      const swing = frame > 0 ? Math.sin(ph + grp * Math.PI) : 0;
      const raise = frame > 0 ? Math.max(0, Math.cos(ph + grp * Math.PI)) * 2.5 : 0;
      const spread = (k - 1) * 4;
      const ax = cx + side * s.w * 0.8, ay = legY[k], az = bz + (k === 2 ? lift * 0.6 : lift * 0.3);
      if (dead) {
        // Curled up toward the sky.
        const kx = cx + side * (s.w + 4), kz = bz + 6;
        seg(c, ax, ay, az, kx, ay + spread * 0.5, kz, 0.6, B_DARK);
        seg(c, kx, ay + spread * 0.5, kz, cx + side * (s.w + 1), ay + spread * 0.6, kz + 3, 0.5, B_DARK);
        continue;
      }
      const reach = s.w + 7 + (type === BUG_GUARDIAN || type === BUG_QUEEN ? 2 : 0);
      const fy = ay + spread * 1.4 + swing * 3;
      // Rearing: the front pair lifts off the ground, raking the air.
      const fz = up && k === 2 ? bz + 8 : raise;
      const kx = cx + side * (s.w + 4), ky = ay + spread * 0.8 + swing * 1.5, kz = bz + 3 + (up && k === 2 ? 4 : 0);
      seg(c, ax, ay, az, kx, ky, kz, 0.6, B_MID);
      seg(c, kx, ky, kz, cx + side * reach, fy + (up && k === 2 ? 4 : 0), fz, 0.5, B_DARK);
    }
  if (dead) {
    // A splash of ichor under it.
    c.layer(0, (x, y) => {
      const d = ((x - cx) / (s.w + 7)) ** 2 + ((y - cy) / (s.len + 6)) ** 2;
      return d < 1 && ((x * 7 + y * 13) % 5 !== 0) ? B_ICHOR : -1;
    });
  }
  return new StackModel(name, c, { colors: BUG_COLORS, emissive: [B_EYE, B_ACID, B_SAC], pivot: [cx, cy, 0] });
}

const bugSets = new Map<number, FigureSet>();

/** Every pose of one bug type (BUG_CRAWLER ... BUG_QUEEN): walk[0] standing, the crawl, up (striking), dead. Cached. */
export function buildBugSet(type: number): FigureSet {
  let f = bugSets.get(type);
  if (f) return f;
  const name = `bug-${type}`;
  const walk = [bug(`${name}-0`, type, 0, '')];
  for (let k = 1; k <= WALK_FRAMES; k++) walk.push(bug(`${name}-${k}`, type, k, ''));
  f = { walk, up: bug(`${name}-up`, type, 0, 'up'), dead: bug(`${name}-dead`, type, 0, 'dead') };
  bugSets.set(type, f);
  return f;
}

// --------------------------------------------------------------------------------------------
// The cave's things (deck voxels, drawn at scale 1)
// --------------------------------------------------------------------------------------------

/**
 * A resin membrane: one leaf of it (3 wide, 2 deep, 9 tall, like a door leaf, meeting edge at +x), two
 * leaves to a neck. Sealed ones are darker and veined with the glow of the nest that holds them.
 */
export function buildMembrane(p: HivePalette, sealed: boolean): StackModel {
  const c = new StackCanvas(3, 2, 9);
  c.fill((x, y, z) => ((x * 3 + z * 5 + y) % 7 === 0 ? 2 : (x + z) % 4 === 0 ? 1 : 0));
  c.box(2, 0, 0, 2, 1, 8, 1);
  return new StackModel(sealed ? 'membrane-sealed' : 'membrane', c, {
    colors: sealed ? [mixRGB(p.resin, 0x000000, 0.3), p.resin, p.glow] : [p.resin2, mixRGB(p.resin2, 0xffffff, 0.2), mixRGB(p.glow, p.resin2, 0.5)],
    emissive: [2],
    pivot: [1.5, 1, 0],
  });
}

/** The resin rim round a neck, on the rock either side (where a ship's door has its lamps): glowing while sealed, torn once burst. */
export function buildMembraneRim(p: HivePalette, state: 'sealed' | 'shut' | 'torn'): StackModel {
  const c = new StackCanvas(14, 3, 3);
  for (const x0 of [0, 10]) {
    c.box(x0, 0, 0, x0 + 3, 2, 1, 0);
    if (state !== 'torn') c.box(x0 + 1, 1, 2, x0 + 2, 1, 2, 1);
  }
  if (state === 'torn') { c.set(4, 1, 0, 0); c.set(9, 1, 0, 0); }
  return new StackModel(`rim-${state}`, c, {
    colors: [p.resin, state === 'sealed' ? 0xff4a8a : mixRGB(p.glow, p.resin, 0.4)],
    emissive: [1],
    pivot: [7, 1.5, 0],
  });
}

/** An egg clutch: a mound of resin with a ring of eggs; burst, the shells lie split in a pool. */
export function buildClutch(p: HivePalette, burst: boolean): StackModel {
  const c = new StackCanvas(8, 8, 7);
  const RES = 0, EGG = 1, VEIN = 2, GOO = 3, SHELL = 4;
  c.ellipsoid(3.5, 3.5, 0, 4, 4, 1.6, RES);
  const eggs: [number, number][] = [[2, 2], [5, 2], [2, 5], [5, 5], [3.5, 3.5]];
  for (const [x, y] of eggs) {
    if (burst) {
      c.ellipsoid(x, y, 1, 1.4, 1.4, 1, GOO);
      c.set(x - 1, y, 2, SHELL);
      c.set(x + 1, y + 1, 2, SHELL);
    } else c.ellipsoid(x, y, x === 3.5 ? 4 : 3, 1.5, 1.5, 2.2, (xx, yy, z) => ((xx + yy + z) % 3 === 0 ? VEIN : EGG));
  }
  return new StackModel(burst ? 'clutch-burst' : 'clutch', c, {
    colors: [p.resin, 0xd8d0a8, p.glow, 0x9ae84a, 0xa8a080],
    emissive: burst ? [GOO] : [VEIN],
    pivot: [4, 4, 0],
  });
}

/** A cocoon on the wall (front toward +y, like a locker): something wrapped in resin. Split open once looted. */
export function buildCocoon(p: HivePalette, open: boolean): StackModel {
  const c = new StackCanvas(5, 7, 9);
  const RES = 0, RES2 = 1, DARK = 2, GLINT = 3;
  c.ellipsoid(2, 2.5, 4.5, 2.4, 2.6, 4.4, (_x, y, z) => ((y + z * 2) % 5 === 0 ? RES2 : RES));
  if (open) {
    c.ellipsoid(2, 3.5, 4.5, 1.5, 2, 3.4, -1);
    c.box(1, 1, 2, 3, 2, 6, DARK);
  } else c.set(2, 5, 6, GLINT);
  return new StackModel(open ? 'cocoon-open' : 'cocoon', c, {
    colors: [p.resin, p.resin2, 0x0c0a10, mixRGB(p.glow, 0xffffff, 0.3)],
    emissive: open ? [] : [GLINT],
    pivot: [2.5, 2, 0],
  });
}

/** The relic sealed in resin at the heart of the hive (a mound with something glowing in it); `freed`: the hollow it leaves. */
export function buildRelic(p: HivePalette, freed: boolean): StackModel {
  const c = new StackCanvas(11, 11, 9);
  const RES = 0, RES2 = 1, CASE = 2, LIGHT = 3, VEIN = 4;
  c.ellipsoid(5, 5, 0, 5.2, 5.2, 6, (x, y, z) => ((x * 2 + y + z) % 6 === 0 ? VEIN : (z & 1) ? RES2 : RES));
  if (freed) c.ellipsoid(5, 5, 5, 2.6, 2.6, 4, -1);
  else {
    // A battered case in the resin, its light still on.
    c.box(4, 3, 3, 6, 7, 6, CASE);
    c.box(5, 4, 7, 5, 6, 7, LIGHT);
    c.set(5, 7, 5, LIGHT);
  }
  return new StackModel(freed ? 'relic-freed' : 'relic', c, {
    colors: [p.resin, p.resin2, 0x3a3e48, 0xffe070, p.glow],
    emissive: [LIGHT, VEIN],
    pivot: [5.5, 5.5, 0],
  });
}

/**
 * A charging node (charge.ts): a cluster of crystal grown against the rock, lit from inside by the beacon's
 * light the bugs feed on; a boarder holds USE at it to draw on it. `lit` 0..3: how bright its heart is
 * (rising as a battery fills, or as it comes back up); `ready` false: drawn down, its shards dark.
 */
export function buildChargeNode(p: HivePalette, lit: number, ready: boolean): StackModel {
  const c = new StackCanvas(9, 7, 14);
  const ROOT = 0, SHARD = 1, CORE = 2, HOT = 3;
  // A root of resin on the floor, the tall middle crystal, two leaning shards.
  c.ellipsoid(4, 2, 0.5, 3.6, 2.4, 1.4, ROOT);
  c.cone(4, 2, 0, 13, 1.9, 0.2, (_x, _y, z) => (z >= 3 && z <= 2 + lit * 3 ? (z >= lit * 3 ? HOT : CORE) : SHARD));
  c.cone(1.6, 3, 0, 8, 1.1, 0.15, (_x, _y, z) => (lit >= 2 && z >= 3 && z <= 5 ? CORE : SHARD));
  c.cone(6.6, 3.5, 0, 7, 1, 0.15, (_x, _y, z) => (lit >= 3 && z >= 2 && z <= 4 ? CORE : SHARD));
  const glow = ready ? p.vein : mixRGB(p.vein, p.rock, 0.55);
  return new StackModel(`node-${ready ? 'r' : 'c'}${lit}`, c, {
    colors: [mixRGB(p.resin, p.rock2, 0.4), mixRGB(glow, p.rock2, ready ? 0.45 : 0.7), glow, mixRGB(glow, 0xffffff, ready ? 0.55 : 0.2)],
    emissive: ready ? [SHARD, CORE, HOT] : [CORE, HOT],
    pivot: [4.5, 2.5, 0],
  });
}

/** A glowing growth on the rock: fungus caps, or (crystal worlds) a cluster of lit crystal. */
export function buildGrowth(p: HivePalette, crystal: boolean, k: number): StackModel {
  const c = new StackCanvas(5, 5, 5);
  const STALK = 0, CAP = 1, HOT = 2;
  if (crystal) {
    c.cone(2, 2, 0, 4, 1.2, 0.2, (_x, _y, z) => (z >= 3 ? HOT : CAP));
    c.cone(k & 1 ? 0.8 : 3.2, 1, 0, 2, 0.8, 0.1, CAP);
  } else {
    seg(c, 2, 2, 0, 2, 2, 2, 0.5, STALK);
    c.ellipsoid(2, 2, 3, 2, 2, 1, (_x, _y, z) => (z >= 3 ? HOT : CAP));
    if (k & 1) c.ellipsoid(4, 1, 1, 0.9, 0.9, 0.7, CAP);
  }
  return new StackModel(`growth-${crystal ? 'c' : 'f'}${k & 1}`, c, {
    colors: [mixRGB(p.rock2, p.resin, 0.5), p.glow, mixRGB(p.glow, 0xffffff, 0.45)],
    emissive: [CAP, HOT],
    pivot: [2.5, 2.5, 0],
  });
}
