import { hex } from '../../render/color';
import type { Vec } from '../../render/mesh';
import type { Style } from '../../ui/cockpit/kit';
import { S_ENG, S_JAM, S_PWR } from '../../ui/cockpit/sig';
import {
  at, block, bowTransform, buildControls, combinerFrame, consoleShell, face,
  FIRST_INSTRUMENT, instrumentWindow, jewelLamp, join, lamp, onQuad, pane,
  PIC_H, PIC_W, placardPlate, plane, RADAR_D, radarDish, rect, rib as strut,
  ribPath, screenHousing, shadeTable, slab, solid, strip, stud, vent,
  type CockpitDesign, type HousingMetal, type Instrument, type InstrumentMetal,
  type Model, type Plane,
} from './kit';

/** Dreyne interior style (matches STYLES[R_DREYNE] in ui/cockpit.ts). */
const DREYNE_STYLE: Style = {
  ramp: [0x200c1a, 0x38182e, 0x582844, 0x7a3a5a],
  trim: 0xf0d080,
  glow: 0xf0e2c0,
  screen: 0x160c16,
  motif: 'deco',
  head: 'round',
};

/** Rest-view nose depression angle (horizon = 0.34 at 80 deg vertical FOV). */
const TIP = Math.atan((0.5 - 0.34) * 2 * Math.tan(40 * Math.PI / 180));
const cab = bowTransform(TIP);

// Shared Dreyne hull livery swatches (matches tools/models/ships/v2/dreyne.py).
const HULL_CREAM = 0xf0e2c0, HULL_CREAM_SH = 0xd8c7a2, HULL_GOLD = 0xd6a248, HULL_GILT = 0xffdf8e;
const HULL_BURGUNDY = 0x912c4a, HULL_PLUM = 0x4f3446, HULL_SEAM = 0x5e4438, HULL_BEVEL = 0xfff2d6;

interface Palette extends HousingMetal, InstrumentMetal {
  plumDk: number;
  plum: number;
  burgundy: number;
  cream: number;
  glassMain: number;
  glassSide: number;
  glassLine: number;
}

const FIGHTER_PAL: Palette = {
  plumDk: 0x24101e, plum: 0x3f1b33, burgundy: 0x74294a, cream: 0xe6d6b8,
  panel: 0x5c2440, iron: 0x3c2234, bronze: 0x825a30, gold: 0xd8a64a, gilt: 0xf5d786,
  ivory: 0xe4d4b4, bevel: 0xf7e7c6, seam: 0x2a1222, dark: 0x1c0d18,
  glassMain: 0x59c5cb, glassSide: 0x8a6c8e, glassLine: 0xf0dce0,
};

const SHUTTLE_PAL: Palette = {
  plumDk: 0x261220, plum: 0x49213a, burgundy: 0x7e3052, cream: 0xeee0c5,
  panel: 0xcab89a, iron: 0x4b2a3e, bronze: 0x8a6236, gold: 0xdca94e, gilt: 0xf8dc92,
  ivory: 0xf0e2c6, bevel: 0xfff0d4, seam: 0x36192a, dark: 0x1d0e19,
  glassMain: 0x62c6cc, glassSide: 0x9c7b96, glassLine: 0xf6e6dc,
};

const TRANSPORT_PAL: Palette = {
  plumDk: 0x1f111b, plum: 0x35202f, burgundy: 0x5e263f, cream: 0xd4c3a4,
  panel: 0x472b3d, iron: 0x2e1c29, bronze: 0x7a562d, gold: 0xc69440, gilt: 0xebc978,
  ivory: 0xcfc0a2, bevel: 0xe6d6b6, seam: 0x21111c, dark: 0x180c15,
  glassMain: 0x55b8c0, glassSide: 0x6f5d74, glassLine: 0xe6d6c8,
};

/** Recolour control hardware to Dreyne plum-ebony and champagne brass while leaving gloves untouched. */
function dreyneHardware(c: number): number {
  switch (c) {
    case 0x2a201c: return 0x341729; // grip body -> lacquered plum-ebony
    case 0x4a3a32: return 0x562742; // grip highlight -> satin burgundy
    case 0x4c4448: return 0x4a3142; // iron -> plum gunmetal
    case 0x2e2531: return 0x22101c; // dark box -> deep plum-iron
    case 0x725035: return 0x7e582e; // bronze -> warm antique brass
    case 0xd3a04d: return 0xd8a64c; // gold -> champagne gold
    case 0xf2c14e: return 0xf4d688; // gilt -> pale deco gilt
    default: return c;
  }
}

/** Warm royal-plum shadow to champagne-gold sunlight ramp. */
function dreyneShade(color: number, level: number): number {
  let r = color & 0xff, g = (color >> 8) & 0xff, b = (color >> 16) & 0xff;
  if (level <= 1) {
    const k = level * level;
    r = r * (0.14 + 0.86 * k) + 6 * (1 - k);
    g = g * (0.09 + 0.91 * k) + 2 * (1 - k);
    b = b * (0.15 + 0.85 * k) + 8 * (1 - k);
  } else {
    const k = Math.min(0.68, (level - 1) * 0.95);
    r += (255 - r) * k;
    g += (241 - g) * k;
    b += (212 - b) * k;
  }
  r = Math.min(255, Math.max(0, Math.round(r)));
  g = Math.min(255, Math.max(0, Math.round(g)));
  b = Math.min(255, Math.max(0, Math.round(b)));
  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
}

const dreyneLight = {
  shade: shadeTable(dreyneShade),
  spill: hex(0xf2dec0),
  sunRim: hex(0xffebb8),
};

const dreyneRadar = {
  diameter: RADAR_D,
  ground: hex(0x1e0e1e),
  grid: hex(0x8e6b48),
  mark: hex(0xf5df9e),
  glass: hex(0x160c16),
};

const dreyneStatusLamps = [
  [hex(0x4b2a3c), hex(0x7ef0dc)], // shield
  [hex(0x563c28), hex(0xffdc84)], // boost
  [hex(0x582632), hex(0xff6a58)], // lock
  [hex(0x4c4254), hex(0xf6e4b8)], // comm
] as const;

function makeRib(P: Palette) {
  return (m: Model, a: Vec, b: Vec, w: number, d: number, c: number, stripe = P.gold): void =>
    strut(m, a, b, w, d, c, stripe, [P.ivory, P.bronze, P.dark], P.bronze);
}

/** Stepped Art-Deco ziggurat cap atop a screen tower (the race's signature silhouette from design.ts). */
function decoTowerCrown(
  mesh: Model,
  q: (u: number, v: number, d: number) => Vec,
  P: Palette,
  tiers: readonly (readonly [w: number, v0: number, v1: number, d0: number, d1: number])[],
): void {
  for (let i = 0; i < tiers.length; i++) {
    const [w, v0, v1, d0, d1] = tiers[i];
    const front: Vec[] = [q(-w, v0, d0), q(w, v0, d0), q(w, v1, d0), q(-w, v1, d0)];
    const back: Vec[] = [q(-w, v0, d1), q(w, v0, d1), q(w, v1, d1), q(-w, v1, d1)];
    slab(mesh, front, back, i % 2 ? P.burgundy : P.panel, P);
    // Gilt cornice band along the top of each ziggurat step.
    strip(mesh, front, 0.02, 0.98, 0.0, 0.22, i === 0 ? P.gilt : P.gold, 0.004);
  }
}

/** Twelve-sided Art-Deco chronometer / radar binnacle with gilt hour ticks. */
function decoRadarBinnacle(
  mesh: Model, cx: number, cy: number, cz: number, tiltZ: number, scale: number, P: Palette,
): void {
  const n = 12;
  const ringAt = (rx: number, ry: number, d: number): Vec[] =>
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      const dx = Math.sin(a) * rx * scale, dy = Math.cos(a) * ry * scale;
      return [cx + dx, cy + dy, cz + (dy / scale) * tiltZ + d];
    });
  const base = ringAt(0.24, 0.22, 0.055);
  const rim = ringAt(0.225, 0.205, -0.014);
  const bevel = ringAt(0.196, 0.180, -0.024);
  const inside = ringAt(0.172, 0.160, 0.004);
  join(mesh, rim, base, [P.bronze, P.gold, P.panel, P.iron]);
  const hw = 0.185 * scale, hh = 0.172 * scale;
  const display: Vec[] = [
    [cx - hw, cy + hh, cz + (hh / scale) * tiltZ + 0.006],
    [cx + hw, cy + hh, cz + (hh / scale) * tiltZ + 0.006],
    [cx + hw, cy - hh, cz - (hh / scale) * tiltZ + 0.006],
    [cx - hw, cy - hh, cz - (hh / scale) * tiltZ + 0.006],
  ];
  radarDish(mesh, rim, bevel, inside, display, [P.gold, P.gilt, P.bronze, P.gold], [P.burgundy, P.gold, P.dark, P.bronze]);
  // Twelve gilt chronometer ticks around the bezel ring.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, major = i % 3 === 0;
    const r0 = major ? 0.197 : 0.203, r1 = 0.221, w = major ? 0.009 : 0.005;
    const ux = Math.sin(a), uy = Math.cos(a), px = -uy * w, py = ux * w;
    const pt = (r: number, s: number): Vec => {
      const dx = (ux * r + px * s) * scale, dy = (uy * r + py * s) * scale;
      return [cx + dx, cy + dy, cz + (dy / scale) * tiltZ - 0.026];
    };
    face(mesh, [pt(r0, -1), pt(r0, 1), pt(r1, 1), pt(r1, -1)], major ? P.gilt : P.gold);
  }
}

