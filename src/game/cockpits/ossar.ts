import { hex, mix } from '../../render/color';
import type { Vec } from '../../render/mesh';
import { horizon } from '../../ui/cockpit/design';
import type { Style } from '../../ui/cockpit/kit';
import { S_ENG, S_JAM, S_PWR } from '../../ui/cockpit/sig';
import { C_FIGHTER, C_SHUTTLE, C_TRANSPORT } from '../races';
import { F_REF, FIRST_INSTRUMENT, PIC_H, PIC_W, RADAR_D, at, block, bowPlating, bowTransform,
  buildControls, combinerFrame, face, onQuad, instrumentWindow, jewelLamp, lamp, onPlane, pane,
  plane, radarDish, rect, rib, screenHousing, shadeTable, slab, strip, stud, vent,
  type CockpitDesign, type Instrument, type Model, type Placard, type Plane } from './kit';

const STEEL = 0x7e8079, EDGE = 0xa4aaa2, IRON = 0x424b4b, DARK = 0x202b2d;
const PANEL = 0x62665f, SEAM = 0x303838, OCHRE = 0xa78b4e, SAFETY = 0xe0ba54;
const TEAL = 0x39818a, CYAN = 0x4ad8e0;
const metal = { panel: PANEL, iron: IRON, bronze: IRON, gold: STEEL, gilt: EDGE, ivory: EDGE,
  bevel: EDGE, seam: SEAM, dark: DARK };
const style: Style = { ramp: [0x34302a, 0x544c42, 0x786c5e, 0x9a8e7e], trim: 0xc89a4a,
  glow: CYAN, screen: 0x08181a, motif: 'rivet', head: 'square' };

// The handle grips keep their leather. Repaint the shared hardware's brass rails as steel.
const controlPaint = (color: number): number => {
  switch (color) {
    case 0xd3a04d: return STEEL;
    case 0xf2c14e: return EDGE;
    case 0x725035: return IRON;
    case 0x2e2531: return DARK;
    default: return color;
  }
};

const light = {
  shade: shadeTable((color, level) => level < 1
    ? mix(hex(0x171d1c), color, level)
    : mix(color, hex(0xfff4db), Math.min(1, (level - 1) * .85))),
  spill: hex(0x81e0df), sunRim: hex(0xfff2ce),
};

type Point = readonly [x: number, y: number];
type Cut = CockpitDesign['bowCut'];

interface Hull {
  cls: number;
  /** Visor in rest-view pixels, and distance to its center pane. */
  visor: { width: number; top: number; sill: number; depth: number; posts: readonly number[]; gauge: number };
  /** Dash shoulders and their identification plates. */
  dash: { depth: number; left: number; right: number; chin: number; radar: Point; ann: Point; labels: readonly [string, string] };
  /** Push-arm section and stations in world units relative to the helm. */
  bow: { inner: number; outer: number; deck: number; root: number; tip: number; cap: number; cut: Cut };
}

const fighter: Hull = {
  cls: C_FIGHTER,
  visor: { width: 217, top: -112, sill: 28, depth: 2.05, posts: [-99, 99], gauge: 4 },
  dash: { depth: 1.6, left: -110, right: 105, chin: 73, radar: [-30, 95], ann: [32, 107], labels: ['PUSH ARM L', 'PUSH ARM R'] },
  bow: { inner: 1.49, outer: 4.43, deck: -.914, root: 1.1, tip: 5.48, cap: 2.6,
    cut: [-4.6, 5.95, -3.5, 4.6, 10.55, 1] },
};

const shuttle: Hull = {
  cls: C_SHUTTLE,
  visor: { width: 233, top: -118, sill: 32, depth: 2.65, posts: [-161, -82, 82, 164], gauge: 3 },
  dash: { depth: 1.72, left: -111, right: 103, chin: 79, radar: [1, 106], ann: [-32, 64], labels: ['CREW BUS', 'DOCKING'] },
  bow: { inner: 1.54, outer: 4.48, deck: -.963, root: 1.25, tip: 5.88, cap: 2.9,
    cut: [-4.6, 6.7, -3.5, 4.6, 11.55, 1] },
};

