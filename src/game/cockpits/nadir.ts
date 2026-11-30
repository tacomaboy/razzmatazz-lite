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


function frame(m: Model, kind: Hull, lip: number): void {
  const fighter = kind === 'fighter', heavy = kind === 'transport';
  const width = fighter ? .045 : heavy ? .075 : .055;
  const depth = fighter ? .060 : heavy ? .103 : .076;
  const yLip = -lip * 1.5 / F_REF; 

  for (const side of [-1, 1]) {
    const mirror = ([x,y,z]: Vec): Vec => [x*side,y,z];

    if (fighter) {
      const foot: Vec = [1.5, yLip, 1.47];
      const mid: Vec = [0.8, 1.2, 2.0];
      const apex: Vec = [0.0, 1.8, 2.5];
      const arch = [foot, mid, apex];
      rail(m, arch.map(mirror), width, depth);

      const crown2: Vec = [0.0, 2.0, 1.0];
      beam(m, apex, crown2, width, depth);
      
      const sideSill: Vec = [2.2, yLip, 1.0];
      beam(m, mirror(foot), mirror(sideSill), width, depth);
      
      pane(m, [mirror(foot), mirror(mid), mirror(sideSill)], 0x8a9fd0, .05);
      pane(m, [mirror(mid), apex, crown2], 0x8a9fd0, .05);
      pane(m, [mirror(foot), mirror(mid), apex], 0x8a9fd0, .05);
      pane(m, [mirror(mid), crown2, mirror(sideSill)], 0x8a9fd0, .05);
    } else {
      const zFoot = heavy ? 2.5 : 2.2;
      const footCenter: Vec = [0, yLip, zFoot];
      const footSide: Vec = [heavy ? 1.8 : 1.7, yLip, zFoot - 0.2];
      const sillSide: Vec = [heavy ? 2.2 : 1.8, yLip, zFoot - 0.7];

      const zRoof = 1.3;
      const roofCenter: Vec = [0, 1.6, zRoof];
      const roofSide: Vec = [heavy ? 1.6 : 1.5, 1.5, zRoof - 0.1];
      const roofBack: Vec = [heavy ? 1.4 : 1.2, 1.2, zRoof - 0.8];

      // (No centre mullion: it ran up the middle of the windscreen, across the gunsight.)
      beam(m, mirror(footSide), mirror(roofSide), width, depth);
      beam(m, mirror(sillSide), mirror(roofBack), width, depth);

      beam(m, mirror(footCenter), mirror(footSide), width, depth);
      beam(m, mirror(footSide), mirror(sillSide), width, depth);
      beam(m, mirror(roofCenter), mirror(roofSide), width, depth);
      beam(m, mirror(roofSide), mirror(roofBack), width, depth);

      pane(m, [mirror(footCenter), mirror(footSide), mirror(roofSide), mirror(roofCenter)], 0x8a9fd0, .05);
      pane(m, [mirror(footSide), mirror(sillSide), mirror(roofBack), mirror(roofSide)], 0x8a9fd0, .05);
      
      // Two triangles for the roof to avoid non-coplanar quads
      face(m, [mirror(roofCenter), mirror(roofSide), [0, 1.5, zRoof - 0.1]], DARK);
      face(m, [mirror(roofSide), mirror(roofBack), [0, 1.2, zRoof - 0.8], [0, 1.5, zRoof - 0.1]], DARK);
    }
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
  const glass = [[-42,30],[42,30],[50,-70],[43,-90],[-43,-90],[-50,-70]]
    .map(([x,y]) => onPlane(p,x,y));
  combinerFrame(m,glass,(x,y) => onPlane(p,x*F_REF,-y*F_REF),LIP,SHELL);
  const projector = onPlane(p,0,-1,.075);
  // The beat strip stays on the nose line while the projector moves with the pilot's head.
  slab(m,rect(p,-29,26,29,34,.074),rect(p,-31,25,31,37,-.037),DARK,metal,false);
  for (const side of [-1,1]) {
    const a = onPlane(p,side*28,26), b = point(side*25,y+1,z+.37);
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
      frame(m,kind,lip);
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
        backup(m,labels,panel(164,-94,1.4),164,-94,'HOLD A');
        backup(m,labels,panel(-164,-94,1.4),-164,-94,'HOLD B');
      }
      return {
        cabin:m, instruments, controls:buildControls(stick,throttle), ...sight(m,lip),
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
