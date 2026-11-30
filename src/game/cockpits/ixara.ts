import { hex } from '../../render/color';
import type { Vec } from '../../render/mesh';
import type { Style } from '../../ui/cockpit/kit';
import { S_ENG, S_JAM, S_PWR } from '../../ui/cockpit/sig';
import { at, block, bowPlating, bowTransform, buildControls, combinerFrame, consoleShell, face,
  FIRST_INSTRUMENT, F_REF, instrumentWindow, jewelLamp, onPlane, join, lamp, onQuad, pane, PIC_H, PIC_W, placardPlate,
  plane, RADAR_D, radarDish, rect, rib as strut, ribPath, screenHousing, shadeTable, slab, solid, strip, stud, vent,
  type CockpitDesign, type CockpitGeometry, type Instrument, type Jewel, type Model, type Plane } from './kit';

/** Race 8 (Ixara) cockpit style: cool pearl-enamel metal, slate-teal seams and luminous seafoam-cyan hive trim. */
const IXARA_STYLE: Style = {
  ramp: [0x5e6c6c, 0x92a2a2, 0xc4d2d0, 0xecf4f2],
  trim: 0x5af0d0,
  glow: 0x5af0d0,
  screen: 0x08201c,
  motif: 'hex',
  head: 'dome',
};

// Cabin metals: brushed pearl-mint alloy, slate-teal structure, abyssal teal recesses, and hive-gold hardware accents.
const PEARL = 0xdceae7, ENAMEL = 0xb8ccca, SLATE = 0x728a8c, TEAL_DK = 0x3b5356;
const ABYSS = 0x162729, IRON = 0x485e60, SEAM = 0x24393b, BEVEL = 0xeef8f6;
const CYAN = 0x5af0d0, MINT = 0x9ae8d8;
const GOLD = 0xe4b852, GOLD_LT = 0xffdc82, GOLD_DK = 0x9e7428;

// Heavy freighter variant: deeper industrial slate-teal girders with pearl trim and hive-gold clamps.
const HAUL_PANEL = 0x9ab0b0, HAUL_SLATE = 0x597173, HAUL_DK = 0x2f4548;

const fighterMat = {
  panel: ENAMEL, iron: IRON, bronze: SLATE, gold: PEARL, gilt: CYAN,
  ivory: PEARL, bevel: BEVEL, seam: SEAM, dark: ABYSS,
};
const shuttleMat = {
  panel: PEARL, iron: SLATE, bronze: SLATE, gold: ENAMEL, gilt: CYAN,
  ivory: BEVEL, bevel: BEVEL, seam: SEAM, dark: ABYSS,
};
const transportMat = {
  panel: HAUL_PANEL, iron: HAUL_DK, bronze: HAUL_SLATE, gold: GOLD, gilt: GOLD_LT,
  ivory: ENAMEL, bevel: PEARL, seam: SEAM, dark: ABYSS,
};

type Mat = typeof fighterMat;

const ixaraRib = (m: Model, a: Vec, b: Vec, w: number, d: number, c: number, stripe = CYAN, edge = PEARL, side = SLATE): void =>
  strut(m, a, b, w, d, c, stripe, [edge, side, ABYSS], side);

const cabinScale = (p: Vec): Vec => [p[0] * .53, p[1] * .53, p[2] * .53];

/** Recolour control bases and grips to Ixara slate-teal, pearl metal and hive-gold while keeping human leather gloves. */
function ixaraHardware(color: number): number {
  switch (color) {
    case 0x725035: return SLATE;
    case 0xd3a04d: return ENAMEL;
    case 0xf2c14e: return CYAN;
    case 0x2e2531: return ABYSS;
    case 0x2a201c: return 0x233739;
    case 0x4a3a32: return 0x425b5d;
    case 0x4c4448: return IRON;
    case 0x1a1618: return 0x142325;
    case 0x2e282c: return 0x293f41;
    case 0xd23a2a: return GOLD_LT;
    default: return color;
  }
}

/** Cool metallic shading for Ixara cabins: slate-teal shadows, crisp sunlit mint-white highlights. */
function ixaraShade(color: number, level: number): number {
  let r = color & 0xff, g = (color >> 8) & 0xff, b = (color >> 16) & 0xff;
  const f = level / 0.85;
  if (f <= 1) {
    r = r * (f * 0.90 + 0.01);
    g = g * (f * 0.96 + 0.02);
    b = b * (f * 0.99 + 0.03);
  } else {
    const k = Math.min(1, (f - 1) * 0.85);
    r += (242 - r) * k;
    g += (255 - g) * k;
    b += (250 - b) * k;
  }
  r = Math.min(255, Math.max(0, Math.round(r)));
  g = Math.min(255, Math.max(0, Math.round(g)));
  b = Math.min(255, Math.max(0, Math.round(b)));
  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
}

const IXARA_SHADE = shadeTable(ixaraShade);

/** A machined hexagonal metal gusset / locus boss centred at `c`, facing roughly toward the pilot. */
function hexBoss(mesh: Model, c: Vec, rx: number, ry: number, depth: number, faceCol: number, sideCol: number, coreCol = 0, coreInk = 0): void {
  const [cx, cy, cz] = c;
  const ring = (s: number, dz: number): Vec[] => Array.from({ length: 6 }, (_, i) => {
    const a = i * Math.PI / 3 + Math.PI / 6;
    return [cx + Math.cos(a) * rx * s, cy + Math.sin(a) * ry * s, cz + dz];
  });
  const back = ring(1, depth), front = ring(.78, 0);
  const from = mesh.length;
  join(mesh, back, front, [PEARL, sideCol, ABYSS, sideCol, sideCol, PEARL]);
  face(mesh, front, faceCol);
  solid(mesh, from, [cx, cy, cz + depth * .5]);
  if (coreCol || coreInk) {
    const inner = ring(.42, -.005);
    face(mesh, inner, coreCol || ABYSS, 0, coreInk);
  }
}

/** A 3D hexagonal honeycomb module cell standing on a console quad (u, v, lift). */
function hexCellOnQuad(mesh: Model, q: readonly Vec[], u: number, v: number, ru: number, rv: number, h: number, topCol: number, sideCol: number, glowCol = 0, ink = 0): Vec {
  const ring = (s: number, lift: number): Vec[] => Array.from({ length: 6 }, (_, i) => {
    const a = i * Math.PI / 3;
    return onQuad(q, u + Math.cos(a) * ru * s, v + Math.sin(a) * rv * s, lift);
  });
  const base = ring(1, .003), rim = ring(.86, h);
  join(mesh, base, rim, [PEARL, sideCol, ABYSS, sideCol, sideCol, PEARL]);
  if (glowCol || ink) {
    const well = ring(.58, h), lens = ring(.54, h - .006);
    join(mesh, rim, well, [topCol]);
    join(mesh, well, lens, [ABYSS]);
    face(mesh, lens, glowCol || ABYSS, 0, ink);
  } else {
    face(mesh, rim, topCol);
  }
  return onQuad(q, u, v, h + .005);
}

/**
 * Toed-in screen housing coordinate frame: `spread` sets how wide the consoles sit, `toe` tips each screen toward
 * the pilot, and `tilt` leans it back cleanly.
 */
interface LecternCfg { spread: number; y0: number; z0: number; toe: number; tilt: number }

const lecternAt = (cfg: LecternCfg, side: number, u: number, v: number, d: number): Vec =>
  [side * (cfg.spread + u + v * .09), cfg.y0 - v * .64 + u * .075, cfg.z0 - v * cfg.tilt + u * cfg.toe + d];

function buildLectern(mesh: Model, cfg: LecternCfg, side: number, mat: Mat, rimCol: number, wallCol: number): void {
  const p = (u: number, v: number, d: number): Vec => lecternAt(cfg, side, u, v, d);
  screenHousing(mesh, p, side > 0 ? 1 : 0, [.86, .58], mat, () => {
    const plate = (d: number): Vec[] => [p(.16, -.78, d), p(.50, -.78, d), p(.50, -.59, d), p(.16, -.59, d)];
    placardPlate(mesh, plate(-.215), plate(-.17), rimCol, wallCol);
  });
}

function housingPlane(cfg: LecternCfg, side: number, d: number): Plane {
  const q = (u: number, v: number): Vec => cabinScale(lecternAt(cfg, side, u, v, d));
  return plane(q(0, 0), q(1, 0), q(0, 1));
}

function hood(mesh: Model, cfg: LecternCfg, side: number, ins: Instrument, mat: Mat, pad = 3, foot = 10): Plane {
  const P = housingPlane(cfg, side, -.06), B = housingPlane(cfg, side, .28);
  const x0 = ins.x - ins.w / 2 - 3 - pad, x1 = ins.x + ins.w / 2 + 3 + pad;
  const y0 = ins.y - ins.h / 2 - 3 - pad, y1 = ins.y + ins.h / 2 + 3 + foot;
  slab(mesh, rect(P, x0, y0, x1, y1, 0), rect(B, x0, y0, x1, y1, 0), mat.panel, mat);
  return P;
}

