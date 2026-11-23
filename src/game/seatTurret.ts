/**
 * The turret a gunner sits in, seen from its own seat (docs/views-3d.md).
 *
 * The turrets on a hull are tiny sprite stacks (9 x 13 x 5 texels: weapons.ts), right from a
 * hundred units off and a handful of squares from on top of one. The gunner's own turret is
 * swapped for these: the same shapes in the same places, FINE times finer, in three pieces that
 * move separately. The tub is bolted to the deck (a parapet, and an azimuth ring overhead on two
 * posts in the gun's dead sector), so it sweeps past as the view pans; the gun house (base, dome,
 * the collar behind the gunner) turns with the turret; the barrels turn with it and slide back when
 * they fire. They are half as long again as the stock turret's, so that from the gunner's eye they run
 * out to the middle of the view and the foresight at the muzzle sits just under what is being shot
 * at. All in the stock turret's texel units, pivot on the mount.
 */
import { StackCanvas, StackModel } from '../render/stack';
import type { WeaponSpec } from './weapons';

/** How many of these models' texels make one of the stock turret's. */
export const FINE = 8;
/** The gunner's eye above the mount and behind its axis (along the view), in stock turret texels: over the dome, looking down the barrels. */
export const EYE_UP = 5.2, EYE_BACK = 1.5;

const METAL = [0x9aa0ac, 0x6a707c, 0x3a3e48, 0x23262e];
// Palette: four metals, the weapon's glow, the race's trim, and the trim lit (the foresight's bead, the ring's marks).
const GLOW = 4, TRIM = 5, LIT = 6;
/** How far the seat's barrels reach from the mount (stock texels; the stock turret's reach 6.5). */
const LONG = 9.5;

/** Paint a grid by a function of stock-texel coordinates relative to the pivot (centre, on the deck). */
function carve(half: number, back: number, fwd: number, top: number, fn: (u: number, v: number, w: number) => number): { c: StackCanvas; pivot: [number, number, number] } {
  const c = new StackCanvas(Math.ceil(half * 2 * FINE), Math.ceil((back + fwd) * FINE), Math.ceil(top * FINE));
  for (let z = 0; z < c.sz; z++)
    for (let y = 0; y < c.sy; y++)
      for (let x = 0; x < c.sx; x++) {
        const col = fn((x + 0.5) / FINE - half, (y + 0.5) / FINE - back, (z + 0.5) / FINE);
        if (col >= 0) c.data[(z * c.sy + y) * c.sx + x] = col + 1;
      }
  return { c, pivot: [half * FINE, back * FINE, 0] };
}

/** Where a seat turret's shots leave it: each muzzle across, along and up from the mount (stock texels). */
export function muzzles(kind: WeaponSpec['turret']): [number, number, number][] {
  return kind === 'twin' ? [[-2, LONG, 2.6], [2, LONG, 2.6]] : kind === 'heavy' ? [[0, LONG - 1, 2.1]] : kind === 'gun' ? [[0, LONG, 2.3]] : [[-1.4, 2.6, 2.3], [1.4, 2.6, 1.3]];
}

export interface SeatTurret {
  /** Bolted to the deck: its yaw is the hull's heading plus the mount's arc centre. */
  tub: StackModel;
  /** Turns with the turret. */
  house: StackModel;
  /** Turns with the turret, and recoils along its bearing (null: a launcher has none). */
  barrels: StackModel | null;
}

const built = new Map<string, SeatTurret>();

