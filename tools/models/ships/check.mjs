// From the project root: node tools/models/ships/check.mjs [--models <dir>] [race ...]
// Audits every ship: GLB, voxel file, palette, exhausts, turret mounts, connectivity, and the
// SLEEK AND STREAMLINED proportions in BRIEF.md (beam and height over length, a pointed nose).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rolldown } from 'rolldown';
import { CLASSES, RACES } from '../../../src/game/races.ts';

const lengths = [20, 22, 30, 52, 72, 84, 120, 180, 260, 340];
const bundle = await rolldown({ input: 'src/game/weapons.ts', platform: 'node' });
const { output } = await bundle.generate({ format: 'es' });
await bundle.close();
const { LAYOUTS, mountPoints } = await import('data:text/javascript;base64,' + Buffer.from(output[0].code).toString('base64'));

function decode(model) {
  const grid = new Uint8Array(model.sx * model.sy * model.sz);
  const runs = Buffer.from(model.rle, 'base64');
  assert.equal(runs.length % 2, 0, 'partial RLE pair');
  let p = 0;
  for (let i = 0; i < runs.length; i += 2) {
    const n = runs[i], color = runs[i+1];
    assert(n > 0 && p+n <= grid.length && color <= model.palette.length, 'invalid RLE pair');
    grid.fill(color, p, p+n);
    p += n;
  }
  assert.equal(p, grid.length, 'RLE does not cover grid');
  return grid;
}

function checkMounts(model, grid, layout) {
  const { sx, sy, sz, id } = model;
  const vx = [], vy = [], vz = [], beam = new Float32Array(sy);
  // The highest voxel of every column gives mountPoints the same beam, length
  // and local top as the full StackModel surface.
  for (let y = 0; y < sy; y++) for (let x = 0; x < sx; x++) {
    for (let z = sz-1; z >= 0; z--) if (grid[(z*sy+y)*sx+x]) {
      vx.push(x+.5-sx/2); vy.push(y+.5-sy/2); vz.push(z+.5-sz/2);
      beam[y] = Math.max(beam[y], Math.abs(vx.at(-1)));
      break;
    }
  }
  const points = mountPoints({ name: id, count: vx.length, vx, vy, vz }, layout);
  let inward = 0;
  for (const [i, hp] of layout.entries()) {
    const [x, y, z] = points.slice(3*i, 3*i+3);
    let w = 0, onDeck = false;
    for (let row = 0; row < sy; row++)
      if (Math.abs(row+.5-sy/2-y) < 1.5) w = Math.max(w, beam[row]);
    for (let k = 0; k < vx.length; k++)
      if (Math.abs(vx[k]-x) < 1.5 && Math.abs(vy[k]-y) < 1.5 && vz[k]+.5 === z) { onDeck = true; break; }
    assert(onDeck, `mount ${i+1} over empty space at ${x},${y},${z}`);
    if (Math.abs(x-hp.side*w*.7) > .001) inward++;
  }
  return inward;
}

function checkOutlets(model, grid, length) {
  const { sx, sy, sz, engines, emissive } = model;
  assert(engines.length > 0 && engines.length <= 4 && emissive.length, 'missing exhaust');
  for (const [ex, ey, ez] of engines) {
    assert(ey <= -.30*length, 'exhaust forward of aft fifth');
    let lit = false;
    for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) {
      if (Math.abs(x+.5-sx/2-ex) > 1.5 || Math.abs(z+.5-sz/2-ez) > 1.5) continue;
      for (let y = 0; y < sy; y++) {
        const v = grid[(z*sy+y)*sx+x];
        if (!v) continue;
        if (Math.abs(y+.5-sy/2-ey) <= 1.5 && emissive.includes(v-1)) lit = true;
        break;
      }
    }
    assert(lit, `socket ${ex},${ey},${ez} has no visible emissive outlet`);
  }
}

function componentSizes(grid, sx, sy) {
  // The voxelizer pads every side by at least one empty cell.
  const plane = sx*sy, queue = new Int32Array(grid.length), sizes = [];
  const steps = [1, -1, sx, -sx, plane, -plane];
  for (let i = 0; i < grid.length; i++) {
    if (!grid[i]) continue;
    let front = 0, count = 1;
    queue[0] = i; grid[i] = 0;
    while (front < count) {
      const p = queue[front++];
      for (const d of steps) if (grid[p+d]) {
        queue[count++] = p+d;
        grid[p+d] = 0;
      }
    }
    sizes.push(count);
  }
  return sizes.sort((a, b) => b-a);
}

