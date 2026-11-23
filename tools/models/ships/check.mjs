// From the project root:
//   node tools/models/ships/check.mjs [--models <dir>] [--glbs <dir>] [--redesign] [--classes a,b] [race ...]
// Audits every ship: GLB, voxel file, palette, exhausts, turret mounts, connectivity, and its shape.
// Shape is judged one of two ways while the fleet is being redesigned (REDESIGN.md):
//   - a redesigned ship by its RACE's rules (RULES below): the budgets the game imposes, plus the
//     race's signature measured on the voxels, so a later edit cannot drift back to a dart;
//   - any other ship by the SLEEK envelope every race shared before (BRIEF.md), until phase 3
//     retires it.
// A ship counts as redesigned if its race is in redesign.json's "published" list, or, with
// --redesign (work in progress, wip.mjs), if redesign.json lists its class under its race.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decode, measure } from './shape.mjs';
import { rolldown } from 'rolldown';
import { CLASSES, RACES } from '../../../src/game/races.ts';

const lengths = [20, 22, 30, 52, 72, 84, 120, 180, 260, 340];
const bundle = await rolldown({ input: 'src/game/weapons.ts', platform: 'node' });
const { output } = await bundle.generate({ format: 'es' });
await bundle.close();
const { LAYOUTS, mountPoints } = await import('data:text/javascript;base64,' + Buffer.from(output[0].code).toString('base64'));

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

// The SLEEK envelope (ships not yet redesigned). Widest beam (wings included) over length: fighters and shuttles, transports to destroyers,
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

// ---------------------------------------------------------------------------------------------
// The redesign's rules. Rows are counted from the bow (shape.mjs); L is the hull's length.
// ---------------------------------------------------------------------------------------------

// Today's fleet averages per class (gallery/ships/before/overlap.md). REDESIGN.md budgets a
// redesigned hull at "about 1.5 times" as many voxels, solid or on the surface (what the
// renderer draws): no ship may pass 1.6 times, which leaves a design aimed at 1.5 the few per
// cent that the raster moves a count when a part shifts half a voxel.
const BUDGET = 1.6;
// Ossar's surface cap is higher: "deep, chunky" pontoons are side wall, and side wall is all
// surface (a box twice as deep has twice the wall, no more top). Ossar is one race in nine, so the
// fleet's frame time moves by a ninth of the difference.
const SURFACE_BUDGET = { ossar: 1.8 };
const SOLID = [238, 343, 590, 1955, 3895, 5843, 13197, 39796, 118322, 260680];
const SURFACE = [205, 264, 413, 1095, 1928, 2683, 4947, 11434, 24858, 44439];
const LOPSIDED = ['vex', 'morvak'];

/** How many times a profile pinches: dips to `ratio` of the lower of the peaks either side. */
function necks(profile, ratio) {
  let count = 0, peak = 0, low = Infinity;
  for (const w of profile) {
    if (w > peak && low === Infinity) peak = w;
    else if (w <= ratio*peak && w < low) low = w;
    else if (low < Infinity && low <= ratio*w) { count++; peak = w; low = Infinity; }
  }
  return count;
}
const front = (m, frac) => m.rows.slice(0, Math.max(1, Math.round(frac*m.length)));
const aft = (m, frac) => m.rows.slice(m.length - Math.max(1, Math.round(frac*m.length)));
const split = rows => rows.filter(r => r.length >= 2).length;
const span = r => r.length ? r.at(-1)[1]-r[0][0]+1 : 0;

