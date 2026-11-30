import { hex } from '../../render/color';
import type { Vec } from '../../render/mesh';
import type { Style } from '../../ui/cockpit/kit';
import { S_ENG, S_JAM, S_PWR } from '../../ui/cockpit/sig';
import {
  at, block, bowTransform, buildControls, combinerFrame, consoleShell, face, FIRST_INSTRUMENT, instrumentWindow,
  jewelLamp, join, lamp, onQuad, pane, PIC_H, PIC_W, placardPlate, plane, RADAR_D, radarDish, rect, rib, ribPath,
  screenHousing, shadeTable, slab, solid, strip, stud, vent,
  type CockpitDesign, type CockpitGeometry, type HousingMetal, type Instrument, type InstrumentMetal, type Model,
  type Placard, type Plane,
} from './kit';

/*
 * The Morvak seats (race 6): salvaged spacecraft metalwork, scorched iron and burnt-orange hull plate, oxidised
 * teal-green salvage panels, copper and brass fittings, bolted weld patches and caution stripes.
 *
 * The dash, the two screens, the radar, the combiner and the instruments stand where the Helios fighter's do
 * (cockpits/helios.ts), so every picture lands pixel for pixel at rest; only their metal is Morvak. What makes each
 * seat its own is the canopy round it: a raked frame whose two bow struts rise from the dash's outer corners up and in
 * to meet overhead ahead of the pilot (the Morvak's salvaged frame a little crooked: the port strut heavier and welded),
 * the glass wrapping back over the head to a hoop behind it.
 */

const SOOT = 0x16100c, IRON = 0x2a201b, GUNMETAL = 0x3b323a;
const RUST_DARK = 0x543020, RUST = 0x6e4228, OXIDE = 0x983f37;
const COPPER = 0xc86832, ORANGE = 0xe0743a, BRASS = 0xd89c44;
const STEEL = 0xa89682, PATCH = 0xc8bfa6;
const TEAL_DARK = 0x20524b, TEAL_MID = 0x2e7e72, TEAL = 0x42bdac, TEAL_HI = 0x88decb;
const HAZ_YEL = 0xe4b034, HAZ_BLK = 0x1c1612;
const CRT_DARK = 0x120a04, MONO_DARK = 0x061008, CANOPY_TINT = 0x4f9c8e;

const MORVAK_STYLE: Style = {
  ramp: [0x281c12, 0x46301e, 0x664628, 0x886640],
  trim: ORANGE, glow: 0xffb040, screen: CRT_DARK, motif: 'patch', head: 'hood',
};

type SalvageMetal = HousingMetal & InstrumentMetal;
/** The port screen's crate: iron and rust with copper fittings. */
const CRATE_METAL: SalvageMetal = {
  panel: RUST, iron: IRON, bronze: RUST_DARK, gold: COPPER, gilt: BRASS, ivory: STEEL, bevel: PATCH, seam: SOOT, dark: CRT_DARK,
};
/** The starboard screen's salvaged monitor: oxidised teal with orange trim. */
const MONO_METAL: SalvageMetal = {
  panel: TEAL_MID, iron: GUNMETAL, bronze: TEAL_DARK, gold: ORANGE, gilt: TEAL_HI, ivory: TEAL_HI, bevel: PATCH, seam: SOOT, dark: MONO_DARK,
};
/** Caution-striped hardware. */
const HAZARD_METAL: SalvageMetal = {
  panel: RUST_DARK, iron: HAZ_BLK, bronze: IRON, gold: HAZ_YEL, gilt: BRASS, ivory: PATCH, bevel: HAZ_YEL, seam: SOOT, dark: CRT_DARK,
};

/** The stick's and throttle's hardware in salvage metal (the gloves and sleeves are left as they are). */
function salvageHardware(c: number): number {
  if (c === 0xf2c14e) return ORANGE;
  if (c === 0xd3a04d) return COPPER;
  if (c === 0x725035) return RUST_DARK;
  if (c === 0x2e2531) return GUNMETAL;
  return c;
}

/** Yellow and black caution stripes across a four-cornered plate. */
function hazardStrip(mesh: Model, q: readonly Vec[], bands = 6, lift = .007): void {
  strip(mesh, q, 0, 1, 0, 1, HAZ_BLK, lift * .7);
  for (let i = 0; i < bands; i++) {
    const u0 = i / bands, u1 = u0 + .5 / bands;
    strip(mesh, q, u0, u1, .08, .92, HAZ_YEL, lift);
  }
}

/** A pale salvage patch welded over a plate, a copper rivet at each corner. */
function weldPatch(mesh: Model, q: readonly Vec[], u0: number, u1: number, v0: number, v1: number, color = PATCH): void {
  strip(mesh, q, u0, u1, v0, v1, color, .008);
  for (const [u, v] of [[u0 + .03, v0 + .08], [u1 - .03, v0 + .08], [u0 + .03, v1 - .08], [u1 - .03, v1 - .08]])
    stud(mesh, q, u, v, .014, COPPER);
}

// ---- the furniture (built 1/.53 the size, then scaled into the cabin; as the Helios fighter's) ----------------------

const SCALE = .53;
const cabinScale = (p: Vec): Vec => [p[0] * SCALE, p[1] * SCALE, p[2] * SCALE];
const SCREEN_LIGHTS: readonly Vec[] = [[-1.61, -.71, 2.27], [1.61, -.71, 2.27], [0, -1.02, 2.31]];
const LAMPS: readonly Vec[] = [[-.46, -1.07, 1.89], [-.27, -1.07, 1.89], [.26, -1.07, 1.89], [.45, -1.07, 1.89]];
const LAMP_OFF = [0x1a282c, 0x2a1c10, 0x2c1212, 0x142622];
const radarPlate: Vec = [-.10, -1.61, 1.99];

