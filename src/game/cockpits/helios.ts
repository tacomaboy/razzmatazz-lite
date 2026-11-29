import { hex } from '../../render/color';
import type { Vec } from '../../render/mesh';
import { HELIOS_STYLE } from '../../ui/cockpit';
import { S_ENG, S_JAM, S_PWR } from '../../ui/cockpit/sig';
import { at, block, bowPlating, bowTransform, buildControls, combinerFrame, consoleShell, face,
  FIRST_INSTRUMENT, F_REF, instrumentWindow, jewelLamp, join, lamp, onQuad, pane, PIC_H, PIC_W, placardPlate,
  plane, RADAR_D, radarDish, rect, rib as strut, ribPath, screenHousing, shadeTable, slab, solid, strip, stud, vent,
  type CockpitDesign, type Instrument, type Model, type Plane } from './kit';

const METAL = 0xa69679, IVORY = 0xd7c7a4, BRONZE = 0x725035, GOLD = 0xd3a04d;
const DARK = 0x2e2531, IRON = 0x52464a;

const SEAM = 0x3a2a24, BEVEL = 0xeadcb8, GILT = 0xf2c14e;

const material = { panel: METAL, iron: IRON, bronze: BRONZE, gold: GOLD, gilt: GILT, ivory: IVORY, bevel: BEVEL, seam: SEAM, dark: DARK };
const rib = (m: Model, a: Vec, b: Vec, w: number, d: number, c: number, stripe = GOLD): void =>
  strut(m, a, b, w, d, c, stripe, [IVORY, BRONZE, DARK], BRONZE);

const cabinScale = (p: Vec): Vec => [p[0] * .53, p[1] * .53, p[2] * .53];
const SCREEN_LIGHTS: readonly Vec[] = [[-1.61,-.71,2.27],[1.61,-.71,2.27],[0,-1.02,2.31]];
const LAMPS: readonly Vec[] = [[-.46,-1.07,1.89],[-.27,-1.07,1.89],[.26,-1.07,1.89],[.45,-1.07,1.89]];

// Across the face, down its slope, then into the housing.
const lecternPoint = (side: number, u: number, v: number, d: number): Vec =>
  [side * (1.53 + u + v * .10), -1.045 - v * .64 + u * .083, 2.40 - v * .31 + u * .13 + d];

const radarPlate: Vec = [-.10, -1.61, 1.99];
const PLACARDS: readonly { at: Vec; text: string }[] = [
  { at: cabinScale(lecternPoint(-1, .33, -.685, -.215)), text: 'SHIP' },
  { at: cabinScale(lecternPoint(1, .33, -.685, -.215)), text: 'TACT' },
  { at: cabinScale(radarPlate), text: 'RDR' },
];

function lancet(mesh: Model, left: readonly Vec[], width: number, depth: number, c: number): void {
  for (const side of [-1, 1]) {
    const path = left.map(([x, y, z]): Vec => [side * x, y, z]);
    ribPath(mesh, path, width, depth, c, GOLD, [IVORY, BRONZE, DARK], BRONZE);
  }
}

function lectern(mesh: Model, side: number): void {
  const p = (u: number, v: number, d: number): Vec => lecternPoint(side, u, v, d);
  screenHousing(mesh, p, side > 0 ? 1 : 0, [.86, .58], material, () => {
    const plate = (d: number): Vec[] => [
      p(.16,-.78,d),p(.50,-.78,d),p(.50,-.59,d),p(.16,-.59,d),
    ];
    const plateFace = plate(-.215);
    placardPlate(mesh, plateFace, plate(-.17), GOLD, BRONZE);
  });
}

