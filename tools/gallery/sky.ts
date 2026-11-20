/**
 * Gallery: the sky by itself (nebula skybox, far stars, drifting star layers) from each
 * camera view at several places in a sector, and pairs taken three seconds of flight
 * apart to show how much the star layers slide.
 */
import { savePng, saveManifest, type Shot } from './common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { Backdrop } from '../../src/render/backdrop';
import { SunFx } from '../../src/render/sun';
import { CameraRig, type Followed } from '../../src/game/cameraRig';
import { SECTORS } from '../../src/world/sector';

const W = 480, H = 270;
const fb = new FrameBuffer();
fb.resize(W, H);
const cam = new Camera();
const shots: Shot[] = [];

/** Count sky pixels brighter than the nebula can be, per screen third: a rough star census. */
function census(): number[] {
  const out = [0, 0, 0];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const c = fb.color[y * W + x];
      const lum = (c & 255) + ((c >> 8) & 255) + ((c >> 16) & 255);
      if (lum > 330) out[Math.min(2, Math.floor((x * 3) / W))]++;
    }
  return out;
}

for (const si of [0, 2, 4]) {
  const def = SECTORS[si];
  const sky = new Backdrop(def.sky.seed, def.sun, def.sky.hues);
  const sun = new SunFx(si, sky);
  for (const [px, py] of [[2000, 2500], [8200, 8200], [12000, 11000], [15200, 15000]]) {
    for (const mode of [0, 1, 2]) {
      const ship: Followed = { x: px, y: py, z: 0, vx: 0, vy: 0, heading: 2.2, length: 22 };
      const rig = new CameraRig(ship);
      rig.setMode(mode);
      for (const step of [0, 1]) {
        // Let the view settle, then (second picture) fly three seconds at cruise speed.
        if (step === 1) {
          ship.vx = Math.sin(ship.heading) * 130;
          ship.vy = Math.cos(ship.heading) * 130;
        }
        for (let i = 0; i < 180; i++) {
          ship.x += (ship.vx * 1) / 60;
          ship.y += (ship.vy * 1) / 60;
          cam.set(rig.update(1 / 60, ship, H));
        }
        cam.update(W, H);
        fb.beginFrame();
        sky.begin(cam);
        sky.drawSky(fb, cam);
        sky.drawStars(fb, cam, 1.5);
        sun.drawBody(fb, cam, 1.5);
        sun.drawGlare(fb, cam, 1.5);
        const view = ['top', 'iso', 'third'][mode];
        const name = `s${si}_${px}_${view}_${step === 0 ? 'a' : 'b'}`;
        // Only a few are worth keeping as pictures; the census covers the rest.
        const keep = (si === 0 && (px === 12000 || px === 2000)) || (px === 8200 && mode === 2 && step === 0);
        if (keep) {
          savePng('sky', name, fb.color, W, H, 2);
          shots.push({ name, what: `The sky of ${def.name} in the ${view} view`, tags: { sector: si, view, x: px } });
        }
        console.log(name.padEnd(22), 'bright pixels by screen third:', census().join(' / '));
      }
    }
  }
}
saveManifest('sky', shots);
