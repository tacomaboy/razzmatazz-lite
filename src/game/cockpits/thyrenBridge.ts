import { hex, mix } from '../../render/color';
import type { Vec } from '../../render/mesh';
import { horizon } from '../../ui/cockpit/design';
import { S_ENG, S_JAM, S_PWR } from '../../ui/cockpit/sig';
import { C_DESTROYER } from '../races';
import { block, bowTransform, buildControls, combinerFrame, face, FIRST_INSTRUMENT, F_REF,
  instrumentWindow, jewelLamp, join, lamp, onPlane, pane, plane, rect, ribPath, shadeTable, strip, stud,
  type CockpitDesign, type Instrument, type Model, type Plane } from './kit';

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

function lens(m: Model): void {
  // The four courses of glass roll from the coaming into the brow. The
  // outer stations turn aft around the crew pods and close the side panes.
  const tracks = [
    [[0, 184, 10.8], [98, 183, 10.3], [181, 172, 9.2], [252, 160, 7.1], [287, 147, 4.2]],
    [[0, 119, 9.3], [88, 122, 8.9], [155, 122, 7.9], [228, 116, 6.1], [274, 110, 3.8]],
    [[0, 58, 6.8], [72, 62, 6.6], [114, 70, 6.0], [195, 77, 4.9], [252, 88, 3.3]],
    [[0, 9, 4.7], [51, 11, 4.6], [82, 19, 4.25], [156, 35, 3.85], [227, 62, 2.9]],
    [[0, 2, 3.3], [38, 3, 3.25], [57, 6, 3.15], [119, 14, 2.9], [190, 38, 2.4]],
  ];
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
    const marks = tracks.map(row => row[2]);
    const offsets = [-5.9, -4.6, -3.4, -2.8, -2.4];
    const rib = (u: number, dz: number): Vec[] =>
      marks.map(([x, y, z], i) => eye(s * (x + offsets[i] * u), y, z + dz));
    const beads = [rib(-1, .035), rib(-.27, -.071), rib(.53, -.094), rib(1, .02)];
    for (let i = 1; i < marks.length; i++) {
      for (let k = 0; k < 3; k++)
        skin(m, beads[k][i - 1], beads[k][i], beads[k + 1][i], beads[k + 1][i - 1], [PLUM, LILAC, ALLOY][k]);
      const a = rib(.04, -.103), b = rib(.21, -.103);
      skin(m, a[i - 1], a[i], b[i], b[i - 1], JADE);
    }
    const sill = rings[0];
    ribPath(m, sill, .055, .064, PLUM, JADE, [ALLOY, SEAM, INK], SEAM);
    for (let i = 1; i < sill.length; i++) {
      const under = ([x, y, z]: Vec): Vec => [x, y - 2.2, z + .1];
      skin(m, sill[i - 1], sill[i], under(sill[i]), under(sill[i - 1]), PLUM);
    }
  }
}