function glazing(mesh: Model, arch: readonly Vec[]): void {
  for (const side of [-1, 1]) {
    const base: Vec = [0,-1.27,3.45];
    for (let i = 1; i < arch.length; i++) {
      const [x,y,z] = arch[i-1], [a,b,c] = arch[i];
      pane(mesh, [[x*side,y,z],[a*side,b,c],base], 0x54a5a7, i > 2 ? .036 : .05);
    }
    // The small panes outside the main lancet are a little more strongly tinted.
    pane(mesh, [[side*3.65,-1.27,3.45],[side*5.5,1.4,2.5],[side*2.04,1.49,3.37],[side*3.07,.57,3.4]], 0x688c9b, .075);
    rib(mesh, [side*1.26,1.89,3.24], [side*.69,2.12,2.12], .038, .044, BRONZE);
    rib(mesh, [side*.69,2.12,2.12], [0,2.47,1.66], .045, .048, BRONZE);
    rib(mesh, [side*3.07,.57,3.4], [side*5.2,1.58,2.78], .057, .074, METAL);
    rib(mesh, [side*3.23,-1.12,3.42], [side*4.8,-.63,2.37], .12, .13, METAL);
    for (const p of arch.slice(0,-1)) block(mesh, side*p[0],p[1],p[2]-.106,.037,.033,.027,GOLD,BRONZE);
    // A slim reflected line in each main pane shows its plane on a dark sky.
    pane(mesh, [[side*.14,2.12,3.23],[side*1.25,1.83,3.28],[side*1.28,1.80,3.28],[side*.15,2.10,3.23]], 0xa2d2cc, .22);
    block(mesh, side*3.30,-1.03,3.25,.07,.026,.019,BRONZE,GOLD,0xa7ede0);

  }
}

function buildHelios(): Model {
  const mesh: Model = [];
  const arch: Vec[] = [[3.23,-1.12,3.42],[3.14,-.30,3.42],[3.07,.57,3.4],
    [2.66,1.13,3.39],[2.04,1.49,3.37],[1.26,1.89,3.24],[0,2.55,3.1]];
  lancet(mesh, arch, .105, .092, METAL);
  glazing(mesh, arch);

  // The middle drops away under the nose. The outer shelves fold toward the pilot.
  const furnitureStart = mesh.length;
  const lip: Vec[] = [[-4.5,-.60,2.65],[-2.60,-.69,2.87],[-.94,-.93,2.99],[-.51,-1.14,3.12],
    [.51,-1.14,3.12],[.94,-.93,2.99],[2.60,-.69,2.87],[4.5,-.60,2.65]];
  for (let i = 1; i < lip.length; i++) {
    const a = lip[i-1], b = lip[i];
    const down = ([x,y,z]: Vec): Vec => [x,y-.42,z-.48];
    const floor = ([x,y,z]: Vec): Vec => [x,y-2.0,z-.86];
    const cap = mesh.length;
    rib(mesh, a, b, .047, .080, BRONZE);
    face(mesh, [a,b,down(b),down(a)], i === 4 ? BRONZE : IVORY);
    if (i !== 4) {
      // The shelf's plating: seams across with a bevel of light beside each, a gilt inlay along it, studs by the lip.
      const q = [a, b, down(b), down(a)], long = Math.hypot(b[0]-a[0], b[2]-a[2]) > 1;
      for (const u of long ? [.34, .67] : [.5]) { strip(mesh, q, u - .008, u + .008, .1, 1, SEAM); strip(mesh, q, u + .008, u + .022, .1, 1, BEVEL); }
      strip(mesh, q, 0, 1, .56, .6, GOLD);
      const [a0, a1, b1, b0] = mesh[cap].points;
      const front = [a0, b0, b1, a1];
      const span = 160.9 * Math.hypot(b0[0] / b0[2] - a0[0] / a0[2], b0[1] / b0[2] - a0[1] / a0[2]);
      const count = Math.max(1, Math.round(span / 12));
      for (let k = 0; k < count; k++) stud(mesh, front, (k + .5) / count, .78, .016, GILT);
    }
    face(mesh, [down(a),down(b),floor(b),floor(a)], i === 4 ? IRON : BRONZE);
    if (i === 2 || i === 6) {
      const d0 = at(down(a),floor(a),.11), d1 = at(down(b),floor(b),.11);
      rib(mesh,d0,d1,.018,.014,GOLD,0);
    }
  }
  for (const side of [-1, 1]) {
    lectern(mesh, side);
    const top: Vec[] = [[side*2.40,-.93,2.17],[side*4.70,-.71,2.53],[side*4.25,-1.21,1.34],[side*2.37,-1.26,1.40]];
    // Rake the inboard cheek toward the seat so its controls sit below the glove.
    const bottom = top.map(([x,y,z], i): Vec => [x - (i === 0 || i === 3 ? side * .58 : 0),y-.90,z]);
    consoleShell(mesh, top, bottom, BRONZE, [DARK, METAL, BRONZE, IRON]);
    const cheek = [top[0], top[3], bottom[3], bottom[0]];
    strip(mesh, cheek, .03, .39, .40, .77, SEAM);
    strip(mesh, cheek, .04, .38, .41, .75, BEVEL, .009);
    strip(mesh, cheek, .055, .38, .43, .75, METAL, .012);
    vent(mesh, cheek, .08, .20, .47, 4, .039, .022, DARK, .016);
    for (let i = 0; i < 4; i++) {
      const [x,y,z] = onQuad(cheek, .075 + i * .058, .68, .044);
      block(mesh,x,y,z,.020,.021,.014,IRON,BRONZE);
      block(mesh,x,y+.018,z-.015,.013,.012,.009,GILT);
    }
    for (let i = 0; i < 2; i++) {
      const [x,y,z] = onQuad(cheek, .10 + i * .065, .627, .042);
      block(mesh,x,y,z,.021,.018,.014,IRON,GOLD,i === 0 ? 0xffbf70 : 0x8ee8a0);
    }
    face(mesh, [
      onQuad(cheek,.25,.47,.018), onQuad(cheek,.28,.50,.018),
      onQuad(cheek,.25,.54,.018), onQuad(cheek,.22,.50,.018),
    ], GILT);
    if (side < 0) {
      // A narrow sloped ledge beside the throttle quadrant carries the caution plate.
      const ledge = [
        onQuad(cheek,.065,.30,.005), onQuad(cheek,.26,.30,.005),
        onQuad(cheek,.26,.38,.058), onQuad(cheek,.065,.38,.058),
      ];
      face(mesh, ledge, BRONZE);
      for (let i = 0; i < 5; i++) {
        const u = .05 + i * .16;
        face(mesh, [
          onQuad(ledge,u,.12,.004), onQuad(ledge,u+.16,.12,.004),
          onQuad(ledge,u+.26,.83,.004), onQuad(ledge,u+.10,.83,.004),
        ], i % 2 ? DARK : GILT);
      }
    }
  }

  // Recessed round sun-dish, with a wide gold annulus round its phosphor.
  const dish = (r: number, d: number): Vec[] => Array.from({length: 16}, (_,i) => {
    const a = i * Math.PI / 8, x = r * Math.cos(a), y = r * Math.sin(a);
    return [x,-1.36+y*.92,2.16+y*.40+d];
  });
  const ring = dish(.36,-.06), rim = dish(.42,.04), inside = dish(.30,-.06);
  const display: Vec[] = [[-.306,-1.078,2.242],[.306,-1.078,2.242],[.306,-1.642,1.998],[-.306,-1.642,1.998]];
  radarDish(mesh, rim, ring, inside, display, [BRONZE, GOLD, METAL, GOLD], [GOLD, IVORY, GOLD, BRONZE]);
  block(mesh, radarPlate[0], radarPlate[1], radarPlate[2] + .014, .091, .045, .014, GOLD, BRONZE);
  for (let i = 0; i < LAMPS.length; i++) {
    const [x,y,z] = LAMPS[i];
    block(mesh,x,y,z,.063,.041,.033,BRONZE,GOLD);
    lamp(mesh, [x,y,z-.038], [.032,.018,.009], DARK, BRONZE, i + 1);
  }

  // Set the furniture and sight inside the bow, with the canopy ribs farther from the eye.
  for (const f of mesh.slice(furnitureStart)) {
    f.points = f.points.map(cabinScale);
    f.center = cabinScale(f.center);
  }
  combiner(mesh);
  return mesh;
}