/** Tapered rounded Art-Deco teardrop hull bow (matches tools/models/ships/v2/dreyne.py). */
function buildDecoBow(opts: {
  y0: number; y1: number; wMax: number; zRidge0: number; zRidge1: number;
  collarA: number; collarB: number; tipStart: number; promenade?: boolean;
}): Model {
  const mesh: Model = [];
  const { y0, y1, wMax, zRidge0, zRidge1, collarA, collarB, tipStart, promenade } = opts;
  const stations = 9;
  // Section profile across half-breadth: smooth rounded Art-Deco crown falling to hull chine & tumblehome flank.
  const prof: readonly (readonly [u: number, drop: number])[] = [
    [0.00, 0.00],
    [0.24, 0.035],
    [0.54, 0.13],
    [0.82, 0.29],
    [1.00, 0.50],
    [0.94, 0.80],
  ];
  const stY: number[] = [], stW: number[] = [], stZ: number[] = [];
  for (let i = 0; i <= stations; i++) {
    const t = i / stations;
    const y = y0 + (y1 - y0) * t;
    // Rounded teardrop planform: full aft, curving smoothly into a rounded bulbous prow nose.
    const w = wMax * Math.pow(Math.max(0.035, 1 - Math.pow(t, 1.85)), 0.56);
    // Gentle forward camber ending in a rounded prow drop at the nose tip.
    const noseDrop = t > 0.82 ? Math.pow((t - 0.82) / 0.18, 2) * 0.16 : 0;
    const z = zRidge0 + (zRidge1 - zRidge0) * Math.pow(t, 0.92) - noseDrop;
    stY.push(y); stW.push(w); stZ.push(z);
  }

  const pt = (side: number, si: number, pi: number, lift = 0): Vec => {
    const [u, drop] = prof[pi];
    const w = stW[si], scaleDrop = 0.34 + 0.66 * (w / wMax);
    return cab(side * w * u, stY[si], stZ[si] - drop * scaleDrop + lift);
  };

  for (let i = 0; i < stations; i++) {
    const ym = (stY[i] + stY[i + 1]) * 0.5;
    const inTip = ym >= tipStart;
    const inCollar = !inTip && ym >= collarA && ym <= collarB;
    for (const side of [-1, 1]) {
      for (let j = 0; j < prof.length - 1; j++) {
        const baseCol = inTip
          ? (j < 2 ? HULL_GILT : HULL_GOLD)
          : inCollar
            ? (j < 3 ? HULL_BURGUNDY : HULL_PLUM)
            : j === 0 ? HULL_CREAM : j < 3 ? HULL_CREAM_SH : j === 3 ? HULL_BURGUNDY : HULL_PLUM;
        const a0 = pt(side, i, j), a1 = pt(side, i, j + 1);
        const b1 = pt(side, i + 1, j + 1), b0 = pt(side, i + 1, j);
        face(mesh, side > 0 ? [a0, a1, b1, b0] : [a1, a0, b0, b1], baseCol);
      }
      // Gold chine speed-line running full length along the hull shoulder.
      const s0 = pt(side, i, 2, 0.005), s1 = at(pt(side, i, 2, 0.005), pt(side, i, 3, 0.005), 0.22);
      const s2 = at(pt(side, i + 1, 2, 0.005), pt(side, i + 1, 3, 0.005), 0.22), s3 = pt(side, i + 1, 2, 0.005);
      face(mesh, side > 0 ? [s0, s1, s2, s3] : [s1, s0, s3, s2], inTip ? HULL_GILT : HULL_GOLD);
    }

    // Raised gilded Art-Deco centre spine down the crown of the bow.
    const sw0 = stW[i] * 0.085, sw1 = stW[i + 1] * 0.085;
    face(mesh, [
      cab(-sw0, stY[i], stZ[i] + 0.012),
      cab(sw0, stY[i], stZ[i] + 0.012),
      cab(sw1, stY[i + 1], stZ[i + 1] + 0.012),
      cab(-sw1, stY[i + 1], stZ[i + 1] + 0.012),
    ], inTip ? HULL_GILT : HULL_GOLD);

    // Plated transverse seam + bevel highlight on intermediate hull stations.
    if (i === 2 || i === 4 || i === 6) {
      const sy = stY[i], dy = (y1 - y0) * 0.010;
      for (const side of [-1, 1]) {
        for (let j = 0; j < 3; j++) {
          const u0 = prof[j][0], u1 = prof[j + 1][0];
          const d0 = prof[j][1] * (0.34 + 0.66 * (stW[i] / wMax));
          const d1 = prof[j + 1][1] * (0.34 + 0.66 * (stW[i] / wMax));
          const q = (ya: number, yb: number, c: number, lift: number): void => {
            const p0 = cab(side * stW[i] * u0, ya, stZ[i] - d0 + lift);
            const p1 = cab(side * stW[i] * u1, ya, stZ[i] - d1 + lift);
            const p2 = cab(side * stW[i] * u1, yb, stZ[i] - d1 + lift);
            const p3 = cab(side * stW[i] * u0, yb, stZ[i] - d0 + lift);
            face(mesh, side > 0 ? [p0, p1, p2, p3] : [p1, p0, p3, p2], c);
          };
          q(sy, sy + dy, HULL_SEAM, 0.004);
          q(sy - dy * 0.9, sy, HULL_BEVEL, 0.004);
        }
      }
    }
  }

  // Optional stepped forward promenade deck hood (for the 32 m Dreyne transport liner).
  if (promenade) {
    const ya = y0 + (y1 - y0) * 0.02, yb = y0 + (y1 - y0) * 0.34;
    const za = zRidge0 + 0.085, zb = zRidge0 + (zRidge1 - zRidge0) * 0.34 + 0.055;
    const wa = wMax * 0.44, wb = wMax * 0.30;
    const top: Vec[] = [cab(-wa, ya, za), cab(wa, ya, za), cab(wb, yb, zb), cab(-wb, yb, zb)];
    const bot: Vec[] = [cab(-wa * 1.08, ya, za - 0.11), cab(wa * 1.08, ya, za - 0.11), cab(wb * 1.08, yb, zb - 0.09), cab(-wb * 1.08, yb, zb - 0.09)];
    face(mesh, top, HULL_CREAM);
    join(mesh, top, bot, [HULL_GOLD, HULL_BURGUNDY, HULL_GOLD, HULL_BURGUNDY]);
    // Gilt art-deco chevron trim across the front lip of the promenade deck.
    face(mesh, [
      cab(-wb * 0.95, yb - 0.08, zb + 0.006), cab(wb * 0.95, yb - 0.08, zb + 0.006),
      cab(wb, yb, zb + 0.006), cab(-wb, yb, zb + 0.006),
    ], HULL_GILT);
  }

  // Close the rounded nose cap at the tip.
  const last = stations;
  const noseCenter = cab(0, y1 + 0.06, stZ[last] - 0.06);
  for (const side of [-1, 1]) {
    for (let j = 0; j < prof.length - 1; j++) {
      const p0 = pt(side, last, j), p1 = pt(side, last, j + 1);
      face(mesh, side > 0 ? [p0, p1, noseCenter] : [p1, p0, noseCenter], HULL_GILT);
    }
  }
  return mesh;
}

// =====================================================================================================================
// 1. DREYNE FIGHTER (C_FIGHTER) — Aristocratic Sports Yacht / Interceptor
//    Tight single-seat wrap canopy with Art-Deco ziggurat step-arch, twin tall stepped ziggurat screen towers,
//    swept low burgundy-and-cream coaming, 12-tick gilt chronometer radar, and chamfered Deco crown combiner.
// =====================================================================================================================

const FIGHTER_BOW_CUT = [-3.6, 4.5, -5, 3.6, 11.5, 5] as const;

const S53 = (p: Vec): Vec => [p[0] * 0.53, p[1] * 0.53, p[2] * 0.53];

const fighterTowerPoint = (side: number, u: number, v: number, d: number): Vec => S53([
  side * (1.53 + u + v * 0.085),
  -1.05 - v * 0.64 + u * 0.075,
  2.36 - v * 0.31 + u * 0.15 + d,
]);

const FIGHTER_COMBINER = { z: 1.60, lean: 0.18, bot: 0.11 };
const fighterOnGlass = (x: number, y: number, d = 0): Vec =>
  [x, y, FIGHTER_COMBINER.z + (y - FIGHTER_COMBINER.bot) * FIGHTER_COMBINER.lean + d];

