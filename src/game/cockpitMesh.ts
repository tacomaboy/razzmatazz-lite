import type { Vec } from '../render/mesh';

export const STONE = 0xa69679, IVORY = 0xd7c7a4, BRONZE = 0x725035, GOLD = 0xd3a04d;
export const DARK = 0x2e2531, IRON = 0x52464a, GLOVE = 0x54373b, KNUCKLE = 0x9b6955;

export interface Face {
  points: readonly Vec[];
  center: Vec;
  normal: Vec;
  color: number;
  glass: number;
  ink: number;
  screen: number;
  /** One face of a closed solid, its normal outward: not drawn while it faces away from the eye. */
  cull?: boolean;
  /** (game/cockpit3d.ts: a still face's glow from the screens and the lamps, worked out once.) */
  spill?: number;
  lampF?: number[];
}
export type Model = Face[];

/** Make the faces from `from` on one closed solid round `c`: each normal turned outward, and culled facing away. */
export function solid(mesh: Model, from: number, c: Vec): void {
  for (let i = from; i < mesh.length; i++) {
    const f = mesh[i], n = f.normal;
    if ((f.center[0]-c[0])*n[0] + (f.center[1]-c[1])*n[1] + (f.center[2]-c[2])*n[2] < 0) f.normal = [-n[0], -n[1], -n[2]];
    f.cull = true;
  }
}
export const at = (a: Vec, b: Vec, t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export function face(mesh: Model, points: readonly Vec[], color: number, glass = 0, ink = 0, screen = -1): void {
  const [a, b, c] = points;
  const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2];
  const u = c[0] - a[0], v = c[1] - a[1], w = c[2] - a[2];
  const nx = y * w - z * v, ny = z * u - x * w, nz = x * v - y * u;
  const len = Math.hypot(nx, ny, nz) || 1;
  const center: [number, number, number] = [0, 0, 0];
  for (const p of points) for (let i = 0; i < 3; i++) center[i] += p[i] / points.length;
  mesh.push({ points, center, normal: [nx / len, ny / len, nz / len], color, glass, ink, screen });
}

export function join(mesh: Model, a: readonly Vec[], b: readonly Vec[], colors: readonly number[]): void {
  for (let i = 0; i < a.length; i++) {
    const j = (i + 1) % a.length;
    face(mesh, [a[i], a[j], b[j], b[i]], colors[i % colors.length]);
  }
}

export function block(mesh: Model, x: number, y: number, z: number, w: number, h: number, d: number, c: number, edge = c, ink = 0): void {
  const plane = (z: number): Vec[] => [[x-w,y+h,z],[x+w,y+h,z],[x+w,y-h,z],[x-w,y-h,z]];
  const a = plane(z-d), b = plane(z+d), from = mesh.length;
  face(mesh, a, c, 0, ink);
  join(mesh, a, b, [edge, c]);
  face(mesh, b, c);
  solid(mesh, from, [x, y, z]);
}

/** Rectangular extrusion with a brass cap down its cabin-facing edge. */
export function rib(mesh: Model, a: Vec, b: Vec, width: number, depth: number, c: number, stripe = GOLD): void {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
  const x = -dy / len * width, y = dx / len * width;
  const ring = (p: Vec): Vec[] => [[p[0]-x,p[1]-y,p[2]-depth],[p[0]+x,p[1]+y,p[2]-depth],
    [p[0]+x,p[1]+y,p[2]+depth],[p[0]-x,p[1]-y,p[2]+depth]];
  const ra = ring(a), rb = ring(b);
  join(mesh, ra, rb, [c, IVORY, BRONZE, DARK]);
  face(mesh, ra, BRONZE);
  face(mesh, rb, BRONZE);
  if (stripe) {
    const line = (p: Vec, t: number): Vec => [p[0]+x*t,p[1]+y*t,p[2]-depth-.003];
    face(mesh, [line(a,.45),line(b,.45),line(b,.68),line(a,.68)], stripe);
  }
}

