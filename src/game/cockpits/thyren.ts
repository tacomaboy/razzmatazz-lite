import { hex, mix } from '../../render/color';
import type { Vec } from '../../render/mesh';
import type { Style } from '../../ui/cockpit/kit';
import { S_ENG, S_JAM, S_PWR } from '../../ui/cockpit/sig';
import {
  at, block, bowTransform, buildControls, combinerFrame, face, FIRST_INSTRUMENT, F_REF,
  instrumentWindow, jewelLamp, join, lamp, onPlane, pane, PIC_H, PIC_W, plane,
  radarDish, rect, rib, screenHousing, shadeTable, slab, strip, stud, vent,
  type CockpitDesign, type Instrument, type Model, type Placard, type Plane,
} from './kit';

const INK = 0x21192d, SEAM = 0x30243e, PLUM = 0x514065, ALLOY = 0x705489;
const LILAC = 0xa18abf, EDGE = 0xc8b2e4, MINT = 0x58e8b0, JADE = 0x478975;
const metal = { panel: ALLOY, iron: PLUM, bronze: SEAM, gold: LILAC, gilt: EDGE,
  ivory: EDGE, bevel: LILAC, seam: INK, dark: INK };
const style: Style = {
  ramp: [0x1e1028, 0x341e48, 0x52366e, 0x74558e], trim: MINT, glow: MINT,
  screen: 0x08180f, motif: 'vine', head: 'tendril',
};

type Mark = readonly [x: number, y: number, depth: number];
type Section = readonly [ahead: number, halfBeam: number, ridge: number, edge: number];

interface Hull {
  lens: readonly Mark[];
  ribs: readonly Mark[];
  frame: number;
  bulk: number;
  lobe: readonly [left: number, right: number];
  dash: number;
  screenDepth: number;
  screenRake: number;
  displayHeights: readonly [left: number, right: number];
  pods: readonly [armX: number, armY: number, navX: number, navY: number];
  shoulder: readonly [width: number, height: number];
  bowCut: CockpitDesign['bowCut'];
  bow: readonly Section[];
  nerve: number;
}

const fighter: Hull = {
  lens: [[0,-146,2.8],[58,-139,2.79],[112,-116,2.71],[163,-80,2.55],
    [202,-36,2.27],[229,18,1.93],[248,100,1.58]],
  ribs: [[128,78,2.31],[124,28,2.51],[109,-22,2.65],[88,-62,2.72],[66,-95,2.77],[41,-141,2.79]],
  frame: 8, bulk: 3, lobe: [-96,96], dash: 0, screenDepth: 1.31, screenRake: .11, displayHeights: [72,72], pods: [-139,16,141,9], shoulder: [82,69],
  bowCut: [-8,5,-3.5,8,11.5,3.5],
  bow: [[1.12,4.5,-1.13,-1.91],[2.0,3.7,-.96,-1.57],[3.10,2.88,-.77,-1.40],
    [4.05,2.2,-.64,-1.28],[4.87,1.44,-.70,-1.34],[5.60,.58,-.91,-1.47],[5.92,.09,-1.14,-1.42]],
  nerve: .24,
};

const shuttle: Hull = {
  lens: [[0,-140,2.98],[68,-134,2.96],[133,-114,2.88],[184,-72,2.72],
    [226,-28,2.48],[254,20,2.22],[266,101,1.85]],
  ribs: [[146,88,2.54],[144,34,2.73],[128,-16,2.92],[102,-57,3.02],[70,-91,3.09],[37,-122,3.11]],
  frame: 12, bulk: 5, lobe: [-96,80], dash: 1, screenDepth: 1.46, screenRake: .16, displayHeights: [76,69], pods: [-142,19,125,5], shoulder: [99,62],
  bowCut: [-8.5,5.6,-3.5,8.5,12.5,3.5],
  bow: [[1.20,6.65,-.85,-2.06],[2.18,5.95,-.93,-1.92],[3.35,5.18,-.81,-1.70],
    [4.52,4.20,-.73,-1.57],[5.36,3.11,-.78,-1.66],[6.04,1.61,-.97,-1.83],[6.40,.13,-1.26,-1.63]],
  nerve: .38,
};