/** Convex Art-Deco faceted jewel-crown combiner glass. */
const FIGHTER_COMBINER_GLASS: readonly Vec[] = [
  fighterOnGlass(-0.40, 0.11),
  fighterOnGlass(0.40, 0.11),
  fighterOnGlass(0.42, 0.54),
  fighterOnGlass(0.28, 0.80),
  fighterOnGlass(0.11, 0.91),
  fighterOnGlass(-0.11, 0.91),
  fighterOnGlass(-0.28, 0.80),
  fighterOnGlass(-0.42, 0.54),
];

const FIGHTER_UFP = { y0: -0.375, y1: -0.64, z: 1.49, lean: 0.22, hw: 0.255, depth: 0.19 };
const FIGHTER_PROJECTOR: Vec = [0, -0.39, 1.487];

const FIGHTER_INSTRUMENTS: readonly Instrument[] = [
  { kind: 'ann', w: 50, h: 15, x: 0, y: 50 },
  { kind: 'arm', w: 40, h: 15, ground: 0x160c16, x: -124, y: 17 },
  { kind: 'nav', w: 30, h: 30, x: 124, y: 10 },
  { kind: 'strip', w: 52, h: 5, x: 76, y: 38 },
];

const FIGHTER_RADAR = { cx: 0, cy: -0.775, cz: 1.135, tilt: 0.36, scale: 1.05 };
const FIGHTER_LAMPS: readonly Vec[] = [
  [-0.26, -0.605, 1.04], [-0.16, -0.605, 1.04],
  [0.16, -0.605, 1.04], [0.26, -0.605, 1.04],
];

function buildFighter(): {
  cabin: Model;
  placards: { at: Vec; text: string }[];
  jewels: ReturnType<typeof jewelLamp>[];
} {
  const P = FIGHTER_PAL, rib = makeRib(P), mesh: Model = [];
  const placards: { at: Vec; text: string }[] = [];

  // Raked Art-Deco ziggurat wrap canopy: struts sweep from outer-low dash corners UP, INWARD & BACK overhead.
  const zigguratLeft: readonly Vec[] = [
    [-2.92, -1.00, 3.20],
    [-2.38, 0.38, 3.02],
    [-2.10, 0.52, 2.96], // ziggurat step 1
    [-1.56, 1.34, 2.78],
    [-1.30, 1.48, 2.72], // ziggurat step 2
    [-0.50, 2.24, 2.50],
    [0.00, 2.52, 2.38],  // overhead sunburst apex (above top of rest view)
  ];
  for (const side of [-1, 1]) {
    const path = zigguratLeft.map(([x, y, z]): Vec => [side * x, y, z]);
    ribPath(mesh, path, 0.068, 0.082, P.burgundy, P.gold, [P.ivory, P.bronze, P.dark], P.bronze);
    // Stepped gilt Art-Deco corner blocks at each ziggurat shoulder.
    for (const idx of [1, 2, 3, 4, 5]) {
      const [x, y, z] = path[idx];
      block(mesh, x, y, z - 0.088, 0.042, 0.036, 0.024, P.gilt, P.bronze);
    }
    // Secondary inward-raking sunrise mullion from outer side sill to upper ziggurat shoulder.
    rib(mesh, [side * 3.88, -0.82, 2.58], [side * 2.10, 0.52, 2.96], 0.048, 0.058, P.panel, P.gilt);
    // Overhead wrap ribs continuing aft over the pilot's head.
    rib(mesh, [side * 1.30, 1.48, 2.72], [side * 0.68, 2.18, 1.78], 0.042, 0.048, P.bronze, P.gold);
    rib(mesh, [side * 0.68, 2.18, 1.78], [0, 2.48, 1.36], 0.046, 0.052, P.bronze, P.gold);
    // Canopy waist rail sweeping aft along the cockpit sill.
    rib(mesh, [side * 2.92, -1.00, 3.20], [side * 4.35, -0.68, 2.05], 0.095, 0.105, P.panel, P.gold);
    // Upper side canopy rail wrapping back toward the headrest.
    rib(mesh, [side * 2.38, 0.38, 3.02], [side * 4.65, 1.28, 2.12], 0.052, 0.064, P.burgundy, P.gold);

    // Main forward raked glazing panes (subtle teal tint) + side wrap panes (warm rose-plum tint).
    const sill: Vec = [0, -1.08, 3.12];
    pane(mesh, [path[0], path[2], sill], P.glassMain, 0.042);
    pane(mesh, [path[2], path[4], sill], P.glassMain, 0.036);
    pane(mesh, [path[4], path[6], sill], P.glassMain, 0.030);
    pane(mesh, [[side * 3.88, -0.82, 2.58], [side * 4.65, 1.28, 2.12], path[2], path[0]], P.glassSide, 0.065);
    // Crisp specular reflection glint across each forward raked pane.
    pane(mesh, [
      [side * 0.24, 1.88, 2.66], [side * 1.18, 1.56, 2.78],
      [side * 1.22, 1.50, 2.79], [side * 0.28, 1.82, 2.67],
    ], P.glassLine, 0.09);
  }
  // Overhead central Art-Deco sunburst spine.
  rib(mesh, [0, 2.52, 2.38], [0, 2.48, 1.36], 0.052, 0.058, P.gold, P.gilt);

  // Swept low Art-Deco horseshoe coaming (dips low in the centre so the yacht bow stands clear).
  const coamFront: Vec[] = [
    [-2.92, -1.00, 3.20], [-1.55, -0.78, 2.35], [-0.52, -0.68, 2.02],
    [0.52, -0.68, 2.02], [1.55, -0.78, 2.35], [2.92, -1.00, 3.20],
  ];
  const coamNear: Vec[] = [
    [-2.35, -0.68, 1.66], [-1.34, -0.59, 1.62], [-0.46, -0.58, 1.58],
    [0.46, -0.58, 1.58], [1.34, -0.59, 1.62], [2.35, -0.68, 1.66],
  ];
  for (let i = 0; i < coamFront.length - 1; i++) {
    const q: Vec[] = [coamFront[i], coamFront[i + 1], coamNear[i + 1], coamNear[i]];
    face(mesh, q, i === 2 ? P.plum : P.burgundy);
    // Brushed cream fascia inlay + gilt pinstripe along the coaming lip.
    strip(mesh, q, 0.02, 0.98, 0.72, 0.90, P.cream, 0.004);
    strip(mesh, q, 0.0, 1.0, 0.91, 0.99, P.gold, 0.006);
    if (i !== 2) {
      strip(mesh, q, 0.48, 0.52, 0.08, 0.70, P.gold, 0.004);
      stud(mesh, q, 0.15, 0.81, 0.012, P.gilt);
      stud(mesh, q, 0.85, 0.81, 0.012, P.gilt);
    }
  }
  // Apron dropping under the coaming into the footwell.
  const apronBot = coamNear.map(([x, , z]): Vec => [x * 0.95, -1.28, z - 0.14]);
  join(mesh, coamNear, apronBot, [P.plumDk, P.iron, P.plum]);

  // Tight single-seat side consoles flanking the pilot's knees, with fluted Deco trim & cooling vents.
  for (const s of [-1, 1]) {
    const top: Vec[] = [
      [s * 1.48, -0.66, 0.42], [s * 2.18, -0.62, 0.46],
      [s * 2.32, -0.60, 1.55], [s * 1.42, -0.64, 1.48],
    ];
    const bot = top.map(([x, , z]): Vec => [x, -1.28, z]);
    consoleShell(mesh, top, bot, P.panel, [P.plum, P.gold, P.plumDk, P.burgundy]);
    strip(mesh, top, 0.05, 0.20, 0.06, 0.94, P.gold, 0.005);
    strip(mesh, top, 0.24, 0.34, 0.08, 0.92, P.cream, 0.004);
    vent(mesh, top, 0.42, 0.86, 0.18, 5, 0.095, 0.042, P.plumDk, 0.005);
    // Brass toggle switches on the side deck.
    for (let k = 0; k < 3; k++) {
      const p = onQuad(top, 0.56 + k * 0.12, 0.76, 0.014);
      block(mesh, p[0], p[1], p[2], 0.018, 0.018, 0.018, P.gilt, P.bronze);
    }
  }

  // Twin toed-in Art-Deco screen towers with stepped ziggurat crowns.
  for (const side of [-1, 1]) {
    const p = (u: number, v: number, d: number): Vec => fighterTowerPoint(side, u, v, d);
    screenHousing(mesh, p, side > 0 ? 1 : 0, [0.88, 0.59], P, () => {
      const plate = (d: number): Vec[] => [p(0.16, -0.79, d), p(0.50, -0.79, d), p(0.50, -0.60, d), p(0.16, -0.60, d)];
      placardPlate(mesh, plate(-0.215), plate(-0.17), P.gold, P.bronze);
      placards.push({ at: p(0.33, -0.695, -0.218), text: side < 0 ? 'SHIP' : 'TACT' });
    });
    // Three-step Art-Deco ziggurat crown rising above each screen housing.
    decoTowerCrown(mesh, p, P, [
      [1.02, -1.04, -0.82, -0.05, 0.42],
      [0.78, -1.24, -1.04, -0.05, 0.40],
      [0.48, -1.42, -1.24, -0.05, 0.38],
    ]);
    // Gilt fluted pilasters down the outboard cheek of each tower.
    const cheek: Vec[] = [p(1.05, -0.78, -0.04), p(1.14, -0.78, 0.44), p(1.14, 0.78, 0.44), p(1.05, 0.78, -0.04)];
    face(mesh, cheek, P.burgundy);
    for (const v of [0.22, 0.50, 0.78]) strip(mesh, cheek, 0.08, 0.92, v - 0.03, v + 0.03, P.gold, 0.004);
  }

  // Central 12-sided Art-Deco chronometer radar & four status lamps.
  decoRadarBinnacle(mesh, FIGHTER_RADAR.cx, FIGHTER_RADAR.cy, FIGHTER_RADAR.cz, FIGHTER_RADAR.tilt, FIGHTER_RADAR.scale, P);
  block(mesh, 0, -0.945, 1.075, 0.052, 0.024, 0.012, P.gold, P.bronze);
  placards.push({ at: [0, -0.945, 1.061], text: 'RDR' });
  for (let i = 0; i < FIGHTER_LAMPS.length; i++) {
    const [x, y, z] = FIGHTER_LAMPS[i];
    block(mesh, x, y, z, 0.034, 0.022, 0.018, P.gold, P.bronze);
    lamp(mesh, [x, y, z - 0.020], [0.018, 0.010, 0.005], P.dark, P.bronze, i + 1);
  }

  // Up-front Art-Deco pedestal + chamfered crown combiner.
  {
    const { y0, y1, z, lean, hw, depth } = FIGHTER_UFP, zb = z - (y0 - y1) * lean;
    const front: Vec[] = [[-hw, y0, z], [hw, y0, z], [hw, y1, zb], [-hw, y1, zb]];
    const back = front.map(([x, y, w]): Vec => [x, y, w + depth]);
    const from = mesh.length;
    face(mesh, front, P.panel);
    join(mesh, front, back, [P.gold, P.bronze, P.iron, P.bronze]);
    solid(mesh, from, [0, (y0 + y1) / 2, z + depth / 2]);
    // Stepped Deco cornice & projector lens at top of UFP.
    block(mesh, 0, y0 + 0.007, z + 0.095, hw + 0.012, 0.008, 0.102, P.gold, P.gilt);
    block(mesh, 0, y0 + 0.018, z + 0.095, 0.105, 0.008, 0.056, P.burgundy, P.gold, 0x9a7840);
    face(mesh, [
      [-0.075, y0 - 0.006, z - 0.002], [0.075, y0 - 0.006, z - 0.002],
      [0.075, y0 - 0.023, z - 0.006], [-0.075, y0 - 0.023, z - 0.006],
    ], P.dark);
    for (const s of [-1, 1]) {
      rib(mesh, [s * 0.21, y0 + 0.012, z + 0.07], [s * 0.40, FIGHTER_COMBINER.bot, FIGHTER_COMBINER.z],
        1.3 * FIGHTER_COMBINER.z / 160.9, 0.018, P.gold, P.gilt);
    }
    combinerFrame(mesh, FIGHTER_COMBINER_GLASS, (sx, sy) => {
      const d = (FIGHTER_COMBINER.z - FIGHTER_COMBINER.bot * FIGHTER_COMBINER.lean) / (1 - sy * FIGHTER_COMBINER.lean);
      return fighterOnGlass(sx * d, sy * d);
    }, P.gold, P.bronze);
  }

  // Small instruments & signal jewels on their planes.
  const ufpP = plane(
    [-1, FIGHTER_UFP.y0, FIGHTER_UFP.z],
    [1, FIGHTER_UFP.y0, FIGHTER_UFP.z],
    [1, FIGHTER_UFP.y1, FIGHTER_UFP.z - (FIGHTER_UFP.y0 - FIGHTER_UFP.y1) * FIGHTER_UFP.lean],
  );
  const towerPlane = (side: number, d: number): Plane => {
    const q = (u: number, v: number): Vec => fighterTowerPoint(side, u, v, d);
    return plane(q(0, 0), q(1, 0), q(0, 1));
  };
  const hood = (side: number, ins: Instrument): Plane => {
    const F = towerPlane(side, -0.07), B = towerPlane(side, 0.28);
    const x0 = ins.x - ins.w / 2 - 6, x1 = ins.x + ins.w / 2 + 6;
    const y0 = ins.y - ins.h / 2 - 6, y1 = ins.y + ins.h / 2 + 12;
    slab(mesh, rect(F, x0, y0, x1, y1, 0), rect(B, x0, y0, x1, y1, 0), P.panel, P);
    // Stepped gilt cap above the instrument hood.
    slab(mesh, rect(F, x0 + 5, y0 - 4, x1 - 5, y0, 0), rect(B, x0 + 5, y0 - 4, x1 - 5, y0, 0), P.gold, P);
    return F;
  };
  const friezePlate = (side: number): Plane => {
    const q = (u: number, v: number, d: number): Vec => fighterTowerPoint(side, u, v, d);
    const front = [q(-0.82, -0.86, -0.215), q(0.12, -0.86, -0.215), q(0.12, -0.62, -0.215), q(-0.82, -0.62, -0.215)];
    const back = [q(-0.82, -0.86, -0.15), q(0.12, -0.86, -0.15), q(0.12, -0.62, -0.15), q(-0.82, -0.62, -0.15)];
    slab(mesh, front, back, P.bronze, P, false);
    return plane(front[0], front[1], front[2]);
  };

  const planes: Plane[] = [ufpP, hood(-1, FIGHTER_INSTRUMENTS[1]), hood(1, FIGHTER_INSTRUMENTS[2]), friezePlate(1)];
  FIGHTER_INSTRUMENTS.forEach((ins, i) =>
    instrumentWindow(mesh, planes[i], ins, FIRST_INSTRUMENT + i, P, ins.kind === 'strip' ? 1 : 2));

  const leftFrieze = friezePlate(-1);
  const jewels = [
    jewelLamp(mesh, leftFrieze, { label: 'PWR', ink: 5, sig: S_PWR }, -96.5, -86.5, 39.5, P),
    jewelLamp(mesh, leftFrieze, { label: 'ENG', ink: 6, sig: S_ENG }, -77.5, -67.5, 41.2, P),
    jewelLamp(mesh, leftFrieze, { label: 'JAM', ink: 7, sig: S_JAM }, -58.5, -48.5, 42.9, P),
  ];

  return { cabin: mesh, placards, jewels };
}