/**
 * The gunsight's combiner (cabin frame, final units): a lancet of clear glass on the glare shield's lip, leaning
 * back, round the nose's line. The sight is drawn at infinity on that line (game/cockpit3d.ts), so its middle is seen on
 * the glass as far off the glass's middle as the head is off its rest (up to 0.2 across and 0.08 down in a hard turn,
 * game/seat.ts): at rest the glass frames the ring with room to spare, and the whole ring stays on it at full lean.
 */
const COMBINER = { z: 1.64, lean: .17, hw: .40, bot: .10, spring: .66, apex: .97 };
const onGlass = (x: number, y: number, d = 0): Vec => [x, y, COMBINER.z + (y - COMBINER.bot) * COMBINER.lean + d];
/** The combiner glass's outline, round from its lower left. */
const COMBINER_GLASS: readonly Vec[] = (() => {
  const { hw, bot, spring, apex } = COMBINER, out: Vec[] = [onGlass(-hw, bot), onGlass(hw, bot)];
  // The two curves leave the jambs vertically and meet at the point.
  const n = 6;
  const archPoint = (side: number, i: number): Vec => {
    const t = i / n;
    return onGlass(side * hw * (1 - t * t), spring + (apex - spring) * t);
  };
  for (let i = 0; i <= n; i++) out.push(archPoint(1, i));
  for (let i = n - 1; i >= 0; i--) out.push(archPoint(-1, i));
  return out;
})();
/**
 * The up-front panel under the combiner (cabin frame, final units): the sight's projector grown into a panel facing the
 * pilot, its face leaning back a little; the beat strip along its top, the annunciator's window under it
 * (on the same plane). The radar dish, nearer the eye, hides its foot.
 */
