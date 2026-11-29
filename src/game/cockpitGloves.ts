/**
 * The Helios fighter's flight controls and the pilot's gloved hands on them, as polygons (docs/cockpit3d.md).
 *
 * Frame: the eye's rest position is the origin; x to the pilot's right, y up, z forward (world units, the same as
 * game/cockpitMesh.ts after cabinScale). Each moving assembly is built round its own pivot at the origin and drawn by
 * game/cockpit3d.ts with a ControlPose: every point p is turned by `roll` about +z (x toward y), then by `pitch` about
 * +x (y toward z), then moved by (dx, dy, dz). Faces are lit by the cabin's light from their normals (either side).
 *
 * Read at 480 x 270, a hand is some 30 pixels across, so it is drawn for that: an ivory leather glove whose fingers are
 * separate bands round the grip (a pixel of the dark grip between each two), a lighter top on each finger, a gilt stud
 * on each knuckle, the thumb over the grip's head, a gold cuff and the plum sleeve of her flight suit. The hands sit
 * under the screens and never over their pictures (tools/mp/views.ts checks it, the head leaned either way).
 *
 * The pieces' shapes started as Codex's (the ribbed boot, the slotted quadrant), reworked here for the read.
 */
import { face, join, solid, type Model } from './cockpitMesh';
import type { Vec } from '../render/mesh';

export interface ControlPose { dx: number; dy: number; dz: number; roll: number; pitch: number }
export interface Controls {
  /** The stick with the right hand on it, the index finger resting on the trigger. */
  stick: Model;
  /** The same, the index finger squeezing the trigger (drawn while the guns fire). */
  stickFire: Model;
  /** The throttle lever with the left hand on it. */
  throttle: Model;
  /** What stays still: the stick's boot plate, the throttle's quadrant (identity pose). */
  fixed: Model;
}

// The glove: ivory leather (the Helios ivory), its fingers' tops lighter, the shade under them umber; gilt studs, a gold cuff.
const GLOVE = 0xcdb894, GLOVE_TOP = 0xf2e6cc, GLOVE_LIT = 0xfff6e2, GLOVE_DK = 0x5e4a36;
const STUD = 0xf2c14e, CUFF = 0xd3a04d, CUFF_DK = 0x7a5428;
const SLEEVE = 0x5a3448, SLEEVE_DK = 0x3a2030, PIPE = 0xf26725;
const GRIP = 0x2a201c, GRIP_LT = 0x4a3a32, IRON = 0x4c4448, RUBBER = 0x1a1618, RUBBER_LT = 0x2e282c;
const GOLD = 0xd3a04d, GOLD_LT = 0xf2c14e, BRONZE = 0x725035, DARK = 0x2e2531, RED = 0xd23a2a;