export const dreyneFighter: CockpitDesign = {
  style: DREYNE_STYLE,
  pictureSize: [PIC_W, PIC_H],
  bowCut: FIGHTER_BOW_CUT,
  build() {
    const { cabin, placards, jewels } = buildFighter();
    return {
      cabin,
      bow: buildDecoBow({
        y0: 1.55, y1: 4.86, wMax: 1.52, zRidge0: -0.74, zRidge1: -1.24,
        collarA: 3.55, collarB: 4.18, tipStart: 4.18,
      }),
      bowNear: 1.85,
      controls: buildControls([1.17, -0.70, 0.92], [-1.20, -0.70, 0.92], dreyneHardware),
      combiner: FIGHTER_COMBINER_GLASS,
      projector: FIGHTER_PROJECTOR,
      instruments: FIGHTER_INSTRUMENTS,
      placards: placards.map(p => ({ ...p, ink: hex(0x2e1522), bevel: hex(0xf6df9c) })),
      jewels: jewels.map(j => ({ ...j, inkColor: hex(0xf6e2b4), bevel: hex(0x28121e) })),
      screenLights: [[-0.84, -0.42, 1.18], [0.84, -0.42, 1.18], [0, -0.68, 1.16]],
      lampLights: FIGHTER_LAMPS,
      statusLamps: dreyneStatusLamps,
      radar: dreyneRadar,
      displayOff: hex(FIGHTER_PAL.dark),
      light: dreyneLight,
    };
  },
};

// =====================================================================================================================
// 2. DREYNE SHUTTLE (C_SHUTTLE) — Executive Diplomatic Launch / Salon Courier
//    Roomier raked multi-pane yacht windscreen + overhead skylight brow, sweeping champagne-cream & burgundy
//    horseshoe salon desk, slim fluted Deco towers, 3D gilt salon chronometer, and starboard co-pilot station wing.
// =====================================================================================================================

const SHUTTLE_BOW_CUT = [-4.2, 5.0, -5, 4.2, 12.5, 5] as const;

const shuttleTowerPoint = (side: number, u: number, v: number, d: number): Vec => S53([
  side * (1.60 + u + v * 0.065),
  -1.06 - v * 0.63 + u * 0.068,
  2.40 - v * 0.30 + u * 0.16 + d,
]);

const SHUTTLE_COMBINER = { z: 1.62, lean: 0.16, bot: 0.12 };
const shuttleOnGlass = (x: number, y: number, d = 0): Vec =>
  [x, y, SHUTTLE_COMBINER.z + (y - SHUTTLE_COMBINER.bot) * SHUTTLE_COMBINER.lean + d];

