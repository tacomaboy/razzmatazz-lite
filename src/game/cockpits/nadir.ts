import { hex } from '../../render/color';
import type { Vec } from '../../render/mesh';
import { S_ENG, S_JAM, S_PWR } from '../../ui/cockpit/sig';
import type { Style } from '../../ui/cockpit/kit';
import { at, block, bowTransform, buildControls, combinerFrame, face, FIRST_INSTRUMENT, F_REF,
  instrumentWindow, jewelLamp, join, lamp, onPlane, pane, plane, radarDish, rect, rib, ribPath,
  screenHousing, shadeTable, slab, strip, stud, vent, type CockpitDesign, type Instrument,
  type Model, type Placard, type Plane } from './kit';

const PALE = 0xb8b4cc, STEEL = 0x78798e, SHELL = 0x565969, DARK = 0x262833;
const SEAL = 0x171923, LIP = 0xa0a2b9, VIOLET = 0x7663a1, WARN = 0xd1aa68;
const metal = { panel: STEEL, iron: DARK, bronze: SHELL, gold: LIP, gilt: PALE,
  ivory: PALE, bevel: PALE, seam: SEAL, dark: SEAL };
const style: Style = { ramp: [0x101018, 0x1e1e28, 0x30303e, 0x4c4c5e], trim: 0x8a8aa6,
  glow: 0xb8d4f0, screen: 0x080a12, motif: 'slit', head: 'round' };

// Lay out the rest view in pixels, then give each assembly its own depth and slope.
const point = (x: number, y: number, z: number): Vec => [x * z / F_REF, -y * z / F_REF, z];
function panel(x: number, y: number, z: number, toe = 0, rake = .22): Plane {
  const p = point(x, y, z);
  return plane(p, [p[0] + 1, p[1], z + toe], [p[0], p[1] + 1, z + rake]);
}

function beam(m: Model, a: Vec, b: Vec, w: number, d: number, c = STEEL): void {
  rib(m, a, b, w, d, c, LIP, [SHELL, DARK], DARK);
}

function rail(m: Model, path: Vec[], w: number, d: number): void {
  ribPath(m, path, w, d, STEEL, LIP, [SHELL, DARK], DARK);
}

function rounded(x0: number, y0: number, x1: number, y1: number, r: number): [number, number][] {
  const corners = [[x1-r, y0+r], [x1-r, y1-r], [x0+r, y1-r], [x0+r, y0+r]];
  return corners.flatMap(([x,y], i) => [0, 1, 2, 3].map(j => {
    const a = (i - 1 + j / 3) * Math.PI / 2;
    return [x + r * Math.cos(a), y + r * Math.sin(a)];
  }));
}

function windowBay(m: Model, p: Plane, bounds: readonly [number, number, number, number],
  radius: number, width: number, tint: number, surround: readonly [number, number, number, number]): void {
  const [x0,y0,x1,y1] = bounds;
  const g = rounded(x0,y0,x1,y1,radius).map(([x,y]) => onPlane(p,x,y,.016));
  const gasket = rounded(x0-2,y0-2,x1+2,y1+2,radius+2).map(([x,y]) => onPlane(p,x,y,.027));
  const rim = rounded(x0-width,y0-width,x1+width,y1+width,radius+width)
    .map(([x,y]) => onPlane(p,x,y,.055));
  // Back the raised rim with continuous pressure skin, including behind the rounded corners.
  const skin = rounded(x0-3,y0-3,x1+3,y1+3,radius+3).map(([x,y]) => onPlane(p,x,y));
  const [a,b,c,d] = rect(p,...surround,0);
  join(m,skin,[b,b,b,b,c,c,c,c,d,d,d,d,a,a,a,a],[SHELL]);
  join(m, g, gasket, [DARK]);
  join(m, gasket, rim, [STEEL, LIP, SHELL, STEEL]);
  pane(m, g, tint, .045);
}