/** Across a screen housing's face, down its slope, then into the housing. */
const lecternPoint = (side: number, u: number, v: number, d: number): Vec =>
  [side * (1.53 + u + v * .10), -1.045 - v * .64 + u * .083, 2.40 - v * .31 + u * .13 + d];

const metalOf = (side: number): SalvageMetal => side < 0 ? CRATE_METAL : MONO_METAL;

/** A salvage strut: iron, its pilot-facing edge striped. */
const bar = (m: Model, a: Vec, b: Vec, w: number, d: number, c: number, stripe = COPPER): void =>
  rib(m, a, b, w, d, c, stripe, [STEEL, RUST_DARK, SOOT], RUST_DARK);

/** The two screens: a rust-and-iron crate to port, an oxidised teal monitor to starboard, their placards on top. */
function screens(mesh: Model, placards: Placard[], labels: readonly [string, string]): void {
  for (const side of [-1, 1]) {
    const p = (u: number, v: number, d: number): Vec => lecternPoint(side, u, v, d), m = metalOf(side);
    screenHousing(mesh, p, side > 0 ? 1 : 0, [.86, .58], m, () => {
      const plate = (d: number): Vec[] => [p(.16, -.78, d), p(.50, -.78, d), p(.50, -.59, d), p(.16, -.59, d)];
      placardPlate(mesh, plate(-.215), plate(-.17), side < 0 ? COPPER : TEAL_MID, side < 0 ? RUST_DARK : TEAL_DARK);
    });
    placards.push({ text: labels[side < 0 ? 0 : 1], at: cabinScale(lecternPoint(side, .33, -.685, -.215)),
      ink: hex(SOOT), bevel: hex(side < 0 ? BRASS : TEAL_HI) });
  }
}

/** Dash options per seat. */
interface DashLook {
  /** The lip's strut width (heavier in the freighter). */
  lip: number;
  /** The port shelves' plate colours, outboard to inboard. */
  shelf: readonly [number, number, number];
  /** Caution stripes along the drop under the nose. */
  hazardNose: boolean;
  /** How far the consoles' cheeks drop. */
  drop: number;
}

/** The glare shield's lip, its shelves folding toward the pilot, the middle dropping away under the nose. */
function dash(mesh: Model, look: DashLook): void {
  const lip: Vec[] = [[-4.5, -.60, 2.65], [-2.60, -.69, 2.87], [-.94, -.93, 2.99], [-.51, -1.14, 3.12],
    [.51, -1.14, 3.12], [.94, -.93, 2.99], [2.60, -.69, 2.87], [4.5, -.60, 2.65]];
  for (let i = 1; i < lip.length; i++) {
    const a = lip[i - 1], b = lip[i];
    const down = ([x, y, z]: Vec): Vec => [x, y - .42, z - .48];
    const floor = ([x, y, z]: Vec): Vec => [x, y - 2.0, z - .86];
    const cap = mesh.length, mid = i === 4, port = i < 4;
    bar(mesh, a, b, look.lip, .080, mid ? IRON : port ? RUST_DARK : TEAL_DARK, mid ? ORANGE : port ? COPPER : ORANGE);
    // (Plates outboard to inboard: the port side's per seat, the starboard's oxidised teal salvage.)
    const k = i === 1 || i === 7 ? 0 : i === 2 || i === 6 ? 1 : 2;
    face(mesh, [a, b, down(b), down(a)], mid ? RUST_DARK : port ? look.shelf[k] : [TEAL_MID, TEAL_DARK, GUNMETAL][k]);
    const q = [a, b, down(b), down(a)];
    if (!mid) {
      // Plate seams across with a pale bevel beside each, a trim line along, rivets by the lip.
      const long = Math.hypot(b[0] - a[0], b[2] - a[2]) > 1;
      for (const u of long ? [.34, .67] : [.5]) { strip(mesh, q, u - .008, u + .008, .1, 1, SOOT); strip(mesh, q, u + .008, u + .022, .1, 1, PATCH); }
      strip(mesh, q, 0, 1, .56, .6, port ? COPPER : ORANGE);
      const [a0, a1, b1, b0] = mesh[cap].points, front = [a0, b0, b1, a1];
      const span = 160.9 * Math.hypot(b0[0] / b0[2] - a0[0] / a0[2], b0[1] / b0[2] - a0[1] / a0[2]);
      const count = Math.max(1, Math.round(span / 12));
      for (let k = 0; k < count; k++) stud(mesh, front, (k + .5) / count, .78, .016, BRASS);
      if (i === 2) weldPatch(mesh, q, .08, .30, .18, .52);
      if (i === 6) weldPatch(mesh, q, .70, .90, .14, .50, TEAL_HI);
    } else if (look.hazardNose) hazardStrip(mesh, [at(a, down(a), .15), at(b, down(b), .15), at(b, down(b), .6), at(a, down(a), .6)], 7);
    face(mesh, [down(a), down(b), floor(b), floor(a)], mid ? IRON : port ? RUST_DARK : TEAL_DARK);
    if (i === 2 || i === 6) bar(mesh, at(down(a), floor(a), .11), at(down(b), floor(b), .11), .018, .014, COPPER, 0);
  }
  for (const side of [-1, 1]) {
    const top: Vec[] = [[side * 2.40, -.93, 2.17], [side * 4.70, -.71, 2.53], [side * 4.25, -1.21, 1.34], [side * 2.37, -1.26, 1.40]];
    // The inboard cheek rakes toward the seat so its controls sit below the glove.
    const bottom = top.map(([x, y, z], i): Vec => [x - (i === 0 || i === 3 ? side * .58 : 0), y - look.drop, z]);
    consoleShell(mesh, top, bottom, side < 0 ? RUST_DARK : TEAL_DARK, [SOOT, side < 0 ? RUST : TEAL_MID, RUST_DARK, IRON]);
    strip(mesh, top, .04, .96, .06, .14, side < 0 ? COPPER : ORANGE);
    const cheek = [top[0], top[3], bottom[3], bottom[0]];
    strip(mesh, cheek, .03, .39, .40, .77, SOOT);
    strip(mesh, cheek, .04, .38, .41, .75, PATCH, .009);
    strip(mesh, cheek, .055, .38, .43, .75, side < 0 ? RUST : TEAL_MID, .012);
    vent(mesh, cheek, .08, .20, .47, 4, .039, .022, SOOT, .016);
    for (let i = 0; i < 4; i++) {
      const [x, y, z] = onQuad(cheek, .075 + i * .058, .68, .044);
      block(mesh, x, y, z, .020, .021, .014, IRON, COPPER);
      block(mesh, x, y + .018, z - .015, .013, .012, .009, i % 2 ? BRASS : TEAL_HI);
    }
    for (let i = 0; i < 2; i++) {
      const [x, y, z] = onQuad(cheek, .10 + i * .065, .627, .042);
      block(mesh, x, y, z, .021, .018, .014, IRON, COPPER, i === 0 ? 0xffa050 : 0x7af0b0);
    }
    if (side < 0) {
      // A narrow sloped ledge beside the throttle quadrant, caution-striped.
      const ledge = [onQuad(cheek, .065, .30, .005), onQuad(cheek, .26, .30, .005), onQuad(cheek, .26, .38, .058), onQuad(cheek, .065, .38, .058)];
      face(mesh, ledge, IRON);
      hazardStrip(mesh, ledge, 5, .004);
    } else weldPatch(mesh, cheek, .06, .30, .12, .34, TEAL_HI);
  }
}

