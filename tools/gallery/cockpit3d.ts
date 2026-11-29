import { saveManifest, savePng, type Shot } from './common';
import { VIEW_FIRST } from '../../src/game/cameraRig';
import { hex } from '../../src/render/color';
import type { Vec } from '../../src/render/mesh';
import { resetFx } from '../../src/ui/cockpit/fx';
import { dash, pageOf, P_COM, P_TGT, resetDash } from '../../src/ui/cockpit/pages';
import { poser } from './dash';
import { helm, mk, others, place, run, seatFb, setPose, timeSeat, type Scene } from './seats';

const set = 'cockpit3d', w = 480, h = 270;
const ship = place(mk(0, 0, 'helios_fighter', 1), 0, 0, 0);
const behind: Vec = [.54, .76, -.36], low: Vec = [.80, -.59, -.11];
const poses: Scene[] = [
  { name: 'rest', what: 'Level flight past a station and a ship, sun behind and to port.' },
  { name: 'bank-lock', what: 'Hard left bank, an enemy fighter ahead and its live target picture on the right.', roll: -.93, turn: -1, u: -.75 },
  { name: 'shield-hit', what: 'A fresh starboard shield ripple throws blue light across the cockpit.', shieldHit: true },
  { name: 'sun-low', what: 'A low port sun rakes across the console bevels and canopy ribs.', sun: low },
  { name: 'lean', what: 'The pilot leans right and down, shifting the furniture against the bow and sky.', turn: 1, u: 1, v: 1 },
  { name: 'comm', what: 'Mara Vann calls and her live portrait appears on the right screen.' },
].map(sc => ({ ship, me: helm, mode: VIEW_FIRST, frames: 48, sun: behind, ...sc, settle: true, settled: () => { resetFx(); resetDash(); } }));

function prepare(sc: Scene): void {
  resetFx();
  resetDash();
  const lock = sc.name === 'bank-lock';
  const target = place(others[0], lock ? -8 : 22, lock ? 125 : 95, lock ? 2.8 : 2.4, lock ? -.55 : 0);
  const pose = poser(lock ? 'fight' : 'calm', ship, { hits: [], call: sc.name === 'comm' ? 6 : -1 });
  setPose((v, s, k) => {
    pose(v, s, k);
    v.steer = sc.turn ?? 0;
    v.range = 450;
    v.blips = others.map((blip, i) => ({ r: blip.x, f: blip.y, c: hex(i === 0 && lock ? 0xff6657 : 0xc7e9d1) }));
    if (v.target) v.target.dist = Math.hypot(target.x, target.y);
    if (sc.shieldHit) {
      v.shield *= .67;
      v.shieldHits = { n: 1, at: hit };
    }
  });
}
const hit = new Float32Array([1.47, .037]);
const shots: Shot[] = [];
let rest: Uint32Array | undefined;
for (const sc of poses) {
  for (const painted of [true, false]) {
    prepare(sc);
    const { seat } = run({ ...sc, painted }, w, h);
    const name = (painted ? 'before-' : '') + sc.name;
    savePng(set, name, seatFb.color, w, h, 1);
    savePng(set, name + '@3x', seatFb.color, w, h, 3);
    const tags = { pose: sc.name, cockpit: painted ? 'painted' : 'polygon' };
    const what = (painted ? 'Painted reference. ' : 'Helios polygon cockpit. ') + sc.what;
    shots.push({ name, what, tags }, { name: name + '@3x', what, tags: { ...tags, scale: 3 } });
    if (!painted) {
      if (dash.rects[2] < 50 || dash.rects[6] < 50 || dash.rects[3] < 30 || dash.rects[7] < 30)
        throw new Error(name + ': display glass is too small or clipped');
      if ((sc.name === 'comm' && pageOf(1) !== P_COM) || (sc.name === 'bank-lock' && pageOf(1) !== P_TGT))
        throw new Error(name + ': right display is on the wrong page');
      if (sc.name === 'rest') rest = seatFb.color.slice();
      if (sc.name === 'lean' && (seat.hx <= .1 || seat.hy >= -.06))
        throw new Error('lean: the seat did not move right and down');
      if ((sc.name === 'sun-low' || sc.name === 'shield-hit') && rest) {
        const lit = seatFb.color.reduce((n, c, i) => n + Number(i > w * 180 && c !== rest![i]), 0);
        if (lit < 3000) throw new Error(name + ': cabin did not react to light');
      }
    }
  }
}
saveManifest(set, shots);
for (const sc of poses.slice(0, 2)) {
  const times = [Infinity, Infinity];
  for (let i = 0; i < 5; i++) for (const n of i % 2 ? [1, 0] : [0, 1]) {
    prepare(sc);
    times[n] = Math.min(times[n], timeSeat({ ...sc, painted: n === 0 }, w, h));
  }
  console.log(sc.name + ' ms/frame, painted ' + times[0].toFixed(2) + ' / polygon ' + times[1].toFixed(2));
}
setPose(null);
console.log('OK: wrote ' + shots.length + ' pictures to gallery/' + set);

