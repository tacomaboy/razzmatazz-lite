import { hex } from '../../render/color';
import type { Vec } from '../../render/mesh';
import type { Style } from '../../ui/cockpit/kit';
import { S_ENG, S_JAM, S_PWR } from '../../ui/cockpit/sig';
import {
  at, block, bowTransform, buildControls, combinerFrame, consoleShell, face,
  FIRST_INSTRUMENT, instrumentWindow, jewelLamp, join, pane, PIC_H, PIC_W,
  placardPlate, plane, RADAR_D, rect, rib, ribPath, screenHousing, shadeTable,
  slab, strip, stud, vent,
  type CockpitDesign, type HousingMetal, type Instrument, type InstrumentMetal,
  type Jewel, type Model, type Placard, type Plane,
} from './kit';

// Salvaged spacecraft metalwork: scorched iron, rust-orange hull plate, copper pipe,
// oxidised verdigris-teal salvage panels and bolted weld patches (never stone or brick).
const SOOT = 0x16100c, IRON = 0x2a201b, GUNMETAL = 0x3b323a;
const RUST_DARK = 0x543020, RUST = 0x6e4228, OXIDE = 0x983f37;
const COPPER = 0xc86832, ORANGE = 0xe0743a, BRASS = 0xd89c44;
const STEEL = 0xa89682, PATCH = 0xc8bfa6;
const TEAL_DARK = 0x20524b, TEAL_MID = 0x2e7e72, TEAL = 0x42bdac, TEAL_HI = 0x88decb;
const HAZ_YEL = 0xe4b034, HAZ_BLK = 0x1c1612;
const CRT_DARK = 0x120a04, MONO_DARK = 0x061008, CANOPY_TINT = 0x469688;
const LAMP_SHD = 0x1a282c, LAMP_BST = 0x2a1c10, LAMP_LCK = 0x2c1212, LAMP_COM = 0x142622;

const MORVAK_STYLE: Style = {
  ramp: [0x281c12, 0x46301e, 0x664628, 0x886640],
  trim: ORANGE, glow: 0xffb040, screen: CRT_DARK, motif: 'patch', head: 'hood',
};

const SCALE = .53;
const TIP = Math.atan((0.5 - 0.34) * 2 * Math.tan(40 * Math.PI / 180));
const scalePt = (p: Vec): Vec => [p[0] * SCALE, p[1] * SCALE, p[2] * SCALE];

function scaleModel(mesh: Model): void {
  for (const f of mesh) {
    f.points = f.points.map(scalePt);
    f.center = scalePt(f.center);
  }
}

type SalvageMetal = HousingMetal & InstrumentMetal;

const CRATE_METAL: SalvageMetal = {
  panel: RUST, iron: IRON, bronze: RUST_DARK, gold: COPPER, gilt: BRASS,
  ivory: STEEL, bevel: PATCH, seam: SOOT, dark: CRT_DARK,
};
const MONO_METAL: SalvageMetal = {
  panel: TEAL_MID, iron: GUNMETAL, bronze: TEAL_DARK, gold: ORANGE, gilt: TEAL_HI,
  ivory: TEAL_HI, bevel: PATCH, seam: SOOT, dark: MONO_DARK,
};
const HAZARD_METAL: SalvageMetal = {
  panel: RUST_DARK, iron: HAZ_BLK, bronze: IRON, gold: HAZ_YEL, gilt: BRASS,
  ivory: PATCH, bevel: HAZ_YEL, seam: SOOT, dark: CRT_DARK,
};

function salvageHardware(c: number): number {
  if (c === 0xf2c14e) return ORANGE;
  if (c === 0xd3a04d) return COPPER;
  if (c === 0x725035) return RUST_DARK;
  if (c === 0x2a1f31) return GUNMETAL;
  if (c === 0x191220) return IRON;
  return c;
}

/** Paint yellow/black caution stripes across a four-cornered metal plate. */
function hazardStrip(mesh: Model, q: readonly Vec[], bands = 6, lift = .007): void {
  strip(mesh, q, 0, 1, 0, 1, HAZ_BLK, lift * .7);
  for (let i = 0; i < bands; i++) {
    const u0 = (i * 2) / (bands * 2), u1 = Math.min(1, u0 + 1 / (bands * 2));
    strip(mesh, q, u0, u1, .08, .92, HAZ_YEL, lift);
  }
}

/** Bolted pale salvage patch plate welded across a seam. */
function weldPatch(mesh: Model, q: readonly Vec[], u0: number, u1: number, v0: number, v1: number, color = PATCH): void {
  strip(mesh, q, u0, u1, v0, v1, color, .008);
  stud(mesh, q, u0 + .03, v0 + .06, .016, COPPER);
  stud(mesh, q, u1 - .03, v0 + .06, .016, COPPER);
  stud(mesh, q, u0 + .03, v1 - .06, .016, COPPER);
  stud(mesh, q, u1 - .03, v1 - .06, .016, COPPER);
}

/** Exposed copper or iron conduit clamped between two points in the cabin. */
function conduit(mesh: Model, a: Vec, b: Vec, r: number, pipeColor = COPPER, clampColor = IRON): void {
  rib(mesh, a, b, r, r, pipeColor, 0, [RUST_DARK, pipeColor], clampColor);
  for (const t of [.22, .52, .80]) {
    const p = at(a, b, t), q = at(a, b, Math.min(1, t + .045));
    rib(mesh, p, q, r * 1.45, r * 1.4, clampColor, STEEL, [SOOT, clampColor], STEEL);
  }
}

/** Regular polygon ring in a tilted 3D frame, for octagonal portholes and radar drums. */
function polyRing(cx: number, cy: number, cz: number, ux: Vec, uy: Vec, r: number, sides = 8, twist = Math.PI / 8): Vec[] {
  const out: Vec[] = [];
  for (let i = 0; i < sides; i++) {
    const a = (i + .5) / sides * Math.PI * 2 + twist - Math.PI / 8;
    const c = Math.cos(a) * r, s = Math.sin(a) * r;
    out.push([cx + ux[0] * c + uy[0] * s, cy + ux[1] * c + uy[1] * s, cz + ux[2] * c + uy[2] * s]);
  }
  return out;
}

function cratePoint(spread: number, yShift: number, u: number, v: number, d: number): Vec {
  return [
    -(spread + .02) + u * .97 - v * .06,
    -1.01 + yShift - v * .65 - u * .05,
    2.38 - v * .30 - u * .16 + d,
  ];
}

function monoPoint(spread: number, yShift: number, u: number, v: number, d: number): Vec {
  return [
    (spread - .01) + u * .96 + v * .11,
    -1.06 + yShift - v * .65 + u * .095,
    2.36 - v * .31 + u * .17 + d,
  ];
}

/**
 * Mismatched Morvak main screen mounts, both toed in toward the pilot:
 * - left ("crate TV"): boxy iron-and-copper equipment crate sitting slightly proud on port;
 * - right ("tilted mono"): oxidised-teal and copper canted monitor on a stepped salvage block on starboard.
 */
function screenFrame(
  mesh: Model, placards: Placard[],
  leftLabel: string, rightLabel: string,
  spread = 1.54, yShift = 0,
): void {
  const cPt = (u: number, v: number, d: number): Vec => cratePoint(spread, yShift, u, v, d);
  const mPt = (u: number, v: number, d: number): Vec => monoPoint(spread, yShift, u, v, d);

  const SW = .88, SH = .60;
  screenHousing(mesh, cPt, 0, [SW, SH], CRATE_METAL, () => {
    const plate = (d: number): Vec[] => [cPt(-.52, -.80, d), cPt(-.14, -.80, d), cPt(-.14, -.60, d), cPt(-.52, -.60, d)];
    placardPlate(mesh, plate(-.215), plate(-.17), COPPER, RUST_DARK);
    placards.push({ text: leftLabel, at: scalePt(cPt(-.33, -.70, -.215)), ink: hex(SOOT), bevel: hex(BRASS) });
  });
  screenHousing(mesh, mPt, 1, [SW, SH], MONO_METAL, () => {
    const plate = (d: number): Vec[] => [mPt(.14, -.80, d), mPt(.52, -.80, d), mPt(.52, -.60, d), mPt(.14, -.60, d)];
    placardPlate(mesh, plate(-.215), plate(-.17), TEAL_MID, TEAL_DARK);
    placards.push({ text: rightLabel, at: scalePt(mPt(.33, -.70, -.215)), ink: hex(SOOT), bevel: hex(TEAL_HI) });
  });

  // Heavy outer crate shell around the left TV: corner angle-irons, louvres and hazard foot.
  const cTop: Vec[] = [cPt(-1.05, -.74, .03), cPt(.98, -.74, .03), cPt(.98, -.68, -.28), cPt(-1.05, -.68, -.28)];
  const cOut: Vec[] = [cPt(-1.06, -.72, .02), cPt(-1.02, -.72, -.26), cPt(-1.02, .74, -.24), cPt(-1.06, .74, .02)];
  const cFoot: Vec[] = [cPt(-.92, .72, -.26), cPt(.86, .72, -.26), cPt(.86, .84, -.22), cPt(-.92, .84, -.22)];
  face(mesh, cTop, RUST);
  strip(mesh, cTop, .06, .94, .12, .34, COPPER);
  weldPatch(mesh, cTop, .62, .90, .35, .85);
  face(mesh, cOut, IRON);
  vent(mesh, cOut, .18, .82, .20, 5, .11, .05, SOOT, .006);
  face(mesh, cFoot, RUST_DARK);
  hazardStrip(mesh, cFoot, 5);

  // Stepped lopsided salvage block and verdigris-teal patch cheek on the right mono monitor.
  const mTop: Vec[] = [mPt(-.98, -.74, .03), mPt(1.06, -.74, .03), mPt(1.06, -.67, -.27), mPt(-.98, -.67, -.27)];
  const mOut: Vec[] = [mPt(1.02, -.70, -.25), mPt(1.07, -.70, .03), mPt(1.07, .75, .03), mPt(1.02, .75, -.24)];
  const mStep: Vec[] = [mPt(-.90, .72, -.26), mPt(1.02, .72, -.26), mPt(1.06, .88, -.18), mPt(-.90, .88, -.18)];
  face(mesh, mTop, TEAL_DARK);
  strip(mesh, mTop, .08, .92, .12, .34, ORANGE);
  face(mesh, mOut, TEAL_MID);
  weldPatch(mesh, mOut, .15, .85, .24, .68, PATCH);
  face(mesh, mStep, GUNMETAL);
  strip(mesh, mStep, .06, .94, .15, .42, TEAL);
}

