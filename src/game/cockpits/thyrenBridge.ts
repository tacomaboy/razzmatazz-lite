import { hex, mix } from '../../render/color';
import type { Vec } from '../../render/mesh';
import { horizon } from '../../ui/cockpit/design';
import { S_ENG, S_JAM, S_PWR } from '../../ui/cockpit/sig';
import { C_BATTLECRUISER, C_CARRIER, C_CRUISER, C_DESTROYER, C_DREADNOUGHT } from '../races';
import { block, bowTransform, buildControls, combinerFrame, face, FIRST_INSTRUMENT, F_REF,
  instrumentWindow, jewelLamp, join, lamp, onPlane, pane, plane, rect, ribPath, shadeTable, strip, stud,
  type CockpitDesign, type Instrument, type Model, type Placard, type Plane } from './kit';

const INK = 0x21192d, SEAM = 0x30243e, PLUM = 0x514065, ALLOY = 0x705489;
const LILAC = 0xa18abf, EDGE = 0xc8b2e4, MINT = 0x58e8b0, JADE = 0x478975;
const DECK = 0x4c4964, PAD = 0x344d50;
const metal = { panel: ALLOY, iron: PLUM, bronze: SEAM, gold: LILAC, gilt: EDGE, dark: INK };
const F = 270 / (2 * Math.tan(36 * Math.PI / 180)), REF = F_REF / F;
const H = bowTransform(Math.atan((.5 - horizon(C_DESTROYER)) * 270 / F));
const eye = (x: number, y: number, z: number): Vec => [x * z / F, (135 - y) * z / F, z];
const sheet = (x: number, y: number, z: number, toe: number, rake: number): Plane => {
  const p = eye(x, y, z);
  return plane(p, [p[0] + 1, p[1], z + toe], [p[0], p[1] + 1, z + rake]);
};
const on = (p: Plane, x: number, y: number, lift = 0): Vec => onPlane(p, x * REF, (y - 135) * REF, lift);

function skin(m: Model, a: Vec, b: Vec, c: Vec, d: Vec, color: number, tint = 0): void {
  if (tint) {
    pane(m, [a, b, c], color, tint);
    pane(m, [a, c, d], color, tint);
  } else {
    face(m, [a, b, c], color);
    face(m, [a, c, d], color);
  }
}

type BridgeClass = typeof C_DESTROYER | typeof C_CRUISER | typeof C_BATTLECRUISER | typeof C_CARRIER | typeof C_DREADNOUGHT;
const rooms = {
  [C_CRUISER]: { width: 1.16, depth: 1.23, rise: 10, rib: 1.12, pit: .33 },
  [C_BATTLECRUISER]: { width: 1.20, depth: 1.32, rise: 12, rib: 2.05, pit: .54 },
  [C_CARRIER]: { width: 1.26, depth: 1.47, rise: 16, rib: 1.28, pit: .71 },
  [C_DREADNOUGHT]: { width: 1.34, depth: 1.68, rise: 23, rib: 1.56, pit: 1.10 },
};
type Room = (typeof rooms)[keyof typeof rooms];
const CORAL = 0xff555d, AMBER = 0xf4bf64;