/** The seat's turret for a weapon's turret kind, trimmed in a colour (0xRRGGBB) and glowing in the weapon's. */
export function seatTurret(kind: WeaponSpec['turret'], trim: number, glow: number): SeatTurret | null {
  if (kind === 'none') return null;
  const key = `${kind}:${trim}:${glow}`;
  const hit = built.get(key);
  if (hit) return hit;
  const colors = [...METAL, glow, trim, trim];
  const mk = (name: string, g: { c: StackCanvas; pivot: [number, number, number] }): StackModel =>
    new StackModel(`seat_${name}_${key}`, g.c, { colors, emissive: [GLOW, LIT], pivot: g.pivot });
  const TAU = Math.PI * 2;
  /** How far (radians) a bearing is from the nearest of `n` evenly spaced spokes. */
  const spoke = (u: number, v: number, n: number): number => { const a = (Math.atan2(u, v) + TAU) % TAU, s = TAU / n; return Math.abs(a - Math.round(a / s) * s); };

  // The tub: a ribbed parapet below the barrels' sweep, and the azimuth ring above the gunner's head with a
  // mark every 15 degrees (a long lit one every 45), held up by two posts behind, where the gun cannot point.
  const tub = mk('tub', carve(5.4, 5.4, 5.4, 7.2, (u, v, w) => {
    const r = Math.hypot(u, v);
    if (w < 1.3 && r > 4.6 && r < 5.25) {
      const rib = spoke(u, v, 12) * r < 0.22;
      if (rib) return w > 1.15 ? 0 : 2;
      if (w < 1.1 && r > 4.72 && r < 5.12) return w > 0.95 ? 0 : 1;
      return -1;
    }
    if (r > 4.66 && r < 5.16) {
      if (w > 6.6 && w < 6.94) return w > 6.84 ? 2 : 1;
      const long = spoke(u, v, 8) * r < 0.11, short = spoke(u, v, 24) * r < 0.08;
      if (long && w > 6.15 && w <= 6.6) return LIT;
      if (short && w > 6.4 && w <= 6.6) return TRIM;
      // The posts, 145 degrees either side of the arc's centre (the model's +y).
      const a = Math.abs(Math.atan2(u, v));
      if (Math.abs(a - 2.53) * r < 0.2 && w <= 6.6) return (Math.floor(w * 2) & 3) === 0 ? 3 : 2;
    }
    return -1;
  }));

  const launcher = kind === 'launcher';
  const house = mk('house', carve(4, 4, 4, 4.2, (u, v, w) => {
    const r = Math.hypot(u, v);
    if (launcher) {
      // A box of four tubes, their mouths glowing, with the gunner's hatch on its lid.
      if (Math.abs(u) < 3.5 && v > -3.5 && v < 2.6 && w < 3) {
        if (v > 2.2 && w > 0.9 && w < 2.7 && Math.hypot(Math.abs(u) - 1.4, (w > 1.8 ? w - 2.3 : w - 1.3)) < 0.36) return GLOW;
        return w > 2.8 ? 0 : (Math.abs(Math.abs(u) - 1.75) < 0.07 || Math.abs(v + 0.4) < 0.07) ? 3 : 1;
      }
      if (r > 1.25 && r < 1.6 && v < -0.3 && w >= 3 && w < 3.4) return w > 3.28 ? TRIM : 2;
      return -1;
    }
    if (r < 3.6 && w < 0.7) return 2;
    const d = (u / 3.2) ** 2 + (v / 3.2) ** 2 + ((w - 1.3) / 1.7) ** 2;
    if (d <= 1 && w >= 0.5) {
      // Plates on the dome: a seam every 45 degrees and one round its shoulder.
      if (d > 0.82 && (spoke(u, v, 8) * r < 0.06 || Math.abs(w - 1.9) < 0.06)) return 3;
      return w >= 2.3 ? 0 : 1;
    }
    // The collar behind the gunner (open ahead: nothing of the house stands between the eye and the barrels).
    if (r > 1.25 && r < 1.6 && v < -0.3 && w > 2.6 && w < 3.4) return w > 3.28 ? TRIM : 2;
    // The mantlet the barrels come out of.
    if (kind !== 'twin' && Math.abs(u) < (kind === 'heavy' ? 1.5 : 1.1) && v > 2.5 && v < 3.4 && w > 0.9 && w < 2.95) return v > 3.28 ? 3 : 2;
    if (kind === 'twin' && Math.abs(Math.abs(u) - 2) < 0.62 && v > 0.4 && v < 1.9 && w > 1.8 && w < 3.2) return 2;
    // Between a pair of barrels, a foresight post on the dome's brow.
    if (kind === 'twin' && Math.abs(u) < 0.075 && Math.abs(v - 2.9) < 0.075 && w > 1.8 && w < 3.35) return w > 3.22 ? LIT : 3;
    return -1;
  }));

  const barrels = launcher ? null : mk('barrels', carve(4, 4, LONG + 0.2, 4.2, (u, v, w) => {
    if (kind === 'heavy') {
      // One fat barrel, its coils glowing toward the mouth.
      if (v < 2.9 || v > LONG - 1) return -1;
      const r = Math.hypot(u, w - 2.1);
      if (r > 0.95) return -1;
      if (v > LONG - 1.9) return r < 0.6 ? GLOW : 2;
      return (v * 2.2) % 1 < 0.22 && r > 0.7 ? GLOW : r > 0.8 ? 2 : 1;
    }
    const twin = kind === 'twin', axis = twin ? 2.6 : 2.3;
    const r = Math.hypot(twin ? Math.abs(u) - 2 : u, w - axis), R = twin ? 0.38 : 0.55;
    if (v < (twin ? 1.5 : 2.9) || v > LONG) return -1;
    // The foresight on a single barrel: a blade at the muzzle, its tip lit.
    if (!twin && Math.abs(u) < 0.075 && v > LONG - 1.2 && v < LONG - 0.9 && w > axis && w < axis + 0.95) return w > axis + 0.82 ? LIT : 3;
    // A sleeve at the root, the bare barrel, and a brake at the mouth with a dark bore.
    if (v < (twin ? 3.4 : 4.6)) return r < R * 1.5 ? ((v * 3) % 1 < 0.25 ? 3 : 2) : -1;
    if (v > LONG - 0.6) return r < R * 1.45 ? (r < R * 0.7 && v > LONG - 0.2 ? 3 : 1) : -1;
    return r < R ? (w - axis > R * 0.4 ? 0 : 1) : -1;
  }));

  const t = { tub, house, barrels };
  built.set(key, t);
  return t;
}