function lipPlate(mesh: Model, cfg: LecternCfg, side: number, u0: number, u1: number, mat: Mat): Plane {
  const q = (u: number, v: number, d: number): Vec => cabinScale(lecternAt(cfg, side, u, v, d));
  const front = [q(u0, -.86, -.215), q(u1, -.86, -.215), q(u1, -.62, -.215), q(u0, -.62, -.215)];
  const back = [q(u0, -.86, -.15), q(u1, -.86, -.15), q(u1, -.62, -.15), q(u0, -.62, -.15)];
  slab(mesh, front, back, mat.bronze, mat, false);
  return plane(front[0], front[1], front[2]);
}

/**
 * Hexagonal-bezel radar scope (12-gon outer hexagonal-chamfered bezel round a 12-gon aperture so the 45 px circular
 * sweep is unoccluded while the housing reads as a machined Ixara hexagon).
 */
function buildHexRadar(mesh: Model, cy: number, cz: number, outerCol: readonly number[], innerCol: readonly number[]): void {
  const hex12 = (r: number, d: number, hexness: number): Vec[] => Array.from({ length: 12 }, (_, i) => {
    const a = i * Math.PI / 6;
    // Modulate every alternate vertex slightly to give a crisp 6-sided chamfered hex silhouette outside.
    const k = 1 + hexness * (i % 2 === 0 ? .07 : -.03);
    const x = r * k * Math.cos(a), y = r * k * Math.sin(a);
    return [x, cy + y * .92, cz + y * .40 + d];
  });
  const rim = hex12(.44, .04, 1);
  const ring = hex12(.37, -.06, .8);
  const inside = hex12(.308, -.06, 0);
  const display: Vec[] = [
    [-.31, cy + .285, cz + .084], [.31, cy + .285, cz + .084],
    [.31, cy - .285, cz - .162], [-.31, cy - .285, cz - .162],
  ];
  radarDish(mesh, rim, ring, inside, display, outerCol, innerCol);
}

/** Convex 7-vertex hexagonal combiner glass (first edge is the horizontal foot). */
interface CombinerCfg {
  z: number; lean: number; bot: number;
  hwBot: number; midLow: number; hwMid: number; midHigh: number; hwTop: number; apex: number;
}

function makeCombinerGlass(c: CombinerCfg): readonly Vec[] {
  const g = (x: number, y: number): Vec => [x, y, c.z + (y - c.bot) * c.lean];
  return [
    g(-c.hwBot, c.bot),
    g(c.hwBot, c.bot),
    g(c.hwMid, c.midLow),
    g(c.hwTop, c.midHigh),
    g(0, c.apex),
    g(-c.hwTop, c.midHigh),
    g(-c.hwMid, c.midLow),
  ];
}

interface UfpCfg { y0: number; y1: number; z: number; lean: number; hw: number; depth: number }

function buildCombinerAndUfp(mesh: Model, comb: CombinerCfg, glass: readonly Vec[], ufp: UfpCfg, frameTop: number, frameSide: number, bodyCol: number): Plane {
  const { y0, y1, z, lean, hw, depth } = ufp, zb = z - (y0 - y1) * lean;
  // Chamfered 6-sided hexagonal UFP faceplate.
  const front: Vec[] = [[-hw, y0, z], [hw, y0, z], [hw, y1, zb], [-hw, y1, zb]];
  const back = front.map(([x, y, w]): Vec => [x, y, w + depth]);
  const from = mesh.length;
  face(mesh, front, bodyCol);
  join(mesh, front, back, [PEARL, SLATE, ABYSS, SLATE]);
  solid(mesh, from, [0, (y0 + y1) / 2, z + depth / 2]);
  // Machined projector cap and recessed dark lens slot for the live beat strip.
  block(mesh, 0, y0 + .006, z + .09, hw + .010, .008, .098, frameTop, frameSide);
  block(mesh, 0, y0 + .018, z + .09, .088, .007, .048, IRON, SLATE, CYAN);
  face(mesh, [[-.072, y0 - .006, z - .002], [.072, y0 - .006, z - .002], [.072, y0 - .023, z - .006], [-.072, y0 - .023, z - .006]], ABYSS);

  for (const side of [-1, 1]) {
    ixaraRib(mesh, [side * (hw * .76), y0 + .01, z + .06], [side * comb.hwBot, comb.bot, comb.z],
      1.2 * comb.z / F_REF, .016, frameTop, 0, PEARL, frameSide);
  }
  combinerFrame(mesh, glass, (sx, sy) => {
    const d = (comb.z - comb.bot * comb.lean) / (1 - sy * comb.lean);
    return [sx * d, sy * d, comb.z + (sy * d - comb.bot) * comb.lean];
  }, frameTop, frameSide);

  return plane([-1, y0, z], [1, y0, z], [1, y1, zb]);
}

const STATUS_LAMPS: CockpitGeometry['statusLamps'] = [
  [hex(0x284e4c), hex(0x6affdf)],
  [hex(0x4c4428), hex(0xffdc78)],
  [hex(0x4e2d2c), hex(0xff8264)],
  [hex(0x2c4a58), hex(0x9ae8ff)],
];
const IXARA_RADAR = {
  diameter: RADAR_D,
  ground: hex(0x071a18),
  grid: hex(0x2e7d74),
  mark: hex(0x7affdf),
  glass: hex(0x09221f),
};

// Shared bow helpers: helm horizon at 0.34 of an 80-degree vertical view.
const TIP = Math.atan((0.5 - 0.34) * 2 * Math.tan(40 * Math.PI / 180));
const cab = bowTransform(TIP);
const pix = (p: Vec): number => Math.hypot(p[0], p[1], p[2]) / F_REF;

const HULL_MINT = 0x9ae8d8, HULL_MINT_LT = 0xc9f8ee, HULL_TEAL = 0x479f99, HULL_DEEP = 0x245358;
const HULL_SEAM = 0x16363a, HULL_GLOW = 0x97ffc1;
const FANG_GOLD = 0xf2c258, FANG_LT = 0xffe49a, FANG_DK = 0xa87928;

/** Build one curved, faceted gold mandible / pincer on side `s` (-1 port, +1 starboard) in hull eye-relative units. */
function buildMandible(mesh: Model, s: number, stations: readonly [y: number, xIn: number, xMid: number, xOut: number, zTop: number, zBot: number][]): void {
  const pt = (x: number, y: number, z: number): Vec => cab(s * x, y, z);
  for (let i = 1; i < stations.length; i++) {
    const [y0, xi0, xm0, xo0, zt0, zb0] = stations[i - 1];
    const [y1, xi1, xm1, xo1, zt1, zb1] = stations[i];
    const zMid0 = (zt0 + zb0) * .5, zMid1 = (zt1 + zb1) * .5;
    // Inner dorsal bevel (catches bright gold highlight), outer dorsal slope, inner serration wall, outer flank.
    const faces: [Vec[], number][] = [
      [[pt(xi0, y0, zMid0), pt(xm0, y0, zt0), pt(xm1, y1, zt1), pt(xi1, y1, zMid1)], FANG_LT],
      [[pt(xm0, y0, zt0), pt(xo0, y0, zMid0), pt(xo1, y1, zMid1), pt(xm1, y1, zt1)], FANG_GOLD],
      [[pt(xi1, y1, zMid1), pt(xi1, y1, zb1), pt(xi0, y0, zb0), pt(xi0, y0, zMid0)], FANG_DK],
      [[pt(xo0, y0, zMid0), pt(xo0, y0, zb0), pt(xo1, y1, zb1), pt(xo1, y1, zMid1)], FANG_DK],
    ];
    for (const [q, col] of faces) face(mesh, s > 0 ? q : [...q].reverse(), col);
    // Transverse joint band between mandible segments.
    if (i < stations.length - 1) {
      const w = 0.055;
      const seam = [pt(xi1, y1 - w, zMid1 + .004), pt(xm1, y1 - w, zt1 + .004), pt(xm1, y1 + w, zt1 + .004), pt(xi1, y1 + w, zMid1 + .004)];
      face(mesh, s > 0 ? seam : [...seam].reverse(), FANG_DK);
    }
  }
}

// =====================================================================================================================
// 1. IXARA FIGHTER (C_FIGHTER) — "Coherence" Wasp Interceptor
// =====================================================================================================================

const FIGHTER_LECTERN: LecternCfg = { spread: 1.54, y0: -1.05, z0: 2.40, toe: .135, tilt: .31 };
const FIGHTER_COMB: CombinerCfg = {
  z: 1.64, lean: .17, bot: .11,
  hwBot: .34, midLow: .38, hwMid: .45, midHigh: .67, hwTop: .39, apex: .95,
};
const FIGHTER_COMB_GLASS = makeCombinerGlass(FIGHTER_COMB);
const FIGHTER_UFP: UfpCfg = { y0: -.435, y1: -.69, z: 1.52, lean: .22, hw: .255, depth: .20 };
const FIGHTER_PROJECTOR: Vec = [0, -.45, 1.517];