function frame(m: Model, kind: Hull): void {
  const ends = (x0: number, y0: number, x1: number, y1: number, z: number, c: number, w: number) =>
    beam(m, point(x0,y0,z), point(x1,y1,z), w, .08, c);
  if (kind === 'fighter') {
    const z = 2.72, p = panel(0, 0, z, 0, 0);
    windowBay(m,p,[-225,-135,225,111],25,9,0xa6a9d4,[-286,-194,286,142]);
    for (const s of [-1,1]) {
      const pillar = rect(p,s*225,-111,s*267,110,.018);
      face(m,pillar,SHELL);
      strip(m,pillar,0,.10,0,1,DARK);
      for (const t of [.16,.38,.60,.82]) stud(m,pillar,.28,t,.024,PALE);
      ends(s*96,-142,s*98,103,z-.085,STEEL,.049);
      ends(s*225,-93,s*96,-93,z-.085,SHELL,.026);
      rail(m,[point(s*97,-131,z),point(s*109,-156,2.03),point(s*154,-205,1.22)],.047,.07);
    }
    return;
  }

  const heavy = kind === 'transport', z = heavy ? 3.05 : 3.47;
  const top = heavy ? -102 : -126;
  windowBay(m,panel(0,0,z,0,0),[-94,top,94,108],15,heavy ? 10 : 5,0xa6a9d4,[-104,top-60,104,142]);
  for (const s of [-1,1]) {
    // The outer panes wrap toward the crew and sit a step below the centre pane.
    const p = panel(s*100,0,z,s * (heavy ? -.24 : -.38),0);
    const edge = heavy ? 223 : 238;
    const [x0,x1] = s < 0 ? [-edge,-106] : [106,edge];
    windowBay(m,p,[x0,top+19,x1,111],14,heavy ? 10 : 5,0x8697bd,
      s < 0 ? [-284,top-60,-98,142] : [98,top-60,284,142]);
    const jamb = rect(p,s*(edge+8),top+28,s*277,133,.003);
    strip(m,jamb,.17,.23,0,1,STEEL);
    strip(m,jamb,.28,.34,0,1,SEAL);
    for (const v of [.14,.4,.66,.9]) stud(m,jamb,.4,v,.023,LIP);
    const upright = [onPlane(p,s*100,top-8,.13),onPlane(p,s*100,105,.13)] as const;
    beam(m,...upright,heavy ? .103 : .058,heavy ? .15 : .09);
    for (const t of [.18,.46,.75]) {
      const [x,y,d] = at(upright[0],upright[1],t);
      block(m,x,y,d-.10,.027,.033,.014,LIP,DARK);
    }
  }
  if (heavy) {
    // A load-bearing transom below the eyebrow panes and service boxes on the header.
    ends(-254,-76,254,-76,2.91,SHELL,.107);
    ends(-254,-79,254,-79,2.84,STEEL,.023);
    const p = panel(0,0,2.86,0,0);
    face(m,rect(p,-260,-165,260,-105,0),SHELL);
    for (const x of [-196,-112,0,112,196]) {
      const q = rect(p,x-35,-141,x+35,-108,.032);
      slab(m,q,rect(p,x-37,-144,x+37,-106,0),DARK,metal);
      vent(m,q,.12,.88,.32,3,.16,.079,SEAL,.008);
    }
  } else {
    ends(-258,-134,258,-134,3.12,SHELL,.079);
  }
}

function nameplate(m: Model, labels: Placard[], p: Plane, x: number, y: number, text: string, w: number): void {
  const q = rect(p,x-w/2,y-5,x+w/2,y+5,.016);
  face(m,q,DARK);
  strip(m,q,0,1,0,.14,LIP,.004);
  labels.push({ at: onPlane(p,x,y,.020), text, ink: hex(0xd8daf0), bevel: hex(SEAL) });
}

function pod(m: Model, x: number, y: number, z: number, side: 0 | 1, w: number, h: number,
  toe: number): Vec {
  const p = panel(x,y,z,toe,.39);
  const delta = (side ? 1 : -1) * 4;
  // The face is toed in, with a slight keystone and enough spare glass for head travel.
  const pos = (u: number, v: number, d: number): Vec => {
    const q = onPlane(p,x+delta*u*v+u*(w/2+7),y+v*(h/2+6),0);
    return [q[0],q[1],q[2]+d*.21];
  };
  screenHousing(m,(u,v,d) => pos(u,v,d+.13),side,[1,1],metal);
  const foot = rect(p,x-w/2-12,y+h/2+7,x+w/2+12,y+h/2+32,-.088);
  slab(m,foot,rect(p,x-w/2-13,y+h/2+6,x+w/2+13,y+h/2+33,-.25),SHELL,metal);
  for (const u of [.055,.945]) {
    stud(m,foot,u,.26,.018,PALE);
    stud(m,foot,u,.78,.018,LIP);
  }
  return point(x,y,z);
}

