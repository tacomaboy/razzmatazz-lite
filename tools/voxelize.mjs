// Razzmatazz GLB -> sprite-stack voxel converter (offline build step).
//
// Usage:
//   node tools/voxelize.mjs [--assets <Razzmatazz/Assets dir>] [--only <substring>] [--preview <dir>] [--out <dir>]
//
// For each project-built ship, legacy ship or station, this parses the GLB,
// applies the node hierarchy, scales the hull to a
// class length (in sprite-stack texels), surface-samples every triangle into a
// voxel grid using the real base-color texture / material colors (sRGB-correct),
// fills the enclosed interior, quantizes to a small pixel-art palette, and writes
// one run-length-encoded model per file to public/models/<id>.json.
// With --preview it also writes top/side view PNG sheets for visual checks.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PNG } = require('pngjs');
const jpeg = require('jpeg-js');

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const arg = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : def;
};
const ASSETS = resolve(arg('--assets', join(here, '../../Razzmatazz/Assets')));
const ONLY = arg('--only', '');
const PREVIEW = arg('--preview', '');
const OUT = resolve(arg('--out', join(here, '../public/models')));

export const RACES = ['helios', 'nadir', 'vex', 'ossar', 'thyren', 'kaelos', 'morvak', 'dreyne', 'ixara'];
export const CLASSES = ['fighter', 'shuttle', 'transport', 'freighter', 'frigate', 'destroyer', 'cruiser', 'battlecruiser', 'carrier', 'dreadnought'];
// Hull length in TEXELS per class (model resolution). World size comes from races.ts
// (ClassDef.length): capitals are drawn at ~2 world units per texel so they can reach the
// original's size ladder without becoming enormous voxel models.
const LENGTH = { fighter: 20, shuttle: 22, transport: 30, freighter: 52, frigate: 72, destroyer: 84, cruiser: 120, battlecruiser: 180, carrier: 260, dreadnought: 340 };

const cap = (s) => s[0].toUpperCase() + s.slice(1);
const JOBS = [];
for (const race of RACES) {
  for (const cls of CLASSES) {
    const id = `${race}_${cls}`;
    const src = join(here, 'models/out/ships', id + '.glb');
    const source = existsSync(src) ? { src, noseMinusX: true }
      : { file: `Razzmatazz/Art/Ships3D/FullSet/${cap(race)}/Ships/${id}.glb` };
    JOBS.push({ id, ...source, length: LENGTH[cls], kind: 'ship' });
  }
}
// Stations: one model per station TYPE (sector.ts STATION_MODEL). This project's own are built in
// Blender by tools/models/stations/ at one texel per Blender unit and painted with authored swatches.
// A type without one falls back to the original game's GLB (Resources/Stations/"Station_" + type),
// scaled to a length. The den is built at twice the detail and drawn at half the scale (world.ts).
const STATION_OUT = join(here, 'models/out/stations');
/** Station id -> its parts spec (Blender frame), turned into the game's sidecar once all are voxelized. */
const PARTS = new Map();
const LEGACY_STATIONS = {
  trading: ['Station_TradingPost', 250], military: ['Station_MilitaryOutpost', 212], research: ['Station_ResearchStation', 200],
  shipyard: ['Station_Shipyard', 262], sensor: ['Station_SensorArray', 424],
};
for (const type of ['trading', 'military', 'research', 'shipyard', 'refinery', 'sensor', 'mining', 'den']) {
  const id = `station_${type}`, src = join(STATION_OUT, id + '.glb');
  if (existsSync(src)) {
    JOBS.push({ id, src, texel: 1, authored: true, kind: 'station', alongX: false });
    // Its moving parts (tools/models/stations/build.py: <id>.parts.json), voxelized at the same
    // texel scale, so they line up; the sidecar placing them is written once all are done.
    const pf = join(STATION_OUT, id + '.parts.json');
    if (existsSync(pf)) {
      const spec = JSON.parse(readFileSync(pf, 'utf8'));
      PARTS.set(id, spec);
      for (const p of spec.parts) JOBS.push({ id: p.model, src: join(STATION_OUT, p.model + '.glb'), texel: 1, authored: true, kind: 'part', alongX: false });
    }
  }
  else if (LEGACY_STATIONS[type]) JOBS.push({ id, file: `Resources/Stations/${LEGACY_STATIONS[type][0]}.glb`, length: LEGACY_STATIONS[type][1], kind: 'station' });
}
// The jump gate is this project's own, built in Blender by tools/models/jump_gate.py: a fixed frame
// and an emitter ring the game turns inside it. It stands upright (its ring spans glTF X and Y; ships
// pass along glTF Z). Both are voxelized at one texel per Blender unit (`texel`), so they line up.
const GATE_OUT = join(here, 'models/out');
// The bugs of LUMEN SHARD (src/game/bugs.ts), built in Blender by tools/models/bugs/build.py: one model per wing
// pose, at their lengths in texels. Each bug's poses are voxelized in one frame (`bounds`: the union of
// their bounds, from build.py), so the body holds still while its wings beat. The broodmother's gland sac too.
const BUG_OUT = join(here, 'models/out/bugs');
export const BUG_LENGTH = { skitter: 16, spitter: 30, lancer: 40, brood: 140, sac: 8 };
for (const [kind, length] of Object.entries(BUG_LENGTH)) {
  const bf = join(BUG_OUT, `bug_${kind}.bounds.json`);
  const bounds = existsSync(bf) ? JSON.parse(readFileSync(bf, 'utf8')) : null;
  for (const pose of kind === 'sac' ? [''] : kind === 'lancer' ? ['up', 'mid', 'down', 'fold'] : ['up', 'mid', 'down']) {
    const id = pose ? `bug_${kind}_${pose}` : `bug_${kind}`;
    JOBS.push({ id, src: join(BUG_OUT, id + '.glb'), noseMinusX: true, length, kind: 'bug', bounds });
  }
}
JOBS.push({ id: 'jump_gate', src: join(GATE_OUT, 'jump_gate_frame.glb'), texel: 1, kind: 'gate' });
JOBS.push({ id: 'jump_gate_ring', src: join(GATE_OUT, 'jump_gate_ring.glb'), texel: 1, kind: 'gate' });

