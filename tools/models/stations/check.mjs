// From the project root: node tools/models/stations/check.mjs [--models <dir>] [--fleet]
// Audits the eight station voxel models (public/models/station_<type>.json by default):
//   size     bounding radius and horizontal reach within 10% of the stations they replace
//            (the original game's voxelized GLBs, and the code-built refinery, mining platform
//            and den in src/game/models.ts), in world units at the scale world.ts draws them;
//   deck     a landing deck (deck and marking colours, one height) of a good size, and the docking
//            autopilot's pad (world.ts findPad, copied below) for a fighter, a freighter and a frigate,
//            from eight bearings, always on it;
//   berths   a capital ship's berth (findBerth) from sixteen bearings reaches the hull;
//   points   the docking points in the parts sidecar (kit.pad / kit.berth): pads level on the deck with
//            nothing standing by them, berth collars on the station with a cruiser clear alongside,
//            every glide in from its gate clear, and no two hulls overlapping (checkPoints);
//   specks   texels with at most one solid neighbour (detail that breaks up into dots);
//   shapes   top-down and side silhouettes: no two types overlap more than 72% (IoU).
import { existsSync, readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const DIR = args.includes('--models') ? args[args.indexOf('--models') + 1] : 'public/models';
const TYPES = ['trading', 'military', 'research', 'shipyard', 'refinery', 'sensor', 'mining', 'den'];
/** world.ts: STATION_SCALE and the den, built at twice the detail. */
const SCALE = 2.25, DETAIL = { den: 2 };
/** What they replace, in texels at 4.5 world units: [3D radius, horizontal reach, height]. Drawn at
 *  half that scale since 2026-11-21 (STATION_SCALE 4.5 -> 2.25: they were far too big), so in the
 *  world they are half the size of what they replace; in texels the same. */
const WAS = {
  trading: [126, 125, 73], military: [140, 132, 199], research: [135, 112, 156], shipyard: [132, 131, 21],
  sensor: [150, 150, 278], refinery: [91, 82, 77], mining: [86, 80, 65], den: [19, 18, 26],
};
const DECK = new Set(['3a4152', 'ffd23c', '262b38', '22232b', 'f3c34a']);

function load(type) {
  return loadModel(`station_${type}`);
}

function loadModel(id) {
  const m = JSON.parse(readFileSync(`${DIR}/${id}.json`, 'utf8'));
  const grid = new Uint8Array(m.sx * m.sy * m.sz);
  const runs = Buffer.from(m.rle, 'base64');
  let p = 0;
  for (let i = 0; i < runs.length; i += 2) { grid.fill(runs[i + 1], p, p + runs[i]); p += runs[i]; }
  return { ...m, grid, at: (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= m.sx || y >= m.sy || z >= m.sz ? 0 : grid[(z * m.sy + y) * m.sx + x]) };
}

/** Height map in model texels about the pivot, as world.ts topMap (top colour kept too). */
function topMap(m) {
  const w = m.sx, h = m.sy, top = new Float32Array(w * h).fill(-Infinity), col = new Int32Array(w * h).fill(-1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    for (let z = m.sz - 1; z >= 0; z--) { const c = m.at(x, y, z); if (c) { top[y * w + x] = z + 0.5 - m.sz / 2; col[y * w + x] = m.palette[c - 1]; break; } }
  const x0 = Math.round(0.5 - m.sx / 2), y0 = Math.round(0.5 - m.sy / 2);
  return { x0, y0, w, h, top, col };
}

function findPad(T, reach, lx, ly) {
  const at = (x, y) => { const ix = Math.round(x) - T.x0, iy = Math.round(y) - T.y0; return ix < 0 || iy < 0 || ix >= T.w || iy >= T.h ? -Infinity : T.top[iy * T.w + ix]; };
  const l = Math.hypot(lx, ly) || 1, R = Math.max(T.w, T.h) / 2;
  let best = null, bestScore = -Infinity;
  for (let y = T.y0 + reach; y <= T.y0 + T.h - 1 - reach; y += 2)
    for (let x = T.x0 + reach; x <= T.x0 + T.w - 1 - reach; x += 2) {
      const zc = at(x, y);
      if (zc === -Infinity) continue;
      let hi = zc, lo = zc, gaps = 0;
      for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) {
        const q = at(x + ox * reach, y + oy * reach);
        if (q === -Infinity) { gaps++; continue; }
        if (q > hi) hi = q;
        if (q < lo) lo = q;
      }
      if (gaps > 3) continue;
      const score = hi - (hi - lo) * 1.4 - gaps * 4 + ((x * lx + y * ly) / (l * R)) * 5;
      if (score > bestScore) { bestScore = score; best = [x, y, hi]; }
    }
  return best;
}

function findBerth(T, lx, ly) {
  const l = Math.hypot(lx, ly) || 1;
  let r = Math.max(T.w, T.h) / 2 + 2;
  for (; r > 4; r -= 1) {
    const ix = Math.round((lx / l) * r) - T.x0, iy = Math.round((ly / l) * r) - T.y0;
    if (ix >= 0 && iy >= 0 && ix < T.w && iy < T.h && T.top[iy * T.w + ix] !== -Infinity) break;
  }
  return r;
}

/** A silhouette (top: x-y, side: x-z, also y-z) resampled to N x N over the model's largest extent. */
function silhouettes(m, N = 40) {
  const L = Math.max(m.sx, m.sy, m.sz), out = { top: new Uint8Array(N * N), side: new Uint8Array(N * N) };
  for (let z = 0; z < m.sz; z++) for (let y = 0; y < m.sy; y++) for (let x = 0; x < m.sx; x++) {
    if (!m.at(x, y, z)) continue;
    const u = (v, s) => Math.min(N - 1, Math.floor(((v - s / 2) / L + 0.5) * N));
    out.top[u(y, m.sy) * N + u(x, m.sx)] = 1;
    // Side: along the longer horizontal axis, so long shapes compare long side to long side.
    const a = m.sy >= m.sx ? u(y, m.sy) : u(x, m.sx);
    out.side[(N - 1 - u(z, m.sz)) * N + a] = 1;
  }
  return out;
}
const iou = (a, b) => { let i = 0, u = 0; for (let k = 0; k < a.length; k++) { i += a[k] & b[k]; u += a[k] | b[k]; } return i / Math.max(1, u); };

/**
 * Docking points (the sidecar's `points`, see world.ts dockPoints): every one must be reachable and
 * clear for the biggest hull it takes. A pad (light hulls no wider than PAD_BEAM) sits on the deck, level,
 * with nothing standing up around it; a berth (capital hulls, a cruiser here, and the wider light ones) has the hull alongside
 * the collar, clear of the station. Each one's glide in from its gate (back along the approach, up at
 * the flight plane) must pass over or beside everything, and no two points' hulls may overlap.
 * Yaws are clockwise from above, as world.ts turns models: the direction (cos yaw, -sin yaw).
 */
const PAD_LEN = 90, CAP_LEN = 250;
/** The hull tried at each point, as fractions of its length: [half beam, half height]. Every race's
 *  own published hulls that a point takes (see hullsFor), one race at a time, so a wider fleet is caught here
 *  (ships/REDESIGN.md, phase 4). Only with --fleet: the default is the one box (beam .4 on a pad, .32
 *  at a berth, height .14) the stations were laid out for. */
const RACES = ['helios', 'nadir', 'vex', 'ossar', 'thyren', 'kaelos', 'morvak', 'dreyne', 'ixara'];
let RACE = '';
const hullBox = (cls, hb0) => {
  const f = `public/models/${RACE}_${cls}.json`;
  if (!existsSync(f)) return [hb0, 0.07];
  const s = JSON.parse(readFileSync(f, 'utf8'));
  return [s.sx / s.sy / 2, s.sz / s.sy / 2];
};
const SLEEK = !args.includes('--fleet');
/** world.ts PAD_BEAM: a light hull wider than this (a crescent, a sickle, a fork) takes a berth, as a
 *  capital hull does. */
const PAD_BEAM = 36;
/** The light hulls a pad or berth may take, at their own lengths (races.ts CLASSES). */
const LIGHT = { transport: 32, freighter: 56, frigate: 90 };
/** The hulls tried at a point: [length, half beam, half height (fractions of the length), what]. With
 *  --fleet, the race's own: at a berth its cruiser and every light hull of its too wide for a pad (as
 *  world.ts Ship.takesBerth decides), on a pad every one that fits it. */
const hullsFor = (type, cap) => {
  const len = cap ? CAP_LEN_OF[type] ?? CAP_LEN : PAD_LEN_OF[type] ?? PAD_LEN;
  if (SLEEK) return [[len, cap ? 0.16 : 0.2, 0.07, cap ? 'cruiser' : 'hull']];
  const big = type === 'den' ? (cap ? 'destroyer' : 'transport') : cap ? 'cruiser' : null;
  const out = big ? [[len, ...hullBox(big, cap ? 0.16 : 0.2), big]] : [];
  // (The den's one pad is sized for a transport and tried with one, as before.)
  if (cap || type !== 'den') for (const [cls, l] of Object.entries(LIGHT)) {
    const [kb, kh] = hullBox(cls, 0.2);
    if ((kb * 2 * l > PAD_BEAM) === cap) out.push([l, kb, kh, cls]);
  }
  // The largest first: it sets how far apart the pads must be.
  return out.sort((a, b) => (cap ? 0 : b[0] - a[0]));
};
/** The den is a small rock: its pad is tried with a transport-sized hull (a frigate overhangs it). */
const PAD_LEN_OF = { den: 40 };
/** And its berth with a destroyer's (a cruiser is twice the den across). */
const CAP_LEN_OF = { den: 150 };
function checkPoints(type, m, T, spec, scale, zTop, partVox, deckZ, onDeck) {
  const pts = spec.points ?? [];
  if (!pts.some((p) => !p.cap)) fail(type, 'no pad');
  if (pts.filter((p) => p.cap).length < 1) fail(type, 'no capital berth');
  const solid = (x, y, z) => {
    const ix = Math.round(x) - T.x0, iy = Math.round(y) - T.y0, iz = Math.round(z - 0.5 + m.sz / 2);
    return !!m.at(ix, iy, iz) || partVox.has(`${Math.round(x)},${Math.round(y)},${Math.round(z)}`);
  };
  // A hull as a box: centre, facing, half length, half beam, half height (texels).
  let hitAt = null;
  const boxHits = (cx, cy, cz, yaw, hl, hb, hh) => {
    const fx = Math.cos(yaw), fy = -Math.sin(yaw), sx = -fy, sy = fx;
    let n = 0;
    for (let a = -hl; a <= hl; a += 1) for (let b = -hb; b <= hb; b += 1) for (let c = -hh; c <= hh; c += 1)
      if (solid(cx + fx * a + sx * b, cy + fy * a + sy * b, cz + c)) { n++; hitAt = [cx + fx * a + sx * b, cy + fy * a + sy * b, cz + c].map(Math.round); }
    return n;
  };
  const flight = zTop + 0.5 + 14 / scale; // the flight plane in model texels (world.ts Station: inst.z)
  const hulls = [];
  for (const p of pts) for (const [hullLen, kb, kh, what] of hullsFor(type, p.cap)) {
    const len = hullLen / scale, hl = len * 0.42, hb = len * kb, hh = len * kh;
    // (What is the point's own, not the hull's, is checked once: with the first, the largest, hull.)
    const first = !hulls.some((h) => h.p === p);
    const [px, py, pz] = p.at;
    p.app ??= Math.atan2(p.at[1], -p.at[0]);
    const ax = Math.cos(p.app), ay = -Math.sin(p.app);
    let cx = px, cy = py, cz = pz + hh + 0.5;
    if (p.cap) {
      // The hull lies alongside the collar, on the side away from the station.
      const fx = Math.cos(p.yaw), fy = -Math.sin(p.yaw);
      let ox = -fy, oy = fx;
      if (ox * px + oy * py < 0) { ox = -ox; oy = -oy; }
      cx = px + ox * (hb + 1); cy = py + oy * (hb + 1); cz = pz;
      const hit = boxHits(cx, cy, cz, p.yaw, hl, hb, hh);
      if (hit) fail(type, `berth ${p.name}: a ${what} alongside hits ${hit} texels (${hitAt})`);
      // The collar is on the station: something solid within a few texels of it (else she floats free).
      let near = Infinity;
      for (let z = -5; z <= 5; z++) for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++)
        if (solid(px + x, py + y, pz + z)) near = Math.min(near, Math.hypot(x, y, z));
      if (first && near > 4) fail(type, `berth ${p.name}: the collar is ${near === Infinity ? 'over 5' : near.toFixed(1)} texels from the station`);
    } else {
      // On the deck, level under the frigate's middle, nothing standing up within its length.
      if (first && (Math.abs(pz - deckZ) > 1.2 || !onDeck(Math.round(px), Math.round(py)))) fail(type, `pad ${p.name} at ${p.at} is not on the deck (${deckZ})`);
      const r = Math.max(2, Math.round(hl * 0.7));
      let lo = 0, n = 0, up = 0;
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
        if (x * x + y * y > r * r) continue;
        const t = T.top[(Math.round(py) + y - T.y0) * T.w + (Math.round(px) + x - T.x0)] ?? -Infinity;
        n++;
        if (t > pz + 1.5) up = Math.max(up, t - pz);
        if (t >= pz - 1.5) lo++;
      }
      if (first && up) fail(type, `pad ${p.name}: something stands ${up.toFixed(0)} texels up beside it`);
      if (first && lo < n * 0.7) fail(type, `pad ${p.name}: only ${Math.round((lo / n) * 100)}% of the deck under it is level`);
      if (boxHits(cx, cy, cz + 0.5, p.yaw, hl, hb, hh - 0.5)) fail(type, `pad ${p.name}: a ${hullLen}-long ${what} on it hits the station`);
    }
    // The glide in: from the gate (back along the approach, up at the flight plane) to the point.
    const run = len * 0.5 + 60 / scale + (p.cap ? len * 0.5 : 0);
    for (let s = 0.08; s <= 1; s += 0.04) {
      // (Straight down the line from the gate, as world.ts flyDock flies it.)
      const gx = cx - ax * run * s, gy = cy - ay * run * s, gz = cz + (flight - cz) * s;
      if (boxHits(gx, gy, gz, p.app, hl * 0.8, hb * 0.8, hh * 0.6)) { fail(type, `${p.name}: the ${what}'s glide in hits the station ${Math.round(run * s)} texels out (at ${hitAt})`); break; }
    }
    if (first) hulls.push({ p, cx, cy, r: p.cap ? hb : hl });
  }
  for (let i = 0; i < hulls.length; i++) for (let j = i + 1; j < hulls.length; j++) {
    const a = hulls[i], b = hulls[j];
    if (a.p.cap !== b.p.cap) continue;
    // Pads: the hulls on each must not touch; berths: collars far enough apart for two cruisers.
    const need = a.p.cap ? ((CAP_LEN_OF[type] ?? CAP_LEN) * 0.84) / scale : a.r + b.r;
    if (Math.hypot(a.p.at[0] - b.p.at[0], a.p.at[1] - b.p.at[1]) < need) fail(type, `${a.p.name} and ${b.p.name} too close`);
  }
  const pads = pts.filter((p) => !p.cap).map((p) => `${p.name}`);
  if (!RACE || RACE === RACES[0]) console.log(`          points: ${pads.length} pads: ${pads.join(', ')}; ${pts.filter((p) => p.cap).length} berths`);
}