function lens(m: Model, cls: BridgeClass): void {
  // The four courses of glass roll from the coaming into the brow. The
  // outer stations turn aft around the crew pods and close the side panes.
  const tracks = [
    [[0, 184, 10.8], [98, 183, 10.3], [181, 172, 9.2], [252, 160, 7.1], [287, 147, 4.2]],
    [[0, 119, 9.3], [88, 122, 8.9], [155, 122, 7.9], [228, 116, 6.1], [274, 110, 3.8]],
    [[0, 58, 6.8], [72, 62, 6.6], [114, 70, 6.0], [195, 77, 4.9], [252, 88, 3.3]],
    [[0, 9, 4.7], [51, 11, 4.6], [82, 19, 4.25], [156, 35, 3.85], [227, 62, 2.9]],
    [[0, 2, 3.3], [38, 3, 3.25], [57, 6, 3.15], [119, 14, 2.9], [190, 38, 2.4]],
  ];
  const room = cls === C_DESTROYER ? undefined : rooms[cls];
  if (room) for (let j = 0; j < tracks.length; j++) {
    for (let i = 0; i < tracks[j].length; i++) {
      const [x, y, z] = tracks[j][i];
      // Keep the roots forward and let the little end of the lens curl back over the helm.
      const wrap = i / 4;
      const drop = cls === C_CARRIER ? 49 * wrap * (1-j/4) ** 2 : 0;
      tracks[j][i] = [x * (1 + (room.width-1) * (.52 + wrap*.48)),
        y - room.rise * j/4 + drop, z * (1 + (room.depth-1) * (1-j*.145))];
    }
  }
  for (const s of [-1, 1]) {
    const rings = tracks.map(row => row.map(([x, y, z]) => eye(s * x, y, z)));
    for (let j = 1; j < rings.length; j++) {
      const a = rings[j - 1], b = rings[j];
      for (let i = 1; i < a.length; i++) {
        // Keep the broad middle clear and let the mint reflection collect at the shoulders.
        if (i === 4 || (i === 3 && j === 4))
          skin(m, a[i - 1], a[i], b[i], b[i - 1], 0x66af9d, i === 4 ? .079 : .037);
      }
    }
    const rim = rings.map(row => row[4]).concat(rings[4].slice(0, 4).reverse());
    const rims = [rim, rim.map(([x, y, z]): Vec => [x + (x ? s * .19 : 0), y + .18, z - .12]),
      rim.map(([x, y, z]): Vec => [x + (x ? s * .34 : 0), y + .38, z - .21]),
      rim.map(([x, y, z]): Vec => [x + (x ? s * 2.8 : 0), y + 2.0, z - .28])];
    for (let i = 1; i < rim.length; i++) for (let k = 0; k < rims.length - 1; k++) {
      const q = [rims[k][i - 1], rims[k][i], rims[k + 1][i], rims[k + 1][i - 1]];
      skin(m, q[0], q[1], q[2], q[3], [LILAC, ALLOY, PLUM][k]);
      if (k === 2) {
        strip(m, q, .01, .035, .09, 1, INK, .018);
        stud(m, q, .20, .08, .022, LILAC);
      }
    }

    // Uneven thickness and a continuous inset vein make these ribs read as part of the lens.
    // On the larger lens the ribs sweep inboard towards their forward roots.
    // Each one curls into the shoulder overhead as it comes back towards the eye.
    const sweep = cls === C_CARRIER ? [202, 211, 229, 249, 259] :
      cls === C_DREADNOUGHT ? [166, 180, 207, 233, 246] : [169, 184, 211, 232, 242];
    const marks = tracks.map((row, i) => {
      if (!room) return row[2];
      const x = sweep[i], k = row.findIndex(([edge]) => edge > x);
      const [a,b] = k > 0 ? [row[k-1], row[k]] : [row[3], row[4]];
      const t = (x-a[0])/(b[0]-a[0]);
      return [x, a[1]+t*(b[1]-a[1]), a[2]+t*(b[2]-a[2])];
    });
    const offsets = room ? [-4.6, -4.5, -3.8, -3.0, -2.6] : [-5.9, -4.6, -3.4, -2.8, -2.4];
    const rib = (u: number, dz: number): Vec[] =>
      marks.map(([x, y, z], i) => eye(s * (x + offsets[i] * u * (room?.rib ?? 1)), y, z + dz));
    const beads = [rib(-1, .035), rib(-.27, -.071), rib(.53, -.094), rib(1, .02)];
    for (let i = 1; i < marks.length; i++) {
      for (let k = 0; k < 3; k++)
        skin(m, beads[k][i - 1], beads[k][i], beads[k + 1][i], beads[k + 1][i - 1], [PLUM, LILAC, ALLOY][k]);
      const a = rib(.04, -.103), b = rib(.21, -.103);
      skin(m, a[i - 1], a[i], b[i], b[i - 1], JADE);
      if (cls === C_BATTLECRUISER) {
        const outer = rib(1.65, -.05), inner = beads[0];
        const rail = [inner[i-1],inner[i],outer[i],outer[i-1]];
        face(m,rail,PLUM);
        strip(m,rail,.03,.97,.23,.65,INK,.012);
        strip(m,rail,.06,.17,.31,.61,CORAL,.021);
      }
    }
    const sill = rings[0];
    if (cls === C_BATTLECRUISER) {
      // The shutter runs in a recessed guide just inside the glass seal.
      const guide = (dy: number, dz: number) => sill.map(([x,y,z], i): Vec =>
        [x,y+dy+[0,0,.12,.42,.55][i],z+dz]);
      const lip = guide(.45,-.13), slot = guide(.25,-.19);
      const lower = guide(-.13,-.11), foot = guide(-.25,.02);
      for (let i = 2; i < sill.length; i++) {
        const q = [slot[i-1],slot[i],lower[i],lower[i-1]];
        face(m,[lip[i-1],lip[i],q[1],q[0]],LILAC);
        face(m,q,INK);
        face(m,[q[3],q[2],foot[i],foot[i-1]],ALLOY);
        strip(m,q,.08,.91,.44,.59,ALLOY,.018);
        stud(m,q,.23,.74,.043,CORAL);
      }
    }
    ribPath(m, sill, .055, .064, PLUM, JADE, [ALLOY, SEAM, INK], SEAM);
    for (let i = 1; i < sill.length; i++) {
      const under = ([x, y, z]: Vec): Vec => [x, y - 2.2, z + .1];
      const q = [sill[i - 1], sill[i], under(sill[i]), under(sill[i - 1])];
      if (room) face(m,q,PLUM);
      else skin(m,q[0],q[1],q[2],q[3],PLUM);
    }
  }
}