// ------------------------------------------------------------------------------------------
// glTF / GLB parsing
// ------------------------------------------------------------------------------------------

function parseGlb(buf) {
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB');
  let off = 12, json = null, bin = null;
  while (off < buf.length) {
    const len = buf.readUInt32LE(off), type = buf.readUInt32LE(off + 4);
    const chunk = buf.subarray(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(chunk.toString('utf8'));
    else if (type === 0x004e4942) bin = chunk;
    off += 8 + len;
  }
  return { g: json, bin };
}

const COMP = { 5120: [Int8Array, 1], 5121: [Uint8Array, 1], 5122: [Int16Array, 2], 5123: [Uint16Array, 2], 5125: [Uint32Array, 4], 5126: [Float32Array, 4] };
const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

/** Read an accessor into a Float64Array (n * components), honouring stride and normalization. */
function readAccessor(g, bin, index) {
  const acc = g.accessors[index];
  const bv = g.bufferViews[acc.bufferView];
  const [Arr, size] = COMP[acc.componentType];
  const nc = NCOMP[acc.type];
  const stride = bv.byteStride || size * nc;
  const base = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const out = new Float64Array(acc.count * nc);
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const norm = acc.normalized ? (acc.componentType === 5121 ? 255 : acc.componentType === 5123 ? 65535 : 1) : 1;
  for (let i = 0; i < acc.count; i++) {
    for (let c = 0; c < nc; c++) {
      const p = base + i * stride + c * size;
      let v;
      switch (acc.componentType) {
        case 5126: v = dv.getFloat32(p, true); break;
        case 5125: v = dv.getUint32(p, true); break;
        case 5123: v = dv.getUint16(p, true); break;
        case 5122: v = dv.getInt16(p, true); break;
        case 5121: v = dv.getUint8(p); break;
        default: v = dv.getInt8(p);
      }
      out[i * nc + c] = v / norm;
    }
  }
  void Arr;
  return out;
}

function mat4Mul(a, b) {
  const o = new Float64Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
  return o;
}

function nodeMatrix(n) {
  if (n.matrix) return Float64Array.from(n.matrix);
  const [tx, ty, tz] = n.translation ?? [0, 0, 0];
  const [qx, qy, qz, qw] = n.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = n.scale ?? [1, 1, 1];
  const xx = qx * qx, yy = qy * qy, zz = qz * qz, xy = qx * qy, xz = qx * qz, yz = qy * qz, wx = qw * qx, wy = qw * qy, wz = qw * qz;
  // Column-major TRS.
  return Float64Array.from([
    (1 - 2 * (yy + zz)) * sx, 2 * (xy + wz) * sx, 2 * (xz - wy) * sx, 0,
    2 * (xy - wz) * sy, (1 - 2 * (xx + zz)) * sy, 2 * (yz + wx) * sy, 0,
    2 * (xz + wy) * sz, 2 * (yz - wx) * sz, (1 - 2 * (xx + yy)) * sz, 0,
    tx, ty, tz, 1,
  ]);
}

const srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const linToSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

function decodeImage(g, bin, imageIndex, cache) {
  if (cache.has(imageIndex)) return cache.get(imageIndex);
  const im = g.images[imageIndex];
  const bv = g.bufferViews[im.bufferView];
  const data = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
  let img;
  if (im.mimeType === 'image/png') {
    // Some exporters append bytes after the IEND chunk; pngjs rejects that, so trim them.
    let buf = Buffer.from(data);
    const iend = buf.lastIndexOf('IEND');
    if (iend > 0 && iend + 8 < buf.length) buf = buf.subarray(0, iend + 8);
    const p = PNG.sync.read(buf);
    img = { w: p.width, h: p.height, d: p.data };
  } else {
    const j = jpeg.decode(data, { useTArray: true, maxMemoryUsageInMB: 2048, maxResolutionInMP: 300 });
    img = { w: j.width, h: j.height, d: j.data };
  }
  // Precompute sRGB -> linear for the texture once.
  const lin = new Float32Array(img.w * img.h * 3);
  for (let i = 0, n = img.w * img.h; i < n; i++) {
    lin[i * 3] = srgbToLin(img.d[i * 4] / 255);
    lin[i * 3 + 1] = srgbToLin(img.d[i * 4 + 1] / 255);
    lin[i * 3 + 2] = srgbToLin(img.d[i * 4 + 2] / 255);
  }
  const out = { w: img.w, h: img.h, lin };
  cache.set(imageIndex, out);
  return out;
}

function sampleTex(t, u, v, o) {
  let x = Math.floor((u - Math.floor(u)) * t.w), y = Math.floor((v - Math.floor(v)) * t.h);
  if (x >= t.w) x = t.w - 1;
  if (y >= t.h) y = t.h - 1;
  const i = (y * t.w + x) * 3;
  o[0] = t.lin[i]; o[1] = t.lin[i + 1]; o[2] = t.lin[i + 2];
}

// ------------------------------------------------------------------------------------------
// Voxelization
// ------------------------------------------------------------------------------------------

function voxelize(job) {
  // (`src`: a model of this project's own; `file`: one of the original game's, under its Assets.)
  const path = job.src ?? join(ASSETS, job.file);
  if (!existsSync(path)) return { skipped: `missing ${job.src ?? job.file}` };
  const { g, bin } = parseGlb(readFileSync(path));
  const images = new Map();

  // World matrices for mesh nodes.
  const prims = [];
  const visit = (ni, parent) => {
    const n = g.nodes[ni];
    const m = mat4Mul(parent, nodeMatrix(n));
    if (n.mesh !== undefined) for (const p of g.meshes[n.mesh].primitives) prims.push({ p, m });
    for (const c of n.children ?? []) visit(c, m);
  };
  const ident = Float64Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const roots = g.scenes?.[g.scene ?? 0]?.nodes ?? g.nodes.map((_, i) => i);
  for (const r of roots) visit(r, ident);

  // Gather world-space triangles.
  const tris = []; // per primitive: { pos: Float64Array (world), uv, idx, mat }
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const { p, m } of prims) {
    if ((p.mode ?? 4) !== 4) continue;
    const raw = readAccessor(g, bin, p.attributes.POSITION);
    const n = raw.length / 3;
    const pos = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) {
      const x = raw[i * 3], y = raw[i * 3 + 1], z = raw[i * 3 + 2];
      const wx = m[0] * x + m[4] * y + m[8] * z + m[12];
      const wy = m[1] * x + m[5] * y + m[9] * z + m[13];
      const wz = m[2] * x + m[6] * y + m[10] * z + m[14];
      pos[i * 3] = wx; pos[i * 3 + 1] = wy; pos[i * 3 + 2] = wz;
      if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
      if (wy < minY) minY = wy; if (wy > maxY) maxY = wy;
      if (wz < minZ) minZ = wz; if (wz > maxZ) maxZ = wz;
    }
    const uv = p.attributes.TEXCOORD_0 !== undefined ? readAccessor(g, bin, p.attributes.TEXCOORD_0) : null;
    let idx;
    if (p.indices !== undefined) idx = readAccessor(g, bin, p.indices);
    else { idx = new Float64Array(n); for (let i = 0; i < n; i++) idx[i] = i; }
    tris.push({ pos, uv, idx, mat: g.materials?.[p.material] ?? {} });
  }
  // (A frame shared with other models: a bug's wing poses.)
  if (job.bounds) { [minX, minY, minZ] = job.bounds.min; [maxX, maxY, maxZ] = job.bounds.max; }

  // Orientation: glTF is +Y up. The fore-aft axis is the longer horizontal one; for ships
  // the nose is the end with the smaller cross-section (engines make sterns fat), refined below.
  const ex = maxX - minX, ez = maxZ - minZ, ey = maxY - minY;
  const alongX = job.alongX ?? (job.noseMinusX || ex >= ez);
  const len = alongX ? ex : ez;
  // Texels per source unit: fixed for a model made to measure (`texel`), else from the class length.
  const scale = job.texel ?? job.length / Math.max(len, 1e-6);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, cz = (minZ + maxZ) / 2;
  // Provisional mapping with nose toward -X (or -Z); flipped later if the heuristic disagrees.
  let fx = alongX ? -1 : 0, fz = alongX ? 0 : -1; // forward
  const toStack = (wx, wy, wz, o) => {
    const dx = (wx - cx) * scale, dy = (wy - cy) * scale, dz = (wz - cz) * scale;
    // right = forward x up = (fx,0,fz) x (0,1,0) = (-fz, 0, fx)
    o[0] = dx * -fz + dz * fx;
    o[1] = dx * fx + dz * fz;
    o[2] = dy;
  };
  const sx = Math.ceil((alongX ? ez : ex) * scale) + 3;
  const sy = Math.ceil(len * scale) + 3;
  const sz = Math.ceil(ey * scale) + 3;
  const N = sx * sy * sz;
  const ox = sx / 2, oy = sy / 2, oz = sz / 2;

  const sumR = new Float32Array(N), sumG = new Float32Array(N), sumB = new Float32Array(N), cnt = new Float32Array(N);
  const emR = new Float32Array(N), emG = new Float32Array(N), emB = new Float32Array(N), emC = new Float32Array(N);
  const A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0], col = [0, 0, 0], ecol = [0, 0, 0];

  for (const t of tris) {
    const mat = t.mat;
    const pbr = mat.pbrMetallicRoughness ?? {};
    const bf = pbr.baseColorFactor ?? [1, 1, 1, 1];
    const btex = pbr.baseColorTexture !== undefined && t.uv ? decodeImage(g, bin, g.textures[pbr.baseColorTexture.index].source, images) : null;
    const ef = mat.emissiveFactor ?? [0, 0, 0];
    const es = mat.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1;
    const etex = mat.emissiveTexture !== undefined && t.uv ? decodeImage(g, bin, g.textures[mat.emissiveTexture.index].source, images) : null;
    const hasEm = Math.max(ef[0], ef[1], ef[2]) * es > 0.05;
    const { pos, uv, idx } = t;
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i], b = idx[i + 1], c = idx[i + 2];
      toStack(pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2], A);
      toStack(pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2], B);
      toStack(pos[c * 3], pos[c * 3 + 1], pos[c * 3 + 2], C);
      const l1 = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
      const l2 = Math.hypot(C[0] - A[0], C[1] - A[1], C[2] - A[2]);
      const l3 = Math.hypot(C[0] - B[0], C[1] - B[1], C[2] - B[2]);
      const n = Math.max(1, Math.ceil(Math.max(l1, l2, l3) / 0.55));
      for (let ii = 0; ii <= n; ii++)
        for (let jj = 0; jj <= n - ii; jj++) {
          let wa = ii / n, wb = jj / n;
          if (n === 1 && ii === 0 && jj === 0) { wa = 1 / 3; wb = 1 / 3; } // centroid for tiny tris
          const wc = 1 - wa - wb;
          const px = A[0] * wc + B[0] * wa + C[0] * wb + ox;
          const py = A[1] * wc + B[1] * wa + C[1] * wb + oy;
          const pz = A[2] * wc + B[2] * wa + C[2] * wb + oz;
          const vx = Math.floor(px), vy = Math.floor(py), vz = Math.floor(pz);
          if (vx < 0 || vy < 0 || vz < 0 || vx >= sx || vy >= sy || vz >= sz) continue;
          const vi = (vz * sy + vy) * sx + vx;
          let u = 0, v = 0;
          if (uv) {
            u = uv[a * 2] * wc + uv[b * 2] * wa + uv[c * 2] * wb;
            v = uv[a * 2 + 1] * wc + uv[b * 2 + 1] * wa + uv[c * 2 + 1] * wb;
          }
          if (btex) { sampleTex(btex, u, v, col); col[0] *= bf[0]; col[1] *= bf[1]; col[2] *= bf[2]; }
          else { col[0] = bf[0]; col[1] = bf[1]; col[2] = bf[2]; }
          sumR[vi] += col[0]; sumG[vi] += col[1]; sumB[vi] += col[2]; cnt[vi]++;
          if (hasEm) {
            if (etex) { sampleTex(etex, u, v, ecol); ecol[0] *= ef[0] * es; ecol[1] *= ef[1] * es; ecol[2] *= ef[2] * es; }
            else { ecol[0] = ef[0] * es; ecol[1] = ef[1] * es; ecol[2] = ef[2] * es; }
            if (Math.max(ecol[0], ecol[1], ecol[2]) > 0.25) {
              emR[vi] += ecol[0]; emG[vi] += ecol[1]; emB[vi] += ecol[2]; emC[vi]++;
            }
          }
        }
    }
  }

  // Ships: nose = the end with the smaller occupied cross-section; flip y (and x) if needed.
  if (job.kind === 'ship' && !job.noseMinusX) {
    const band = Math.max(2, Math.floor(sy * 0.14));
    let front = 0, back = 0, emFront = 0, emBack = 0;
    for (let z = 0; z < sz; z++)
      for (let y = 0; y < sy; y++)
        for (let x = 0; x < sx; x++) {
          const vi = (z * sy + y) * sx + x;
          if (!cnt[vi]) continue;
          if (y >= sy - band) { front++; if (emC[vi]) emFront++; }
          if (y < band) { back++; if (emC[vi]) emBack++; }
        }
    const score = (front - back) / Math.max(1, front + back) + (emFront - emBack) / Math.max(1, emFront + emBack + 4) * 0.8;
    if (score > 0.05) {
      // Rotate 180 degrees about up: x -> -x, y -> -y.
      for (const arr of [sumR, sumG, sumB, cnt, emR, emG, emB, emC]) {
        const copy = arr.slice();
        for (let z = 0; z < sz; z++)
          for (let y = 0; y < sy; y++)
            for (let x = 0; x < sx; x++)
              arr[(z * sy + y) * sx + x] = copy[(z * sy + (sy - 1 - y)) * sx + (sx - 1 - x)];
      }
      fx = -fx; fz = -fz;
    }
  }

  // Flood-fill the outside; enclosed empties become solid interior.
  const OUTSIDE = 1;
  const state = new Uint8Array(N);
  const queue = new Int32Array(N);
  let qh = 0, qt = 0;
  queue[qt++] = 0; state[0] = OUTSIDE;
  while (qh < qt) {
    const vi = queue[qh++];
    const x = vi % sx, t2 = (vi - x) / sx, y = t2 % sy, z = (t2 - y) / sy;
    const nb = [x > 0 ? vi - 1 : -1, x < sx - 1 ? vi + 1 : -1, y > 0 ? vi - sx : -1, y < sy - 1 ? vi + sx : -1, z > 0 ? vi - sx * sy : -1, z < sz - 1 ? vi + sx * sy : -1];
    for (const n of nb) {
      if (n < 0 || state[n] || cnt[n]) continue;
      state[n] = OUTSIDE;
      queue[qt++] = n;
    }
  }

  // Surface colors -> sRGB, palette by median cut.
  const surf = [];
  const emis = [];
  for (let vi = 0; vi < N; vi++) {
    if (!cnt[vi]) continue;
    if (emC[vi] > cnt[vi] * 0.4) {
      const c = emC[vi];
      emis.push([vi, linToSrgb(Math.min(1, emR[vi] / c)) * 255, linToSrgb(Math.min(1, emG[vi] / c)) * 255, linToSrgb(Math.min(1, emB[vi] / c)) * 255]);
    } else {
      const c = cnt[vi];
      surf.push([vi, linToSrgb(Math.min(1, sumR[vi] / c)) * 255, linToSrgb(Math.min(1, sumG[vi] / c)) * 255, linToSrgb(Math.min(1, sumB[vi] / c)) * 255]);
    }
  }
  if (!surf.length && !emis.length) return { skipped: 'empty' };
  // Textured (Meshy) hulls paint their engine glow into the albedo instead of using an
  // emissive material: treat bright, saturated cyan/blue/orange texels near the stern as glow.
  if (job.kind === 'ship' && !job.noseMinusX) {
    for (let i = surf.length - 1; i >= 0; i--) {
      const [vi, r, gg, b] = surf[i];
      const x = vi % sx, y = ((vi - x) / sx) % sy;
      if (y > sy * 0.3) continue;
      const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
      if (mx < 150 || (mx - mn) / mx < 0.35) continue;
      const cool = b > r * 1.25 && gg > r * 1.05;
      const warm = r > b * 1.6 && gg > b * 1.1;
      if (!cool && !warm) continue;
      emis.push(surf[i]);
      surf.splice(i, 1);
    }
  }
  // Snap mixed boundary texels to the yard's paint swatches. Median cut on flat
  // geometry would spend most entries on blends at grazing edges.
  const palette = job.noseMinusX || job.authored ? authoredPaint(tris)
    : medianCut(surf.map((s) => [s[1], s[2], s[3]]), job.kind === 'ship' ? 32 : 40);
  const emPal = medianCut(emis.map((s) => [s[1], s[2], s[3]]), 6).map(boostGlow);
  const grid = new Uint8Array(N);
  for (const [vi, r, gg, b] of surf) grid[vi] = 1 + nearest(palette, r, gg, b);
  for (const [vi, r, gg, b] of emis) grid[vi] = 1 + palette.length + nearest(emPal, r, gg, b);
  // Interior: most common surface color (never visible, keeps normals solid).
  const freq = new Uint32Array(palette.length + emPal.length + 1);
  for (let vi = 0; vi < N; vi++) freq[grid[vi]]++;
  let common = 1;
  for (let i = 1; i <= palette.length; i++) if (freq[i] > freq[common]) common = i;
  for (let vi = 0; vi < N; vi++) if (!grid[vi] && !state[vi]) grid[vi] = common;

  // Engines: emissive clusters in the rear third (ships only).
  const engines = job.noseMinusX ? exhaustCenters(emis, sx, sy, sz) : [];
  if (job.kind === 'ship' && !job.noseMinusX && emis.length) {
    const buckets = new Map();
    for (const [vi] of emis) {
      const x = vi % sx, t2 = (vi - x) / sx, y = t2 % sy, z = (t2 - y) / sy;
      if (y > sy * 0.35) continue;
      const key = `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
      const bk = buckets.get(key) ?? { n: 0, x: 0, y: 0, z: 0, ymin: 1e9 };
      bk.n++; bk.x += x; bk.z += z; bk.ymin = Math.min(bk.ymin, y);
      buckets.set(key, bk);
    }
    for (const bk of [...buckets.values()].sort((a, b) => b.n - a.n).slice(0, 4))
      if (bk.n >= 2) engines.push([+(bk.x / bk.n + 0.5 - ox).toFixed(1), +(bk.ymin + 0.5 - oy).toFixed(1), +(bk.z / bk.n + 0.5 - oz).toFixed(1)]);
  }

  return {
    model: {
      id: job.id, kind: job.kind, sx, sy, sz,
      palette: [...palette, ...emPal].map(([r, gg, b]) => (Math.round(r) << 16) | (Math.round(gg) << 8) | Math.round(b)),
      emissive: emPal.map((_, i) => palette.length + i),
      engines,
      rle: rle(grid),
    },
    grid, sx, sy, sz, palette: [...palette, ...emPal],
    // The source's bounding-box centre (the model's pivot) in Blender's frame (Z up), and how it was turned.
    centre: [cx, -cz, cy], alongX,
  };
}

function authoredPaint(tris) {
  const swatches = new Map();
  for (const { mat } of tris) {
    if (mat.emissiveFactor?.some(v => v > 0)) continue;
    const rgba = mat.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1, 1];
    const rgb = rgba.slice(0, 3).map(v => Math.round(linToSrgb(v) * 255));
    swatches.set(rgb.join(','), rgb);
  }
  return [...swatches.values()];
}

// Each contiguous luminous outlet gets one exhaust, centred on its rearmost face.
function exhaustCenters(emis, sx, sy, sz) {
  const plane = sx * sy, live = new Set();
  for (const [v] of emis) if (Math.floor(v / sx) % sy < sy * 0.35) live.add(v);
  const clusters = [];
  for (const seed of live) {
    live.delete(seed);
    const queue = [seed];
    let minY = sy, sumX = 0, sumZ = 0, count = 0;
    for (let i = 0; i < queue.length; i++) {
      const v = queue[i], x = v % sx, y = Math.floor(v / sx) % sy, z = Math.floor(v / plane);
      if (y < minY) { minY = y; sumX = 0; sumZ = 0; count = 0; }
      if (y === minY) { sumX += x; sumZ += z; count++; }
      // Padding around the raster keeps neighbours of occupied cells in bounds.
      for (let dz = -1; dz <= 1; dz++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const n = v + dz * plane + dy * sx + dx;
            if (live.delete(n)) queue.push(n);
          }
    }
    if (queue.length >= 2) clusters.push({ area: queue.length, center: [
      sumX / count + .5 - sx / 2, minY + .5 - sy / 2, sumZ / count + .5 - sz / 2,
    ].map(v => +v.toFixed(1)) });
  }
  return clusters.sort((a, b) => b.area - a.area || a.center[0] - b.center[0]).slice(0, 4).map(c => c.center);
}

/** Make emissive colors read as light sources. */
function boostGlow([r, g, b]) {
  const m = Math.max(r, g, b, 1);
  const k = Math.min(2.2, 255 / m);
  return [Math.min(255, r * k * 0.95 + 20), Math.min(255, g * k * 0.95 + 20), Math.min(255, b * k * 0.95 + 20)];
}

function medianCut(colors, k) {
  if (!colors.length) return [];
  let boxes = [colors];
  while (boxes.length < k) {
    let bi = -1, bestRange = -1, axis = 0;
    for (let i = 0; i < boxes.length; i++) {
      const bx = boxes[i];
      if (bx.length < 2) continue;
      for (let a = 0; a < 3; a++) {
        let lo = 255, hi = 0;
        for (const c of bx) { if (c[a] < lo) lo = c[a]; if (c[a] > hi) hi = c[a]; }
        const range = (hi - lo) * Math.sqrt(bx.length);
        if (range > bestRange) { bestRange = range; bi = i; axis = a; }
      }
    }
    if (bi < 0 || bestRange < 6) break;
    const bx = boxes[bi].slice().sort((p, q) => p[axis] - q[axis]);
    const mid = bx.length >> 1;
    boxes.splice(bi, 1, bx.slice(0, mid), bx.slice(mid));
  }
  return boxes.map((bx) => {
    const s = [0, 0, 0];
    for (const c of bx) { s[0] += c[0]; s[1] += c[1]; s[2] += c[2]; }
    return [s[0] / bx.length, s[1] / bx.length, s[2] / bx.length];
  });
}

function nearest(pal, r, g, b) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < pal.length; i++) {
    const dr = pal[i][0] - r, dg = pal[i][1] - g, db = pal[i][2] - b;
    const d = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

/** (run, value) byte pairs, runs capped at 255, base64-encoded. */
function rle(grid) {
  const out = [];
  let i = 0;
  while (i < grid.length) {
    const v = grid[i];
    let n = 1;
    while (i + n < grid.length && grid[i + n] === v && n < 255) n++;
    out.push(n, v);
    i += n;
  }
  return Buffer.from(out).toString('base64');
}

// ------------------------------------------------------------------------------------------
// Preview sheet (top view + side view per model)
// ------------------------------------------------------------------------------------------

function previewTiles(r) {
  const { grid, sx, sy, sz, palette } = r;
  const top = { w: sx, h: sy, px: new Uint8Array(sx * sy * 3), on: new Uint8Array(sx * sy) };
  for (let y = 0; y < sy; y++)
    for (let x = 0; x < sx; x++)
      for (let z = sz - 1; z >= 0; z--) {
        const v = grid[(z * sy + y) * sx + x];
        if (!v) continue;
        const c = palette[v - 1];
        const shade = 0.55 + 0.45 * (z / sz);
        const o = ((sy - 1 - y) * sx + x);
        top.px[o * 3] = c[0] * shade; top.px[o * 3 + 1] = c[1] * shade; top.px[o * 3 + 2] = c[2] * shade; top.on[o] = 1;
        break;
      }
  const side = { w: sy, h: sz, px: new Uint8Array(sy * sz * 3), on: new Uint8Array(sy * sz) };
  for (let z = 0; z < sz; z++)
    for (let y = 0; y < sy; y++)
      for (let x = 0; x < sx; x++) {
        const v = grid[(z * sy + y) * sx + x];
        if (!v) continue;
        const c = palette[v - 1];
        const o = ((sz - 1 - z) * sy + y);
        side.px[o * 3] = c[0]; side.px[o * 3 + 1] = c[1]; side.px[o * 3 + 2] = c[2]; side.on[o] = 1;
        break;
      }
  return [top, side];
}

function writeSheet(file, tiles, wrapShips) {
  const pad = 6;
  let W = 0, ox = pad, oy = pad, rowHeight = 0;
  const positions = [];
  for (const [i, t] of tiles.entries()) {
    // Keep both views of a ship together. One output pixel is one voxel.
    if (wrapShips && i % 2 === 0 && ox + t.w + tiles[i+1].w + 2*pad > 760) {
      ox = pad; oy += rowHeight + pad; rowHeight = 0;
    }
    positions.push([ox, oy]);
    ox += t.w + pad;
    W = Math.max(W, ox);
    rowHeight = Math.max(rowHeight, t.h);
  }
  const H = oy + rowHeight + pad;
  const png = new PNG({ width: W, height: H });
  png.data.fill(0);
  for (let i = 0; i < W * H; i++) { png.data[i * 4] = 18; png.data[i * 4 + 1] = 20; png.data[i * 4 + 2] = 32; png.data[i * 4 + 3] = 255; }
  for (const [i, t] of tiles.entries()) {
    const [left, top] = positions[i];
    for (let y = 0; y < t.h; y++)
      for (let x = 0; x < t.w; x++) {
        const o = y * t.w + x;
        if (!t.on[o]) continue;
        const p = ((top + y) * W + left + x) * 4;
        png.data[p] = t.px[o * 3]; png.data[p + 1] = t.px[o * 3 + 1]; png.data[p + 2] = t.px[o * 3 + 2];
      }
  }
  writeFileSync(file, PNG.sync.write(png));
}

// ------------------------------------------------------------------------------------------

/** Voxelized model id -> its pivot (Blender frame) and turn, for placing parts. */
const FRAMES = new Map();

/**
 * <station>.parts.json for the game (src/game/stationParts.ts): each part's model, where its pivot
 * sits (texels from the station model's pivot, in the station model's axes), the pivot inside the
 * part's own model, its fixed turn (the game's yaw convention: clockwise from above), its motion;
 * and the particle emitters. Written only when the station and every part were voxelized.
 */
function writePartSidecars() {
  for (const [id, spec] of PARTS) {
    const st = FRAMES.get(id);
    if (!st || spec.parts.some((p) => !FRAMES.has(p.model))) continue;
    // Blender -> the station model's axes (the voxelizer may have turned it a quarter: alongX).
    const M = ([x, y, z]) => (st.alongX ? [y, -x, z] : [x, y, z]);
    const rel = (p) => M([p[0] - st.centre[0], p[1] - st.centre[1], p[2] - st.centre[2]]);
    const r2 = (v) => v.map((n) => +n.toFixed(2));
    const turn = st.alongX ? -Math.PI / 2 : 0;
    const parts = spec.parts.map((p) => {
      const c = FRAMES.get(p.model).centre;
      const motion = { ...p.motion };
      if (motion.slide) motion.slide = r2(M(motion.slide));
      return { model: p.model, at: r2(rel(p.at)), pivot: r2([-c[0], -c[1], -c[2]]), yaw: +(-(p.yaw + turn)).toFixed(4), motion };
    });
    const fx = spec.fx.map((e) => ({ fx: e.fx, at: r2(rel(e.at)), dir: r2(M(e.dir)), rate: e.rate }));
    // Docking points: their yaws (facing, and the way in) turned as the parts' are, clockwise from above.
    const yawOf = (a) => +(-(a + turn)).toFixed(4);
    const points = (spec.points || []).map((pt) => ({ name: pt.name, at: r2(rel(pt.at)), cap: pt.cap, yaw: yawOf(pt.yaw), app: yawOf(pt.app) }));
    writeFileSync(join(OUT, `${id}.parts.json`), JSON.stringify({ id, kind: 'parts', parts, fx, points }));
    console.log(`${id}: ${parts.length} parts, ${fx.length} emitters, ${points.length} points`);
  }
}

mkdirSync(OUT, { recursive: true });
if (PREVIEW) mkdirSync(PREVIEW, { recursive: true });
const sheets = new Map();
for (const job of JOBS) {
  if (ONLY && !job.id.includes(ONLY)) continue;
  const t0 = Date.now();
  try {
    const r = voxelize(job);
    if (r.skipped) { console.log(`${job.id}: skipped (${r.skipped})`); continue; }
    writeFileSync(join(OUT, `${job.id}.json`), JSON.stringify(r.model));
    FRAMES.set(job.id, { centre: r.centre, alongX: r.alongX });
    console.log(`${job.id}: ${r.sx}x${r.sy}x${r.sz}, ${r.model.palette.length} colors, ${r.model.engines.length} engines, ${(r.model.rle.length / 1024).toFixed(0)} KB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    if (PREVIEW) {
      const group = job.kind === 'ship' ? job.id.split('_')[0] : job.kind === 'bug' ? 'bugs' : 'stations';
      if (!sheets.has(group)) sheets.set(group, []);
      sheets.get(group).push(...previewTiles(r));
    }
  } catch (e) {
    console.log(`${job.id}: FAILED ${e.message}`);
  }
}
writePartSidecars();
if (PREVIEW) for (const [group, tiles] of sheets) writeSheet(join(PREVIEW, `${group}.png`), tiles, group !== 'stations');