/** The radar: a round scope in a riveted copper ring (the Helios dish's place), four status lamps over it. */
function radar(mesh: Model): void {
  const dish = (r: number, d: number): Vec[] => Array.from({ length: 16 }, (_, i) => {
    const a = i * Math.PI / 8, x = r * Math.cos(a), y = r * Math.sin(a);
    return [x, -1.36 + y * .92, 2.16 + y * .40 + d];
  });
  const ring = dish(.36, -.06), rim = dish(.42, .04), inside = dish(.30, -.06);
  const display: Vec[] = [[-.306, -1.078, 2.242], [.306, -1.078, 2.242], [.306, -1.642, 1.998], [-.306, -1.642, 1.998]];
  radarDish(mesh, rim, ring, inside, display, [IRON, COPPER, RUST_DARK, ORANGE], [COPPER, GUNMETAL, BRASS, IRON]);
  // Rivets round the ring.
  for (let i = 0; i < 16; i += 2) {
    const p = at(rim[i], ring[i], .5);
    block(mesh, p[0], p[1], p[2] - .012, .016, .016, .01, BRASS, COPPER);
  }
  block(mesh, radarPlate[0], radarPlate[1], radarPlate[2] + .014, .091, .045, .014, IRON, COPPER);
  for (let i = 0; i < LAMPS.length; i++) {
    const [x, y, z] = LAMPS[i];
    block(mesh, x, y, z, .063, .041, .033, GUNMETAL, COPPER);
    lamp(mesh, [x, y, z - .038], [.032, .018, .009], LAMP_OFF[i], RUST_DARK, i + 1);
  }
}

// ---- the combiner and the up-front panel (final units; where the Helios fighter's stand) ----------------------------

const COMBINER = { z: 1.64, lean: .17, hw: .40, bot: .10, spring: .66, apex: .97 };
const onGlass = (x: number, y: number, d = 0): Vec => [x, y, COMBINER.z + (y - COMBINER.bot) * COMBINER.lean + d];
/**
 * The combiner's glass: a salvaged pane cut down to fit, its top corners clipped off unevenly (wider to starboard), as
 * the Morvak's crooked glazing is. Convex, round from its lower left.
 */
const COMBINER_GLASS: readonly Vec[] = (() => {
  const { hw, bot, spring, apex } = COMBINER;
  return [onGlass(-hw, bot), onGlass(hw, bot), onGlass(hw, spring + .04), onGlass(hw * .42, apex),
    onGlass(-hw * .30, apex), onGlass(-hw, spring - .02)];
})();
const UFP = { y0: -.395, y1: -.66, z: 1.52, lean: .22, hw: .262, depth: .2 };
const PROJECTOR: Vec = [0, -.41, 1.517];

function combiner(mesh: Model): void {
  const { y0, y1, z, lean, hw, depth } = UFP, zb = z - (y0 - y1) * lean;
  const front: Vec[] = [[-hw, y0, z], [hw, y0, z], [hw, y1, zb], [-hw, y1, zb]];
  const back = front.map(([x, y, w]): Vec => [x, y, w + depth]);
  const from = mesh.length;
  face(mesh, front, GUNMETAL);
  join(mesh, front, back, [COPPER, RUST_DARK, IRON, RUST_DARK]);
  solid(mesh, from, [0, (y0 + y1) / 2, z + depth / 2]);
  // An orange cap with the projector's lens in it, a dark band for the beat strip under the cap.
  block(mesh, 0, y0 + .006, z + .1, hw + .008, .008, .108, ORANGE, BRASS);
  block(mesh, 0, y0 + .018, z + .1, .092, .008, .054, IRON, COPPER, 0x8a5a30);
  face(mesh, [[-.07, y0 - .007, z - .002], [.07, y0 - .007, z - .002], [.07, y0 - .024, z - .006], [-.07, y0 - .024, z - .006]], SOOT);
  for (const side of [-1, 1])
    bar(mesh, [side * .196, y0 + .01, z + .07], [side * COMBINER.hw, COMBINER.bot, COMBINER.z], 1.25 * COMBINER.z / 160.9, .018, COPPER, 0);
  combinerFrame(mesh, COMBINER_GLASS, (sx, sy) => {
    const d = (COMBINER.z - COMBINER.bot * COMBINER.lean) / (1 - sy * COMBINER.lean);
    return onGlass(sx * d, sy * d);
  }, COPPER, RUST_DARK);
}