const FIGHTER_INST: readonly Instrument[] = [
  { kind: 'ann', w: 50, h: 15, x: 0, y: 61 },
  { kind: 'arm', w: 40, h: 15, ground: 0x061916, x: -130, y: 16 },
  { kind: 'nav', w: 30, h: 30, x: 130, y: 9 },
  { kind: 'strip', w: 52, h: 5, x: 77, y: 37.5 },
];

const FIGHTER_LAMPS: readonly Vec[] = [[-.46, -1.09, 1.89], [-.27, -1.09, 1.89], [.27, -1.09, 1.89], [.46, -1.09, 1.89]];
const FIGHTER_LIGHTS: readonly Vec[] = [[-1.60, -.72, 2.27], [1.60, -.72, 2.27], [0, -1.05, 2.30]];

function buildFighterCabin(): { cabin: Model; placards: { at: Vec; text: string }[]; jewels: Jewel[] } {
  const mesh: Model = [];
  // Steeply raked pointed-hex central compound-eye arch: starts low and wide at the outer coaming and sweeps diagonally
  // up, inward and back over the pilot's head, flanked by angled lateral hexagonal ommatidia cells.
  const mainArch: Vec[] = [
    [4.42, -1.04, 3.32],
    [3.36, .18, 3.20],
    [1.90, 1.48, 2.90],
    [0, 2.46, 2.54],
  ];
  for (const side of [-1, 1]) {
    const path = mainArch.map(([x, y, z]): Vec => [side * x, y, z]);
    ribPath(mesh, path, .086, .082, ENAMEL, CYAN, [PEARL, SLATE, ABYSS], SLATE);

    // Overhead raked canopy spine and temple ribs sweeping back over the pilot's head.
    ixaraRib(mesh, [side * 1.90, 1.48, 2.90], [side * .82, 2.22, 1.78], .042, .048, SLATE, CYAN);
    ixaraRib(mesh, [side * .82, 2.22, 1.78], [0, 2.52, 1.48], .044, .050, SLATE, GOLD);

    // Peripheral hexagonal ommatidia ribs branching outboard and aft from the hex vertices.
    ixaraRib(mesh, [side * 3.36, .18, 3.20], [side * 5.05, -.08, 2.35], .054, .064, ENAMEL, CYAN);
    ixaraRib(mesh, [side * 3.36, .18, 3.20], [side * 4.55, 1.28, 2.48], .048, .056, ENAMEL, GOLD);
    ixaraRib(mesh, [side * 1.90, 1.48, 2.90], [side * 4.55, 1.28, 2.48], .050, .058, ENAMEL, CYAN);
    ixaraRib(mesh, [side * 1.90, 1.48, 2.90], [side * 3.65, 2.15, 2.02], .044, .050, SLATE, CYAN);
    ixaraRib(mesh, [side * 4.42, -1.04, 3.32], [side * 5.05, -.08, 2.35], .072, .082, SLATE, GOLD);

    // Machined hexagonal node bosses with hive-gold studs at the compound-eye vertices.
    hexBoss(mesh, [side * 3.36, .18, 3.13], .068, .068, .045, PEARL, SLATE, GOLD_LT);
    hexBoss(mesh, [side * 1.90, 1.48, 2.83], .062, .062, .042, PEARL, SLATE, CYAN);
    hexBoss(mesh, [side * 4.32, -.98, 3.24], .075, .052, .038, SLATE, TEAL_DK, GOLD);

    // Subtle seafoam tint in the main raked facets, slightly deeper in the peripheral ommatidia cells, plus a glint.
    const base: Vec = [0, -1.24, 3.38];
    for (let i = 1; i < path.length; i++) {
      pane(mesh, [path[i - 1], path[i], base], 0x62d4be, i > 2 ? .032 : .045);
    }
    pane(mesh, [[side * 3.36, .18, 3.20], [side * 4.55, 1.28, 2.48], [side * 1.90, 1.48, 2.90]], 0x4fb8a8, .078);
    pane(mesh, [[side * 4.42, -1.04, 3.32], [side * 5.05, -.08, 2.35], [side * 4.55, 1.28, 2.48], [side * 3.36, .18, 3.20]], 0x469e94, .085);
    pane(mesh, [[side * .28, 2.08, 2.66], [side * 1.52, 1.58, 2.88], [side * 1.56, 1.55, 2.88], [side * .30, 2.05, 2.66]], 0xc4fff2, .20);
  }

  // Furniture (scaled by cabinScale into the inner cockpit envelope).
  const furnitureStart = mesh.length;
  const lip: Vec[] = [
    [-4.55, -.58, 2.62], [-2.55, -.68, 2.86], [-.96, -.95, 2.98], [-.52, -1.20, 3.12],
    [.52, -1.20, 3.12], [.96, -.95, 2.98], [2.55, -.68, 2.86], [4.55, -.58, 2.62],
  ];
  for (let i = 1; i < lip.length; i++) {
    const a = lip[i - 1], b = lip[i];
    const down = ([x, y, z]: Vec): Vec => [x, y - .42, z - .48];
    const floor = ([x, y, z]: Vec): Vec => [x, y - 2.0, z - .86];
    const cap = mesh.length;
    ixaraRib(mesh, a, b, .044, .076, SLATE, i === 4 ? GOLD : CYAN);
    const shelf = [a, b, down(b), down(a)];
    face(mesh, shelf, i === 4 ? TEAL_DK : PEARL);
    if (i !== 4) {
      const long = Math.hypot(b[0] - a[0], b[2] - a[2]) > 1;
      for (const u of long ? [.33, .67] : [.5]) {
        strip(mesh, shelf, u - .008, u + .008, .10, 1, SEAM);
        strip(mesh, shelf, u + .008, u + .022, .10, 1, BEVEL);
      }
      strip(mesh, shelf, 0, 1, .58, .62, CYAN);
      const [a0, a1, b1, b0] = mesh[cap].points;
      const front = [a0, b0, b1, a1];
      const span = F_REF * Math.hypot(b0[0] / b0[2] - a0[0] / a0[2], b0[1] / b0[2] - a0[1] / a0[2]);
      const count = Math.max(1, Math.round(span / 14));
      for (let k = 0; k < count; k++) stud(mesh, front, (k + .5) / count, .76, .015, GOLD_LT);
    }
    face(mesh, [down(a), down(b), floor(b), floor(a)], i === 4 ? ABYSS : SLATE);
    if (i === 2 || i === 6) {
      ixaraRib(mesh, at(down(a), floor(a), .12), at(down(b), floor(b), .12), .018, .014, CYAN, 0);
    }
  }

  let swarmAt: Vec = [0, 0, 1];
  for (const side of [-1, 1]) {
    buildLectern(mesh, FIGHTER_LECTERN, side, fighterMat, PEARL, SLATE);
    const top: Vec[] = [[side * 2.40, -.92, 2.16], [side * 4.70, -.70, 2.52], [side * 4.25, -1.20, 1.34], [side * 2.38, -1.25, 1.40]];
    const bottom = top.map(([x, y, z], i): Vec => [x - (i === 0 || i === 3 ? side * .56 : 0), y - .90, z]);
    consoleShell(mesh, top, bottom, SLATE, [ABYSS, ENAMEL, SLATE, TEAL_DK]);
    const deck = [top[0], top[1], top[2], top[3]];
    const cheek = [top[0], top[3], bottom[3], bottom[0]];

    // Sculpted 3D hexagonal honeycomb cells on the side console decks.
    if (side < 0) {
      // Three luminous cyan-mint SWARM coherence locus cells on the port cluster.
      hexCellOnQuad(mesh, deck, .22, .34, .075, .085, .032, PEARL, SLATE, CYAN);
      swarmAt = hexCellOnQuad(mesh, deck, .38, .28, .075, .085, .036, PEARL, SLATE, MINT);
      hexCellOnQuad(mesh, deck, .31, .50, .075, .085, .030, PEARL, SLATE, CYAN);
    } else {
      hexCellOnQuad(mesh, deck, .25, .34, .080, .090, .028, ENAMEL, SLATE, GOLD_LT);
      hexCellOnQuad(mesh, deck, .41, .44, .075, .085, .024, ENAMEL, SLATE);
    }

    strip(mesh, cheek, .04, .40, .40, .76, SEAM);
    strip(mesh, cheek, .05, .39, .42, .74, ENAMEL, .011);
    vent(mesh, cheek, .08, .21, .47, 4, .038, .021, ABYSS, .015);
    for (let i = 0; i < 3; i++) {
      const [x, y, z] = onQuad(cheek, .09 + i * .075, .66, .040);
      hexBoss(mesh, [x, y, z], .022, .022, .018, PEARL, SLATE, i === 1 ? CYAN : GOLD);
    }
  }

  const radarPlate: Vec = [-.10, -1.63, 1.99];
  buildHexRadar(mesh, -1.41, 2.16, [SLATE, PEARL, ENAMEL, CYAN], [PEARL, BEVEL, ENAMEL, SLATE]);
  block(mesh, radarPlate[0], radarPlate[1], radarPlate[2] + .014, .092, .044, .014, PEARL, SLATE);
  for (let i = 0; i < FIGHTER_LAMPS.length; i++) {
    const [x, y, z] = FIGHTER_LAMPS[i];
    block(mesh, x, y, z, .062, .040, .032, SLATE, PEARL);
    lamp(mesh, [x, y, z - .037], [.032, .018, .009], ABYSS, SLATE, i + 1);
  }

  for (const f of mesh.slice(furnitureStart)) {
    f.points = f.points.map(cabinScale);
    f.center = cabinScale(f.center);
  }

  const ufpP = buildCombinerAndUfp(mesh, FIGHTER_COMB, FIGHTER_COMB_GLASS, FIGHTER_UFP, PEARL, SLATE, ENAMEL);
  const planes: Plane[] = [
    ufpP,
    hood(mesh, FIGHTER_LECTERN, -1, FIGHTER_INST[1], fighterMat),
    hood(mesh, FIGHTER_LECTERN, 1, FIGHTER_INST[2], fighterMat),
    lipPlate(mesh, FIGHTER_LECTERN, 1, -.80, .12, fighterMat),
  ];
  FIGHTER_INST.forEach((ins, i) => instrumentWindow(mesh, planes[i], ins, FIRST_INSTRUMENT + i, fighterMat, ins.kind === 'strip' ? 1 : 2));

  const jPlate = lipPlate(mesh, FIGHTER_LECTERN, -1, -.80, .12, fighterMat);
  const jewels = [
    jewelLamp(mesh, jPlate, { label: 'PWR', ink: 5, sig: S_PWR }, -97.5, -87.5, 39, fighterMat),
    jewelLamp(mesh, jPlate, { label: 'ENG', ink: 6, sig: S_ENG }, -78.5, -68.5, 41, fighterMat),
    jewelLamp(mesh, jPlate, { label: 'JAM', ink: 7, sig: S_JAM }, -59.5, -49.5, 43, fighterMat),
  ];

  const placards = [
    { at: cabinScale(lecternAt(FIGHTER_LECTERN, -1, .33, -.685, -.215)), text: 'SHIP' },
    { at: cabinScale(lecternAt(FIGHTER_LECTERN, 1, .33, -.685, -.215)), text: 'TACT' },
    { at: cabinScale(radarPlate), text: 'RDR' },
    { at: cabinScale([swarmAt[0], swarmAt[1] + .05, swarmAt[2] - .06]), text: 'SWARM' },
  ];
  return { cabin: mesh, placards, jewels };
}

