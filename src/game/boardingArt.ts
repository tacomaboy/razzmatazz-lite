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
export const FX_HEAL = ramp(0xffffff, 0xb0ffc0, 0x5af07a, 0x2a9a4a);
export const FX_DEBRIS = ramp(0x8a8a96, 0x6a6a76, 0x4a4a54, 0x34343c);

// --------------------------------------------------------------------------------------------
// Figures
// --------------------------------------------------------------------------------------------

/** Colours and build of one kind of figure. */
export interface Look {
  boot: number;
  suit: number;
  armor: number;
  helm: number;
  pad: number;
  trim: number;
  visor: number;
  gun: number;
  glow: number;
  mark: number;
  pack: number;
  bulky: boolean;
  officer: boolean;
}

/** Every model one figure needs: walk[0] standing, walk[1..2] stride frames, hands up, dead. */
export interface FigureSet {
  walk: StackModel[];
  up: StackModel;
  dead: StackModel;
}

/** Muzzle position in model space (texels from the foot pivot): right, forward, up. */
export function muzzleOffset(bulky: boolean): [number, number, number] {
  return [bulky ? 3 : 2, 5, 7.5];
}

const F_BOOT = 0, F_SUIT = 1, F_ARMOR = 2, F_TRIM = 3, F_VISOR = 4, F_GUN = 5, F_GLOW = 6, F_MARK = 7, F_PACK = 8, F_DARK = 9, F_HELM = 10, F_PAD = 11;

function figurePalette(k: Look): number[] {
  return [k.boot, k.suit, k.armor, k.trim, k.visor, k.gun, k.glow, k.mark, k.pack, 0x16181e, k.helm, k.pad];
}

/** A standing figure facing +y (pose 0 stand, 1/2 stride, 3 hands up). */
function figure(name: string, k: Look, pose: number): StackModel {
  const c = new StackCanvas(9, 9, 14);
  const b = k.bulky ? 1 : 0;
  const step = pose === 1 ? 1 : pose === 2 ? -1 : 0;
  // Legs and boots; the stride swings one foot forward and the other back.
  for (const side of [-1, 1]) {
    const xa = side < 0 ? 2 - b : 5, xb = side < 0 ? 3 : 6 + b;
    const off = side < 0 ? step : -step;
    c.box(xa, 3 + off, 0, xb, 5 + off, 0, F_BOOT);
    c.box(xa, 3 + off, 1, xb, 4 + off, 1, F_BOOT);
    for (let z = 2; z <= 4; z++) {
      const o = Math.round((off * (5 - z)) / 3);
      c.box(xa, 3 + o, z, xb, 4 + o, z, F_SUIT);
    }
  }
  // Hips, torso with a chest plate, backpack behind.
  c.box(2 - b, 3, 5, 6 + b, 4, 5, F_DARK);
  c.box(2 - b, 2, 6, 6 + b, 4, 8, F_ARMOR);
  c.box(3, 5, 6, 5, 5, 7, F_ARMOR);
  c.box(4, 5, 6, 4, 5, 7, F_TRIM);
  c.box(3 - b, 0, 5, 5 + b, 1, 8, F_PACK);
  c.box(4, 0, 8, 4, 0, 8, F_TRIM);
  // Broad pauldrons standing proud of the head: the shoulder line reads from above.
  const shoulder = k.officer ? F_MARK : F_PAD;
  c.box(1 - b, 2, 8, 2, 4, 9, shoulder);
  c.box(6, 2, 8, 7 + b, 4, 9, shoulder);
  if (k.officer) for (let x = 3; x <= 5; x++) c.set(x, 5, 6 + (x - 3), F_MARK);
  // Neck and a rounded helmet set forward over the chest, visor slit across the front.
  c.box(3, 3, 9, 5, 4, 9, F_DARK);
  c.box(3, 3, 10, 5, 5, 11, F_HELM);
  c.box(4, 3, 12, 4, 5, 12, F_HELM);
  c.box(3, 4, 12, 5, 4, 12, F_HELM);
  c.box(3, 5, 11, 5, 5, 11, F_VISOR);
  c.set(4, 5, 12, F_VISOR);
  if (k.officer) c.box(4, 3, 13, 4, 4, 13, F_MARK);
  if (pose === 3) {
    c.box(1 - b, 3, 9, 1 - b, 4, 12, F_SUIT);
    c.box(7 + b, 3, 9, 7 + b, 4, 12, F_SUIT);
    c.box(1 - b, 3, 13, 1 - b, 4, 13, F_BOOT);
    c.box(7 + b, 3, 13, 7 + b, 4, 13, F_BOOT);
  } else {
    const swing = pose === 0 ? 0 : step;
    c.box(1 - b, 3 + swing, 5, 1 - b, 4 + swing, 7, F_SUIT);
    c.set(1 - b, 5, 7, F_SUIT);
    c.box(1 - b, 6, 7, 5 + b, 6, 7, F_SUIT);
    c.box(7 + b, 3, 6, 7 + b, 5, 7, F_SUIT);
    // The gun, held level in front: barrel along +y, glowing emitter at the tip.
    c.box(6 + b, 4, 7, 6 + 2 * b, 8, 7, F_GUN);
    c.box(6 + b, 4, 8, 6 + b, 6, 8, F_GUN);
    c.set(6 + b, 4, 6, F_GUN);
    c.set(6 + b, 8, 7, F_GLOW);
    if (b) c.set(7 + b, 8, 7, F_GLOW);
  }
  return new StackModel(name, c, { colors: figurePalette(k), emissive: [F_VISOR, F_GLOW], pivot: [4.5, 3.5, 0] });
}

