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
}
export type Model = Face[];
const at = (a: Vec, b: Vec, t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function face(mesh: Model, points: readonly Vec[], color: number, glass = 0, ink = 0, screen = -1): void {
  const [a, b, c] = points;
  const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2];
  const u = c[0] - a[0], v = c[1] - a[1], w = c[2] - a[2];
  const nx = y * w - z * v, ny = z * u - x * w, nz = x * v - y * u;
  const len = Math.hypot(nx, ny, nz) || 1;
  const center: [number, number, number] = [0, 0, 0];
  for (const p of points) for (let i = 0; i < 3; i++) center[i] += p[i] / points.length;
  mesh.push({ points, center, normal: [nx / len, ny / len, nz / len], color, glass, ink, screen });
}

function join(mesh: Model, a: readonly Vec[], b: readonly Vec[], colors: readonly number[]): void {
  for (let i = 0; i < a.length; i++) {
    const j = (i + 1) % a.length;
    face(mesh, [a[i], a[j], b[j], b[i]], colors[i % colors.length]);
  }
}

function block(mesh: Model, x: number, y: number, z: number, w: number, h: number, d: number, c: number, edge = c, ink = 0): void {
  const plane = (z: number): Vec[] => [[x-w,y+h,z],[x+w,y+h,z],[x+w,y-h,z],[x-w,y-h,z]];
  const a = plane(z-d), b = plane(z+d);
  face(mesh, a, c, 0, ink);
  join(mesh, a, b, [edge, c]);
  face(mesh, b, c);
}

