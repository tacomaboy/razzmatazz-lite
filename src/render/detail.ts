/**
 * A hull seen from on board (docs/views-3d.md).
 *
 * Hull voxels are one to three world units across: right for a ship a hundred units off, far too
 * coarse a few units from the eye, where each would be a flat square a quarter of the screen wide.
 * For the ship the pilot sits in, the part of the hull round the seat is rebuilt `n` times finer:
 * the coarse grid is read as a smooth field (solid 1, empty 0, blended between cell centres) and
 * cut at one half. Flat faces stay exactly where they were, hard corners become chamfers, a
 * staircase becomes a slope, and a one-voxel mast becomes a thin spar. Colours are the nearest
 * coarse voxel's, and the finer model borrows the coarse one's shade tables (its tint or finish).
 *
 * A smooth surface a few units from the eye is one flat tone, and a flat tone has no depth. So the
 * hull is given plating: a seam a shade darker every couple of world units, which runs away toward
 * the bow and closes up with distance as plating does.
 */
import { SHADE_LEVELS } from './color';
import { StackCanvas, StackModel } from './stack';

/** A box of coarse cells, max exclusive. */
export type Box = [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];

/**
 * The part of `src` inside `box`, `n` times finer and smoothed, as a model whose texels are 1/n of the
 * parent's: draw it at the parent's place and attitude with scale / n. `pivot` is the parent's, in coarse cells.
 * `gone` names coarse cells to read as empty (the glass of the cabin the eye is in: what is under it gets a surface).
 * `seam`: a plating seam every this many fine cells (0: none).
 */
export function detailModel(name: string, src: StackCanvas, parent: StackModel, pivot: [number, number, number], box: Box, n: number, gone?: (x: number, y: number, z: number, v: number) => boolean, seam = 0): StackModel {
  const [x0, y0, z0, x1, y1, z1] = box;
  const NX = (x1 - x0) * n, NY = (y1 - y0) * n, NZ = (z1 - z0) * n;
  const fine = new StackCanvas(NX, NY, NZ);
  const out = fine.data, data = src.data, { sx, sy, sz } = src;
  const at = (x: number, y: number, z: number): number => {
    if (x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz) return 0;
    const v = data[(z * sy + y) * sx + x];
    return v && gone && gone(x, y, z, v) ? 0 : v;
  };
  const o = new Uint8Array(8);
  // Seams are the same colours a shade down: a second copy of the palette after the first.
  const P = parent.emissive.length;
  if (P * 2 > 255) seam = 0;
  // Fine cells whose centres fall between coarse centre `i` and the next (along one axis).
  const lo = (i: number, a0: number, N: number): number => Math.max(0, Math.min(N, Math.ceil((i - a0 + 0.5) * n - 0.5)));
  for (let iz = z0 - 1; iz < z1; iz++)
    for (let iy = y0 - 1; iy < y1; iy++)
      for (let ix = x0 - 1; ix < x1; ix++) {
        let cnt = 0;
        for (let c = 0; c < 8; c++) { o[c] = at(ix + (c & 1), iy + ((c >> 1) & 1), iz + (c >> 2)); if (o[c]) cnt++; }
        if (!cnt) continue;
        const i0 = lo(ix, x0, NX), i1 = lo(ix + 1, x0, NX), j0 = lo(iy, y0, NY), j1 = lo(iy + 1, y0, NY), k0 = lo(iz, z0, NZ), k1 = lo(iz + 1, z0, NZ);
        for (let k = k0; k < k1; k++) {
          const fz = z0 + (k + 0.5) / n - 0.5 - iz;
          for (let j = j0; j < j1; j++) {
            const fy = y0 + (j + 0.5) / n - 0.5 - iy;
            for (let i = i0; i < i1; i++) {
              const fx = x0 + (i + 0.5) / n - 0.5 - ix;
              // The field here, and the solid corner that weighs most (its colour is this cell's).
              let v = 0, best = 0, bw = -1;
              for (let c = 0; c < 8; c++) {
                if (!o[c]) continue;
                const w = (c & 1 ? fx : 1 - fx) * (c & 2 ? fy : 1 - fy) * (c & 4 ? fz : 1 - fz);
                v += w;
                if (w > bw) { bw = w; best = o[c]; }
              }
              if (v >= 0.5) out[(k * NY + j) * NX + i] = seam && (i % seam === 0 || j % seam === 0) ? best + P : best;
            }
          }
        }
      }
  const emissive: number[] = [];
  parent.emissive.forEach((e, i) => { if (e) emissive.push(i, i + P); });
  // The parent's own tables (a tinted hull stays tinted, a chrome one chrome; paint has no glint), and after them the seams'.
  const L = SHADE_LEVELS, shades = new Uint32Array(P * 2 * L);
  shades.set(parent.shades.subarray(0, P * L));
  for (let c = 0; c < P; c++) for (let l = 0; l < L; l++) shades[(P + c) * L + l] = parent.shades[c * L + Math.max(0, l - 1)];
  let glint: Uint32Array | null = null;
  if (parent.glint) { glint = new Uint32Array(P * 2); glint.set(parent.glint.subarray(0, P)); glint.set(parent.glint.subarray(0, P), P); }
  return new StackModel(name, fine, {
    colors: new Array<number>(P * 2).fill(0), emissive,
    pivot: [(pivot[0] - x0) * n, (pivot[1] - y0) * n, (pivot[2] - z0) * n],
    metal: { shades, glint: glint as Uint32Array },
  });
}