// ---- the instruments ------------------------------------------------------------------------------------------------

function housingPlane(side: number, d: number): Plane {
  const q = (u: number, v: number): Vec => cabinScale(lecternPoint(side, u, v, d));
  return plane(q(0, 0), q(1, 0), q(0, 1));
}

/** A hood over a screen housing's outboard half, the instrument's window in it. */
function hood(mesh: Model, side: number, ins: Instrument, m: SalvageMetal, hazard = false, pad = 3, foot = 10): Plane {
  const P = housingPlane(side, -.06), B = housingPlane(side, .30);
  const x0 = ins.x - ins.w / 2 - 3 - pad, x1 = ins.x + ins.w / 2 + 3 + pad, y0 = ins.y - ins.h / 2 - 3 - pad, y1 = ins.y + ins.h / 2 + 3 + foot;
  const front = rect(P, x0, y0, x1, y1, 0);
  slab(mesh, front, rect(B, x0, y0, x1, y1, 0), m.panel, m, !hazard);
  if (hazard) hazardStrip(mesh, [front[3], front[2], at(front[2], front[1], .16), at(front[3], front[0], .16)], 6, .004);
  return P;
}

/** A raised plate along a housing's top lip (the speed strip or the jewel lamps). */
function lipPlate(mesh: Model, side: number, u0: number, u1: number): Plane {
  const q = (u: number, v: number, d: number): Vec => cabinScale(lecternPoint(side, u, v, d));
  const front = [q(u0, -.86, -.215), q(u1, -.86, -.215), q(u1, -.62, -.215), q(u0, -.62, -.215)];
  const back = [q(u0, -.86, -.15), q(u1, -.86, -.15), q(u1, -.62, -.15), q(u0, -.62, -.15)];
  slab(mesh, front, back, side < 0 ? RUST_DARK : TEAL_DARK, metalOf(side), false);
  return plane(front[0], front[1], front[2]);
}

const ufpPlane = (): Plane => plane([-1, UFP.y0, UFP.z], [1, UFP.y0, UFP.z], [1, UFP.y1, UFP.z - (UFP.y0 - UFP.y1) * UFP.lean]);

/** The Helios layout: ARM to port, NAV to starboard, the speed strip on the starboard lip, the jewels on the port's. */
const INSTRUMENTS: readonly Instrument[] = [
  { kind: 'ann', w: 50, h: 15, x: 0, y: 56.5 },
  { kind: 'arm', w: 40, h: 15, ground: 0x18100a, x: -132, y: 16 },
  { kind: 'nav', w: 30, h: 30, x: 131, y: 9 },
  { kind: 'strip', w: 52, h: 5, x: 77, y: 37.5 },
];
/** Mirrored (the shuttle's): NAV to port, ARM to starboard, the strip on the port lip, the jewels on the starboard's. */
const INSTRUMENTS_MIRRORED: readonly Instrument[] = [
  { kind: 'ann', w: 50, h: 15, x: 0, y: 56.5 },
  { kind: 'nav', w: 30, h: 30, x: -131, y: 9 },
  { kind: 'arm', w: 40, h: 15, ground: 0x18100a, x: 132, y: 16 },
  { kind: 'strip', w: 52, h: 5, x: -77, y: 37.5 },
];

function instruments(mesh: Model, list: readonly Instrument[], mirrored: boolean) {
  const s = mirrored ? -1 : 1;
  const planes: Plane[] = [ufpPlane(), hood(mesh, -s, list[1], mirrored ? CRATE_METAL : HAZARD_METAL, !mirrored),
    hood(mesh, s, list[2], mirrored ? HAZARD_METAL : MONO_METAL, mirrored), lipPlate(mesh, s, -.80, .12)];
  const metals = [CRATE_METAL, metalOf(-s), metalOf(s), metalOf(s)];
  list.forEach((ins, i) => instrumentWindow(mesh, planes[i], ins, FIRST_INSTRUMENT + i, metals[i], ins.kind === 'strip' ? 1 : 2));
  const plate = lipPlate(mesh, -s, -.80, .12), m = metalOf(-s);
  const lamps: [string, number, number][] = [['PWR', 5, S_PWR], ['ENG', 6, S_ENG], ['JAM', 7, S_JAM]];
  return lamps.map(([label, ink, sig], i) => {
    const x0 = mirrored ? 49.5 + i * 19 : -97.5 + i * 19, y = mirrored ? 43 - i * 2 : 39 + i * 2;
    return { ...jewelLamp(mesh, plate, { label, ink, sig }, x0, x0 + 10, y, m), inkColor: hex(PATCH), bevel: hex(SOOT) };
  });
}

// ---- the canopy (final units) ---------------------------------------------------------------------------------------

/** A canopy: the bow struts from the dash's outer corners to the apex, and the hoop behind the head (port side each;
 * the same number of points), starboard given apart so the salvaged frame can sit a little crooked. */
interface Canopy {
  bowL: readonly Vec[]; bowR: readonly Vec[]; hoopL: readonly Vec[]; hoopR: readonly Vec[];
  /** Strut width and depth. */
  w: number; d: number;
}

