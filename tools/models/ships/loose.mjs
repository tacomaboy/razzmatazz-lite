// Where a ship's loose parts are: node tools/models/ships/loose.mjs <id> [--models dir]
// Prints every disconnected solid after the largest: its voxel count and its box in kit
// coordinates (x from the bow as a fraction of length, y to starboard, z up, like the generators).
import { readFileSync } from 'node:fs';
import { decode } from './shape.mjs';

const argv = process.argv.slice(2);
const k = argv.indexOf('--models');
const dir = k >= 0 ? argv.splice(k, 2)[1] : 'tools/models/out/ships/vox';
for (const id of argv) {
  const m = JSON.parse(readFileSync(`${dir}/${id}.json`, 'utf8'));
  const grid = decode(m), { sx, sy, sz } = m, L = sy - 3, plane = sx * sy;
  const steps = [1, -1, sx, -sx, plane, -plane], queue = new Int32Array(grid.length), parts = [];
  for (let i = 0; i < grid.length; i++) {
    if (!grid[i]) continue;
    let front = 0, count = 1, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    queue[0] = i; grid[i] = 0;
    while (front < count) {
      const p = queue[front++], c = [p % sx, Math.floor(p / sx) % sy, Math.floor(p / plane)];
      for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], c[a]); hi[a] = Math.max(hi[a], c[a]); }
      for (const d of steps) if (grid[p + d]) { queue[count++] = p + d; grid[p + d] = 0; }
    }
    parts.push({ count, lo, hi });
  }
  parts.sort((a, b) => b.count - a.count);
  const f = v => v.toFixed(3);
  for (const p of parts.slice(1))
    console.log(`${id}: ${p.count} voxels  x ${f(1 - (p.hi[1] - 1) / L)}..${f(1 - (p.lo[1] - 2) / L)}  ` +
      `y ${f((p.lo[0] - sx / 2) / L)}..${f((p.hi[0] + 1 - sx / 2) / L)}  z ${f((p.lo[2] - sz / 2) / L)}..${f((p.hi[2] + 1 - sz / 2) / L)}`);
  if (parts.length < 2) console.log(`${id}: one body`);
}
