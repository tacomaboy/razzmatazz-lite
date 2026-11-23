/**
 * Gallery: the eight station types (tools/models/stations/) as the player sees them on approach:
 * at STATION_SCALE, sunk so the top sits just under the flight plane, tinted for their usual owner,
 * where a sector of the game has one, against that sector's own sky (nebula, stars, sun), from the
 * isometric and third-person chase cameras. Each view at three moments (a, b, c), with the
 * station's moving parts posed and its particle emitters running, a freighter docked on one of its
 * pads and a cruiser at one of its berths (its docking points, placed as world.ts dockPose places them).
 * `npm run gallery:stations` writes gallery/stations/ (STATIONS_DIR=<dir> reads the models from a
 * staging folder instead of public/models; an argument picks the types whose name contains it).
 */
import { existsSync, readFileSync } from 'node:fs';
import { beatPair, saveManifest, savePng, type Shot } from './common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { Backdrop } from '../../src/render/backdrop';
import { SunFx } from '../../src/render/sun';
import { drawDockLights } from '../../src/render/dockLights';
import { Particles } from '../../src/render/particles';
import { StackRenderer, makeInstance, type StackInstance } from '../../src/render/stack';
import { addVoxelFile, voxelModel, voxelModelTinted, voxelSize } from '../../src/game/shipModels';
import { addPartsFile, dockPointsOf, emitParts, makeParts, poseParts } from '../../src/game/stationParts';
import { Ship, dockPose, type DockPose } from '../../src/game/world';
import { CameraRig, type Followed } from '../../src/game/cameraRig';
import { C_CRUISER, C_FREIGHTER, RACES, R_OSSAR } from '../../src/game/races';
import { SECTORS } from '../../src/world/sector';

const DIR = process.env.STATIONS_DIR ?? 'public/models';
const TYPES = ['trading', 'military', 'research', 'shipyard', 'refinery', 'sensor', 'mining', 'den'];
const NAMES = ['trading post', 'military outpost', 'research station', 'shipyard', 'refinery', 'sensor array', 'mining platform', 'pirate den'];
/** world.ts: STATION_SCALE, and the types voxelized finer than the rest (STATION_DETAIL). */
const SCALE = 2.25, DETAIL: Record<string, number> = { den: 2 };
const ONLY = process.argv[2] ?? '';
const load = (f: string) => existsSync(f) && addVoxelFile(readFileSync(f, 'utf8'));
for (const t of TYPES) {
  load(`${DIR}/station_${t}.json`);
  const pf = `${DIR}/station_${t}.parts.json`;
  if (existsSync(pf)) for (const id of addPartsFile(readFileSync(pf, 'utf8'))) load(`${DIR}/${id}.json`);
}
// The ships docked: a freighter (light: a pad) and a cruiser (capital: a berth).
for (const m of ['ossar_freighter', 'ossar_cruiser']) addVoxelFile(readFileSync(`public/models/${m}.json`, 'utf8'));

const W = 480, H = 270;
const fb = new FrameBuffer();
fb.resize(W, H);
const cam = new Camera();
const stacks = new StackRenderer(fb, cam);

const BG = 0xff140a06;
/** Also drawn when framing: the station's parts, posed at the first moment (a barge near the camera must fit too). */
let framing: StackInstance[] = [];
/** Draw the station alone: the centre of what lands on screen (pixels) and whether it touches the frame's edge. */
function centre(st: StackInstance): [number, number, boolean] | null {
  fb.beginFrame();
  fb.color.fill(BG);
  for (const inst of [st, ...framing]) if (stacks.visible(inst)) stacks.draw(inst);
  let n = 0, sx = 0, sy = 0, edge = false;
  fb.color.forEach((p, i) => {
    if (p === BG) return;
    const x = i % W, y = (i / W) | 0;
    n++; sx += x; sy += y;
    if (x < 6 || y < 6 || x >= W - 6 || y >= H - 6) edge = true;
  });
  return n ? [sx / n, sy / n, edge] : null;
}

/**
 * Point the game's camera rig: the pilot's ship `back` units from the station, heading at it, at a
 * given zoom. Isometric shots are slid along the flight plane (as a pilot hovering there would be)
 * until the station sits in the middle of the frame; with `fit`, the pilot flies a bigger hull (the
 * rig frames wider for one) until the whole station is in the picture.
 */
