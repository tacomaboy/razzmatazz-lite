/**
 * Sprite-stack art for the boarding mode: the pilot and crew figures (walk frames,
 * hands-up and dead poses), sliding door panels and their lock lamps, the five
 * ship-system machines in intact and wrecked form, lockers and medkits. Everything
 * is painted in code and tinted with the boarded race's palette.
 */
import { StackCanvas, StackModel } from '../render/stack';
import { hex } from '../render/color';

/** A race's ship-interior palette (copied from STYLES in ui/cockpit.ts): hull ramp dark to light, trim, glow, screen, motif. */
export interface RaceStyle {
  ramp: number[];
  trim: number;
  glow: number;
  screen: number;
  motif: string;
}

export const STYLES: RaceStyle[] = [
  { ramp: [0x5a4a34, 0x9a8a68, 0xcfc3a4, 0xf2eadb], trim: 0xf2c14e, glow: 0xffb850, screen: 0x24180a, motif: 'sun' }, // Helios
  { ramp: [0x101018, 0x1e1e28, 0x30303e, 0x4c4c5e], trim: 0x8a8aa6, glow: 0xb8d4f0, screen: 0x080a12, motif: 'slit' }, // Nadir
  { ramp: [0x24080c, 0x461018, 0x701c26, 0xa83434], trim: 0xff8a3a, glow: 0xffb030, screen: 0x180406, motif: 'chitin' }, // Vex
  { ramp: [0x34302a, 0x544c42, 0x786c5e, 0x9a8e7e], trim: 0xc89a4a, glow: 0x4ad8e0, screen: 0x08181a, motif: 'rivet' }, // Ossar
  { ramp: [0x1e1028, 0x341e48, 0x52366e, 0x74558e], trim: 0x58e8b0, glow: 0x58e8b0, screen: 0x08180f, motif: 'vine' }, // Thyren
  { ramp: [0x142240, 0x23406e, 0x3e64a6, 0x7eaaf4], trim: 0xd8ecff, glow: 0x6ff3ff, screen: 0x061226, motif: 'facet' }, // Kaelos
  { ramp: [0x281c12, 0x46301e, 0x664628, 0x886640], trim: 0xe0743a, glow: 0xffb040, screen: 0x120a04, motif: 'patch' }, // Morvak
  { ramp: [0x200c1a, 0x38182e, 0x582844, 0x7a3a5a], trim: 0xf0d080, glow: 0xf0e2c0, screen: 0x160c16, motif: 'deco' }, // Dreyne
  { ramp: [0x5e6c6c, 0x92a2a2, 0xc4d2d0, 0xecf4f2], trim: 0x5af0d0, glow: 0x5af0d0, screen: 0x08201c, motif: 'hex' }, // Ixara
];

