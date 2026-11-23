/**
 * Gate and warp through real first-person seats. Render from the project root:
 * npx rolldown tools/gallery/warp.ts --file .gallery/warp.mjs --platform node
 * node .gallery/warp.mjs
 */
import { savePng, saveManifest, type Shot } from './common';
import { warpSeat } from './seats';
import { drawWarp } from '../../src/render/warp';
import { BPM } from '../../src/audio/music';

interface Moment {
  name: string;
  phase: number;
  progress: number;
  beat: number;
  blackout?: number;
  last?: number;
}

const charge = [
  { name: 'charge', phase: 1, progress: 0.72, beat: 6 },
  { name: 'offbeat', phase: 1, progress: 0.72, beat: 6.5 },
];
const gateMoments: Moment[] = [
  ...charge,
  { name: 'bar', phase: 2, progress: 0, beat: 8, blackout: 1 },
  { name: 'transit', phase: 2, progress: 60 / BPM / 0.55, beat: 9 },
  { name: 'arrival', phase: 3, progress: (3 * 60 / BPM - 0.55) / 1.1, beat: 11, last: 1 },
];
const warpMoments: Moment[] = [
  ...charge,
  { name: 'transit', phase: 2, progress: 0.45, beat: 7 },
  { name: 'bar', phase: 3, progress: 0, beat: 8, blackout: 1 },
  { name: 'arrival', phase: 3, progress: 60 / BPM / 0.9, beat: 9, last: 1 },
];

const shots: Shot[] = [];
const set = 'warp';
const w = 240, h = 135;

// Average the four pixels so a dithered flash stays dithered in the full frame and looks like a fade in the sheet.
function thumbPixel(pixels: Uint32Array, i: number, stride: number): number {
  const a = pixels[i], b = pixels[i + 1], c = pixels[i + stride], d = pixels[i + stride + 1];
  const rb = ((a & 0xff00ff) + (b & 0xff00ff) + (c & 0xff00ff) + (d & 0xff00ff)) >>> 2;
  const g = ((a & 0xff00) + (b & 0xff00) + (c & 0xff00) + (d & 0xff00)) >>> 2;
  return 0xff000000 | (rb & 0xff00ff) | (g & 0xff00);
}

for (const [drive, seat, moments] of [['gate', 'bridge', gateMoments], ['warp', 'cockpit', warpMoments]] as const) {
  const stride = w * moments.length;
  const sheet = new Uint32Array(stride * h * 2);
  const gate = drive === 'gate';
  // Each column uses the same seat, scene and progress above and below.
  for (const [row, version] of ['before', 'after'].entries()) {
    for (const [col, { name, phase, progress, beat, blackout, last }] of moments.entries()) {
      const time = beat * 60 / BPM;
      const fb = warpSeat(seat, (fb, { hx, hy, ax, ay, cx, cy, foreground }) => {
        if (row === 0) drawWarp(fb, phase, progress, gate ? hx : ax, gate ? hy : ay, time, 0, -1, true, gate);
        else drawWarp(fb, phase, progress, cx, cy, time, 0, -1, true, gate, { beat, first: 1, blackout, last, foreground });
      });
      const id = [drive, version, name].join('_');
      savePng(set, id, fb.color, fb.width, fb.height, 1);
      shots.push({ name: id, what: [drive, version, name, 'from the', seat].join(' '), tags: { drive, version, phase, beat } });
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
          sheet[(row * h + y) * stride + col * w + x] = thumbPixel(fb.color, y * 2 * fb.width + x * 2, fb.width);
    }
  }
  const name = drive + '_comparison';
  savePng(set, name, sheet, stride, h * 2, 1);
  shots.push({ name, what: 'Before above and after below. Columns in order are ' + moments.map((m) => m.name).join(', ') + '.', tags: { drive } });
}

const turret = warpSeat('turret', (fb, { cx, cy, foreground }) => {
  drawWarp(fb, 2, 0.45, cx, cy, 7 * 60 / BPM, 0, -1, true, false, { beat: 7, first: 1, foreground });
});
savePng(set, 'warp_after_turret', turret.color, turret.width, turret.height, 1);
shots.push({ name: 'warp_after_turret', what: 'Warp transit from a port turret.', tags: { drive: 'warp', version: 'after', phase: 2, beat: 7 } });
saveManifest(set, shots);
console.log('gallery/warp: ' + shots.length + ' pictures');