/**
 * Salvaged radar drum mounted on an iron stanchion pole rising from the central floor well,
 * with clamped copper cable conduits and four live status lamps around its bracket.
 */
function buildPoleRadar(mesh: Model, placards: Placard[], lampSpots: Vec[], label: string, yTop = -1.24, zTop = 2.04, r = .33): void {
  const tilt = .42, ct = Math.cos(tilt), st = Math.sin(tilt);
  const ux: Vec = [1, 0, 0], uy: Vec = [0, ct, -st], n: Vec = [0, st, ct];

  // Iron stanchion column ("radar on a pole") + base flange + twin copper conduits.
  const poleTop: Vec = [0, yTop - .06, zTop + .06], poleBot: Vec = [0, -2.02, 1.92];
  rib(mesh, poleBot, poleTop, .11, .11, IRON, STEEL, [GUNMETAL, RUST_DARK], COPPER);
  rib(mesh, [0, -1.66, 1.97], [0, -1.56, 1.99], .17, .16, COPPER, STEEL, [RUST_DARK, COPPER], STEEL);
  conduit(mesh, [-.15, -1.96, 1.95], [-.13, yTop - .12, zTop + .08], .032, COPPER, IRON);
  conduit(mesh, [.15, -1.96, 1.95], [.14, yTop - .14, zTop + .09], .028, TEAL_MID, RUST_DARK);

  // Octagonal drum collar, inner copper bezel and recessed radar glass (screen = 2).
  const outer = polyRing(0, yTop, zTop, ux, uy, r + .09, 8, 0);
  const back = outer.map((p): Vec => [p[0] - n[0] * .16, p[1] - n[1] * .16, p[2] - n[2] * .16]);
  const lip = polyRing(0, yTop + n[1] * .018, zTop + n[2] * .018, ux, uy, r + .035, 12, 0);
  const rim = polyRing(0, yTop + n[1] * .012, zTop + n[2] * .012, ux, uy, r, 12, 0);
  const recess = polyRing(0, yTop - n[1] * .035, zTop - n[2] * .035, ux, uy, r, 12, 0);

  join(mesh, outer, back, [IRON, RUST_DARK, GUNMETAL, TEAL_DARK]);
  join(mesh, outer, lip, [RUST, COPPER]);
  join(mesh, lip, rim, [COPPER, ORANGE]);
  join(mesh, rim, recess, [SOOT]);

  // Square glass quad tucked just behind the circular mask so pinOf maps the full scope cleanly.
  const gr = r * 1.02, gy = yTop - n[1] * .028, gz = zTop - n[2] * .028;
  const gQuad: Vec[] = [
    [-gr, gy + uy[1] * gr, gz + uy[2] * gr],
    [gr, gy + uy[1] * gr, gz + uy[2] * gr],
    [gr, gy - uy[1] * gr, gz - uy[2] * gr],
    [-gr, gy - uy[1] * gr, gz - uy[2] * gr],
  ];
  face(mesh, gQuad, MONO_DARK, 0, 0, 2);

  // Stanchion placard collar under the drum.
  const py = yTop - uy[1] * (r + .15), pz = zTop - uy[2] * (r + .15);
  const plate: Vec[] = [[-.19, py + .04, pz - .02], [.19, py + .04, pz - .02], [.19, py - .04, pz + .02], [-.19, py - .04, pz + .02]];
  const pBack = plate.map((p): Vec => [p[0], p[1] - .015, p[2] + .03]);
  placardPlate(mesh, plate, pBack, IRON, COPPER);
  placards.push({ text: label, at: scalePt([0, py, pz - .01]), ink: hex(ORANGE), bevel: hex(SOOT) });

  // Four clamped status lamps (shield, boost, lock, comm: inks 1..4) on welded ears beside the scope.
  const lamps: readonly [number, number, number, number][] = [
    [-1, 1, LAMP_SHD, 1], [1, 1, LAMP_BST, 2], [-1, -1, LAMP_LCK, 3], [1, -1, LAMP_COM, 4],
  ];
  for (const [sx, sy, col, ink] of lamps) {
    const lx = sx * (r + .15), ly = yTop + sy * .15, lz = zTop - sy * .08;
    block(mesh, lx, ly, lz + .03, .055, .038, .035, GUNMETAL, COPPER);
    block(mesh, lx, ly, lz, .038, .022, .018, col, ORANGE, ink);
    lampSpots.push(scalePt([lx, ly, lz - .04]));
  }
}

/** Build a clean mitered combiner frame and stanchions in final cabin units, plus the up-front panel box under it. */
function buildCombinerAndUfp(
  mesh: Model, glass: readonly Vec[],
  zGlass: number, botY: number, lean: number,
  ufpY0: number, ufpY1: number, ufpHw: number,
  frameCol: number, footCol: number, metal: SalvageMetal,
): { ufp: Plane; projector: Vec } {
  const onGlass = (x: number, y: number): Vec => [x, y, zGlass - (y - botY) * lean];
  combinerFrame(mesh, glass, (sx, sy) => {
    const depth = (zGlass - botY * lean) / (1 - sy * lean);
    return onGlass(sx * depth, sy * depth);
  }, frameCol, footCol);

  // Up-front panel box standing under the combiner (carries the projector lens on top and annunciator/strip on its face).
  const zUfp = zGlass - .02, depth = .20, ufpLean = .18;
  const dz = (ufpY0 - ufpY1) * ufpLean;
  const front: Vec[] = [[-ufpHw, ufpY0, zUfp], [ufpHw, ufpY0, zUfp], [ufpHw + .04, ufpY1, zUfp - dz], [-ufpHw - .04, ufpY1, zUfp - dz]];
  const back: Vec[] = front.map(([x, y, z]): Vec => [x * 1.05, y - .015, z + depth]);
  slab(mesh, front, back, metal.panel, metal, true);

  // Projector cap & lens on top of the up-front panel + splayed brackets to the combiner's foot.
  block(mesh, 0, ufpY0 + .008, zUfp + .08, ufpHw * .85, .009, .085, COPPER, BRASS);
  block(mesh, 0, ufpY0 + .018, zUfp + .08, .085, .008, .048, IRON, ORANGE);
  face(mesh, [[-.065, ufpY0 - .006, zUfp - .003], [.065, ufpY0 - .006, zUfp - .003], [.065, ufpY0 - .022, zUfp - .007], [-.065, ufpY0 - .022, zUfp - .007]], CRT_DARK);

  const footL = glass[0], footR = glass[1];
  rib(mesh, [-ufpHw * .72, ufpY0 + .01, zUfp + .06], footL, .016, .016, frameCol, COPPER, [SOOT, IRON], BRASS);
  rib(mesh, [ufpHw * .72, ufpY0 + .01, zUfp + .06], footR, .016, .016, footCol, ORANGE, [SOOT, TEAL_DARK], BRASS);

  return {
    ufp: plane(front[0], front[1], front[2]),
    projector: [0, ufpY0 - .015, zUfp - .005],
  };
}

function housingPlane(side: -1 | 1, spread: number, yShift: number, d: number): Plane {
  const q = (u: number, v: number): Vec => scalePt(side < 0 ? cratePoint(spread, yShift, u, v, d) : monoPoint(spread, yShift, u, v, d));
  return plane(q(0, 0), q(1, 0), q(0, 1));
}