/** Wasp interceptor bow: sleek faceted mint/teal insectoid head carapace and twin forward-swept gold mandibles. */
const FIGHTER_BOW_CUT = [-3.2, 4.5, -3.5, 3.2, 11.5, 3.0] as const;

function buildFighterBow(): Model {
  const mesh: Model = [];
  const Y0 = 0.85, Y1 = 3.45;
  const R = -0.74, Mx = 0.48, Mz = -0.84, Sx = 1.18, Sz = -1.04, Ex = 1.72, Ez = -1.36;
  const { facet, strip: bStrip } = bowPlating(mesh, cab);
  const seams = [1.55, 2.35, 3.05];
  const across = (y: number, x: number, z: number): number => {
    const p = cab(x, y, z), w = pix(p);
    const k = Math.hypot(p[0], p[1], p[2]) / Math.max(0.05, Math.abs(p[1]) + 0.25 * p[2]);
    return 1.2 * w * Math.min(6, k);
  };
  const sections: [number, number, number, number, number][] = [
    [0, R, Mx, Mz, HULL_MINT],
    [Mx, Mz, Sx, Sz, HULL_TEAL],
    [Sx, Sz, Ex, Ez, HULL_DEEP],
  ];
  for (const s of [-1, 1]) {
    for (const [x0, z0, x1, z1, col] of sections) {
      facet(s, x0, z0, x1, z1, Y0, Y1, col);
      const mx = (x0 + x1) * .5, mz = (z0 + z1) * .5;
      for (const y of seams) {
        const w = across(y, s * mx, mz);
        bStrip(s, x0, z0, x1, z1, 0, 1, y - w * .5, y + w * .5, HULL_SEAM);
        bStrip(s, x0, z0, x1, z1, 0, 1, y - w * 1.5, y - w * .5, col === HULL_DEEP ? HULL_TEAL : HULL_MINT_LT);
      }
      const lw = across(Y1, s * mx, mz);
      bStrip(s, x0, z0, x1, z1, 0, 1, Y1 - lw, Y1, col === HULL_DEEP ? FANG_GOLD : HULL_MINT_LT);
    }
    // Median hive-gold spine inlay and luminous compound-ocelli sensor slits on the cheeks.
    bStrip(s, 0, R, Mx, Mz, 0, .14, Y0 + .15, Y1 - .1, FANG_GOLD);
    bStrip(s, Mx, Mz, Sx, Sz, .62, .84, 2.05, 3.15, HULL_GLOW);
    // Tapered front brow closing the wasp head between the mandibles.
    const brow: Vec[] = [cab(0, Y1, R), cab(s * Mx, Y1, Mz), cab(s * .82, 3.85, -1.16), cab(0, 3.92, -1.08)];
    face(mesh, s > 0 ? brow : [...brow].reverse(), HULL_TEAL);

    // Long, sleek forward-swept gold mandibles flanking the wasp head.
    buildMandible(mesh, s, [
      [2.35, 1.52, 1.88, 2.28, -.92, -1.30],
      [3.35, 1.58, 1.92, 2.26, -.88, -1.24],
      [4.40, 1.42, 1.70, 1.98, -.90, -1.22],
      [5.35, 1.24, 1.34, 1.46, -.96, -1.14],
    ]);
  }
  return mesh;
}

export const ixaraFighter: CockpitDesign = {
  style: IXARA_STYLE,
  pictureSize: [PIC_W, PIC_H],
  bowCut: FIGHTER_BOW_CUT,
  build() {
    const { cabin, placards, jewels } = buildFighterCabin();
    return {
      cabin,
      bow: buildFighterBow(),
      bowNear: 1.8,
      controls: buildControls([1.18, -.71, .92], [-1.20, -.71, .92], ixaraHardware),
      combiner: FIGHTER_COMB_GLASS,
      projector: FIGHTER_PROJECTOR,
      instruments: FIGHTER_INST,
      placards: placards.map(p => ({ ...p, ink: hex(0x163032), bevel: hex(0xeaf8f5) })),
      jewels: jewels.map(j => ({ ...j, inkColor: hex(0xdff8f2), bevel: hex(0x163032) })),
      screenLights: FIGHTER_LIGHTS.map(cabinScale),
      lampLights: FIGHTER_LAMPS.map(cabinScale),
      statusLamps: STATUS_LAMPS,
      radar: IXARA_RADAR,
      displayOff: hex(ABYSS),
      light: { shade: IXARA_SHADE, spill: hex(0x66f0d6), sunRim: hex(0xe8fff8) },
    };
  },
};

// =====================================================================================================================
// 2. IXARA SHUTTLE (C_SHUTTLE) — "Transit Node" Ladybird Courier
// =====================================================================================================================

const SHUTTLE_LECTERN: LecternCfg = { spread: 1.58, y0: -1.06, z0: 2.42, toe: .12, tilt: .30 };
const SHUTTLE_COMB: CombinerCfg = {
  z: 1.66, lean: .16, bot: .11,
  hwBot: .38, midLow: .38, hwMid: .48, midHigh: .66, hwTop: .42, apex: .90,
};
const SHUTTLE_COMB_GLASS = makeCombinerGlass(SHUTTLE_COMB);
// Slimmer, lower courier center bridge housing the speed strip right under the combiner so the broad beetle bow shows.
const SHUTTLE_UFP: UfpCfg = { y0: -.445, y1: -.64, z: 1.53, lean: .20, hw: .285, depth: .18 };
const SHUTTLE_PROJECTOR: Vec = [0, -.46, 1.527];

// Distinct courier layout: speed strip on the central bridge bar, annunciator on a port-inner courier pod, ARM on port
// outer wing, NAV on starboard hood, jewels on the starboard screen lip, and a co-pilot station glimpsed to starboard.
const SHUTTLE_INST: readonly Instrument[] = [
  { kind: 'ann', w: 50, h: 15, x: -74, y: 20 },
  { kind: 'arm', w: 40, h: 15, ground: 0x071d1a, x: -134, y: 12 },
  { kind: 'nav', w: 30, h: 30, x: 132, y: 9 },
  { kind: 'strip', w: 52, h: 5, x: 0, y: 55.5 },
];

const ROUTE_BOARD: Instrument = { kind: 'ann', w: 50, h: 15, x: 74, y: 20 };