const UFP = { y0: -.395, y1: -.66, z: 1.52, lean: .22, hw: .262, depth: .2 };
/** The projector's strip on the panel's face toward the pilot (the beat strip), cabin frame. */
const PROJECTOR: Vec = [0, -.41, 1.517];

function combiner(mesh: Model): void {
  const g = COMBINER_GLASS;
  const { y0, y1, z, lean, hw, depth } = UFP, zb = z - (y0 - y1) * lean;
  const front: Vec[] = [[-hw, y0, z], [hw, y0, z], [hw, y1, zb], [-hw, y1, zb]];
  const back = front.map(([x, y, w]): Vec => [x, y, w + depth]);
  const from = mesh.length;
  face(mesh, front, METAL);
  join(mesh, front, back, [GOLD, BRONZE, IRON, BRONZE]);
  solid(mesh, from, [0, (y0 + y1) / 2, z + depth / 2]);
  // A gilt cap along its top, the projector's lens in it, and a dark band for the beat strip under the cap.
  block(mesh, 0, y0 + .006, z + .1, hw + .008, .008, .108, GOLD, GILT);
  block(mesh, 0, y0 + .018, z + .1, .092, .008, .054, IRON, BRONZE, 0x8a6a3a);
  face(mesh, [[-.07, y0 - .007, z - .002], [.07, y0 - .007, z - .002], [.07, y0 - .024, z - .006], [-.07, y0 - .024, z - .006]], DARK);

  // The brackets are about 2.5 pixels wide from the rest eye and stand on the panel's cap.
  for (const side of [-1, 1]) {
    rib(mesh, [side * .196, y0 + .01, z + .07], [side * COMBINER.hw, COMBINER.bot, COMBINER.z],
      1.25 * COMBINER.z / 160.9, .018, GOLD, 0);
  }


  combinerFrame(mesh, g, (sx, sy) => {
    const depth = (COMBINER.z - COMBINER.bot * COMBINER.lean) / (1 - sy * COMBINER.lean);
    return onGlass(sx * depth, sy * depth);
  }, GOLD, BRONZE);
}

/** The instruments, in screen order (their glass faces carry screen FIRST_INSTRUMENT + i). */
const INSTRUMENTS: readonly Instrument[] = [
  { kind: 'ann', w: 50, h: 15, x: 0, y: 56.5 },
  { kind: 'arm', w: 40, h: 15, ground: 0x120c06, x: -132, y: 16 },
  { kind: 'nav', w: 30, h: 30, x: 131, y: 9 },
  { kind: 'strip', w: 52, h: 5, x: 77, y: 37.5 },
];
/** The plane of a main screen housing's face (cabin frame, final units), `d` off its front (lecternPoint). */
function housingPlane(side: number, d: number): Plane {
  const q = (u: number, v: number): Vec => cabinScale(lecternPoint(side, u, v, d));
  return plane(q(0, 0), q(1, 0), q(0, 1));
}

/**
 * A hood over a main screen housing's outboard half: the housing's face carried up past its top lip (the same tilt and
 * toe-in), a slab standing on the dash with its foot inside the housing; the instrument's window in it with `pad` pixels
 * of plate round the bezel, more under it (its foot is behind the housing's lip).
 */
function hood(mesh: Model, side: number, ins: Instrument, pad = 3, foot = 10): Plane {
  const P = housingPlane(side, -.06), B = housingPlane(side, .30);
  const x0 = ins.x - ins.w / 2 - 3 - pad, x1 = ins.x + ins.w / 2 + 3 + pad, y0 = ins.y - ins.h / 2 - 3 - pad, y1 = ins.y + ins.h / 2 + 3 + foot;
  slab(mesh, rect(P, x0, y0, x1, y1, 0), rect(B, x0, y0, x1, y1, 0), METAL, material);
  return P;
}