function instrumentHood(
  mesh: Model, side: -1 | 1, spread: number, yShift: number,
  ins: Instrument, metal: SalvageMetal, pad = 3.5, foot = 9, hazard = false,
): Plane {
  const P = housingPlane(side, spread, yShift, -.06), B = housingPlane(side, spread, yShift, .28);
  const x0 = ins.x - ins.w / 2 - 3 - pad, x1 = ins.x + ins.w / 2 + 3 + pad;
  const y0 = ins.y - ins.h / 2 - 3 - pad, y1 = ins.y + ins.h / 2 + 3 + foot;
  const front = rect(P, x0, y0, x1, y1, 0), back = rect(B, x0, y0, x1, y1, 0);
  slab(mesh, front, back, metal.panel, metal, !hazard);
  if (hazard) hazardStrip(mesh, [front[0], front[1], at(front[1], front[2], .14), at(front[0], front[3], .14)], 5, .004);
  return P;
}

function browPlate(mesh: Model, side: -1 | 1, spread: number, yShift: number, u0: number, u1: number, metal: SalvageMetal): Plane {
  const q = (u: number, v: number, d: number): Vec => scalePt(side < 0 ? cratePoint(spread, yShift, u, v, d) : monoPoint(spread, yShift, u, v, d));
  const front: Vec[] = [q(u0, -.87, -.215), q(u1, -.87, -.215), q(u1, -.61, -.215), q(u0, -.61, -.215)];
  const back: Vec[] = [q(u0, -.87, -.15), q(u1, -.87, -.15), q(u1, -.61, -.15), q(u0, -.61, -.15)];
  slab(mesh, front, back, metal.bronze, metal, false);
  return plane(front[0], front[1], front[2]);
}

// ====================================================================================================
// 1. MORVAK FIGHTER (C_FIGHTER) — Tight Single-Seat Bonepile Interceptor
// ====================================================================================================

const FIGHTER_INSTRUMENTS: readonly Instrument[] = [
  { kind: 'ann', w: 50, h: 15, x: 0, y: 56.5 },
  { kind: 'arm', w: 40, h: 15, ground: 0x18100a, x: -130, y: 15 },
  { kind: 'nav', w: 30, h: 30, x: 132, y: 9 },
  { kind: 'strip', w: 52, h: 5, x: 78, y: 37.5 },
];

function buildFighterBow(): Model {
  const mesh: Model = [];
  const cab = bowTransform(TIP);
  const cRing = (r: Vec[]): Vec[] => r.map(p => cab(p[0], p[1], p[2]));

  // 1) Long port salvage mandible (y = 0.9 .. 5.35, x = -4.1 .. -1.55) — rust-orange arm + verdigris-teal claw tip!
  const pRoot: Vec[] = [[-4.1, .9, -2.0], [-1.7, .9, -1.9], [-1.8, .9, -.92], [-3.2, .9, -.88], [-4.1, .9, -1.35]];
  const pMid: Vec[] = [[-3.9, 2.9, -1.9], [-1.65, 2.9, -1.8], [-1.75, 2.9, -.88], [-3.1, 2.9, -.86], [-3.9, 2.9, -1.30]];
  const pClaw: Vec[] = [[-3.5, 4.4, -1.7], [-1.55, 4.4, -1.65], [-1.65, 4.4, -.86], [-2.85, 4.4, -.84], [-3.5, 4.4, -1.22]];
  const pTip: Vec[] = [[-2.9, 5.35, -1.45], [-1.65, 5.35, -1.40], [-1.72, 5.35, -.95], [-2.55, 5.35, -.93], [-2.9, 5.35, -1.18]];
  join(mesh, cRing(pRoot), cRing(pMid), [OXIDE, IRON, ORANGE, RUST, OXIDE]);
  join(mesh, cRing(pMid), cRing(pClaw), [TEAL_DARK, GUNMETAL, TEAL, TEAL_MID, OXIDE]);
  join(mesh, cRing(pClaw), cRing(pTip), [TEAL_DARK, IRON, TEAL_HI, TEAL, TEAL_MID]);
  face(mesh, cRing(pTip), COPPER);
  face(mesh, [cab(-3.12, 2.75, -.84), cab(-1.76, 2.75, -.86), cab(-1.74, 3.05, -.85), cab(-3.08, 3.05, -.83)], COPPER);
  face(mesh, [cab(-2.85, 3.55, -.84), cab(-2.05, 3.55, -.85), cab(-2.00, 4.15, -.85), cab(-2.78, 4.15, -.84)], PATCH);

  // 2) Shorter, stubbier starboard salvage jaw (y = 0.9 .. 3.55, x = +1.7 .. +4.1) — teal-plated clamp head!
  const sRoot: Vec[] = [[1.75, .9, -1.9], [4.1, .9, -2.0], [4.1, .9, -1.35], [3.15, .9, -.90], [1.85, .9, -.94]];
  const sMid: Vec[] = [[1.70, 2.3, -1.8], [3.95, 2.3, -1.9], [3.95, 2.3, -1.28], [3.05, 2.3, -.86], [1.80, 2.3, -.88]];
  const sTip: Vec[] = [[1.75, 3.55, -1.55], [3.45, 3.55, -1.62], [3.45, 3.55, -1.18], [2.80, 3.55, -.92], [1.82, 3.55, -.94]];
  join(mesh, cRing(sRoot), cRing(sMid), [IRON, OXIDE, RUST, ORANGE, TEAL_MID]);
  join(mesh, cRing(sMid), cRing(sTip), [GUNMETAL, OXIDE, TEAL_MID, TEAL, TEAL_HI]);
  face(mesh, cRing(sTip), ORANGE);
  face(mesh, [cab(1.82, 2.15, -.86), cab(3.04, 2.15, -.84), cab(3.00, 2.42, -.84), cab(1.82, 2.42, -.86)], COPPER);

  // 3) Low central magnetic tow-scoop apron ahead of the V-notched dash!
  const nAft: Vec[] = [[-1.35, 1.05, -1.45], [1.35, 1.05, -1.45], [1.15, 1.05, -.98], [0, 1.05, -.90], [-1.15, 1.05, -.98]];
  const nFwd: Vec[] = [[-.95, 2.65, -1.42], [.95, 2.65, -1.42], [.78, 2.65, -1.04], [0, 2.65, -.96], [-.78, 2.65, -1.04]];
  join(mesh, cRing(nAft), cRing(nFwd), [IRON, RUST_DARK, ORANGE, RUST, GUNMETAL]);
  face(mesh, cRing(nFwd), COPPER);
  face(mesh, [cab(-.14, 1.25, -.89), cab(.14, 1.25, -.89), cab(.10, 2.55, -.95), cab(-.10, 2.55, -.95)], BRASS);
  return mesh;
}