const SHUTTLE_LAMPS: readonly Vec[] = [[-.48, -1.11, 1.90], [-.28, -1.11, 1.90], [.28, -1.11, 1.90], [.48, -1.11, 1.90]];
const SHUTTLE_LIGHTS: readonly Vec[] = [[-1.64, -.73, 2.29], [1.64, -.73, 2.29], [0, -1.07, 2.32]];

function buildShuttleCabin(): { cabin: Model; placards: { at: Vec; text: string }[]; jewels: Jewel[] } {
  const mesh: Model = [];
  // Wide, airy 3-bay panoramic geodesic courier canopy: sleek inner diagonal courier pillars and wide outer compound
  // side-galleries framing three stacked hexagonal ommatidia cells on each flank, raking overhead.
  const outerArch: Vec[] = [
    [4.90, -.96, 3.26],
    [3.92, .26, 3.12],
    [2.52, 1.58, 2.82],
    [.96, 2.38, 2.50],
    [0, 2.52, 2.42],
  ];
  const innerPillar: Vec[] = [
    [3.58, -.98, 3.34],
    [2.92, .36, 3.18],
    [2.52, 1.58, 2.82],
  ];
  for (const side of [-1, 1]) {
    const outPath = outerArch.map(([x, y, z]): Vec => [side * x, y, z]);
    const inPath = innerPillar.map(([x, y, z]): Vec => [side * x, y, z]);
    ribPath(mesh, outPath, .068, .066, PEARL, CYAN, [BEVEL, SLATE, ABYSS], SLATE);
    ribPath(mesh, inPath, .052, .054, PEARL, GOLD, [BEVEL, SLATE, ABYSS], SLATE);

    // Cross-ties dividing the side gallery between inner and outer pillars into raked hexagonal courier panes.
    ixaraRib(mesh, [side * 2.92, .36, 3.18], [side * 3.92, .26, 3.12], .038, .044, ENAMEL, CYAN);
    ixaraRib(mesh, [side * 3.92, .26, 3.12], [side * 5.25, .88, 2.28], .042, .048, ENAMEL, CYAN);
    ixaraRib(mesh, [side * 2.52, 1.58, 2.82], [side * 4.45, 1.96, 2.04], .040, .046, SLATE, CYAN);
    ixaraRib(mesh, [side * 2.52, 1.58, 2.82], [side * 1.18, 2.24, 1.72], .038, .044, ENAMEL, CYAN);
    ixaraRib(mesh, [side * .96, 2.38, 2.50], [0, 2.48, 1.52], .038, .044, SLATE, GOLD);

    hexBoss(mesh, [side * 2.92, .36, 3.12], .052, .052, .036, BEVEL, SLATE, CYAN);
    hexBoss(mesh, [side * 3.92, .26, 3.06], .056, .056, .038, PEARL, SLATE, GOLD_LT);
    hexBoss(mesh, [side * 2.52, 1.58, 2.76], .058, .058, .038, BEVEL, SLATE, CYAN);

    // Panoramic glazing: airy pale tint in the wide central windscreen, cooler tint in the side hex gallery.
    pane(mesh, [[0, -1.20, 3.38], [side * 3.58, -.98, 3.34], [side * 2.92, .36, 3.18], [side * 2.52, 1.58, 2.82], [0, 2.52, 2.42]], 0x76e6d0, .035);
    pane(mesh, [[side * 3.58, -.98, 3.34], [side * 4.90, -.96, 3.26], [side * 3.92, .26, 3.12], [side * 2.92, .36, 3.18]], 0x52bda8, .072);
    pane(mesh, [[side * 2.92, .36, 3.18], [side * 3.92, .26, 3.12], [side * 2.52, 1.58, 2.82]], 0x5cc8b4, .068);
    pane(mesh, [[side * .35, 2.02, 2.58], [side * 2.10, 1.62, 2.80], [side * 2.14, 1.59, 2.80], [side * .38, 1.99, 2.58]], 0xd4fff6, .19);
  }

  const furnitureStart = mesh.length;
  // Swept, low-slung pearl-enamel courier dash deck with a broader central view bay.
  const lip: Vec[] = [
    [-4.85, -.54, 2.58], [-2.80, -.65, 2.86], [-1.10, -.94, 3.00], [-.64, -1.18, 3.12],
    [.64, -1.18, 3.12], [1.10, -.94, 3.00], [2.80, -.65, 2.86], [4.85, -.54, 2.58],
  ];
  for (let i = 1; i < lip.length; i++) {
    const a = lip[i - 1], b = lip[i];
    const down = ([x, y, z]: Vec): Vec => [x, y - .40, z - .46];
    const floor = ([x, y, z]: Vec): Vec => [x, y - 2.0, z - .84];
    ixaraRib(mesh, a, b, .038, .068, ENAMEL, i === 4 ? GOLD_LT : CYAN);
    const shelf = [a, b, down(b), down(a)];
    face(mesh, shelf, i === 4 ? SLATE : BEVEL);
    if (i !== 4) {
      strip(mesh, shelf, .48, .50, .08, 1, SEAM);
      strip(mesh, shelf, 0, 1, .52, .56, CYAN);
      strip(mesh, shelf, 0, 1, .60, .63, GOLD);
    }
    face(mesh, [down(a), down(b), floor(b), floor(a)], i === 4 ? TEAL_DK : ENAMEL);
  }

  for (const side of [-1, 1]) {
    buildLectern(mesh, SHUTTLE_LECTERN, side, shuttleMat, BEVEL, SLATE);
    const top: Vec[] = [[side * 2.44, -.90, 2.18], [side * 4.95, -.66, 2.56], [side * 4.45, -1.18, 1.34], [side * 2.40, -1.24, 1.40]];
    const bottom = top.map(([x, y, z], i): Vec => [x - (i === 0 || i === 3 ? side * .54 : 0), y - .90, z]);
    consoleShell(mesh, top, bottom, ENAMEL, [ABYSS, PEARL, SLATE, TEAL_DK]);
    const deck = [top[0], top[1], top[2], top[3]];
    const cheek = [top[0], top[3], bottom[3], bottom[0]];

    hexCellOnQuad(mesh, deck, .22, .32, .072, .082, .028, BEVEL, SLATE, CYAN);
    hexCellOnQuad(mesh, deck, .36, .46, .072, .082, .026, BEVEL, SLATE, side < 0 ? MINT : GOLD_LT);
    strip(mesh, cheek, .05, .42, .42, .74, SEAM);
    strip(mesh, cheek, .06, .41, .44, .72, PEARL, .010);
    vent(mesh, cheek, .09, .22, .48, 3, .036, .020, ABYSS, .014);
  }

  // Glimpsed co-pilot station on the far right (the ROUTE board stands on its own hood above the right screen).
  {
    // Empty co-pilot contoured dome headrest & side bolster glimpsed at the starboard side of the wider shuttle cabin.
    const seatBack: Vec[] = [[2.88, -.62, 1.72], [3.56, -.56, 1.88], [3.62, -1.42, 1.66], [2.84, -1.46, 1.52]];
    const seatRear = seatBack.map(([x, y, z]): Vec => [x + .12, y, z + .18]);
    consoleShell(mesh, seatBack, seatRear, SLATE, [TEAL_DK, PEARL, ABYSS, SLATE]);
    strip(mesh, seatBack, .16, .84, .14, .82, TEAL_DK, .014);
    strip(mesh, seatBack, .22, .78, .20, .26, CYAN, .018);
    // Domed Ixara headrest crest atop the co-pilot seat.
    hexBoss(mesh, [3.20, -.44, 1.80], .24, .18, .12, PEARL, SLATE, CYAN);
  }

  const radarPlate: Vec = [-.10, -1.65, 2.00];
  buildHexRadar(mesh, -1.40, 2.18, [ENAMEL, BEVEL, PEARL, CYAN], [BEVEL, PEARL, ENAMEL, SLATE]);
  block(mesh, radarPlate[0], radarPlate[1], radarPlate[2] + .014, .092, .044, .014, BEVEL, SLATE);
  for (let i = 0; i < SHUTTLE_LAMPS.length; i++) {
    const [x, y, z] = SHUTTLE_LAMPS[i];
    block(mesh, x, y, z, .060, .038, .030, SLATE, PEARL);
    lamp(mesh, [x, y, z - .035], [.031, .017, .009], ABYSS, SLATE, i + 1);
  }

  for (const f of mesh.slice(furnitureStart)) {
    f.points = f.points.map(cabinScale);
    f.center = cabinScale(f.center);
  }

  const ufpP = buildCombinerAndUfp(mesh, SHUTTLE_COMB, SHUTTLE_COMB_GLASS, SHUTTLE_UFP, BEVEL, SLATE, PEARL);
  const planes: Plane[] = [
    hood(mesh, SHUTTLE_LECTERN, -1, SHUTTLE_INST[0], shuttleMat, 3, 14),
    hood(mesh, SHUTTLE_LECTERN, -1, SHUTTLE_INST[1], shuttleMat, 3, 10),
    hood(mesh, SHUTTLE_LECTERN, 1, SHUTTLE_INST[2], shuttleMat),
    ufpP,
  ];
  SHUTTLE_INST.forEach((ins, i) => instrumentWindow(mesh, planes[i], ins, FIRST_INSTRUMENT + i, shuttleMat, ins.kind === 'strip' ? 1 : 2));

  // Starboard courier ROUTE telemetry board on a hood mirroring the port annunciator, clear above the right screen.
  const RP = hood(mesh, SHUTTLE_LECTERN, 1, { ...ROUTE_BOARD, y: ROUTE_BOARD.y - 4, h: ROUTE_BOARD.h + 8 }, shuttleMat, 3, 10);
  {
    const { x, y, w, h } = ROUTE_BOARD, x0 = x - w / 2, y0 = y - h / 2;
    face(mesh, rect(RP, x0 - 1, y0 - 1, x0 + w + 1, y0 + h + 1, .004), ABYSS);
    // Glowing cyan/gold transit waypoint bars across the ROUTE board.
    for (let k = 0; k < 3; k++) {
      const v0 = y0 + 1 + k * 4.6;
      face(mesh, rect(RP, x0 + 2, v0, x0 + 2 + (w - 4) * (.42 + k * .22), v0 + 3, .008), k === 1 ? GOLD_LT : CYAN);
    }
  }
  const routeAt = onPlane(RP, ROUTE_BOARD.x, ROUTE_BOARD.y - ROUTE_BOARD.h / 2 - 5, .01);

  // Jewels mounted on the RIGHT housing's top lip for the shuttle; port lip gets a NODE placard + cyan locus studs.
  const jPlate = lipPlate(mesh, SHUTTLE_LECTERN, 1, -.12, .80, shuttleMat);
  const jewels = [
    jewelLamp(mesh, jPlate, { label: 'PWR', ink: 5, sig: S_PWR }, 50.5, 60.5, 43, shuttleMat),
    jewelLamp(mesh, jPlate, { label: 'ENG', ink: 6, sig: S_ENG }, 69.5, 79.5, 41, shuttleMat),
    jewelLamp(mesh, jPlate, { label: 'JAM', ink: 7, sig: S_JAM }, 88.5, 98.5, 39, shuttleMat),
  ];
  lipPlate(mesh, SHUTTLE_LECTERN, -1, -.78, -.16, shuttleMat);

  const placards = [
    { at: cabinScale(lecternAt(SHUTTLE_LECTERN, -1, .33, -.685, -.215)), text: 'SHIP' },
    { at: cabinScale(lecternAt(SHUTTLE_LECTERN, 1, .33, -.685, -.215)), text: 'TACT' },
    { at: cabinScale(radarPlate), text: 'RDR' },
    { at: routeAt, text: 'ROUTE' },
    { at: cabinScale(lecternAt(SHUTTLE_LECTERN, -1, -.47, -.74, -.219)), text: 'TRANSIT' },
  ];
  return { cabin: mesh, placards, jewels };
}