const transport: Hull = {
  cls: C_TRANSPORT,
  visor: { width: 220, top: -78, sill: 23, depth: 2.95, posts: [-106, 106], gauge: 7 },
  dash: { depth: 1.82, left: -110, right: 106, chin: 82, radar: [29, 96], ann: [-32, 96], labels: ['PORT PONTOON', 'CARGO LOCK'] },
  bow: { inner: 4.26, outer: 7.43, deck: -1.217, root: 1.65, tip: 8.5, cap: 5.12,
    cut: [-7.1, 9.35, -4.5, 7.1, 16, 2] },
};

const seen = (x: number, y: number, z: number): Vec => [z * x / F_REF, -z * y / F_REF, z];
const facing = (x: number, y: number, z: number, toe = 0, rake = 0): Plane => {
  const [a, b] = seen(x, y, z);
  return plane([a, b, z], [a + 1, b, z + toe], [a, b + 1, z + rake]);
};

function placard(mesh: Model, labels: Placard[], p: Plane, x: number, y: number, text: string): void {
  const w = text.length * 2 + 4;
  face(mesh, rect(p, x - w, y - 6, x + w, y + 6, .013), DARK);
  face(mesh, rect(p, x - w + 1, y + 4, x + w - 1, y + 5, .016), STEEL);
  labels.push({ at: onPlane(p, x, y, .018), text, ink: hex(0xd6ddca), bevel: hex(0x2b3938) });
}

function hazard(mesh: Model, q: Vec[], count: number): void {
  strip(mesh, q, 0, 1, 0, 1, DARK, .009);
  for (let i = 0; i < count; i++) {
    const u = i / count;
    face(mesh, [onQuad(q, u + .43 / count, 0, .014), onQuad(q, u + .9 / count, 0, .014),
      onQuad(q, u + .57 / count, 1, .014), onQuad(q, u + .1 / count, 1, .014)], SAFETY);
  }
}

/** Mirrored canopy strut whose inboard bevel and ochre trim mirror cleanly across the keel. */
function mirrorRib(mesh: Model, a: Vec, b: Vec, w: number, d: number, col: number, stripe = OCHRE): void {
  rib(mesh, a, b, w, d, col, stripe, [EDGE, DARK, IRON], STEEL);
  rib(mesh, [-b[0], b[1], b[2]], [-a[0], a[1], a[2]], w, d, col, stripe, [EDGE, DARK, IRON], STEEL);
}

const flip = ([x, y, z]: Vec): Vec => [-x, y, z];

/** Bolted corner gussets where chamfered Ossar canopy girders meet. */
function jointBlocks(mesh: Model, pts: readonly Vec[], d: number, w: number, h: number): void {
  for (const p of pts) {
    for (const s of p[0] === 0 ? [1] : [-1, 1]) {
      block(mesh, s * p[0], p[1], p[2] - d, w, h, .022, STEEL, IRON);
    }
  }
}

/** Shared forward coaming sill and recessed chin window between the two armoured dash pods. */
function chinGlazing(mesh: Model, hull: Hull, foot: Vec, sillZ: number, chinZ: number, chinX: number, w: number, d: number): Vec {
  const b = hull.visor.sill;
  const center = seen(0, b, sillZ);
  const cTop = seen(chinX, b, sillZ), cBot = seen(chinX, hull.dash.chin, chinZ);
  mirrorRib(mesh, foot, cTop, w * .92, d * .9, IRON, STEEL);
  pane(mesh, [flip(cTop), cTop, cBot, flip(cBot)], 0x6e9592, .06);
  mirrorRib(mesh, cBot, cTop, w * .72, d * .68, IRON, 0);
  rib(mesh, flip(cBot), cBot, w * .85, d * .75, IRON, STEEL, [EDGE, DARK, IRON], STEEL);
  return center;
}

/**
 * Ossar fighter: a strongly raked armoured combat canopy. Heavy chamfered A-pillars start low at the outer
 * dash corners and sweep up and in to meet at a bolted keystone ahead of the pilot, with wrap-around side
 * and overhead glazing and converging spine struts above.
 */
