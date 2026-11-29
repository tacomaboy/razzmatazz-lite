/**
 * The flight controls and the pilot's gloved hands on them, as polygons (docs/cockpit3d.md).
 *
 * Frame: the eye's rest position is the origin; x to the pilot's right, y up, z forward (world units, the same as
 * game/cockpitMesh.ts after cabinScale). Each moving assembly is built round its own pivot at the origin and drawn by
 * game/cockpit3d.ts with a ControlPose: every point p is turned by `roll` about +z (x toward y), then by `pitch` about
 * +x (y toward z), then moved by (dx, dy, dz). Faces are lit by the cabin's light from their normals (either side).
 *
 * The soft parts are built in the control's frame, so the curled fingers stay wrapped around the grip as it moves.
 */
import { face, join, solid, type Face, type Model } from './cockpitMesh';
import type { Vec } from '../render/mesh';

export interface ControlPose { dx: number; dy: number; dz: number; roll: number; pitch: number }
export interface ControlFace extends Face { soft?: true }

export interface Controls {
  stickPivot: Vec;
  throttlePivot: Vec;
  /** The stick with the right hand on it, the index finger resting on the trigger. */
  stick: ControlFace[];
  /** The same, the index finger squeezing the trigger (drawn while the guns fire). */
  stickFire: ControlFace[];
  /** The throttle lever with the left hand on it. */
  throttle: ControlFace[];
  /** What stays still: the stick's boot plate, the throttle's quadrant (identity pose). */
  fixed: ControlFace[];
}

const LEATHER = 0x503730, SEAM = 0x352725, CUFF = 0x3d2b27, SLEEVE = 0x252b3a;
const GRIP = 0x2a201c, GRIP_LT = 0x4a3a32, IRON = 0x4c4448, RUBBER = 0x1a1618, RUBBER_LT = 0x2e282c;
const GOLD = 0xd3a04d, GOLD_LT = 0xf2c14e, BRONZE = 0x725035, DARK = 0x2e2531, RED = 0xd23a2a;

/** The hands and controls are drawn this much larger than they were built (about a hand's size against the screens). */
const K = 2.0;
const grown = (m: ControlFace[]): ControlFace[] => {
  for (const f of m) {
    f.points = f.points.map((q): Vec => [q[0] * K, q[1] * K, q[2] * K]);
    f.center = [f.center[0] * K, f.center[1] * K, f.center[2] * K];
  }
  return m;
};

type P = [number, number, number];
const sub = (a: Vec, b: Vec): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec, b: Vec): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Vec): P => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const along = (p: Vec, d: Vec, k: number): P => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k];

/** The octagon a prism's section is: across (u) and up (v), clockwise from the top's left end. */
const OCT = [[-.6, 1], [.6, 1], [1, .5], [1, -.5], [.6, -1], [-.6, -1], [-1, -.5], [-1, .5]];

/**
 * An eight-sided prism from a to b, its section `w` across and `h` up (half sizes) at a, `taper` times that at b;
 * `up` turns the section about the axis. Faces in `cols` from the top round by the right: top, upper right, right,
 * lower right, bottom, lower left, left, upper left; its two ends `cap`.
 */