/** The right housing's top lip: a raised plate along it (as SHIP's and TACT's placards are) carrying the speed strip. */
function lipPlate(mesh: Model, side: number, u0: number, u1: number): Plane {
  const q = (u: number, v: number, d: number): Vec => cabinScale(lecternPoint(side, u, v, d));
  const front = [q(u0, -.86, -.215), q(u1, -.86, -.215), q(u1, -.62, -.215), q(u0, -.62, -.215)];
  const back = [q(u0, -.86, -.15), q(u1, -.86, -.15), q(u1, -.62, -.15), q(u0, -.62, -.15)];
  slab(mesh, front, back, BRONZE, material, false);
  return plane(front[0], front[1], front[2]);
}

/** The up-front panel's face (UFP): the annunciator's plane. */
const ufpPlane = (): Plane => plane([-1, UFP.y0, UFP.z], [1, UFP.y0, UFP.z], [1, UFP.y1, UFP.z - (UFP.y0 - UFP.y1) * UFP.lean]);

/** The instruments' plates, bezels and glass, added to the cabin (final units: after the furniture's scale). */
function buildInstruments(mesh: Model): void {
  const planes: Plane[] = [ufpPlane(), hood(mesh, -1, INSTRUMENTS[1]), hood(mesh, 1, INSTRUMENTS[2]), lipPlate(mesh, 1, -.80, .12)];
  INSTRUMENTS.forEach((ins, i) => instrumentWindow(mesh, planes[i], ins, FIRST_INSTRUMENT + i, material, ins.kind === 'strip' ? 1 : 2));
}
/**
 * The Helios fighter's bow as seen from her helm (docs/cockpit3d.md), finer than her hull's own nose (two coarse
 * texels of gold, a stepped block from the seat): her nose's place and size, faceted as polygons in the cabin's frame.
 *
 * A pointed arch in section, the Helios lancet again: from the ridge a gentle upper facet, a steeper lower one to the
 * shoulder, a chamfer to the flank. Each facet turns its own way, so even a high sun lays a lit and a shaded side on the
 * nose and a band at every fold. Gold metal plating: a gilt spine on the ridge, an ivory lancet inlaid round it, the
 * plates' seams across with a bevel of light aft of each, a panel line down each lower facet, a crease of light along
 * the folds, a gilt lip at the crest; her livery on the chamfers (the plum of her flanks, her orange pinstripe).
 *
 * Built in her hull's frame round the helm's eye (x to starboard, y along her nose, z up; her hull texels, scale 1),
 * then turned into the cabin's (the view tipped down by the seat's tip). Her hull's own nose (BOW_CUT) is left out of
 * her hull from the seat while this is drawn in its place (game/seat.ts drawOwn).
 */
/** The box of her hull (texels from her pivot: x0, y0, z0, x1, y1, z1) the fine bow stands in for. */
const BOW_CUT = [-1.2, 4.6, -3.5, 1.2, 11.5, 3] as const;

const BOW_GOLD = 0xf2c14e, GOLD_D = 0xa8762c, GOLD_L = 0xffe08a, GOLD_M = 0xe0ac3e, BOW_IVORY = 0xfff1d0;
const PLUM = 0x6a4658, ORANGE = 0xf26725, INK = 0x2a1a22;

/** The helm's tip (game/seat.ts: the horizon a third of the way down an 80 degree view). */
const TIP = Math.atan((0.5 - 0.34) * 2 * Math.tan(40 * Math.PI / 180));
const cab = bowTransform(TIP);
/** A pixel's size at a cabin point, at rest at 480 x 270: lines a pixel wide wherever they are. */
const pix = (p: Vec): number => Math.hypot(p[0], p[1], p[2]) / F_REF;