function fighterCanopy(mesh: Model, hull: Hull): void {
  const arch: Vec[] = [
    seen(192, 31, 2.34),
    seen(172, -16, 2.28),
    seen(98, -86, 2.12),
    seen(38, -122, 1.98),
    seen(0, -133, 1.92),
  ];
  const w = .056, d = .072;
  const center = chinGlazing(mesh, hull, arch[0], 2.42, 1.98, 50, w, d);
  const cTop = seen(50, hull.visor.sill, 2.42);
  const sideFoot = seen(325, 25, 1.52), sideWaist = seen(335, -80, 1.40);
  const roofSide = seen(235, -215, 1.16), roofCrown = seen(26, -210, 1.18), roofApex = seen(0, -220, 1.15);

  for (const s of [-1, 1]) {
    const m = (v: Vec): Vec => s > 0 ? v : flip(v);
    pane(mesh, [center, m(cTop), m(arch[0])], 0x76a8a4, .05);
    for (let i = 1; i < arch.length; i++) {
      pane(mesh, [center, m(arch[i - 1]), m(arch[i])], 0x76a8a4, i > 2 ? .038 : .048);
    }
    // Side and overhead wrap panes raking back over the pilot's head.
    pane(mesh, [m(sideFoot), m(arch[0]), m(arch[1])], 0x6c9694, .060);
    pane(mesh, [m(sideFoot), m(arch[1]), m(sideWaist)], 0x6c9694, .060);
    pane(mesh, [m(sideWaist), m(arch[1]), m(arch[2])], 0x729fa0, .050);
    pane(mesh, [m(sideWaist), m(arch[2]), m(roofSide)], 0x729fa0, .048);
    pane(mesh, [m(roofSide), m(arch[2]), m(arch[3])], 0x76a8a4, .042);
    pane(mesh, [m(roofSide), m(arch[3]), m(roofCrown)], 0x76a8a4, .042);
    pane(mesh, [m(roofCrown), m(arch[3]), arch[4]], 0x76a8a4, .040);
    pane(mesh, [m(roofCrown), arch[4], roofApex], 0x76a8a4, .040);
    // Hairline glint near the raked upper frame so the canopy slope reads subtly against dark sky.
    pane(mesh, [at(m(arch[3]), center, .055), at(m(arch[2]), center, .072),
      at(m(arch[2]), center, .078), at(m(arch[3]), center, .061)], 0x9cdde0, .08);
    // Far-aft canopy collar behind the overhead glass so extreme bank/lean never sees past the hull.
    const collar = [m(sideFoot), m(sideWaist), m(roofSide), m(roofCrown), roofApex];
    const aft = (v: Vec): Vec => [v[0] * .78, v[1] + .22, .48];
    for (let i = 1; i < collar.length; i++) {
      face(mesh, [collar[i - 1], collar[i], aft(collar[i]), aft(collar[i - 1])], i % 2 ? IRON : DARK);
    }
  }

  for (let i = 1; i < arch.length; i++) {
    mirrorRib(mesh, arch[i - 1], arch[i], w, d, i === 2 ? PANEL : STEEL, OCHRE);
  }
  // Side waist rails and upper canopy hoop struts converge forward and in toward the nose.
  mirrorRib(mesh, sideFoot, arch[0], .052, .068, IRON, STEEL);
  mirrorRib(mesh, sideWaist, arch[1], .044, .058, PANEL, OCHRE);
  mirrorRib(mesh, roofCrown, arch[3], .032, .044, IRON, STEEL);
  jointBlocks(mesh, arch.slice(1), d + .012, .038, .034);
}

/**
 * Ossar shuttle: a raked wrap-around multi-pane crew windscreen. A sloped armoured canopy brow curves
 * monotonically down from above the centre view to the sides, while both the inner V-mullions and the
 * heavy outer A-pillars sweep up and inward from the dash.
 */