function prism(mesh: Model, a: Vec, b: Vec, up: Vec, w: number, h: number, taper: number, cols: readonly number[], cap = cols[4], ends = 3): void {
  const d = unit(sub(b, a));
  const v = unit(sub(up, along([0, 0, 0], d, dot(up, d))));
  const u = cross(v, d);
  const ring = (c: Vec, k: number): Vec[] => OCT.map(([x, y]): Vec => along(along(c, u, x * w * k), v, y * h * k));
  const A = ring(a, 1), B = ring(b, taper), from = mesh.length;
  join(mesh, A, B, cols);
  if (ends & 1) face(mesh, A, cap);
  if (ends & 2) face(mesh, B, cap);
  solid(mesh, from, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
}

type Joint = readonly [center: Vec, width: number, height: number];

/** Shared rings follow the joints, so the leather bends without gaps or flat end faces at the knuckles. */
function leather(mesh: ControlFace[], path: Joint[], up: Vec, color: number, sides = 8): void {
  const rings = path.map(([p, w, h], i) => {
    const d = unit(sub(path[Math.min(i + 1, path.length - 1)][0], path[Math.max(0, i - 1)][0]));
    const v = unit(along(up, d, -dot(up, d))), u = cross(v, d);
    return Array.from({ length: sides }, (_, j) => {
      const a = (j + .5) * Math.PI * 2 / sides;
      return along(along(p, u, Math.sin(a) * w), v, Math.cos(a) * h);
    });
  });
  const from = mesh.length;
  for (let i = 1; i < rings.length; i++) {
    const start = mesh.length;
    join(mesh, rings[i - 1], rings[i], [color]);
    solid(mesh, start, along(path[i - 1][0], sub(path[i][0], path[i - 1][0]), .5));
  }
  // The small tips close off the fingers. At the wrist the adjoining part overlaps the opening.
  const last = path.length - 1;
  face(mesh, rings[last], color);
  solid(mesh, mesh.length - 1, path[last - 1][0]);
  for (let i = from; i < mesh.length; i++) mesh[i].soft = true;
}

/** Rounded fingertips taper down to a small last ring beyond the final joint. */
function finger(mesh: ControlFace[], pts: Vec[], sizes: number[], up: Vec, fullness = .88): void {
  const last = pts[pts.length - 1], d = unit(sub(last, pts[pts.length - 2]));
  const r = sizes[sizes.length - 1];
  const path = pts.map((p, i): Joint => [p, sizes[i], sizes[i] * fullness]);
  path.push([along(last, d, r * .72), r * .63, r * .63 * fullness], [along(last, d, r * .97), r * .19, r * .19 * fullness]);
  leather(mesh, path, up, LEATHER);
}

/**
 * The stick (in its own frame: the pivot at the origin, y up its shaft, z forward): a ribbed rubber boot, the shaft, a
 * gold collar, the dark grip leaning a little forward with a gilt ring under its head, the red trigger at the front, the
 * hat on top; the right hand round the grip, its four fingers round the grip's front and inboard side (the pilot sees
 * them stacked down its left side), the thumb up the near edge of that side, and the index finger on the trigger. While firing,
 * the index finger curls in as the trigger moves back.
 */
function buildStick(fire: boolean, throttle = false): ControlFace[] {
  const mesh: ControlFace[] = [];
  // The boot: four ribs, narrowing upward, dark and darker (the throttle: its lever straight up out of the quadrant).
  let prev = 0;
  for (let i = 0; i < (throttle ? 0 : 4); i++) {
    const y0 = prev, y1 = y0 + .02, r = .05 - i * .007;
    prism(mesh, [0, y0, 0], [0, y1, 0], [0, 0, 1], r, r * .85, .86, i % 2 ? [RUBBER_LT, RUBBER_LT, RUBBER, RUBBER, RUBBER, RUBBER, RUBBER, RUBBER_LT] : [RUBBER, RUBBER, RUBBER, RUBBER, RUBBER, RUBBER, RUBBER, RUBBER], RUBBER, 0);
    prev = y1;
  }
  prism(mesh, [0, prev, 0], [0, .1, .005], [0, 0, 1], .014, .014, 1, [IRON, IRON, IRON, DARK, DARK, DARK, IRON, IRON], DARK, 0);
  prism(mesh, [0, .095, .005], [0, .108, .007], [0, 0, 1], .025, .024, 1, [GOLD_LT, GOLD_LT, GOLD, GOLD, BRONZE, GOLD, GOLD, GOLD_LT], GOLD, 3);
  // The grip, leaning forward, and its head.
  const g0: Vec = [0, .108, .007], g1: Vec = [0, .205, .028], g2: Vec = [0, .232, .035];
  prism(mesh, g0, g1, [0, 0, 1], .022, .026, 1.08, [GRIP_LT, GRIP_LT, GRIP, GRIP, GRIP, GRIP, GRIP, GRIP_LT], GRIP, 1);
  prism(mesh, g1, along(g1, unit(sub(g2, g1)), .006), [0, 0, 1], .031, .035, 1, [GOLD_LT, GOLD_LT, GOLD, GOLD, BRONZE, GOLD, GOLD, GOLD_LT], GOLD, 3);
  prism(mesh, along(g1, unit(sub(g2, g1)), .006), g2, [0, 0, 1], .031, .036, .8, [GRIP_LT, GRIP_LT, GRIP, GRIP, GRIP, GRIP, GRIP, GRIP_LT], GRIP_LT, 3);
  // The hat (a small dark knob on the head) and the trigger at the front under it.
  prism(mesh, [-.004, .232, .034], [-.004, .244, .038], [0, 0, 1], .009, .009, .8, [IRON, IRON, DARK, DARK, DARK, DARK, IRON, IRON], IRON, 3);
  // (The trigger on the grip's inboard front, where the pilot sees the finger squeeze it; the throttle's grip has an
  // amber boost button there instead.)
  const tz = fire ? .046 : .054;
  if (throttle) prism(mesh, [-.024, .185, .046], [-.024, .197, .052], [-1, 0, 0], .011, .008, .9, [0xffb04a, 0xffb04a, 0xd07a20, 0xd07a20, 0x8a4a18, 0xd07a20, 0xd07a20, 0xffb04a], 0xffb04a, 3);
  else prism(mesh, [-.024, .185, tz - .008], [-.024, .197, tz + .002], [-1, 0, 0], .011, .007, .9, [RED, RED, RED, 0x8a2018, 0x8a2018, 0x8a2018, RED, RED], RED, 3);

  // The palm broadens from the wrist into the knuckles. Its back faces the pilot.
  const Y: Vec = [0, 1, 0], back: Vec = [.65, 0, -1];
  const wrist: Vec = throttle ? [.001, .079, -.066] : [-.008, .078, -.065];
  leather(mesh, [
    [wrist, .029, .022],
    // (Widened about 15% across the hand at the user's request: the body of the hand read too narrow.)
    [[.008, .096, -.057], .038, .027],
    [[.023, .126, -.041], .049, .033],
    [[.030, .151, -.024], .056, .037],
    [[.031, .166, -.003], .052, .036],
    [[.028, .168, .024], .030, .019],
  ], Y, LEATHER, 12);
  // Four fingers curl around the front and inboard side of the grip. The tips curl back toward the pilot.
  for (let i = 0; i < 4; i++) {
    const y = .188 - i * .023;
    const pts: Vec[] = i === 0 && !throttle
      ? [[.035, y, .005], [.014, y + .004, .042], [-.014, y + .004, fire ? .047 : .054],
        [-.027, y + (fire ? -.003 : .002), fire ? .039 : .047], [-.028, y - .004, fire ? .019 : .025]]
      : [[.035, y, .006], [.013, y + .002, .037 - i * .004], [-.016, y, .038 - i * .005],
        [-.034, y - .001, .018 - i * .003], [-.034, y - .003, -.008 - i * .002], [-.022, y - .003, -.024]];
    // The rounded fingers overlap slightly to close the gaps and leave a crease where they meet.
    const r = .015 - i * .0005;
    finger(mesh, pts, pts.map((_, j) => r * (j < 2 ? 1 : 1 - (j - 1) * .055)), Y, 1.22);
  }
  // Rise from the inboard edge of the palm on the pilot's side of the grip, clear of the front curl of the fingers.
  // The last joint hooks around the grip's inboard edge, beside the hat on the stick.
  // Kept short (the user found the full-length hook far too long): root pad, one bend, a rounded tip.
  const thumb: Vec[] = throttle
    ? [[-.010, .116, -.056], [-.024, .148, -.056], [-.036, .165, -.043], [-.041, .174, -.033]]
    : [[-.010, .121, -.056], [-.024, .153, -.056], [-.036, .169, -.043], [-.041, .178, -.033]];
  finger(mesh, thumb, [.025, .021, .018, .014], [0, 0, -1]);

  // A seam along the back of the glove and a cuff with a narrow rolled edge.
  leather(mesh, [
    [[.005, .096, -.087], .0023, .0018],
    [[.014, .106, -.081], .0025, .0020],
    [[.023, .117, -.069], .0025, .0020],
    [[.035, .141, -.057], .0023, .0018],
  ], back, SEAM, 6);
  const cuff: Vec = [throttle ? -.010 : -.023, .060, -.080];
  const arm: Vec = [throttle ? -.051 : -.081, .002, -.116];
  const forearm = unit(sub(arm, cuff));
  leather(mesh, [
    [[.000, .084, -.062], .033, .026],
    [along(wrist, [0, -1, -1], .004), .036, .029],
    [cuff, .037, .031],
    [along(cuff, forearm, .011), .035, .028],
  ], Y, CUFF, 10);
  leather(mesh, [
    [along(cuff, forearm, -.006), .033, .027],
    [arm, .042, .033],
    [[-.139, -.050, -.156], .050, .041],
    [[-.244, -.152, -.232], .059, .049],
  ], Y, SLEEVE, 10);
  return mesh;
}

/** The throttle is built in stick coordinates, then mirrored (x to -x) for the pilot's left hand. */
function mirrored(m: ControlFace[]): ControlFace[] {
  for (const f of m) {
    f.points = f.points.map((q): Vec => [-q[0], q[1], q[2]]).reverse();
    f.center = [-f.center[0], f.center[1], f.center[2]];
    f.normal = [-f.normal[0], f.normal[1], f.normal[2]];
  }
  return m;
}

/** Pivots in cabin units. An optional hardware recolor leaves the human gloves and sleeves untouched. */
export function buildControls(stickPivot: Vec, throttlePivot: Vec, hardware?: (color: number) => number): Controls {
  const fixed: ControlFace[] = [];
  const [sx, sy, sz] = stickPivot, [tx, ty, tz] = throttlePivot;
  // The stick's floor plate: bronze, a gold rim, the boot's dark well.
  prism(fixed, [sx, sy - .03 * K, sz], [sx, sy - .008 * K, sz], [0, 0, 1], .085 * K, .072 * K, .96, [GOLD_LT, GOLD_LT, GOLD, GOLD, BRONZE, BRONZE, GOLD, GOLD_LT], BRONZE, 3);
  // The throttle's quadrant: a dark box, a bronze rail each side of its slot with a gold edge, gold ticks along it,
  // a stop at the front.
  prism(fixed, [tx, ty - .02, tz - .14], [tx, ty - .02, tz + .14], [0, 1, 0], .1, .034, 1, [DARK, DARK, DARK, DARK, DARK, DARK, DARK, DARK], DARK, 3);
  for (const s of [-1, 1]) {
    prism(fixed, [tx + s * .062, ty + .02, tz - .14], [tx + s * .062, ty + .02, tz + .14], [0, 1, 0], .032, .012, 1, [GOLD_LT, GOLD_LT, BRONZE, BRONZE, BRONZE, BRONZE, BRONZE, GOLD_LT], BRONZE, 3);
    for (let k = 0; k < 6; k++) {
      const z = tz - .11 + k * .044;
      face(fixed, [[tx + s * .045, ty + .0335, z], [tx + s * .08, ty + .0335, z], [tx + s * .08, ty + .0335, z + .008], [tx + s * .045, ty + .0335, z + .008]], k === 3 ? GOLD_LT : GOLD);
    }
  }
  prism(fixed, [tx - .03, ty + .025, tz + .14], [tx + .03, ty + .025, tz + .14], [0, 1, 0], .012, .016, 1, [GOLD_LT, GOLD_LT, GOLD, GOLD, BRONZE, GOLD, GOLD, GOLD_LT], GOLD, 3);
  const stick = grown(buildStick(false)), stickFire = grown(buildStick(true)), throttle = grown(mirrored(buildStick(false, true)));
  if (hardware) for (const model of [stick, stickFire, throttle, fixed])
    for (const f of model) if (!f.soft) f.color = hardware(f.color);
  return { stickPivot, throttlePivot, stick, stickFire, throttle, fixed };
}

/** Positive steer tips the stick's top to the pilot's right; thrust tips it back a little. */
export function stickPose(steer: number, pull: number, out: ControlPose, pivot: Vec): ControlPose {
  [out.dx, out.dy, out.dz] = pivot;
  out.roll = -steer * .22;
  out.pitch = -pull * .12;
  return out;
}

/** The throttle sweeps forward about its axle from full reverse (-1) to boost (1.2). */
export function throttlePose(set: number, out: ControlPose, pivot: Vec): ControlPose {
  [out.dx, out.dy, out.dz] = pivot;
  out.roll = 0;
  out.pitch = -.25 + (set + 1) * (.5 / 2.2);
  return out;
}