const RULES = {
  // A spear through a crescent or halo: a pointed bow, and rows where the horns or the ring
  // stand clear of the spear (three separate runs of hull across the beam).
  helios(m, fails) {
    const tip = Math.max(...front(m, .02).map(span));
    const open = m.rows.filter(r => r.length >= 3).length;
    if (tip > Math.max(2, Math.ceil(.15*m.beam))) fails.push(`spear tip ${tip} of ${m.beam} voxels wide`);
    if (open < Math.max(2, .04*m.length)) fails.push(`no crescent or halo clear of the spear (${open} rows)`);
    return `tip ${tip}, open rows ${open}`;
  },
  // Modules on a spine: a blunt bow (the docking collar: as wide at the very front as a
  // twentieth of the way back, and no narrower than a sixteenth of the length) and gaps where
  // only the spine shows.
  nadir(m, fails) {
    const spans = front(m, .05).map(span), bow = spans[0], collar = Math.max(...spans);
    const gaps = necks(m.width, .6);
    if (bow < Math.max(3, .06*m.length) || bow < .6*collar) fails.push(`bow ${bow} voxels is not blunt (collar ${collar})`);
    if (gaps < (m.length > 40 ? 2 : 1)) fails.push(`only ${gaps} gaps between modules`);
    return `bow ${bow}/${collar}, gaps ${gaps}`;
  },
  // A sickle: the plan laid over its own mirror image shares under half its area, and the jaw is
  // forked (two prongs side by side somewhere in the front fifth: the short prong is set well
  // back from the long). Not "more area to port than to starboard": the game pivots a hull on
  // the middle of its bounding box, so the keel sits wherever the blade and the stub balance.
  vex(m, fails) {
    const fork = split(front(m, .2));
    if (m.mirror > .5) fails.push(`port mirrors starboard too well (${m.mirror.toFixed(2)})`);
    if (!fork) fails.push('bow is not forked');
    return `mirror ${m.mirror.toFixed(2)}, fork rows ${fork}`;
  },
  // Pontoons round an open well: rows whose centreline is open with hull on both sides.
  ossar(m, fails) {
    const mid = Math.floor(m.sx/2);
    const well = m.rows.filter(r => r.length >= 2 && !r.some(([a, b]) => a <= mid && b >= mid)).length;
    if (well < .12*m.length) fails.push(`well or notch only ${well} rows long`);
    return `well rows ${well}`;
  },
  // A manta: wide, tails trailing, no long straight edge along the keel.
  thyren(m, fails) {
    let straight = 0, run = 0;
    for (let d = 1; d < m.length; d++) {
      const a = m.rows[d-1].at(-1)?.[1], b = m.rows[d].at(-1)?.[1];
      run = a === b ? run+1 : 0;
      if (run+1 > straight) straight = run+1;
    }
    const tails = split(aft(m, .2));
    if (m.beam < .5*m.length) fails.push(`mantle only ${(m.beam/m.length).toFixed(2)} of length wide`);
    if (!tails) fails.push('no separate tails astern');
    if (straight > Math.max(6, .22*m.length)) fails.push(`straight edge ${straight} voxels`);
    return `tail rows ${tails}, straight ${straight}`;
  },
  // A star of shards: little of its bounding box filled, and crystal above and below the
  // widest layer.
  kaelos(m, fails) {
    let widest = m.z0;
    for (let z = m.z0; z <= m.z1; z++) if (m.layer[z] > m.layer[widest]) widest = z;
    const level = (widest-m.z0+.5)/m.height;
    if (m.fill > .55) fails.push(`plan fills ${(100*m.fill).toFixed(0)}% of its box: a slab, not a star`);
    if (level < .25 || level > .75) fails.push(`widest layer at ${(100*level).toFixed(0)}% of height: no shards ${level < .5 ? 'below' : 'above'}`);
    if (m.height < .15*m.length) fails.push(`height ${(m.height/m.length).toFixed(2)}: shards too flat`);
    return `fill ${(100*m.fill).toFixed(0)}%, widest layer at ${(100*level).toFixed(0)}%`;
  },
  // Bolted together: port does not mirror starboard, and the bow is an open maw.
  morvak(m, fails) {
    const maw = split(front(m, .15));
    if (m.mirror > .85) fails.push(`port mirrors starboard (${m.mirror.toFixed(2)})`);
    if (!maw) fails.push('no open maw at the bow');
    return `mirror ${m.mirror.toFixed(2)}, maw rows ${maw}`;
  },
  // A slim liner: narrow, a round prow (neither a point nor a wall), tall fins.
  dreyne(m, fails) {
    const at = m.width[Math.round(.05*m.length)]/m.beam;
    if (at < .2 || at > .6) fails.push(`prow ${(100*at).toFixed(0)}% of the beam a twentieth back: ${at < .2 ? 'pointed' : 'flat'}`);
    if (m.height < .18*m.length) fails.push(`height ${(m.height/m.length).toFixed(2)}: no tall fin`);
    return `prow ${(100*at).toFixed(0)}%`;
  },
  // An insect: head, thorax and abdomen, so the body pinches at least twice.
  ixara(m, fails) {
    const waists = necks(m.core, .6);
    if (waists < 2) fails.push(`${waists} waists`);
    return `waists ${waists}`;
  },
};