function shuttleCanopy(mesh: Model, hull: Hull): void {
  const browApex = seen(0, -142, 1.80);
  const browInner = seen(52, -126, 1.88);
  const browOuter = seen(116, -98, 2.04);
  const browCheek = seen(182, -62, 1.82);
  const browSide = seen(275, -16, 1.50);
  const mullionFoot = seen(118, 34, 2.52);
  const outerKnee = seen(178, -8, 2.30);
  const outerFoot = seen(198, 35, 2.36);
  const sideFoot = seen(325, 28, 1.52);
  const w = .058, d = .076;
  const center = chinGlazing(mesh, hull, mullionFoot, 2.56, 2.06, 52, w * .86, d * .86);
  const cTop = seen(52, hull.visor.sill, 2.56);

  for (const s of [-1, 1]) {
    const m = (v: Vec): Vec => s > 0 ? v : flip(v);
    // Wide raked centre windscreen between the forward-sweeping inner V-mullions.
    pane(mesh, [center, m(cTop), m(mullionFoot)], 0x7cb0ac, .045);
    pane(mesh, [center, m(mullionFoot), m(browInner)], 0x7cb0ac, .044);
    pane(mesh, [center, m(browInner), browApex], 0x7cb0ac, .040);
    // Raked port and starboard cheek panes between the inner mullions and outer A-pillars.
    pane(mesh, [m(mullionFoot), m(outerFoot), m(outerKnee)], 0x74a3a0, .052);
    pane(mesh, [m(mullionFoot), m(outerKnee), m(browOuter)], 0x74a3a0, .050);
    pane(mesh, [m(mullionFoot), m(browOuter), m(browInner)], 0x74a3a0, .048);
    // Wrap-around side quarterlights beneath the downward-curving outer brow.
    pane(mesh, [m(outerFoot), m(sideFoot), m(browSide)], 0x689290, .062);
    pane(mesh, [m(outerFoot), m(browSide), m(browCheek)], 0x689290, .060);
    pane(mesh, [m(outerFoot), m(browCheek), m(outerKnee)], 0x6c9694, .058);
    pane(mesh, [m(outerKnee), m(browCheek), m(browOuter)], 0x6e9896, .055);
    pane(mesh, [at(m(browInner), center, .055), at(m(browOuter), m(mullionFoot), .070),
      at(m(browOuter), m(mullionFoot), .076), at(m(browInner), center, .061)], 0x9cdde0, .08);

    // Continuous sloped shuttle roof curving smoothly down around the sides with riveted seams.
    const brow = [browApex, m(browInner), m(browOuter), m(browCheek), m(browSide)];
    const up = (v: Vec): Vec => [v[0] * .92, v[1] + .55, v[2] * .52];
    for (let i = 1; i < brow.length; i++) {
      const plate = [brow[i - 1], brow[i], up(brow[i]), up(brow[i - 1])];
      face(mesh, plate, i % 2 ? PANEL : IRON);
      strip(mesh, plate, .05, .95, .06, .11, EDGE, .006);
      strip(mesh, plate, .48, .52, .12, .92, SEAM, .005);
      for (const u of [.25, .75]) stud(mesh, plate, u, .20, .016, STEEL);
    }
    face(mesh, [m(sideFoot), m(browSide), up(m(browSide)), [m(sideFoot)[0] * .85, m(sideFoot)[1], .55]], DARK);
  }

  mirrorRib(mesh, mullionFoot, outerFoot, w * .88, d * .88, IRON, STEEL);
  mirrorRib(mesh, sideFoot, outerFoot, .052, .068, IRON, STEEL);
  // Outer A-pillars and inner V-mullions all sweep up and inward toward the sloped brow crown.
  mirrorRib(mesh, outerFoot, outerKnee, w, d, STEEL, OCHRE);
  mirrorRib(mesh, outerKnee, browOuter, w, d, PANEL, OCHRE);
  mirrorRib(mesh, mullionFoot, browInner, .036, .052, PANEL, OCHRE);
  // Continuous downward-curving canopy brow from apex out to the side quarterlights.
  mirrorRib(mesh, browInner, browApex, w * .95, d * .95, STEEL, OCHRE);
  mirrorRib(mesh, browOuter, browInner, w * .95, d * .95, STEEL, OCHRE);
  mirrorRib(mesh, browCheek, browOuter, .050, .066, IRON, STEEL);
  mirrorRib(mesh, browSide, browCheek, .048, .064, IRON, STEEL);
  jointBlocks(mesh, [outerKnee, browOuter, browInner, browApex], d + .012, .040, .035);
}