/** Ladybird courier bow: broad domed mint carapace split by a dark median suture, gold trim spots, and stout mandibles. */
const SHUTTLE_BOW_CUT = [-3.2, 5.2, -3.5, 3.2, 12.5, 3.0] as const;

function buildShuttleBow(): Model {
  const mesh: Model = [];
  const Y0 = 0.95, Y1 = 3.85;
  // Broader, gentler dome section than the fighter's narrow wasp head.
  const R = -0.66, Mx = 0.78, Mz = -0.74, Sx = 1.62, Sz = -0.96, Ex = 2.28, Ez = -1.34;
  const { facet, strip: bStrip } = bowPlating(mesh, cab);
  const seams = [1.85, 2.85];
  const across = (y: number, x: number, z: number): number => {
    const p = cab(x, y, z), w = pix(p);
    const k = Math.hypot(p[0], p[1], p[2]) / Math.max(0.05, Math.abs(p[1]) + 0.25 * p[2]);
    return 1.2 * w * Math.min(6, k);
  };
  const sections: [number, number, number, number, number][] = [
    [0, R, Mx, Mz, HULL_MINT],
    [Mx, Mz, Sx, Sz, HULL_MINT],
    [Sx, Sz, Ex, Ez, HULL_TEAL],
  ];
  for (const s of [-1, 1]) {
    for (const [x0, z0, x1, z1, col] of sections) {
      facet(s, x0, z0, x1, z1, Y0, Y1, col);
      const mx = (x0 + x1) * .5, mz = (z0 + z1) * .5;
      for (const y of seams) {
        const w = across(y, s * mx, mz);
        bStrip(s, x0, z0, x1, z1, 0, 1, y - w * .5, y + w * .5, HULL_SEAM);
        bStrip(s, x0, z0, x1, z1, 0, 1, y - w * 1.4, y - w * .5, HULL_MINT_LT);
      }
    }
    // Dark beetle median suture down the crown, flanked by hive-gold trim beads and ladybird carapace spots.
    bStrip(s, 0, R, Mx, Mz, 0, .09, Y0, Y1, HULL_DEEP);
    bStrip(s, 0, R, Mx, Mz, .09, .16, Y0 + .1, Y1 - .1, FANG_GOLD);
    bStrip(s, Mx, Mz, Sx, Sz, .28, .56, 2.10, 2.62, FANG_GOLD);
    bStrip(s, Mx, Mz, Sx, Sz, .42, .68, 3.05, 3.48, FANG_GOLD);

    // Rounded front nose cap sloping down so the curved gold mandibles show ahead at the outer corners.
    const capIn: Vec[] = [cab(0, Y1, R), cab(s * Mx, Y1, Mz), cab(s * .68, 4.35, -1.16), cab(0, 4.42, -1.12)];
    const capOut: Vec[] = [cab(s * Mx, Y1, Mz), cab(s * Sx, Y1, Sz), cab(s * 1.32, 4.25, -1.24), cab(s * .68, 4.35, -1.16)];
    face(mesh, s > 0 ? capIn : [...capIn].reverse(), HULL_TEAL);
    face(mesh, s > 0 ? capOut : [...capOut].reverse(), HULL_DEEP);

    buildMandible(mesh, s, [
      [3.25, 1.55, 1.92, 2.26, -.96, -1.32],
      [4.15, 1.44, 1.78, 2.08, -.92, -1.26],
      [5.05, 1.06, 1.26, 1.44, -.98, -1.18],
    ]);
  }
  return mesh;
}

export const ixaraShuttle: CockpitDesign = {
  style: IXARA_STYLE,
  pictureSize: [PIC_W, PIC_H],
  bowCut: SHUTTLE_BOW_CUT,
  build() {
    const { cabin, placards, jewels } = buildShuttleCabin();
    return {
      cabin,
      bow: buildShuttleBow(),
      bowNear: 1.8,
      controls: buildControls([1.22, -.72, .92], [-1.23, -.72, .92], ixaraHardware),
      combiner: SHUTTLE_COMB_GLASS,
      projector: SHUTTLE_PROJECTOR,
      instruments: SHUTTLE_INST,
      placards: placards.map(p => ({ ...p, ink: hex(0x163032), bevel: hex(0xf2fffc) })),
      jewels: jewels.map(j => ({ ...j, inkColor: hex(0xe8fff8), bevel: hex(0x163032) })),
      screenLights: SHUTTLE_LIGHTS.map(cabinScale),
      lampLights: SHUTTLE_LAMPS.map(cabinScale),
      statusLamps: STATUS_LAMPS,
      radar: IXARA_RADAR,
      displayOff: hex(ABYSS),
      light: { shade: IXARA_SHADE, spill: hex(0x70f5dc), sunRim: hex(0xeffffa) },
    };
  },
};

// =====================================================================================================================
// 3. IXARA TRANSPORT (C_TRANSPORT) — "Deep Locus" Scarab Freighter Cab
// =====================================================================================================================

const TRANSPORT_LECTERN: LecternCfg = { spread: 1.56, y0: -1.05, z0: 2.39, toe: .13, tilt: .29 };
const TRANSPORT_COMB: CombinerCfg = {
  z: 1.64, lean: .16, bot: .11,
  hwBot: .38, midLow: .38, hwMid: .48, midHigh: .67, hwTop: .43, apex: .91,
};
const TRANSPORT_COMB_GLASS = makeCombinerGlass(TRANSPORT_COMB);
const TRANSPORT_UFP: UfpCfg = { y0: -.435, y1: -.69, z: 1.51, lean: .21, hw: .275, depth: .22 };
const TRANSPORT_PROJECTOR: Vec = [0, -.45, 1.507];

// Utilitarian freighter layout: NAV on port hood, speed strip on port lip, ARM on starboard hood, jewels on starboard
// lip, annunciator on heavy bolted UFP, plus a 12-bay HOLD cargo matrix on a hood above the right screen.
const TRANSPORT_INST: readonly Instrument[] = [
  { kind: 'ann', w: 50, h: 15, x: 0, y: 61 },
  { kind: 'nav', w: 30, h: 30, x: -131, y: 9 },
  { kind: 'arm', w: 40, h: 15, ground: 0x0b1a16, x: 131, y: 16 },
  { kind: 'strip', w: 52, h: 5, x: -77, y: 37.5 },
];