function aim(st: StackInstance, mode: number, back: number, zoom: number, fit: boolean): void {
  const fx = -0.35, fy = -1, fl = Math.hypot(fx, fy);
  const pilot: Followed = { x: st.x + (-fx / fl) * back, y: st.y + (-fy / fl) * back, z: 0, vx: 0, vy: 0, heading: Math.atan2(fx, fy), length: 32 };
  // The chase view: the pilot drops back until the whole station (to the tip of what hangs under it) is in the frame.
  for (let tries = 0; fit && mode === 2 && tries < 16; tries++) {
    aimAt(st, mode, pilot, zoom);
    const c = centre(st);
    if (c && !c[2]) return;
    back *= 1.12;
    pilot.x = st.x + (-fx / fl) * back; pilot.y = st.y + (-fy / fl) * back;
  }
  for (let tries = 0; fit && mode !== 2 && tries < 8; tries++) {
    aimAt(st, mode, pilot, zoom);
    const c = centre(st);
    if (c && !c[2]) return;
    pilot.length *= 1.35;
  }
  aimAt(st, mode, pilot, zoom);
}

/** Point the rig at a pilot at (x, y, z), heading the way aim's do. */
function aimOn(x: number, y: number, z: number, mode: number, zoom: number): void {
  const pilot: Followed = { x, y, z, vx: 0, vy: 0, heading: Math.atan2(-0.35, -1), length: 32 };
  const rig = new CameraRig(pilot);
  rig.setMode(mode);
  rig.zoomTarget = zoom;
  for (let i = 0; i < 240; i++) cam.set(rig.update(1 / 60, pilot, H));
  cam.update(W, H);
}

function aimAt(st: StackInstance, mode: number, pilot: Followed, zoom: number): void {
  const settle = () => {
    const rig = new CameraRig(pilot);
    rig.setMode(mode);
    rig.zoomTarget = zoom;
    for (let i = 0; i < 240; i++) cam.set(rig.update(1 / 60, pilot, H));
    cam.update(W, H);
  };
  settle();
  if (mode === 2) return;
  for (let it = 0; it < 4; it++) {
    const c = centre(st);
    if (!c) { pilot.x = st.x + (pilot.x - st.x) * 0.5; pilot.y = st.y + (pilot.y - st.y) * 0.5; settle(); continue; }
    const ex = (c[0] - W / 2) / cam.zoom, ey = -(c[1] - H / 2) / cam.zoom;
    const det = cam.rx * cam.uy - cam.ry * cam.ux;
    if (Math.abs(det) < 1e-6) break;
    pilot.x += (ex * cam.uy - ey * cam.ry) / det;
    pilot.y += (ey * cam.rx - ex * cam.ux) / det;
    settle();
  }
}