const transport: Hull = {
  lens: [[0,-146,2.95],[68,-140,2.93],[134,-120,2.85],[186,-78,2.68],
    [225,-25,2.44],[250,24,2.18],[266,106,1.82]],
  ribs: [[146,88,2.48],[142,32,2.68],[126,-18,2.86],[100,-62,2.96],[66,-105,3.02],[32,-144,3.04]],
  frame: 20, bulk: 9, lobe: [-97,97], dash: -3, screenDepth: 1.52, screenRake: .20, displayHeights: [71,71], pods: [-173,13,172,5], shoulder: [93,54],
  bowCut: [-9.5,8,-3.5,9.5,16.5,3.5],
  bow: [[1.21,8.45,-1.14,-2.59],[2.45,8.0,-1.21,-2.39],[3.78,6.98,-1.08,-2.28],
    [5.03,4.54,-.96,-1.98],[6.29,3.82,-.90,-1.84],[7.28,2.47,-1.00,-1.95],[8.14,.18,-1.37,-1.82]],
  nerve: .45,
};

// Mark the rest-eye silhouette in pixels, then give each station its own depth.
const point = (x: number, y: number, z: number): Vec => [x * z / F_REF, -y * z / F_REF, z];
const sheet = (x: number, y: number, z: number, toe = 0, rake = .23): Plane => {
  const p = point(x, y, z);
  return plane(p, [p[0]+1,p[1],z+toe], [p[0],p[1]+1,z+rake]);
};

// The curved skins have a different depth at each station. Split the twisted panels along a diagonal.
function skin(m: Model, a: Vec, b: Vec, c: Vec, d: Vec, color: number): void {
  face(m, [a,b,c], color);
  face(m, [a,c,d], color);
}

function lens(m: Model, hull: Hull): void {
  const { lens, ribs, frame, bulk } = hull;
  const rim = [...lens.slice(1).reverse().map(([x,y,z]): Mark => [-x,y,z]), ...lens];
  const rings = [
    rim.map(([x,y,z]) => point(x * 1.44,y-100,z-.38)),
    rim.map(([x,y,z]) => point(x * 1.035,y-frame,z-.13)),
    rim.map(([x,y,z]) => point(x * 1.015,y-3,z-.08)),
    rim.map(([x,y,z]) => point(x,y,z)),
  ];
  for (let i = 1; i < rim.length; i++) {
    for (let k = 0; k < rings.length-1; k++) {
      const a = rings[k], b = rings[k+1];
      skin(m, a[i-1],a[i],b[i],b[i-1], [PLUM,ALLOY,LILAC][k]);
    }
    const trim = (j: number, t: number): Vec => {
      const [x,y,z] = at(rings[0][j],rings[1][j],t);
      return [x,y,z-.023];
    };
    skin(m,trim(i-1,.79),trim(i,.79),trim(i,.83),trim(i-1,.83),SEAM);
    if (i % 2) {
      const q = [rings[1][i-1],rings[1][i],rings[2][i],rings[2][i-1]];
      stud(m, q, .23,.58,.012, EDGE);
      stud(m, q, .77,.58,.012, EDGE);
    }
  }

  // Leave the lens clear down the middle. Only the rolled edge catches the green reflection.
  for (const s of [-1,1]) {
    for (let i = 1; i < lens.length; i++) {
      const [x,y,z] = lens[i-1], [u,v,w] = lens[i];
      const a = point(s*x,y,z), b = point(s*u,v,w);
      const c = point(s*u*.87,v+11,w), d = point(s*x*.87,y+11,z);
      pane(m,[a,b,c],0x66af9d,.07);
      pane(m,[a,c,d],0x66af9d,.07);
    }
    // Curved ribs are bonded to the lens, with their feet buried in the dash shoulders.
    const root = ribs.map(([x,y,z], i) => point(s*x,y,z-(ribs.length-1-i)*.016));
    const outer = ribs.map(([x,y,z], i) => point(s*(x+bulk*(1.25-i*.12)),y,z+.025));
    const inner = ribs.map(([x,y,z], i) => point(s*(x-bulk*(1.0-i*.09)),y,z+.015));
    const vein = ribs.map(([x,y,z], i) => point(s*(x-.4),y,z-.009-(ribs.length-1-i)*.016));
    for (let i = 1; i < ribs.length; i++) {
      skin(m, outer[i-1],outer[i],root[i],root[i-1], ALLOY);
      skin(m, root[i-1],root[i],inner[i],inner[i-1], PLUM);
      if (i % 2 === 0) {
        stud(m, [outer[i-1],outer[i],root[i],root[i-1]], .5, .5, .011, LILAC);
      }
      if (i < ribs.length-1) {
        const a = vein[i-1], b = vein[i];
        rib(m, a,b,.005,.005, JADE,0,[JADE],JADE);
      }
    }
  }
}

