import { hex, shade } from '../../render/color';
import type { Vec } from '../../render/mesh';
import { S_ENG, S_JAM, S_PWR } from '../../ui/cockpit/sig';
import { at, block, bowTransform, buildControls, combinerFrame, face, FIRST_INSTRUMENT, F_REF,
  instrumentWindow, jewelLamp, join, lamp, onPlane, onQuad, pane, PIC_H, PIC_W, plane, radarDish,
  rect, rib, screenHousing, shadeTable, slab, strip, stud, vent,
  type CockpitDesign, type Instrument, type Model, type Placard, type Plane } from './kit';

const DARK = 0x101d37, BLUE = 0x395e9c, STEEL = 0x6586b3, EDGE = 0xb4cef4;
const IRON = 0x253c66, SEAM = 0x172944, CYAN = 0x81f1ff, AMBER = 0xffc66e;
const metal = { panel: BLUE, iron: IRON, bronze: 0x304e7a, gold: STEEL, gilt: EDGE,
  ivory: 0x8ba9d4, bevel: EDGE, seam: SEAM, dark: DARK };
const style: CockpitDesign['style'] = {
  ramp: [0x142240, 0x23406e, 0x3e64a6, 0x7eaaf4], trim: 0xd8ecff,
  glow: 0x6ff3ff, screen: 0x061226, motif: 'facet', head: 'diamond',
};
const kaelosShade = shadeTable(shade);
const HARDWARE: Readonly<Record<number, number>> = {
  0xd3a04d: STEEL, 0xf2c14e: EDGE, 0x725035: IRON, 0x2e2531: DARK,
};

// Lay out the glass and furniture at the rest eye, with depth at each break in the metal.
const point = (x: number, y: number, z: number): Vec => [x * z / F_REF, -y * z / F_REF, z];
const flat = (z: number): Plane => plane([0, 0, z], [1, 0, z], [0, 1, z]);
const frame = (m: Model, a: Vec, b: Vec, w: number, d: number, c = BLUE, trim = EDGE): void =>
  rib(m, a, b, w, d, c, trim, [STEEL, IRON, DARK], IRON);

interface Seat {
  hull: 'fighter' | 'shuttle' | 'transport';
  crown: number;
  width: number;
  gauge: number;
  sill: number;
  screenX: number;
  screenY: number;
  screenZ: number;
  instrumentZ: number;
  helm: readonly [number, number];
  bow: readonly (readonly [y: number, halfWidth: number, ridge: number, shoulder: number])[];
  cut: CockpitDesign['bowCut'];
}