function bands(m: Model, upper: boolean, room?: Room, combat = false, crown = false): void {
  const stations = room ? 5 : 7;
  const arc = (t: number, z: number, h: number): Vec => {
    const a = t * 1.05, bulge = Math.sin(Math.PI * Math.abs(t)) ** 2;
    if (room) {
      const r = crown ? 15.0 : upper ? 13.4 : 8.9;
      const d = (crown ? 12.20 : upper ? 10.35 : 5.95) - (upper ? 9.2 : 7.2) * (1-Math.cos(a));
      const h0 = crown ? -.46 : upper ? -2.63 : -3.13;
      const shoulder = upper && !crown ? Math.sin(Math.PI*Math.abs(t))*.64 : 0;
      return H(r * room.width * Math.sin(a), d * room.depth + z,
        h0 * room.depth + bulge*.40 + shoulder + h);
    }
    return H((upper ? 13.4 : 8.9) * Math.sin(a),
      (upper ? 10.35 : 5.95) - (upper ? 4.6 : 3.6) * (1 - Math.cos(a)) * 2 + z,
      (upper ? -2.63 : -3.13) + bulge * .40 + h);
  };
  // Sections round over from the broad crown into a recessed belly.
  const section = crown
    ? [[.89, -.03], [.33, .12], [-.29, -.12], [-.61, -.74], [-.37, -1.01], [.27, -1.15]]
    : upper
    ? [[.50, -.13], [.10, 0], [-.24, -.12], [-.43, -.34], [-.30, -.50], [.10, -.55]]
    : [[.63, -.23], [.16, 0], [-.19, -.05], [-.52, -.30], [-.54, -.62], [-.16, -.85]];
  const tones = [ALLOY, LILAC, PLUM, ALLOY, SEAM];
  for (const s of [-1, 1]) for (let i = 0; i < stations; i++) {
    // The middle is the attack console above and the pit entrance below.
    const start = crown ? .30 : upper ? .19 : .27;
    const a = s * (start + (1 - start) * i / stations), b = s * (start + (1 - start) * (i + 1) / stations);
    for (let j = 1; j < section.length; j++) {
      const [z0, h0] = section[j - 1], [z1, h1] = section[j];
      const q = [arc(a, z0, h0), arc(b, z0, h0), arc(b, z1, h1), arc(a, z1, h1)];
      face(m, q, tones[j - 1]);
      if (j === 3) {
        strip(m, q, 0, 1, crown ? .58 : .79, crown ? .88 : .87, crown ? MINT : JADE, .013);
        if (i % 3 === 1) {
          strip(m, q, .10, .77, .16, .61, INK, .011);
          strip(m, q, .17, .49, .27, combat ? .46 : .38, combat ? CORAL : MINT, .016);
          strip(m, q, .53, .65, .27, combat ? .46 : .38, combat ? CORAL : 0xadb88f, .016);
        }
      }
      if (upper && !crown && j === 5) {
        face(m, [q[3], q[2], arc(b,.52,-1.88), arc(a,.52,-1.88)], PLUM);
      }
      if (crown && j === 5 && (i === 1 || i === 3)) {
        const t = a + (b-a)*.36, u = a+(b-a)*.17;
        face(m,[q[0],arc(t,z0,h0),arc(t+u-a,.66,-3.52),arc(u,.66,-3.52)],PLUM);
      }
      if (j === 1 && i % 2 === 0) {
        strip(m, q, .035, .055, .13, .91, SEAM, .012);
        stud(m, q, .15, .68, .032, EDGE);
      }
    }
    if (!i || i === stations - 1) {
      const t = i ? b : a;
      face(m, section.map(([z, h]) => arc(t, z, h)), PLUM);
    }
  }
}

