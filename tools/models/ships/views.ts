/** Rear three-quarter fleet sheets, drawn with the game's actual hull and weapon renderer.
 * Bundle with rolldown for Node in the same way as tools/gallery/gate.ts.
 * Run the bundle from the project root, passing one race or a list of races. SHIP_MODELS and
 * SHIP_SHEETS (env) read work-in-progress voxels and write sheets elsewhere (wip.mjs uses them).
 */
import { readFileSync } from 'node:fs';
import { savePng } from '../../gallery/common';
import { FrameBuffer } from '../../../src/render/framebuffer';
import { Camera } from '../../../src/render/camera';
import { StackRenderer, makeInstance } from '../../../src/render/stack';
import { addVoxelFile, voxelModel, voxelSize } from '../../../src/game/shipModels';
import { LAYOUTS, mountPoints, TURRET_SIZE, turretFor, WEAPONS } from '../../../src/game/weapons';

const MODELS = process.env.SHIP_MODELS ?? 'public/models';
const SHEETS = process.env.SHIP_SHEETS ?? 'ships';
const classes = ['fighter', 'shuttle', 'transport', 'freighter', 'frigate', 'destroyer',
  'cruiser', 'battlecruiser', 'carrier', 'dreadnought'];
const width = 185, height = 148, columns = 5;
const sheetWidth = width * columns;
const sheet = new Uint32Array(sheetWidth * height * 2);
const fb = new FrameBuffer();
fb.resize(width, height);
const cam = new Camera();
cam.yaw = -0.82;
cam.pitch = 0.77;
const renderer = new StackRenderer(fb, cam);
renderer.setSun(-0.42, 0.4, -0.80);

for (const race of process.argv.slice(2)) {
  for (const [i, cls] of classes.entries()) {
    const id = `${race}_${cls}`;
    addVoxelFile(readFileSync(`${MODELS}/${id}.json`, 'utf8'));
    const model = voxelModel(id)!;
    cam.zoom = Math.min(3.1, 163 / voxelSize(id)![1]);
    cam.update(width, height);
    fb.beginFrame();
    fb.color.fill(0xff201412);
    renderer.draw(makeInstance(model, 1));
    const layout = LAYOUTS[i];
    if (layout) {
      const points = mountPoints(model, layout);
      layout.forEach((hp, k) => {
        const turret = turretFor(WEAPONS[hp.weapon].turret);
        if (!turret) return;
        const instance = makeInstance(turret, 1);
        [instance.x, instance.y, instance.z] = points.slice(k*3, k*3+3);
        instance.yaw = hp.arc;
        instance.scale = TURRET_SIZE[i];
        renderer.draw(instance);
      });
    }
    const x = (i % columns) * width, y = Math.floor(i / columns) * height;
    for (let row = 0; row < height; row++)
      sheet.set(fb.color.subarray(row*width, (row+1)*width), (y+row)*sheetWidth+x);
  }
  savePng(SHEETS, race+'-quarter', sheet, sheetWidth, height*2, 1);
}