export const morvakFighter: CockpitDesign = {
  style: MORVAK_STYLE,
  pictureSize: [PIC_W, PIC_H],
  bowCut: [-6.0, 4.4, -3.5, 6.0, 11.5, 3.5],
  build() {
    const cabin: Model = [], placards: Placard[] = [], lampSpots: Vec[] = [];

    // Tight raked asymmetrical interceptor canopy:
    // Pillars start low at outer dash corners (sx ~ 86 and 397) and sweep UP and INWARD to an off-centre crown overhead (sy < 0).
    const portPillar: Vec[] = [
      [-3.18, -1.06, 3.32], [-2.78, -.06, 3.28], [-1.92, 1.18, 3.12], [-.88, 2.08, 2.94], [-.14, 2.52, 2.76],
    ];
    const stbdPillar: Vec[] = [
      [3.26, -1.00, 3.35], [2.92, -.12, 3.30], [2.24, .88, 3.18], [1.18, 1.84, 3.00], [-.14, 2.52, 2.76],
    ];
    const aftPort: Vec[] = [
      [-4.65, -.96, 1.88], [-4.25, .14, 1.86], [-3.10, 1.48, 1.78], [-1.55, 2.42, 1.66], [-.10, 2.70, 1.52],
    ];
    const aftStbd: Vec[] = [
      [4.75, -.92, 1.90], [4.35, .10, 1.88], [3.22, 1.44, 1.80], [1.65, 2.38, 1.68], [-.10, 2.70, 1.52],
    ];

    ribPath(cabin, portPillar, .095, .09, IRON, COPPER, [RUST_DARK, GUNMETAL], STEEL);
    ribPath(cabin, stbdPillar, .088, .085, TEAL_DARK, ORANGE, [GUNMETAL, TEAL_MID], BRASS);
    ribPath(cabin, aftPort, .11, .10, IRON, COPPER, [SOOT, RUST_DARK], COPPER);
    ribPath(cabin, aftStbd, .11, .10, GUNMETAL, ORANGE, [SOOT, TEAL_DARK], ORANGE);
    rib(cabin, [-.14, 2.52, 2.76], [-.10, 2.70, 1.52], .09, .08, RUST_DARK, COPPER, [IRON, GUNMETAL], BRASS);

    // Bolted splice clamps + upper-right diagonal repair brace (clear of sight!).
    for (const k of [portPillar[1], portPillar[2]]) block(cabin, k[0], k[1], k[2] - .03, .12, .08, .09, RUST, COPPER);
    for (const k of [stbdPillar[1], stbdPillar[2]]) block(cabin, k[0], k[1], k[2] - .03, .11, .08, .09, PATCH, ORANGE);
    rib(cabin, stbdPillar[2], [1.36, 1.74, 3.02], .042, .04, RUST, PATCH, [IRON, COPPER], COPPER);
    conduit(cabin, [3.10, -.82, 3.24], [2.16, .82, 3.10], .032, COPPER, IRON);

    // Raked wrap-around side cheeks:
    // Port side: angled metal cheek plate carrying a bolted 3D octagonal salvage porthole!
    const pCenter: Vec = [-3.42, .12, 2.56];
    const pUx: Vec = [.56, .04, .82], pUy: Vec = [-.16, .97, .14];
    const pOuter = polyRing(pCenter[0], pCenter[1], pCenter[2], pUx, pUy, .62, 8, 0);
    const pInner = polyRing(pCenter[0] + .04, pCenter[1], pCenter[2] - .03, pUx, pUy, .46, 8, 0);
    face(cabin, [aftPort[0], portPillar[0], pOuter[6], pOuter[5]], RUST_DARK);
    face(cabin, [portPillar[0], portPillar[1], pOuter[0], pOuter[7], pOuter[6]], IRON);
    face(cabin, [portPillar[1], portPillar[2], pOuter[2], pOuter[1], pOuter[0]], RUST);
    face(cabin, [portPillar[2], aftPort[2], pOuter[3], pOuter[2]], GUNMETAL);
    face(cabin, [aftPort[2], aftPort[1], pOuter[4], pOuter[3]], IRON);
    face(cabin, [aftPort[1], aftPort[0], pOuter[5], pOuter[4]], RUST_DARK);
    join(cabin, pOuter, pInner, [COPPER, BRASS]);
    for (let i = 0; i < 8; i++) block(cabin, pOuter[i][0] + .03, pOuter[i][1], pOuter[i][2] - .02, .024, .024, .024, STEEL, IRON);

    // Starboard side: raked cheek fairing with a narrow angled salvage slit window and welded cross-strap.
    const sTop1 = at(stbdPillar[1], stbdPillar[2], .78), sTop2 = at(aftStbd[1], aftStbd[2], .78);
    const sBot1 = at(stbdPillar[0], stbdPillar[1], .32), sBot2 = at(aftStbd[0], aftStbd[1], .32);
    face(cabin, [stbdPillar[0], aftStbd[0], sBot2, sBot1], TEAL_DARK);
    face(cabin, [sTop1, sTop2, aftStbd[2], stbdPillar[2]], GUNMETAL);
    rib(cabin, sBot1, sBot2, .048, .045, RUST, ORANGE, [IRON, COPPER], COPPER);
    rib(cabin, sTop1, sTop2, .048, .045, TEAL_MID, PATCH, [IRON, TEAL_DARK], BRASS);
    rib(cabin, at(sBot1, sBot2, .52), at(sTop1, sTop2, .34), .032, .03, COPPER, STEEL, [IRON], STEEL);

    // Raked main forward windscreen panes + roof panes + side porthole/slit glass.
    const apexFwd: Vec = [0, 1.85, 3.15];
    pane(cabin, [portPillar[0], [0, -.92, 3.38], apexFwd, portPillar[2], portPillar[1]], CANOPY_TINT, .05);
    pane(cabin, [portPillar[2], apexFwd, portPillar[4], portPillar[3]], CANOPY_TINT, .07);
    pane(cabin, [[0, -.92, 3.38], stbdPillar[0], stbdPillar[1], stbdPillar[2], apexFwd], CANOPY_TINT, .05);
    pane(cabin, [apexFwd, stbdPillar[2], stbdPillar[3], stbdPillar[4]], CANOPY_TINT, .07);
    for (let i = 1; i < 4; i++) {
      pane(cabin, [portPillar[i], portPillar[i + 1], aftPort[i + 1], aftPort[i]], CANOPY_TINT, .09);
      pane(cabin, [stbdPillar[i + 1], stbdPillar[i], aftStbd[i], aftStbd[i + 1]], CANOPY_TINT, .09);
    }
    pane(cabin, pInner, CANOPY_TINT, .09);
    pane(cabin, [sBot1, sBot2, sTop2, sTop1], CANOPY_TINT, .09);

    // Low V-notched scrap glare-shield coaming (leaves the centre low so both salvage jaws & centre scoop show!).
    const sillOuterL: Vec = [-3.18, -1.06, 3.32], sillMidL: Vec = [-1.18, -.92, 3.12], sillCtrL: Vec = [-.48, -1.04, 3.16];
    const sillCtrR: Vec = [.50, -1.02, 3.16], sillMidR: Vec = [1.22, -.90, 3.10], sillOuterR: Vec = [3.26, -1.00, 3.35];
    const dashNearL: Vec = [-2.55, -.86, 2.30], dashInL: Vec = [-.72, -.98, 2.38];
    const dashInR: Vec = [.74, -.96, 2.38], dashNearR: Vec = [2.60, -.88, 2.30];

    const browL: Vec[] = [sillOuterL, sillMidL, dashInL, dashNearL];
    const browR: Vec[] = [sillMidR, sillOuterR, dashNearR, dashInR];
    face(cabin, browL, IRON);
    strip(cabin, browL, .05, .95, .04, .14, COPPER);
    weldPatch(cabin, browL, .24, .48, .35, .72);
    face(cabin, browR, GUNMETAL);
    strip(cabin, browR, .05, .95, .04, .14, ORANGE);
    strip(cabin, browR, .52, .88, .28, .66, TEAL_DARK);
    face(cabin, [sillMidL, sillCtrL, sillCtrR, sillMidR, dashInR, dashInL], RUST_DARK);
    rib(cabin, sillMidL, sillCtrL, .032, .03, COPPER, 0, [IRON], BRASS);
    rib(cabin, sillCtrL, sillCtrR, .034, .03, IRON, ORANGE, [SOOT], COPPER);
    rib(cabin, sillCtrR, sillMidR, .032, .03, ORANGE, 0, [IRON], BRASS);

    face(cabin, [[-2.6, -1.02, 2.35], [2.6, -1.02, 2.35], [2.6, -2.35, 1.95], [-2.6, -2.35, 1.95]], SOOT);
    face(cabin, [[-2.7, -1.95, 2.25], [2.7, -1.95, 2.25], [2.9, -2.45, .75], [-2.9, -2.45, .75]], IRON);

    screenFrame(cabin, placards, 'SHP', 'TGT', 1.54, 0);
    buildPoleRadar(cabin, placards, lampSpots, 'RDR', -1.25, 2.04, .33);

    // Tight gunfighter side tubs with copper pipe, louvres and caution-striped throttle gate.
    for (const side of [-1, 1] as const) {
      const c1 = side < 0 ? RUST_DARK : TEAL_DARK, c2 = side < 0 ? IRON : GUNMETAL, trim = side < 0 ? COPPER : ORANGE;
      const top: Vec[] = [
        [side * 1.66, -1.48, 2.22], [side * 2.95, -1.08, 2.45], [side * 3.85, -.98, 1.85],
        [side * 3.65, -1.16, .68], [side * 1.58, -1.56, .68],
      ];
      const bot = top.map(([x, y, z]): Vec => [x * .95, y - .88, z]);
      consoleShell(cabin, top, bot, c2, [c1, IRON, SOOT]);
      const deck: Vec[] = [top[0], top[1], top[3], top[4]];
      strip(cabin, deck, .05, .20, .06, .92, trim);
      vent(cabin, deck, .30, .74, .18, 4, .09, .04, SOOT, .006);
      if (side < 0) hazardStrip(cabin, [top[0], at(top[0], top[1], .35), at(top[4], top[3], .35), top[4]], 4);
      else weldPatch(cabin, deck, .36, .78, .58, .86);
    }

    scaleModel(cabin);

    // Asymmetric salvaged octagonal reflector sight & up-front annunciator box (in final cabin units).
    const zG = 1.64, botG = .10, leanG = .16, hwG = .42;
    const gPt = (x: number, y: number): Vec => [x, y, zG - (y - botG) * leanG];
    const combiner: Vec[] = [
      gPt(-.38, botG), gPt(.39, botG), gPt(hwG, .22), gPt(hwG, .68),
      gPt(.29, .85), gPt(-.28, .82), gPt(-hwG, .66), gPt(-hwG, .20),
    ];
    const { ufp, projector } = buildCombinerAndUfp(cabin, combiner, zG, botG, leanG, -.38, -.54, .22, COPPER, RUST_DARK, CRATE_METAL);

    const planes: Plane[] = [
      ufp,
      instrumentHood(cabin, -1, 1.54, 0, FIGHTER_INSTRUMENTS[1], HAZARD_METAL, 3.5, 9, true),
      instrumentHood(cabin, 1, 1.54, 0, FIGHTER_INSTRUMENTS[2], MONO_METAL, 3.5, 9),
      browPlate(cabin, 1, 1.54, 0, -.82, .14, MONO_METAL),
    ];
    const metals = [CRATE_METAL, HAZARD_METAL, MONO_METAL, MONO_METAL];
    FIGHTER_INSTRUMENTS.forEach((ins, i) => instrumentWindow(cabin, planes[i], ins, FIRST_INSTRUMENT + i, metals[i], ins.kind === 'strip' ? 1 : 2));

    const jPlate = browPlate(cabin, -1, 1.54, 0, -.82, .14, CRATE_METAL);
    const jewels: (Jewel & { inkColor: number; bevel: number })[] = [
      jewelLamp(cabin, jPlate, { label: 'PWR', ink: 5, sig: S_PWR }, -96, -86, 39.5, CRATE_METAL),
      jewelLamp(cabin, jPlate, { label: 'ENG', ink: 6, sig: S_ENG }, -77, -67, 41.0, CRATE_METAL),
      jewelLamp(cabin, jPlate, { label: 'JAM', ink: 7, sig: S_JAM }, -58, -48, 42.5, CRATE_METAL),
    ].map(j => ({ ...j, inkColor: hex(PATCH), bevel: hex(SOOT) }));
    for (const j of jewels) lampSpots.push(j.at);

    return {
      cabin,
      bow: buildFighterBow(),
      bowNear: 1.25,
      controls: buildControls([1.17, -.70, .92], [-1.20, -.70, .92], salvageHardware),
      combiner,
      projector,
      instruments: FIGHTER_INSTRUMENTS,
      placards,
      jewels,
      screenLights: [scalePt([-1.58, -.92, 2.20]), scalePt([1.58, -.96, 2.18]), scalePt([0, -1.20, 1.98])],
      lampLights: lampSpots,
      statusLamps: [
        [hex(0x162024), hex(0x64eaec)], [hex(0x24180e), hex(0xffb444)],
        [hex(0x281010), hex(0xf05242)], [hex(0x12221e), hex(0x7af090)],
      ],
      radar: { diameter: RADAR_D, ground: hex(MONO_DARK), grid: hex(0x3c7e68), mark: hex(ORANGE), glass: hex(0x08130e) },
      displayOff: hex(SOOT),
      light: { shade: shadeTable(salvageShade), spill: hex(0x7c5428), sunRim: hex(0xffe6ba) },
    };
  },
};

