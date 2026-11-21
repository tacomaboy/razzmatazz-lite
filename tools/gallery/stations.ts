/**
 * Gallery: the eight station types (tools/models/stations/) as the game draws them: at
 * STATION_SCALE, sunk so the top sits just under the flight plane, tinted for their owner race,
 * from the top, isometric and third-person views, on approach and close up, with a transport
 * set down on the pad the docking autopilot would pick (so the decks can be judged for scale).
 * `npm run gallery:stations` writes gallery/stations/ (STATIONS_DIR=<dir> reads the models from a
 * staging folder instead of public/models).
 */
import { existsSync, readFileSync } from 'node:fs';
import { saveManifest, savePng, type Shot } from './common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer, makeInstance, type StackInstance, type StackModel } from '../../src/render/stack';
import { addVoxelFile, voxelModel, voxelModelTinted, voxelSize } from '../../src/game/shipModels';
import { CameraRig, type Followed } from '../../src/game/cameraRig';
import { RACES } from '../../src/game/races';

const DIR = process.env.STATIONS_DIR ?? 'public/models';
const TYPES = ['trading', 'military', 'research', 'shipyard', 'refinery', 'sensor', 'mining', 'den'];
/** world.ts: STATION_SCALE, and the types voxelized finer than the rest (STATION_DETAIL). */
const SCALE = 4.5, DETAIL: Record<string, number> = { den: 2 };
const ONLY = process.argv[2] ?? '';
for (const t of TYPES) if (existsSync(`${DIR}/station_${t}.json`)) addVoxelFile(readFileSync(`${DIR}/station_${t}.json`, 'utf8'));
const SHIP = 'ossar_transport', SHIP_LEN = 32;
addVoxelFile(readFileSync(`public/models/${SHIP}.json`, 'utf8'));

const W = 480, H = 270;
const fb = new FrameBuffer();
fb.resize(W, H);
const cam = new Camera();
const stacks = new StackRenderer(fb, cam);
stacks.setSun(-0.4, 0.5, -0.75);

/** The docking autopilot's pad (world.ts findPad, the pilot coming in from +y): model texels. */
function pad(m: StackModel, reach: number): [number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < m.count; i++) {
    x0 = Math.min(x0, Math.floor(m.vx[i])); x1 = Math.max(x1, Math.ceil(m.vx[i]));
    y0 = Math.min(y0, Math.floor(m.vy[i])); y1 = Math.max(y1, Math.ceil(m.vy[i]));
  }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, top = new Float32Array(w * h).fill(-Infinity);
  for (let i = 0; i < m.count; i++) {
    const k = (Math.round(m.vy[i]) - y0) * w + (Math.round(m.vx[i]) - x0);
    if (m.vz[i] > top[k]) top[k] = m.vz[i];
  }
  const at = (x: number, y: number) => { const ix = x - x0, iy = y - y0; return ix < 0 || iy < 0 || ix >= w || iy >= h ? -Infinity : top[iy * w + ix]; };
  const R = Math.max(w, h) / 2;
  let best: [number, number, number] = [0, 0, 0], score = -Infinity;
  for (let y = y0 + reach; y <= y0 + h - 1 - reach; y += 2)
    for (let x = x0 + reach; x <= x0 + w - 1 - reach; x += 2) {
      const zc = at(x, y);
      if (zc === -Infinity) continue;
      let hi = zc, lo = zc, gaps = 0;
      for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) {
        const q = at(x + ox * reach, y + oy * reach);
        if (q === -Infinity) { gaps++; continue; }
        hi = Math.max(hi, q); lo = Math.min(lo, q);
      }
      if (gaps > 3) continue;
      const s = hi - (hi - lo) * 1.4 - gaps * 4 + (y / R) * 5;
      if (s > score) { score = s; best = [x, y, hi]; }
    }
  return best;
}