function instrument(m: Model, p: Plane, i: Instrument, index: number): void {
  const w = i.w / 2 + 5, h = i.h / 2 + 5;
  slab(m,rect(p,i.x-w,i.y-h,i.x+w,i.y+h,0),rect(p,i.x-w-2,i.y-h-1,i.x+w+2,i.y+h+3,-.15),SHELL,metal,false);
  instrumentWindow(m,p,i,FIRST_INSTRUMENT + index,metal,1);
}

function sill(m: Model, kind: Hull, y: number): Plane {
  const rear = kind === 'fighter' ? 1.91 : kind === 'shuttle' ? 2.43 : 2.30;
  const top = [point(-269,y,rear),point(269,y,rear),point(280,y+13,rear-.38),point(-280,y+13,rear-.38)];
  face(m,top,STEEL);
  const q = [top[3],top[2],point(328,158,rear-.46),point(-328,158,rear-.46)];
  face(m,q,SHELL);
  strip(m,q,0,1,0,.048,LIP);
  strip(m,q,0,1,.061,.107,SEAL);
  for (const u of [.09,.22,.35,.5,.65,.78,.91]) {
    strip(m,top,u-.002,u+.002,0,1,SEAL);
    stud(m,top,u+.017,.64,.018,LIP);
  }
  return plane(q[0],q[1],q[2]);
}

function gripDeck(m: Model, p: Vec, side: number, kind: Hull): void {
  const [x,y,z] = p, reach = kind === 'fighter' ? .51 : .70;
  const a: Vec = [x-side*.07,y-.145,z+.48], b: Vec = [x+side*reach,y-.145,z+.48];
  const c: Vec = [x+side*reach,y-.16,z-.28], d: Vec = [x-side*.14,y-.16,z-.28];
  const top = [a,b,c,d];
  const lower = top.map(([x,y,z]): Vec => [x,y-.48,z+.065]);
  face(m,top,STEEL);
  join(m,top,lower,[DARK,SHELL,DARK,SHELL]);
  strip(m,top,.06,.62,.07,.15,VIOLET);
  vent(m,top,.29,.61,.19,4,.046,.023,SEAL,.009);
  for (const u of [.18,.63]) stud(m,top,u,.14,.015,LIP);
  if (kind === 'transport') {
    beam(m,at(a,d,.1),at(a,d,.85),.018,.022,LIP);
    for (let i = 0; i < 4; i++) strip(m,top,.16+i*.09,.20+i*.09,.35,.49,i % 2 ? DARK : WARN,.012);
  }
}

function backup(m: Model, labels: Placard[], p: Plane, x: number, y: number, title: string): void {
  const q = rect(p,x-24,y-13,x+24,y+13,0);
  slab(m,q,rect(p,x-26,y-14,x+26,y+15,-.20),STEEL,metal);
  strip(m,q,.08,.92,.35,.82,SEAL);
  for (let i=0;i<5;i++) strip(m,q,.14+i*.15,.20+i*.15,.49,.68,i === 3 ? WARN : VIOLET,.009);
  nameplate(m,labels,p,x,y-6,title,35);
}

function sight(m: Model, y: number) {
  const z = 1.64, p = panel(0,0,z,0,.16);
  const glass = [[-42,-7],[42,-7],[48,-63],[41,-71],[-41,-71],[-48,-63]]
    .map(([x,y]) => onPlane(p,x,y));
  combinerFrame(m,glass,(x,y) => onPlane(p,x*F_REF,-y*F_REF),LIP,SHELL);
  const projector = onPlane(p,0,-1,.075);
  // The beat strip stays on the nose line while the projector moves with the pilot's head.
  slab(m,rect(p,-31,-5,31,4,.074),rect(p,-34,-6,34,7,-.037),DARK,metal,false);
  for (const side of [-1,1]) {
    const a = onPlane(p,side*29,-6), b = point(side*25,y+1,z+.37);
    beam(m,a,b,.015,.027,DARK);
    block(m,...b,.041,.028,.048,DARK,STEEL);
  }
  return { combiner: glass, projector };
}