/** Convex Art-Deco wide fan combiner glass. */
const SHUTTLE_COMBINER_GLASS: readonly Vec[] = [
  shuttleOnGlass(-0.41, 0.12),
  shuttleOnGlass(0.41, 0.12),
  shuttleOnGlass(0.45, 0.54),
  shuttleOnGlass(0.30, 0.79),
  shuttleOnGlass(0.00, 0.89),
  shuttleOnGlass(-0.30, 0.79),
  shuttleOnGlass(-0.45, 0.54),
];

const SHUTTLE_PROJECTOR: Vec = [0, -0.435, 1.50];

const SHUTTLE_INSTRUMENTS: readonly Instrument[] = [
  { kind: 'ann', w: 50, h: 15, x: -124, y: 17 },
  { kind: 'arm', w: 40, h: 15, ground: 0x160c16, x: -49, y: 40 },
  { kind: 'nav', w: 30, h: 30, x: 114, y: 10 },
  { kind: 'strip', w: 52, h: 5, x: 49, y: 40 },
];

const SHUTTLE_RADAR = { cx: 0, cy: -0.78, cz: 1.14, tilt: 0.35, scale: 1.06 };
const SHUTTLE_LAMPS: readonly Vec[] = [
  [-0.26, -0.615, 1.05], [-0.16, -0.615, 1.05],
  [0.16, -0.615, 1.05], [0.26, -0.615, 1.05],
];

/** Decorative 3D octagonal gilded Art-Deco salon clock dial on the right tower crown. */
function buildSalonClock(mesh: Model, P: Plane, cx: number, cy: number, pal: Palette): void {
  const oct = (r: number, lift: number): Vec[] =>
    Array.from({ length: 8 }, (_, i) => {
      const a = (i + 0.5) * Math.PI / 4;
      const sx = cx + Math.sin(a) * r, sy = cy - Math.cos(a) * r;
      return rect(P, sx, sy, sx + 0.01, sy + 0.01, lift)[0];
    });
  const outer = oct(11.5, 0.006), rim = oct(9.5, 0.014), dial = oct(8.0, 0.011);
  join(mesh, outer, rim, [pal.gold, pal.gilt, pal.bronze, pal.gold]);
  join(mesh, rim, dial, [pal.bronze, pal.gold]);
  face(mesh, dial, pal.plumDk);
  // Gilt clock hands (10:10 Deco poise) + centre pin.
  const hand = (dx: number, dy: number, w: number, c: number): void => {
    const q = rect(P, cx - w, cy - w, cx + dx, cy + dy, 0.015);
    face(mesh, q, c);
  };
  hand(-4.2, -3.2, 0.8, pal.gilt);
  hand(4.8, -4.6, 0.7, pal.cream);
  face(mesh, rect(P, cx - 1.2, cy - 1.2, cx + 1.2, cy + 1.2, 0.017), pal.gilt);
}