function dashShell(m: Model, dy: number): void {
  // The two curved shelves fall away into a low saddle over the prow.
  const stations: Mark[] = [[-264,57,2.34],[-198,56,2.28],[-150,64,2.18],[-106,76,2.06],
    [-54,91,1.95],[0,98,1.93],[54,91,1.95],[106,76,2.06],[150,64,2.18],[198,56,2.28],[264,57,2.34]];
  for (let i = 1; i < stations.length; i++) {
    const q = (lift: number, depth: number, i: number): Vec => {
      const [x,y,z] = stations[i];
      return point(x,y+dy+lift,z+depth);
    };
    const a = q(0,0,i-1), b = q(0,0,i);
    const c = q(16,-.43,i), d = q(16,-.43,i-1);
    skin(m, a,b,c,d, ALLOY);
    skin(m, d,c,q(90,-.56,i),q(90,-.56,i-1), PLUM);
    skin(m, a,b,q(3,-.013,i),q(3,-.013,i-1), LILAC);
  }
}

function shell(m: Model, x: number, y: number, z: number, w: number, h: number, depth: number): void {
  // Hydroformed shoulders have one seam along the crown and a broad rolled lip.
  const ring = (scale: number, dz: number): Vec[] => Array.from({ length: 12 }, (_,i) => {
    const a = Math.PI * i / 6;
    return point(x + w * scale * Math.cos(a),y + h * scale * Math.sin(a),z + dz);
  });
  const outer = ring(1,.15), ridge = ring(.94,.014), front = ring(.83,-depth);
  join(m, outer,ridge, [LILAC]);
  join(m, ridge,front, [ALLOY]);
  face(m, front, PLUM);
}

function displays(m: Model, hull: Hull): Vec[] {
  return hull.lobe.map((x, i): Vec => {
    const s = i === 0 ? -1 : 1, z = hull.screenDepth;
    shell(m,x+s*14,89+hull.dash,z+.32,...hull.shoulder,.10);
    const c = point(x,hull.displayHeights[i]+hull.dash,z);
    // The upper edge is farther away and the outboard edge toes toward the eye.
    const p = (u: number, v: number, d: number): Vec =>
      [c[0]+s*u*z*.53,c[1]-v*z*.49,c[2]-u*z*.13-v*z*hull.screenRake+d*z*.31];
    screenHousing(m,p,i === 0 ? 0 : 1,[.53,.35],metal);
    return c;
  });
}

function plate(m: Model, P: Plane, x: number, y: number, w: number, h: number, depth: number, color = ALLOY): Vec[] {
  const a = rect(P,x-w/2,y-h/2,x+w/2,y+h/2,0);
  const b = a.map(([x,y,z]): Vec => [x,y,z+depth]);
  slab(m,a,b,color,metal,false);
  return a;
}