// ====================================================================================================
// 2. MORVAK SHUTTLE (C_SHUTTLE) — Roomier Two-Seat Salvage Courier / Freebooter Dropship
// ====================================================================================================

const SHUTTLE_INSTRUMENTS: readonly Instrument[] = [
  { kind: 'ann', w: 50, h: 15, x: 0, y: 56.5 },
  // Tilted courier route-chart NAV pod perched inboard-port on the left crate's shoulder!
  { kind: 'nav', w: 30, h: 30, x: -130, y: 8 },
  // Starboard auxiliary systems / Master Arm hood over the right console!
  { kind: 'arm', w: 40, h: 15, ground: 0x16100a, x: 134, y: 15 },
  // Speed strip recessed into the LEFT crate screen's upper brow!
  { kind: 'strip', w: 52, h: 5, x: -78, y: 38.5 },
];

function buildShuttleBow(): Model {
  const mesh: Model = [];
  const cab = bowTransform(TIP);
  const cRing = (r: Vec[]): Vec[] => r.map(p => cab(p[0], p[1], p[2]));

  // 1) Shorter wide port clamp arm (y = 0.9 .. 4.55, x = -4.5 .. -1.6) — rust root + verdigris-teal jaw!
  const p0: Vec[] = [[-4.5, .9, -1.85], [-1.65, .9, -1.80], [-1.75, .9, -.94], [-3.6, .9, -.92], [-4.5, .9, -1.28]];
  const p1: Vec[] = [[-4.3, 2.5, -1.78], [-1.60, 2.5, -1.74], [-1.70, 2.5, -.90], [-3.45, 2.5, -.88], [-4.3, 2.5, -1.24]];
  const p2: Vec[] = [[-3.7, 4.55, -1.52], [-1.65, 4.55, -1.48], [-1.75, 4.55, -.94], [-3.05, 4.55, -.92], [-3.7, 4.55, -1.18]];
  join(mesh, cRing(p0), cRing(p1), [OXIDE, IRON, ORANGE, RUST, OXIDE]);
  join(mesh, cRing(p1), cRing(p2), [TEAL_DARK, GUNMETAL, TEAL, TEAL_HI, TEAL_MID]);
  face(mesh, cRing(p2), COPPER);
  face(mesh, [cab(-3.42, 2.35, -.86), cab(-1.72, 2.35, -.88), cab(-1.70, 2.65, -.88), cab(-3.38, 2.65, -.86)], ORANGE);

  // 2) Longer starboard salvage boom (y = 0.9 .. 5.55, x = +1.6 .. +4.65) — rust spine + long verdigris-teal head!
  const s0: Vec[] = [[1.65, .9, -1.80], [4.65, .9, -1.88], [4.65, .9, -1.28], [3.65, .9, -.92], [1.75, .9, -.94]];
  const s1: Vec[] = [[1.60, 3.1, -1.72], [4.45, 3.1, -1.80], [4.45, 3.1, -1.22], [3.50, 3.1, -.88], [1.70, 3.1, -.90]];
  const s2: Vec[] = [[1.62, 5.55, -1.46], [3.85, 5.55, -1.52], [3.85, 5.55, -1.14], [3.10, 5.55, -.92], [1.72, 5.55, -.94]];
  join(mesh, cRing(s0), cRing(s1), [IRON, OXIDE, RUST, ORANGE, OXIDE]);
  join(mesh, cRing(s1), cRing(s2), [GUNMETAL, OXIDE, TEAL_MID, TEAL, TEAL_HI]);
  face(mesh, cRing(s2), BRASS);
  face(mesh, [cab(1.72, 2.95, -.88), cab(3.48, 2.95, -.86), cab(3.44, 3.28, -.86), cab(1.72, 3.28, -.88)], COPPER);
  face(mesh, [cab(2.05, 3.95, -.88), cab(2.95, 3.95, -.87), cab(2.90, 4.65, -.88), cab(2.02, 4.65, -.89)], PATCH);

  // 3) Courier central foredeck apron visible between the arms over the low glare shield!
  const cAft: Vec[] = [[-1.55, 1.1, -1.48], [1.55, 1.1, -1.48], [1.35, 1.1, -.98], [0, 1.1, -.90], [-1.35, 1.1, -.98]];
  const cFwd: Vec[] = [[-1.25, 2.85, -1.44], [1.25, 2.85, -1.44], [1.05, 2.85, -1.04], [0, 2.85, -.96], [-1.05, 2.85, -1.04]];
  join(mesh, cRing(cAft), cRing(cFwd), [IRON, RUST_DARK, RUST, ORANGE, GUNMETAL]);
  face(mesh, cRing(cFwd), TEAL_MID);
  face(mesh, [cab(-.55, 1.35, -.91), cab(.55, 1.35, -.91), cab(.42, 2.70, -.96), cab(-.42, 2.70, -.96)], COPPER);
  return mesh;
}