const HOLD_BOARD: Instrument = { kind: 'ann', w: 46, h: 16, x: 74, y: 22 };

const TRANSPORT_LAMPS: readonly Vec[] = [[-.48, -1.09, 1.88], [-.29, -1.09, 1.88], [.25, -1.09, 1.88], [.44, -1.09, 1.88]];
const TRANSPORT_LIGHTS: readonly Vec[] = [[-1.62, -.72, 2.26], [1.62, -.72, 2.26], [0, -1.05, 2.29]];

function buildTransportCabin(): { cabin: Model; placards: { at: Vec; text: string }[]; jewels: Jewel[] } {
  const mesh: Model = [];
  // Heavy-gauge Deep Locus box-girder canopy: thick converging diagonal slate-teal girders with hive-gold clamp collars,
  // raked multi-pane side & upper-corner skylight bays, and an overhead hauler beacon switch pod on the starboard brow.
  const girder: Vec[] = [
    [4.62, -.94, 3.24],
    [3.48, .34, 3.06],
    [2.12, 1.58, 2.74],
    [0, 2.44, 2.40],
  ];
  for (const side of [-1, 1]) {
    const path = girder.map(([x, y, z]): Vec => [side * x, y, z]);
    ribPath(mesh, path, .118, .106, HAUL_SLATE, GOLD, [ENAMEL, HAUL_DK, ABYSS], HAUL_DK);

    // Heavy diagonal skylight tie-bar across the upper outer corner and aft-sweeping side/roof girders.
    ixaraRib(mesh, [side * 3.48, .34, 3.06], [side * 1.44, 2.02, 2.56], .058, .064, HAUL_PANEL, GOLD, PEARL, HAUL_SLATE);
    ixaraRib(mesh, [side * 3.48, .34, 3.06], [side * 5.20, .12, 2.22], .078, .086, HAUL_SLATE, GOLD, ENAMEL, HAUL_DK);
    ixaraRib(mesh, [side * 2.12, 1.58, 2.74], [side * 4.45, 1.88, 2.00], .068, .074, HAUL_SLATE, CYAN, ENAMEL, HAUL_DK);
    ixaraRib(mesh, [side * 2.12, 1.58, 2.74], [side * .88, 2.30, 1.66], .062, .068, HAUL_DK, GOLD, ENAMEL, HAUL_SLATE);
    ixaraRib(mesh, [side * 4.62, -.94, 3.24], [side * 5.20, .12, 2.22], .094, .098, HAUL_DK, GOLD, ENAMEL, HAUL_SLATE);

    // Bolted hexagonal gold clamp-collars and heavy gusset bosses at girder joints.
    hexBoss(mesh, [side * 3.48, .34, 2.97], .088, .088, .054, GOLD, GOLD_DK, CYAN);
    hexBoss(mesh, [side * 2.12, 1.58, 2.66], .082, .082, .050, GOLD, GOLD_DK, PEARL);
    block(mesh, side * 4.05, -.30, 3.08, .058, .042, .042, GOLD, GOLD_DK);
    block(mesh, side * 2.80, .96, 2.83, .052, .038, .038, GOLD, GOLD_DK);

    // Multi-pane armored glazing: clear center, tinted upper-corner skylight triangle, deeper quarter-window panes.
    pane(mesh, [[0, -1.18, 3.34], [side * 4.62, -.94, 3.24], [side * 3.48, .34, 3.06], [side * 1.44, 2.02, 2.56], [0, 2.44, 2.40]], 0x62cbb8, .040);
    pane(mesh, [[side * 3.48, .34, 3.06], [side * 2.12, 1.58, 2.74], [side * 1.44, 2.02, 2.56]], 0x4aa89a, .088);
    pane(mesh, [[side * 4.62, -.94, 3.24], [side * 5.20, .12, 2.22], [side * 3.48, .34, 3.06]], 0x3e9288, .095);
    pane(mesh, [[side * .26, 2.00, 2.50], [side * 1.32, 1.88, 2.60], [side * 1.35, 1.85, 2.60], [side * .28, 1.97, 2.50]], 0xc8fff0, .18);
  }

  // Angled overhead hauler beacon/aux switch pod tucked high along the starboard raked brow girder.
  {
    const oFront: Vec[] = [[2.16, 1.56, 2.64], [3.10, 1.20, 2.76], [3.26, .92, 2.82], [2.28, 1.28, 2.70]];
    const oBack = oFront.map(([x, y, z]): Vec => [x + .06, y + .10, z + .14]);
    consoleShell(mesh, oFront, oBack, HAUL_SLATE, [HAUL_DK, ENAMEL, ABYSS, HAUL_DK]);
    const p1 = onQuad(oFront, .32, .52, .016), p2 = onQuad(oFront, .68, .52, .016);
    block(mesh, p1[0], p1[1], p1[2], .028, .022, .016, GOLD, GOLD_DK, GOLD_LT);
    block(mesh, p2[0], p2[1], p2[2], .028, .022, .016, ENAMEL, HAUL_SLATE, CYAN);
  }

  const furnitureStart = mesh.length;
  // Heavy, squared-off utilitarian freighter coaming with bolted plates and port-side hazard striping.
  const lip: Vec[] = [
    [-4.75, -.54, 2.58], [-2.65, -.64, 2.84], [-1.02, -.92, 2.96], [-.56, -1.18, 3.10],
    [.56, -1.18, 3.10], [1.02, -.92, 2.96], [2.65, -.64, 2.84], [4.75, -.54, 2.58],
  ];
  for (let i = 1; i < lip.length; i++) {
    const a = lip[i - 1], b = lip[i];
    const down = ([x, y, z]: Vec): Vec => [x, y - .44, z - .48];
    const floor = ([x, y, z]: Vec): Vec => [x, y - 2.0, z - .86];
    const cap = mesh.length;
    ixaraRib(mesh, a, b, .054, .086, HAUL_DK, GOLD, ENAMEL, HAUL_SLATE);
    const shelf = [a, b, down(b), down(a)];
    face(mesh, shelf, i === 4 ? HAUL_DK : HAUL_PANEL);
    if (i !== 4) {
      for (const u of [.25, .50, .75]) {
        strip(mesh, shelf, u - .009, u + .009, .08, 1, SEAM);
        strip(mesh, shelf, u + .009, u + .024, .08, 1, PEARL);
      }
      strip(mesh, shelf, 0, 1, .60, .65, GOLD);
      const [a0, a1, b1, b0] = mesh[cap].points;
      const front = [a0, b0, b1, a1];
      const span = F_REF * Math.hypot(b0[0] / b0[2] - a0[0] / a0[2], b0[1] / b0[2] - a0[1] / a0[2]);
      const count = Math.max(1, Math.round(span / 10));
      for (let k = 0; k < count; k++) stud(mesh, front, (k + .5) / count, .76, .018, GOLD_LT);
    }
    face(mesh, [down(a), down(b), floor(b), floor(a)], i === 4 ? ABYSS : HAUL_SLATE);
  }

  for (const side of [-1, 1]) {
    buildLectern(mesh, TRANSPORT_LECTERN, side, transportMat, GOLD, HAUL_SLATE);
    const top: Vec[] = [[side * 2.42, -.90, 2.16], [side * 4.85, -.68, 2.54], [side * 4.38, -1.20, 1.34], [side * 2.38, -1.25, 1.40]];
    const bottom = top.map(([x, y, z], i): Vec => [x - (i === 0 || i === 3 ? side * .56 : 0), y - .92, z]);
    consoleShell(mesh, top, bottom, HAUL_SLATE, [ABYSS, HAUL_PANEL, HAUL_SLATE, HAUL_DK]);
    const deck = [top[0], top[1], top[2], top[3]];
    const cheek = [top[0], top[3], bottom[3], bottom[0]];

    // Heavy industrial hex-bolt cells and cooling vents on the hauler side consoles.
    hexCellOnQuad(mesh, deck, .24, .36, .082, .092, .034, HAUL_PANEL, HAUL_DK, GOLD_LT);
    hexCellOnQuad(mesh, deck, .40, .48, .082, .092, .030, HAUL_PANEL, HAUL_DK, CYAN);
    strip(mesh, cheek, .04, .42, .38, .78, SEAM);
    strip(mesh, cheek, .05, .41, .40, .76, HAUL_PANEL, .012);
    vent(mesh, cheek, .07, .24, .45, 5, .040, .022, ABYSS, .016);

    if (side < 0) {
      // Industrial gold-and-abyss hazard chevron plate beside the port throttle quadrant.
      const ledge = [
        onQuad(cheek, .06, .28, .006), onQuad(cheek, .28, .28, .006),
        onQuad(cheek, .28, .37, .056), onQuad(cheek, .06, .37, .056),
      ];
      face(mesh, ledge, HAUL_DK);
      for (let i = 0; i < 5; i++) {
        const u = .04 + i * .16;
        face(mesh, [
          onQuad(ledge, u, .12, .004), onQuad(ledge, u + .15, .12, .004),
          onQuad(ledge, u + .24, .86, .004), onQuad(ledge, u + .09, .86, .004),
        ], i % 2 ? ABYSS : GOLD_LT);
      }
    }
  }

  const radarPlate: Vec = [-.52, -1.56, 1.96];
  buildHexRadar(mesh, -1.38, 2.14, [HAUL_DK, GOLD, HAUL_PANEL, GOLD_LT], [GOLD, PEARL, HAUL_PANEL, HAUL_SLATE]);
  block(mesh, radarPlate[0], radarPlate[1], radarPlate[2] + .014, .092, .044, .014, GOLD, HAUL_DK);
  for (let i = 0; i < TRANSPORT_LAMPS.length; i++) {
    const [x, y, z] = TRANSPORT_LAMPS[i];
    block(mesh, x, y, z, .064, .042, .034, HAUL_DK, GOLD);
    lamp(mesh, [x, y, z - .038], [.033, .019, .010], ABYSS, GOLD_DK, i + 1);
  }

  for (const f of mesh.slice(furnitureStart)) {
    f.points = f.points.map(cabinScale);
    f.center = cabinScale(f.center);
  }

  const ufpP = buildCombinerAndUfp(mesh, TRANSPORT_COMB, TRANSPORT_COMB_GLASS, TRANSPORT_UFP, GOLD, HAUL_SLATE, HAUL_PANEL);
  const planes: Plane[] = [
    ufpP,
    hood(mesh, TRANSPORT_LECTERN, -1, TRANSPORT_INST[1], transportMat),
    hood(mesh, TRANSPORT_LECTERN, 1, TRANSPORT_INST[2], transportMat),
    lipPlate(mesh, TRANSPORT_LECTERN, -1, -.12, .80, transportMat),
  ];
  TRANSPORT_INST.forEach((ins, i) => instrumentWindow(mesh, planes[i], ins, FIRST_INSTRUMENT + i, transportMat, ins.kind === 'strip' ? 1 : 2));

  // 12-bay HOLD cargo load matrix on a hood inboard of the ARM hood, clear above the right screen.
  const HP = hood(mesh, TRANSPORT_LECTERN, 1, { ...HOLD_BOARD, y: HOLD_BOARD.y - 4, h: HOLD_BOARD.h + 8 }, transportMat, 2, 10);
  {
    const { x, y, w, h } = HOLD_BOARD, x0 = x - w / 2, y0 = y - h / 2;
    face(mesh, rect(HP, x0 - 1, y0 - 1, x0 + w + 1, y0 + h + 1, .004), ABYSS);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 6; col++) {
        const cx = x0 + 2 + col * 7.2, cy = y0 + 1.5 + row * 6;
        const cellCol = (row === 1 && col >= 4) ? GOLD_LT : (col === 2 && row === 0) ? MINT : CYAN;
        face(mesh, rect(HP, cx, cy, cx + 5, cy + 4, .008), cellCol);
      }
    }
    // Load-balance trim bar along the bottom of the HOLD board.
    face(mesh, rect(HP, x0 + 2, y0 + h - 3, x0 + w - 12, y0 + h - 1.5, .008), GOLD);
  }
  const holdAt = onPlane(HP, HOLD_BOARD.x, HOLD_BOARD.y - HOLD_BOARD.h / 2 - 5, .01);

  const jPlate = lipPlate(mesh, TRANSPORT_LECTERN, 1, -.12, .80, transportMat);
  const jewels = [
    jewelLamp(mesh, jPlate, { label: 'PWR', ink: 5, sig: S_PWR }, 49.5, 59.5, 43, transportMat),
    jewelLamp(mesh, jPlate, { label: 'ENG', ink: 6, sig: S_ENG }, 68.5, 78.5, 41, transportMat),
    jewelLamp(mesh, jPlate, { label: 'JAM', ink: 7, sig: S_JAM }, 87.5, 97.5, 39, transportMat),
  ];

  const placards = [
    { at: cabinScale(lecternAt(TRANSPORT_LECTERN, -1, .33, -.685, -.215)), text: 'SHIP' },
    { at: cabinScale(lecternAt(TRANSPORT_LECTERN, 1, .33, -.685, -.215)), text: 'TACT' },
    { at: cabinScale(radarPlate), text: 'RDR' },
    { at: holdAt, text: 'HOLD' },
  ];
  return { cabin: mesh, placards, jewels };
}