function pit(m: Model, cls: BridgeClass): void {
  const room = cls === C_DESTROYER ? undefined : rooms[cls];
  const low = room ? -4.06 - room.pit : -4.06, high = -2.24;
  const length = room ? room.depth : 1, width = room ? room.width : 1;
  const P = room ? (x: number, z: number, h: number) => H(x*width, z*length, h) : H;
  const deck = (x0: number, x1: number, z0: number, z1: number, y: number): Vec[] =>
    [P(x0, z1, y), P(x1, z1, y), P(x1, z0, y), P(x0, z0, y)];
  for (const s of [-1, 1]) {
    const seams = [[1.35, 2.5, 8.6, 2.5], [1.38, 4.8, 9.8, 4.8], [1.50, 7.1, 10.4, 7.1], [2.0, 10.25, 5.9, 10.25]];
    if (room) seams.push([1.85,11.7,5.0,11.7]);
    for (let i = 1; i < seams.length; i++) {
      const [a, z0, b, z1] = seams[i - 1], [c, z2, d, z3] = seams[i];
      const q = [P(s*c, z2, low), P(s*d, z3, low), P(s*b, z1, low), P(s*a, z0, low)];
      face(m, q, DECK);
      strip(m, q, .05, .065, 0, 1, SEAM);
      strip(m, q, .11, .12, .03, .97, JADE);
      strip(m, q, .01, .98, .025, .05, INK);
    }
    const edge = room
      ? [[1.12,3.45],[1.24,4.03],[1.53,4.58],[1.92,5.20],[2.65,5.60],[3.47,5.78],[4.39,5.65]]
      : [[1.12,3.45],[1.24,4.03],[1.65,4.46],[2.30,4.67],[3.30,4.65],[4.39,4.42]];
    const rim = room ? -2.92 - room.pit*.43 : -2.92;
    const deckEdge = edge.map(([x, z]) => P(s*x, z, rim));
    // The near rail rises from the stair landing below the radar's lip.
    const tops = edge.map(([x,z], i) => P(s*(x+.10),z+.08,
      rim+.49+Math.sin(i*.65)*.09-(room ? [.40,.39,.14][i] ?? 0 : 0)));
    for (let i = 1; i < edge.length; i++) {
      const [x, z] = edge[i - 1], [u, v] = edge[i];
      const [a, b] = [deckEdge[i - 1], deckEdge[i]];
      face(m, [a, b, P(s*u, v, low), P(s*x, z, low)], PLUM);
      face(m, [a, b, P(s*(u+.44), v-.67, rim), P(s*(x+.44), z-.67, rim)], ALLOY);
    }
    ribPath(m, tops, .045, .064, LILAC, JADE, [ALLOY, PLUM, SEAM], PLUM);
    for (const i of room ? [0,2,4,6] : [0,2,4,5]) {
      const [x,z] = edge[i];
      const foot = P(s*(x+.23),z-.13,rim);
      const post = room ? [foot,tops[i]] : [foot,P(s*(x+.04),z,rim+.21),tops[i]];
      ribPath(m,post,.041,.054,ALLOY,0,[LILAC,PLUM,SEAM],PLUM);
    }
  }
  if (room) {
    // The far deck follows the descending pit so the bow stays visible above it.
    face(m,[P(-2.1,11.7,low-room.depth*1.6),P(2.1,11.7,low-room.depth*1.6),
      P(2.1,5.6,low),P(-2.1,5.6,low)],DECK);
  } else face(m, deck(-2.1, 2.1, 5.6, 10.25, low), DECK);
  const steps = room ? cls === C_DREADNOUGHT ? 8 : 6 : 5;
  const tread = (high-low) / steps;
  for (let i = 0; i < steps; i++) {
    const run = room ? .82/length : .79;
    const z = (room ? 1.66/length : 1.66) + i * run, y = high - i * (high - low) / steps, w = 1.04 + i * .078;
    const q = deck(-w, w, z, z + run, y);
    face(m, q, DECK);
    face(m, [q[0], q[1], P(w, z + run, y - (room ? tread : .364)), P(-w, z + run, y - (room ? tread : .364))], PLUM);
    strip(m, q, .03, .97, .034, .20, INK, .015);
    for (const u of [.07, .86]) strip(m, q, u, u + .07, .072, .155, MINT, .019);
    strip(m, q, .17, .83, .09, .125, JADE, .019);
  }
}

const outline = (cx: number, cy: number, w: number, h: number, corner: number): number[][] => [
  [cx-w+corner, cy-h], [cx+w-corner, cy-h], [cx+w, cy-h+corner], [cx+w, cy+h-corner],
  [cx+w-corner, cy+h], [cx-w+corner, cy+h], [cx-w, cy+h-corner], [cx-w, cy-h+corner],
];

function pod(m: Model, p: Plane, x: number, y: number, w: number, h: number, corner: number, depth: number): void {
  const ring = (pad: number, lift: number): Vec[] =>
    outline(x, y, w + pad, h + pad, corner + pad).map(([u,v]) => on(p, u, v, lift));
  const front = ring(0, 0), crown = ring(3, -.06), shoulder = ring(5, -depth * .61), back = ring(1, -depth);
  join(m, front, crown, [EDGE, LILAC, PLUM, PLUM, SEAM, PLUM, ALLOY, LILAC]);
  join(m, crown, shoulder, [LILAC, ALLOY, LILAC, PLUM]);
  join(m, shoulder, back, [ALLOY, PLUM, SEAM, PLUM]);
  face(m, front, PLUM);
}

interface Station {
  x: number; z: number; floor: number; toe: number;
  panel: number; row: number; deck?: boolean; combat?: boolean;
}

