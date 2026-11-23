// Measurements on a ship's voxels, shared by check.mjs (per-race rules) and overlap.mjs (how
// alike two races' hulls are). Grid index is (z*sy + y)*sx + x: x across the beam, y along the
// keel with the bow at high y, z up. "Rows" below are counted from the bow: row 0 is the bow.
import assert from 'node:assert/strict';

export function decode(model) {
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

/** Everything the rules read: bounding box, plan and side occupancy, counts. */
export function measure(model, grid) {
  const { sx, sy, sz } = model;
  const plan = new Uint8Array(sx*sy), side = new Uint8Array(sy*sz), layer = new Uint32Array(sz);
  let x0 = sx, x1 = -1, y0 = sy, y1 = -1, z0 = sz, z1 = -1, solid = 0, surface = 0;
  const at = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < sx && y < sy && z < sz && grid[(z*sy+y)*sx+x];
  for (let z = 0; z < sz; z++) for (let y = 0; y < sy; y++) for (let x = 0; x < sx; x++) {
    if (!grid[(z*sy+y)*sx+x]) continue;
    solid++; layer[z]++;
    if (!at(x-1, y, z) || !at(x+1, y, z) || !at(x, y-1, z) || !at(x, y+1, z) || !at(x, y, z-1) || !at(x, y, z+1)) surface++;
    plan[y*sx+x] = 1; side[z*sy+y] = 1;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  const length = y1-y0+1, beam = x1-x0+1, height = z1-z0+1;
  // Each row from the bow: its runs of hull [first, last] across the beam.
  const rows = [];
  for (let d = 0; d < length; d++) {
    const y = y1-d, runs = [];
    for (let x = 0; x < sx; x++) {
      if (!plan[y*sx+x]) continue;
      if (runs.length && runs.at(-1)[1] === x-1) runs.at(-1)[1] = x;
      else runs.push([x, x]);
    }
    rows.push(runs);
  }
  const width = rows.map(r => r.length ? r.at(-1)[1]-r[0][0]+1 : 0);
  // The body through the model's centreline (the pivot the game mounts turrets about).
  const mid = sx/2;
  const core = rows.map(r => { const c = r.find(([a, b]) => a <= mid+.5 && b+1 >= mid-.5); return c ? c[1]-c[0]+1 : 0; });
  let area = 0, port = 0, star = 0, both = 0, either = 0;
  for (let y = 0; y < sy; y++) for (let x = 0; x < sx; x++) {
    const a = plan[y*sx+x], b = plan[y*sx+(sx-1-x)];
    if (a) { area++; if (x+.5 < mid) port++; else if (x+.5 > mid) star++; }
    if (a && b) both++; if (a || b) either++;
  }
  return { sx, sy, sz, plan, side, layer, x0, x1, y0, y1, z0, z1, length, beam, height, solid, surface,
    rows, width, core, area, port, star, mirror: both/either, fill: area/(length*beam) };
}

/** Plan or side silhouette on an N-long canvas: normalised to hull length, centred on the pivot
 * across the beam (plan) or on the hull's mid-height (side). */
export function silhouette(m, view, N = 64) {
  const H = view === 'plan' ? N : N/2, out = new Uint8Array(N*H);
  for (let u = 0; u < N; u++) for (let v = 0; v < H; v++) {
    const y = m.y1 - Math.floor((u+.5)/N*m.length);
    const off = (v+.5-H/2)/N*m.length;
    if (view === 'plan') {
      const x = Math.floor(m.sx/2 + off);
      out[u*H+v] = x >= 0 && x < m.sx ? m.plan[y*m.sx+x] : 0;
    } else {
      const z = Math.floor((m.z0+m.z1+1)/2 + off);
      out[u*H+v] = z >= 0 && z < m.sz ? m.side[z*m.sy+y] : 0;
    }
  }
  return out;
}

export function iou(a, b) {
  let both = 0, either = 0;
  for (let i = 0; i < a.length; i++) { if (a[i] && b[i]) both++; if (a[i] || b[i]) either++; }
  return either ? both/either : 1;
}