const BG = 0xff140a06;
/** Draw the station alone: the centre of what lands on screen (pixels) and whether it touches the frame's edge. */
function centre(st: StackInstance): [number, number, boolean] | null {
  fb.beginFrame();
  fb.color.fill(BG);
  if (stacks.visible(st)) stacks.draw(st);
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
 * given zoom. Top and isometric shots are slid along the flight plane (as a pilot hovering there
 * would be) until the station sits in the middle of the frame. With `fit`, the pilot flies a
 * bigger hull (the rig frames wider for one) until the whole station is in the picture.
 */
function aim(st: StackInstance, mode: number, back: number, zoom: number, fit: boolean): void {
  const fx = -0.35, fy = -1, fl = Math.hypot(fx, fy);
  const pilot: Followed = { x: (-fx / fl) * back, y: (-fy / fl) * back, z: 0, vx: 0, vy: 0, heading: Math.atan2(fx, fy), length: 32 };
  for (let tries = 0; fit && mode !== 2 && tries < 8; tries++) {
    aimAt(st, mode, pilot, zoom);
    const c = centre(st);
    if (c && !c[2]) return;
    pilot.length *= 1.35;
    pilot.x = (-fx / fl) * back * (mode === 2 ? pilot.length / 32 : 1); pilot.y = (-fy / fl) * back * (mode === 2 ? pilot.length / 32 : 1);
  }
  aimAt(st, mode, pilot, zoom);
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
    if (!c) { pilot.x *= 0.5; pilot.y *= 0.5; settle(); continue; }
    // Screen offset -> a shift of the camera target on the flight plane (camera right and up vectors).
    const ex = (c[0] - W / 2) / cam.zoom, ey = -(c[1] - H / 2) / cam.zoom;
    const det = cam.rx * cam.uy - cam.ry * cam.ux;
    if (Math.abs(det) < 1e-6) break;
    pilot.x += (ex * cam.uy - ey * cam.ry) / det;
    pilot.y += (ey * cam.rx - ex * cam.ux) / det;
    settle();
  }
}

const shots: Shot[] = [];
// Each type: every view on approach (zoomed out, as a pilot looking it over) and close up, alternating two owner races.
const VIEWS: [number, number, number, number, string][] = [
  [0, 0, 0.3, 0, 'far'], [1, 0, 0.3, 1, 'far'], [2, 760, 0.3, 0, 'far'],
  [0, 0, 0.75, 1, 'near'], [1, 0, 0.75, 0, 'near'], [2, -330, 1, 1, 'near'],
];
const TINTS = [1, 4]; // Nadir lilac-grey, Thyren purple: a muted and a strong tint.
for (const type of TYPES) {
  const id = `station_${type}`;
  if ((ONLY && !type.includes(ONLY)) || !voxelModel(id)) continue;
  const scale = SCALE / (DETAIL[type] ?? 1);
  for (const [mode, back, zoom, tintIx, dist] of VIEWS) {
    const race = RACES[TINTS[tintIx]];
    const model = type === 'den' ? voxelModel(id)! : voxelModelTinted(id, race.color)!;
    const st = makeInstance(model, 1);
    st.scale = scale;
    // Long stations (shipyard, mining platform) turned to show their length to the chase camera.
    const [vsx, vsy] = voxelSize(id)!;
    st.yaw = vsy > vsx * 1.5 ? 1.75 : 0.5;
    st.z = -(model.height * scale + 14);
    // A transport set down on its pad (the deck turns with the station).
    const ship = makeInstance(voxelModel(SHIP)!, 2);
    const [, sl, sh] = voxelSize(SHIP)!;
    ship.scale = SHIP_LEN / sl;
    const reach = Math.max(2, Math.round((SHIP_LEN * 0.42 * 0.7) / scale));
    const [px, py, pz] = pad(model, reach);
    const at = { x: 0, y: 0, z: 0 };
    stacks.localToWorld(st, px, py, pz, at);
    ship.x = at.x; ship.y = at.y;
    ship.z = at.z + sh * ship.scale * 0.5 + 1;
    ship.yaw = st.yaw;
    // On approach, zoomed out as far as needed (no further than the game allows) to see it whole.
    const z = dist === 'far' ? (mode === 2 ? 1 : Math.min(1, Math.max(zoom, (H * 0.8) / (2 * model.radius * scale)))) : zoom;
    // Close up in the chase view: just off the rim (a small station, closer). back < 0: scaled to fit.
    // On approach in the chase view: a fixed way out past the rim, so every size fills the frame alike.
    const b = back < 0 ? Math.min(-back, model.radius * scale * 1.2 + 60) : mode === 2 && dist === 'far' ? model.radius * scale * 1.1 + 160 : back;
    aim(st, mode, b, z, dist === 'far');
    fb.beginFrame();
    fb.color.fill(BG);
    if (stacks.visible(st)) stacks.draw(st);
    if (stacks.visible(ship)) stacks.draw(ship);
    const view = ['top', 'iso', 'third'][mode];
    const name = `${type}_${view}_${dist}`;
    savePng('stations', name, fb.color, W, H, 2);
    shots.push({
      name,
      what: `A ${type === 'den' ? 'pirate den' : type + ' station'} in a space game, seen from the ${['top-down', 'isometric', 'third-person chase'][mode]} camera ${dist === 'far' ? 'on approach' : 'close up'}, tinted for the ${race.name} race; the landing deck is the flat hazard-striped pad on top, and the tiny ship on it is a transport, for scale (stations are huge)`,
      tags: { type, view, dist, race: type === 'den' ? 'none' : race.key },
    });
  }
}
saveManifest('stations', shots);
console.log(`gallery/stations: ${shots.length} pictures`);