function crew(m: Model, s: number, station?: Station): void {
  // The helm looks across the back of each chair into its own staggered station.
  const z0 = station?.z ?? (s < 0 ? 4.90 : 5.48);
  const x0 = station?.x ?? (s < 0 ? 5.23 : 5.92);
  const toe = station?.toe ?? .28, straight = station ? Math.sqrt(1-toe*toe) : .96;
  const floor = station?.floor ?? -4.05;
  const P = (x: number, z: number, h: number): Vec =>
    H(s * (x0 + x * straight - z * toe), z0 + z * straight + x * toe, floor + h);
  const chairSides = station ? 6 : 8;
  const chairRing = (h: number, w: number, d: number, z: number): Vec[] =>
    Array.from({ length: chairSides }, (_, i) => {
      const a = (i + .5) * Math.PI / (chairSides / 2);
      return P(w * Math.cos(a), z + d * Math.sin(a), h);
    });
  const base = chairRing(.07, .49, .43, .02);
  const seat = chairRing(.76, .53, .52, .08), cushion = chairRing(.90, .47, .48, .12);
  if (!station) {
    const stem = chairRing(.23, .17, .17, .03);
    join(m, base, stem, [LILAC, ALLOY, PLUM]);
    join(m, stem, seat, [SEAM, PLUM]);
  } else join(m, base, seat, [PLUM, SEAM]);
  join(m, seat, cushion, [ALLOY, PLUM, JADE, LILAC]);
  face(m, cushion, PAD);

  const spine = [[-.34,.77], [.34,.77], [.55,1.20], [.54,1.83], [.33,2.17], [0,2.28],
    [-.33,2.17], [-.54,1.83], [-.55,1.20]];
  const shell = (k: number, d: number): Vec[] => spine.map(([x,h]) => P(x*k, -.38 - (h-1)*.19 + d, 1.68 + (h-1.50)*k*1.06));
  const rim = shell(1, 0), center = shell(.74, -.13);
  join(m, rim, center, [ALLOY, PLUM, LILAC, ALLOY]);
  if (station) {
    face(m,center,PAD);
    face(m,rim,PLUM);
  } else {
    const lining = shell(.91,.16);
    join(m,rim,lining,[PLUM,ALLOY]);
    face(m,center,PAD);
    face(m,lining,PAD);
  }
  const badge = [P(-.18,-.73,2.09), P(0,-.76,2.19), P(.18,-.73,2.09), P(0,-.70,1.98)];
  face(m, badge, JADE);
  if (!station) for (const x of [-.51, .51]) {
    ribPath(m, [P(x,-.20,.82), P(x,.12,1.15), P(x,.56,1.14)], .045, .064, ALLOY, JADE,
      [PLUM, LILAC, SEAM], PLUM);
  }

  const u = station ? s*station.panel : s < 0 ? -197 : 201;
  const y = station?.row ?? (s < 0 ? 140 : 144);
  const p = sheet(u, y, z0 + 2.28, -s * (station ? toe : .45), .52);
  if (station) {
    const lip = outline(u,y,21,10,6).map(([x,v]) => on(p,x,v));
    const shell = outline(u,y,24,13,8).map(([x,v]) => on(p,x,v,-.28));
    join(m,lip,shell,[LILAC,ALLOY,PLUM,SEAM,PLUM]);
    face(m,lip,ALLOY);
  } else pod(m, p, u, y, 26, 13, 11, .43);
  const basePoint = on(p,u,y+10,-.31);
  if (station) {
    const [x,,z] = basePoint;
    const foot = H(x+s*.20,z-.35,floor);
    ribPath(m,[basePoint,foot],.13,.18,ALLOY,JADE,[PLUM,SEAM,PLUM],PLUM);
  } else ribPath(m, [basePoint, H(s*6.0,z0+2.3,-3.58), H(s*6.4,z0+2.4,-4.08)], .14, .22, ALLOY, JADE,
    [PLUM, SEAM, PLUM], PLUM);
  const q = rect(p, (u-16)*REF, (y-5-135)*REF, (u+16)*REF, (y+5-135)*REF, .011);
  face(m, q, INK);
  for (let i = 0; i < 4; i++)
    strip(m, q, .12 + i*.20, .24 + i*.20, .24 + i*.08, .38 + i*.08, station?.combat ? CORAL : i === 2 ? LILAC : JADE, .008);
  if (station?.deck) {
    const x = u - s*19;
    const hook = [[x,y+2],[x-s*6,y-5],[x-s*11,y-1],[x-s*10,y+7]].map(([a,b]) => on(p,a,b,.12));
    ribPath(m,hook,.055,.045,LILAC,0,[ALLOY,PLUM],PLUM);
    const [a,b,c] = hook[3];
    block(m,a,b,c,.12,.19,.09,PAD,JADE);
  }
}

function flightBoard(m: Model, sign: Placard[], s: number): void {
  const x = s*159, y = 105, p = sheet(x,y,8.15,-s*.34,.40);
  for (const u of [118,195]) {
    const top = on(p,s*u,y+6,-.34);
    const q = [top, on(p,s*(u+12),y+6,-.34),eye(s*(u+5),135,12.1),eye(s*(u-7),131,12.3)];
    face(m,q,PLUM);
    strip(m,q,.10,.25,.03,.98,ALLOY);
  }
  pod(m,p,x,y,62,10,8,.57);
  const q = rect(p,(x-58)*REF,(y-6-135)*REF,(x+58)*REF,(y+6-135)*REF,.035);
  face(m,q,INK);
  for (let i = 0; i < 12; i++) {
    const u = .027 + i*.079;
    strip(m,q,u,u+.047,.13,.33,i % 4 === 3 ? AMBER : MINT,.015);
    strip(m,q,u,u+.047,.52,.74,i % 3 === 1 ? AMBER : JADE,.015);
  }
  sign.push({ at:on(p,x,y+8,.035),text:s < 0 ? 'LAUNCH' : 'RECOVERY',ink:hex(0xe6edd5),bevel:hex(INK) });
}