function radar(m: Model, y: number, z: number) {
  const p = panel(0,y,z,0,.42);
  const ring = (r: number, lift: number): Vec[] => Array.from({length: 12},(_,i) => {
    const a = i * Math.PI / 6;
    return onPlane(p,r*Math.cos(a),y+r*Math.sin(a),lift);
  });
  radarDish(m,ring(34,-.08),ring(31,.045),ring(27,.016),ring(27,.015),
    [DARK,STEEL,SHELL], [LIP,VIOLET,STEEL]);
  const lights: Vec[] = [];
  for (const x of [-31,-24,24,31]) {
    const a = onPlane(p,x,y+16,.045);
    lights.push(a);
    lamp(m,a,[.018,.012,.015],DARK,LIP,lights.length);
  }
  return { p, lights };
}

type Hull = 'fighter' | 'shuttle' | 'transport';

interface Bow {
  eyeY: number; eyeZ: number; scale: number;
  root: number; neck: number; flange: number; tip: number; half: number; top: number;
}
const tip = Math.atan(.32 * Math.tan(40 * Math.PI / 180));
const cab = bowTransform(tip);

// The voxels describe a pressure sphere stepping down to a blunt, banded docking tube.
function fineBow(b: Bow): Model {
  const m: Model = [];
  const ring = (y: number, width: number, top: number): Vec[] => Array.from({ length: 10 }, (_,i) => {
    const a = (i+.5) * Math.PI / 5;
    return cab(width*Math.sin(a)*b.scale,(y-b.eyeY)*b.scale,
      (top-width*.91*(1-Math.cos(a))-b.eyeZ)*b.scale);
  });
  const shoulder = ring(b.root,b.half*1.23,b.top+.48);
  const tube = ring(b.neck,b.half*.89,b.top-.23);
  const flange0 = ring(b.flange,b.half*.89,b.top-.23);
  const flange1 = ring(b.flange+.12,b.half,b.top);
  const nose = ring(b.tip,b.half,b.top);
  const end = ring(b.tip+.035,b.half*.70,b.top-.31);
  join(m,shoulder,tube,[PALE,STEEL,STEEL,SHELL,SHELL,SHELL,SHELL,STEEL,STEEL,PALE]);
  join(m,tube,flange0,[PALE,LIP,STEEL,SHELL]);
  join(m,flange0,flange1,[DARK]);
  join(m,flange1,nose,[0x9c86d1,VIOLET,0x5e527e,VIOLET]);
  join(m,nose,end,[PALE,STEEL]);
  face(m,end,DARK);
  for (const y of [b.neck+.22,b.flange-.13]) {
    const a = ring(y,b.half*.894,b.top-.224), e = ring(y+.047,b.half*.894,b.top-.224);
    join(m,a,e,[DARK]);
  }
  return m;
}

interface Layout {
  kind: Hull;
  left: number; right: number; row: number; lip: number;
  pic: readonly [number, number]; bow: Bow; cut: CockpitDesign['bowCut'];
}

