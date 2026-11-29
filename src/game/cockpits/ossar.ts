import { hex, mix } from '../../render/color';
import type { Vec } from '../../render/mesh';
import { horizon } from '../../ui/cockpit/design';
import type { Style } from '../../ui/cockpit/kit';
import { S_ENG, S_JAM, S_PWR } from '../../ui/cockpit/sig';
import { C_FIGHTER, C_SHUTTLE, C_TRANSPORT } from '../races';
import { F_REF, FIRST_INSTRUMENT, PIC_H, PIC_W, RADAR_D, block, bowPlating, bowTransform,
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

function canopy(mesh: Model, labels: Placard[], hull: Hull): void {
  if (hull.cls === C_FIGHTER) fighterCanopy(mesh, labels, hull);
  else if (hull.cls === C_SHUTTLE) shuttleCanopy(mesh, labels, hull);
  else transportCanopy(mesh, labels, hull);
}

function fighterCanopy(mesh: Model, _labels: Placard[], hull: Hull): void {
  const p = (x: number, y: number, z: number) => seen(x, y, z);
  const b = hull.visor.sill; // 28
  
  // Forward dash / coaming points
  const dcl = p(-50, b, 2.3);
  const dcr = p(50, b, 2.3);
  const dll = p(-115, b, 2.1);
  const drr = p(115, b, 2.1);
  const dsl = p(-185, b + 4, 1.85);
  const dsr = p(185, b + 4, 1.85);

  // Overhead canopy bow points (above rest view top at center, curving down at sides)
  const ocl = p(-60, -145, 1.25);
  const ocr = p(60, -145, 1.25);
  const oml = p(-105, -125, 1.20);
  const omr = p(105, -125, 1.20);
  const owl = p(-160, -85, 1.15);
  const owr = p(160, -85, 1.15);

  // Roof points behind the bow (over the pilot's head)
  const rcl = p(-60, -165, 0.95);
  const rcr = p(60, -165, 0.95);
  const rwl = p(-160, -135, 0.90);
  const rwr = p(160, -135, 0.90);

  // Chin window opening (between dash consoles, framing mass driver / inner bow)
  const cbl = p(-50, hull.dash.chin, 1.95);
  const cbr = p(50, hull.dash.chin, 1.95);

  // Panes
  // Main forward center pane: seamless bubble/wrap canopy, wide open combat view
  pane(mesh, [dll, drr, ocr, ocl], 0x86b5b0, 0.045);
  // Forward chamfer panes
  pane(mesh, [p(-155, b, 1.95), dll, ocl, oml], 0x86b5b0, 0.045);
  pane(mesh, [drr, p(155, b, 1.95), omr, ocr], 0x86b5b0, 0.045);
  // Side wrap panes
  pane(mesh, [dsl, p(-155, b, 1.95), oml, owl], 0x7da4a0, 0.055);
  pane(mesh, [p(155, b, 1.95), dsr, owr, omr], 0x7da4a0, 0.055);
  // Chin window pane
  pane(mesh, [dcl, dcr, cbr, cbl], 0x6e9592, 0.06);

  // Solid roof plating over pilot's head
  face(mesh, [ocl, ocr, rcr, rcl], IRON);
  face(mesh, [oml, ocl, rcl, rwl], DARK);
  face(mesh, [ocr, omr, rwr, rcr], DARK);
  for (const u of [.25, .5, .75]) {
    stud(mesh, [ocl, ocr, rcr, rcl], u, .15, .016, STEEL);
  }

  // Main raked A-pillars: diagonal from outer dash corners up-back to overhead bow
  rib(mesh, dll, ocl, 0.048, 0.068, PANEL, OCHRE, [IRON, DARK, EDGE], STEEL);
  rib(mesh, drr, ocr, 0.048, 0.068, PANEL, OCHRE, [IRON, DARK, EDGE], STEEL);
  rib(mesh, ocl, oml, 0.042, 0.060, STEEL, OCHRE, [IRON, DARK, EDGE], STEEL);
  rib(mesh, ocr, omr, 0.042, 0.060, STEEL, OCHRE, [IRON, DARK, EDGE], STEEL);
  rib(mesh, oml, owl, 0.040, 0.058, PANEL, STEEL, [IRON, DARK, EDGE], STEEL);
  rib(mesh, omr, owr, 0.040, 0.058, PANEL, STEEL, [IRON, DARK, EDGE], STEEL);

  // Dash sills
  rib(mesh, dll, dcl, 0.045, 0.065, IRON, STEEL, [DARK, STEEL, EDGE], STEEL);
  rib(mesh, dcr, drr, 0.045, 0.065, IRON, STEEL, [DARK, STEEL, EDGE], STEEL);
  rib(mesh, dcl, cbl, 0.035, 0.045, IRON, 0, [DARK, STEEL, EDGE], STEEL);
  rib(mesh, dcr, cbr, 0.035, 0.045, IRON, 0, [DARK, STEEL, EDGE], STEEL);
  rib(mesh, cbl, cbr, 0.040, 0.050, IRON, STEEL, [DARK, STEEL, EDGE], STEEL);

  // Overhead transom / arch across roof (above screen at y=-145)
  rib(mesh, ocl, ocr, 0.048, 0.068, STEEL, OCHRE, [IRON, DARK, EDGE], STEEL);
}

function shuttleCanopy(mesh: Model, _labels: Placard[], hull: Hull): void {
  const p = (x: number, y: number, z: number) => seen(x, y, z);
  const b = hull.visor.sill; // 32
  
  // Forward dash sill points (wider roomier cab)
  const dcl = p(-55, b, 2.5);
  const dcr = p(55, b, 2.5);
  const dll = p(-135, b, 2.2);
  const drr = p(135, b, 2.2);
  const dsl = p(-215, b + 4, 1.85);
  const dsr = p(215, b + 4, 1.85);

  // Overhead brow / roof points
  const ocl = p(-45, -144, 1.35);
  const ocr = p(45, -144, 1.35);
  const oml = p(-110, -130, 1.25);
  const omr = p(110, -130, 1.25);
  const owl = p(-175, -90, 1.20);
  const owr = p(175, -90, 1.20);

  // Roof points behind the brow
  const rcl = p(-45, -165, 0.95);
  const rcr = p(45, -165, 0.95);
  const rwl = p(-175, -145, 0.90);
  const rwr = p(175, -145, 0.90);

  // Chin docking window
  const cbl = p(-52, hull.dash.chin, 2.05);
  const cbr = p(52, hull.dash.chin, 2.05);

  // Panes
  // Center windscreen
  pane(mesh, [dcl, dcr, ocr, ocl], 0x86b5b0, 0.045);
  // Port / starboard forward windscreens
  pane(mesh, [dll, dcl, ocl, oml], 0x86b5b0, 0.045);
  pane(mesh, [dcr, drr, omr, ocr], 0x86b5b0, 0.045);
  // Side quarterlights
  pane(mesh, [dll, oml, owl, p(-175, b, 1.95)], 0x7da4a0, 0.055);
  pane(mesh, [drr, p(175, b, 1.95), owr, omr], 0x7da4a0, 0.055);
  pane(mesh, [p(-175, b, 1.95), owl, p(-205, -45, 1.45), dsl], 0x7da4a0, 0.065);
  pane(mesh, [drr, dsr, p(205, -45, 1.45), owr], 0x7da4a0, 0.065);
  // Chin window
  pane(mesh, [dcl, dcr, cbr, cbl], 0x6e9592, 0.06);

  // Solid roof plating
  face(mesh, [ocl, ocr, rcr, rcl], IRON);
  face(mesh, [oml, ocl, rcl, rwl], DARK);
  face(mesh, [ocr, omr, rwr, rcr], DARK);
  for (const u of [.2, .4, .6, .8]) {
    stud(mesh, [ocl, ocr, rcr, rcl], u, .2, .016, STEEL);
  }

  // Ribs
  rib(mesh, dcl, ocl, 0.045, 0.065, PANEL, OCHRE, [IRON, DARK, EDGE], STEEL);
  rib(mesh, dcr, ocr, 0.045, 0.065, PANEL, OCHRE, [IRON, DARK, EDGE], STEEL);
  rib(mesh, dll, oml, 0.045, 0.065, PANEL, OCHRE, [IRON, DARK, EDGE], STEEL);
  rib(mesh, drr, omr, 0.045, 0.065, PANEL, OCHRE, [IRON, DARK, EDGE], STEEL);
  rib(mesh, oml, owl, 0.045, 0.065, PANEL, OCHRE, [IRON, DARK, EDGE], STEEL);
  rib(mesh, omr, owr, 0.045, 0.065, PANEL, OCHRE, [IRON, DARK, EDGE], STEEL);

  // Overhead brow (above screen at center y=-144, curving down at sides)
  rib(mesh, ocl, ocr, 0.050, 0.075, STEEL, OCHRE, [IRON, DARK, EDGE], STEEL);
  rib(mesh, ocl, oml, 0.048, 0.070, STEEL, OCHRE, [IRON, DARK, EDGE], STEEL);
  rib(mesh, ocr, omr, 0.048, 0.070, STEEL, OCHRE, [IRON, DARK, EDGE], STEEL);

  // Sills
  rib(mesh, dll, dcl, 0.050, 0.075, IRON, STEEL, [DARK, STEEL, EDGE], STEEL);
  rib(mesh, dcr, drr, 0.050, 0.075, IRON, STEEL, [DARK, STEEL, EDGE], STEEL);
  rib(mesh, dcl, cbl, 0.038, 0.050, IRON, 0, [DARK, STEEL, EDGE], STEEL);
  rib(mesh, dcr, cbr, 0.038, 0.050, IRON, 0, [DARK, STEEL, EDGE], STEEL);
  rib(mesh, cbl, cbr, 0.045, 0.055, IRON, STEEL, [DARK, STEEL, EDGE], STEEL);
}

function transportCanopy(mesh: Model, _labels: Placard[], hull: Hull): void {
  const p = (x: number, y: number, z: number) => seen(x, y, z);
  const b = hull.visor.sill; // 23
  
  // Heavy freighter cab: two massive reinforced A-pillars framing a wide cargo view
  const dcl = p(-65, b, 2.7);
  const dcr = p(65, b, 2.7);
  const dpl = p(-105, b, 2.5);
  const dpr = p(105, b, 2.5);
  const dsl = p(-215, b + 4, 1.85);
  const dsr = p(215, b + 4, 1.85);

  // Overhead brow (heavy cab roof, above screen at center y=-142)
  const ocl = p(-45, -142, 1.35);
  const ocr = p(45, -142, 1.35);
  const opl = p(-85, -135, 1.30);
  const opr = p(85, -135, 1.30);
  const owl = p(-180, -90, 1.20);
  const owr = p(180, -90, 1.20);

  // Roof points behind brow
  const rcl = p(-45, -165, 0.95);
  const rcr = p(45, -165, 0.95);
  const rwl = p(-180, -135, 0.90);
  const rwr = p(180, -135, 0.90);

  // Massive cargo chin window between pontoons
  const cbl = p(-65, hull.dash.chin, 2.15);
  const cbr = p(65, hull.dash.chin, 2.15);

  // Panes
  // Wide forward central cargo windshield
  pane(mesh, [dpl, dpr, opr, opl], 0x86b5b0, 0.045);
  // Port / starboard cargo quarterlights
  pane(mesh, [dsl, dpl, opl, owl], 0x7da4a0, 0.055);
  pane(mesh, [dpr, dsr, owr, opr], 0x7da4a0, 0.055);
  // Chin window pane looking down between the pontoons
  pane(mesh, [dcl, dcr, cbr, cbl], 0x6e9592, 0.06);

  // Heavy steel cab roof with studs
  face(mesh, [ocl, ocr, rcr, rcl], IRON);
  face(mesh, [opl, ocl, rcl, rwl], DARK);
  face(mesh, [ocr, opr, rwr, rcr], DARK);
  for (const u of [.15, .35, .5, .65, .85]) {
    stud(mesh, [ocl, ocr, rcr, rcl], u, .22, .020, EDGE);
  }

  // Heavy gauge ribs (gauge: 7) - two thick reinforced pillars
  rib(mesh, dpl, opl, 0.075, 0.115, IRON, OCHRE, [STEEL, DARK, EDGE], STEEL);
  rib(mesh, dpr, opr, 0.075, 0.115, IRON, OCHRE, [STEEL, DARK, EDGE], STEEL);
  rib(mesh, opl, owl, 0.065, 0.095, IRON, OCHRE, [STEEL, DARK, EDGE], STEEL);
  rib(mesh, opr, owr, 0.065, 0.095, IRON, OCHRE, [STEEL, DARK, EDGE], STEEL);

  // Overhead brow arch (above screen at center y=-142, curving down at sides)
  rib(mesh, opl, opr, 0.080, 0.120, STEEL, OCHRE, [IRON, DARK, EDGE], STEEL);

  // Corner gusset plates on the heavy pillars (heavy industrial reinforcement)
  face(mesh, [opl, p(-65, -135, 1.30), p(-80, -118, 1.30)], STEEL);
  face(mesh, [opr, p(80, -118, 1.30), p(65, -135, 1.30)], STEEL);

  // Sills with hazard striping
  rib(mesh, dpl, dcl, 0.075, 0.110, IRON, STEEL, [DARK, STEEL, EDGE], STEEL);
  rib(mesh, dcr, dpr, 0.075, 0.110, IRON, STEEL, [DARK, STEEL, EDGE], STEEL);
  rib(mesh, dcl, cbl, 0.055, 0.075, IRON, 0, [DARK, STEEL, EDGE], STEEL);
  rib(mesh, dcr, cbr, 0.055, 0.075, IRON, 0, [DARK, STEEL, EDGE], STEEL);
  rib(mesh, cbl, cbr, 0.065, 0.085, IRON, STEEL, [DARK, STEEL, EDGE], STEEL);

  // Overhead utility grab rail across cab ceiling
  rib(mesh, p(-95, -115, 1.25), p(95, -115, 1.25), 0.025, 0.025, STEEL, 0, [IRON, DARK, EDGE], STEEL);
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