function tactical(m: Model, sign: Placard[]): void {
  crew(m, 1, { x:3.75,z:9.6,floor:-4.60,toe:.24,panel:67,row:122,combat:true });
  // The plotted weapons tracks sit on the forward desk, outside the bow's centreline.
  const p = sheet(67,122,11.88,-.24,.52);
  const plot = (x: number,y: number) => on(p,x,y,.045);
  face(m,[plot(51,119),plot(81,119),plot(81,125),plot(51,125)],INK);
  face(m,[plot(53,123),plot(63,120),plot(72,121),plot(63,121.5),plot(54,124)],MINT);
  face(m,[plot(64,124),plot(72,121),plot(79,120),plot(73,122),plot(66,124)],CORAL);
  sign.push({ at:on(p,64,129,.032),text:'TACT',ink:hex(0xffd3d9),bevel:hex(INK) });
}

function flagship(m: Model, sign: Placard[]): void {
  const rim = [[-1.18,1.25],[-1.03,2.24],[-.79,2.68],[.79,2.68],[1.03,2.24],[1.18,1.25]];
  const top = rim.map(([x,z]) => H(x,z,-2.18));
  const base = rim.map(([x,z]) => H(x*1.12,z+.11,-2.48));
  face(m,top,DECK);
  join(m,top,base,[PLUM,ALLOY,JADE,ALLOY,PLUM]);
  strip(m,[top[2],top[3],base[3],base[2]],.06,.94,.27,.55,JADE,.018);
  for (const s of [-1,1]) {
    // The side stairs wrap the raised helm into the first landing.
    for (let i = 0; i < 3; i++) {
      const z = 2.66 + i*.37, h = -2.20 - i*.19, x = .81 + i*.07;
      const q = [H(s*x,z,h),H(s*(x+.62),z,h),H(s*(x+.62),z+.37,h),H(s*x,z+.37,h)];
      face(m,q,ALLOY);
      face(m,[q[3],q[2],H(s*(x+.62),z+.37,h-.19),H(s*x,z+.37,h-.19)],PLUM);
      strip(m,q,.08,.95,.13,.30,JADE,.016);
    }
    // Metal standards follow the sloped shoulder of the canopy.
    const x = s*207, y = 70, p = sheet(x,y,6.9,-s*.47,-.32);
    const leaf = (w: number, h: number, lift: number) =>
      [[-w,-h*.76],[0,-h],[w,-h*.76],[w*.73,h*.48],[0,h],[-w*.73,h*.48]]
        .map(([u,v]) => on(p,x+u,y+v,lift));
    ribPath(m,[eye(s*234,21,3.8),eye(s*223,37,5.0),on(p,x+s*5,y-20,-.16)],.11,.10,PLUM,JADE,
      [ALLOY,PLUM,SEAM],PLUM);
    join(m,leaf(13,25,.03),leaf(15,27,-.13),[LILAC,ALLOY,PLUM]);
    face(m,leaf(13,25,.03),PLUM);
    const crest = (u: number,v: number) => on(p,x+u,y+v,.058);
    face(m,[crest(0,-17),crest(4,-5),crest(0,4),crest(-4,-5)],MINT);
    for (const t of [-1,1])
      face(m,[crest(t*2,5),crest(t*4,-5),crest(t*9,-10),crest(t*7,0)],JADE);
    sign.push({ at:on(p,x,y+12,.058),text:s < 0 ? 'VINE' : 'ROOT',ink:hex(0xded3ed),bevel:hex(INK) });
  }
}

function fitRoom(m: Model, sign: Placard[], cls: Exclude<BridgeClass, typeof C_DESTROYER>): void {
  const room = rooms[cls], deck = cls === C_CARRIER, combat = cls === C_BATTLECRUISER;
  const floor = -4.06-room.pit;
  for (const s of [-1,1]) {
    crew(m,s,{ x:7.85*room.width,z:7.4*room.depth,floor,toe:.17,panel:176,row:deck ? 134 : 124,deck,combat });
    crew(m,s,{ x:5.55*room.width,z:4.8*room.depth,floor,toe:.43,panel:218,row:deck ? 158 : 146,deck,combat });
    if (cls === C_DREADNOUGHT)
      crew(m,s,{ x:6.5,z:14,floor,toe:.15,panel:95,row:114 });
  }
  pit(m,cls);
  bands(m,false,room,combat);
  bands(m,true,room,combat);
  if (combat) tactical(m,sign);
  if (deck) for (const s of [-1,1]) flightBoard(m,sign,s);
  if (cls === C_DREADNOUGHT) {
    bands(m,true,room,false,true);
    flagship(m,sign);
  }
  lens(m,cls);
}