let failed = 0;
const fail = (type, msg) => { failed++; console.log(`  FAIL ${type}${RACE && msg.match(/long|alongside|glide/) ? ` (${RACE})` : ""}: ${msg}`); };
const sil = {};
for (const type of TYPES) {
  const m = load(type);
  const k = 1 / (DETAIL[type] ?? 1); // texels -> texels at 4.5 world units
  let r2 = 0, h2 = 0, n = 0, specks = 0, zTop = -Infinity, zBot = Infinity;
  for (let z = 0; z < m.sz; z++) for (let y = 0; y < m.sy; y++) for (let x = 0; x < m.sx; x++) {
    if (!m.at(x, y, z)) continue;
    n++;
    const vx = x + 0.5 - m.sx / 2, vy = y + 0.5 - m.sy / 2, vz = z + 0.5 - m.sz / 2;
    r2 = Math.max(r2, vx * vx + vy * vy + vz * vz); h2 = Math.max(h2, vx * vx + vy * vy);
    zTop = Math.max(zTop, vz); zBot = Math.min(zBot, vz);
    const nb = !!m.at(x - 1, y, z) + !!m.at(x + 1, y, z) + !!m.at(x, y - 1, z) + !!m.at(x, y + 1, z) + !!m.at(x, y, z - 1) + !!m.at(x, y, z + 1);
    if (nb <= 1) specks++;
  }
  // Its moving parts (stationParts.ts), at rest, count toward its size.
  const pf = `${DIR}/station_${type}.parts.json`;
  const spec = existsSync(pf) ? JSON.parse(readFileSync(pf, 'utf8')) : { parts: [], fx: [] };
  // Where the parts sit at rest (texel keys), so docking points keep clear of them too.
  const partVox = new Set();
  for (const p of spec.parts) {
    if (!existsSync(`${DIR}/${p.model}.json`)) { fail(type, `part ${p.model} missing`); continue; }
    const q = loadModel(p.model);
    // world.ts / stack.ts rotation: yaw (clockwise from above) after a tilt about the part's X.
    const ch = Math.cos(p.yaw), sh = Math.sin(p.yaw), ca = Math.cos(p.motion.tilt ?? 0), sa = Math.sin(p.motion.tilt ?? 0);
    for (let z = 0; z < q.sz; z++) for (let y = 0; y < q.sy; y++) for (let x = 0; x < q.sx; x++) {
      if (!q.at(x, y, z)) continue;
      const lx = x + 0.5 - q.sx / 2 - p.pivot[0], ly0 = y + 0.5 - q.sy / 2 - p.pivot[1], lz0 = z + 0.5 - q.sz / 2 - p.pivot[2];
      const ly = ly0 * ca - lz0 * sa, lz = ly0 * sa + lz0 * ca;
      const vx = p.at[0] + lx * ch + ly * sh, vy = p.at[1] - lx * sh + ly * ch, vz = p.at[2] + lz;
      partVox.add(`${Math.round(vx)},${Math.round(vy)},${Math.round(vz)}`);
      r2 = Math.max(r2, vx * vx + vy * vy + vz * vz); h2 = Math.max(h2, vx * vx + vy * vy);
    }
  }
  // No flat bottom: what hangs lowest must be a point (a spire, an antenna, engines), not a floor.
  {
    let z0 = m.sz, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let z = 0; z < m.sz && z0 === m.sz; z++) for (let y = 0; y < m.sy; y++) for (let x = 0; x < m.sx; x++) if (m.at(x, y, z)) z0 = z;
    for (let y = 0; y < m.sy; y++) for (let x = 0; x < m.sx; x++)
      if (m.at(x, y, z0)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const wide = Math.max(x1 - x0 + 1, y1 - y0 + 1) * k;
    // Also: the broadest level face seen from straight below (a slab underneath reads as a floor).
    let flat = 0, under = 0;
    const lowest = new Int32Array(m.sx * m.sy).fill(-1);
    for (let y = 0; y < m.sy; y++) for (let x = 0; x < m.sx; x++) for (let z = 0; z < m.sz; z++) if (m.at(x, y, z)) { lowest[y * m.sx + x] = z; under++; break; }
    // Only the solid middle of a level patch counts (a 7 x 7 neighbourhood all at its height):
    // an open lattice of girders seen from below is not a floor.
    const seen = new Uint8Array(m.sx * m.sy);
    for (let y = 0; y < m.sy; y++) for (let x = 0; x < m.sx; x++) {
      const i = y * m.sx + x;
      if (lowest[i] < 0) { seen[i] = 1; continue; }
      for (let dy = -3; dy <= 3 && !seen[i]; dy++) for (let dx = -3; dx <= 3; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= m.sx || yy >= m.sy || lowest[yy * m.sx + xx] !== lowest[i]) { seen[i] = 1; break; }
      }
    }
    for (let i = 0; i < lowest.length; i++) {
      if (lowest[i] < 0 || seen[i]) continue;
      let n = 0;
      const stack = [i];
      seen[i] = 1;
      while (stack.length) {
        const j = stack.pop(), x = j % m.sx, y = (j / m.sx) | 0;
        n++;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const xx = x + dx, yy = y + dy, jj = yy * m.sx + xx;
          if (xx < 0 || yy < 0 || xx >= m.sx || yy >= m.sy || seen[jj] || lowest[jj] !== lowest[i]) continue;
          seen[jj] = 1;
          stack.push(jj);
        }
      }
      flat = Math.max(flat, n);
    }
    console.log(`          bottom: lowest layer ${wide.toFixed(0)} texels across; broadest flat underside ${(100 * flat / under).toFixed(0)}% of the footprint`);
    if (wide > 6) fail(type, `flat bottom: its lowest layer is ${wide.toFixed(0)} texels across (a point, please)`);
    if (flat / under > 0.2) fail(type, `a level slab underneath covers ${(100 * flat / under).toFixed(0)}% of its footprint (reads as a floor)`);
  }
  const radius = (Math.sqrt(r2) + 1) * k, reach = Math.sqrt(h2) * k, height = (zTop - zBot + 1) * k;
  const [wr, wh] = WAS[type];
  const dr = radius / WAS[type][0] - 1, dh = reach / wh - 1;
  console.log(`${type.padEnd(9)} radius ${radius.toFixed(0)} (was ${wr}, ${(dr * 100).toFixed(0)}%)  reach ${reach.toFixed(0)} (was ${wh}, ${(dh * 100).toFixed(0)}%)  height ${height.toFixed(0)} (was ${WAS[type][2]})  specks ${specks} of ${n}`);
  if (Math.abs(dr) > 0.1) fail(type, `radius ${(dr * 100).toFixed(0)}% off`);
  if (Math.abs(dh) > 0.1) fail(type, `horizontal reach ${(dh * 100).toFixed(0)}% off`);
  if (specks > n * 0.001) fail(type, `${specks} specks`);
  // Pads: fighter / transport, freighter, frigate (ship.half * 0.7 / scale, at least 2 texels).
  const T = topMap(m), scale = SCALE / (DETAIL[type] ?? 1);
  const reaches = [...new Set([20, 56, 90].map((len) => Math.max(2, Math.round((len * 0.42 * 0.7) / scale))))];
  // The deck: the highest level with a broad spread of deck-coloured columns (150 texels, counted
  // at the stations' usual detail).
  const hist = new Map();
  T.col.forEach((c, i) => { if (DECK.has(c.toString(16).padStart(6, '0'))) hist.set(T.top[i], (hist.get(T.top[i]) ?? 0) + 1); });
  const [deckZ, deckN] = [...hist].filter(([, n]) => n * k * k >= 150).sort((a, b) => b[0] - a[0])[0] ?? [NaN, 0];
  const onDeck = (x, y) => {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const i = (y + dy - T.y0) * T.w + (x + dx - T.x0);
      if (i >= 0 && i < T.col.length && Math.abs(T.top[i] - deckZ) <= 1 && DECK.has(T.col[i].toString(16).padStart(6, '0'))) return true;
    }
    return false;
  };
  if (!deckN) fail(type, 'no landing deck of 150 texels');
  const pads = new Set();
  for (const r of reaches)
    for (let b = 0; b < 8; b++) {
      const a = (b / 8) * Math.PI * 2, p = findPad(T, r, Math.cos(a), Math.sin(a));
      if (!p) { fail(type, `no pad for reach ${r}`); continue; }
      const c = T.col[(p[1] - T.y0) * T.w + (p[0] - T.x0)].toString(16).padStart(6, '0');
      if (Math.abs(p[2] - deckZ) > 1 || !onDeck(p[0], p[1])) fail(type, `pad (reach ${r}, bearing ${b}) at ${p.join(',')} lands on #${c}, not the deck (at ${deckZ})`);
      if (zTop - p[2] > 70 * k * (DETAIL[type] ?? 1)) fail(type, `pad ${(zTop - p[2]).toFixed(0)} texels under the top`);
      pads.add(`${p[2]}`);
    }
  const berths = [];
  for (let b = 0; b < 16; b++) { const a = (b / 16) * Math.PI * 2; berths.push(findBerth(T, Math.cos(a), Math.sin(a))); }
  if (Math.min(...berths) <= 4) fail(type, 'a berth bearing misses the hull');
  console.log(`          deck ${deckN} texels at ${deckZ}, pads at ${[...pads].join('/')} (top ${zTop.toFixed(1)}); berths ${Math.min(...berths).toFixed(0)}..${Math.max(...berths).toFixed(0)} texels out`);
  for (RACE of SLEEK ? [''] : RACES) checkPoints(type, m, T, spec, scale, zTop, partVox, deckZ, onDeck);
  sil[type] = silhouettes(m);
}
let worst = [0, ''];
for (let i = 0; i < TYPES.length; i++)
  for (let j = i + 1; j < TYPES.length; j++) {
    const a = sil[TYPES[i]], b = sil[TYPES[j]];
    const s = Math.max(iou(a.top, b.top), iou(a.side, b.side));
    if (s > worst[0]) worst = [s, `${TYPES[i]}/${TYPES[j]}`];
    if (s > 0.72) fail(`${TYPES[i]}/${TYPES[j]}`, `silhouettes overlap ${(s * 100).toFixed(0)}%`);
  }
console.log(`shapes: most alike ${worst[1]} at ${(worst[0] * 100).toFixed(0)}% IoU`);
console.log(failed ? `${failed} FAILED` : 'OK');
process.exitCode = failed ? 1 : 0;