function buildBow(): Model {
  const mesh: Model = [];
  // Stations along the nose: where it comes out from under the glare shield, and its crest, where her hull steps down
  // to the tip (past it the nose falls more steeply than the line of sight: the tip is not seen from the seat).
  const Y0 = 0.72, Y1 = 3.5;
  // The section (x, z): ridge, the upper fold, the shoulder, the flank.
  const R = -0.55, Mx = 0.3, Mz = -0.7, Sx = 0.66, Sz = -0.96, Ex = 1.0, Ez = -1.3;
  const seams = [1.32, 2.05, 2.75];
  const { facet, strip } = bowPlating(mesh, cab);
  /** A line across a facet at station y, a pixel or so wide however foreshortened (its width along the nose). */
  const across = (y: number, x: number, z: number): number => {
    const p = cab(x, y, z), w = pix(p);
    // (Seen end on, a band along the nose is foreshortened by the sight line's slope to it.)
    const k = Math.hypot(p[0], p[1], p[2]) / Math.max(0.05, Math.abs(p[1]) + 0.25 * p[2]);
    return 1.25 * w * Math.min(6, k);
  };
  // Convert pixel width to a fraction of the facet measured perpendicular to its projected edge.
  const alongEdge = (x: number, z: number, otherX: number, otherZ: number, y: number, pixels: number): number => {
    const p = cab(x, y, z), q = cab(otherX, y, otherZ), end = cab(x, y === Y0 ? Y1 : Y0, z);
    const dx = end[0] * p[2] / end[2] - p[0], dy = end[1] * p[2] / end[2] - p[1];
    const acrossX = q[0] * p[2] / q[2] - p[0], acrossY = q[1] * p[2] / q[2] - p[1];
    const span = Math.abs(dx * acrossY - dy * acrossX) / Math.hypot(dx, dy);
    const width = pixels * pix(p) * p[2] / Math.hypot(...p);
    return width * p[2] / (span * q[2] + width * (p[2] - q[2]));
  };
  const sections: [number, number, number, number, number][] = [
    // x0, z0, x1, z1, colour
    [0, R, Mx, Mz, BOW_GOLD], [Mx, Mz, Sx, Sz, GOLD_M], [Sx, Sz, Ex, Ez, PLUM],
  ];
  for (const s of [-1, 1]) {
    for (const [x0, z0, x1, z1, color] of sections) {
      facet(s, x0, z0, x1, z1, Y0, Y1, color);
      const chamfer = color === PLUM, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      // The plates' seams across, dark gilt (on the chamfer a darker plum), with a bevel of light aft of each.
      for (const y of seams) {
        const w = across(y, s * mx, mz);
        strip(s, x0, z0, x1, z1, 0, 1, y - w / 2, y + w / 2, chamfer ? INK : GOLD_D);
        strip(s, x0, z0, x1, z1, 0, 1, y - w * 1.5, y - w / 2, chamfer ? 0x8a6274 : GOLD_L);
      }
      // The crest's lip.
      const lw = across(Y1, s * mx, mz);
      strip(s, x0, z0, x1, z1, 0, 1, Y1 - lw, Y1, chamfer ? ORANGE : GOLD_L);
    }
    // A crease of light along the upper fold and the shoulder.
    for (const [x, z, xn, zn] of [[Mx, Mz, Sx, Sz], [Sx, Sz, Ex, Ez]] as const) {
      const w = pix(cab(x, 2, z)) * 1.1, len = Math.hypot(xn - x, zn - z);
      strip(s, x, z, xn, zn, 0, Math.min(0.5, w * 2.2 / len), Y0, Y1, GOLD_L);
    }
    // A panel line down each lower facet.
    strip(s, Mx, Mz, Sx, Sz, 0.55, 0.55 + 0.05, Y0, Y1 - 0.2, GOLD_D);
    // The shoulder line sits on the gold facet so the chamfer has room for both orange and plum.
    const shoulder = (y: number): number => 1 - alongEdge(Sx, Sz, Mx, Mz, y, 1.6);
    const orange = (y: number): number => alongEdge(Sx, Sz, Ex, Ez, y, 2.1);
    const flank = (y: number): number => 1 - alongEdge(Ex, Ez, Sx, Sz, y, 1.5);
    strip(s, Mx, Mz, Sx, Sz, shoulder(Y0), 1, Y0, Y1, INK, .008, shoulder(Y1), 1);
    strip(s, Sx, Sz, Ex, Ez, 0, orange(Y0), Y0, Y1, ORANGE, .008, 0, orange(Y1));
    strip(s, Sx, Sz, Ex, Ez, flank(Y0), 1, Y0, Y1, INK, .008, flank(Y1), 1);
    // The gilt spine on the ridge: its two halves, one each side (the light takes each its own way).
    strip(s, 0, R, Mx, Mz, 0, 0.07, Y0, Y1, s < 0 ? GOLD_L : GOLD_D, 0.006);
    // The ivory lancet inlaid round it: upright to 40% of the way, then closing to its point; under a gilt bead.
    const L0 = 1.55, L1 = 3.2, n = 6;
    const half = (k: number): number => (k < 0.4 ? 0.12 : 0.12 * Math.max(0, 1 - ((k - 0.4) / 0.6) ** 1.6)) / Mx;
    for (let i = 0; i < n; i++) {
      const ka = i / n, kb = (i + 1) / n, ya = L0 + (L1 - L0) * ka, yb = L0 + (L1 - L0) * kb;
      const bead = pix(cab(0, (ya + yb) / 2, R)) * 1.2 / Mx;
      strip(s, 0, R, Mx, Mz, 0.07, half(ka) + bead, ya, yb, GOLD_L, 0.004);
      if (half(ka) > 0.08) strip(s, 0, R, Mx, Mz, 0.07, half(ka), ya, yb, BOW_IVORY, 0.005);
    }
  }
  return mesh;
}