function redesigned(race, m, i) {
  const fails = [];
  const beamMax = race === 'dreyne' ? .40 : i >= 6 ? .70 : .90, heightMax = i >= 6 ? .30 : .40;
  // (Half a voxel of slack: a 20-voxel fighter cannot hit a ratio exactly.)
  if (m.beam > beamMax*m.length + .5) fails.push(`beam ${(m.beam/m.length).toFixed(2)} > ${beamMax}`);
  if (m.height > heightMax*m.length + .5) fails.push(`height ${(m.height/m.length).toFixed(2)} > ${heightMax}`);
  if (m.solid > BUDGET*SOLID[i]) fails.push(`${m.solid} solid voxels > ${BUDGET} x ${SOLID[i]}`);
  const cap = SURFACE_BUDGET[race] ?? BUDGET;
  if (m.surface > cap*SURFACE[i]) fails.push(`${m.surface} surface voxels > ${cap} x ${SURFACE[i]}`);
  if (!LOPSIDED.includes(race) && m.mirror < .9) fails.push(`not mirrored about the keel (${m.mirror.toFixed(2)})`);
  const sign = RULES[race](m, fails);
  return { fails, text: `beam ${(m.beam/m.length).toFixed(2)}  height ${(m.height/m.length).toFixed(2)}  ` +
    `voxels ${m.solid}/${m.surface} (x${(m.solid/SOLID[i]).toFixed(2)}/x${(m.surface/SURFACE[i]).toFixed(2)})  ${sign}` };
}

const argv = process.argv.slice(2);
const take = (flag, def) => { const k = argv.indexOf(flag); return k >= 0 ? argv.splice(k, 2)[1] : def; };
const MODELS = take('--models', 'public/models'), GLBS = take('--glbs', 'tools/models/out/ships');
const only = take('--classes', '').split(',').filter(Boolean);
const wip = argv.includes('--redesign');
if (wip) argv.splice(argv.indexOf('--redesign'), 1);
const plan = JSON.parse(readFileSync(new URL('./redesign.json', import.meta.url), 'utf8'));
let selected = argv;
if (!selected.length) selected = RACES.map(r => r.key);
let total = 0, mounts = 0, outlets = 0, failed = 0;
for (const name of selected) {
  const race = RACES.find(r => r.key === name);
  assert(race, `unknown race ${name}`);
  for (const [i, cls] of CLASSES.entries()) {
    if (only.length && !only.includes(cls.key)) continue;
    const id = name+'_'+cls.key;
    try {
      const glb = readFileSync(`${GLBS}/${id}.glb`);
      assert(glb.toString('ascii', 0, 4) === 'glTF' && glb.readUInt32LE(4) === 2 &&
        glb.readUInt32LE(8) === glb.length, 'invalid GLB');
      const model = JSON.parse(readFileSync(`${MODELS}/${id}.json`, 'utf8'));
      assert(model.id === id && model.kind === 'ship' && model.sy === lengths[i]+3, 'incorrect ship ID, kind or length');
      assert(model.palette.includes(race.color) && model.palette.every(c => Number.isInteger(c) && c >= 0 && c <= 0xffffff), 'incorrect palette');
      const grid = decode(model);
      assert(grid.includes(model.palette.indexOf(race.color)+1), 'race paint unused');
      // (A redesigned ship's shape faults are reported with whatever else is wrong with it, so a
      // hull over budget still learns that an exhaust is hidden or a pod is floating.)
      const faults = [];
      if (plan.published.includes(name) || (wip && plan[name]?.includes(cls.key))) {
        const shape = redesigned(name, measure(model, grid), i);
        console.log(`${id.padEnd(22)} ${shape.text}`);
        faults.push(...shape.fails);
      } else {
        const shape = proportions(model, grid, i);
        console.log(`${id.padEnd(22)} beam ${shape.beam.toFixed(2)}  height ${shape.height.toFixed(2)}  ` +
          `tip ${shape.tip.toFixed(2)}  dart ${shape.dart.toFixed(2)}`);
        assert(!shape.fails.length, shape.fails.join(', '));
      }
      const layout = LAYOUTS[i] ?? [];
      const step = (run) => { try { run(); } catch (err) { faults.push(err.message); } };
      step(() => checkOutlets(model, grid, lengths[i]));
      step(() => {
        const inward = checkMounts(model, grid, layout);
        if (inward) console.warn(`${id}: ${inward} mounts moved inward onto the deck`);
      });
      step(() => {
        const sizes = componentSizes(grid, model.sx, model.sy);
        assert(sizes.length > 0, 'empty model');
        if (sizes.length > 1) {
          const detail = `disconnected solids (voxel counts): ${sizes.join(', ')}`;
          assert(sizes[1] < 4, detail);
          console.warn(`${id}: ${detail}`);
        }
      });
      assert(!faults.length, faults.join('; '));
      total++; mounts += layout.length; outlets += model.engines.length;
    } catch (err) { console.error(`${id}: ${err.message}`); failed++; }
  }
}
console.log(`${total} ships checked, ${mounts} supported mounts, ${outlets} visible exhaust outlets, ${failed} failed`);
if (failed) process.exitCode = 1;