const STICK: Vec = [1.33, -.88, 1.31], THROTTLE: Vec = [-1.33, -.89, 1.31];
const controlMetal = (c: number): number => {
  if (c === 0xf2c14e) return LILAC;
  if (c === 0xd3a04d) return ALLOY;
  return c === 0x725035 ? PLUM : c;
};

function screens(m: Model): Vec[] {
  return [-1, 1].map(s => {
    const pivot = s > 0 ? STICK : THROTTLE;
    const cap = [eye(s*159, 258, 1.66), eye(s*176, 244, 1.48), eye(s*221, 245, 1.32),
      eye(s*247, 269, 1.09), eye(s*225, 328, 1.01), eye(s*155, 305, 1.28)];
    const edge = cap.map(([x,y,z]): Vec => [x, y-.20, z+.09]);
    face(m, cap, ALLOY);
    join(m, cap, edge, [LILAC, PLUM, LILAC, SEAM]);
    block(m, pivot[0], pivot[1] - .12, pivot[2] - .20, .14, .11, .32, PLUM, JADE);
    const x = s * 100, y = 227;
    const p = sheet(x, y, 2.30, -s * .35, .47);
    pod(m, p, x, y, 56, 32, 13, .32);
    const stem = [on(p,x+s*12,249,-.20),on(p,x+s*43,245,-.23),eye(x+s*70,301,1.62),eye(x+s*33,302,1.73)];
    face(m,stem,PLUM);
    strip(m,stem,.76,.88,.10,1,JADE,.014);
    const glass = outline(x, y, 51, 28, 9).map(([u,v]) => on(p, u, v, .013));
    const bezel = outline(x, y, 53, 30, 10).map(([u,v]) => on(p, u, v, .023));
    join(m, bezel, glass, [JADE, PLUM, SEAM, SEAM, SEAM, PLUM, ALLOY, JADE]);
    face(m, glass, INK, 0, 0, s > 0 ? 1 : 0);
    return on(p, x, y);
  });
}

const inst = (kind: Instrument['kind'], w: number, h: number, x: number, y: number): Instrument =>
  ({ kind, w, h, x: x*REF, y: (y-135)*REF });
const instruments = [
  inst('ann', 50, 15, 0, 169), inst('arm', 40, 15, -128, 149),
  inst('nav', 30, 30, 137, 147), inst('strip', 52, 5, 102, 180),
];
const SIGHT = sheet(0, 81, 7.65, 0, .17);
const combiner = [[-24,112],[24,112],[29,105],[32,82],[26,66],[13,57],[0,54],
  [-13,57],[-26,66],[-32,82],[-29,105]].map(([x,y]) => on(SIGHT, x, y));

function fitHelm(m: Model) {
  const planes = [sheet(0,169,7.8,0,.34), sheet(-128,149,5.35,.31,.37),
    sheet(137,147,5.23,-.37,.35), sheet(102,180,3.9,-.25,.50)];
  const plan = [[0,169,34,15,9], [-128,151,29,17,11], [137,147,24,24,8], [102,180,33,7,5]];
  planes.forEach((p, i) => {
    const [x,y,w,h,c] = plan[i];
    pod(m,p,x,y,w,h,c,.35);
    instrumentWindow(m,p,instruments[i],FIRST_INSTRUMENT+i,metal,i === 3 ? 1 : 2);
  });
  const signals = sheet(-103,184,3.95,.25,.5);
  pod(m, signals, -103, 184, 36, 8, 5, .31);
  const jewels = ([['PWR',S_PWR], ['ENG',S_ENG], ['JAM',S_JAM]] as const).map(([label,sig], i) => {
    const x = (-131 + i * 20)*REF;
    const j = jewelLamp(m, signals, { label, sig, ink: i+5 }, x, x+11*REF, (184-135)*REF, metal);
    return { ...j, inkColor: hex(0xdaefe5), bevel: hex(INK) };
  });
  const scope = sheet(-59,151,5.65,.16,.37);
  const ring = (w: number, h: number, lift: number): Vec[] =>
    Array.from({ length: 16 }, (_, i) => {
      const a = i * Math.PI / 8;
      return on(scope, -59+w*Math.cos(a), 151+h*Math.sin(a), lift);
    });
  const lip = ring(25,24,.039), glass = ring(22,21,.008);
  join(m, ring(32,27,-.32), lip, [ALLOY, PLUM, LILAC, ALLOY]);
  join(m, lip, glass, [JADE, PLUM, SEAM, LILAC]);
  face(m, glass, INK, 0, 0, 2);
  const radar = on(scope,-59,151);
  const lamps = [-78,-66,-53,-41].map((x,i) => {
    const p = on(scope,x,173,.034);
    lamp(m,p,[.071,.049,.028],INK,JADE,i+1);
    return p;
  });

  combinerFrame(m, combiner, (x,y) => on(SIGHT,x*F,135-y*F), LILAC, JADE);
  const proj = sheet(0,118,8.36,0,.63);
  pod(m, proj, 0, 119, 16, 5, 4, .30);
  const attack = [H(-.89,8.8,-4.03),H(.89,8.8,-4.03),on(planes[0],22,178,-.14),on(planes[0],-22,178,-.14)];
  face(m,attack,PLUM);
  for (const s of [-1,1]) {
    ribPath(m, [on(planes[0],s*24,158,-.21), eye(s*24,128,8.12), on(SIGHT,s*24,112)], .045, .044, ALLOY, JADE,
      [LILAC, PLUM, SEAM], PLUM);
  }
  for (const s of [-1,1]) {
    ribPath(m, [on(proj,s*13,120,-.06),eye(s*24,128,8.12)], .028, .043, PLUM, JADE, [ALLOY, SEAM, PLUM], PLUM);
  }
  const placards = [
    { at: on(planes[1],-144,161,.018), text: 'MASTER' },
    { at: on(planes[0],-11,180,.018), text: 'THYREN' },
  ].map(p => ({ ...p, ink: hex(0xded3ed), bevel: hex(INK) }));
  return { radar, lamps, jewels, placards, projector: on(proj,0,117,.027) };
}