function bands(m: Model, upper: boolean): void {
  const stations = 7;
  const arc = (t: number, z: number, h: number): Vec => {
    const a = t * 1.05, bulge = Math.sin(Math.PI * Math.abs(t)) ** 2;
    return H((upper ? 13.4 : 8.9) * Math.sin(a),
      (upper ? 10.35 : 5.95) - (upper ? 4.6 : 3.6) * (1 - Math.cos(a)) * 2 + z,
      (upper ? -2.63 : -3.13) + bulge * .40 + h);
  };
  // Sections round over from the broad crown into a recessed belly.
  const section = upper
    ? [[.50, -.13], [.10, 0], [-.24, -.12], [-.43, -.34], [-.30, -.50], [.10, -.55]]
    : [[.63, -.23], [.16, 0], [-.19, -.05], [-.52, -.30], [-.54, -.62], [-.16, -.85]];
  const tones = [ALLOY, LILAC, PLUM, ALLOY, SEAM];
  for (const s of [-1, 1]) for (let i = 0; i < stations; i++) {
    // The middle is the attack console above and the pit entrance below.
    const start = upper ? .19 : .27;
    const a = s * (start + (1 - start) * i / stations), b = s * (start + (1 - start) * (i + 1) / stations);
    for (let j = 1; j < section.length; j++) {
      const [z0, h0] = section[j - 1], [z1, h1] = section[j];
      const q = [arc(a, z0, h0), arc(b, z0, h0), arc(b, z1, h1), arc(a, z1, h1)];
      face(m, q, tones[j - 1]);
      if (j === 3) {
        strip(m, q, 0, 1, .79, .87, JADE, .013);
        if (i % 3 === 1) {
          strip(m, q, .10, .77, .16, .61, INK, .011);
          strip(m, q, .17, .49, .27, .38, MINT, .016);
          strip(m, q, .53, .65, .27, .38, 0xadb88f, .016);
        }
      }
      if (upper && j === 5) {
        face(m, [q[3], q[2], arc(b,.52,-1.88), arc(a,.52,-1.88)], PLUM);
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

function pit(m: Model): void {
  const low = -4.06, high = -2.24;
  const deck = (x0: number, x1: number, z0: number, z1: number, y: number): Vec[] =>
    [H(x0, z1, y), H(x1, z1, y), H(x1, z0, y), H(x0, z0, y)];
  for (const s of [-1, 1]) {
    const seams = [[1.35, 2.5, 8.6, 2.5], [1.38, 4.8, 9.8, 4.8], [1.50, 7.1, 10.4, 7.1], [2.0, 10.25, 5.9, 10.25]];
    for (let i = 1; i < seams.length; i++) {
      const [a, z0, b, z1] = seams[i - 1], [c, z2, d, z3] = seams[i];
      const q = [H(s*c, z2, low), H(s*d, z3, low), H(s*b, z1, low), H(s*a, z0, low)];
      face(m, q, DECK);
      strip(m, q, .05, .065, 0, 1, SEAM);
      strip(m, q, .11, .12, .03, .97, JADE);
      strip(m, q, .01, .98, .025, .05, INK);
    }
    const edge = [[1.12, 3.45], [1.24, 4.03], [1.65, 4.46], [2.30, 4.67], [3.30, 4.65], [4.39, 4.42]];
    const rim = -2.92;
    const deckEdge = edge.map(([x, z]) => H(s*x, z, rim));
    const tops = edge.map(([x, z], i) => H(s*(x + .10), z + .08, rim + .49 + Math.sin(i * .65) * .09));
    for (let i = 1; i < edge.length; i++) {
      const [x, z] = edge[i - 1], [u, v] = edge[i];
      const [a, b] = [deckEdge[i - 1], deckEdge[i]];
      face(m, [a, b, H(s*u, v, low), H(s*x, z, low)], PLUM);
      face(m, [a, b, H(s*(u+.44), v-.67, rim), H(s*(x+.44), z-.67, rim)], ALLOY);
    }
    ribPath(m, tops, .045, .064, LILAC, JADE, [ALLOY, PLUM, SEAM], PLUM);
    for (const i of [0, 2, 4, 5]) {
      const [x, z] = edge[i];
      ribPath(m, [H(s*(x+.23), z-.13, rim), H(s*(x+.04), z, rim+.21), tops[i]],
        .041, .054, ALLOY, 0, [LILAC, PLUM, SEAM], PLUM);
    }
  }
  face(m, deck(-2.1, 2.1, 5.6, 10.25, low), DECK);
  for (let i = 0; i < 5; i++) {
    const z = 1.66 + i * .79, y = high - i * (high - low) / 5, w = 1.04 + i * .078;
    const q = deck(-w, w, z, z + .79, y);
    face(m, q, DECK);
    face(m, [q[0], q[1], H(w, z + .79, y - .364), H(-w, z + .79, y - .364)], PLUM);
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

function crew(m: Model, s: number): void {
  // The helm looks across the back of each chair into its own staggered station.
  const z0 = s < 0 ? 4.90 : 5.48;
  const P = (x: number, z: number, h: number): Vec =>
    H(s * ((s < 0 ? 5.23 : 5.92) + x * .96 - z * .28), z0 + z * .96 + x * .28, -4.05 + h);
  const chairRing = (h: number, w: number, d: number, z: number): Vec[] =>
    Array.from({ length: 8 }, (_, i) => {
      const a = (i + .5) * Math.PI / 4;
      return P(w * Math.cos(a), z + d * Math.sin(a), h);
    });
  const base = chairRing(.07, .49, .43, .02), stem = chairRing(.23, .17, .17, .03);
  const seat = chairRing(.76, .53, .52, .08), cushion = chairRing(.90, .47, .48, .12);
  join(m, base, stem, [LILAC, ALLOY, PLUM]);
  join(m, stem, seat, [SEAM, PLUM]);
  join(m, seat, cushion, [ALLOY, PLUM, JADE, LILAC]);
  face(m, cushion, PAD);

  const spine = [[-.34,.77], [.34,.77], [.55,1.20], [.54,1.83], [.33,2.17], [0,2.28],
    [-.33,2.17], [-.54,1.83], [-.55,1.20]];
  const shell = (k: number, d: number): Vec[] => spine.map(([x,h]) => P(x*k, -.38 - (h-1)*.19 + d, 1.68 + (h-1.50)*k*1.06));
  const rim = shell(1, 0), center = shell(.74, -.13), lining = shell(.91, .16);
  join(m, rim, center, [ALLOY, PLUM, LILAC, ALLOY]);
  join(m, rim, lining, [PLUM, ALLOY]);
  face(m, center, PAD);
  face(m, lining, PAD);
  const badge = [P(-.18,-.73,2.09), P(0,-.76,2.19), P(.18,-.73,2.09), P(0,-.70,1.98)];
  face(m, badge, JADE);
  for (const x of [-.51, .51]) {
    ribPath(m, [P(x,-.20,.82), P(x,.12,1.15), P(x,.56,1.14)], .045, .064, ALLOY, JADE,
      [PLUM, LILAC, SEAM], PLUM);
  }

  const u = s < 0 ? -197 : 201;
  const y = s < 0 ? 140 : 144;
  const p = sheet(u, y, z0 + 2.28, -s * .45, .52);
  pod(m, p, u, y, 26, 13, 11, .43);
  const basePoint = on(p,u,y+10,-.31);
  ribPath(m, [basePoint, H(s*6.0,z0+2.3,-3.58), H(s*6.4,z0+2.4,-4.08)], .14, .22, ALLOY, JADE,
    [PLUM, SEAM, PLUM], PLUM);
  const q = rect(p, (u-16)*REF, (y-5-135)*REF, (u+16)*REF, (y+5-135)*REF, .011);
  face(m, q, INK);
  for (let i = 0; i < 4; i++)
    strip(m, q, .12 + i*.20, .24 + i*.20, .24 + i*.08, .38 + i*.08, i === 2 ? LILAC : JADE, .008);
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

export const thyrenDestroyer: CockpitDesign = {
  style: { ramp: [0x1e1028,0x341e48,0x52366e,0x74558e], trim: MINT, glow: MINT,
    screen: 0x08180f, motif: 'vine', head: 'tendril' },
  pictureSize: [78,40],
  headReach: 1.35,
  bowCut: BOW_CUT,
  build() {
    const cabin: Model = [];
    const display = screens(cabin);
    const { radar, lamps, jewels, placards, projector } = fitHelm(cabin);
    for (const s of [-1,1]) crew(cabin,s);
    pit(cabin);
    bands(cabin,false);
    bands(cabin,true);
    lens(cabin);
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

// Bigger ships fly from the destroyer bridge until each gets its own grander room.
export const thyrenCruiser: CockpitDesign = thyrenDestroyer;
export const thyrenBattlecruiser: CockpitDesign = thyrenDestroyer;
export const thyrenCarrier: CockpitDesign = thyrenDestroyer;
export const thyrenDreadnought: CockpitDesign = thyrenDestroyer;