/**
 * Ossar transport: heavy armoured push-freighter cab. Thick box-girder A-pillars start wide and low on the
 * dash and sweep strongly forward and inward into a peaked, sloped cab brow that curves smoothly down over
 * the side cargo quarterlights, framing the twin yellow push-arm pontoons below.
 */
function transportCanopy(mesh: Model, hull: Hull): void {
  const arch: Vec[] = [
    seen(198, 28, 2.52),
    seen(178, -10, 2.44),
    seen(122, -74, 2.18),
    seen(64, -112, 1.98),
    seen(24, -130, 1.88),
    seen(0, -137, 1.84),
  ];
  const browCheek = seen(188, -46, 1.84), browSide = seen(280, -8, 1.48);
  const sideFoot = seen(328, 24, 1.54);
  const w = .082, d = .110;
  const center = chinGlazing(mesh, hull, arch[0], 2.80, 2.18, 65, .070, .095);
  const cTop = seen(65, hull.visor.sill, 2.80);

  for (const s of [-1, 1]) {
    const m = (v: Vec): Vec => s > 0 ? v : flip(v);
    pane(mesh, [center, m(cTop), m(arch[0])], 0x7cb0ac, .048);
    for (let i = 1; i < arch.length; i++) {
      pane(mesh, [center, m(arch[i - 1]), m(arch[i])], 0x7cb0ac, i > 2 ? .040 : .048);
    }
    // Raked cargo side quarterlights beneath the downward-curving outer cab brow.
    pane(mesh, [m(arch[0]), m(sideFoot), m(browSide)], 0x66908e, .066);
    pane(mesh, [m(arch[0]), m(browSide), m(browCheek)], 0x66908e, .064);
    pane(mesh, [m(arch[0]), m(browCheek), m(arch[1])], 0x6a9492, .062);
    pane(mesh, [m(arch[1]), m(browCheek), m(arch[2])], 0x6e9896, .058);
    pane(mesh, [at(m(arch[3]), center, .055), at(m(arch[2]), center, .070),
      at(m(arch[2]), center, .076), at(m(arch[3]), center, .061)], 0x9cdde0, .08);

    // Heavy sloped freighter roof over the pilot, curving monotonically down around the sides.
    const brow = [arch[5], m(arch[4]), m(arch[3]), m(arch[2]), m(browCheek), m(browSide)];
    const up = (v: Vec): Vec => [v[0] * .90, v[1] + .62, v[2] * .48];
    for (let i = 1; i < brow.length; i++) {
      const plate = [brow[i - 1], brow[i], up(brow[i]), up(brow[i - 1])];
      face(mesh, plate, i % 2 ? IRON : PANEL);
      strip(mesh, plate, .04, .96, .05, .10, EDGE, .007);
      strip(mesh, plate, .48, .52, .11, .94, SEAM, .006);
      for (const u of [.22, .78]) stud(mesh, plate, u, .18, .019, EDGE);
    }
    face(mesh, [m(sideFoot), m(browSide), up(m(browSide)), [m(sideFoot)[0] * .85, m(sideFoot)[1], .55]], DARK);

    // Hazard-striped caution plate along the lower inner pillar web.
    const a = at(m(arch[1]), m(arch[2]), .12), b = at(m(arch[1]), m(arch[2]), .52);
    const inb = (p: Vec, k: number): Vec => [p[0] - s * k, p[1] - k * .55, p[2] - d - .005];
    hazard(mesh, [inb(a, .012), inb(b, .012), inb(b, .042), inb(a, .042)], 4);
  }

  mirrorRib(mesh, sideFoot, arch[0], .068, .090, IRON, STEEL);
  for (let i = 1; i < arch.length; i++) {
    mirrorRib(mesh, arch[i - 1], arch[i], i > 2 ? w * .92 : w, i > 2 ? d * .92 : d,
      i % 2 ? IRON : STEEL, i === 2 ? SAFETY : OCHRE);
  }
  mirrorRib(mesh, browCheek, arch[2], .064, .086, IRON, OCHRE);
  mirrorRib(mesh, browSide, browCheek, .060, .082, IRON, STEEL);
  jointBlocks(mesh, arch.slice(1), d + .014, .050, .044);
}