/** Blend two 0xRRGGBB colours (t = 0 gives a, 1 gives b). */
export function mixRGB(a: number, b: number, t: number): number {
  const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/** Scale a 0xRRGGBB colour's brightness (clamped). */
export function scaleRGB(a: number, f: number): number {
  const ch = (s: number) => Math.min(255, Math.round(((a >> s) & 255) * f));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/** Particle colour ramp from 0xRRGGBB stops. */
const ramp = (...c: number[]) => Uint32Array.from(c.map(hex));
export const FX_FIRE = ramp(0xffffff, 0xfff3b0, 0xffd04a, 0xff8a2e, 0xd8432b, 0x7a3a33, 0x4a4040);
export const FX_SMOKE = ramp(0x6a6a7c, 0x55556a, 0x444456, 0x34343f, 0x26262e);
export const FX_SPARK = ramp(0xffffff, 0xfff0a0, 0xffb040);
export const FX_GOLD = ramp(0xffffff, 0xfff4c0, 0xffd06a, 0xffa040);
export const FX_RED = ramp(0xffffff, 0xffb0a0, 0xff5040, 0xb02020);
/** Energy bolts (the arc rifle): blue-white. */
export const FX_ARC = ramp(0xffffff, 0xd8f4ff, 0x7ad0ff, 0x4060ff);
export const FX_HEAL = ramp(0xffffff, 0xb0ffc0, 0x5af07a, 0x2a9a4a);
export const FX_DEBRIS = ramp(0x8a8a96, 0x6a6a76, 0x4a4a54, 0x34343c);

// --------------------------------------------------------------------------------------------
// Figures
// --------------------------------------------------------------------------------------------

/**
 * Figures are painted at twice the deck's resolution: drawn at this scale one of their texels is
 * half a voxel, about one screen pixel, so faces, helmets and guns get real detail.
 */
export const FIG_SCALE = 0.5;
/**
 * How big the people are against the deck: two thirds of the scale they are painted for, so a figure stands
 * about as tall as the walls and a room has space around the people in it. Texels land at two thirds of a
 * screen pixel, but every splat is at least a pixel, so the silhouettes stay solid.
 */
export const FIG_SIZE = 2 / 3;
/** The scale people (figures, their rings and shadows) are drawn at; props keep FIG_SCALE. */
export const PERSON_SCALE = FIG_SCALE * FIG_SIZE;
/** Frames in a walk cycle: FigureSet.walk[1..WALK_FRAMES] (walk[0] is standing). */
export const WALK_FRAMES = 8;
/** World distance one full walk cycle (two strides) covers. */
export const STRIDE = 15 * FIG_SIZE;

/** Colours and build of one kind of figure. */
export interface Look {
  boot: number;
  suit: number;
  armor: number;
  helm: number;
  /** Second helmet / head tone (crests, chitin bands, hair, facets). */
  helm2: number;
  pad: number;
  trim: number;
  visor: number;
  gun: number;
  /** Muzzle emitter. */
  glow: number;
  mark: number;
  pack: number;
  /** Bare skin or face. */
  skin: number;
  /** Lit eyes, lenses and visor bands. */
  eye: number;
  /** Capes, coats, hoods and tendrils. */
  cloth: number;
  /** Head style: pilot, scav, or a race key (helios, nadir, vex, ossar, thyren, kaelos, morvak, dreyne, ixara). */
  head: string;
  bulky: boolean;
  officer: boolean;
}

/** Every model one figure needs: walk[0] standing, walk[1..WALK_FRAMES] the walk cycle, hands up, dead. */
export interface FigureSet {
  walk: StackModel[];
  up: StackModel;
  dead: StackModel;
}

/** Muzzle position in world units from the figure's foot (right, forward, up) for a gun type: 0 rifle, 1 heavy gun, 2 pistol. */
export function muzzleOffset(type: number): [number, number, number] {
  const m: [number, number, number] = type === 1 ? [1.75, 5.25, 7.75] : type === 2 ? [1.75, 3.75, 8.25] : [1.5, 5.25, 7.75];
  return [m[0] * FIG_SIZE, m[1] * FIG_SIZE, m[2] * FIG_SIZE];
}

const RACE_HEAD = ['helios', 'nadir', 'vex', 'ossar', 'thyren', 'kaelos', 'morvak', 'dreyne', 'ixara'];

/** How each race's crew look: armour, undersuit, head colours, eye light, cloth. */
const RACE_LOOK: { armor: number; suit: number; helm: number; helm2: number; visor: number; eye: number; skin: number; cloth: number; boot: number; pack: number }[] = [
  { armor: 0xf2eadb, suit: 0x7a6a4c, helm: 0xe8b848, helm2: 0xfff6e2, visor: 0x2a1c10, eye: 0xffd070, skin: 0xe0b088, cloth: 0xb83028, boot: 0x4a3a28, pack: 0xc8b890 }, // Helios: ivory armour, gold crested helms
  { armor: 0x3a3a4a, suit: 0x1e1e28, helm: 0xdcdce8, helm2: 0x8a8aa2, visor: 0x101018, eye: 0xbfe6ff, skin: 0xd0d0dc, cloth: 0x26262f, boot: 0x101018, pack: 0x4c4c5e }, // Nadir: pale helms on dark plate, a glowing visor band
  { armor: 0x8a2228, suit: 0x3a0c12, helm: 0xd8483e, helm2: 0x6a1820, visor: 0x24080c, eye: 0xffb030, skin: 0xa83434, cloth: 0x701c26, boot: 0x24080c, pack: 0x5a161e }, // Vex: red chitin heads, antennae, dark carapace
  { armor: 0x6e6254, suit: 0x4a4238, helm: 0xa4a29a, helm2: 0x66645e, visor: 0x1a1a1a, eye: 0x4ad8e0, skin: 0xa4a29a, cloth: 0x544c42, boot: 0x34302a, pack: 0x8a7a5a }, // Ossar: grey stone heads, brass-trimmed plate
  { armor: 0x2e2840, suit: 0x1a1426, helm: 0xb486e6, helm2: 0x7a52a6, visor: 0x1e1028, eye: 0x6af0b0, skin: 0xb486e6, cloth: 0x9a62c0, boot: 0x120c1a, pack: 0x3a2e52 }, // Thyren: violet heads and tendrils over dark hide
  { armor: 0x2a4880, suit: 0x16284a, helm: 0xb0e4ff, helm2: 0x5a8ee0, visor: 0x061226, eye: 0x6ff3ff, skin: 0xb0e4ff, cloth: 0x23406e, boot: 0x0e1a32, pack: 0x34548e }, // Kaelos: blue crystal heads on navy armour
  { armor: 0x5e5e3a, suit: 0x3e3424, helm: 0x8a6440, helm2: 0x5a4028, visor: 0x1a120a, eye: 0xffa040, skin: 0xc8a080, cloth: 0x8e6842, boot: 0x281c12, pack: 0x4a4a2c }, // Morvak: brown hoods, goggles, olive gear
  { armor: 0x7a3a5a, suit: 0x38182e, helm: 0x2a1420, helm2: 0x140810, visor: 0x160c16, eye: 0xfff0c0, skin: 0xead2d8, cloth: 0x5a2846, boot: 0x200c1a, pack: 0x582844 }, // Dreyne: plum coats, gilt, pale faces
  { armor: 0xc8d6d4, suit: 0x7a8a8a, helm: 0xfafffe, helm2: 0xb4c6c4, visor: 0x08201c, eye: 0x5af0d0, skin: 0xfafffe, cloth: 0xb4c6c4, boot: 0x4e5c5c, pack: 0xa8bab8 }, // Ixara: white domes, teal band
];

/** A boarded race's crewman of a type (0 guard, 1 heavy, 2 officer). */
export function crewLook(race: number, type: number): Look {
  const st = STYLES[race], r = RACE_LOOK[race];
  const heavy = type === 1, officer = type === 2;
  const mark = race === 0 ? 0xff5040 : race === 7 ? 0xf0d080 : mixRGB(st.trim, 0xffffff, 0.25);
  const armor = heavy ? mixRGB(r.armor, 0x5a6068, 0.42) : r.armor;
  return {
    boot: r.boot, suit: r.suit, armor, helm: heavy ? mixRGB(r.helm, 0x707880, 0.3) : r.helm, helm2: r.helm2, pad: officer ? mark : heavy ? mixRGB(armor, 0x30343c, 0.3) : mixRGB(armor, 0xffffff, 0.14),
    trim: st.trim, visor: r.visor, gun: 0x26282e, glow: 0xff4030, mark: officer ? mark : st.trim, pack: r.pack, skin: r.skin, eye: r.eye,
    cloth: officer ? (race === 0 ? 0xb83028 : race === 7 ? 0x3a1430 : mixRGB(r.cloth, mark, 0.35)) : r.cloth, head: RACE_HEAD[race], bulky: heavy, officer,
  };
}

/** Scavengers picking over a derelict: dull browns and greys, gas masks, one bright stolen-colour marking. */
export function scavLook(bulky: boolean, stolen: number): Look {
  return {
    boot: 0x2e2a26, suit: 0x4a4238, armor: bulky ? 0x5e6064 : 0x6a5a48, helm: bulky ? 0x6a6660 : 0x7a6a52, helm2: 0x3a342c, pad: bulky ? 0x4a4c50 : 0x56504a,
    trim: stolen, visor: 0x121216, gun: 0x26282e, glow: 0xff4030, mark: stolen, pack: 0x3e3830, skin: 0xa08060, eye: 0xc04030, cloth: 0x5a4a38,
    head: 'scav', bulky, officer: false,
  };
}

/**
 * The boarder: white hardsuit, gold pads and trim, a big cyan visor, cyan-lit pack. One of a boarding
 * party (`tint`, their pilot's colour) wears that colour where the single player wears gold.
 */
export function pilotLook(tint?: number): Look {
  const c = tint ?? 0xf2c14e;
  return {
    boot: 0x4a4e5c, suit: 0xb8bcc8, armor: 0xf4f6fa, helm: 0xffffff, helm2: c, pad: c, trim: c, visor: 0x203040, gun: 0x34384a,
    glow: 0xffe08a, mark: c, pack: 0xd8dce6, skin: 0xe0b088, eye: 0x6ff3ff, cloth: tint ?? 0x6ff3ff, head: 'pilot', bulky: false, officer: false,
  };
}

const F_BOOT = 0, F_SUIT = 1, F_ARMOR = 2, F_TRIM = 3, F_VISOR = 4, F_GUN = 5, F_GLOW = 6, F_MARK = 7, F_PACK = 8, F_DARK = 9, F_HELM = 10, F_PAD = 11;
const F_SKIN = 12, F_EYE = 13, F_HELM2 = 14, F_METAL = 15, F_CLOTH = 16, F_ARMOR2 = 17;

function figurePalette(k: Look): number[] {
  return [
    k.boot, k.suit, k.armor, k.trim, k.visor, k.gun, k.glow, k.mark, k.pack, 0x16181e, k.helm, k.pad,
    k.skin, k.eye, k.helm2, mixRGB(k.gun, 0xb0b8c8, 0.5), k.cloth, mixRGB(k.armor, 0x101018, 0.3),
  ];
}

/** Figure canvas (texels): x across, y forward, z up; the foot pivot sits at (11, 11). Big heads read best this small. */
const FW = 22, FD = 22, FH = 34;

/** One frame's posture: stride offset of the left foot (the right mirrors it), foot lifts, body bob. */
interface Pose {
  step: number;
  liftL: number;
  liftR: number;
  bob: number;
}

function posture(frame: number): Pose {
  if (frame <= 0) return { step: 0, liftL: 0, liftR: 0, bob: 0 };
  const a = ((frame - 1) / WALK_FRAMES) * Math.PI * 2;
  const s = Math.sin(a), c = Math.cos(a);
  return { step: Math.round(s * 3), liftL: c > 0.3 ? 1 : 0, liftR: c < -0.3 ? 1 : 0, bob: Math.abs(s) < 0.5 ? 1 : 0 };
}

/** A line of voxels between two points, `r` texels thick (0 = single). */
function seg(c: StackCanvas, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: number, r = 0): void {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0))) * 2);
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, z = z0 + (z1 - z0) * t;
    if (r <= 0) c.set(x, y, z, col);
    else c.box(Math.round(x), Math.round(y), Math.round(z), Math.round(x + r), Math.round(y + r), Math.round(z), col);
  }
}