function design(l: Layout): CockpitDesign {
  return {
    style, pictureSize: l.pic, bowCut: l.cut,
    build() {
      const m: Model = [], labels: Placard[] = [];
      const { kind,left,right,row,lip,pic } = l;
      const shuttle = kind === 'shuttle', heavy = kind === 'transport';
      frame(m,kind);
      const sillFace = sill(m,kind,lip);
      const [w,h] = pic;
      const z = shuttle ? 1.61 : 1.47, toe = heavy ? .22 : .29;
      const lights = [pod(m,left,row,z,0,w,h,toe),pod(m,right,row,z,1,w,h,-toe)];
      const annX = left+20, armX = right-(shuttle ? 5 : 19);
      const instruments: Instrument[] = [
        {kind:'ann', w:50,h:15,x:annX,y:row+43},
        {kind:'arm', w:40,h:15,x:armX,y:row+43,ground:0x0d101a},
        {kind:'nav', w:30,h:30,x:left+21,y:row-64},
        {kind:'strip',w:52,h:5,x:right,y:row-34},
      ];
      instruments.forEach((i,index) => instrument(m,panel(i.x,i.y,z-(index<2 ? .24 : index === 2 ? -.025 : .10),
        index === 0 || index === 2 ? toe : -toe),i,index));
      const jx = left-28, jy = row-34, jp = panel(left,jy,z-.10,toe,.25);
      slab(m,rect(jp,jx-10,jy-7,jx+63,jy+7,0),rect(jp,jx-12,jy-8,jx+65,jy+8,-.17),DARK,metal);
      const jewels = [{label:'PWR',ink:5,sig:S_PWR},{label:'ENG',ink:6,sig:S_ENG},{label:'JAM',ink:7,sig:S_JAM}]
        .map((j,i) => jewelLamp(m,jp,j,jx+i*21,jx+i*21+11,jy,metal));
      const ry = shuttle ? 97 : 98, r = radar(m,ry,shuttle ? 1.37 : 1.33);
      nameplate(m,labels,r.p,0,ry+31,'RDR',21);
      nameplate(m,labels,sillFace,-55,125,heavy ? 'CARGO' : shuttle ? 'CABIN' : 'DOCK',34);
      const stick: Vec = [shuttle ? 1.04 : 1.17,-.757,.92];
      const throttle: Vec = [shuttle ? -1.195 : -1.17,-.757,.92];
      gripDeck(m,stick,1,kind);
      gripDeck(m,throttle,-1,kind);
      if (shuttle) {
        // The narrow crew pedestal leaves a gap to the pilot's right-hand display.
        const p = panel(185,58,2.04,-.25,.25);
        const q = rect(p,156,-23,217,116,0);
        slab(m,q,rect(p,153,-24,221,121,-.31),SHELL,metal,false);
        strip(m,q,.01,.05,.06,.99,VIOLET);
        backup(m,labels,panel(184,-5,1.91,-.25),184,-5,'CREW');
        backup(m,labels,panel(190,27,1.85,-.25),190,27,'LOCK');
        vent(m,q,.28,.78,.75,4,.044,.021,SEAL,.008);
      } else if (heavy) {
        backup(m,labels,panel(164,-94,2.59),164,-94,'HOLD A');
        backup(m,labels,panel(-164,-94,2.59),-164,-94,'HOLD B');
      }
      return {
        cabin:m, instruments, controls:buildControls(stick,throttle,controlPaint), ...sight(m,lip),
        placards:labels, jewels:jewels.map(j => ({...j,inkColor:hex(0xd4d8ec),bevel:hex(SEAL)})),
        screenLights:[...lights,r.p.p], lampLights:r.lights,
        statusLamps:[
          [hex(0x425164),hex(0x9adcea)], [hex(0x544453),hex(0xf2c57d)],
          [hex(0x594253),hex(0xff826d)], [hex(0x47546a),hex(0xc6b0ff)],
        ],
        displayOff:hex(SEAL),
        radar:{diameter:43,ground:hex(0x111522),grid:hex(0x627395),mark:hex(0xb9e3ef),glass:hex(0x141925)},
        light:{shade:shadeTable(coolShade),spill:hex(0xaac6f3),sunRim:hex(0xf2efff)},
        bow:fineBow(l.bow),bowNear:3.7,
      };
    },
  };
}

function controlPaint(c: number): number {
  switch (c) {
    case 0xd3a04d: return STEEL;
    case 0xf2c14e: return PALE;
    case 0x725035: return VIOLET;
    default: return c;
  }
}

function coolShade(c: number, level: number): number {
  const r = Math.min(255,Math.round((c & 255)*level*.95));
  const g = Math.min(255,Math.round(((c >> 8) & 255)*level*.98));
  const b = Math.min(255,Math.round(((c >> 16) & 255)*level));
  return (0xff000000 | b << 16 | g << 8 | r) >>> 0;
}

export const nadirFighter = design({
  kind:'fighter',left:-108,right:108,row:61,lip:86,pic:[82,44],
  bow:{eyeY:5,eyeZ:2.914,scale:1,root:5.16,neck:7.12,flange:8.42,tip:10.09,half:1.91,top:1.97},
  cut:[-3.2,5.02,-4,3.2,11,4],
});

export const nadirShuttle = design({
  kind:'shuttle',left:-109,right:76,row:61,lip:88,pic:[82,44],
  bow:{eyeY:5.6,eyeZ:3.963,scale:1,root:5.75,neck:8.02,flange:9.37,tip:11.02,half:2.36,top:2.90},
  cut:[-3.3,5.72,-4,3.3,12,4],
});

export const nadirTransport = design({
  kind:'transport',left:-106,right:105,row:63,lip:83,pic:[88,44],
  bow:{eyeY:8,eyeZ:4.1496,scale:16/15,root:8.20,neck:11.52,flange:13.17,tip:15.02,half:2.71,top:2.50},
  cut:[-4.2,8.09,-4.5,4.2,16,4.5],
});