/** Ship detail: dark seams, light bevels, gilt studs and inlays, laid a hair proud of a face. */
export const SEAM = 0x3a2a24, BEVEL = 0xeadcb8, GILT = 0xf2c14e;
/** A point of a four-cornered face (u along its first edge, v down its second), `lift` off it toward the eye's side. */
function onQuad(q: readonly Vec[], u: number, v: number, lift: number): Vec {
  const a = at(q[0], q[1], u), b = at(q[3], q[2], u), p = at(a, b, v);
  const e1 = [q[1][0]-q[0][0], q[1][1]-q[0][1], q[1][2]-q[0][2]], e2 = [q[3][0]-q[0][0], q[3][1]-q[0][1], q[3][2]-q[0][2]];
  let n = [e1[1]*e2[2]-e1[2]*e2[1], e1[2]*e2[0]-e1[0]*e2[2], e1[0]*e2[1]-e1[1]*e2[0]];
  const l = Math.hypot(n[0], n[1], n[2]) || 1;
  n = n.map(c => c / l);
  // (Toward the eye, at the origin.)
  if (n[0]*p[0] + n[1]*p[1] + n[2]*p[2] > 0) n = n.map(c => -c);
  return [p[0] + n[0]*lift, p[1] + n[1]*lift, p[2] + n[2]*lift];
}
/** A strip on a four-cornered face, u0..u1 along it and v0..v1 down it. */
export function strip(mesh: Model, q: readonly Vec[], u0: number, u1: number, v0: number, v1: number, color: number, lift = .006): void {
  face(mesh, [onQuad(q,u0,v0,lift), onQuad(q,u1,v0,lift), onQuad(q,u1,v1,lift), onQuad(q,u0,v1,lift)], color);
}
/** A gilt stud on a face (a small proud block, its top lit). */
function stud(mesh: Model, q: readonly Vec[], u: number, v: number, r = .022, color = GILT): void {
  // (One small proud square: from the seat a stud is a pixel or two.)
  const e = Math.hypot(q[1][0]-q[0][0], q[1][1]-q[0][1], q[1][2]-q[0][2]), f = Math.hypot(q[3][0]-q[0][0], q[3][1]-q[0][1], q[3][2]-q[0][2]);
  const du = r / e, dv = r / f;
  face(mesh, [onQuad(q,u-du,v-dv,.01), onQuad(q,u+du,v-dv,.01), onQuad(q,u+du,v+dv,.01), onQuad(q,u-du,v+dv,.01)], color);
}

function lancet(mesh: Model, left: readonly Vec[], width: number, depth: number, c: number): void {
  for (const side of [-1, 1]) {
    const path = left.map(([x, y, z]): Vec => [side * x, y, z]);
    for (let i = 1; i < path.length; i++) rib(mesh, path[i-1], path[i], width, depth, c);
  }
}

export const cabinScale = (p: Vec): Vec => [p[0] * .53, p[1] * .53, p[2] * .53];
export const SCREEN_W = 90, SCREEN_H = 49, RADAR_W = 47;
export const SCREEN_LIGHTS: readonly Vec[] = [[-1.61,-.71,2.27],[1.61,-.71,2.27],[0,-1.02,2.31]];
export const LAMPS: readonly Vec[] = [[-.46,-1.07,1.89],[-.27,-1.07,1.89],[.26,-1.07,1.89],[.45,-1.07,1.89]];

// Across the face, down its slope, then into the housing.
export const lecternPoint = (side: number, u: number, v: number, d: number): Vec =>
  [side * (1.53 + u + v * .10), -1.045 - v * .64 + u * .083, 2.40 - v * .31 + u * .13 + d];

const radarPlate: Vec = [-.10, -1.61, 1.99];
export const PLACARDS: readonly { at: Vec; text: string }[] = [
  { at: cabinScale(lecternPoint(-1, .33, -.685, -.215)), text: 'SHIP' },
  { at: cabinScale(lecternPoint(1, .33, -.685, -.215)), text: 'TACT' },
  { at: cabinScale(radarPlate), text: 'RDR' },
];