/** Head and headgear for a style, on top of the neck (z0 = first head layer); the face looks along +y. Head block x 7..14, y 8..15. */
function paintHead(c: StackCanvas, k: Look, z0: number): void {
  const E = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, f: (x: number, y: number, z: number) => number) => c.ellipsoid(cx, cy, cz, rx, ry, rz, f);
  switch (k.head) {
    case 'pilot':
    default: {
      // Round hardsuit helmet, a wide cyan visor wrapping the front, a gold stripe over the crown, an antenna.
      E(10.5, 11.3, z0 + 3, 3.9, 3.9, 3.5, (x, y, z) => (y >= 13 && z >= z0 + 1 && z <= z0 + 4 && Math.abs(x - 10.5) < 3.4 ? F_EYE : (x === 10 || x === 11) && z >= z0 + 5 ? F_TRIM : F_HELM));
      c.box(6, 10, z0 + 2, 6, 12, z0 + 3, F_HELM2);
      c.box(15, 10, z0 + 2, 15, 12, z0 + 3, F_HELM2);
      c.box(14, 9, z0 + 5, 14, 9, z0 + 8, F_METAL);
      c.set(14, 9, z0 + 9, F_EYE);
      break;
    }
    case 'scav': {
      // A ragged hood over a gas mask: two dull lenses, a filter can at the chin, the hood hanging down the back.
      E(10.5, 11, z0 + 3, 4, 4.2, 3.7, (_x, y, z) => (y >= 14 && z <= z0 + 4 ? F_DARK : F_CLOTH));
      c.box(8, 15, z0 + 2, 9, 15, z0 + 3, F_EYE);
      c.box(12, 15, z0 + 2, 13, 15, z0 + 3, F_EYE);
      c.box(10, 15, z0, 11, 16, z0 + 1, F_METAL);
      c.box(8, 6, z0 - 5, 13, 7, z0 + 1, F_CLOTH);
      break;
    }
    case 'helios': {
      // Ivory helm with a dark T-slit, gold cheek guards and a tall gold crest from brow to nape.
      E(10.5, 11.5, z0 + 3, 3.7, 3.8, 3.4, (x, y, z) => (y >= 14 && ((z === z0 + 3 && x >= 8 && x <= 13) || ((x === 10 || x === 11) && z <= z0 + 3 && z >= z0 + 1)) ? F_VISOR : F_HELM));
      c.box(7, 13, z0, 7, 14, z0 + 2, F_HELM2);
      c.box(14, 13, z0, 14, 14, z0 + 2, F_HELM2);
      for (let y = 7; y <= 15; y++) {
        const h = y <= 8 ? 2 : y >= 14 ? 1 : y <= 11 ? 4 : 3;
        c.box(10, y, z0 + 6, 11, y, z0 + 6 + h, F_HELM2);
      }
      if (k.officer) c.box(10, 8, z0 + 10, 11, 11, z0 + 11, F_MARK);
      break;
    }
    case 'nadir': {
      // Pale skull helm, a glowing visor band right round the front and sides, a rebreather under it.
      E(10.5, 11.5, z0 + 3, 3.7, 3.8, 3.7, (x, y, z) => (z >= z0 + 2 && z <= z0 + 3 && y >= 10 ? F_EYE : z >= z0 + 6 && (x === 10 || x === 11) ? F_HELM2 : F_HELM));
      c.box(9, 15, z0, 12, 15, z0 + 1, F_DARK);
      c.box(10, 16, z0, 11, 16, z0 + 1, F_HELM2);
      if (k.officer) c.box(7, 9, z0 + 6, 14, 10, z0 + 6, F_MARK);
      break;
    }
    case 'vex': {
      // Insect head: a long red chitin skull banded dark, compound amber eyes, mandibles, swept-back antennae.
      E(10.5, 12.5, z0 + 2.6, 3.3, 4.5, 2.9, (_x, y, z) => ((y + z) % 3 === 0 ? F_HELM2 : F_HELM));
      c.box(7, 14, z0 + 2, 8, 15, z0 + 4, F_EYE);
      c.box(13, 14, z0 + 2, 14, 15, z0 + 4, F_EYE);
      seg(c, 9, 16, z0 + 1, 9.5, 18, z0, F_HELM2);
      seg(c, 12, 16, z0 + 1, 11.5, 18, z0, F_HELM2);
      seg(c, 9, 13, z0 + 5, 6, 6, z0 + 10, F_HELM2);
      seg(c, 12, 13, z0 + 5, 15, 6, z0 + 10, F_HELM2);
      c.set(6, 5, z0 + 10, F_EYE);
      c.set(15, 5, z0 + 10, F_EYE);
      if (k.officer) c.box(10, 10, z0 + 5, 11, 13, z0 + 6, F_MARK);
      break;
    }
    case 'ossar': {
      // A stone head sunk between the shoulders: a craggy block, heavy brow, two cyan eye slits.
      for (let z = z0 - 1; z <= z0 + 4; z++)
        for (let y = 9; y <= 15; y++)
          for (let x = 7; x <= 14; x++) {
            const corner = (x === 7 || x === 14) && (y === 9 || y === 15 || z === z0 + 4);
            if (corner && vh(x, y, z) < 0.7) continue;
            c.set(x, y, z, vh(x * 3, y, z) < 0.28 ? F_HELM2 : F_HELM);
          }
      c.box(7, 15, z0 + 3, 14, 16, z0 + 3, F_HELM2);
      c.box(8, 16, z0 + 2, 9, 16, z0 + 2, F_EYE);
      c.box(12, 16, z0 + 2, 13, 16, z0 + 2, F_EYE);
      c.box(9, 16, z0, 12, 16, z0, F_HELM2);
      if (k.officer) c.box(9, 10, z0 + 5, 12, 13, z0 + 5, F_MARK);
      break;
    }
    case 'thyren': {
      // Violet head, glowing eyes; tendrils sweep back off the crown down to the shoulders, more hang from the chin.
      E(10.5, 12, z0 + 3, 3.4, 3.6, 3.5, (x, y, z) => (y >= 14 && z >= z0 + 3 && z <= z0 + 4 && (x === 8 || x === 9 || x === 12 || x === 13) ? F_EYE : F_HELM));
      for (const [x, dz] of [[7, 0], [9, 1], [12, 1], [14, 0]] as const) {
        const ox = x < 10.5 ? -1 : 1;
        seg(c, x, 10, z0 + 5 + dz, x, 7, z0 + 4, F_CLOTH);
        seg(c, x, 7, z0 + 4, x + ox, 6, z0 - 3 - dz, F_CLOTH);
        c.set(x + ox, 6, z0 - 4 - dz, F_EYE);
      }
      seg(c, 10, 15, z0, 10, 16, z0 - 3, F_CLOTH);
      seg(c, 11, 15, z0, 11, 16, z0 - 3, F_CLOTH);
      if (k.officer) c.box(9, 10, z0 + 6, 12, 12, z0 + 6, F_MARK);
      break;
    }
    case 'kaelos': {
      // A faceted crystal for a head, shards rising out of it with lit tips, cyan light at its heart.
      for (let z = z0; z <= z0 + 6; z++) {
        const r = 3.6 - Math.abs(z - (z0 + 2.5)) * 0.6;
        for (let y = 7; y <= 16; y++)
          for (let x = 6; x <= 15; x++) {
            if (Math.abs(x - 10.5) + Math.abs(y - 11.5) * 0.9 > r + 1) continue;
            c.set(x, y, z, (x + y + z) % 3 === 0 ? F_HELM2 : F_HELM);
          }
      }
      for (const [x, y, h] of [[9, 10, 5], [12, 11, 6], [11, 14, 3], [8, 13, 3], [13, 9, 4]] as const) {
        c.box(x, y, z0 + 5, x, y, z0 + 4 + h, F_HELM);
        c.set(x, y, z0 + 5 + h, F_EYE);
      }
      c.box(10, 15, z0 + 2, 11, 15, z0 + 3, F_EYE);
      if (k.officer) c.box(9, 11, z0 + 6, 12, 12, z0 + 6, F_MARK);
      break;
    }
    case 'morvak': {
      // A deep brown hood draped down the back, the face in shadow, round orange goggles with brass rims, a scarf.
      E(10.5, 11, z0 + 3, 4, 4.2, 3.7, (_x, y, z) => (y >= 14 && z <= z0 + 4 ? F_DARK : F_CLOTH));
      c.box(8, 6, z0 - 5, 13, 7, z0 + 1, F_CLOTH);
      for (const x of [8, 12]) {
        c.box(x, 15, z0 + 2, x + 1, 15, z0 + 3, F_EYE);
        c.box(x, 14, z0 + 4, x + 1, 15, z0 + 4, F_TRIM);
      }
      c.box(8, 15, z0 - 1, 13, 15, z0, F_MARK);
      if (k.officer) c.box(9, 9, z0 + 6, 12, 12, z0 + 6, F_MARK);
      break;
    }
    case 'dreyne': {
      // A pale aristocratic face under dark slicked hair, a gilt high collar, a gleaming monocle; officers in a tall hat.
      E(10.5, 12, z0 + 3, 3.3, 3.5, 3.4, (_x, y, z) => (y >= 12 && z <= z0 + 4 ? F_SKIN : F_HELM));
      c.set(12, 15, z0 + 3, F_EYE);
      c.set(9, 15, z0 + 3, F_HELM2);
      c.box(7, 9, z0 - 1, 14, 15, z0 - 1, F_TRIM);
      c.box(7, 9, z0, 7, 14, z0 + 2, F_TRIM);
      c.box(14, 9, z0, 14, 14, z0 + 2, F_TRIM);
      if (k.officer) {
        c.box(7, 8, z0 + 6, 14, 15, z0 + 6, F_HELM2);
        c.box(8, 9, z0 + 7, 13, 14, z0 + 10, F_HELM2);
        c.box(8, 9, z0 + 7, 13, 14, z0 + 7, F_MARK);
      }
      break;
    }
    case 'ixara': {
      // A smooth white dome of a head with a teal eye band right round the front.
      E(10.5, 11.5, z0 + 2, 4, 4, 5, (_x, y, z) => (z >= z0 + 2 && z <= z0 + 3 && y >= 11 ? F_EYE : F_HELM));
      c.box(10, 11, z0 + 7, 11, 11, z0 + 7, F_HELM2);
      if (k.officer) c.box(9, 9, z0 + 6, 12, 10, z0 + 7, F_MARK);
      break;
    }
  }
}