/**
 * Shade toward warm umber (red kept longest, blue lost first) under 1, toward warm white over it: the cabin's shade is
 * umber and amber-brown, never the world's night blue (render/color.ts shade), which turns tan grey and gold olive.
 */
function warmShade(c: number, f: number): number {
  // (Written by the local coding model, qwen3-coder-next, to this file's spec.)
  if (f === 1) return (c | 0xff000000) >>> 0;

  let r = c & 255;
  let g = (c >> 8) & 255;
  let b = (c >> 16) & 255;

  if (f < 1) {
    // Darken toward warm umber
    const f08 = f ** 0.8;
    const f10 = f ** 1.0;
    const f13 = f ** 1.3;
    r = Math.round(r * f08);
    g = Math.round(g * f10);
    b = Math.round(b * f13);

    // Mix 12% toward umber (52, 34, 20) scaled by (1 - f)
    const scale = 0.12 * (1 - f);
    r = r + (52 - r) * scale;
    g = g + (34 - g) * scale;
    b = b + (20 - b) * scale;
  } else {
    // Brighten toward warm white (255, 244, 222)
    const scale = Math.min(1, (f - 1) * 0.85);
    r = r + (255 - r) * scale;
    g = g + (244 - g) * scale;
    b = b + (222 - b) * scale;
  }

  // Clamp and return
  r = Math.min(255, Math.max(0, Math.round(r)));
  g = Math.min(255, Math.max(0, Math.round(g)));
  b = Math.min(255, Math.max(0, Math.round(b)));

  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
}

export const heliosFighter: CockpitDesign = {
  style: HELIOS_STYLE,
  pictureSize: [PIC_W, PIC_H],
  bowCut: BOW_CUT,
  build() {
    const cabin = buildHelios();
    buildInstruments(cabin);
    const plate = lipPlate(cabin, -1, -.80, .12);
    const jewels = [
      jewelLamp(cabin, plate, { label: 'PWR', ink: 5, sig: S_PWR }, -97.5, -87.5, 39, material),
      jewelLamp(cabin, plate, { label: 'ENG', ink: 6, sig: S_ENG }, -78.5, -68.5, 41, material),
      jewelLamp(cabin, plate, { label: 'JAM', ink: 7, sig: S_JAM }, -59.5, -49.5, 43, material),
    ];
    return {
      cabin,
      bow: buildBow(),
      bowNear: 1.8,
      controls: buildControls([1.17, -.70, .92], [-1.2, -.70, .92]),
      combiner: COMBINER_GLASS,
      projector: PROJECTOR,
      instruments: INSTRUMENTS,
      placards: PLACARDS.map(p => ({ ...p, ink: hex(0x3a2414), bevel: hex(0xe0bd80) })),
      jewels: jewels.map(j => ({ ...j, inkColor: hex(0xf0d8a0), bevel: hex(0x2a1a10) })),
      screenLights: SCREEN_LIGHTS.map(cabinScale),
      lampLights: LAMPS.map(cabinScale),
      statusLamps: [
        [hex(0x713926), hex(0x9edec8)], [hex(0x735334), hex(0xffd580)],
        [hex(0x754535), hex(0xff7f59)], [hex(0x789781), hex(0xffd580)],
      ],
      radar: { diameter: RADAR_D, ground: hex(0x21170c), grid: hex(0x865d38), mark: hex(0xffc66b), glass: hex(0x24180a) },
      displayOff: hex(DARK),
      light: { shade: shadeTable(warmShade), spill: hex(0xffc77b), sunRim: hex(0xfff0c8) },
    };
  },
};
