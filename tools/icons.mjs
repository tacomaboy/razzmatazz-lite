/**
 * The home-screen icons (public/icons/, named in public/manifest.webmanifest and index.html): the
 * game's emblem drawn in its own pixel style. A jump-gate ring in violet around a gold R with an ink
 * shadow, on the night sky with a few stars; one 32-pixel design scaled up with hard edges.
 * The maskable icon pads the emblem into the middle 64% (Android crops it to its own shape).
 *
 *   node tools/icons.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';

const INK = [11, 13, 20], SKY = [22, 18, 44], VIOLET = [138, 90, 176], LILAC = [224, 168, 255], GOLD = [242, 211, 107], DEEP = [168, 120, 40], WHITE = [238, 242, 246];

const R = [
  'XXXXX.',
  'XX..XX',
  'XX..XX',
  'XXXXX.',
  'XX.XX.',
  'XX..XX',
  'XX..XX',
];

/** The emblem on an n x n grid (n >= 32), centred. */
function emblem(n) {
  const g = Array.from({ length: n }, () => Array.from({ length: n }, () => INK));
  const c = (n - 1) / 2;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const d = Math.hypot(x - c, y - c);
      // A soft violet glow toward the middle, in two dithered steps.
      if (d < 11 || (d < 14 && (x + y) % 2 === 0)) g[y][x] = SKY;
      // The gate's ring, lit along its upper left.
      if (d >= 12.2 && d < 14.4) g[y][x] = (x - c) + (y - c) < -4 ? LILAC : VIOLET;
    }
  for (const [x, y] of [[4, 5], [26, 3], [28, 24], [3, 27], [22, 29], [8, 15]]) {
    const ox = Math.round(c - 15.5) + x, oy = Math.round(c - 15.5) + y;
    if (g[oy]?.[ox] === INK) g[oy][ox] = WHITE;
  }
  // The R at double size, with an ink shadow and a darker gold underside.
  const s = 2, w = R[0].length * s, h = R.length * s, x0 = Math.round(c - w / 2) + 1, y0 = Math.round(c - h / 2);
  for (const [dx, dy, col] of [[1, 1, INK], [0, 0, GOLD]])
    for (let j = 0; j < R.length; j++)
      for (let i = 0; i < R[j].length; i++)
        if (R[j][i] === 'X')
          for (let v = 0; v < s; v++) for (let u = 0; u < s; u++)
            g[y0 + j * s + v + dy][x0 + i * s + u + dx] = col === GOLD && j * s + v >= h - 3 ? DEEP : col;
  return g;
}

function write(file, size, grid) {
  const n = grid.length, png = new PNG({ width: size, height: size });
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const [r, gg, b] = grid[Math.floor((y * n) / size)][Math.floor((x * n) / size)], i = (y * size + x) * 4;
      png.data[i] = r; png.data[i + 1] = gg; png.data[i + 2] = b; png.data[i + 3] = 255;
    }
  writeFileSync(file, PNG.sync.write(png));
}

mkdirSync('public/icons', { recursive: true });
const plain = emblem(32), padded = emblem(48);
write('public/icons/icon-192.png', 192, plain);
write('public/icons/icon-512.png', 512, plain);
write('public/icons/apple-touch-icon.png', 180, plain);
write('public/icons/maskable-512.png', 512, padded);
console.log('icons written to public/icons/');