// Widest beam (wings included) over length: fighters and shuttles, transports to destroyers,
// cruisers and up. Height over length. The nose: its tip (front 2% of the length) at most 15% of
// the widest beam, and every row of the front third inside a dart that widens linearly from that
// tip to the full beam a third of the way back (one voxel of slack for stepped edges).
const BEAM = [.5, .5, .4, .4, .4, .4, .33, .33, .33, .33], HEIGHT = .25, TIP = .15;
function proportions(model, grid, i) {
  const { sx, sy, sz } = model;
  const rowMin = new Int32Array(sy).fill(sx), rowMax = new Int32Array(sy).fill(-1);
  let x0 = sx, x1 = -1, y0 = sy, y1 = -1, z0 = sz, z1 = -1;
  for (let z = 0; z < sz; z++) for (let y = 0; y < sy; y++) for (let x = 0; x < sx; x++) {
    if (!grid[(z*sy+y)*sx+x]) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    if (z < z0) z0 = z; if (z > z1) z1 = z;
    if (x < rowMin[y]) rowMin[y] = x; if (x > rowMax[y]) rowMax[y] = x;
  }
  const length = y1-y0+1, beam = x1-x0+1, height = z1-z0+1;
  const row = d => rowMax[y1-d] >= 0 ? rowMax[y1-d]-rowMin[y1-d]+1 : 0;
  const tipRows = Math.max(1, Math.round(.02*length));
  let tip = 0, worst = 0;
  for (let d = 0; d < tipRows; d++) tip = Math.max(tip, row(d));
  for (let d = 0; d <= length/3; d++)
    worst = Math.max(worst, (row(d)-1) / (beam*(TIP + (1-TIP)*d/(length/3))));
  const r = { beam: beam/length, height: height/length, tip: tip/beam, dart: worst };
  const fails = [];
  if (r.beam > BEAM[i]) fails.push(`beam ${r.beam.toFixed(2)} > ${BEAM[i]}`);
  if (r.height > HEIGHT) fails.push(`height ${r.height.toFixed(2)} > ${HEIGHT}`);
  if (tip > Math.max(2, Math.ceil(TIP*beam))) fails.push(`blunt tip ${tip} of ${beam} voxels`);
  if (r.dart > 1) fails.push(`nose outside the dart (${r.dart.toFixed(2)})`);
  return { ...r, fails };
}

const argv = process.argv.slice(2);
const at = argv.indexOf('--models');
const MODELS = at >= 0 ? argv.splice(at, 2)[1] : 'public/models';
let selected = argv;
if (!selected.length) selected = RACES.map(r => r.key);
let total = 0, mounts = 0, outlets = 0, failed = 0;
for (const name of selected) {
  const race = RACES.find(r => r.key === name);
  assert(race, `unknown race ${name}`);
  for (const [i, cls] of CLASSES.entries()) {
    const id = name+'_'+cls.key;
    try {
      const glb = readFileSync(`tools/models/out/ships/${id}.glb`);
      assert(glb.toString('ascii', 0, 4) === 'glTF' && glb.readUInt32LE(4) === 2 &&
        glb.readUInt32LE(8) === glb.length, 'invalid GLB');
      const model = JSON.parse(readFileSync(`${MODELS}/${id}.json`, 'utf8'));
      assert(model.id === id && model.kind === 'ship' && model.sy === lengths[i]+3, 'incorrect ship ID, kind or length');
      assert(model.palette.includes(race.color) && model.palette.every(c => Number.isInteger(c) && c >= 0 && c <= 0xffffff), 'incorrect palette');
      const grid = decode(model);
      assert(grid.includes(model.palette.indexOf(race.color)+1), 'race paint unused');
      const shape = proportions(model, grid, i);
      console.log(`${id.padEnd(22)} beam ${shape.beam.toFixed(2)}  height ${shape.height.toFixed(2)}  ` +
        `tip ${shape.tip.toFixed(2)}  dart ${shape.dart.toFixed(2)}`);
      assert(!shape.fails.length, shape.fails.join(', '));
      checkOutlets(model, grid, lengths[i]);
      const layout = LAYOUTS[i] ?? [], inward = checkMounts(model, grid, layout);
      if (inward) console.warn(`${id}: ${inward} mounts moved inward onto the deck`);
      const sizes = componentSizes(grid, model.sx, model.sy);
      assert(sizes.length > 0, 'empty model');
      if (sizes.length > 1) {
        const detail = `disconnected solids (voxel counts): ${sizes.join(', ')}`;
        assert(sizes[1] < 4, detail);
        console.warn(`${id}: ${detail}`);
      }
      total++; mounts += layout.length; outlets += model.engines.length;
    } catch (err) { console.error(`${id}: ${err.message}`); failed++; }
  }
}
console.log(`${total} ships checked, ${mounts} supported mounts, ${outlets} visible exhaust outlets, ${failed} failed`);
if (failed) process.exitCode = 1;