function canopy(m: Model, s: Seat): void {
  const cargo = s.hull === 'transport', two = s.hull === 'shuttle';
  const roof = point(0, -165, 1.36);
  const notchY = two ? -88 : cargo ? -82 : -96;
  const notch = point(0, notchY, 2.55);
  face(m, [point(0, -250, 1.18), point(170, -195, 1.25), roof], IRON);
  face(m, [point(0, -250, 1.18), roof, point(-170, -195, 1.25)], IRON);
  if (cargo) {
    frame(m, point(-255, -145, 1.65), point(255, -145, 1.65), .072, .10, IRON, STEEL);
    pane(m, [point(-160, -148, 1.65), point(160, -148, 1.65), point(110, -185, 1.36), point(-110, -185, 1.36)], 0x6b9fd2, .05);
  }
  for (const side of [-1, 1]) {
    const p = (x: number, y: number, z: number): Vec => point(side * x, y, z);
    const crownX = two ? 118 : cargo ? 104 : 94;
    const crownY = two ? -145 : cargo ? -142 : -148;
    const crown = p(crownX, crownY, 2.40);
    const eaveX = two ? 192 : cargo ? 180 : 172;
    const eaveY = two ? -116 : cargo ? -112 : -118;
    const eave = p(eaveX, eaveY, 2.22);
    const shX = two ? 245 : cargo ? 232 : 224;
    const shY = two ? -42 : cargo ? -38 : -46;
    const shoulder = p(shX, shY, 1.95);
    const lowX = two ? 272 : cargo ? 262 : 256;
    const lowY = two ? 22 : cargo ? 24 : 18;
    const shoulderLow = p(lowX, lowY, 1.75);
    const rootX = two ? 200 : cargo ? 185 : 172;
    const root = p(rootX, 56, 2.39);
    const sill = p(0, s.sill - 32, 2.55);
    const base = p(0, 168, 2.48);
    face(m, [sill, p(88, s.sill - 38, 2.49), p(96, 159, 2.28)], DARK);
    face(m, [sill, p(96, 159, 2.28), base], IRON);

    face(m, [roof, p(170, -195, 1.25), eave], IRON);
    face(m, [roof, eave, crown], BLUE);
    face(m, [p(170, -195, 1.25), p(300, -178, 1.15), shoulder], BLUE);
    face(m, [p(170, -195, 1.25), shoulder, eave], STEEL);
    face(m, [p(300, -178, 1.15), p(307, 50, 1.18), shoulderLow], IRON);
    face(m, [p(300, -178, 1.15), shoulderLow, shoulder], IRON);
    face(m, [roof, crown, notch], cargo ? STEEL : BLUE);
    // Let the clear forward pane show through. Its tint is strongest along the angled edge.
    pane(m, [notch, crown, at(crown, root, .15), at(notch, root, .15)], 0x97cdff, .052);
    pane(m, [crown, eave, shoulder], 0x6b9fd2, .065);
    pane(m, [crown, shoulder, root], 0x6b9fd2, .065);
    pane(m, [shoulder, shoulderLow, root], 0x6b9fd2, .065);
    pane(m, [shoulderLow, p(shX + 22, 71, 1.72), root], 0x80bbf4, .068);

    frame(m, notch, crown, s.gauge * .73, .05);
    frame(m, crown, eave, s.gauge, .075);
    frame(m, eave, shoulder, s.gauge, .071);
    frame(m, crown, root, s.gauge, .09);
    frame(m, root, shoulderLow, s.gauge * .84, .075);
    frame(m, root, p(shX + 14, 77, 1.72), s.gauge * 1.18, .08);
    for (const [x, y, z] of [crown, root, eave]) {
      block(m, x, y, z - .095, s.gauge * 1.13, s.gauge * .67, .019, STEEL, IRON);
      block(m, x, y, z - .117, .015, .014, .006, EDGE, BLUE);
    }
    if (two) frame(m, eave, p(232, 68, 1.85), .028, .054, STEEL);
    if (cargo) {
      // Load-bearing freighter cab mullions: diagonal frame brace from crown to dash.
      frame(m, crown, p(136, 54, 2.42), s.gauge * .85, .08, IRON, STEEL);
      face(m, [p(70, -142, 2.22), p(155, -142, 2.23), p(175, -145, 1.9)], BLUE);
    }
  }
}

function dashShell(m: Model, side: number, s: Seat): void {
  const p = (x: number, y: number, z: number): Vec => point(side * x, y, z);
  const well = p(0, s.sill, 2.30), shoulder = p(97, s.sill - 23, 1.98);
  const wing = p(255, s.sill - (s.hull === 'fighter' ? 62 : 45), s.hull === 'shuttle' ? 1.72 : 1.53);
  const rail = p(0, 135, 1.49), edge = p(100, 144, 1.32), end = p(268, 142, 1.05);
  face(m, [well, shoulder, edge], IRON);
  face(m, [well, edge, rail], DARK);
  face(m, [shoulder, wing, edge], STEEL);
  face(m, [wing, end, edge], s.hull === 'transport' ? IRON : BLUE);
  face(m, [rail, edge, end, p(270, 200, 1.04), p(0, 200, 1.48)], DARK);
  frame(m, well, shoulder, .024, .06, BLUE, STEEL);
  frame(m, shoulder, wing, .033, .066);
  // The shard housing meets the sill at an angled seam. The two facets catch different light.
  const crest = p(s.screenX + (s.hull === 'fighter' ? 30 : 22), s.screenY - 43, s.screenZ + .17);
  const outside = p(s.screenX + 94, s.screenY + 22, s.screenZ + .11);
  face(m, [crest, outside, edge], BLUE);
  face(m, [crest, edge, shoulder], IRON);
  frame(m, crest, outside, .018, .042, BLUE, STEEL);
  const seam = at(crest, outside, .73);
  frame(m, seam, edge, .009, .009, SEAM, STEEL);
  if (s.hull === 'transport') {
    const q = [p(171, 109, 1.12), p(242, 96, 1.10), p(244, 126, 1.05), p(176, 135, 1.05)];
    face(m, [q[0], q[1], q[2]], IRON);
    face(m, [q[0], q[2], q[3]], IRON);
    frame(m, q[0], q[1], .024, .036, STEEL);
  }

  const console = [p(171, 85, 1.20), p(268, 65, 1.17), p(268, 179, .96), p(175, 151, 1.0)];
  face(m, [console[0], console[1], console[2]], IRON);
  face(m, [console[0], console[2], console[3]], DARK);
  frame(m, console[0], console[3], .021, .033, IRON, STEEL);
  frame(m, console[0], console[1], .025, .038, STEEL);
  for (const x of [.18, .85]) {
    const [a, b, c] = at(console[0], console[1], x);
    block(m, a, b, c - .043, .012, .012, .006, EDGE, IRON);
  }
}