export const morvakShuttle: CockpitDesign = {
  style: MORVAK_STYLE,
  pictureSize: [PIC_W, PIC_H],
  bowCut: [-6.5, 4.4, -4.0, 6.5, 12.5, 4.0],
  build() {
    const cabin: Model = [], placards: Placard[] = [], lampSpots: Vec[] = [];

    // Roomier multi-pane courier canopy:
    // Wide forward pillars sweep UP and INWARD from outer dash corners (sx ~ 68 and 421) to overhead apex (sy < 0),
    // flanked by secondary raked courier door-posts framing open side-door windows!
    const portFwd: Vec[] = [
      [-3.68, -.98, 3.44], [-2.74, .36, 3.28], [-1.54, 1.58, 2.98], [.16, 2.48, 2.56],
    ];
    const stbdFwd: Vec[] = [
      [3.84, -.92, 3.42], [2.94, .32, 3.26], [1.76, 1.54, 2.96], [.16, 2.48, 2.56],
    ];
    const portDoor: Vec[] = [
      [-5.05, -.84, 2.32], [-4.22, .48, 2.26], [-2.85, 1.78, 2.12], [-.10, 2.66, 1.52],
    ];
    const stbdDoor: Vec[] = [
      [5.20, -.78, 2.28], [4.38, .44, 2.22], [3.02, 1.74, 2.08], [-.10, 2.66, 1.52],
    ];

    ribPath(cabin, portFwd, .09, .085, RUST_DARK, COPPER, [IRON, RUST], BRASS);
    ribPath(cabin, stbdFwd, .095, .09, TEAL_DARK, ORANGE, [GUNMETAL, TEAL_MID], STEEL);
    ribPath(cabin, portDoor, .10, .095, IRON, COPPER, [SOOT, RUST_DARK], COPPER);
    ribPath(cabin, stbdDoor, .10, .095, GUNMETAL, TEAL, [SOOT, TEAL_DARK], ORANGE);
    rib(cabin, [.16, 2.48, 2.56], [-.10, 2.66, 1.52], .085, .08, IRON, ORANGE, [RUST_DARK, GUNMETAL], BRASS);

    rib(cabin, portFwd[1], [-1.80, 1.34, 3.04], .038, .036, COPPER, PATCH, [IRON, RUST_DARK], STEEL);
    block(cabin, portFwd[1][0], portFwd[1][1], portFwd[1][2] - .03, .11, .08, .08, PATCH, COPPER);
    block(cabin, stbdFwd[1][0], stbdFwd[1][1], stbdFwd[1][2] - .03, .11, .08, .08, TEAL, ORANGE);
    conduit(cabin, [-3.50, -.78, 3.34], [-2.64, .30, 3.20], .030, COPPER, IRON);

    face(cabin, [portDoor[0], portFwd[0], at(portFwd[0], portFwd[1], .18), at(portDoor[0], portDoor[1], .18)], RUST_DARK);
    face(cabin, [stbdFwd[0], stbdDoor[0], at(stbdDoor[0], stbdDoor[1], .18), at(stbdFwd[0], stbdFwd[1], .18)], TEAL_DARK);
    rib(cabin, portDoor[1], portFwd[1], .036, .034, IRON, COPPER, [SOOT], BRASS);
    rib(cabin, stbdFwd[1], stbdDoor[1], .036, .034, GUNMETAL, ORANGE, [SOOT], TEAL_HI);

    const apexFwd: Vec = [.08, 1.78, 3.08];
    pane(cabin, [portFwd[0], [0, -.88, 3.48], apexFwd, portFwd[2], portFwd[1]], CANOPY_TINT, .05);
    pane(cabin, [portFwd[2], apexFwd, portFwd[3]], CANOPY_TINT, .07);
    pane(cabin, [[0, -.88, 3.48], stbdFwd[0], stbdFwd[1], stbdFwd[2], apexFwd], CANOPY_TINT, .05);
    pane(cabin, [apexFwd, stbdFwd[2], stbdFwd[3]], CANOPY_TINT, .07);
    for (let i = 0; i < 3; i++) {
      pane(cabin, [portDoor[i], portFwd[i], portFwd[i + 1], portDoor[i + 1]], CANOPY_TINT, i === 0 ? .08 : .10);
      pane(cabin, [stbdFwd[i], stbdDoor[i], stbdDoor[i + 1], stbdFwd[i + 1]], CANOPY_TINT, i === 0 ? .08 : .10);
    }

    // Wider, lower-slung stepped courier dash coaming with copper grab-rail along the glare shield!
    const cL: Vec = [-3.68, -.98, 3.44], cML: Vec = [-1.35, -.88, 3.18], cCL: Vec = [-.55, -.98, 3.22];
    const cCR: Vec = [.58, -.96, 3.22], cMR: Vec = [1.42, -.86, 3.16], cR: Vec = [3.84, -.92, 3.42];
    const nL: Vec = [-2.95, -.86, 2.32], nIL: Vec = [-.80, -.96, 2.38], nIR: Vec = [.82, -.94, 2.38], nR: Vec = [3.10, -.84, 2.30];

    const browL: Vec[] = [cL, cML, nIL, nL], browR: Vec[] = [cMR, cR, nR, nIR];
    face(cabin, browL, RUST_DARK);
    strip(cabin, browL, .06, .94, .05, .15, COPPER);
    face(cabin, browR, TEAL_DARK);
    strip(cabin, browR, .06, .94, .05, .15, ORANGE);
    weldPatch(cabin, browR, .55, .86, .30, .68);
    face(cabin, [cML, cCL, cCR, cMR, nIR, nIL], IRON);
    conduit(cabin, [1.55, -.80, 2.52], [2.78, -.78, 2.44], .026, BRASS, IRON);

    face(cabin, [[-3.1, -1.00, 2.35], [3.3, -1.00, 2.35], [3.3, -2.35, 1.95], [-3.1, -2.35, 1.95]], SOOT);
    face(cabin, [[-3.1, -1.95, 2.25], [3.3, -1.95, 2.25], [3.5, -2.45, .75], [-3.1, -2.45, .75]], IRON);

    screenFrame(cabin, placards, 'SYS', 'COM', 1.58, -.02);
    buildPoleRadar(cabin, placards, lampSpots, 'SCN', -1.26, 2.05, .33);

    for (const side of [-1, 1] as const) {
      const top: Vec[] = [
        [side * 1.72, -1.48, 2.22], [side * 3.25, -1.02, 2.42], [side * 4.25, -.94, 1.82],
        [side * 3.95, -1.14, .68], [side * 1.64, -1.56, .68],
      ];
      const bot = top.map(([x, y, z]): Vec => [x * .96, y - .88, z]);
      consoleShell(cabin, top, bot, side < 0 ? IRON : GUNMETAL, [side < 0 ? RUST_DARK : TEAL_DARK, IRON, SOOT]);
      const deck: Vec[] = [top[0], top[1], top[3], top[4]];
      strip(cabin, deck, .06, .22, .06, .92, side < 0 ? COPPER : TEAL);
      vent(cabin, deck, .28, .70, .18, 4, .09, .04, SOOT, .006);
    }

    // Starboard courier manifest extension ('ROUT') & empty co-pilot jump-seat side bolster glimpsed at the far right edge!
    const routFace: Vec[] = [[2.62, -1.04, 2.18], [3.30, -.94, 2.24], [3.26, -1.18, 1.88], [2.58, -1.26, 1.84]];
    face(cabin, routFace, IRON);
    strip(cabin, routFace, .08, .92, .08, .22, ORANGE);
    strip(cabin, routFace, .12, .88, .38, .82, MONO_DARK);
    strip(cabin, routFace, .16, .72, .48, .58, TEAL);
    strip(cabin, routFace, .16, .56, .64, .72, BRASS);
    placards.push({ text: 'ROUT', at: scalePt([2.92, -1.01, 2.14]), ink: hex(ORANGE), bevel: hex(SOOT) });

    slab(cabin, [
      [3.58, -.48, 1.92], [4.22, -.42, 1.98], [4.28, -1.30, 1.82], [3.52, -1.34, 1.78],
    ], [
      [3.64, -.46, 1.62], [4.28, -.40, 1.68], [4.32, -1.30, 1.56], [3.58, -1.34, 1.52],
    ], RUST, CRATE_METAL);
    rib(cabin, [3.54, -.48, 1.90], [3.48, -1.26, 1.78], .038, .035, COPPER, BRASS, [RUST_DARK], STEEL);

    scaleModel(cabin);

    // Wide splayed 6-sided hexagonal courier HUD visor.
    const zG = 1.66, botG = .09, leanG = .17;
    const gPt = (x: number, y: number): Vec => [x, y, zG - (y - botG) * leanG];
    const combiner: Vec[] = [
      gPt(-.39, botG), gPt(.39, botG), gPt(.45, .52), gPt(.33, .84), gPt(-.34, .83), gPt(-.45, .50),
    ];
    const { ufp, projector } = buildCombinerAndUfp(cabin, combiner, zG, botG, leanG, -.38, -.54, .23, BRASS, TEAL_MID, MONO_METAL);

    const planes: Plane[] = [
      ufp,
      instrumentHood(cabin, -1, 1.58, -.02, SHUTTLE_INSTRUMENTS[1], CRATE_METAL, 3.5, 9),
      instrumentHood(cabin, 1, 1.58, -.02, SHUTTLE_INSTRUMENTS[2], HAZARD_METAL, 3.5, 9, true),
      browPlate(cabin, -1, 1.58, -.02, -.16, .82, CRATE_METAL),
    ];
    const metals = [MONO_METAL, CRATE_METAL, HAZARD_METAL, CRATE_METAL];
    SHUTTLE_INSTRUMENTS.forEach((ins, i) => instrumentWindow(cabin, planes[i], ins, FIRST_INSTRUMENT + i, metals[i], ins.kind === 'strip' ? 1 : 2));

    const jPlate = browPlate(cabin, 1, 1.58, -.02, -.82, .16, MONO_METAL);
    const jewels: (Jewel & { inkColor: number; bevel: number })[] = [
      jewelLamp(cabin, jPlate, { label: 'PWR', ink: 5, sig: S_PWR }, 48, 58, 43.0, MONO_METAL),
      jewelLamp(cabin, jPlate, { label: 'ENG', ink: 6, sig: S_ENG }, 68, 78, 41.5, MONO_METAL),
      jewelLamp(cabin, jPlate, { label: 'JAM', ink: 7, sig: S_JAM }, 88, 98, 40.0, MONO_METAL),
    ].map(j => ({ ...j, inkColor: hex(TEAL_HI), bevel: hex(SOOT) }));
    for (const j of jewels) lampSpots.push(j.at);

    return {
      cabin,
      bow: buildShuttleBow(),
      bowNear: 1.27,
      controls: buildControls([1.18, -.70, .92], [-1.21, -.70, .92], salvageHardware),
      combiner,
      projector,
      instruments: SHUTTLE_INSTRUMENTS,
      placards,
      jewels,
      screenLights: [scalePt([-1.62, -.94, 2.20]), scalePt([1.62, -.98, 2.18]), scalePt([0, -1.22, 1.98])],
      lampLights: lampSpots,
      statusLamps: [
        [hex(0x162024), hex(0x64eaec)], [hex(0x24180e), hex(0xffb444)],
        [hex(0x281010), hex(0xf05242)], [hex(0x12221e), hex(0x7af090)],
      ],
      radar: { diameter: RADAR_D, ground: hex(MONO_DARK), grid: hex(0x3c7e68), mark: hex(ORANGE), glass: hex(0x08130e) },
      displayOff: hex(SOOT),
      light: { shade: shadeTable(salvageShade), spill: hex(0x7c5428), sunRim: hex(0xffe6ba) },
    };
  },
};