/** Scarab freighter bow: long plated mint/teal foredeck shield and massive curved gold scarab pincers at the bow. */
const TRANSPORT_BOW_CUT = [-3.8, 9.2, -3.5, 3.8, 16.5, 3.0] as const;

function buildTransportBow(): Model {
  const mesh: Model = [];
  const Y0 = 1.35, Y1 = 5.65;
  const R = -1.04, Mx = 0.85, Mz = -1.12, Sx = 1.78, Sz = -1.30, Ex = 2.42, Ez = -1.68;
  const { facet, strip: bStrip } = bowPlating(mesh, cab);
  const seams = [2.35, 3.55, 4.75];
  const across = (y: number, x: number, z: number): number => {
    const p = cab(x, y, z), w = pix(p);
    const k = Math.hypot(p[0], p[1], p[2]) / Math.max(0.05, Math.abs(p[1]) + 0.25 * p[2]);
    return 1.25 * w * Math.min(6, k);
  };
  const sections: [number, number, number, number, number][] = [
    [0, R, Mx, Mz, HULL_MINT],
    [Mx, Mz, Sx, Sz, HULL_TEAL],
    [Sx, Sz, Ex, Ez, HULL_DEEP],
  ];
  for (const s of [-1, 1]) {
    for (const [x0, z0, x1, z1, col] of sections) {
      facet(s, x0, z0, x1, z1, Y0, Y1, col);
      const mx = (x0 + x1) * .5, mz = (z0 + z1) * .5;
      for (const y of seams) {
        const w = across(y, s * mx, mz);
        bStrip(s, x0, z0, x1, z1, 0, 1, y - w * .5, y + w * .5, HULL_SEAM);
        bStrip(s, x0, z0, x1, z1, 0, 1, y - w * 1.5, y - w * .5, col === HULL_DEEP ? HULL_TEAL : HULL_MINT_LT);
      }
      const lw = across(Y1, s * mx, mz);
      bStrip(s, x0, z0, x1, z1, 0, 1, Y1 - lw, Y1, FANG_GOLD);
    }
    // Raised gold-trimmed median keel and armored longitudinal rib along the scarab foredeck.
    bStrip(s, 0, R, Mx, Mz, 0, .14, Y0, Y1, FANG_GOLD);
    bStrip(s, Mx, Mz, Sx, Sz, .0, .10, Y0, Y1, HULL_MINT_LT);
    bStrip(s, Mx, Mz, Sx, Sz, .52, .62, Y0 + .2, Y1 - .2, HULL_SEAM);

    // Armored front bulkhead closing the scarab head inside the pincer U-notch.
    const noseCap: Vec[] = [cab(0, Y1, R), cab(s * Mx, Y1, Mz), cab(s * .95, 6.05, -1.48), cab(0, 6.10, -1.44)];
    face(mesh, s > 0 ? noseCap : [...noseCap].reverse(), HULL_DEEP);

    // Massive curved gold scarab pincers framing the central bow notch.
    buildMandible(mesh, s, [
      [3.95, 1.88, 2.52, 3.18, -1.16, -1.62],
      [5.25, 1.94, 2.62, 3.24, -1.10, -1.56],
      [6.55, 1.56, 2.14, 2.70, -1.12, -1.52],
      [7.65, 0.96, 1.28, 1.62, -1.18, -1.46],
    ]);
  }
  return mesh;
}

export const ixaraTransport: CockpitDesign = {
  style: IXARA_STYLE,
  pictureSize: [PIC_W, PIC_H],
  bowCut: TRANSPORT_BOW_CUT,
  build() {
    const { cabin, placards, jewels } = buildTransportCabin();
    return {
      cabin,
      bow: buildTransportBow(),
      bowNear: 1.8,
      controls: buildControls([1.24, -.73, .92], [-1.25, -.73, .92], ixaraHardware),
      combiner: TRANSPORT_COMB_GLASS,
      projector: TRANSPORT_PROJECTOR,
      instruments: TRANSPORT_INST,
      placards: placards.map(p => ({ ...p, ink: hex(0x14282a), bevel: hex(0xffe8a0) })),
      jewels: jewels.map(j => ({ ...j, inkColor: hex(0xffe8a6), bevel: hex(0x14282a) })),
      screenLights: TRANSPORT_LIGHTS.map(cabinScale),
      lampLights: TRANSPORT_LAMPS.map(cabinScale),
      statusLamps: STATUS_LAMPS,
      radar: IXARA_RADAR,
      displayOff: hex(ABYSS),
      light: { shade: IXARA_SHADE, spill: hex(0x66ecd2), sunRim: hex(0xfff6dc) },
    };
  },
};