function housing(m: Model, side: -1 | 1, s: Seat): { at: Vec; plate: Plane } {
  const c = point(side * s.screenX, s.screenY, s.screenZ);
  const p = (u: number, v: number, d: number): Vec =>
    [c[0] + side * (.61 * u + .033 * v), c[1] - .49 * v + .038 * u,
      c[2] + .105 * u - .17 * v + .51 * (d + .13)];
  screenHousing(m, p, side === -1 ? 0 : 1, [.86, .55], metal);
  const plate = plane(p(0, 0, -.13), p(1, 0, -.13), p(0, 1, -.13));
  return { at: c, plate };
}

function plate(m: Model, p: Plane, x: number, y: number, w: number, h: number, color = BLUE): Vec[] {
  const a = rect(p, x - w, y - h, x + w, y + h, 0);
  slab(m, a, rect(p, x - w, y - h, x + w, y + h, -.14), color, metal, false);
  return a;
}

function sight(m: Model, y: number): { combiner: Vec[]; projector: Vec } {
  const p = plane(point(0, 3, 1.63), point(80, 3, 1.63), point(0, -70, 1.77));
  const at = (x: number, y: number): Vec => onPlane(p, x, y);
  const combiner = [at(-34, 5), at(34, 5), at(43, -22), at(43, -65),
    at(31, -75), at(-31, -75), at(-43, -65), at(-43, -22)];
  combinerFrame(m, combiner, (x, y) => at(x * F_REF, -y * F_REF), STEEL, IRON);

  const projector = point(0, y - 16, 1.64);
  const [x, a, z] = projector;
  block(m, x, a - .023, z + .08, .18, .045, .092, IRON, STEEL);
  for (const side of [-1, 1]) {
    frame(m, point(side * 27, y - 14, 1.70), at(side * 34, 5), .020, .033, STEEL, EDGE);
  }
  return { combiner, projector };
}

function radar(m: Model, y: number): Vec {
  const p = plane(point(0, y, 1.44), point(30, y, 1.44), point(0, y + 34, 1.24));
  const diamond = (w: number, h: number, lift: number): Vec[] =>
    [[0, -h], [w, 0], [0, h], [-w, 0]].map(([a, b]) => onPlane(p, a, y + b, lift));
  const ring = (r: number, lift: number): Vec[] =>
    Array.from({ length: 12 }, (_, i) => {
      const a = (i - 3) * Math.PI / 6;
      return onPlane(p, r * Math.cos(a), y + r * Math.sin(a), lift);
    });
  const base = diamond(44, 28, -.13), rim = diamond(40, 26, 0);
  join(m, rim, base, [STEEL, IRON, BLUE, DARK]);
  face(m, rim, BLUE);
  radarDish(m, ring(22, .004), ring(18, .014), ring(16, .019),
    ring(16, .027), [STEEL, IRON], [EDGE, IRON, BLUE]);
  return onPlane(p, 0, y);
}

function fineBow(s: Seat): Model {
  const m: Model = [];
  const cab = bowTransform(Math.atan(.32 * Math.tan(40 * Math.PI / 180)));
  for (let i = 1; i < s.bow.length; i++) {
    const [y0, w0, r0, h0] = s.bow[i - 1], [y1, w1, r1, h1] = s.bow[i];
    for (const side of [-1, 1]) {
      const section = (y: number, w: number, r: number, h: number): Vec[] =>
        [cab(0, y, r), cab(side * w * .21, y, r - .045), cab(side * w, y, h),
          cab(side * w * .78, y, h - .30)];
      const a = section(y0, w0, r0, h0), b = section(y1, w1, r1, h1);
      for (let k = 0; k < 3; k++) {
        const color = [0xe4f5ff, 0x8ab4ff, 0x5174d2][k];
        face(m, [a[k], a[k + 1], b[k + 1]], color);
        face(m, [a[k], b[k + 1], b[k]], color);
      }
    }
  }
  return m;
}