/** A standing or walking figure facing +y (frame 0 stands, 1..WALK_FRAMES walk), or with its hands up. */
function figure(name: string, k: Look, frame: number, up = false): StackModel {
  const c = new StackCanvas(FW, FD, FH);
  const p = posture(frame);
  const broad = k.bulky || k.head === 'ossar' ? 1 : 0;
  const slim = k.officer && !broad ? 1 : 0;
  const x0 = 7 - broad + slim, x1 = 14 + broad - slim;
  const lb = p.bob;
  // Legs and boots: the stride swings each foot forward and back, lifting it on its way through.
  for (const side of [-1, 1]) {
    const la = side < 0 ? x0 : 12, lz = side < 0 ? 9 : x1;
    const off = side < 0 ? p.step : -p.step, lift = side < 0 ? p.liftL : p.liftR;
    c.box(la, 10 + off, lift, lz, 13 + off, lift, F_BOOT);
    c.box(la, 10 + off, lift + 1, lz, 12 + off, lift + 1, F_BOOT);
    const top = 11 + lb;
    for (let z = lift + 2; z <= top; z++) {
      const t = (z - 2) / (top - 2), o = Math.round(off * (1 - t));
      c.box(la, 10 + o, z, lz, 11 + o, z, F_SUIT);
    }
    const kn = Math.round(off * 0.55);
    c.box(la, 12 + kn, 5 + lift, lz, 12 + kn, 6 + lift, F_ARMOR2);
  }
  const zh = 12 + lb, zt = zh + 2;
  // Long coat tails behind the legs (Dreyne).
  if (k.head === 'dreyne') {
    c.box(x0, 8, 4 + lb, x1, 9, zh, F_CLOTH);
    c.box(x0, 10, 7 + lb, x0, 12, zh, F_CLOTH);
    c.box(x1, 10, 7 + lb, x1, 12, zh, F_CLOTH);
  }
  // Belt and buckle, torso, chest plate with a trim line and badge, the pack on the back.
  const coat = k.head === 'dreyne';
  c.box(x0, 9, zh, x1, 12, zh + 1, F_DARK);
  c.box(10, 13, zh, 11, 13, zh + 1, F_TRIM);
  c.box(x0, 9, zt, x1, 12, zt + 7, coat ? F_CLOTH : F_SUIT);
  c.box(x0, 9, zt + 3, x1, 12, zt + 7, coat ? F_CLOTH : F_ARMOR);
  c.box(x0 + 1, 13, zt + 1, x1 - 1, 13, zt + 6, F_ARMOR);
  c.box(x0 + 1, 13, zt + 3, x1 - 1, 13, zt + 3, F_ARMOR2);
  c.box(10, 14, zt + 4, 11, 14, zt + 5, F_MARK);
  if (coat) c.box(10, 13, zt, 11, 13, zt + 6, F_TRIM);
  if (k.head === 'vex') for (let z = zt; z <= zt + 7; z += 2) c.box(x0, 9, z, x1, 12, z, F_ARMOR2);
  c.box(x0 + 1, 7, zt, x1 - 1, 8, zt + 6, F_PACK);
  if (k.head === 'pilot') {
    c.box(x0 + 1, 6, zt + 2, x0 + 1, 6, zt + 5, F_EYE);
    c.box(x1 - 1, 6, zt + 2, x1 - 1, 6, zt + 5, F_EYE);
  } else {
    c.box(x0 + 2, 6, zt + 1, x0 + 2, 6, zt + 6, F_ARMOR2);
    c.box(x1 - 2, 6, zt + 1, x1 - 2, 6, zt + 6, F_ARMOR2);
  }
  // Capes on officers of the empire, the deep and the hive.
  if (k.officer && (k.head === 'helios' || k.head === 'ixara' || k.head === 'nadir')) c.box(x0, 6, zt - 6, x1, 6, zt + 7, F_CLOTH);
  c.box(9, 10, zt + 8, 12, 11, zt + 8, F_DARK);
  // Pauldrons standing proud: the shoulder line reads from above.
  const pw = k.bulky ? 3 : 2, pz = k.bulky ? 1 : 0;
  c.box(x0 - pw, 9, zt + 5, x0 - 1, 12, zt + 7 + pz, F_PAD);
  c.box(x1 + 1, 9, zt + 5, x1 + pw, 12, zt + 7 + pz, F_PAD);
  c.box(x0 - pw, 9, zt + 7 + pz, x0 - 1, 9, zt + 7 + pz, F_ARMOR2);
  c.box(x1 + 1, 9, zt + 7 + pz, x1 + pw, 9, zt + 7 + pz, F_ARMOR2);
  if (k.officer) {
    c.box(x0 - pw, 12, zt + 7, x0 - 1, 12, zt + 7, F_TRIM);
    c.box(x1 + 1, 12, zt + 7, x1 + pw, 12, zt + 7, F_TRIM);
  }
  const ax = x0 - 2, bx = x1 + 1;
  if (up) {
    // Hands up: arms straight up beside the head, empty-handed.
    c.box(ax, 10, zt + 4, ax + 1, 11, zt + 15, F_SUIT);
    c.box(bx, 10, zt + 4, bx + 1, 11, zt + 15, F_SUIT);
    c.box(ax, 10, zt + 16, ax + 1, 11, zt + 17, F_BOOT);
    c.box(bx, 10, zt + 16, bx + 1, 11, zt + 17, F_BOOT);
  } else {
    c.box(ax, 10, zt + 1, ax + 1, 11, zt + 5, F_SUIT);
    c.box(bx, 10, zt + 1, bx + 1, 11, zt + 5, F_SUIT);
    const gx = 13, gz = zt + 1;
    if (k.officer) {
      // A pistol in the right hand; the left arm hangs.
      seg(c, bx, 11, zt + 1, 14, 14, gz, F_SUIT, 1);
      c.box(ax, 10, zt - 3, ax + 1, 11, zt, F_SUIT);
      c.box(14, 13, gz, 15, 17, gz + 1, F_GUN);
      c.box(14, 14, gz + 2, 15, 15, gz + 2, F_METAL);
      c.box(14, 13, gz - 2, 14, 13, gz - 1, F_GUN);
      c.box(14, 18, gz, 15, 18, gz, F_GLOW);
    } else {
      // Both hands on a long gun: stock under the arm, receiver and sight rail, magazine, barrel, emitter.
      seg(c, bx, 11, zt + 1, 14, 13, gz, F_SUIT, 1);
      seg(c, ax + 1, 11, zt + 1, 12, 16, gz, F_SUIT, 1);
      c.box(12, 16, gz, 12, 16, gz, F_BOOT);
      const w = k.bulky ? 1 : 0;
      c.box(gx, 9, gz - 1, gx + 1 + w, 12, gz, F_GUN);
      c.box(gx, 13, gz - 1, gx + 1 + w, 17, gz + 1, F_GUN);
      c.box(gx, 13, gz + 2, gx + 1, 15, gz + 2, F_METAL);
      c.box(gx, 14, gz - 2 - w, gx + 1, 15, gz - 2, w ? F_METAL : F_GUN);
      c.box(gx, 18, gz - w, gx + 1 + w, 20, gz, F_GUN);
      c.box(gx, 18, gz + 1, gx, 19, gz + 1, F_METAL);
      c.box(gx, 21, gz - w, gx + 1 + w, 21, gz, F_GLOW);
      if (k.bulky) c.box(gx - 1, 13, gz - 3, gx + 3, 16, gz - 2, F_METAL);
    }
  }
  paintHead(c, k, zt + 9);
  return new StackModel(name, c, { colors: figurePalette(k), emissive: [F_GLOW, F_EYE], pivot: [FW / 2, FD / 2, 0] });
}