/** Rectangular extrusion with a brass cap down its cabin-facing edge. */
function rib(mesh: Model, a: Vec, b: Vec, width: number, depth: number, c: number, stripe = GOLD): void {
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

function lectern(mesh: Model, side: number): void {
  // Across the face, down its slope, then into the housing.
  const p = (u: number, v: number, d: number): Vec => [side * (1.53 + u + v * .10), -1.045 - v * .64 + u * .083, 2.40 - v * .31 + u * .13 + d];
  const rim = (w: number, h: number, d: number): Vec[] => [
    p(-w+.12,-h,d),p(w-.12,-h,d),p(w,-h+.13,d),p(w,h-.13,d),
    p(w-.12,h,d),p(-w+.12,h,d),p(-w,h-.13,d),p(-w,-h+.13,d),
  ];
  const back = rim(.92,.71,.43), outer = rim(.90,.68,-.05), bevel = rim(.82,.59,-.18);
  join(mesh, outer, back, [STONE, IRON, BRONZE]);
  join(mesh, outer, bevel, [IVORY, GOLD, STONE]);
  const inner = [
    p(-.71,-.47,-.18),p(.71,-.47,-.18),p(.71,-.47,-.18),p(.71,.47,-.18),
    p(.71,.47,-.18),p(-.71,.47,-.18),p(-.71,.47,-.18),p(-.71,-.47,-.18),
  ];
  // Long rim faces share the inset edge with the four small corner facets.
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    face(mesh, i % 2 ? [bevel[i], bevel[j], inner[i]] : [bevel[i], bevel[j], inner[j], inner[i]], i === 0 ? GOLD : BRONZE);
  }
  const screen = (d: number): Vec[] => {
    const l = side > 0 ? -.71 : .71, r = -l;
    return [p(l,-.47,d),p(r,-.47,d),p(r,.47,d),p(l,.47,d)];
  };
  join(mesh, screen(-.18), screen(-.13), [DARK, IRON]);
  face(mesh, screen(-.13), DARK, 0, 0, side > 0 ? 1 : 0);
  for (const u of [-.66, -.32, .32, .66]) {
    const a = p(u,.53,-.217);
    block(mesh, a[0], a[1], a[2], .025, .018, .014, GOLD, BRONZE);
  }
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
    rib(mesh, a, b, .047, .080, BRONZE);
    face(mesh, [a,b,down(b),down(a)], i === 4 ? BRONZE : IVORY);
    face(mesh, [down(a),down(b),floor(b),floor(a)], i === 4 ? IRON : BRONZE);
    if (i === 2 || i === 6) {
      const d0 = at(down(a),floor(a),.11), d1 = at(down(b),floor(b),.11);
      rib(mesh,d0,d1,.018,.014,GOLD,0);
    }
  }
  for (const side of [-1, 1]) {
    lectern(mesh, side);
    block(mesh,side*.93,-1.42,1.94,.10,.17,.08,IRON,GOLD);
    for (let i = 0; i < 3; i++) block(mesh,side*.93,-1.32-i*.060,1.85,.052,.011,.012,BRONZE,GOLD);
    const top: Vec[] = [[side*2.40,-.93,2.17],[side*4.70,-.71,2.53],[side*4.25,-1.21,1.34],[side*2.37,-1.26,1.40]];
    face(mesh, top, BRONZE);
    const bottom = top.map(([x,y,z]): Vec => [x,y-.66,z]);
    join(mesh, top, bottom, [DARK, STONE, BRONZE, IRON]);
    const on = (u: number, v: number): Vec => {
      const [x,y,z] = at(at(top[0],top[1],u),at(top[3],top[2],u),v);
      return [x,y+.024,z-.01];
    };
    face(mesh,[on(.08,.16),on(.67,.16),on(.64,.83),on(.08,.83)],STONE);
    rib(mesh,on(.09,.16),on(.675,.16),.013,.019,GOLD,0);
    for (let i = 0; i < 5; i++) rib(mesh,on(.19+i*.08,.34),on(.19+i*.08,.61),.021,.017,DARK,0);
    for (let i = 0; i < 3; i++) {
      const [x,y,z] = on(.17+i*.12,.73);
      block(mesh,x,y,z,.034,.025,.011,IRON,GOLD,i === 0 ? 0xffbf70 : 0);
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
  for (let i = 0; i < LAMPS.length; i++) {
    const [x,y,z] = LAMPS[i];
    block(mesh,x,y,z,.063,.041,.033,BRONZE,GOLD);
    block(mesh,x,y,z-.038,.032,.018,.009,DARK,BRONZE,i + 1);
  }

  // Bases are bolted down while the handles and gloves pivot above them.
  block(mesh,.48,-1.57,1.70,.20,.10,.18,DARK,BRONZE);
  block(mesh,-1.58,-1.49,1.64,.28,.065,.29,DARK,GOLD);
  for (const x of [-1.82,-1.31]) rib(mesh,[x,-1.405,1.42],[x,-1.405,1.91],.022,.018,BRONZE);
  // Combiner glass above a little projector, with a phosphor pipper on the same plane.
  block(mesh,0,-1.025,2.94,.19,.055,.17,DARK,GOLD);
  for (const side of [-1, 1]) {
    rib(mesh,[side*.24,-1.07,2.94],[side*.31,-.75,3.03],.026,.031,BRONZE);
  }
  const aim = (x: number, y: number): Vec => [x,y,3.0+(y+.86)*.31];
  const pane = [aim(-.30,-.88),aim(.30,-.88),aim(.34,.38),aim(.24,.54),aim(-.24,.54),aim(-.34,.38)];
  face(mesh,pane,0x74d0cd,.084);
  for (let i = 1; i < pane.length; i++) {
    const a = pane[i], b = pane[(i+1)%pane.length];
    const inset = (p: Vec): Vec => [p[0]*.951,p[1]*.977-.004,p[2]-.009];
    face(mesh,[a,b,inset(b),inset(a)],0x9ceed7,i === 3 ? .52 : .29);
  }
  const mark = (x: number, y: number, w: number, h: number, alpha: number): void => {
    face(mesh,[aim(x-w,y-h),aim(x+w,y-h),aim(x+w,y+h),aim(x-w,y+h)].map(p => [p[0],p[1],p[2]-.004]),0x9ceed7,alpha);
  };
  mark(0,.288,.019,.018,.85);
  mark(-.125,.288,.04,.011,.72);
  mark(.125,.288,.04,.011,.72);
  mark(0,.157,.011,.031,.57);
  // Set the furniture and sight inside the bow, with the canopy ribs farther from the eye.
  for (const f of mesh.slice(furnitureStart)) {
    f.points = f.points.map(cabinScale);
    f.center = cabinScale(f.center);
  }
  return mesh;
}

function grip(mesh: Model, stick: boolean): void {
  if (stick) {
    block(mesh,0,.18,0,.051,.24,.045,IRON,BRONZE);
    block(mesh,0,.44,0,.088,.096,.074,DARK,IRON);
    block(mesh,-.02,.505,-.073,.034,.023,.011,0x975e46);
  } else {
    block(mesh,0,.11,0,.037,.15,.047,IRON,BRONZE);
    block(mesh,0,.255,0,.145,.047,.064,DARK,GOLD);
  }
  const y = stick ? .385 : .235, side = stick ? 1 : -1;
  // The fingers overlap the grip. The wrist and cuff reach down toward the lap.
  block(mesh,side*.093,y,-.05,.079,.097,.065,GLOVE,KNUCKLE);
  block(mesh,side*.115,y-.015,-.12,.044,.046,.012,0x774c45,GLOVE);
  for (let i = 0; i < 4; i++) {
    const f = y+.052-i*.034;
    block(mesh,side*(.013+i*.006),f,-.076,.066,.014,.032,KNUCKLE,GLOVE);
  }
  block(mesh,side*.048,y+.072,.012,.063,.028,.04,GLOVE,KNUCKLE);
  const wrist: Vec[] = [[side*.03,y-.06,-.105],[side*.15,y-.045,-.12],[side*.16,y-.048,.01],[side*.045,y-.059,.019]];
  const cuff = wrist.map(([x,h,z]): Vec => [x*1.24+side*.12,h-.212,z-.13]);
  const sleeve = cuff.map(([x,h,z]): Vec => [x*1.29+side*.12,h-.29,z-.15]);
  join(mesh,wrist,cuff,[GLOVE,KNUCKLE,DARK]);
  join(mesh,cuff,sleeve,[IRON,DARK,GLOVE]);
  join(mesh,cuff,cuff.map(([x,h,z]): Vec => [x+side*.025,h-.042,z-.022]),[GOLD,BRONZE,BRONZE]);
}

export const buildControl = (stick: boolean): Model => {
  const mesh: Model = [];
  grip(mesh,stick);
  for (const f of mesh) {
    f.points = f.points.map(cabinScale);
    f.center = cabinScale(f.center);
  }
  return mesh;
};

