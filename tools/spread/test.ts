/**
 * The spread (docs/spread.md), headless: every sector's layout is SPREAD times as large as it was first
 * written (sector.ts SECTORS, read here from the source text at its first scale). Positions scale; nothing
 * lies outside the bounds; no base, planet or gate overlaps another or sits in a rock field's core where it
 * did not before; fields keep their density; a warp across a sector costs the fuel it did; a save from
 * before the spread loads with the pilot beside the same station (and a session's guest, and a guest's
 * kept pilot); the barrier stands at the new edge. Prints how long crossing a sector under thrust takes.
 *
 *   npx rolldown tools/spread/test.ts --file .gallery/spread.mjs --platform node && node .gallery/spread.mjs
 */
import { readdirSync, readFileSync } from 'node:fs';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { World } from '../../src/game/world';
import { CLASSES, C_DESTROYER, C_FIGHTER, C_FREIGHTER, topSpeed } from '../../src/game/races';
import { BASE_SECTOR, NEB_RES, NEB_W, SECTOR, SECTORS, SPREAD, Sector, layoutScale } from '../../src/world/sector';
import { SURFACE_BASE } from '../../src/world/surface';
import { SAVE_VERSION, readSave, readable, spreadPilot, writeSave, type SaveData, type SessionSave } from '../../src/game/save';
import { cleanStored } from '../../src/game/keep';
import { PROTOCOL } from '../../src/net/protocol';

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
const store = new Map<string, string>();
(globalThis as unknown as { localStorage: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); },
  key: (i: number) => [...store.keys()][i] ?? null, get length() { return store.size; },
};
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));

let failures = 0;
const check = (ok: boolean, msg: string): void => { if (!ok) { failures++; console.error(`FAIL: ${msg}`); } else console.log(`  ok  ${msg}`); };

const fb = new FrameBuffer();
fb.resize(320, 180);
const models = buildModels();
const stacks = new StackRenderer(fb, new Camera());
const S = SPREAD;

// ---- the first-scale layout, from the source --------------------------------------------------------