const mirror = (path: readonly Vec[]): Vec[] => path.map(([x, y, z]): Vec => [-x, y, z]);

function canopy(mesh: Model, c: Canopy): void {
  const { bowL, bowR, hoopL, hoopR, w, d } = c, n = bowL.length;
  // The glass first (drawn as glass whatever the order): ahead between the bow struts, down to under the coaming...
  const chin: Vec = [0, bowL[0][1] - .2, (bowL[0][2] + bowR[0][2]) / 2 + .1];
  pane(mesh, [bowL[0], bowR[0], chin], CANOPY_TINT, .045);
  for (let i = 1; i < n; i++) pane(mesh, [bowL[i - 1], bowR[i - 1], bowR[i], bowL[i]], CANOPY_TINT, i < n - 2 ? .045 : .06);
  // ...and each side, wrapping back to the hoop.
  for (const [bow, hoop] of [[bowL, hoopL], [bowR, hoopR]] as const)
    for (let i = 1; i < n; i++) pane(mesh, [bow[i - 1], bow[i], hoop[i], hoop[i - 1]], CANOPY_TINT, .075);
  // The frame: the bow struts (port iron with copper, starboard gunmetal with orange), the hoop, the sills, the spine.
  ribPath(mesh, bowL, w, d, IRON, COPPER, [RUST_DARK, GUNMETAL], STEEL);
  ribPath(mesh, bowR, w * .9, d, GUNMETAL, ORANGE, [TEAL_DARK, GUNMETAL], BRASS);
  ribPath(mesh, hoopL, w * 1.1, d, IRON, COPPER, [SOOT, RUST_DARK], COPPER);
  ribPath(mesh, hoopR, w * 1.1, d, GUNMETAL, ORANGE, [SOOT, TEAL_DARK], ORANGE);
  bar(mesh, bowL[0], hoopL[0], w * 1.2, d, RUST_DARK);
  bar(mesh, bowR[0], hoopR[0], w * 1.2, d, TEAL_DARK, ORANGE);
  bar(mesh, bowL[n - 1], hoopL[n - 1], w, d, RUST_DARK, ORANGE);
  // Weld collars where the port strut was spliced.
  for (const k of [1, 2]) {
    const [x, y, z] = bowL[k];
    block(mesh, x, y, z + .02, w * .95, w * .7, d * .9, RUST, COPPER);
  }
}

/** A welded brace across a side pane (Morvak glazing: braces welded across). */
function brace(mesh: Model, a: Vec, b: Vec, w: number): void {
  bar(mesh, a, b, w, w, RUST, PATCH);
  for (const t of [.08, .92]) { const [x, y, z] = at(a, b, t); block(mesh, x, y, z, w * 1.4, w * 1.4, w * 1.2, IRON, COPPER); }
}

/** A seat's geometry round the shared furniture; `extra` adds its own furniture (pre-scale units). */
function seat(o: {
  canopy: (mesh: Model) => void; dash: DashLook; labels: readonly [string, string]; mirrored: boolean;
  extra?: (mesh: Model) => void; bow: Model; bowNear: number;
}): CockpitGeometry {
  const cabin: Model = [], placards: Placard[] = [];
  o.canopy(cabin);
  const from = cabin.length;
  dash(cabin, o.dash);
  screens(cabin, placards, o.labels);
  radar(cabin);
  o.extra?.(cabin);
  for (const f of cabin.slice(from)) { f.points = f.points.map(cabinScale); f.center = cabinScale(f.center); }
  combiner(cabin);
  const list = o.mirrored ? INSTRUMENTS_MIRRORED : INSTRUMENTS;
  const jewels = instruments(cabin, list, o.mirrored);
  placards.push({ text: 'RDR', at: cabinScale(radarPlate), ink: hex(ORANGE), bevel: hex(SOOT) });
  return {
    cabin,
    bow: o.bow,
    bowNear: o.bowNear,
    controls: buildControls([1.17, -.70, .92], [-1.2, -.70, .92], salvageHardware),
    combiner: COMBINER_GLASS,
    projector: PROJECTOR,
    instruments: list,
    placards,
    jewels,
    screenLights: SCREEN_LIGHTS.map(cabinScale),
    lampLights: LAMPS.map(cabinScale),
    statusLamps: [
      [hex(LAMP_OFF[0]), hex(0x64eaec)], [hex(LAMP_OFF[1]), hex(0xffb444)],
      [hex(LAMP_OFF[2]), hex(0xf05242)], [hex(LAMP_OFF[3]), hex(0x7af090)],
    ],
    radar: { diameter: RADAR_D, ground: hex(MONO_DARK), grid: hex(0x3c7e68), mark: hex(ORANGE), glass: hex(0x08130e) },
    displayOff: hex(SOOT),
    light: { shade: shadeTable(salvageShade), spill: hex(0xffb070), sunRim: hex(0xffe6ba) },
  };
}

const TIP = Math.atan((0.5 - 0.34) * 2 * Math.tan(40 * Math.PI / 180));

// ---- the bows (the hull's frame round the helm's eye: x to starboard, y along the nose, z up; hull texels) ----------

/**
 * A Morvak hull reaches forward from her cockpit in two salvage claws, the port one the longer (her voxel hull:
 * public/models/morvak_*.json), with a low tow-scoop nose between them under the glare shield. Each is lofted through
 * chamfered sections, so a high sun lays a lit top, a lit chamfer and a shaded flank on it; its plates run in bands
 * with a dark seam between, the claws' tips oxidised teal with a running light.
 */