function canopy(mesh: Model, _labels: Placard[], hull: Hull): void {
  if (hull.cls === C_FIGHTER) fighterCanopy(mesh, hull);
  else if (hull.cls === C_SHUTTLE) shuttleCanopy(mesh, hull);
  else transportCanopy(mesh, hull);
}

function dashShell(mesh: Model, labels: Placard[], hull: Hull): void {
  const { depth: z, chin } = hull.dash;
  // Close the footwell behind both consoles so the hull cannot show through at full lean.
  face(mesh, [seen(-325, 130, 1.20), seen(325, 130, 1.20),
    seen(325, 215, 1.20), seen(-325, 215, 1.20)], IRON);
  for (const sign of [-1, 1]) {
    const shoulder = hull.cls === C_FIGHTER ? 30 : hull.cls === C_SHUTTLE ? 38 : 24;
    const top = [seen(sign * 71, shoulder + 12, z + .24), seen(sign * 98, shoulder, z + .26),
      seen(sign * 285, shoulder - 8, z + .19)];
    const edge = [seen(sign * 65, shoulder + 36, z - .14), seen(sign * 99, shoulder + 19, z - .14),
      seen(sign * 295, shoulder + 10, z - .17)];
    const bottom = [seen(sign * 65, 179, z - .29), seen(sign * 99, 179, z - .29), seen(sign * 295, 179, z - .32)];
    for (let i = 0; i < 2; i++) {
      const shelf = [top[i], top[i + 1], edge[i + 1], edge[i]];
      face(mesh, shelf, i === 0 ? STEEL : PANEL);
      face(mesh, [edge[i], edge[i + 1], bottom[i + 1], bottom[i]], i === 0 ? IRON : PANEL);
      if (i === 1) {
        // Paint only the lip so the warning band follows the folded dash.
        const paint = [edge[i], edge[i + 1], ...[edge[i + 1], edge[i]].map(([x, y, d]): Vec => [x, y - .039, d - .004])];
        hazard(mesh, paint, hull.cls === C_TRANSPORT ? 12 : 9);
        for (const u of [.07, .35, .68, .92]) stud(mesh, shelf, u, .55, .018, EDGE);
      }
    }
    face(mesh, [top[0], edge[0], bottom[0], seen(sign * 70, 179, z + .24)], DARK);
  }
  const sill = facing(0, chin + 30, z - .07, 0, .16);
  const bar = rect(sill, -84, chin + 19, 84, 157, 0);
  slab(mesh, bar, rect(sill, -84, chin + 19, 84, 157, -.22), IRON, metal);
  for (const u of [.07, .17, .83, .93]) stud(mesh, bar, u, .30, .019, EDGE);
  if (hull.cls !== C_FIGHTER) {
    // A separate service console below the starboard quarterlight or cargo visor.
    const service = facing(207, 56, 1.47, -.20, .30);
    const panel = rect(service, 179, 35, 256, 83, 0);
    slab(mesh, panel, rect(service, 179, 35, 256, 83, -.32), STEEL, metal);
    placard(mesh, labels, service, 207, 41, hull.cls === C_SHUTTLE ? 'CABIN' : 'HOIST');
    const inset = rect(service, 185, 51, 250, 76, .01);
    face(mesh, inset, DARK);
    if (hull.cls === C_SHUTTLE) {
      vent(mesh, inset, .14, .80, .19, 4, .16, .07, STEEL, .008);
    } else {
      for (let i = 0; i < 4; i++) {
        strip(mesh, inset, .13 + i * .2, .25 + i * .2, .2, .46, i === 2 ? OCHRE : TEAL);
        strip(mesh, inset, .13 + i * .2, .25 + i * .2, .59, .78, STEEL);
      }
    }
  }
}