/** The same figure lying on its back (feet toward -y, head toward +y). */
function body(name: string, k: Look): StackModel {
  const c = new StackCanvas(9, 15, 4);
  const b = k.bulky ? 1 : 0;
  c.box(2, 0, 0, 3, 1, 1, F_BOOT);
  c.box(5, 1, 0, 6, 2, 1, F_BOOT);
  c.box(2, 2, 0, 3, 5, 1, F_SUIT);
  c.box(5, 3, 0, 6, 5, 1, F_SUIT);
  c.box(2, 6, 0, 6, 6, 1, F_DARK);
  c.box(2 - b, 7, 0, 6 + b, 10, 2, F_ARMOR);
  c.box(4, 7, 2, 4, 10, 2, F_TRIM);
  c.box(1 - b, 9, 0, 1, 10, 2, k.officer ? F_MARK : F_PAD);
  c.box(7, 9, 0, 7 + b, 10, 2, k.officer ? F_MARK : F_PAD);
  c.box(0, 7, 0, 0, 9, 0, F_SUIT);
  c.box(8, 10, 0, 8, 12, 0, F_SUIT);
  c.box(3, 11, 0, 5, 13, 2, F_HELM);
  c.box(3, 12, 2, 5, 13, 2, F_DARK);
  c.box(8, 1, 0, 8, 5, 0, F_GUN);
  return new StackModel(name, c, { colors: figurePalette(k), emissive: [F_GLOW], pivot: [4.5, 7.5, 0] });
}

/** Build every pose of one kind of figure. */
export function buildFigureSet(name: string, k: Look): FigureSet {
  return {
    walk: [figure(`${name}-0`, k, 0), figure(`${name}-1`, k, 1), figure(`${name}-2`, k, 2)],
    up: figure(`${name}-up`, k, 3),
    dead: body(`${name}-dead`, k),
  };
}

/** A dithered drop shadow that sits on the floor under a figure. */
export function buildShadow(): StackModel {
  const c = new StackCanvas(9, 9, 1);
  c.layer(0, (x, y) => (((x - 4) / 4.2) ** 2 + ((y - 4) / 3.6) ** 2 <= 1 && ((x + y) & 1) === 0 ? 0 : -1));
  return new StackModel('shadow', c, { colors: [0x050508], emissive: [0], pivot: [4.5, 4.5, 0] });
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
  const BODY = 0, TRIM = 1, DARK = 2, LED = 3, DOOR = 4;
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
  }
  return new StackModel(open ? 'locker-open' : 'locker', c, {
    colors: [body, trim, 0x101014, open ? 0x303034 : 0x5aff7a, mixRGB(body, 0xffffff, 0.12)],
    emissive: open ? [] : [LED],
    pivot: [2.5, 2, 0],
  });
}

/** Stripe colour per trade good: fuel, minerals, weapons, medicine, contraband, tech parts. */
export const GOOD_COLORS = [0xff9a30, 0xb08a5a, 0xff4040, 0xf0f4f8, 0xb050ff, 0x40e0ff];

/** A sealed cargo pod (front toward +y) with a glowing stripe in its good's colour; opened = lid off, empty. */
export function buildCargoPod(stripe: number, open: boolean): StackModel {
  const c = new StackCanvas(6, 5, 7);
  const BODY = 0, RIB = 1, STRIPE = 2, DARK = 3;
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
  }
  return new StackModel(open ? 'pod-open' : 'pod', c, {
    colors: [0x5a6068, 0x3a3e46, open ? 0x30343a : stripe, 0x121418],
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

/** A medkit: white case with a glowing red cross. */
export function buildMedkit(): StackModel {
  const c = new StackCanvas(5, 5, 3);
  c.box(0, 0, 0, 4, 4, 1, 0);
  c.box(2, 0, 2, 2, 4, 2, 1);
  c.box(0, 2, 2, 4, 2, 2, 1);
  c.box(0, 0, 2, 0, 0, 2, 0);
  return new StackModel('medkit', c, { colors: [0xe8ecf0, 0xff3040], emissive: [1], pivot: [2.5, 2.5, 0] });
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
export function buildPilotRing(): StackModel {
  const c = new StackCanvas(13, 13, 1);
  c.layer(0, (x, y) => {
    const d = Math.hypot(x - 6, (y - 6) * 1.15);
    return d > 3.6 && d < 6.2 && ((x + y) & 1) === 0 ? 0 : -1;
  });
  return new StackModel('pilot-ring', c, { colors: [0x8ff0ff], emissive: [0], pivot: [6.5, 6.5, 0] });
}