function tag(placards: Placard[], P: Plane, x: number, y: number, text: string): void {
  placards.push({ at: onPlane(P,x,y,.004), text, ink: hex(0xe1d7f1), bevel: hex(INK) });
}

function radar(m: Model, y: number): { light: Vec; lamps: Vec[] } {
  const P = sheet(0,y,1.34,0,.55);
  const circle = (rx: number, ry: number, lift: number): Vec[] => Array.from({ length: 16 }, (_,i) => {
    const a = i * Math.PI / 8;
    return onPlane(P,rx*Math.cos(a),y+ry*Math.sin(a),lift);
  });
  shell(m,0,y+16,1.53,43,44,.08);
  const back = circle(33,30,-.11), lip = circle(26,25,.019), inner = circle(21,21,.004);
  radarDish(m,back,lip,inner,rect(P,-21,y-21,21,y+21,0),[ALLOY],[JADE,JADE,LILAC,LILAC]);
  const lamps = [-33,-26,26,33].map((x, i) => {
    const p = onPlane(P,x,y-17,.015);
    lamp(m,p,[.014,.011,.009],INK,JADE,i+1);
    return p;
  });
  return { light: onPlane(P,0,y,.02), lamps };
}

function sight(m: Model, dy: number): { combiner: Vec[]; projector: Vec; panel: Plane } {
  const y = 49+dy, P = sheet(0,y,1.54,0,.28);
  plate(m,P,0,y+12,64,37,.24,PLUM);
  const cap = onPlane(P,0,y-4,-.105);
  block(m,...cap,.177,.015,.126,ALLOY,LILAC);
  const [x0,y0,z0] = cap;
  block(m,x0,y0+.019,z0,.063,.009,.037,INK,JADE);
  const G = sheet(0,-42,1.76,0,.25);
  const glass: readonly [number, number][] = [
    [-44,-13],[44,-13],[46,-34],[40,-58],[24,-72],[0,-77],
    [-24,-72],[-40,-58],[-46,-34],
  ];
  const combiner = glass.map(([x,y]) => onPlane(G,x,y));
  combinerFrame(m,combiner,(x,y) => onPlane(G,x*F_REF,-y*F_REF),LILAC,JADE);
  for (const s of [-1,1]) {
    const a = onPlane(P,s*24,y-4,-.12), b = onPlane(G,s*43,-13);
    rib(m,a,b,.019,.028,ALLOY,JADE,[LILAC,PLUM,INK],PLUM);
  }
  return { combiner, projector: onPlane(P,0,y-.5,.009), panel: P };
}

function instruments(m: Model, hull: Hull, panel: Plane, placards: Placard[]): {
  instruments: Instrument[]; jewels: ReturnType<typeof jewelLamp>[];
} {
  const dy = hull.dash, [left,right] = hull.lobe;
  const [armX,armY,navX,navY] = hull.pods;
  const instruments: Instrument[] = [
    { kind: 'ann', w: 50, h: 15, x: 0, y: 61+dy },
    { kind: 'arm', w: 40, h: 15, x: armX, y: armY+dy, ground: 0x10141d },
    { kind: 'nav', w: 30, h: 30, x: navX, y: navY+dy },
    { kind: 'strip', w: 52, h: 5, x: right-7, y: 36+dy },
  ];
  const arm = sheet(armX,armY+dy,hull.screenDepth+.09,.16);
  const nav = sheet(navX,navY+dy,hull.screenDepth+.13,-.16);
  const speed = sheet(right-7,36+dy,hull.screenDepth-.15,-.14);
  shell(m,armX+1,armY+25+dy,hull.screenDepth+.38,38,43,.09);
  plate(m,arm,armX,armY+5+dy,51,32,.14,PLUM);
  shell(m,navX-1,navY+23+dy,hull.screenDepth+.43,32,49,.12);
  plate(m,nav,navX,navY+5+dy,40,48,.15,PLUM);
  plate(m,speed,right-7,37+dy,62,13,.16,PLUM);
  instruments.forEach((ins,i) => instrumentWindow(m,[panel,arm,nav,speed][i],ins,FIRST_INSTRUMENT+i,metal,i === 3 ? 1 : 2));
  const signals = sheet(left+3,36+dy,hull.screenDepth-.15,.15);
  plate(m,signals,left+3,37+dy,68,13,.21,PLUM);
  const jewels = [
    jewelLamp(m,signals,{ label: 'PWR', ink: 5, sig: S_PWR },left-26,left-15,36+dy,metal),
    jewelLamp(m,signals,{ label: 'ENG', ink: 6, sig: S_ENG },left-6,left+5,36+dy,metal),
    jewelLamp(m,signals,{ label: 'JAM', ink: 7, sig: S_JAM },left+14,left+25,36+dy,metal),
  ];
  tag(placards,arm,armX-17,armY+13+dy,'MASTER');
  return { instruments, jewels };
}