function lectern(mesh: Model, side: number): void {
  const p = (u: number, v: number, d: number): Vec => lecternPoint(side, u, v, d);
  const rim = (w: number, h: number, d: number): Vec[] => [
    p(-w+.12,-h,d),p(w-.12,-h,d),p(w,-h+.13,d),p(w,h-.13,d),
    p(w-.12,h,d),p(-w+.12,h,d),p(-w,h-.13,d),p(-w,-h+.13,d),
  ];
  // The screen's glass (half across, half down the slope), and the rings round it.
  const SW = .86, SH = .58;
  const back = rim(SW+.18,SH+.21,.43), outer = rim(SW+.16,SH+.18,-.05), bevel = rim(SW+.08,SH+.09,-.18);
  join(mesh, outer, back, [STONE, IRON, BRONZE]);
  // The housing's sides: a seam down the middle of each and a gilt bead along its front edge.
  for (let k = 0; k < 8; k++) {
    const q = [outer[k], outer[(k+1)%8], back[(k+1)%8], back[k]];
    strip(mesh, q, 0, 1, .02, .07, k % 2 ? GOLD : BEVEL, .005);
    if (k % 2 === 0) {
      strip(mesh, q, .48, .52, .1, 1, SEAM, .005);
    }
  }
  join(mesh, outer, bevel, [IVORY, GOLD, STONE]);
  const inner = [
    p(-SW,-SH,-.18),p(SW,-SH,-.18),p(SW,-SH,-.18),p(SW,SH,-.18),
    p(SW,SH,-.18),p(-SW,SH,-.18),p(-SW,SH,-.18),p(-SW,-SH,-.18),
  ];
  // Long rim faces share the inset edge with the four small corner facets.
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    face(mesh, i % 2 ? [bevel[i], bevel[j], inner[i]] : [bevel[i], bevel[j], inner[j], inner[i]], i === 0 ? GOLD : BRONZE);
  }
  const plate = (d: number): Vec[] => [
    p(.16,-.78,d),p(.50,-.78,d),p(.50,-.59,d),p(.16,-.59,d),
  ];
  const plateFace = plate(-.215);
  join(mesh, plateFace, plate(-.17), [BRONZE]);
  face(mesh, plateFace, GOLD);
  const screen = (d: number): Vec[] => {
    const l = side > 0 ? -SW : SW, r = -l;
    return [p(l,-SH,d),p(r,-SH,d),p(r,SH,d),p(l,SH,d)];
  };
  join(mesh, screen(-.18), screen(-.13), [DARK, IRON]);
  face(mesh, screen(-.13), DARK, 0, 0, side > 0 ? 1 : 0);
}

function glazing(mesh: Model, arch: readonly Vec[]): void {
  for (const side of [-1, 1]) {
    const base: Vec = [0,-1.27,3.45];
    for (let i = 1; i < arch.length; i++) {
      const [x,y,z] = arch[i-1], [a,b,c] = arch[i];
      face(mesh, [[x*side,y,z],[a*side,b,c],base], 0x54a5a7, i > 2 ? .036 : .05);
    }
    // The small panes outside the main lancet are a little more strongly tinted.
    face(mesh, [[side*3.65,-1.27,3.45],[side*5.5,1.4,2.5],[side*2.04,1.49,3.37],[side*3.07,.57,3.4]], 0x688c9b, .075);
    rib(mesh, [side*1.26,1.89,3.24], [side*.69,2.12,2.12], .038, .044, BRONZE);
    rib(mesh, [side*.69,2.12,2.12], [0,2.47,1.66], .045, .048, BRONZE);
    rib(mesh, [side*3.07,.57,3.4], [side*5.2,1.58,2.78], .057, .074, STONE);
    rib(mesh, [side*3.23,-1.12,3.42], [side*4.8,-.63,2.37], .12, .13, STONE);
    for (const p of arch.slice(0,-1)) block(mesh, side*p[0],p[1],p[2]-.106,.037,.033,.027,GOLD,BRONZE);
    // A slim reflected line in each main pane shows its plane on a dark sky.
    face(mesh, [[side*.14,2.12,3.23],[side*1.25,1.83,3.28],[side*1.28,1.80,3.28],[side*.15,2.10,3.23]], 0xa2d2cc, .22);
    block(mesh, side*3.30,-1.03,3.25,.07,.026,.019,BRONZE,GOLD,0xa7ede0);
 
  }
}