function buildShuttle(): {
  cabin: Model;
  placards: { at: Vec; text: string }[];
  jewels: ReturnType<typeof jewelLamp>[];
} {
  const P = SHUTTLE_PAL, rib = makeRib(P), mesh: Model = [];
  const placards: { at: Vec; text: string }[] = [];

  // Roomier raked multi-pane yacht windscreen + overhead skylight brow.
  // Primary fluted A-pillars sweep from low outer dash corners UP, INWARD & BACK to an overhead apex.
  const pillarLeft: readonly Vec[] = [
    [-3.38, -0.95, 3.38],
    [-2.36, 0.64, 3.02],
    [-2.10, 0.80, 2.95], // Deco step shoulder
    [-1.16, 1.82, 2.60],
    [0.00, 2.46, 2.32],  // overhead apex (above top of screen)
  ];
  for (const side of [-1, 1]) {
    const path = pillarLeft.map(([x, y, z]): Vec => [side * x, y, z]);
    ribPath(mesh, path, 0.062, 0.076, P.burgundy, P.gilt, [P.ivory, P.gold, P.dark], P.gold);
    for (const idx of [1, 2, 3]) {
      const [x, y, z] = path[idx];
      block(mesh, x, y, z - 0.082, 0.040, 0.034, 0.022, P.gilt, P.bronze);
    }
    // Sloped Art-Deco chevron skylight transom curving down toward the sides (never a flat horizontal beam).
    rib(mesh, [0, 2.08, 2.46], path[3], 0.044, 0.052, P.gold, P.gilt);
    rib(mesh, path[3], [side * 2.74, 1.22, 2.72], 0.046, 0.056, P.burgundy, P.gold);
    rib(mesh, [side * 2.74, 1.22, 2.72], [side * 4.55, 0.48, 2.08], 0.050, 0.060, P.burgundy, P.gold);
    // Aft side-quarterlight mullion sweeping UP & INWARD from wide salon sill to upper transom.
    rib(mesh, [side * 4.52, -0.76, 2.36], [side * 2.74, 1.22, 2.72], 0.054, 0.064, P.ivory, P.gold);
    // Salon sill rail sweeping aft.
    rib(mesh, path[0], [side * 4.65, -0.72, 2.18], 0.095, 0.105, P.ivory, P.gold);
    // Overhead stepped Deco ceiling bands sweeping back over the pilot.
    rib(mesh, path[3], [side * 0.82, 2.26, 1.65], 0.042, 0.048, P.gold, P.gilt);

    // Panoramic centre windscreen pane + side wrap quarterlight + upper skylight pane.
    const sill: Vec = [0, -1.04, 3.24];
    pane(mesh, [path[0], path[2], sill], P.glassMain, 0.036);
    pane(mesh, [path[2], path[3], [0, 2.08, 2.46], sill], P.glassMain, 0.030);
    pane(mesh, [path[0], [side * 4.52, -0.76, 2.36], [side * 2.74, 1.22, 2.72], path[2]], P.glassSide, 0.058);
    pane(mesh, [[0, 2.08, 2.46], path[3], path[4]], P.glassSide, 0.050);
    pane(mesh, [
      [side * 0.30, 1.78, 2.66], [side * 1.45, 1.38, 2.84],
      [side * 1.50, 1.32, 2.85], [side * 0.35, 1.72, 2.67],
    ], P.glassLine, 0.085);
  }
  rib(mesh, [0, 2.46, 2.32], [0, 2.48, 1.35], 0.048, 0.054, P.gold, P.gilt);

  // Wide curved champagne-cream & burgundy horseshoe salon desk ("one horseshoe desk, far in the middle and curving near").
  const deskFar: Vec[] = [
    [-3.38, -0.95, 3.38], [-1.88, -0.76, 2.52], [-0.66, -0.66, 2.14],
    [0.66, -0.66, 2.14], [1.88, -0.76, 2.52], [3.38, -0.95, 3.38],
  ];
  const deskNear: Vec[] = [
    [-2.58, -0.66, 1.68], [-1.46, -0.58, 1.64], [-0.54, -0.56, 1.60],
    [0.54, -0.56, 1.60], [1.46, -0.58, 1.64], [2.68, -0.64, 1.66],
  ];
  for (let i = 0; i < deskFar.length - 1; i++) {
    const q: Vec[] = [deskFar[i], deskFar[i + 1], deskNear[i + 1], deskNear[i]];
    face(mesh, q, i === 2 ? P.burgundy : P.panel);
    // Stepped double brass gallery bands along the curved salon edge.
    strip(mesh, q, 0.0, 1.0, 0.80, 0.88, P.burgundy, 0.004);
    strip(mesh, q, 0.0, 1.0, 0.90, 0.99, P.gold, 0.006);
    strip(mesh, q, 0.12, 0.88, 0.14, 0.20, P.gold, 0.004);
  }
  const deskUnder = deskNear.map(([x, , z]): Vec => [x * 0.96, -1.28, z - 0.14]);
  join(mesh, deskNear, deskUnder, [P.plum, P.burgundy, P.plumDk]);

  // Port & starboard luxury salon side consoles; starboard extends wider into a co-pilot / courier station wing!
  for (const s of [-1, 1]) {
    const wOut = s > 0 ? 2.62 : 2.28;
    const top: Vec[] = [
      [s * 1.46, -0.64, 0.42], [s * wOut, -0.58, 0.48],
      [s * (wOut + 0.12), -0.56, 1.52], [s * 1.44, -0.60, 1.46],
    ];
    const bot = top.map(([x, , z]): Vec => [x, -1.28, z]);
    consoleShell(mesh, top, bot, P.burgundy, [P.panel, P.gold, P.plumDk, P.plum]);
    strip(mesh, top, 0.04, 0.16, 0.05, 0.95, P.gold, 0.005);
    strip(mesh, top, 0.20, 0.84, 0.08, 0.16, P.ivory, 0.004);
    vent(mesh, top, 0.34, 0.76, 0.26, 4, 0.10, 0.042, P.plumDk, 0.005);
  }
  // Co-pilot / diplomatic courier side wing details on starboard: SALON brass plaque + recessed aux display bezel + grab rail.
  {
    const salFront: Vec[] = [[1.52, -0.44, 1.44], [1.88, -0.42, 1.49], [1.88, -0.51, 1.48], [1.52, -0.53, 1.43]];
    const salBack = salFront.map(([x, y, z]): Vec => [x, y, z + 0.04]);
    placardPlate(mesh, salFront, salBack, P.gold, P.bronze);
    placards.push({ at: [1.70, -0.475, 1.455], text: 'SALON' });
    // Secondary co-pilot auxiliary monitor hood glimpsed to starboard (especially on lean).
    const auxF: Vec[] = [[1.96, -0.34, 1.52], [2.42, -0.30, 1.62], [2.42, -0.54, 1.58], [1.96, -0.56, 1.49]];
    const auxB = auxF.map(([x, y, z]): Vec => [x + 0.04, y, z + 0.16]);
    slab(mesh, auxF, auxB, P.burgundy, P);
    strip(mesh, auxF, 0.10, 0.90, 0.14, 0.86, P.plumDk, 0.005);
    strip(mesh, auxF, 0.06, 0.94, 0.06, 0.14, P.gilt, 0.006);
    // Polished brass grab-handle along the co-pilot edge.
    rib(mesh, [1.56, -0.56, 1.12], [1.82, -0.54, 1.24], 0.012, 0.014, P.gilt, P.gold);
  }

  // Twin slim stepped Art-Deco screen towers in brushed champagne-ivory & burgundy.
  for (const side of [-1, 1]) {
    const p = (u: number, v: number, d: number): Vec => shuttleTowerPoint(side, u, v, d);
    screenHousing(mesh, p, side > 0 ? 1 : 0, [0.88, 0.59], P, () => {
      const plate = (d: number): Vec[] => [p(0.16, -0.79, d), p(0.50, -0.79, d), p(0.50, -0.60, d), p(0.16, -0.60, d)];
      placardPlate(mesh, plate(-0.215), plate(-0.17), P.gold, P.bronze);
      placards.push({ at: p(0.33, -0.695, -0.218), text: side < 0 ? 'SHIP' : 'TACT' });
    });
    // Slimmer, taller Art-Deco ziggurat crown on each salon tower.
    decoTowerCrown(mesh, p, P, [
      [0.98, -1.04, -0.82, -0.05, 0.40],
      [0.72, -1.26, -1.04, -0.05, 0.38],
    ]);
  }

  // Low central Art-Deco salon instrument bridge carrying ARM/SPC (left), radar (centre), and speed strip (right).
  const bridgeZ = 1.36, bridgeLean = 0.24;
  const bridgeFront: Vec[] = [
    [-0.50, -0.34, bridgeZ], [0.50, -0.34, bridgeZ],
    [0.54, -0.56, bridgeZ - 0.22 * bridgeLean], [-0.54, -0.56, bridgeZ - 0.22 * bridgeLean],
  ];
  const bridgeBack = bridgeFront.map(([x, y, z]): Vec => [x, y, z + 0.22]);
  slab(mesh, bridgeFront, bridgeBack, P.burgundy, P);
  strip(mesh, bridgeFront, 0.02, 0.98, 0.0, 0.12, P.gilt, 0.005);

  // Central radar binnacle + status lamps.
  decoRadarBinnacle(mesh, SHUTTLE_RADAR.cx, SHUTTLE_RADAR.cy, SHUTTLE_RADAR.cz, SHUTTLE_RADAR.tilt, SHUTTLE_RADAR.scale, P);
  block(mesh, 0, -0.95, 1.085, 0.050, 0.022, 0.012, P.gold, P.bronze);
  placards.push({ at: [0, -0.95, 1.071], text: 'RDR' });
  for (let i = 0; i < SHUTTLE_LAMPS.length; i++) {
    const [x, y, z] = SHUTTLE_LAMPS[i];
    block(mesh, x, y, z, 0.032, 0.020, 0.016, P.gold, P.bronze);
    lamp(mesh, [x, y, z - 0.018], [0.017, 0.010, 0.005], P.dark, P.bronze, i + 1);
  }

  // Low sleek brass projector pod + wide Art-Deco fan combiner on twin slender struts.
  block(mesh, 0, -0.425, 1.56, 0.15, 0.016, 0.08, P.gold, P.bronze);
  block(mesh, 0, -0.408, 1.56, 0.085, 0.008, 0.048, P.burgundy, P.gilt, 0x9a7840);
  face(mesh, [
    [-0.068, -0.428, 1.495], [0.068, -0.428, 1.495],
    [0.068, -0.444, 1.492], [-0.068, -0.444, 1.492],
  ], P.dark);
  for (const s of [-1, 1]) {
    rib(mesh, [s * 0.26, -0.41, 1.55], [s * 0.41, SHUTTLE_COMBINER.bot, SHUTTLE_COMBINER.z],
      1.2 * SHUTTLE_COMBINER.z / 160.9, 0.016, P.gilt, P.gold);
  }
  combinerFrame(mesh, SHUTTLE_COMBINER_GLASS, (sx, sy) => {
    const d = (SHUTTLE_COMBINER.z - SHUTTLE_COMBINER.bot * SHUTTLE_COMBINER.lean) / (1 - sy * SHUTTLE_COMBINER.lean);
    return shuttleOnGlass(sx * d, sy * d);
  }, P.gold, P.bronze);

  // Small instruments + decorative 3D Salon Chronometer on right tower crown.
  const towerPlane = (side: number, d: number): Plane => {
    const q = (u: number, v: number): Vec => shuttleTowerPoint(side, u, v, d);
    return plane(q(0, 0), q(1, 0), q(0, 1));
  };
  const crownHood = (side: number, x0: number, x1: number, y0: number, y1: number): Plane => {
    const F = towerPlane(side, -0.07), B = towerPlane(side, 0.26);
    slab(mesh, rect(F, x0, y0, x1, y1, 0), rect(B, x0, y0, x1, y1, 0), P.panel, P);
    slab(mesh, rect(F, x0 + 5, y0 - 4, x1 - 5, y0, 0), rect(B, x0 + 5, y0 - 4, x1 - 5, y0, 0), P.gold, P);
    return F;
  };
  const leftCrown = crownHood(-1, -156, -92, 3, 34);
  const rightCrown = crownHood(1, 92, 162, -10, 34);
  buildSalonClock(mesh, rightCrown, 144, 10, P);
  const bridgeP = plane(bridgeFront[0], bridgeFront[1], bridgeFront[2]);

  const planes: Plane[] = [leftCrown, bridgeP, rightCrown, bridgeP];
  SHUTTLE_INSTRUMENTS.forEach((ins, i) =>
    instrumentWindow(mesh, planes[i], ins, FIRST_INSTRUMENT + i, P, ins.kind === 'strip' ? 1 : 2));

  // Brass jewel bar along the left salon tower's lip.
  const qL = (u: number, v: number, d: number): Vec => shuttleTowerPoint(-1, u, v, d);
  const jFront = [qL(-0.82, -0.86, -0.215), qL(0.12, -0.86, -0.215), qL(0.12, -0.62, -0.215), qL(-0.82, -0.62, -0.215)];
  const jBack = [qL(-0.82, -0.86, -0.15), qL(0.12, -0.86, -0.15), qL(0.12, -0.62, -0.15), qL(-0.82, -0.62, -0.15)];
  slab(mesh, jFront, jBack, P.gold, P, false);
  const jPlane = plane(jFront[0], jFront[1], jFront[2]);
  const jewels = [
    jewelLamp(mesh, jPlane, { label: 'PWR', ink: 5, sig: S_PWR }, -101, -91, 39.5, P),
    jewelLamp(mesh, jPlane, { label: 'ENG', ink: 6, sig: S_ENG }, -82, -72, 41.0, P),
    jewelLamp(mesh, jPlane, { label: 'JAM', ink: 7, sig: S_JAM }, -63, -53, 42.5, P),
  ];

  return { cabin: mesh, placards, jewels };
}

export const dreyneShuttle: CockpitDesign = {
  style: DREYNE_STYLE,
  pictureSize: [PIC_W, PIC_H],
  bowCut: SHUTTLE_BOW_CUT,
  build() {
    const { cabin, placards, jewels } = buildShuttle();
    return {
      cabin,
      bow: buildDecoBow({
        y0: 1.50, y1: 5.15, wMax: 1.78, zRidge0: -0.76, zRidge1: -1.28,
        collarA: 3.85, collarB: 4.48, tipStart: 4.48,
      }),
      bowNear: 1.85,
      controls: buildControls([1.18, -0.70, 0.92], [-1.20, -0.70, 0.92], dreyneHardware),
      combiner: SHUTTLE_COMBINER_GLASS,
      projector: SHUTTLE_PROJECTOR,
      instruments: SHUTTLE_INSTRUMENTS,
      placards: placards.map(p => ({ ...p, ink: hex(0x2d1422), bevel: hex(0xf8e2a2) })),
      jewels: jewels.map(j => ({ ...j, inkColor: hex(0x2a1420), bevel: hex(0xf6df9c) })),
      screenLights: [[-0.88, -0.42, 1.20], [0.88, -0.42, 1.20], [0, -0.68, 1.18]],
      lampLights: SHUTTLE_LAMPS,
      statusLamps: dreyneStatusLamps,
      radar: dreyneRadar,
      displayOff: hex(SHUTTLE_PAL.dark),
      light: dreyneLight,
    };
  },
};