const BOW_CUT = [-2.5, 28, -3.5, 2.5, 43, 3.2] as const;

function fineBow(): Model {
  const m: Model = [], scale = 150 / 84, eyeHeight = 7.9346;
  // Follow the round mantle into the needle and keep its mint nerve on the ridge.
  const stations = [[28,2.52,2.65,1.8], [30,2.53,2.56,1.71], [34,2.53,2.04,1.39],
    [38,2.54,1.62,.77], [41,2.29,1.02,.08], [42.5,1.04,.73,-.63]];
  const section = ([z,w,top,edge]: number[], s: number): Vec[] =>
    [[0,top],[w*.39,top*.93],[w*.76,top*.67+edge*.33],[w,edge]].map(([x,y]) =>
      H(s*x*scale,z*scale-27,(y-eyeHeight)*scale));
  for (const s of [-1,1]) for (let i = 1; i < stations.length; i++) {
    const a = section(stations[i-1],s), b = section(stations[i],s);
    for (let j = 0; j < a.length-1; j++) {
      const q = [a[j],a[j+1],b[j+1],b[j]];
      skin(m,q[0],q[1],q[2],q[3], [i%2 ? LILAC : ALLOY, ALLOY, PLUM][j]);
      if (j === 0) strip(m,q,0,.53,0,1,MINT,.065);
      else {
        strip(m,q,.02,.98,.82,.87,SEAM,.033);
        strip(m,q,.02,.98,.87,.91,LILAC,.037);
      }
    }
  }
  return m;
}

const shade = shadeTable((c, level) => level < 1
  ? mix(hex(0x261a2a), c, level)
  : mix(c, hex(0xffeddd), Math.min(1, (level-1)*.79)));

function bridge(cls: BridgeClass): CockpitDesign {
  return {
    style: { ramp: [0x1e1028,0x341e48,0x52366e,0x74558e], trim: MINT, glow: MINT,
      screen: 0x08180f, motif: 'vine', head: 'tendril' },
    pictureSize: [78,40],
    headReach: 1.35,
    bowCut: BOW_CUT,
    build() {
      const cabin: Model = [];
      const display = screens(cabin);
      const { radar, lamps, jewels, placards, projector } = fitHelm(cabin);
      if (cls === C_DESTROYER) {
        for (const s of [-1,1]) crew(cabin,s);
        pit(cabin,cls);
        bands(cabin,false);
        bands(cabin,true);
        lens(cabin,cls);
      } else fitRoom(cabin,placards,cls);
      return {
        cabin, instruments, controls: buildControls(STICK,THROTTLE,controlMetal),
        combiner, projector, placards, jewels,
        screenLights: [...display,radar], lampLights: lamps,
        statusLamps: [
          [hex(0x344059),hex(MINT)], [hex(0x3e3451),hex(0xd3f08e)],
          [hex(0x543451),hex(0xff8488)], [hex(0x385354),hex(0x92ffcc)],
        ],
        displayOff: hex(INK),
        radar: { diameter: 39, ground: hex(0x0d221d), grid: hex(0x315e54), mark: hex(MINT), glass: hex(0x10241f) },
        light: { shade, spill: hex(0x648e91), sunRim: hex(0xffeddc) },
        bow: fineBow(), bowNear: 13,
      };
    },
  };
}

export const thyrenDestroyer = bridge(C_DESTROYER);
export const thyrenCruiser = bridge(C_CRUISER);
export const thyrenBattlecruiser = bridge(C_BATTLECRUISER);
export const thyrenCarrier = bridge(C_CARRIER);
export const thyrenDreadnought = bridge(C_DREADNOUGHT);
