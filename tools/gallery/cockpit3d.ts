import { readFileSync } from 'node:fs';
import { saveManifest, savePng, type Shot } from './common';
import { VIEW_FIRST } from '../../src/game/cameraRig';
import { hex } from '../../src/render/color';
import type { Vec } from '../../src/render/mesh';
import { resetFx } from '../../src/ui/cockpit/fx';
import { dash, pageOf, P_COM, P_TGT, resetDash } from '../../src/ui/cockpit/pages';
import { poser } from './dash';
import { cockpitDesign } from '../../src/game/cockpits';
import { addVoxelFile } from '../../src/game/shipModels';
import { C_DESTROYER, C_FIGHTER, CLASSES, R_HELIOS, RACES } from '../../src/game/races';
import { cockpitStats } from '../../src/game/cockpit3d';
import { helm, mk, others, place, run, seatFb, setPose, timeSeat, type Scene } from './seats';
import { PlanetRenderer } from '../../src/render/planets';
import { buildSectorImage } from '../../src/render/sectorImage';
import { Sector, SECTORS } from '../../src/world/sector';

// SET=<folder> overrides the gallery folder; POSES=<regexp> picks poses.
const selected = process.env.RACE !== undefined || process.env.CLS !== undefined;
const race = Number(process.env.RACE ?? R_HELIOS), cls = Number(process.env.CLS ?? C_FIGHTER);
if (!Number.isInteger(race) || !Number.isInteger(cls) || !RACES[race] || !CLASSES[cls])
  throw new Error(`Invalid cockpit seat RACE=${race} CLS=${cls}`);
const design = cockpitDesign(race, cls);
const set = process.env.SET ?? (selected ? `cockpit3d/${race}-${cls}` : 'cockpit3d'), w = Number(process.env.W ?? 480), h = 270;
const only = process.env.POSES ? new RegExp(process.env.POSES) : null;
const isHeliosFighter = race === R_HELIOS && cls === C_FIGHTER;
const bridge = race === R_HELIOS && cls === C_DESTROYER;
const model = `${RACES[race].key}_${CLASSES[cls].key}`;
if (!isHeliosFighter) addVoxelFile(readFileSync(`public/models/${model}.json`, 'utf8'));
const ship = place(mk(race, cls, model, 1), 0, 0, 0);
const seatName = isHeliosFighter ? 'Helios fighter (the solar empire: warm gold and ivory metal, pointed arches)' :
  `${RACES[race].name} ${CLASSES[cls].name.toLowerCase()}`;
const behind: Vec = [.54, .76, -.36], low: Vec = [.80, -.59, -.11];
const orbit = bridge ? new PlanetRenderer([
  { name: 'ASTER', x: -730, y: 1440, z: -55, r: 345, kind: 'ocean', atmo: 0x72b4ed, spin: .02, tilt: .4, seed: 129 },
], [...behind]) : null;
const poses: Scene[] = [
  { name: 'rest', what: 'level flight, the head at rest, the sun high behind on the left, a trading station ahead and a ship off the nose.' },
  { name: 'bank-lock', what: 'banked hard left in a turn, an enemy fighter close ahead being locked.', roll: -.93, turn: -1, u: -.75 },
  { name: 'shield-hit', what: 'level flight, the head at rest; a shot hits her shield forward on the starboard side this frame.', shieldHit: true },
  { name: 'sun-low', what: 'level flight, the head at rest, the sun low ahead on the left.', sun: low },
  { name: 'lean', what: 'a hard right turn with the aim to the right: the head leaned right and down.', turn: 1, u: 1, v: 1 },
  { name: 'comm', what: 'level flight, the head at rest, a story contact calling on the comm.', frames: 96 },
  ...(orbit ? [{ name: 'orbit', what: 'level flight with an ocean planet to port.', planets: orbit }] : []),
].map(sc => ({ ship, me: helm, mode: VIEW_FIRST, frames: 48, sun: behind, ...sc, settle: true, settled: () => { resetFx(); resetDash(); } }));