function displays(mesh: Model, labels: Placard[], hull: Hull): Vec[] {
  const lights: Vec[] = [];
  for (const sign of [-1, 1]) {
    const x = sign < 0 ? hull.dash.left : hull.dash.right;
    const [cx, cy, z] = seen(x, hull.cls === C_TRANSPORT ? 73 : 65, 1.50);
    const p = (u: number, v: number, d: number): Vec =>
      [cx + sign * u, cy - v * .90, z - u * .14 - v * .20 + d];
    screenHousing(mesh, p, sign < 0 ? 0 : 1, [.43, .30], metal);
    lights.push(p(0, 0, -.17));
    const bezel = facing(x, 116, z - .22, -sign * .14, .27);
    const badge = rect(bezel, x - 35, 109, x + 35, 124, 0);
    slab(mesh, badge, rect(bezel, x - 35, 109, x + 35, 124, -.11), STEEL, metal);
    placard(mesh, labels, bezel, x, 117, hull.dash.labels[sign < 0 ? 0 : 1]);
  }

  const [rx, ry] = hull.dash.radar;
  const r = facing(rx, ry, 1.09, rx < 0 ? .06 : -.06, .30);
  const ring = (radius: number, lift: number): Vec[] => Array.from({ length: 12 }, (_, i) => {
    const a = Math.PI / 6 * (i + .5);
    return onPlane(r, rx + Math.cos(a) * radius, ry + Math.sin(a) * radius, lift);
  });
  radarDish(mesh, ring(29, .04), ring(27, 0), ring(24, .006), rect(r, rx - 24, ry - 24, rx + 24, ry + 24, 0),
    [STEEL, IRON, PANEL], [EDGE, STEEL, IRON]);
  lights.push(onPlane(r, rx, ry, .01));
  return lights;
}

function sight(mesh: Model, hull: Hull): { glass: Vec[]; projector: Vec } {
  const z = hull.cls === C_FIGHTER ? 1.76 : 1.95;
  const P = facing(0, -44, z, 0, .12);
  const corners: Point[] = [[-51, -15], [51, -15], [51, -62], [37, -77], [-37, -77], [-51, -62]];
  const glass = corners.map(([x, y]) => onPlane(P, x, y));
  combinerFrame(mesh, glass, (x, y) => onPlane(P, x * F_REF, -y * F_REF), EDGE, IRON);
  const py = hull.visor.sill + 3;
  const projector = seen(0, py, hull.visor.depth - .24);
  block(mesh, 0, projector[1] - .031, projector[2] + .05, .26, .057, .097, PANEL, IRON);
  for (const sign of [-1, 1]) {
    const a = seen(sign * 27, py + 2, projector[2] + .04);
    const b = onPlane(P, sign * 49, -15);
    rib(mesh, a, b, .019, .035, STEEL, 0, [IRON, DARK, EDGE], STEEL);
  }
  return { glass, projector };
}

function fineBow(hull: Hull): Model {
  const mesh: Model = [];
  const { inner, outer, deck, root, tip, cap } = hull.bow;
  const cab = bowTransform(Math.atan((.5 - horizon(hull.cls)) * 2 * Math.tan(40 * Math.PI / 180)));
  const plating = bowPlating(mesh, cab);
  const bevel = hull.cls === C_TRANSPORT ? .41 : .30;
  const sections = [
    [inner, deck - .28, inner + bevel, deck, 0x267d8b],
    [inner + bevel, deck, outer - bevel, deck, CYAN],
    [outer - bevel, deck, outer, deck - .27, 0x24a5b4],
    [outer, deck - .27, outer + .02, deck - 1.1, 0x267181],
  ];
  for (const sign of [-1, 1]) {
    for (const [x0, z0, x1, z1, paint] of sections) {
      plating.facet(sign, x0, z0, x1, z1, root, cap, paint);
      plating.facet(sign, x0, z0, x1, z1, cap, tip, paint === CYAN ? 0xffdc4f : 0xc9a441);
      for (const y of [root + .65, cap, tip - .19]) {
        plating.strip(sign, x0, z0, x1, z1, 0, 1, y - .07, y, 0x273f40);
      }
      plating.strip(sign, x0, z0, x1, z1, .12, .18, root, cap - .06, 0x9ddfde);
      if (paint === CYAN) {
        // Bolt-on yellow wear plates leave a seam between the shoe and the outer jaw.
        plating.strip(sign, x0, z0, x1, z1, .64, .674, cap + .04, tip - .08, 0x655b32);
        plating.strip(sign, x0, z0, x1, z1, .675, .712, cap + .04, tip - .08, 0xffee91);
      }
    }
    const tipFace = sections.map(([x, height]) => cab(sign * x, tip, height));
    tipFace.push(cab(sign * outer, tip, deck - 1.1), cab(sign * inner, tip, deck - 1.1));
    face(mesh, tipFace, 0xb89c3b);
  }
  return mesh;
}