function fighterFit(m: Model, placards: Placard[]): void {
  for (const s of [-1,1]) {
    const P = sheet(s*218,76,1.23,-s*.7,.52);
    const q = plate(m,P,s*218,76,48,93,.22,PLUM);
    strip(m,q,.12,.88,.12,.91,SEAM);
    vent(m,q,.23,.77,.23,5,.10,.040,INK,.011);
    for (const u of [.16,.84]) for (const v of [.16,.85]) stud(m,q,u,v,.011,LILAC);
    tag(placards,P,s*218-8,32,s < 0 ? 'O2' : 'AUX');
    lamp(m,onPlane(P,s*218-s*10,52,.01),[.012,.009,.008],INK,JADE,s < 0 ? 1 : 2);
  }
}

function shuttleFit(m: Model, placards: Placard[]): void {
  // Courier door post: diagonal frame strut separating windshield from side window
  const jamb: Vec[] = [point(192,85,2.15),point(180,24,2.42),point(166,-38,2.62),point(144,-88,2.82)];
  for (let i = 1; i < jamb.length; i++)
    rib(m,jamb[i-1],jamb[i],.030,.042,PLUM,JADE,[LILAC,PLUM,ALLOY],PLUM);

  // Co-pilot station visible on starboard side:
  shell(m,216,28,1.36,15,14,.07); // headrest
  shell(m,216,68,1.30,22,28,.09); // backrest
  const seatArm = sheet(198,92,1.22,-.18,.33);
  plate(m,seatArm,198,92,16,18,.08,ALLOY);

  // Side route console beside co-pilot seat
  shell(m,195,46,1.68,36,40,.087);
  const P = sheet(195,36,1.52,-.32,.35);
  const q = plate(m,P,195,36,40,36,.18,PLUM);
  strip(m,q,.11,.89,.32,.54,style.screen,.006);
  strip(m,q,.17,.64,.44,.48,MINT,.009);
  tag(placards,P,182,23,'ROUTE');
  for (const x of [188,196,204]) lamp(m,onPlane(P,x,48,.009),[.012,.009,.008],INK,JADE,4);
  vent(m,q,.24,.76,.68,2,.055,.019,INK,.008);

  // Port side courier comms / life support console
  const Pport = sheet(-218,76,1.23,.7,.52);
  const qport = plate(m,Pport,-218,76,46,90,.22,PLUM);
  strip(m,qport,.12,.88,.12,.91,SEAM);
  vent(m,qport,.23,.77,.23,4,.10,.040,INK,.011);
  tag(placards,Pport,-226,32,'CABIN');
  lamp(m,onPlane(Pport,-218,52,.01),[.012,.009,.008],INK,MINT,3);
}