interface Orig { planets: Map<string, [number, number]>; stations: Map<string, [number, number]>; gate: [number, number]; regions: number[][]; fields: number[][] }
const src = readFileSync('src/world/sector.ts', 'utf8');
const body = src.slice(src.indexOf('export const SECTORS'), src.indexOf('export const STATION_MODEL'));
const orig: Orig[] = body.split(/\n {4}id: /).slice(1).map((blk) => {
  // (Each part runs from its key to the next one's.)
  const part = (from: string, to: string): string => blk.slice(blk.indexOf(`${from}:`), blk.indexOf(`${to}:`, blk.indexOf(`${from}:`)));
  const named = (seg: string): Map<string, [number, number]> =>
    new Map([...seg.matchAll(/name: (['"])(.*?)\1,[^}]*?\bx: (\d+), y: (\d+)/g)].map((m) => [m[2], [+m[3], +m[4]]]));
  const list = (seg: string, re: RegExp): number[][] => [...seg.matchAll(re)].map((m) => m.slice(1).map(Number));
  const g = /gate: \{ x: (\d+), y: (\d+)/.exec(blk)!;
  return {
    planets: named(part('planets', 'stations')), stations: named(part('stations', 'regions')), gate: [+g[1], +g[2]],
    regions: list(part('regions', 'fields'), /\{ x: (\d+), y: (\d+), r: (\d+), pal/g),
    fields: list(part('fields', 'gate'), /\{ x: (\d+), y: (\d+), r: (\d+), count: (\d+)/g),
  };
});

console.log(`SPREAD ${S}: a sector is ${SECTOR} wide (was ${BASE_SECTOR}); PROTOCOL ${PROTOCOL}, SAVE_VERSION ${SAVE_VERSION}`);
check(orig.length === SECTORS.length && orig.every((o) => o.planets.size && o.stations.size), `the first-scale layout of all ${SECTORS.length} sectors read from the source`);
check(SECTOR === Math.round(BASE_SECTOR * S), 'the sector is SPREAD times as wide');
check(Math.abs(NEB_W * NEB_RES - SECTOR) < NEB_RES && NEB_W === 2048, `the nebula texture spans the sector at ${NEB_RES} units a texel (${NEB_W}^2, as before)`);
check(layoutScale(0) === S && layoutScale(SURFACE_BASE) === 1, 'a real sector is spread, a planet\'s surface is not');

// ---- positions scale ----------------------------------------------------------------------------------

console.log('Positions:');
{
  let bad = 0, moved = 0, n = 0;
  const near = (a: number, b: number, tol = 1): boolean => Math.abs(a - b) <= tol;
  SECTORS.forEach((def, i) => {
    const o = orig[i];
    if (!near(def.gate.x, o.gate[0] * S) || !near(def.gate.y, o.gate[1] * S)) { bad++; console.error(`  ${def.name} gate`); }
    for (const pl of def.planets) {
      const p = o.planets.get(pl.name);
      n++;
      if (!p || !near(pl.x, p[0] * S) || !near(pl.y, p[1] * S)) { bad++; console.error(`  ${pl.name}`); }
    }
    for (const st of def.stations) {
      const p = o.stations.get(st.name);
      n++;
      if (!p) { bad++; continue; }
      // (A base that stands off a planet is pushed out from it, as it always was: within a planet's reach of its spread place.)
      const off = Math.hypot(st.x - p[0] * S, st.y - p[1] * S);
      if (off > 1) { moved++; if (off > 1500) { bad++; console.error(`  ${st.name} is ${Math.round(off)} from its spread place`); } }
    }
    def.regions.forEach((r, k) => { const q = o.regions[k]; if (!q || !near(r.x, q[0] * S) || !near(r.y, q[1] * S) || !near(r.r, q[2] * S)) { bad++; console.error(`  ${def.name} nebula ${k}`); } });
    def.fields.forEach((f, k) => {
      const q = o.fields[k];
      if (!q || !near(f.x, q[0] * S) || !near(f.y, q[1] * S) || !near(f.r, q[2] * S) || !near(f.count, q[3] * S * S)) { bad++; console.error(`  ${def.name} field ${k}`); }
    });
  });
  check(bad === 0, `every gate, planet, base, nebula and field is at SPREAD x its first place (${n} bodies; ${moved} bases stood off a planet as before)`);
}

// ---- bounds, overlaps, field cores --------------------------------------------------------------------

console.log('Bounds and overlaps:');
{
  const REACH = 640, GATE = 420;
  let out = 0, overlap = 0, cored = 0, rocksOut = 0, fieldDensity = 0;
  const inside = (x: number, y: number, r = 0): boolean => x - r >= 0 && y - r >= 0 && x + r <= SECTOR && y + r <= SECTOR;
  SECTORS.forEach((def, i) => {
    const o = orig[i];
    type Body = { name: string; x: number; y: number; r: number; x0: number; y0: number };
    const bodies: Body[] = [
      ...def.planets.map((p) => ({ name: p.name, x: p.x, y: p.y, r: p.r, x0: o.planets.get(p.name)![0], y0: o.planets.get(p.name)![1] })),
      ...def.stations.map((s) => ({ name: s.name, x: s.x, y: s.y, r: REACH, x0: o.stations.get(s.name)![0], y0: o.stations.get(s.name)![1] })),
      { name: 'GATE', x: def.gate.x, y: def.gate.y, r: GATE, x0: o.gate[0], y0: o.gate[1] },
    ];
    for (const b of bodies) if (!inside(b.x, b.y, b.r)) { out++; console.error(`  ${def.name}: ${b.name} past the edge`); }
    for (const f of def.fields) if (!inside(f.x, f.y)) { out++; console.error(`  ${def.name}: a field's middle past the edge`); }
    // Planets hang far below the plane: what matters is that a base or the gate does not stand over one (the stand-off rule), nor two bodies share a place.
    for (let a = 0; a < bodies.length; a++)
      for (let b = a + 1; b < bodies.length; b++) {
        const A = bodies[a], B = bodies[b], d = Math.hypot(A.x - B.x, A.y - B.y);
        const planetA = a < def.planets.length, planetB = b < def.planets.length;
        const min = planetA && planetB ? A.r + B.r : planetA ? B.r + A.r * 0.4 - 1 : planetB ? A.r + B.r * 0.4 - 1 : A.r + B.r;
        if (d < min) { overlap++; console.error(`  ${def.name}: ${A.name} and ${B.name} ${Math.round(d)} apart (need ${Math.round(min)})`); }
      }
    // In a field's core (its inner half) now, and not before?
    def.fields.forEach((f, k) => {
      const q = o.fields[k];
      for (const b of bodies) {
        const now = Math.hypot(b.x - f.x, b.y - f.y) < f.r * 0.5, then = Math.hypot(b.x0 - q[0], b.y0 - q[1]) < q[2] * 0.5;
        if (now && !then) { cored++; console.error(`  ${def.name}: ${b.name} now in a field's core`); }
      }
    });
    // Built: the rocks, inside the bounds, and the fields as dense as they were (rocks per area within the field).
    const sec = new Sector(def);
    for (const r of sec.rocks) if (!inside(r.x, r.y)) rocksOut++;
    def.fields.forEach((f, k) => {
      const q = o.fields[k];
      const inF = sec.rocks.filter((r) => Math.hypot(r.x - f.x, r.y - f.y) < f.r).length;
      const dens = inF / (Math.PI * f.r * f.r), was = q[3] / (Math.PI * q[2] * q[2]);
      console.log(`      ${def.name} field ${k}: ${inF} rocks over r ${f.r} (asked ${f.count}); ${(dens * 1e6).toFixed(1)} per million sq units, ${(was * 1e6).toFixed(1)} asked before`);
      if (dens < was * 0.6) fieldDensity++;
    });
  });
  check(out === 0, 'every planet, base, gate and field lies inside the bounds');
  check(rocksOut === 0, 'every rock lies inside the bounds');
  check(overlap === 0, 'no base, planet or gate overlaps another (bases stand off the planets)');
  check(cored === 0, 'nothing sits in a rock field\'s core that did not before');
  check(fieldDensity === 0, 'the rock fields are about as dense as they were');
}

// ---- warp fuel ------------------------------------------------------------------------------------------

console.log('Fuel:');
{
  const w = new World(models, stacks);
  w.loadSector(0, true);
  const p = w.host.ship;
  p.x = SECTOR * 0.05; p.y = SECTOR * 0.05;
  const far = { x: SECTOR * 0.95, y: SECTOR * 0.95 };
  const was = Math.max(1, Math.ceil(Math.hypot(far.x - p.x, far.y - p.y) / S / 3200));
  check(w.warpFuel(w.host, far) === was, `a warp across the sector corner to corner burns ${w.warpFuel(w.host, far)} fuel, as it did (${was})`);
  // Every base from the gate, against the first-scale layout.
  let same = 0, n = 0;
  for (const st of w.stations) {
    const o = orig[0].stations.get(st.def.name);
    if (!o) continue;
    n++;
    p.x = w.gate.x; p.y = w.gate.y;
    const before = Math.max(1, Math.ceil(Math.hypot(o[0] - orig[0].gate[0], o[1] - orig[0].gate[1]) / 3200));
    if (w.warpFuel(w.host, st) === before) same++;
  }
  check(same === n, `from the gate to each of Origin Reach's ${n} bases a jump burns what it did`);
}

// ---- old saves -----------------------------------------------------------------------------------------

console.log('Saves:');
{
  check(readable(1) && readable(SAVE_VERSION) && !readable(SAVE_VERSION + 1), `saves of version 1 to ${SAVE_VERSION} are read`);
  const w = new World(models, stacks);
  w.loadSector(0, true);
  const kestrel = w.stations.find((s) => s.def.name === 'KESTREL HAVEN')!;
  const k0 = orig[0].stations.get('KESTREL HAVEN')!;
  // A save written before the spread: flying 500 units off Kestrel Haven's dock, with a hunt out in the dark.
  const off = kestrel.dockRange + 500;
  const fresh = w.saveState();
  const { layout: _l, ...plain } = fresh;
  const old: SaveData = {
    ...plain, v: 1, sector: 0, dockedAt: -1, x: k0[0] + off, y: k0[1], heading: 1,
    missions: [{ kind: 'hunt', title: 'HUNT: TEST', sector: 0, giver: kestrel.index, target: -1, good: 0, qty: 0, count: 0, progress: 0, reward: 900, standing: 7, done: false, failed: false, side: true, race: 0, x: 3000, y: 3000, name: 'TEST', hull: [0, 4] }],
  };
  writeSave('1', old);
  const read = readSave('1');
  check(read !== null && read.v === 1, 'an old (version 1) save is still read');
  const w2 = new World(models, stacks);
  w2.loadState(read!);
  const p = w2.host.ship, st = w2.stations.find((s) => s.def.name === 'KESTREL HAVEN')!;
  const d = Math.hypot(p.x - st.x, p.y - st.y);
  check(Math.abs(d - off) < 2, `loaded, the pilot is beside Kestrel Haven again: ${Math.round(d)} off it (saved ${Math.round(off)} off it)`);
  const m = w2.host.missions[0];
  check(!!m && m.x === 3000 * S && m.y === 3000 * S, `the hunt's spot is spread with the sector (${m?.x}, ${m?.y})`);
  check(w2.saveState().layout === S && w2.saveState().v === SAVE_VERSION, 'saved again, it carries this layout and version');
  const again = new World(models, stacks);
  again.loadState(w2.saveState());
  check(Math.hypot(again.host.ship.x - p.x, again.host.ship.y - p.y) < 1, 'a new save loads where it was written (not spread twice)');
  // Out in the open (far from anything): the spot is spread.
  const open = spreadPilot({ ...old, x: 10500, y: 9500 }, 0);
  check(open.x === 10500 * S && open.y === 9500 * S, 'a pilot saved in open space comes back at the spread spot');
  // On a planet's surface nothing moves.
  const surf = spreadPilot({ ...old, sector: SURFACE_BASE, x: 4000, y: 5000 }, SURFACE_BASE);
  check(surf.x === 4000 && surf.y === 5000, 'a pilot saved on a planet\'s surface is where they were');
  // A session's guest, benched beside the same base, rejoins there.
  const session: SessionSave = { ...old, session: true, hostName: 'HOST', pilots: [{ ...plain, layout: undefined, name: 'GUEST', sector: 0, dockedAt: -1, x: k0[0] - off, y: k0[1], heading: 0, missions: [], at: Date.now() }] };
  const hw = new World(models, stacks, { multiplayer: true });
  hw.loadSession(session);
  const g = hw.rejoin('GUEST');
  const hs = hw.stations.find((s) => s.def.name === 'KESTREL HAVEN')!;
  check(!!g && Math.abs(Math.hypot(g.ship.x - hs.x, g.ship.y - hs.y) - off) < 2, `a session's guest saved beside Kestrel Haven rejoins beside it (${g ? Math.round(Math.hypot(g.ship.x - hs.x, g.ship.y - hs.y)) : '-'} off)`);
  // A guest's own kept pilot from before the spread: its jobs' spots are spread when the host takes it.
  const kept = cleanStored({ at: Date.now() - 1000, pilot: { ...plain, missions: old.missions } });
  check(!!kept && kept.pilot.layout === undefined, 'a kept pilot from before the spread has no layout');
  const kw = new World(models, stacks, { multiplayer: true });
  kw.loadSector(0, true);
  kw.welcome('OLDGUEST', kept!.pilot, kept!.at);
  const q = kw.rejoin('OLDGUEST');
  check(!!q && q.missions[0]?.x === 3000 * S, 'a guest\'s kept pilot from before the spread joins with its jobs spread');
  const keptNew = cleanStored({ at: Date.now(), pilot: kw.pilotState(q!) });
  check(keptNew?.pilot.layout === S, 'a kept pilot written now keeps its layout');
}

// ---- the barrier ----------------------------------------------------------------------------------------

console.log('Barrier:');
{
  const w = new World(models, stacks);
  w.loadSector(1, true);
  const p = w.host.ship;
  const fly = (x: number, vx: number, secs: number): number => {
    p.x = x; p.y = SECTOR / 2; p.vx = vx; p.vy = 0; p.heading = Math.PI / 2;
    for (let t = 0; t < secs; t += 1 / 60) w.update(1 / 60);
    return p.x;
  };
  check(w.span === SECTOR, `the flight box is the spread sector (${w.span})`);
  const oldEdge = fly(BASE_SECTOR - 40, 120, 1.5);
  check(oldEdge > BASE_SECTOR + 20 && !w.host.edgeTouching, `the old edge (${BASE_SECTOR}) is open space now: flown through to ${Math.round(oldEdge)}`);
  const newEdge = fly(SECTOR - 30, 200, 2);
  check(newEdge <= SECTOR - 19, `the barrier turns the ship back at the new edge (${Math.round(newEdge)} of ${SECTOR})`);
}

// ---- timings (reported) ---------------------------------------------------------------------------------

console.log('Crossing a sector under thrust (edge to edge, no boost, stock engines):');
for (const cls of [C_FIGHTER, C_FREIGHTER, C_DESTROYER]) {
  const v = topSpeed(CLASSES[cls]);
  console.log(`      ${CLASSES[cls].name.padEnd(10)} ${Math.round(v)} u/s: ${Math.round(BASE_SECTOR / v)} s before, ${Math.round(SECTOR / v)} s now; gate to the farthest base in Origin Reach ${Math.round(farthest() / S / v)} s -> ${Math.round(farthest() / v)} s`);
}
function farthest(): number {
  const d = SECTORS[0];
  return Math.max(...d.stations.map((s) => Math.hypot(s.x - d.gate.x, s.y - d.gate.y)));
}
{
  const t0 = performance.now();
  for (const def of SECTORS) new Sector(def);
  console.log(`      building all ${SECTORS.length} sectors (nebulae, rocks) takes ${Math.round(performance.now() - t0)} ms; rocks: ${SECTORS.map((d) => new Sector(d).rocks.length).join(', ')}`);
}

console.log(failures ? `\n${failures} FAILED` : '\nspread: all OK');
process.exit(failures ? 1 : 0);