// ====================================================================================================
// 3. MORVAK TRANSPORT (C_TRANSPORT) — Heavy Utilitarian Wreck-Baron Hauler Cab
// ====================================================================================================

const TRANSPORT_INSTRUMENTS: readonly Instrument[] = [
  // Heavy master fault-annunciator box mounted over the LEFT crate screen!
  { kind: 'ann', w: 50, h: 15, x: -124, y: 15 },
  // Speed strip mounted DEAD-CENTRE on the up-front glare-shield visor under the combiner!
  { kind: 'strip', w: 52, h: 5, x: 0, y: 50 },
  // Twin starboard industrial breaker (ARM) & haulage chart (NAV) boxes over the right console!
  { kind: 'arm', w: 40, h: 15, ground: 0x18100a, x: 90, y: 17 },
  { kind: 'nav', w: 30, h: 30, x: 144, y: 10 },
];

function buildTransportBow(): Model {
  const mesh: Model = [];
  const cab = bowTransform(TIP);
  const cRing = (r: Vec[]): Vec[] => r.map(p => cab(p[0], p[1], p[2]));

  // 1) Massive long port magnetic grapple boom (y = 1.0 .. 7.55, x = -6.2 .. -1.65) — rust/oxide outer girder + teal inner jaw!
  const b0: Vec[] = [[-6.2, 1.0, -2.05], [-1.75, 1.0, -1.95], [-1.85, 1.0, -1.16], [-4.8, 1.0, -1.12], [-6.2, 1.0, -1.48]];
  const b1: Vec[] = [[-6.0, 3.8, -1.98], [-1.70, 3.8, -1.88], [-1.80, 3.8, -1.10], [-4.6, 3.8, -1.08], [-6.0, 3.8, -1.42]];
  const b2: Vec[] = [[-5.1, 6.1, -1.82], [-1.65, 6.1, -1.76], [-1.75, 6.1, -1.08], [-3.95, 6.1, -1.06], [-5.1, 6.1, -1.36]];
  const b3: Vec[] = [[-4.2, 7.55, -1.62], [-1.70, 7.55, -1.58], [-1.78, 7.55, -1.12], [-3.35, 7.55, -1.10], [-4.2, 7.55, -1.32]];
  join(mesh, cRing(b0), cRing(b1), [OXIDE, IRON, ORANGE, RUST, OXIDE]);
  join(mesh, cRing(b1), cRing(b2), [OXIDE, GUNMETAL, TEAL, ORANGE, OXIDE]);
  join(mesh, cRing(b2), cRing(b3), [RUST, IRON, TEAL_HI, TEAL, TEAL_MID]);
  face(mesh, cRing(b3), COPPER);
  face(mesh, [cab(-4.58, 3.62, -1.06), cab(-1.82, 3.62, -1.08), cab(-1.80, 3.98, -1.08), cab(-4.52, 3.98, -1.06)], HAZ_YEL);
  face(mesh, [cab(-3.92, 5.88, -1.04), cab(-1.76, 5.88, -1.06), cab(-1.75, 6.22, -1.06), cab(-3.86, 6.22, -1.04)], COPPER);
  face(mesh, [cab(-3.20, 4.30, -1.07), cab(-1.82, 4.30, -1.08), cab(-1.78, 5.75, -1.07), cab(-2.95, 5.75, -1.06)], TEAL);

  // 2) Heavy snub starboard salvage bumper (y = 1.0 .. 4.65, x = +1.7 .. +5.55) — rust base + wide teal bumper head!
  const r0: Vec[] = [[1.75, 1.0, -1.95], [5.55, 1.0, -2.02], [5.55, 1.0, -1.45], [4.35, 1.0, -1.12], [1.85, 1.0, -1.16]];
  const r1: Vec[] = [[1.70, 3.0, -1.88], [5.35, 3.0, -1.95], [5.35, 3.0, -1.38], [4.20, 3.0, -1.08], [1.80, 3.0, -1.10]];
  const r2: Vec[] = [[1.75, 4.65, -1.65], [4.75, 4.65, -1.72], [4.75, 4.65, -1.28], [3.75, 4.65, -1.10], [1.85, 4.65, -1.12]];
  join(mesh, cRing(r0), cRing(r1), [IRON, OXIDE, RUST, ORANGE, TEAL_MID]);
  join(mesh, cRing(r1), cRing(r2), [GUNMETAL, OXIDE, TEAL_MID, TEAL, TEAL_HI]);
  face(mesh, cRing(r2), ORANGE);
  face(mesh, [cab(1.82, 2.85, -1.08), cab(4.18, 2.85, -1.06), cab(4.12, 3.18, -1.06), cab(1.82, 3.18, -1.08)], HAZ_YEL);

  // 3) Heavy central magnetic winch deck ahead of the hazard sill!
  const wAft: Vec[] = [[-1.65, 1.15, -1.62], [1.65, 1.15, -1.62], [1.45, 1.15, -1.14], [0, 1.15, -1.06], [-1.45, 1.15, -1.14]];
  const wFwd: Vec[] = [[-1.35, 3.25, -1.58], [1.35, 3.25, -1.58], [1.15, 3.25, -1.18], [0, 3.25, -1.10], [-1.15, 3.25, -1.18]];
  join(mesh, cRing(wAft), cRing(wFwd), [IRON, RUST_DARK, GUNMETAL, RUST, IRON]);
  face(mesh, cRing(wFwd), COPPER);
  face(mesh, [cab(-.65, 1.45, -1.06), cab(.65, 1.45, -1.06), cab(.52, 3.05, -1.10), cab(-.52, 3.05, -1.10)], ORANGE);
  return mesh;
}