function transportFit(m: Model, placards: Placard[]): void {
  // Overhead brow console situated high above the rest view (y <= -132)
  const roof = sheet(0,-138,2.72,0,.40);
  const qRoof = plate(m,roof,0,-142,164,24,.20,PLUM);
  tag(placards,roof,-46,-142,'HOLD');
  tag(placards,roof,22,-142,'CLAMPS');
  for (const x of [-40,-26,-12,16,30,44]) {
    lamp(m,onPlane(roof,x,-136,.01),[.012,.009,.008],INK,x === 30 ? 0xc2ba73 : JADE,2);
  }
  strip(m,qRoof,.15,.85,.25,.75,SEAM);

  // Starboard working deck: heavy cargo clamp & crane controls
  const P = sheet(208,54,1.45,-.30,.28);
  shell(m,210,72,1.62,48,46,.10);
  const controls = plate(m,P,208,52,44,38,.18,PLUM);
  tag(placards,P,193,38,'CARGO');
  for (const u of [.22,.50,.78]) {
    stud(m,controls,u,.62,.027,EDGE);
    strip(m,controls,u-.07,u+.07,.50,.72,JADE,.008);
  }
  vent(m,controls,.15,.85,.82,3,.048,.017,INK,.009);

  // Port working deck: ballast / purge / engineering panel
  const Pport = sheet(-208,54,1.45,.30,.28);
  shell(m,-210,72,1.62,48,46,.10);
  const portControls = plate(m,Pport,-208,52,44,38,.18,PLUM);
  tag(placards,Pport,-216,38,'PURGE');
  for (const u of [.24,.52,.80]) {
    stud(m,portControls,u,.38,.022,LILAC);
    strip(m,portControls,u-.07,u+.07,.50,.72,SEAM,.008);
  }
  vent(m,portControls,.15,.85,.82,3,.048,.017,INK,.009);
}

const tip = Math.atan(.32 * Math.tan(40 * Math.PI / 180));
const cab = bowTransform(tip);
const PIPING = 0x96d77d;

function prow(hull: Hull): Model {
  const m: Model = [];
  const isShuttle = hull === shuttle;
  const isTransport = hull === transport;

  const section = ([y,w,r,e]: Section, s: number): Vec[] => {
    const nerveX = s * hull.nerve * Math.min(1, w);
    if (isShuttle) {
      return [
        cab(0, y, r),
        cab(nerveX, y, r - .010),
        cab(s * w * .40, y, r + (e - r) * .12 + .018),
        cab(s * w * .42, y, r + (e - r) * .18),
        cab(s * w * .80, y, r + (e - r) * .55),
        cab(s * w, y, e),
      ];
    }
    return [
      cab(0, y, r),
      cab(nerveX, y, r - .012),
      cab(s * w * .35, y, r + (e - r) * .14),
      cab(s * w * .73, y, r + (e - r) * .51),
      cab(s * w, y, e),
    ];
  };

  for (const s of [-1, 1]) {
    for (let i = 1; i < hull.bow.length; i++) {
      const a = section(hull.bow[i-1], s), b = section(hull.bow[i], s);
      const even = i % 2 === 0;

      for (let k = 1; k < a.length; k++) {
        let color: number;
        if (k === 1) {
          color = PIPING;
        } else if (isShuttle && k === 3) {
          color = SEAM;
        } else {
          const lightShell = [0x9b82c9, 0x866cb5, 0x5a4870];
          const darkShell  = [0x6e5488, 0x514065, 0x3b2d4c];
          const palette = even ? lightShell : darkShell;
          const idx = Math.min(palette.length - 1, k - 2);
          color = palette[idx];
        }
        skin(m, a[k-1], a[k], b[k], b[k-1], color);

        if (k > 1 && i > 1) {
          const a0 = at(a[k-1], b[k-1], .06), a1 = at(a[k], b[k], .06);
          skin(m, a[k-1], a[k], a1, a0, INK);
          const b0 = at(a[k-1], b[k-1], .11), b1 = at(a[k], b[k], .11);
          skin(m, a0, a1, b1, b0, even ? EDGE : LILAC);
        }
      }

      const nodeY = hull.bow[i][0], nodeR = hull.bow[i][2];
      const n0 = cab(0, nodeY - .08, nodeR + .014);
      const n1 = cab(s * hull.nerve * .5, nodeY, nodeR + .008);
      const n2 = cab(0, nodeY + .08, nodeR + .014);
      skin(m, n0, n1, n2, n0, 0xb8ffc8);

      if (isTransport && i >= 1 && i <= 3) {
        const [y0, w0, , e0] = hull.bow[i-1];
        const [y1, w1, , e1] = hull.bow[i];
        const pA0 = cab(s * w0 * .92, y0, e0 + .08);
        const pA1 = cab(s * w0 * 1.25, y0, e0 - .05);
        const pB0 = cab(s * w1 * .92, y1, e1 + .08);
        const pB1 = cab(s * w1 * 1.25, y1, e1 - .05);
        skin(m, pA0, pA1, pB1, pB0, ALLOY);
        skin(m, cab(s * w0 * .95, y0, e0 + .06), cab(s * w0 * 1.18, y0, e0 - .02),
                cab(s * w1 * 1.18, y1, e1 - .02), cab(s * w1 * .95, y1, e1 + .06), PLUM);
        const podMid = cab(s * (w0 + w1) * .55, (y0 + y1) * .5, (e0 + e1) * .5 + .02);
        face(m, [podMid, cab(podMid[0] + s*.02, podMid[1], podMid[2]), cab(podMid[0], podMid[1]+.02, podMid[2])], MINT);
      }
    }
  }
  return m;
}