// A folded support carries each raised readout into the outboard shoulder of the dash.
function readoutMount(m: Model, q: Vec[], side: number, s: Seat): void {
  const outer = q[side < 0 ? 3 : 2], inner = q[side < 0 ? 2 : 3];
  const root = point(side * 165, s.screenY + 11, 1.45);
  const heel = point(side * 178, s.screenY - 11, 1.55);
  const a = at(outer, inner, .12), b = at(outer, inner, .43);
  face(m, [a, b, root], IRON);
  face(m, [a, root, heel], BLUE);
  frame(m, a, heel, .018, .029, IRON, STEEL);
}

function workPanel(m: Model, q: Vec[], cargo: boolean): void {
  strip(m, q, .05, .95, .16, .86, SEAM);
  for (const u of [.09, .91]) stud(m, q, u, .25, .009, EDGE);
  if (cargo) {
    for (const u of [.17, .32, .47]) {
      strip(m, q, u, u + .1, .33, .68, DARK, .009);
      strip(m, q, u + .03, u + .075, .40, .60, STEEL, .014);
    }
    for (const u of [.63, .72, .81]) {
      face(m, [onQuad(q, u, .69, .012), onQuad(q, u + .04, .69, .012),
        onQuad(q, u + .11, .34, .012), onQuad(q, u + .07, .34, .012)], AMBER);
    }
  } else {
    for (const u of [.16, .40, .64]) {
      strip(m, q, u, u + .18, .31, .72, DARK, .009);
      strip(m, q, u + .035, u + .14, .45, .56, CYAN, .012);
    }
  }
}

function cockpit(s: Seat): CockpitDesign {
  return {
    style, pictureSize: [PIC_W, PIC_H], bowCut: s.cut,
    build() {
      const cabin: Model = [], placards: Placard[] = [];
      const label = (at: Vec, text: string): void => {
        placards.push({ at, text, ink: hex(0xcce4ff), bevel: hex(DARK) });
      };
      canopy(cabin, s);
      dashShell(cabin, -1, s);
      dashShell(cabin, 1, s);
      const ship = housing(cabin, -1, s), tact = housing(cabin, 1, s);
      const central = flat(1.54);
      const radarLight = radar(cabin, 106);
      const annY = 64;
      plate(cabin, central, 0, annY, 30, 13, IRON);
      const { combiner, projector } = sight(cabin, annY);
      const small = (screen: Plane, x: number, y: number, z: number): Plane => {
        const p = point(x, y, z);
        return { p, n: screen.n };
      };
      const instruments: Instrument[] = [
        { kind: 'ann', w: 50, h: 15, x: 0, y: annY },
        { kind: 'arm', w: 40, h: 15, x: -132, y: 17, ground: 0x0b1429 },
        { kind: 'nav', w: 30, h: 30, x: 133, y: 8 },
        { kind: 'strip', w: 52, h: 5, x: 85, y: 42 },
      ];
      const planes = [central, small(ship.plate, -132, 17, s.instrumentZ), small(tact.plate, 133, 8, s.instrumentZ),
        small(tact.plate, 85, 42, s.instrumentZ)];
      instruments.forEach((ins, i) => {
        if (i) {
          const q = plate(cabin, planes[i], ins.x, ins.y, ins.w / 2 + 5, ins.h / 2 + 5);
          if (ins.kind === 'arm' || ins.kind === 'nav') readoutMount(cabin, q, Math.sign(ins.x), s);
        }
        instrumentWindow(cabin, planes[i], ins, FIRST_INSTRUMENT + i, metal, i === 3 ? 1 : 2);
      });
      const jewelPlane = small(ship.plate, -86, 42, s.instrumentZ);
      plate(cabin, jewelPlane, -86, 42, 33, 7, IRON);
      const jewels = [
        jewelLamp(cabin, jewelPlane, { label: 'PWR', ink: 5, sig: S_PWR }, -114, -101, 42, metal),
        jewelLamp(cabin, jewelPlane, { label: 'ENG', ink: 6, sig: S_ENG }, -93, -80, 42, metal),
        jewelLamp(cabin, jewelPlane, { label: 'JAM', ink: 7, sig: S_JAM }, -72, -59, 42, metal),
      ];
      const lampLights: Vec[] = [];
      for (const [i, x] of [-33, -25, 25, 33].entries()) {
        const p = point(x, 93, 1.41);
        lamp(cabin, p, [.018, .014, .009], DARK, STEEL, i + 1);
        lampLights.push(p);
      }
      for (const side of [-1, 1]) {
        const q = plate(cabin, flat(1.24), side * 203, 78, 31, 12, IRON);
        vent(cabin, q, .09, .56, .37, 4, .10, .045, DARK, .008);
        strip(cabin, q, .09, .55, .18, .22, STEEL);
        label(point(side * 203 + 12, 77, 1.235), side < 0 ? 'AIR' : 'BUS');
      }
      if (s.hull === 'shuttle') {
        const p = plane(point(198, 34, 1.34), point(265, 27, 1.23), point(211, 67, 1.19));
        workPanel(cabin, plate(cabin, p, 221, 41, 39, 16), false);
        label(onPlane(p, 207, 30, .013), 'SECOND');
        const q = rect(p, 193, 57, 260, 82, -.012);
        face(cabin, q, IRON);
        frame(cabin, q[0], q[3], .025, .046, STEEL);
        vent(cabin, q, .18, .63, .19, 3, .15, .07, DARK, .006);
        strip(cabin, q, .73, .89, .29, .55, STEEL);
        stud(cabin, q, .81, .42, .011, EDGE);
      }
      if (s.hull === 'transport') {
        const p = flat(1.28);
        workPanel(cabin, plate(cabin, p, 0, -145, 68, 16, IRON), true);
        label(onPlane(p, -17, -153, .016), 'CARGO');
      }

      const [x, z] = s.helm;
      return {
        cabin, instruments, combiner, projector, placards,
        controls: buildControls([x, -.69, z], [-x - .02, -.69, z], c => HARDWARE[c] ?? c),
        jewels: jewels.map(j => ({ ...j, inkColor: hex(0xcce4ff), bevel: hex(DARK) })),
        screenLights: [ship.at, tact.at, radarLight], lampLights,
        statusLamps: [
          [hex(0x36576e), hex(0x84eaff)], [hex(0x485a77), hex(0xabffdc)],
          [hex(0x503e63), hex(0xff8b6a)], [hex(0x515479), hex(0xffde88)],
        ],
        displayOff: hex(DARK),
        radar: { diameter: 29, ground: hex(0x091831), grid: hex(0x436694), mark: hex(CYAN), glass: hex(0x0b1c34) },
        light: { shade: kaelosShade, spill: hex(0x7edfff), sunRim: hex(0xd4edff) },
        bow: fineBow(s), bowNear: 2.85,
      };
    },
  };
}