interface Arm {
  /** Its middle across (root, tip; the tip swings in along a curve), its stations, its half widths, top and bottom. */
  x: readonly [number, number]; y: readonly [number, number]; w: readonly [number, number];
  top: readonly [number, number]; bottom: readonly [number, number];
  /** The plates' colours on top, root to tip (teal plates take teal flanks). */
  plates: readonly number[];
  /** The tip's face, and a running light on it (0: none). */
  cap: number; light: number;
}

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

function arm(mesh: Model, cab: (x: number, y: number, z: number) => Vec, a: Arm): void {
  const ring = (k: number): Vec[] => {
    const cx = lerp(a.x[0], a.x[1], k * k), w = lerp(a.w[0], a.w[1], k), t = lerp(a.top[0], a.top[1], k);
    const b = lerp(a.bottom[0], a.bottom[1], k), y = lerp(a.y[0], a.y[1], k), c = Math.min(w * .42, (t - b) * .42);
    return ([[cx - w, b], [cx + w, b], [cx + w, t - c], [cx + w - c * 1.3, t], [cx - w + c * 1.3, t], [cx - w, t - c]] as const)
      .map(([x, z]) => cab(x, y, z));
  };
  const n = a.plates.length, seam = Math.min(.04, .09 / (a.y[1] - a.y[0]));
  for (let i = 0; i < n; i++) {
    const k0 = i / n, k1 = (i + 1) / n, top = a.plates[i], teal = top === TEAL || top === TEAL_MID || top === TEAL_HI;
    // Bottom, starboard flank, its chamfer, the top, the port chamfer, the port flank.
    join(mesh, ring(k0), ring(k1 - (i < n - 1 ? seam : 0)), [SOOT, teal ? TEAL_DARK : IRON, teal ? TEAL_MID : RUST, top, teal ? TEAL_MID : RUST, teal ? TEAL_DARK : IRON]);
    if (i < n - 1) join(mesh, ring(k1 - seam), ring(k1), [SOOT, SOOT, HAZ_BLK, SOOT, HAZ_BLK, SOOT]);
  }
  const tip = ring(1);
  face(mesh, tip, a.cap);
  if (a.light) {
    const c = at(tip[3], tip[4], .5), d = at(tip[0], tip[1], .5), m = at(c, d, .35), e = .09;
    face(mesh, [[m[0] - e, m[1] + e, m[2] + .02], [m[0] + e, m[1] + e, m[2] + .02], [m[0] + e, m[1] - e, m[2] + .02], [m[0] - e, m[1] - e, m[2] + .02]], a.light);
  }
}

const cab = bowTransform(TIP);
const bowOf = (arms: readonly Arm[]): Model => { const mesh: Model = []; for (const a of arms) arm(mesh, cab, a); return mesh; };
const GLOW = 0xffc56f;

/** The fighter: a long port claw, a short starboard one, a narrow scoop. */
function buildFighterBow(): Model {
  return bowOf([
    { x: [0, 0], y: [.7, 3.1], w: [1.2, .62], top: [-.66, -.84], bottom: [-1.7, -1.35], plates: [OXIDE, ORANGE, OXIDE, ORANGE], cap: COPPER, light: 0 },
    { x: [-3.3, -2.55], y: [.9, 5.4], w: [.8, .34], top: [-1.0, -1.24], bottom: [-1.9, -1.55], plates: [OXIDE, ORANGE, OXIDE, ORANGE, RUST, TEAL], cap: TEAL_DARK, light: GLOW },
    { x: [3.15, 2.6], y: [.9, 3.7], w: [.75, .4], top: [-1.0, -1.18], bottom: [-1.9, -1.6], plates: [ORANGE, OXIDE, ORANGE, TEAL], cap: TEAL_DARK, light: GLOW },
  ]);
}

/** The shuttle: a short broad port claw, a long starboard boom, a wider scoop. */
function buildShuttleBow(): Model {
  return bowOf([
    { x: [0, 0], y: [.7, 3.3], w: [1.5, .85], top: [-.66, -.86], bottom: [-1.7, -1.4], plates: [ORANGE, OXIDE, ORANGE, RUST], cap: TEAL_MID, light: 0 },
    { x: [-3.7, -3.0], y: [.9, 4.5], w: [.95, .5], top: [-1.0, -1.2], bottom: [-1.85, -1.55], plates: [OXIDE, ORANGE, OXIDE, RUST, TEAL], cap: TEAL_DARK, light: GLOW },
    { x: [3.7, 2.9], y: [.9, 5.6], w: [.85, .4], top: [-1.0, -1.24], bottom: [-1.85, -1.5], plates: [RUST, OXIDE, ORANGE, OXIDE, ORANGE, TEAL], cap: TEAL_DARK, light: GLOW },
  ]);
}

/** The transport: a heavy port grapple boom, a snub starboard bumper, a broad winch deck. */
function buildTransportBow(): Model {
  return bowOf([
    { x: [0, 0], y: [.8, 3.7], w: [1.75, 1.1], top: [-.72, -.92], bottom: [-1.9, -1.55], plates: [RUST, ORANGE, OXIDE, ORANGE, HAZ_YEL], cap: IRON, light: 0 },
    { x: [-4.3, -3.4], y: [1.0, 7.5], w: [1.1, .5], top: [-1.1, -1.38], bottom: [-2.05, -1.7], plates: [OXIDE, ORANGE, OXIDE, ORANGE, RUST, HAZ_YEL, TEAL], cap: TEAL_DARK, light: GLOW },
    { x: [4.1, 3.6], y: [1.0, 4.6], w: [1.1, .75], top: [-1.1, -1.26], bottom: [-2.0, -1.7], plates: [RUST, OXIDE, ORANGE, OXIDE, TEAL], cap: HAZ_YEL, light: GLOW },
  ]);
}