// The nav map: the first sector's chart (as the game's minimap is), her mark a little off its middle.
const chart = { img: buildSectorImage(new Sector(SECTORS[0]), 72), size: 72, px: 30, py: 41, blips: [{ x: 44, y: 27, color: hex(0xc7e9d1) }, { x: 21, y: 50, color: hex(0xff6657) }] };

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
    v.map = chart;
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
  if (only && !only.test(sc.name)) continue;
  for (const reference of design && !process.env.NO_BEFORE ? [true, false] : [false]) {
    const painted = reference || !design;
    prepare(sc);
    const { seat } = run({ ...sc, painted }, w, h);
    const name = (reference ? 'before-' : '') + sc.name;
    savePng(set, name, seatFb.color, w, h, 1);
    savePng(set, name + '@3x', seatFb.color, w, h, 3);
    const tags = { pose: sc.name, cockpit: painted ? 'painted' : 'polygon' };
    // (Neutral: what the pose is, never what the judge should find in it. The judge sees the 3x pictures.)
    const what = "First person from the pilot's seat of a " + seatName + ", with " +
      (painted ? 'the painted cockpit (2D layers over the 3D view): ' : 'the cockpit drawn as 3D geometry round the eye: ') + sc.what +
      " The pilot flies and aims through the window, over the ship's own bow.";
    shots.push({ name: name + '@3x', what, tags: { ...tags, scale: 3 } });
    if (!painted && design) {
      if (process.env.RECTS) console.log(name, 'screens at', Array.from(dash.rects).join(' '), 'head', seat.hx.toFixed(3), seat.hy.toFixed(3), seat.hz.toFixed(3));
      if (dash.rects[2] < design.pictureSize[0] || dash.rects[6] < design.pictureSize[0] ||
          dash.rects[3] < design.pictureSize[1] || dash.rects[7] < design.pictureSize[1])
        throw new Error(name + ': display glass is too small or clipped');
      if ((sc.name === 'comm' && pageOf(1) !== P_COM) || (sc.name === 'bank-lock' && pageOf(1) !== P_TGT))
        throw new Error(name + ': right display is on the wrong page');
      if (sc.name === 'rest') rest = seatFb.color.slice();
      if (sc.name === 'lean' && (seat.hx <= .1 || seat.hy >= -.06))
        throw new Error('lean: the seat did not move right and down');
      if (isHeliosFighter && (sc.name === 'sun-low' || sc.name === 'shield-hit') && rest) {
        const lit = seatFb.color.reduce((n, c, i) => n + Number(i > w * 180 && c !== rest![i]), 0);
        if (lit < 3000) throw new Error(name + ': cabin did not react to light');
      }
    }
  }
}
saveManifest(set, shots);
// Frame time: the best of RUNS (default 5) runs of 60 frames, painted and polygon alternating, held still and turning.
const runs = Number(process.env.RUNS ?? 5);
for (const sc of process.env.NO_TIME || !design ? [] : poses.slice(0, 2))
  for (const turning of [false, true]) {
    const times = [Infinity, Infinity];
    for (let i = 0; i < runs; i++) for (const n of i % 2 ? [1, 0] : [0, 1]) {
      prepare(sc);
      times[n] = Math.min(times[n], timeSeat({ ...sc, painted: n === 0 }, w, h, turning));
    }
    console.log(sc.name + (turning ? ', turning' : ', held still') + ' ms/frame, painted ' + times[0].toFixed(2) + ' / polygon ' + times[1].toFixed(2) + ' (+' + (times[1] - times[0]).toFixed(2) + ')');
    if (process.env.STATS) {
      const S = cockpitStats, n = Math.max(1, S.frames);
      console.log('  cockpit share, ms/frame: bow ' + (S.bow / n).toFixed(3) + ', screens ' + (S.screens / n).toFixed(3) + ' (instruments ' + (S.instruments / n).toFixed(3) + '), controls ' + (S.controls / n).toFixed(3) + ', cabin ' + (S.cabin / n).toFixed(3) + ', displays ' + (S.displays / n).toFixed(3) + ', glass+sight+rim ' + (S.sight / n).toFixed(3));
    }
    for (const k of Object.keys(cockpitStats) as (keyof typeof cockpitStats)[]) cockpitStats[k] = 0;
  }
setPose(null);
console.log('OK: wrote ' + shots.length + ' pictures to gallery/' + set);