// Stations follow each central keel shard from under the sill to the tip.
// The cut also picks up the coarse root so its splats cannot reach into the cabin.
// The heights are relative to each hull's rest eye, including the transport's texel scale.
export const kaelosFighter = cockpit({
  hull: 'fighter', crown: -126, width: 232, gauge: .035, sill: 92,
  screenX: 104, screenY: 88, screenZ: 1.37, instrumentZ: 1.42, helm: [1.16, .98],
  cut: [-3.1, 5, -5, 3.1, 11.5, 5],
  bow: [[1.5, 1.34, -.82, -1.24], [2.9, 1.02, -.87, -1.34],
    [4.2, .62, -1.05, -1.46], [5.85, .04, -1.60, -1.64]],
});
export const kaelosShuttle = cockpit({
  hull: 'shuttle', crown: -110, width: 263, gauge: .043, sill: 95,
  screenX: 103, screenY: 92, screenZ: 1.39, instrumentZ: 1.47, helm: [1.17, .98],
  cut: [-3.1, 5.6, -5, 3.1, 12.5, 5],
  bow: [[1.49, 1.75, -.79, -1.37], [2.85, 1.49, -.86, -1.47],
    [4.40, .92, -.99, -1.58], [6.45, .06, -1.73, -1.77]],
});
export const kaelosTransport = cockpit({
  hull: 'transport', crown: -106, width: 250, gauge: .071, sill: 89,
  screenX: 106, screenY: 86, screenZ: 1.35, instrumentZ: 1.43, helm: [1.17, .98],
  cut: [-3.6, 8, -5, 3.6, 16.5, 5],
  bow: [[1.60, 1.60, -1.30, -1.76], [3.40, 1.44, -1.40, -1.90],
    [5.55, .99, -1.47, -1.98], [7.80, .04, -2.11, -2.15]],
});