/** The same figure sprawled on its back in a dark pool (feet toward -y, head toward +y), its gun dropped. */
function body(name: string, k: Look): StackModel {
  const c = new StackCanvas(24, 32, 6);
  const b = k.bulky || k.head === 'ossar' ? 1 : 0;
  c.layer(0, (x, y) => {
    const d = ((x - 11.5) / 10) ** 2 + ((y - 16) / 13) ** 2;
    return d < 1 && (d < 0.6 || vh(x, y, 9) < 0.5) ? F_DARK : -1;
  });
  // Legs splayed in a V, boots up.
  seg(c, 9, 12, 1, 5, 3, 1, F_SUIT, 1);
  seg(c, 14, 12, 1, 18, 3, 1, F_SUIT, 1);
  c.box(4, 1, 1, 6, 3, 3, F_BOOT);
  c.box(17, 1, 1, 19, 3, 3, F_BOOT);
  c.box(8 - b, 12, 1, 15 + b, 13, 2, F_DARK);
  // Torso on its back, chest plate up, pauldrons at the sides, arms flung out.
  c.box(8 - b, 14, 1, 15 + b, 20, 2, F_ARMOR);
  c.box(9, 15, 3, 14, 19, 3, F_ARMOR2);
  c.box(11, 16, 3, 12, 17, 3, F_MARK);
  c.box(5 - b, 18, 1, 7, 21, 3, F_PAD);
  c.box(16, 18, 1, 18 + b, 21, 3, F_PAD);
  seg(c, 5, 19, 1, 1, 13, 1, F_SUIT, 1);
  seg(c, 18, 20, 1, 22, 25, 1, F_SUIT, 1);
  // The head, face up, lights out.
  c.ellipsoid(11.5, 24.5, 2, 3.6, 3.4, 2.4, (x, y, z) => (z >= 3 && y >= 24 && y <= 26 && (x === 10 || x === 13) ? F_HELM2 : k.head === 'dreyne' && z >= 3 ? F_SKIN : F_HELM));
  if (k.head === 'vex') { seg(c, 10, 27, 2, 7, 31, 1, F_HELM2); seg(c, 13, 27, 2, 16, 31, 1, F_HELM2); }
  if (k.head === 'thyren') for (const x of [9, 12, 14]) seg(c, x, 27, 1, x + 1, 31, 1, F_CLOTH);
  if (k.head === 'morvak' || k.head === 'scav') c.box(8, 27, 1, 15, 29, 2, F_CLOTH);
  // The gun, dropped beside the body.
  c.box(19, 7, 1, 20, 15, 2, F_GUN);
  c.box(19, 16, 1, 20, 16, 1, F_METAL);
  return new StackModel(name, c, { colors: figurePalette(k), emissive: [], pivot: [12, 16, 0] });
}

/** Build every pose of one kind of figure (drawn at FIG_SCALE). */
export function buildFigureSet(name: string, k: Look): FigureSet {
  const walk = [figure(`${name}-0`, k, 0)];
  for (let f = 1; f <= WALK_FRAMES; f++) walk.push(figure(`${name}-${f}`, k, f));
  return { walk, up: figure(`${name}-up`, k, 0, true), dead: body(`${name}-dead`, k) };
}

/** A soft dithered shadow on the deck under a figure (drawn at FIG_SCALE). */
export function buildShadow(): StackModel {
  const c = new StackCanvas(16, 14, 1);
  c.layer(0, (x, y) => {
    const d = ((x - 7.5) / 7.5) ** 2 + ((y - 6.5) / 6.5) ** 2;
    return d <= 1 && (d < 0.35 ? ((x + y) & 1) === 0 || (x & 1) === 0 : ((x + y) & 1) === 0) ? 0 : -1;
  });
  return new StackModel('shadow', c, { colors: [0x08080c], emissive: [0], pivot: [8, 7, 0] });
}

// --------------------------------------------------------------------------------------------
// Doors, lockers, pickups
// --------------------------------------------------------------------------------------------

/** One sliding door leaf (3 wide, 2 deep, 9 tall), meeting edge at +x. */
export function buildDoorLeaf(panel: number, edge: number, stripe: number): StackModel {
  const c = new StackCanvas(3, 2, 9);
  c.box(0, 0, 0, 2, 1, 8, 0);
  c.box(2, 0, 0, 2, 1, 8, 1);
  c.box(0, 0, 4, 2, 1, 4, 2);
  c.box(0, 0, 8, 2, 1, 8, 1);
  return new StackModel('door-leaf', c, { colors: [panel, edge, stripe], pivot: [1.5, 1, 0] });
}

/** Lock lamps that sit on the wall caps either side of a door (red locked, green open). */
export function buildDoorLamp(color: number): StackModel {
  const c = new StackCanvas(14, 2, 2);
  c.box(1, 0, 0, 2, 1, 0, 1);
  c.box(11, 0, 0, 12, 1, 0, 1);
  c.box(1, 0, 1, 2, 1, 1, 0);
  c.box(11, 0, 1, 12, 1, 1, 0);
  return new StackModel('door-lamp', c, { colors: [color, 0x202028], emissive: [0], pivot: [7, 1, 0] });
}

/** A wall locker (front toward +y), closed or looted with the door swung open. */
export function buildLocker(body: number, trim: number, open: boolean): StackModel {
  const c = new StackCanvas(5, 7, 9);
  const BODY = 0, TRIM = 1, DARK = 2, LED = 3, DOOR = 4, LABEL = 5;
  c.box(0, 0, 0, 4, 3, 8, BODY);
  c.box(0, 0, 8, 4, 3, 8, TRIM);
  if (open) {
    c.box(1, 1, 1, 3, 3, 7, -1);
    c.box(1, 0, 1, 3, 0, 7, DARK);
    c.box(1, 1, 1, 3, 1, 1, DARK);
    c.box(4, 4, 1, 4, 6, 7, DOOR);
  } else {
    c.box(1, 3, 1, 3, 3, 7, DOOR);
    c.box(1, 3, 6, 3, 3, 6, DARK);
    c.box(1, 3, 5, 3, 3, 5, TRIM);
    c.set(3, 3, 4, LED);
    // A lit label strip across the top and a vent low down: it reads as a locker, not a crate.
    c.box(1, 3, 7, 3, 3, 7, LABEL);
    c.box(1, 3, 2, 3, 3, 2, DARK);
    c.set(1, 3, 4, TRIM);
  }
  return new StackModel(open ? 'locker-open' : 'locker', c, {
    colors: [body, trim, 0x101014, open ? 0x303034 : 0x5aff7a, mixRGB(body, 0xffffff, 0.12), 0x8ff0c0],
    emissive: open ? [] : [LED, LABEL],
    pivot: [2.5, 2, 0],
  });
}

/** Stripe colour per trade good: fuel, minerals, weapons, medicine, contraband, tech parts. */
export const GOOD_COLORS = [0xff9a30, 0xb08a5a, 0xff4040, 0xf0f4f8, 0xb050ff, 0x40e0ff];

/** A sealed cargo pod (front toward +y) with a glowing stripe in its good's colour; opened = lid off, empty. */
export function buildCargoPod(stripe: number, open: boolean): StackModel {
  const c = new StackCanvas(6, 5, 7);
  const BODY = 0, RIB = 1, STRIPE = 2, DARK = 3, HAZ = 4;
  c.box(0, 0, 0, 5, 4, 5, BODY);
  for (const x of [0, 5]) c.box(x, 0, 0, x, 4, 5, RIB);
  if (open) {
    c.box(1, 1, 2, 4, 3, 5, -1);
    c.box(1, 1, 1, 4, 3, 1, DARK);
    c.box(0, 5 - 1, 6, 5, 4, 6, -1);
  } else {
    c.box(0, 0, 6, 5, 4, 6, RIB);
    c.box(1, 1, 6, 4, 3, 6, BODY);
    c.box(0, 4, 3, 5, 4, 3, STRIPE);
    c.box(2, 1, 6, 3, 3, 6, STRIPE);
    // Hazard-yellow corner guards: a sealed pod reads as cargo at a glance.
    for (const x of [0, 5]) for (const y of [0, 4]) c.box(x, y, 4, x, y, 6, HAZ);
  }
  return new StackModel(open ? 'pod-open' : 'pod', c, {
    colors: [0x5a6068, 0x3a3e46, open ? 0x30343a : stripe, 0x121418, 0xe8b830],
    emissive: open ? [] : [STRIPE],
    pivot: [3, 2, 0],
  });
}

/** The quest item: a small armoured case with a beacon light on top. */
export function buildItemCase(): StackModel {
  const c = new StackCanvas(6, 5, 6);
  c.box(0, 0, 0, 5, 4, 2, 0);
  c.box(0, 0, 2, 5, 4, 2, 1);
  c.box(2, 1, 3, 3, 3, 3, 1);
  c.box(2, 2, 4, 3, 2, 5, 2);
  c.box(0, 2, 1, 5, 2, 1, 2);
  return new StackModel('item-case', c, { colors: [0x2a2e38, 0xf2c14e, 0x8ff8ff], emissive: [2], pivot: [3, 2.5, 0] });
}