// =====================================================================================================================
// 3. DREYNE TRANSPORT (C_TRANSPORT) — Armoured Bullion Packet / Cartel Freighter Cab
//    Wider, heavier raked multi-pane Clipper flight-deck windscreen with sloped eyebrow skylights & bolted bronze
//    gussets, heavy anti-glare coaming with central annunciator+speed glare-shield, utilitarian cargo switch banks,
//    and the 32 m liner's stepped promenade foredeck bow.
// =====================================================================================================================

const TRANSPORT_BOW_CUT = [-4.8, 7.2, -7, 4.8, 16.5, 7] as const;

const transportConsolePoint = (side: number, u: number, v: number, d: number): Vec => S53([
  side * (1.62 + u + v * 0.075),
  -1.06 - v * 0.64 + u * 0.072,
  2.38 - v * 0.31 + u * 0.16 + d,
]);

const TRANSPORT_COMBINER = { z: 1.58, lean: 0.16, bot: 0.11 };
const transportOnGlass = (x: number, y: number, d = 0): Vec =>
  [x, y, TRANSPORT_COMBINER.z + (y - TRANSPORT_COMBINER.bot) * TRANSPORT_COMBINER.lean + d];

/** Convex heavy armoured chamfered HUD combiner glass (broad enough for 32 m hull's head lean). */
const TRANSPORT_COMBINER_GLASS: readonly Vec[] = [
  transportOnGlass(-0.44, 0.11),
  transportOnGlass(0.44, 0.11),
  transportOnGlass(0.44, 0.69),
  transportOnGlass(0.31, 0.87),
  transportOnGlass(-0.31, 0.87),
  transportOnGlass(-0.44, 0.69),
];

const TRANSPORT_PROJECTOR: Vec = [0, -0.365, 1.46];

const TRANSPORT_INSTRUMENTS: readonly Instrument[] = [
  { kind: 'ann', w: 50, h: 15, x: -34, y: 40 },
  { kind: 'arm', w: 40, h: 15, ground: 0x160c16, x: -126, y: 17 },
  { kind: 'nav', w: 30, h: 30, x: 126, y: 10 },
  { kind: 'strip', w: 52, h: 5, x: 36, y: 40 },
];

const TRANSPORT_RADAR = { cx: 0, cy: -0.78, cz: 1.135, tilt: 0.35, scale: 1.06 };
const TRANSPORT_LAMPS: readonly Vec[] = [
  [-0.265, -0.615, 1.04], [-0.165, -0.615, 1.04],
  [0.165, -0.615, 1.04], [0.265, -0.615, 1.04],
];