function controlMetal(color: number): number {
  if (color === 0xf2c14e) return LILAC;
  if (color === 0xd3a04d) return ALLOY;
  return color === 0x725035 ? PLUM : color;
}

const shade = shadeTable((c, f) => f < 1
  ? mix(hex(0x1b102a),c,f)
  : mix(c,hex(0xf2e8ff),Math.min(1,(f-1)*.79)));

function design(hull: Hull, fit: (m: Model, placards: Placard[]) => void): CockpitDesign {
  return {
    style, pictureSize: [PIC_W,PIC_H], bowCut: hull.bowCut,
    build() {
      const cabin: Model = [], placards: Placard[] = [];
      const screens = displays(cabin,hull);
      const scope = radar(cabin,102+hull.dash);
      const { combiner, projector, panel } = sight(cabin,hull.dash);
      const { instruments: pictures, jewels } = instruments(cabin,hull,panel,placards);
      // Draw the nearer furniture first so the dash and canopy can use its depth.
      fit(cabin,placards);
      dashShell(cabin,hull.dash);
      lens(cabin,hull);
      return {
        cabin, bow: prow(hull), bowNear: 2.18, controls: buildControls([1.16,-.80,.93],[-1.20,-.80,.93],controlMetal),
        combiner, projector, instruments: pictures, placards,
        jewels: jewels.map(j => ({ ...j, inkColor: hex(0xc0e8d7), bevel: hex(INK) })),
        screenLights: [...screens,scope.light], lampLights: scope.lamps,
        statusLamps: [
          [hex(0x344059),hex(MINT)], [hex(0x3e3451),hex(0xd3f08e)],
          [hex(0x543451),hex(0xff8488)], [hex(0x385354),hex(0x92ffcc)],
        ],
        radar: { diameter: 37, ground: hex(0x0d221d), grid: hex(0x315e54), mark: hex(MINT), glass: hex(0x10241f) },
        displayOff: hex(INK),
        light: { shade, spill: hex(0x648e91), sunRim: hex(0xf1e7ff) },
      };
    },
  };
}

export const thyrenFighter = design(fighter,fighterFit);
export const thyrenShuttle = design(shuttle,shuttleFit);
export const thyrenTransport = design(transport,transportFit);