/** An emergency lamp that sits on a wall cap. */
export function buildEmergencyLamp(color: number): StackModel {
  const c = new StackCanvas(2, 2, 2);
  c.box(0, 0, 0, 1, 1, 0, 1);
  c.box(0, 0, 1, 1, 1, 1, 0);
  return new StackModel('em-lamp', c, { colors: [color, 0x1a1a20], emissive: [0], pivot: [1, 1, 0] });
}

/**
 * A charging point (charge.ts), mounted on the wall (front toward +y): a power tap with a socket, a lamp on
 * top and a four-segment meter. `lit` segments glow (0..4: the battery filling, or the point coming back up);
 * `ready` false: it has just filled a battery, the lamp amber and the meter dim.
 */
export function buildChargeTap(body: number, trim: number, lit: number, ready: boolean): StackModel {
  const c = new StackCanvas(6, 3, 12);
  const BODY = 0, TRIM = 1, DARK = 2, ON = 3, OFF = 4, LAMP = 5, PLUG = 6;
  // The back plate on the wall, a conduit down to the deck, the housing.
  c.box(0, 0, 1, 5, 0, 11, BODY);
  c.box(0, 0, 11, 5, 0, 11, TRIM);
  c.box(2, 0, 0, 3, 1, 2, DARK);
  c.box(1, 1, 3, 4, 1, 10, BODY);
  c.box(1, 1, 3, 4, 1, 3, TRIM);
  // The meter: four segments up the front, lit from the bottom.
  for (let k = 0; k < 4; k++) c.box(2, 2, 4 + k, 3, 2, 4 + k, k < lit ? ON : OFF);
  c.box(1, 2, 4, 1, 2, 7, DARK);
  c.box(4, 2, 4, 4, 2, 7, DARK);
  // The socket, and the lamp on top.
  c.box(2, 2, 9, 3, 2, 9, PLUG);
  c.box(1, 1, 10, 4, 2, 10, LAMP);
  const on = ready ? 0x5af0ff : 0x3a8aa0, off = 0x1a2a34;
  return new StackModel(`tap-${ready ? 'r' : 'c'}${lit}`, c, {
    colors: [body, trim, 0x101014, on, off, ready ? 0x9af8ff : 0xffa030, ready ? 0xeaffff : 0x804818],
    emissive: [ON, LAMP, PLUG],
    pivot: [3, 1.5, 0],
  });
}

/** A medkit: white case with a glowing red cross. */
export function buildMedkit(): StackModel {
  // White case, grey seam and corners, a glowing red cross on the lid, a dark carry handle (drawn at FIG_SCALE).
  const c = new StackCanvas(12, 10, 7);
  const CASE = 0, CROSS = 1, EDGE = 2, HANDLE = 3;
  c.box(0, 0, 0, 11, 9, 4, CASE);
  c.box(0, 0, 0, 11, 9, 0, EDGE);
  c.box(0, 0, 2, 11, 9, 2, EDGE);
  for (const [x, y] of [[0, 0], [11, 0], [0, 9], [11, 9]]) c.box(x, y, 0, x, y, 4, EDGE);
  c.box(5, 1, 5, 6, 8, 5, CROSS);
  c.box(2, 4, 5, 9, 5, 5, CROSS);
  c.box(3, 0, 5, 3, 0, 6, HANDLE);
  c.box(8, 0, 5, 8, 0, 6, HANDLE);
  c.box(3, 0, 6, 8, 0, 6, HANDLE);
  return new StackModel('medkit', c, { colors: [0xf0f4f6, 0xff3040, 0x8a94a4, 0x3a3e48], emissive: [CROSS], pivot: [6, 5, 0] });
}

/** A battery cell (charge for life support and energy guns): a dark canister, a cyan charge band, a bright terminal on top (drawn at FIG_SCALE). */
export function buildCell(): StackModel {
  const c = new StackCanvas(8, 8, 11);
  const CASE = 0, BAND = 1, CAP = 2, TIP = 3;
  c.cone(3.5, 3.5, 0, 8, 3.2, 3.2, (_x, _y, z) => (z === 0 || z === 8 ? CAP : z >= 3 && z <= 5 ? BAND : CASE));
  c.cone(3.5, 3.5, 9, 9, 1.6, 1.6, CAP);
  c.cone(3.5, 3.5, 10, 10, 0.9, 0.9, TIP);
  return new StackModel('cell', c, { colors: [0x2a3040, 0x5af0ff, 0x8a94a4, 0xeaffff], emissive: [BAND, TIP], pivot: [4, 4, 0] });
}

/** Credit chips: stacks of gold coins with a lit top edge, one stack or a heap (drawn at FIG_SCALE). */
export function buildCredits(heap: boolean): StackModel {
  const c = new StackCanvas(12, 12, 9);
  const GOLD = 0, DARK = 1, LIT = 2;
  const stack = (cx: number, cy: number, n: number): void => {
    for (let k = 0; k < n; k++) {
      const z = k * 2;
      c.cone(cx, cy, z, z, 2.4, 2.4, DARK);
      c.cone(cx, cy, z + 1, z + 1, 2.4, 2.4, (x, y) => (Math.hypot(x - cx, y - cy) < 1.2 && k === n - 1 ? LIT : GOLD));
    }
  };
  if (heap) {
    stack(3.5, 3.5, 4);
    stack(7.5, 5, 3);
    stack(4, 8, 2);
    c.cone(8.5, 9, 0, 0, 1.6, 1.6, GOLD);
  } else {
    stack(4.5, 5, 3);
    c.cone(8, 7, 0, 1, 1.8, 1.8, (_x, _y, z) => (z === 1 ? GOLD : DARK));
  }
  return new StackModel(heap ? 'credits-heap' : 'credits', c, { colors: [0xf2c14e, 0x9a6a1c, 0xfff2b0], emissive: [LIT], pivot: [6, 6, 0] });
}

// --------------------------------------------------------------------------------------------
// Ship-system machines
// --------------------------------------------------------------------------------------------

/** Colours shared by the machine models. */
export interface MachinePalette {
  base: number;
  metal: number;
  light: number;
  trim: number;
  accent: number;
  hot: number;
  screen: number;
}

const M_BASE = 0, M_METAL = 1, M_LIGHT = 2, M_TRIM = 3, M_ACC = 4, M_HOT = 5, M_CHAR = 6, M_EMBER = 7, M_HAZ = 8, M_HAZD = 9, M_DEAD = 10, M_AMMO = 11, M_SCREEN = 12, M_RED = 13;

function machineColors(p: MachinePalette): number[] {
  return [p.base, p.metal, p.light, p.trim, p.accent, p.hot, 0x1c1a1c, 0xff6a20, 0xf0c030, 0x24242a, 0x3a3a40, 0xd8a030, p.screen, 0xff3a3a];
}
const M_EMISSIVE = [M_ACC, M_HOT, M_EMBER, M_SCREEN, M_RED];

/** Deterministic per-voxel hash in [0,1). */
function vh(x: number, y: number, z: number): number {
  let n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2246822519);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Ring (annulus) of voxels on one layer. */
function ring(c: StackCanvas, cx: number, cy: number, z: number, r0: number, r1: number, col: number | ((x: number, y: number) => number)): void {
  for (let y = Math.floor(cy - r1 - 1); y <= Math.ceil(cy + r1 + 1); y++)
    for (let x = Math.floor(cx - r1 - 1); x <= Math.ceil(cx + r1 + 1); x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d >= r0 && d <= r1) c.set(x, y, z, typeof col === 'number' ? col : col(x, y));
    }
}

/** Box filled from a colour function of the voxel position. */
function boxFn(c: StackCanvas, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, f: (x: number, y: number, z: number) => number): void {
  for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) c.set(x, y, z, f(x, y, z));
}

/** Charred, ember-flecked colour for wreckage. */
const charred = (x: number, y: number, z: number): number => (vh(x, y, z) < 0.14 ? M_EMBER : vh(x + 7, y, z) < 0.3 ? M_DEAD : M_CHAR);

/** Hazard-striped plinth rim shared by the round machines. */
function plinth(c: StackCanvas, m: number, r: number, wrecked: boolean): void {
  c.cone(m, m, 0, 0, r, r, wrecked ? charred : M_BASE);
  ring(c, m, m, 1, r - 1.6, r - 0.4, (x, y) => (wrecked ? charred(x, y, 1) : (Math.floor((Math.atan2(y - m, x - m) + Math.PI) * 3) & 1 ? M_HAZ : M_HAZD)));
  c.cone(m, m, 1, 1, r - 1.7, r - 1.7, wrecked ? charred : M_BASE);
}