/** The stick's pivot (its boot on the floor), the throttle's axle (in its quadrant). */
export const STICK: Vec = [.405, -.975, .93];
export const THROTTLE: Vec = [-1.15, -.925, .94];
/** The hands and controls are drawn this much larger than they were built (about a hand's size against the screens). */
const K = 1.4;
const grown = (m: Model): Model => {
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

/** Faces for a finger or a thumb: lit top, the glove's sides, the shade under it. */
const FINGER = [GLOVE_TOP, GLOVE_TOP, GLOVE, GLOVE, GLOVE_DK, GLOVE, GLOVE, GLOVE_TOP];
const PALM = [GLOVE_TOP, GLOVE, GLOVE, GLOVE_DK, GLOVE_DK, GLOVE_DK, GLOVE, GLOVE];

/** A finger through its joints (a polyline), each segment a prism; a gilt stud on its first knuckle when asked. */
function finger(mesh: Model, pts: readonly Vec[], up: Vec, w: number, h: number, stud = true): void {
  for (let i = 1; i < pts.length; i++) {
    const k = 1 - (i - 1) * .1;
    prism(mesh, pts[i - 1], pts[i], up, w * k, h * k, i === pts.length - 1 ? .8 : .93, i === pts.length - 1 ? [GLOVE_LIT, GLOVE_TOP, GLOVE, GLOVE, GLOVE_DK, GLOVE, GLOVE, GLOVE_TOP] : FINGER, GLOVE, i === pts.length - 1 ? 3 : 1);
  }
  if (stud) {
    const s = along(pts[0], up, h * .95);
    prism(mesh, along(s, unit(sub(pts[1], pts[0])), -.006), along(s, unit(sub(pts[1], pts[0])), .006), up, .0075, .004, 1, [STUD, STUD, CUFF, CUFF, CUFF_DK, CUFF, CUFF, STUD], CUFF);
  }
}

/** The wrist from the hand back to a gold cuff, then the plum sleeve (an orange piping along it) out of the frame. */
function arm(mesh: Model, wrist: Vec, cuff: Vec, elbow: Vec, up: Vec): void {
  const d = unit(sub(elbow, cuff)), c1 = along(cuff, d, .028), c2 = along(cuff, d, .036);
  prism(mesh, wrist, cuff, up, .036, .03, 1.05, PALM, GLOVE, 0);
  prism(mesh, cuff, c1, up, .043, .036, 1, [GOLD_LT, GOLD_LT, CUFF, CUFF, CUFF_DK, CUFF, CUFF, GOLD_LT], CUFF, 1);
  prism(mesh, c1, c2, up, .046, .039, 1, [CUFF_DK, CUFF_DK, CUFF_DK, CUFF_DK, CUFF_DK, CUFF_DK, CUFF_DK, CUFF_DK], CUFF_DK, 0);
  prism(mesh, c2, elbow, up, .047, .04, 1.25, [SLEEVE, SLEEVE, SLEEVE, SLEEVE_DK, SLEEVE_DK, SLEEVE_DK, SLEEVE, PIPE], SLEEVE_DK, 1);
}

/**
 * The stick (in its own frame: the pivot at the origin, y up its shaft, z forward): a ribbed rubber boot, the shaft, a
 * gold collar, the dark grip leaning a little forward with a gilt ring under its head, the red trigger at the front, the
 * hat on top; the right hand round the grip, its four fingers round the grip's front and inboard side (the pilot sees
 * them stacked down its left side, a dark line between each two), the thumb over the head, the index finger on the
 * trigger (`fire`: squeezing it, the trigger back).
 */
function buildStick(fire: boolean): Model {
  const mesh: Model = [];
  // The boot: four ribs, narrowing upward, dark and darker.
  let prev = 0;
  for (let i = 0; i < 4; i++) {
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
  // (The trigger on the grip's inboard front, where the pilot sees the finger squeeze it.)
  const tz = fire ? .046 : .054;
  prism(mesh, [-.024, .185, tz - .008], [-.024, .197, tz + .002], [-1, 0, 0], .011, .007, .9, [RED, RED, RED, 0x8a2018, 0x8a2018, 0x8a2018, RED, RED], RED, 3);

  // The right hand. The heel and the back of the hand on the grip's right.
  const Y = [0, 1, 0] as const;
  prism(mesh, [.034, .115, -.006], [.038, .2, .008], [1, 0, -.2], .03, .026, .95, PALM, GLOVE_TOP);
  // Four fingers right round the grip, front, inboard side and back to the pilot's side, where the pilot sees their
  // ends stacked down the grip (a dark line between each two): index on top, little finger at the bottom. The index
  // reaches forward along the inboard side to the trigger (`fire`: curled onto it).
  for (let i = 0; i < 4; i++) {
    const y = .19 - i * .025 - (i ? .004 : 0), idx = i === 0;
    const pts: Vec[] = idx
      ? fire ? [[.03, y, .014], [.004, y, .04], [-.03, y, .03], [-.032, y - .004, .05]] : [[.03, y, .014], [.004, y, .04], [-.032, y + .002, .03], [-.036, y + .004, .062]]
      : [[.03, y, .014], [.004, y, .04], [-.031, y, .016], [-.034, y, -.014], [-.01, y, -.034]];
    finger(mesh, pts, Y, .0105, .0105, !idx);
  }
  // The thumb over the grip's head, round its pilot's side.
  finger(mesh, [[.034, .198, -.016], [.012, .218, -.03], [-.014, .222, -.02]], [-.3, 1, 0], .012, .011, false);
  // The wrist, the cuff and the sleeve, back, down and out to the right, out of the frame.
  arm(mesh, [.036, .14, -.022], [.064, .095, -.1], [.17, -.12, -.33], [-.3, 1, 0]);
  return mesh;
}

/**
 * The throttle (its axle at the origin): the lever up from the quadrant, a chunky handle across it (dark, a gold cap on
 * its outboard end, an amber button on the inboard end), and the left hand over it: the back of the hand on top, its
 * four fingers side by side over the handle's front (a dark line between each two), the thumb along its inboard end.
 */
function buildThrottle(): Model {
  const mesh: Model = [];
  prism(mesh, [0, 0, 0], [0, .165, -.01], [0, 0, 1], .016, .02, .9, [IRON, IRON, IRON, DARK, DARK, DARK, IRON, IRON], DARK, 0);
  const h0: Vec = [-.075, .175, -.012], h1: Vec = [.07, .175, -.012];
  prism(mesh, h0, h1, [0, 1, 0], .024, .026, 1, [GRIP_LT, GRIP_LT, GRIP, GRIP, GRIP, GRIP, GRIP, GRIP_LT], GRIP, 0);
  prism(mesh, along(h0, [-1, 0, 0], .016), h0, [0, 1, 0], .027, .029, 1, [GOLD_LT, GOLD_LT, GOLD, GOLD, BRONZE, GOLD, GOLD, GOLD_LT], GOLD, 3);
  prism(mesh, h1, along(h1, [1, 0, 0], .01), [0, 1, 0], .02, .02, .9, [0xffb04a, 0xffb04a, 0xd07a20, 0xd07a20, 0x8a4a18, 0xd07a20, 0xd07a20, 0xffb04a], 0xffb04a, 3);
  // The back of the hand on the handle.
  prism(mesh, [-.052, .209, -.012], [.042, .209, -.012], [0, 1, .25], .028, .014, 1, [GLOVE_TOP, GLOVE_TOP, GLOVE, GLOVE_DK, GLOVE_DK, GLOVE_DK, GLOVE, GLOVE_TOP], GLOVE);
  // (Curled back over the handle's near face, toward the pilot: four bands side by side, a dark line between each two.)
  for (let i = 0; i < 4; i++) {
    const x = -.045 + i * .028;
    finger(mesh, [[x, .212, -.03], [x, .196, -.05], [x, .164, -.05], [x, .145, -.034]], [0, .2, -1], .0105, .0105, true);
  }
  // The thumb along the handle's inboard end.
  finger(mesh, [[.05, .2, -.045], [.068, .19, -.02], [.074, .178, .008]], [0, 1, 0], .012, .011, false);
  arm(mesh, [-.01, .19, -.06], [-.03, .15, -.13], [-.16, -.08, -.36], [.25, 1, 0]);
  return mesh;
}

export function buildControls(): Controls {
  const fixed: Model = [];
  const [sx, sy, sz] = STICK, [tx, ty, tz] = THROTTLE;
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
  return { stick: grown(buildStick(false)), stickFire: grown(buildStick(true)), throttle: grown(buildThrottle()), fixed };
}

/** Positive steer tips the stick's top to the pilot's right; thrust tips it back a little. */
export function stickPose(steer: number, pull: number, out: ControlPose): ControlPose {
  [out.dx, out.dy, out.dz] = STICK;
  out.roll = -steer * .28;
  out.pitch = -pull * .12;
  return out;
}

/** The throttle sweeps forward about its axle from full reverse (-1) to boost (1.2). */
export function throttlePose(set: number, out: ControlPose): ControlPose {
  [out.dx, out.dy, out.dz] = THROTTLE;
  out.roll = 0;
  out.pitch = -.3 + (set + 1) * (.75 / 2.2);
  return out;
}