export function buildHelios(): Model {
  const mesh: Model = [];
  const arch: Vec[] = [[3.23,-1.12,3.42],[3.14,-.30,3.42],[3.07,.57,3.4],
    [2.66,1.13,3.39],[2.04,1.49,3.37],[1.26,1.89,3.24],[0,2.55,3.1]];
  lancet(mesh, arch, .105, .092, STONE);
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
      for (let k = 0; k < count; k++) stud(mesh, front, (k + .5) / count, .78, .016);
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
    face(mesh, top, BRONZE);
    // Rake the inboard cheek toward the seat so its controls sit below the glove.
    const bottom = top.map(([x,y,z], i): Vec => [x - (i === 0 || i === 3 ? side * .58 : 0),y-.90,z]);
    join(mesh, top, bottom, [DARK, STONE, BRONZE, IRON]);
    const cheek = [top[0], top[3], bottom[3], bottom[0]];
    strip(mesh, cheek, .03, .39, .40, .77, SEAM);
    strip(mesh, cheek, .04, .38, .41, .75, BEVEL, .009);
    strip(mesh, cheek, .055, .38, .43, .75, STONE, .012);
    for (let i = 0; i < 4; i++) {
      const v = .47 + i * .039;
      strip(mesh, cheek, .08, .20, v, v + .022, DARK, .016);
    }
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
  join(mesh, rim, ring, [BRONZE, GOLD, STONE, GOLD]);
  join(mesh, ring, inside, [GOLD, IVORY, GOLD, BRONZE]);
  const display: Vec[] = [[-.306,-1.078,2.242],[.306,-1.078,2.242],[.306,-1.642,1.998],[-.306,-1.642,1.998]];
  face(mesh, display, 0, 0, 0, 2);
  block(mesh, radarPlate[0], radarPlate[1], radarPlate[2] + .014, .091, .045, .014, GOLD, BRONZE);
  for (let i = 0; i < LAMPS.length; i++) {
    const [x,y,z] = LAMPS[i];
    block(mesh,x,y,z,.063,.041,.033,BRONZE,GOLD);
    block(mesh,x,y,z-.038,.032,.018,.009,DARK,BRONZE,i + 1);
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
export const COMBINER = { z: 1.64, lean: .17, hw: .40, bot: .10, spring: .66, apex: .97 };
const onGlass = (x: number, y: number, d = 0): Vec => [x, y, COMBINER.z + (y - COMBINER.bot) * COMBINER.lean + d];
/** The combiner glass's outline, round from its lower left. */
export const COMBINER_GLASS: readonly Vec[] = (() => {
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
 * (game/cockpitInstruments.ts UFP, the same numbers). The radar dish, nearer the eye, hides its foot.
 */
const UFP_BOX = { y0: -.395, y1: -.66, z: 1.52, lean: .22, hw: .262, depth: .2 };
/** The projector's strip on the panel's face toward the pilot (the beat strip), cabin frame. */
export const PROJECTOR: Vec = [0, -.41, 1.517];

function combiner(mesh: Model): void {
  const g = COMBINER_GLASS, n = g.length;
  const { y0, y1, z, lean, hw, depth } = UFP_BOX, zb = z - (y0 - y1) * lean;
  const front: Vec[] = [[-hw, y0, z], [hw, y0, z], [hw, y1, zb], [-hw, y1, zb]];
  const back = front.map(([x, y, w]): Vec => [x, y, w + depth]);
  const from = mesh.length;
  face(mesh, front, STONE);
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

  // Offset the frame in projected pixels, then put its mitered corners back on the glass plane.
  const projected = g.map(([x, y, z]) => [160.9 * x / z, 160.9 * y / z]);
  const edges = projected.map(([x, y], i) => {
    const [bx, by] = projected[(i + 1) % n];
    const dx = bx - x, dy = by - y, length = Math.hypot(dx, dy);
    return { x: dy / length, y: -dx / length, width: i === 0 ? 3 : 2 };
  });
  const outer = projected.map(([x, y], i): Vec => {
    const a = edges[(i + n - 1) % n], b = edges[i];
    const dot = a.x * b.x + a.y * b.y;
    const alongA = (a.width - dot * b.width) / (1 - dot * dot);
    const alongB = (b.width - dot * a.width) / (1 - dot * dot);
    const sx = (x + alongA * a.x + alongB * b.x) / 160.9;
    const sy = (y + alongA * a.y + alongB * b.y) / 160.9;
    const z = (COMBINER.z - COMBINER.bot * COMBINER.lean) / (1 - sy * COMBINER.lean);
    return onGlass(sx * z, sy * z);
  });
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    face(mesh, [g[i], g[j], outer[j], outer[i]], i === 0 ? BRONZE : GOLD);
  }
}