function buildTransport(): {
  cabin: Model;
  placards: { at: Vec; text: string }[];
  jewels: ReturnType<typeof jewelLamp>[];
} {
  const P = TRANSPORT_PAL, rib = makeRib(P), mesh: Model = [];
  const placards: { at: Vec; text: string }[] = [];

  // Heavy raked Clipper flight-deck windscreen: thick bronze-and-plum structural V-girders sweep from wide
  // outer dash corners UP, INWARD & BACK to an overhead bronze keystone, with sloped eyebrow skylights above.
  const girderLeft: readonly Vec[] = [
    [-3.66, -0.92, 3.48],
    [-2.48, 0.56, 3.06],
    [-1.42, 1.56, 2.64],
    [-0.36, 2.24, 2.30],
    [0.00, 2.38, 2.22], // overhead keystone (above top of screen)
  ];
  for (const side of [-1, 1]) {
    const path = girderLeft.map(([x, y, z]): Vec => [side * x, y, z]);
    ribPath(mesh, path, 0.084, 0.098, P.panel, P.gold, [P.bronze, P.iron, P.dark], P.bronze);
    // Bolted bronze structural gusset plates at the girder joints.
    for (const idx of [1, 2, 3]) {
      const [x, y, z] = path[idx];
      block(mesh, x, y, z - 0.102, 0.058, 0.048, 0.026, P.bronze, P.gold);
      block(mesh, x, y, z - 0.128, 0.024, 0.020, 0.010, P.gilt, P.bronze);
    }
    // Sloped eyebrow transom ribs (angled chevron down toward the sides, framing raked upper skylight panes).
    rib(mesh, [0, 2.04, 2.40], path[2], 0.056, 0.068, P.bronze, P.gold);
    rib(mesh, path[2], [side * 3.24, 0.86, 2.72], 0.062, 0.074, P.panel, P.gold);
    rib(mesh, [side * 3.24, 0.86, 2.72], [side * 4.78, 0.34, 1.98], 0.064, 0.076, P.panel, P.bronze);
    // Heavy side cab post sweeping UP & INWARD from aft cab sill to eyebrow joint, continuing overhead.
    rib(mesh, [side * 4.65, -0.78, 2.40], [side * 3.24, 0.86, 2.72], 0.074, 0.086, P.panel, P.gold);
    rib(mesh, [side * 3.24, 0.86, 2.72], [side * 1.85, 1.92, 2.02], 0.056, 0.066, P.bronze, P.gold);
    // Heavy freighter sill girder.
    rib(mesh, path[0], [side * 4.75, -0.74, 2.15], 0.115, 0.125, P.iron, P.gold);
    // Overhead structural roof ribs.
    rib(mesh, path[2], [side * 0.78, 2.24, 1.56], 0.055, 0.062, P.bronze, P.gold);

    // Main raked windscreen panes + raked upper eyebrow skylight panes + side cab panes.
    const sill: Vec = [0, -1.02, 3.28];
    pane(mesh, [path[0], path[1], path[2], sill], P.glassMain, 0.044);
    pane(mesh, [sill, path[2], [0, 2.04, 2.40]], P.glassMain, 0.036);
    pane(mesh, [[0, 2.04, 2.40], path[2], path[3], path[4]], P.glassSide, 0.062);
    pane(mesh, [path[0], [side * 4.65, -0.78, 2.40], [side * 3.24, 0.86, 2.72], path[1]], P.glassSide, 0.072);
    pane(mesh, [
      [side * 0.34, 1.66, 2.66], [side * 1.55, 1.18, 2.92],
      [side * 1.60, 1.11, 2.94], [side * 0.39, 1.59, 2.68],
    ], P.glassLine, 0.08);
  }
  // Heavy overhead bronze roof spine.
  rib(mesh, [0, 2.38, 2.22], [0, 2.48, 1.30], 0.068, 0.074, P.bronze, P.gold);

  // Heavy armoured anti-glare coaming with bolted brass plates & cooling louvres.
  const coamFar: Vec[] = [
    [-3.66, -0.92, 3.48], [-2.02, -0.76, 2.54], [-0.72, -0.68, 2.18],
    [0.72, -0.68, 2.18], [2.02, -0.76, 2.54], [3.66, -0.92, 3.48],
  ];
  const coamNear: Vec[] = [
    [-2.68, -0.66, 1.68], [-1.52, -0.58, 1.64], [-0.58, -0.57, 1.60],
    [0.58, -0.57, 1.60], [1.52, -0.58, 1.64], [2.68, -0.66, 1.68],
  ];
  for (let i = 0; i < coamFar.length - 1; i++) {
    const q: Vec[] = [coamFar[i], coamFar[i + 1], coamNear[i + 1], coamNear[i]];
    face(mesh, q, i === 2 ? P.iron : P.panel);
    strip(mesh, q, 0.0, 1.0, 0.86, 0.98, P.bronze, 0.005);
    strip(mesh, q, 0.0, 1.0, 0.94, 1.0, P.gold, 0.007);
    if (i === 1 || i === 3) {
      vent(mesh, q, 0.22, 0.78, 0.34, 4, 0.095, 0.042, P.plumDk, 0.005);
      stud(mesh, q, 0.12, 0.78, 0.014, P.gold);
      stud(mesh, q, 0.88, 0.78, 0.014, P.gold);
    }
  }
  const coamUnder = coamNear.map(([x, , z]): Vec => [x * 0.96, -1.30, z - 0.14]);
  join(mesh, coamNear, coamUnder, [P.plumDk, P.iron, P.panel]);

  // Broad utilitarian freighter side consoles with breaker rows, cooling vents & VAULT / CARGO brass plates.
  for (const s of [-1, 1]) {
    const top: Vec[] = [
      [s * 1.48, -0.64, 0.40], [s * 2.55, -0.56, 0.46],
      [s * 2.68, -0.54, 1.50], [s * 1.46, -0.60, 1.44],
    ];
    const bot = top.map(([x, , z]): Vec => [x, -1.30, z]);
    consoleShell(mesh, top, bot, P.iron, [P.panel, P.bronze, P.plumDk, P.burgundy]);
    strip(mesh, top, 0.04, 0.16, 0.04, 0.96, P.bronze, 0.005);
    strip(mesh, top, 0.04, 0.09, 0.04, 0.96, P.gold, 0.006);
    vent(mesh, top, 0.26, 0.74, 0.16, 6, 0.085, 0.040, P.plumDk, 0.005);
    for (let k = 0; k < 4; k++) {
      const p = onQuad(top, 0.30 + k * 0.14, 0.80, 0.015);
      block(mesh, p[0], p[1], p[2], 0.020, 0.018, 0.020, P.gold, P.bronze);
    }
    // Bolted brass inspection placard on the inner console shoulder.
    const pf: Vec[] = [
      [s * 1.54, -0.45, 1.41], [s * 1.88, -0.43, 1.46],
      [s * 1.88, -0.51, 1.45], [s * 1.54, -0.53, 1.40],
    ];
    const ord = s > 0 ? pf : [pf[1], pf[0], pf[3], pf[2]];
    placardPlate(mesh, ord, ord.map(([x, y, z]): Vec => [x, y, z + 0.04]), P.bronze, P.gold);
    placards.push({ at: [s * 1.71, -0.475, 1.425], text: s < 0 ? 'VAULT' : 'CARGO' });
  }

  // Heavy industrial-Deco main screen consoles.
  for (const side of [-1, 1]) {
    const p = (u: number, v: number, d: number): Vec => transportConsolePoint(side, u, v, d);
    screenHousing(mesh, p, side > 0 ? 1 : 0, [0.88, 0.59], P, () => {
      const plate = (d: number): Vec[] => [p(0.16, -0.79, d), p(0.50, -0.79, d), p(0.50, -0.60, d), p(0.16, -0.60, d)];
      placardPlate(mesh, plate(-0.215), plate(-0.17), P.bronze, P.gold);
      placards.push({ at: p(0.33, -0.695, -0.218), text: side < 0 ? 'SHIP' : 'TACT' });
    });
    // Heavy stepped bronze armoured cap over each console.
    decoTowerCrown(mesh, p, P, [
      [1.04, -1.04, -0.82, -0.05, 0.44],
      [0.82, -1.22, -1.04, -0.05, 0.42],
    ]);
  }

  // Central raised armoured glare-shield cluster carrying annunciator (left) & speed strip (right) under the HUD.
  const clusterZ = 1.42, clusterLean = 0.22;
  const clFront: Vec[] = [
    [-0.56, -0.33, clusterZ], [0.56, -0.33, clusterZ],
    [0.58, -0.56, clusterZ - 0.23 * clusterLean], [-0.58, -0.56, clusterZ - 0.23 * clusterLean],
  ];
  const clBack = clFront.map(([x, y, z]): Vec => [x, y, z + 0.24]);
  slab(mesh, clFront, clBack, P.panel, P);
  // Overhanging bronze anti-glare hood lip with corner bolts.
  block(mesh, 0, -0.322, clusterZ + 0.11, 0.575, 0.010, 0.125, P.bronze, P.gold);
  block(mesh, 0, -0.308, clusterZ + 0.10, 0.11, 0.009, 0.058, P.iron, P.gold, 0x8e6c38);
  face(mesh, [
    [-0.072, -0.336, clusterZ - 0.003], [0.072, -0.336, clusterZ - 0.003],
    [0.072, -0.353, clusterZ - 0.007], [-0.072, -0.353, clusterZ - 0.007],
  ], P.dark);

  // Heavy 12-tick bronze radar binnacle + rugged status lamp blocks.
  decoRadarBinnacle(mesh, TRANSPORT_RADAR.cx, TRANSPORT_RADAR.cy, TRANSPORT_RADAR.cz, TRANSPORT_RADAR.tilt, TRANSPORT_RADAR.scale, P);
  block(mesh, 0, -0.95, 1.075, 0.054, 0.024, 0.013, P.bronze, P.gold);
  placards.push({ at: [0, -0.95, 1.060], text: 'RDR' });
  for (let i = 0; i < TRANSPORT_LAMPS.length; i++) {
    const [x, y, z] = TRANSPORT_LAMPS[i];
    block(mesh, x, y, z, 0.036, 0.023, 0.019, P.bronze, P.gold);
    lamp(mesh, [x, y, z - 0.021], [0.019, 0.011, 0.005], P.dark, P.gold, i + 1);
  }

  // Twin gusseted bronze HUD brackets + broad armoured chamfered combiner.
  for (const s of [-1, 1]) {
    rib(mesh, [s * 0.30, -0.335, clusterZ + 0.09], [s * 0.44, TRANSPORT_COMBINER.bot, TRANSPORT_COMBINER.z],
      1.5 * TRANSPORT_COMBINER.z / 160.9, 0.022, P.bronze, P.gold);
  }
  combinerFrame(mesh, TRANSPORT_COMBINER_GLASS, (sx, sy) => {
    const d = (TRANSPORT_COMBINER.z - TRANSPORT_COMBINER.bot * TRANSPORT_COMBINER.lean) / (1 - sy * TRANSPORT_COMBINER.lean);
    return transportOnGlass(sx * d, sy * d);
  }, P.bronze, P.iron);

  // Small instruments + heavy industrial jewel lamps.
  const towerPlane = (side: number, d: number): Plane => {
    const q = (u: number, v: number): Vec => transportConsolePoint(side, u, v, d);
    return plane(q(0, 0), q(1, 0), q(0, 1));
  };
  const armouredHood = (side: number, ins: Instrument): Plane => {
    const F = towerPlane(side, -0.07), B = towerPlane(side, 0.30);
    const x0 = ins.x - ins.w / 2 - 7, x1 = ins.x + ins.w / 2 + 7;
    const y0 = ins.y - ins.h / 2 - 7, y1 = ins.y + ins.h / 2 + 12;
    slab(mesh, rect(F, x0, y0, x1, y1, 0), rect(B, x0, y0, x1, y1, 0), P.iron, P);
    slab(mesh, rect(F, x0 - 1, y0 - 4, x1 + 1, y0, 0), rect(B, x0 - 1, y0 - 4, x1 + 1, y0, 0), P.bronze, P);
    return F;
  };
  const clusterP = plane(clFront[0], clFront[1], clFront[2]);
  const planes: Plane[] = [clusterP, armouredHood(-1, TRANSPORT_INSTRUMENTS[1]), armouredHood(1, TRANSPORT_INSTRUMENTS[2]), clusterP];
  TRANSPORT_INSTRUMENTS.forEach((ins, i) =>
    instrumentWindow(mesh, planes[i], ins, FIRST_INSTRUMENT + i, P, ins.kind === 'strip' ? 1 : 2));

  const qL = (u: number, v: number, d: number): Vec => transportConsolePoint(-1, u, v, d);
  const jFront = [qL(-0.82, -0.86, -0.215), qL(0.12, -0.86, -0.215), qL(0.12, -0.62, -0.215), qL(-0.82, -0.62, -0.215)];
  const jBack = [qL(-0.82, -0.86, -0.15), qL(0.12, -0.86, -0.15), qL(0.12, -0.62, -0.15), qL(-0.82, -0.62, -0.15)];
  slab(mesh, jFront, jBack, P.bronze, P, false);
  const jPlane = plane(jFront[0], jFront[1], jFront[2]);
  const jewels = [
    jewelLamp(mesh, jPlane, { label: 'PWR', ink: 5, sig: S_PWR }, -102, -92, 39.5, P),
    jewelLamp(mesh, jPlane, { label: 'ENG', ink: 6, sig: S_ENG }, -83, -73, 41.2, P),
    jewelLamp(mesh, jPlane, { label: 'JAM', ink: 7, sig: S_JAM }, -64, -54, 42.9, P),
  ];

  return { cabin: mesh, placards, jewels };
}

export const dreyneTransport: CockpitDesign = {
  style: DREYNE_STYLE,
  pictureSize: [PIC_W, PIC_H],
  bowCut: TRANSPORT_BOW_CUT,
  build() {
    const { cabin, placards, jewels } = buildTransport();
    return {
      cabin,
      bow: buildDecoBow({
        y0: 1.45, y1: 6.25, wMax: 2.15, zRidge0: -0.78, zRidge1: -1.42,
        collarA: 4.75, collarB: 5.50, tipStart: 5.50, promenade: true,
      }),
      bowNear: 1.85,
      controls: buildControls([1.19, -0.70, 0.92], [-1.21, -0.70, 0.92], dreyneHardware),
      combiner: TRANSPORT_COMBINER_GLASS,
      projector: TRANSPORT_PROJECTOR,
      instruments: TRANSPORT_INSTRUMENTS,
      placards: placards.map(p => ({ ...p, ink: hex(0xf2d998), bevel: hex(0x23101b) })),
      jewels: jewels.map(j => ({ ...j, inkColor: hex(0xf2dbb0), bevel: hex(0x22101a) })),
      screenLights: [[-0.88, -0.42, 1.18], [0.88, -0.42, 1.18], [0, -0.68, 1.16]],
      lampLights: TRANSPORT_LAMPS,
      statusLamps: dreyneStatusLamps,
      radar: dreyneRadar,
      displayOff: hex(TRANSPORT_PAL.dark),
      light: dreyneLight,
    };
  },
};