const shots: Shot[] = [];
/** On approach: isometric (fitted to the frame) and third-person chase (a fixed way past the rim); and close in on a pad. */
const VIEWS: [number, string][] = [[1, 'iso'], [2, 'third'], [1, 'dock']];
/** The three moments: world clock (s). */
const MOMENTS: [number, string][] = [[3, 'a'], [7.5, 'b'], [8.3, 'c']];
let firstPad = true;
for (const [ti, type] of TYPES.entries()) {
  const id = `station_${type}`;
  if ((ONLY && !type.includes(ONLY)) || !voxelModel(id)) continue;
  // Its usual owner and home: the first sector that has one.
  const si = Math.max(0, SECTORS.findIndex((s) => s.stations.some((d) => d.type === ti)));
  const def = SECTORS[si], sd = def.stations.find((d) => d.type === ti) ?? def.stations[0];
  const race = RACES[sd.race];
  const tinted = (m: string) => (type === 'den' ? voxelModel(m) : voxelModelTinted(m, race.color));
  const sky = new Backdrop(def.sky.seed, def.sun, def.sky.hues);
  const sun = new SunFx(si, sky);
  stacks.setSun(def.sun.travel[0], def.sun.travel[1], def.sun.travel[2]);
  stacks.light = def.sun.light;
  const scale = SCALE / (DETAIL[type] ?? 1);
  for (const [mode, view] of VIEWS) {
    const model = tinted(id)!;
    const st = makeInstance(model, 1);
    st.scale = scale;
    st.x = sd.x; st.y = sd.y;
    // Long stations turned to show their length to the chase camera.
    const [vsx, vsy] = voxelSize(id)!;
    st.yaw = vsy > vsx * 1.5 ? 1.75 : vsx > vsy * 1.5 ? 1.75 - Math.PI / 2 : 0.5;
    st.z = -(model.height * scale + 14);
    const parts = makeParts(id, st, tinted);
    // Docked: a freighter on a pad and a cruiser at a berth, the ones nearest the camera (lowest on
    // screen: against the camera's up, once it is aimed; before that, toward the pilot's side).
    const pts = dockPointsOf(id) ?? [];
    const ships = ([[C_FREIGHTER, 'freighter'], [C_CRUISER, 'cruiser']] as const)
      .map(([cls, m], i) => new Ship(R_OSSAR, cls, 1, voxelModel(`ossar_${m}`)!, 2 + i));
    const docked: StackInstance[] = [];
    let pad: DockPose | null = null;
    const place = (near: (dx: number, dy: number) => number): void => {
      docked.length = 0;
      pad = null;
      for (const ship of ships) {
        let best: DockPose | null = null, bestNear = -Infinity;
        for (const q of pts) {
          if (q.cap !== ship.length >= 120) continue;
          const pose = {} as DockPose;
          dockPose(stacks, st, q, ship, pose);
          const n = near(pose.x - st.x, pose.y - st.y);
          if (n > bestNear) { bestNear = n; best = pose; }
        }
        if (!best) continue;
        if (ship === ships[0]) pad = best;
        Object.assign(ship.inst, { x: best.x, y: best.y, z: best.z, yaw: best.h });
        docked.push(ship.inst);
      }
    };
    place((dx, dy) => dx * 0.35 + dy);
    poseParts(parts, st, MOMENTS[0][0], stacks);
    const near = (dx: number, dy: number) => -(dx * cam.ux + dy * cam.uy);
    if (view === 'dock') {
      // Close in on the freighter on her pad.
      aimOn(st.x, st.y, 0, mode, 0.7);
      place(near);
      aimOn(ships[0].inst.x, ships[0].inst.y, ships[0].inst.z, mode, 0.7);
    } else {
      framing = [...parts.map((p) => p.inst), ...docked];
      const zoom = mode === 2 ? 1 : Math.min(1, Math.max(0.3, (H * 0.8) / (2 * model.radius * scale)));
      const back = mode === 2 ? model.radius * scale * 0.5 + 30 : 0;
      aim(st, mode, back, zoom, true);
      // The camera known, the near ones; and aimed again so they are in the frame.
      place(near);
      framing = [...parts.map((p) => p.inst), ...docked];
      aim(st, mode, back, zoom, true);
    }
    const particles = new Particles(3000);
    let clock = 0;
    for (const [t, moment] of MOMENTS) {
      // Run the station and its emitters up to this moment.
      for (; clock < t - 1e-6; clock += 1 / 30) {
        emitParts(id, st, 1 / 30, particles, stacks);
        particles.update(1 / 30, () => -1e9);
      }
      poseParts(parts, st, t, stacks);
      let showGuide = false;
      const render = (): void => {
        fb.beginFrame();
        sky.begin(cam);
        sky.drawSky(fb, cam);
        sky.drawStars(fb, cam, 1.5);
        sun.drawBody(fb, cam, 1.5);
        for (const inst of [st, ...parts.filter((p) => p.shown).map((p) => p.inst), ...docked]) if (stacks.visible(inst)) stacks.draw(inst);
        particles.draw(fb, cam);
        if (showGuide && pad) drawDockLights(fb, cam, pad);
        sun.drawGlare(fb, cam, 1.5);
      };
      render();
      const name = `${type}_${view}_${moment}`;
      savePng('stations', name, fb.color, W, H, 2);
      shots.push({
        name,
        what: `A ${NAMES[ti]} space station floating in open space (nothing under it; it must not look like it stands on the ground), as the player approaches it in a pixel-art space game; a small freighter is docked on a landing pad on its deck and a long cruiser lies alongside one of its docking collars.`,
        tags: { type, view, moment, race: type === 'den' ? 'none' : race.key, sector: def.name },
      });
      if (firstPad && pad && view === 'dock' && moment === 'a') {
        showGuide = true;
        beatPair('stations', shots[shots.length - 1], shots, render, (n) => savePng('stations', n, fb.color, W, H, 2));
        firstPad = false;
      }
    }
  }
}
saveManifest('stations', shots);
console.log(`gallery/stations: ${shots.length} pictures`);