// ====================================================================================================================
// 1. FIGHTER: a tight bubble. The bow struts leave the dash's outer corners close in and rise steeply to meet just
//    over the pilot's brow; the hoop sits close behind the head.
// ====================================================================================================================

const FIGHTER_CANOPY: Canopy = {
  bowL: [[-3.05, -1.15, 3.30], [-2.55, -.10, 3.22], [-1.85, .95, 3.02], [-1.05, 1.80, 2.70], [-.35, 2.35, 2.30], [0, 2.50, 2.05]],
  bowR: [[3.12, -1.12, 3.34], [2.62, -.14, 3.25], [1.92, .90, 3.05], [1.10, 1.76, 2.72], [.36, 2.33, 2.31], [0, 2.50, 2.05]],
  hoopL: [[-3.30, -1.05, 1.35], [-3.15, -.05, 1.32], [-2.75, 1.00, 1.28], [-2.00, 1.90, 1.24], [-1.05, 2.45, 1.20], [0, 2.62, 1.18]],
  hoopR: mirror([[-3.30, -1.05, 1.35], [-3.15, -.05, 1.32], [-2.75, 1.00, 1.28], [-2.00, 1.90, 1.24], [-1.05, 2.45, 1.20], [0, 2.62, 1.18]]),
  w: .085, d: .08,
};

export const morvakFighter: CockpitDesign = {
  style: MORVAK_STYLE,
  pictureSize: [PIC_W, PIC_H],
  bowCut: [-6.0, 4.4, -3.5, 6.0, 11.5, 3.5],
  build: () => seat({
    canopy: m => canopy(m, FIGHTER_CANOPY),
    dash: { lip: .047, shelf: [RUST, RUST_DARK, IRON], hazardNose: false, drop: .90 },
    labels: ['SHP', 'TGT'], mirrored: false, bow: buildFighterBow(), bowNear: 1.8,
  }),
};

// ====================================================================================================================
// 2. SHUTTLE: roomier. The bow struts stand wider and higher, a diagonal post in each side pane splits the wrap into
//    a multi-pane windscreen (each rising inward to the bow strut), the hoop far back over a wider cabin; a side
//    station (comms rack) stands on the starboard shelf.
// ====================================================================================================================

const SHUTTLE_HOOP: Vec[] = [[-4.6, -1.0, 1.1], [-4.4, .3, 1.05], [-3.8, 1.5, 1.0], [-2.8, 2.4, .95], [-1.5, 2.9, .9], [0, 3.05, .88]];
const SHUTTLE_CANOPY: Canopy = {
  bowL: [[-3.75, -1.10, 3.55], [-3.25, .05, 3.50], [-2.45, 1.15, 3.30], [-1.45, 2.05, 2.95], [-.55, 2.60, 2.55], [0, 2.75, 2.30]],
  bowR: [[3.82, -1.08, 3.58], [3.30, .02, 3.52], [2.50, 1.12, 3.32], [1.50, 2.02, 2.97], [.57, 2.58, 2.56], [0, 2.75, 2.30]],
  hoopL: SHUTTLE_HOOP, hoopR: mirror(SHUTTLE_HOOP),
  w: .09, d: .085,
};

function shuttleCanopy(mesh: Model): void {
  const c = SHUTTLE_CANOPY;
  canopy(mesh, c);
  // The side panes' posts: from the sill well outboard, rising inward to the bow strut's shoulder.
  for (const [bow, s] of [[c.bowL, -1], [c.bowR, 1]] as const) {
    const foot: Vec = [s * 4.45, -1.04, 2.25], head = bow[3];
    bar(mesh, foot, head, .075, .075, s < 0 ? IRON : GUNMETAL, s < 0 ? COPPER : ORANGE);
    block(mesh, ...at(foot, head, .5), .07, .07, .06, s < 0 ? RUST : TEAL_DARK, COPPER);
  }
  // A brace welded across the port side's lower pane.
  brace(mesh, [-4.1, -.55, 2.85], [-3.55, .55, 2.05], .04);
}

/** The side station on the starboard shelf: a bevelled comms rack, its face turned to the pilot (pre-scale units). */
function sideStation(mesh: Model): void {
  const front: Vec[] = [[3.05, -.12, 2.58], [4.05, -.05, 2.36], [4.05, -1.02, 2.12], [3.05, -1.12, 2.34]];
  const back = front.map(([x, y, z]): Vec => [x + .12, y + .02, z + .42]);
  const from = mesh.length;
  face(mesh, front, GUNMETAL);
  join(mesh, front, back, [TEAL_MID, TEAL_DARK, IRON, RUST_DARK]);
  solid(mesh, from, [3.65, -.76, 2.5]);
  // Its bevel, a dark readout with teal bars, a row of lit keys, a handset in its cradle.
  strip(mesh, front, .03, .97, .04, .12, ORANGE, .006);
  strip(mesh, front, .03, .97, .88, .96, PATCH, .006);
  strip(mesh, front, .08, .62, .20, .48, MONO_DARK, .008);
  for (let k = 0; k < 4; k++) strip(mesh, front, .12 + k * .12, .20 + k * .12, .26 + (k % 2) * .06, .42, k === 3 ? ORANGE : TEAL, .01);
  for (let k = 0; k < 5; k++) {
    const [x, y, z] = onQuad(front, .12 + k * .13, .66, .02);
    block(mesh, x, y, z, .035, .028, .018, IRON, COPPER, 0);
    block(mesh, x, y + .01, z - .02, .022, .014, .008, k % 2 ? 0x7af0b0 : 0xffb050);
  }
  const [hx, hy, hz] = onQuad(front, .82, .34, .05);
  block(mesh, hx, hy, hz, .07, .13, .04, IRON, COPPER);
  block(mesh, hx, hy, hz - .045, .045, .10, .012, RUST, BRASS);
  placardPlate(mesh, [onQuad(front, .66, .52, .012), onQuad(front, .96, .52, .012), onQuad(front, .96, .62, .012), onQuad(front, .66, .62, .012)],
    [onQuad(front, .66, .52, 0), onQuad(front, .96, .52, 0), onQuad(front, .96, .62, 0), onQuad(front, .66, .62, 0)], TEAL_MID, TEAL_DARK);
}