/** REACTOR: a big glowing core in a containment cage on a hazard plinth (n x n tiles). */
export function buildReactor(p: MachinePalette, n: number, wrecked: boolean): StackModel {
  const S = n * 6, c = new StackCanvas(S, S, 18), m = (S - 1) / 2, R = S / 2 - 0.5;
  plinth(c, m, R, wrecked);
  const coreR = R * 0.42, cageR = R * 0.66;
  if (!wrecked) {
    c.cone(m, m, 2, 12, coreR, coreR, (_x, _y, z) => (z % 3 === 1 ? M_HOT : M_ACC));
    c.ellipsoid(m, m, 12, coreR, coreR, 3, M_HOT);
    for (let a = 0; a < 8; a++) {
      const bx = Math.round(m + Math.cos((a * Math.PI) / 4) * cageR), by = Math.round(m + Math.sin((a * Math.PI) / 4) * cageR);
      c.box(bx, by, 2, bx, by, 13, M_METAL);
    }
    // Containment rings: the outer two glow with the core.
    for (const z of [4, 8, 13]) ring(c, m, m, z, cageR - 0.8, cageR + 0.6, z === 8 ? M_TRIM : M_ACC);
    ring(c, m, m, 1, cageR + 0.4, cageR + 1.2, M_ACC);
    if (n >= 3) {
      for (const [px, py] of [[1, 1], [S - 3, 1], [1, S - 3], [S - 3, S - 3]]) {
        c.box(px, py, 0, px + 1, py + 1, 15, M_METAL);
        c.box(px, py, 15, px + 1, py + 1, 15, M_HOT);
        c.box(px, py, 10, px + 1, py + 1, 10, M_ACC);
      }
      // Short struts from the pylons to the cage crown, leaving the core open to view.
      for (const [px, py] of [[2, 2], [S - 3, 2], [2, S - 3], [S - 3, S - 3]])
        for (let t = 0; t <= 1; t += 0.25) c.set(px + (m - px) * t * 0.45, py + (m - py) * t * 0.45, 14, M_METAL);
    }
  } else {
    // A burst stump of a core, bent cage bars and fallen debris.
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const d = Math.hypot(x - m, y - m);
        if (d > coreR) continue;
        const top = 3 + Math.floor(vh(x, y, 1) * 4) + (d > coreR - 1.2 ? 2 : 0);
        for (let z = 2; z <= top; z++) c.set(x, y, z, z === top && d < coreR - 1.5 ? M_EMBER : charred(x, y, z));
      }
    for (let a = 0; a < 8; a++) {
      const ang = (a * Math.PI) / 4;
      const h = 3 + Math.floor(vh(a, 3, 9) * 6);
      for (let z = 2; z <= h; z++) {
        const lean = (z - 2) * 0.35 * (a & 1 ? 1 : 0);
        c.set(Math.round(m + Math.cos(ang) * (cageR + lean)), Math.round(m + Math.sin(ang) * (cageR + lean)), z, M_DEAD);
      }
    }
    ring(c, m, m, 2, cageR - 0.8, cageR + 0.6, (x, y) => (vh(x, y, 5) < 0.45 ? M_DEAD : -1));
    if (n >= 3)
      for (const [px, py] of [[1, 1], [S - 3, 1], [1, S - 3], [S - 3, S - 3]]) {
        const h = 4 + Math.floor(vh(px, py, 2) * 6);
        c.box(px, py, 0, px + 1, py + 1, h, M_DEAD);
        c.set(px, py, h, M_EMBER);
      }
  }
  return new StackModel(wrecked ? 'reactor-wreck' : 'reactor', c, { colors: machineColors(p), emissive: M_EMISSIVE, pivot: [S / 2, S / 2, 0] });
}

/** SHIELDS: an emitter column wound with a glowing coil, four emitter fins, floating rings, cabling at the base (2 x 2 tiles). */
export function buildShields(p: MachinePalette, wrecked: boolean): StackModel {
  const S = 12, c = new StackCanvas(S, S, 20), m = (S - 1) / 2;
  plinth(c, m, 5.6, wrecked);
  // Power cables snaking off the plinth toward the walls.
  for (let a = 0; a < 4; a++) {
    const ang = (a * Math.PI) / 2 + Math.PI / 4;
    for (let r = 4.5; r <= 6.2; r += 0.5) c.set(m + Math.cos(ang) * r, m + Math.sin(ang) * r, 0, M_BASE);
  }
  if (!wrecked) {
    c.cone(m, m, 2, 15, 1.6, 1.6, M_METAL);
    // The coil: a glowing spiral wound round the column.
    for (let z = 2; z <= 15; z++)
      for (let k = 0; k < 3; k++) {
        const ang = z * 0.85 + k * 0.35;
        c.set(m + Math.cos(ang) * 2.1, m + Math.sin(ang) * 2.1, z, M_ACC);
      }
    // Emitter fins on the diagonals, lit along their outer edge.
    for (let a = 0; a < 4; a++) {
      const ang = (a * Math.PI) / 2 + Math.PI / 4, ca = Math.cos(ang), sa = Math.sin(ang);
      for (let r = 2.6; r <= 5; r += 0.5)
        for (let z = 3; z <= 13 - Math.round((r - 2.6) * 1.5); z++) c.set(m + ca * r, m + sa * r, z, r > 4.5 ? M_HOT : M_LIGHT);
    }
    for (const z of [6, 12]) ring(c, m, m, z, 3.4, 5.1, (x, y) => ((Math.round(Math.atan2(y - m, x - m) * 4) & 1) ? M_ACC : M_HOT));
    c.cone(m, m, 16, 17, 2.2, 3.6, M_LIGHT);
    ring(c, m, m, 17, 2.6, 3.7, M_ACC);
    c.cone(m, m, 18, 19, 2.2, 1.2, M_HOT);
  } else {
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        if (Math.hypot(x - m, y - m) > 1.7) continue;
        const top = 5 + Math.floor(vh(x, y, 4) * 4);
        for (let z = 2; z <= top; z++) c.set(x, y, z, z === top ? M_EMBER : charred(x, y, z));
      }
    // Fins snapped off, rings dropped to the deck and one cracked in half.
    for (let a = 0; a < 4; a += 2) {
      const ang = (a * Math.PI) / 2 + Math.PI / 4;
      for (let r = 2.6; r <= 5; r += 0.5) for (let z = 2; z <= 5; z++) c.set(m + Math.cos(ang) * r, m + Math.sin(ang) * r, z, M_DEAD);
    }
    ring(c, m, m, 2, 3.4, 4.9, (x, y) => (vh(x, y, 2) < 0.8 ? M_DEAD : M_EMBER));
    ring(c, m + 0.6, m - 0.4, 3, 3.4, 4.9, (x, y) => (y > m + 0.5 ? -1 : vh(x, y, 3) < 0.15 ? M_EMBER : M_DEAD));
  }
  return new StackModel(wrecked ? 'shields-wreck' : 'shields', c, { colors: machineColors(p), emissive: M_EMISSIVE, pivot: [S / 2, S / 2, 0] });
}

/**
 * WEAPONS: fire control. Tall racks with targeting screens facing the room (south), an overhead
 * ammo feed, and a holographic range table with side consoles in front (w x 2 tiles, long axis x).
 */