export const morvakTransport: CockpitDesign = {
  style: MORVAK_STYLE,
  pictureSize: [PIC_W, PIC_H],
  bowCut: [-7.5, 7.2, -4.0, 7.5, 16.5, 4.0],
  build() {
    const cabin: Model = [], placards: Placard[] = [], lampSpots: Vec[] = [];

    // Heavy wide-body raked skycrane / salvage hauler cab canopy (raked girders, NEVER a flat wall!):
    const portGirder: Vec[] = [
      [-4.06, -.94, 3.52], [-2.96, .44, 3.30], [-1.58, 1.76, 2.86], [-.10, 2.56, 2.42],
    ];
    const stbdGirder: Vec[] = [
      [4.14, -.90, 3.50], [3.08, .40, 3.28], [1.70, 1.72, 2.84], [-.10, 2.56, 2.42],
    ];
    const portAft: Vec[] = [
      [-5.35, -.82, 2.18], [-4.55, .68, 2.12], [-3.05, 1.98, 1.98], [-.10, 2.74, 1.48],
    ];
    const stbdAft: Vec[] = [
      [5.42, -.78, 2.16], [4.62, .64, 2.10], [3.12, 1.94, 1.96], [-.10, 2.74, 1.48],
    ];

    ribPath(cabin, portGirder, .115, .105, IRON, ORANGE, [RUST_DARK, GUNMETAL], COPPER);
    ribPath(cabin, stbdGirder, .115, .105, GUNMETAL, TEAL, [TEAL_DARK, IRON], ORANGE);
    ribPath(cabin, portAft, .12, .11, IRON, COPPER, [SOOT, RUST_DARK], STEEL);
    ribPath(cabin, stbdAft, .12, .11, GUNMETAL, ORANGE, [SOOT, TEAL_DARK], STEEL);
    rib(cabin, [-.10, 2.56, 2.42], [-.10, 2.74, 1.48], .105, .095, RUST_DARK, ORANGE, [IRON, GUNMETAL], COPPER);

    for (const k of [portGirder[1], portGirder[2]]) block(cabin, k[0], k[1], k[2] - .03, .14, .095, .095, RUST, ORANGE);
    for (const k of [stbdGirder[1], stbdGirder[2]]) block(cabin, k[0], k[1], k[2] - .03, .14, .095, .095, PATCH, COPPER);
    conduit(cabin, [-3.82, -.76, 3.40], [-1.52, 1.62, 2.78], .038, COPPER, IRON);

    rib(cabin, portAft[1], portGirder[1], .055, .05, RUST_DARK, COPPER, [IRON, SOOT], BRASS);
    rib(cabin, stbdGirder[1], stbdAft[1], .055, .05, TEAL_DARK, ORANGE, [GUNMETAL, SOOT], TEAL_HI);
    rib(cabin, stbdGirder[1], stbdAft[2], .038, .036, COPPER, PATCH, [IRON], STEEL);

    face(cabin, [portAft[0], portGirder[0], at(portGirder[0], portGirder[1], .24), at(portAft[0], portAft[1], .24)], IRON);
    face(cabin, [stbdGirder[0], stbdAft[0], at(stbdAft[0], stbdAft[1], .24), at(stbdGirder[0], stbdGirder[1], .24)], GUNMETAL);

    const apexFwd: Vec = [-.04, 1.86, 2.98];
    pane(cabin, [portGirder[0], [0, -.88, 3.54], apexFwd, portGirder[2], portGirder[1]], CANOPY_TINT, .05);
    pane(cabin, [portGirder[2], apexFwd, portGirder[3]], CANOPY_TINT, .07);
    pane(cabin, [[0, -.88, 3.54], stbdGirder[0], stbdGirder[1], stbdGirder[2], apexFwd], CANOPY_TINT, .05);
    pane(cabin, [apexFwd, stbdGirder[2], stbdGirder[3]], CANOPY_TINT, .07);
    for (let i = 0; i < 3; i++) {
      pane(cabin, [portAft[i], portGirder[i], portGirder[i + 1], portAft[i + 1]], CANOPY_TINT, i === 0 ? .08 : .06);
      pane(cabin, [stbdGirder[i], stbdAft[i], stbdAft[i + 1], stbdGirder[i + 1]], CANOPY_TINT, i === 0 ? .08 : .06);
    }

    // Heavy utilitarian freighter cab coaming with yellow/black hazard bumper strip along the centre sill!
    const tL: Vec = [-4.06, -.94, 3.52], tML: Vec = [-1.45, -.84, 3.22], tCL: Vec = [-.66, -.94, 3.26];
    const tCR: Vec = [.68, -.94, 3.26], tMR: Vec = [1.48, -.84, 3.20], tR: Vec = [4.14, -.90, 3.50];
    const bL: Vec = [-3.25, -.84, 2.34], bIL: Vec = [-.86, -.94, 2.40], bIR: Vec = [.88, -.94, 2.40], bR: Vec = [3.32, -.82, 2.32];

    const browL: Vec[] = [tL, tML, bIL, bL], browR: Vec[] = [tMR, tR, bR, bIR];
    face(cabin, browL, IRON);
    strip(cabin, browL, .05, .95, .05, .16, ORANGE);
    weldPatch(cabin, browL, .56, .84, .34, .74);
    face(cabin, browR, GUNMETAL);
    strip(cabin, browR, .05, .95, .05, .16, TEAL);
    face(cabin, [tML, tCL, bIL], RUST_DARK);
    face(cabin, [tCR, tMR, bIR], TEAL_DARK);
    face(cabin, [tCL, tCR, bIR, bIL], RUST_DARK);
    hazardStrip(cabin, [at(tCL, bIL, .55), at(tCR, bIR, .55), bIR, bIL], 6);

    face(cabin, [[-3.4, -1.00, 2.35], [3.4, -1.00, 2.35], [3.4, -2.35, 1.95], [-3.4, -2.35, 1.95]], SOOT);
    face(cabin, [[-3.4, -1.95, 2.25], [3.4, -1.95, 2.25], [3.6, -2.45, .75], [-3.4, -2.45, .75]], IRON);

    screenFrame(cabin, placards, 'CAB', 'CRG', 1.60, -.03);
    buildPoleRadar(cabin, placards, lampSpots, 'PRX', -1.27, 2.05, .33);

    for (const side of [-1, 1] as const) {
      const top: Vec[] = [
        [side * 1.74, -1.46, 2.24], [side * 3.45, -.98, 2.44], [side * 4.45, -.90, 1.82],
        [side * 4.15, -1.12, .68], [side * 1.66, -1.54, .68],
      ];
      const bot = top.map(([x, y, z]): Vec => [x * .96, y - .90, z]);
      consoleShell(cabin, top, bot, side < 0 ? RUST_DARK : GUNMETAL, [IRON, side < 0 ? RUST : TEAL_DARK, SOOT]);
      const deck: Vec[] = [top[0], top[1], top[3], top[4]];
      strip(cabin, deck, .05, .20, .06, .92, side < 0 ? HAZ_YEL : ORANGE);
      vent(cabin, deck, .26, .68, .16, 5, .08, .04, SOOT, .006);
      if (side < 0) hazardStrip(cabin, [top[0], at(top[0], top[1], .38), at(top[4], top[3], .38), top[4]], 5);
    }

    // Dedicated illuminated cargo-hold bay board ('HOLD') built into the starboard cab locker!
    const holdFace: Vec[] = [[2.66, -1.00, 2.22], [3.44, -.90, 2.28], [3.38, -1.16, 1.86], [2.60, -1.24, 1.82]];
    face(cabin, holdFace, IRON);
    strip(cabin, holdFace, .06, .94, .06, .20, TEAL);
    strip(cabin, holdFace, .10, .90, .32, .86, MONO_DARK);
    for (let b = 0; b < 5; b++) {
      const u0 = .14 + b * .15, u1 = u0 + .11;
      strip(cabin, holdFace, u0, u1, .40, .58, b < 4 ? TEAL : BRASS, .009);
      strip(cabin, holdFace, u0, u1, .64, .80, b < 3 ? TEAL : RUST_DARK, .009);
    }
    placards.push({ text: 'HOLD', at: scalePt([3.02, -.97, 2.18]), ink: hex(TEAL_HI), bevel: hex(SOOT) });

    scaleModel(cabin);

    // Heavy bevelled rectangular industrial haulage/crane HUD glass.
    const zG = 1.68, botG = .08, topG = .81, leanG = .14, hwG = .44;
    const gPt = (x: number, y: number): Vec => [x, y, zG - (y - botG) * leanG];
    const combiner: Vec[] = [
      gPt(-.40, botG), gPt(.40, botG), gPt(hwG, botG + .06), gPt(hwG, topG - .07),
      gPt(.38, topG), gPt(-.39, topG - .015), gPt(-hwG, topG - .08), gPt(-hwG, botG + .06),
    ];
    const { ufp, projector } = buildCombinerAndUfp(cabin, combiner, zG, botG, leanG, -.38, -.51, .24, ORANGE, IRON, CRATE_METAL);

    const planes: Plane[] = [
      instrumentHood(cabin, -1, 1.60, -.03, TRANSPORT_INSTRUMENTS[0], CRATE_METAL, 3.5, 9),
      ufp,
      instrumentHood(cabin, 1, 1.60, -.03, TRANSPORT_INSTRUMENTS[2], HAZARD_METAL, 3, 9, true),
      instrumentHood(cabin, 1, 1.60, -.03, TRANSPORT_INSTRUMENTS[3], MONO_METAL, 3, 9),
    ];
    const metals = [CRATE_METAL, MONO_METAL, HAZARD_METAL, MONO_METAL];
    TRANSPORT_INSTRUMENTS.forEach((ins, i) => instrumentWindow(cabin, planes[i], ins, FIRST_INSTRUMENT + i, metals[i], ins.kind === 'strip' ? 1 : 2));

    const jPlate = browPlate(cabin, -1, 1.60, -.03, -.82, .16, CRATE_METAL);
    const jewels: (Jewel & { inkColor: number; bevel: number })[] = [
      jewelLamp(cabin, jPlate, { label: 'PWR', ink: 5, sig: S_PWR }, -96, -86, 40.5, CRATE_METAL),
      jewelLamp(cabin, jPlate, { label: 'ENG', ink: 6, sig: S_ENG }, -76, -66, 42.0, CRATE_METAL),
      jewelLamp(cabin, jPlate, { label: 'JAM', ink: 7, sig: S_JAM }, -56, -46, 43.5, CRATE_METAL),
    ].map(j => ({ ...j, inkColor: hex(PATCH), bevel: hex(SOOT) }));
    for (const j of jewels) lampSpots.push(j.at);

    return {
      cabin,
      bow: buildTransportBow(),
      bowNear: 1.35,
      controls: buildControls([1.19, -.70, .92], [-1.22, -.70, .92], salvageHardware),
      combiner,
      projector,
      instruments: TRANSPORT_INSTRUMENTS,
      placards,
      jewels,
      screenLights: [scalePt([-1.64, -.95, 2.20]), scalePt([1.64, -.99, 2.18]), scalePt([0, -1.23, 1.98])],
      lampLights: lampSpots,
      statusLamps: [
        [hex(0x162024), hex(0x64eaec)], [hex(0x24180e), hex(0xffb444)],
        [hex(0x281010), hex(0xf05242)], [hex(0x12221e), hex(0x7af090)],
      ],
      radar: { diameter: RADAR_D, ground: hex(MONO_DARK), grid: hex(0x3c7e68), mark: hex(ORANGE), glass: hex(0x08130e) },
      displayOff: hex(SOOT),
      light: { shade: shadeTable(salvageShade), spill: hex(0x7c5428), sunRim: hex(0xffe6ba) },
    };
  },
};

function salvageShade(c: number, f: number): number {
  if (f === 1) return (c | 0xff000000) >>> 0;
  let r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255;
  if (f < 1) {
    r = Math.round(r * (f ** .82));
    g = Math.round(g * f);
    b = Math.round(b * (f ** 1.28));
    const s = .14 * (1 - f);
    r += (44 - r) * s;
    g += (28 - g) * s;
    b += (18 - b) * s;
  } else {
    const s = Math.min(1, (f - 1) * .82);
    r += (255 - r) * s;
    g += (238 - g) * s;
    b += (208 - b) * s;
  }
  r = Math.min(255, Math.max(0, Math.round(r)));
  g = Math.min(255, Math.max(0, Math.round(g)));
  b = Math.min(255, Math.max(0, Math.round(b)));
  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
}