function design(hull: Hull): CockpitDesign {
  return {
    style, pictureSize: [PIC_W, PIC_H], bowCut: hull.bow.cut,
    build() {
      const cabin: Model = [], placards: Placard[] = [];
      canopy(cabin, placards, hull);
      dashShell(cabin, placards, hull);
      const screenLights = displays(cabin, placards, hull);
      const { glass, projector } = sight(cabin, hull);
      const { left, right, ann, radar } = hull.dash;
      const instruments: Instrument[] = [
        { kind: 'ann', w: 50, h: 15, x: ann[0], y: ann[1] },
        { kind: 'arm', w: 40, h: 15, x: left - 28, y: 15, ground: 0x102226 },
        { kind: 'nav', w: 30, h: 30, x: right + 57, y: 9 },
        { kind: 'strip', w: 52, h: 5, x: right - 2, y: 23 },
      ];
      for (const [i, ins] of instruments.entries()) {
        const depth = i === 0 ? 1.24 : 1.34;
        const p = facing(ins.x, ins.y, depth, i === 0 ? 0 : -Math.sign(ins.x) * .15, .19);
        const w = ins.w / 2 + 6, h = ins.h / 2 + 5;
        slab(cabin, rect(p, ins.x - w, ins.y - h, ins.x + w, ins.y + h, 0),
          rect(p, ins.x - w, ins.y - h, ins.x + w, ins.y + h + 4, -.22), PANEL, metal);
        instrumentWindow(cabin, p, ins, FIRST_INSTRUMENT + i, metal, ins.kind === 'strip' ? 1 : 2);
      }
      const jewelPanel = facing(-83, 23, 1.34, .15, .19);
      slab(cabin, rect(jewelPanel, -112, 14, -57, 31, 0), rect(jewelPanel, -112, 14, -57, 38, -.24), IRON, metal);
      const jewels = ([['PWR', S_PWR], ['ENG', S_ENG], ['JAM', S_JAM]] as const).map(([label, sig], i) =>
        ({ ...jewelLamp(cabin, jewelPanel, { label, ink: 5 + i, sig }, -108 + i * 17, -99 + i * 17, 24, metal),
          inkColor: hex(0xbbd1c7), bevel: hex(DARK) }));
      const [rx, ry] = radar;
      const status = facing(rx, ry - 27, 1.14, 0, .30);
      const badge = rect(status, rx - 24, ry - 31, rx + 24, ry - 23, 0);
      slab(cabin, badge, rect(status, rx - 24, ry - 31, rx + 24, ry - 17, -.10), IRON, metal);
      const lampLights = [-18, -6, 6, 18].map((x, i) => {
        const p = onPlane(status, x + rx, ry - 27, .014);
        lamp(cabin, p, [.026, .011, .012], IRON, STEEL, i + 1);
        return p;
      });
      return {
        cabin, instruments, placards, jewels, screenLights, lampLights, light,
        controls: buildControls([1.365, -.815, 1.07], [-1.405, -.797, 1.07], controlPaint),
        combiner: glass, projector, bow: fineBow(hull), bowNear: 2.4,
        statusLamps: [
          [hex(0x334f4a), hex(0x8bf6da)], [hex(0x514534), hex(0xffd15b)],
          [hex(0x593c31), hex(0xff7950)], [hex(0x344f50), hex(0x8de6e5)],
        ],
        radar: { diameter: RADAR_D, ground: hex(0x0c2426), grid: hex(0x316268), mark: hex(0x64f0ee), glass: hex(0x0e2628) },
        displayOff: hex(DARK),
      };
    },
  };
}

export const ossarFighter = design(fighter);
export const ossarShuttle = design(shuttle);
export const ossarTransport = design(transport);