export function buildWeapons(p: MachinePalette, w: number, wrecked: boolean): StackModel {
  const SX = w * 6, SY = 12, c = new StackCanvas(SX, SY, 15);
  const tcx = (SX - 1) / 2, tcy = 2.6;
  for (let i = 0; i < w; i++) {
    const x0 = i * 6 + 1;
    if (!wrecked) {
      c.box(x0, 6, 0, x0 + 3, 10, 12, M_METAL);
      c.box(x0, 6, 12, x0 + 3, 10, 12, M_TRIM);
      // Targeting screen on the south face: crosshair on the race's screen colour.
      for (let z = 5; z <= 10; z++)
        for (let x = x0; x <= x0 + 3; x++) {
          const frame = x === x0 || x === x0 + 3 || z === 5 || z === 10;
          const cross = (x === x0 + 1 || x === x0 + 2) && (z === 7 || z === 8);
          c.set(x, 6, z, frame ? M_BASE : cross ? M_RED : (x + z + i) % 3 === 0 ? M_ACC : M_SCREEN);
        }
      c.box(x0 + 1, 6, 2, x0 + 2, 6, 3, M_RED);
    } else if (i === 1) {
      c.box(x0 - 1, 5, 0, x0 + 4, 11, 2, M_DEAD);
      boxFn(c, x0, 6, 3, x0 + 3, 10, 3, charred);
    } else {
      const h = 3 + Math.floor(vh(i, 1, 1) * 4);
      boxFn(c, x0, 6, 0, x0 + 3, 10, h, charred);
    }
  }
  if (!wrecked) {
    // Ammo feed: a belt of brass shells over the racks, dropping down chutes at both ends.
    c.box(0, 7, 13, SX - 1, 8, 13, M_BASE);
    for (let x = 0; x < SX; x += 2) c.box(x, 7, 14, x, 8, 14, M_AMMO);
    c.box(SX - 1, 7, 0, SX - 1, 8, 13, M_BASE);
    c.box(0, 7, 0, 0, 8, 13, M_BASE);
    // Holographic range table: a round plinth projecting rings and a target marker.
    c.cone(tcx, tcy, 0, 3, 2.6, 2.6, M_METAL);
    ring(c, tcx, tcy, 3, 1.6, 2.7, M_TRIM);
    ring(c, tcx, tcy, 5, 1.8, 2.4, (x, y) => ((x + y) % 2 === 0 ? M_ACC : -1));
    ring(c, tcx, tcy, 7, 0.6, 1.2, (x, y) => ((x + y) % 2 === 1 ? M_ACC : -1));
    c.set(tcx + 1, tcy, 8, M_RED);
    c.set(tcx, tcy, 6, M_HOT);
    // Side consoles.
    for (const x0 of [0, SX - 2]) {
      c.box(x0, 0, 0, x0 + 1, 2, 3, M_METAL);
      c.box(x0, 0, 4, x0 + 1, 1, 4, M_SCREEN);
    }
  } else {
    for (let n = 0; n < w * 9; n++) {
      const x = Math.floor(vh(n, 7, 7) * SX), y = Math.floor(vh(n, 9, 2) * SY);
      c.set(x, y, 0, M_AMMO);
    }
    boxFn(c, Math.floor(tcx) - 2, 1, 0, Math.floor(tcx) + 2, 4, 1, charred);
  }
  return new StackModel(wrecked ? 'weapons-wreck' : 'weapons', c, { colors: machineColors(p), emissive: M_EMISSIVE, pivot: [SX / 2, SY / 2, 0] });
}

/** ENGINES: one thrust coupling along the keel: flanged barrel, heat-glow bands and vents, twin pipe runs on top (2 x 3 tiles). */
export function buildEngine(p: MachinePalette, wrecked: boolean): StackModel {
  const SX = 12, SY = 18, c = new StackCanvas(SX, SY, 16);
  const cx = 5.5, cz = 6.5;
  c.box(0, 3, 0, 11, 4, 2, M_BASE);
  c.box(0, 13, 0, 11, 14, 2, M_BASE);
  for (let y = 0; y < SY; y++)
    for (let z = 0; z < 14; z++)
      for (let x = 0; x < SX; x++) {
        const d = Math.hypot(x - cx, z - cz);
        const flange = y <= 1 || y >= SY - 2 || y === 9;
        const band = y % 4 === 3 && !flange;
        const r = flange ? 6.4 : band ? 5.9 : 5.3;
        if (d > r) continue;
        const hole = wrecked && y >= 5 && y <= 12 && z >= 7 && d > 2.5 - (y % 3);
        if (hole && d > 3.5) continue;
        let col = M_METAL;
        if (flange) col = d > 5.6 && (Math.round(Math.atan2(z - cz, x - cx) * 4) & 1) ? M_LIGHT : M_TRIM;
        else if (band) col = wrecked ? M_DEAD : M_ACC;
        else if (!wrecked && z >= 11 && y % 2 === 0 && Math.abs(x - cx) < 1.5) col = M_HOT;
        if (wrecked && (hole || d < 4.4)) col = charred(x, y, z);
        c.set(x, y, z, col);
      }
  if (!wrecked) {
    // Twin pipe runs along the top, clamped at each flange.
    for (const px of [2, 9]) {
      c.box(px, 0, 12, px, SY - 1, 12, M_LIGHT);
      for (const y of [1, 9, SY - 2]) c.box(px, y, 12, px, y, 13, M_BASE);
    }
    c.box(5, SY - 1, 13, 6, SY - 1, 15, M_LIGHT);
  } else {
    c.box(2, 0, 12, 2, 6, 12, M_DEAD);
    c.box(9, 11, 11, 10, SY - 2, 11, M_DEAD);
  }
  return new StackModel(wrecked ? 'engine-wreck' : 'engine', c, { colors: machineColors(p), emissive: M_EMISSIVE, pivot: [SX / 2, SY / 2, 0] });
}

/** The bridge command console: a wide desk under a big main screen that faces the command chair (south); gold once captured. */
export function buildCommandConsole(p: MachinePalette, state: 'live' | 'captured' | 'wrecked'): StackModel {
  const c = new StackCanvas(8, 6, 13);
  const scr = state === 'live' ? M_SCREEN : state === 'captured' ? M_HOT : M_CHAR;
  const live = state !== 'wrecked';
  c.box(0, 1, 0, 7, 3, 3, M_METAL);
  c.box(0, 1, 3, 7, 1, 3, M_TRIM);
  c.box(1, 2, 4, 6, 3, 4, M_BASE);
  for (let x = 1; x <= 6; x++) c.set(x, 2, 4, live ? (x % 2 ? M_RED : M_ACC) : M_DEAD);
  // Main screen standing behind the desk, a schematic of the ship glowing on it.
  c.box(0, 4, 4, 7, 5, 12, M_BASE);
  for (let z = 5; z <= 11; z++)
    for (let x = 1; x <= 6; x++) {
      const edge = (z === 6 || z === 10) && x >= 2 && x <= 5;
      const keel = (x === 3 || x === 4) && z >= 6 && z <= 10;
      c.set(x, 4, z, state === 'live' && (edge || keel) ? M_ACC : scr);
    }
  c.box(0, 4, 12, 7, 5, 12, M_TRIM);
  if (live) c.set(3.5, 3, 12, M_HOT);
  const pal = machineColors(p);
  if (state === 'captured') pal[M_HOT] = 0xffd86a;
  return new StackModel(`console-${state}`, c, { colors: pal, emissive: live ? M_EMISSIVE : [M_EMBER], pivot: [4, 3, 0] });
}

/** A dithered ring of pale light on the deck under the pilot, so the figure reads on busy floors. */
export function buildPilotRing(tint?: number): StackModel {
  // Drawn at FIG_SCALE: a fine dotted ring with brighter ticks fore, aft and abeam.
  const c = new StackCanvas(28, 28, 1);
  c.layer(0, (x, y) => {
    const dx = x - 13.5, dy = (y - 13.5) * 1.1, d = Math.hypot(dx, dy);
    if (d < 9.6 || d > 12.6) return -1;
    const tick = Math.abs(dx) < 1.2 || Math.abs(dy) < 1.3;
    return tick ? 1 : d > 10.6 && d < 11.8 && ((x + y) & 1) === 0 ? 0 : -1;
  });
  return new StackModel(tint ? `pilot-ring-${tint.toString(16)}` : 'pilot-ring', c, { colors: tint ? [tint, mixRGB(tint, 0xffffff, 0.6)] : [0x8ff0ff, 0xd8fcff], emissive: [0, 1], pivot: [14, 14, 0] });
}

/**
 * The ground mark under a living crewman, so the ship's people never read as boarders (whose rings
 * are dotted, in their own colours): a solid red ring, notched fore and aft. A heavy's ring is wide
 * and doubled; an officer's is red with a gold crown of ticks, so the one worth shooting first shows.
 */
export function buildCrewRing(type: number): StackModel {
  const c = new StackCanvas(30, 30, 1);
  const r0 = type === 1 ? 10.6 : 9.6, r1 = type === 1 ? 13.4 : 11.6;
  c.layer(0, (x, y) => {
    const dx = x - 14.5, dy = (y - 14.5) * 1.1, d = Math.hypot(dx, dy);
    if (d < r0 || d > r1) return -1;
    // Heavies: two bands with a gap between.
    if (type === 1 && d > 11.7 && d < 12.4) return -1;
    if (type === 2 && dy > 3 && Math.abs(dx) < 7 && (x & 1) === 0) return 1;
    return Math.abs(dx) < 1.2 ? 1 : 0;
  });
  return new StackModel(`crew-ring-${type}`, c, { colors: type === 2 ? [0xe02828, 0xffd23a] : [0xe02828, 0xff9a8a], emissive: [0, 1], pivot: [15, 15, 0] });
}