export const morvakShuttle: CockpitDesign = {
  style: MORVAK_STYLE,
  pictureSize: [PIC_W, PIC_H],
  bowCut: [-6.5, 4.4, -4.0, 6.5, 12.5, 4.0],
  build: () => seat({
    canopy: shuttleCanopy,
    dash: { lip: .052, shelf: [RUST_DARK, RUST, IRON], hazardNose: false, drop: .95 },
    labels: ['SYS', 'COM'], mirrored: true, extra: sideStation, bow: buildShuttleBow(), bowNear: 1.8,
  }),
};

// ====================================================================================================================
// 3. TRANSPORT: a heavy freighter cab. Thick girders from wide dash corners, a riveted iron roof sloping down to each
//    side over the pilot (the glass below it wraps back), heavy side posts, caution stripes along the nose's drop.
// ====================================================================================================================

const TRANSPORT_HOOP: Vec[] = [[-4.9, -1.05, 1.3], [-4.7, .2, 1.25], [-4.1, 1.3, 1.2], [-3.1, 2.1, 1.15], [-1.7, 2.55, 1.1], [0, 2.7, 1.05]];
const TRANSPORT_CANOPY: Canopy = {
  bowL: [[-4.0, -1.15, 3.75], [-3.45, .0, 3.70], [-2.6, 1.05, 3.45], [-1.6, 1.85, 3.1], [-.6, 2.3, 2.75], [0, 2.42, 2.55]],
  bowR: [[4.05, -1.12, 3.78], [3.50, -.02, 3.72], [2.64, 1.02, 3.47], [1.62, 1.83, 3.12], [.6, 2.29, 2.76], [0, 2.42, 2.55]],
  hoopL: TRANSPORT_HOOP, hoopR: mirror(TRANSPORT_HOOP),
  w: .13, d: .12,
};

function transportCanopy(mesh: Model): void {
  const c = TRANSPORT_CANOPY;
  canopy(mesh, c);
  // The roof: riveted iron plate over the top of the wrap, from the bow struts' shoulders back to the hoop, so the
  // glass's top edge slopes down to each side.
  for (const [bow, hoop, s] of [[c.bowL, c.hoopL, -1], [c.bowR, c.hoopR, 1]] as const) {
    for (let i = 3; i < bow.length; i++) {
      const q = [bow[i - 1], bow[i], hoop[i], hoop[i - 1]];
      face(mesh, q, i === 3 ? (s < 0 ? RUST : TEAL_DARK) : IRON);
      strip(mesh, q, 0, 1, .02, .09, s < 0 ? COPPER : ORANGE, -.01);
      for (const u of [.2, .5, .8]) stud(mesh, q, u, .16, .03, BRASS);
    }
    weldPatch(mesh, [bow[3], bow[4], hoop[4], hoop[3]], .15, .55, .25, .7, s < 0 ? PATCH : TEAL_HI);
    // A heavy side post in each side pane, caution-striped at its foot, rising inward to the roof's edge.
    const foot: Vec = [s * 4.75, -1.08, 2.45], head = bow[3];
    bar(mesh, foot, head, .12, .12, s < 0 ? IRON : GUNMETAL, s < 0 ? COPPER : ORANGE);
    const [fx, fy, fz] = at(foot, head, .12);
    block(mesh, fx, fy, fz, .14, .14, .13, HAZ_YEL, HAZ_BLK);
  }
}

/** Kick plates and a heavy lever box: the freighter's consoles are a step bigger (pre-scale units). */
function cabGear(mesh: Model): void {
  for (const side of [-1, 1]) {
    const q: Vec[] = [[side * 2.45, -1.95, 2.10], [side * 4.55, -1.70, 2.45], [side * 4.25, -2.25, 1.30], [side * 2.40, -2.40, 1.35]];
    face(mesh, q, side < 0 ? RUST_DARK : TEAL_DARK);
    hazardStrip(mesh, q, 8, .008);
  }
  // The port lever box (cargo winch), a block on the outer shelf with two levers.
  block(mesh, -3.70, -.70, 2.42, .34, .14, .22, RUST_DARK, COPPER);
  for (const k of [-1, 1]) {
    bar(mesh, [-3.70 + k * .14, -.62, 2.40], [-3.66 + k * .14, -.30, 2.32], .025, .025, STEEL, 0);
    block(mesh, -3.66 + k * .14, -.28, 2.32, .045, .045, .045, k < 0 ? HAZ_YEL : ORANGE, IRON);
  }
}

export const morvakTransport: CockpitDesign = {
  style: MORVAK_STYLE,
  pictureSize: [PIC_W, PIC_H],
  bowCut: [-7.5, 7.2, -4.0, 7.5, 16.5, 4.0],
  build: () => seat({
    canopy: transportCanopy,
    dash: { lip: .07, shelf: [IRON, RUST_DARK, RUST], hazardNose: true, drop: 1.05 },
    labels: ['CAB', 'CRG'], mirrored: false, extra: cabGear, bow: buildTransportBow(), bowNear: 1.8,
  }),
};

/** Shade toward warm umber under 1, toward warm white over it (as the Helios cabin's). */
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
