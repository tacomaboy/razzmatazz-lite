/**
 * Loader for the sprite stacks voxelized from the original Razzmatazz 3D models
 * (public/models/<id>.json, written by tools/voxelize.mjs). Files are fetched at
 * boot; each StackModel is built lazily the first time a ship of that type
 * appears, so boot stays quick even with ~100 models.
 */
import { StackCanvas, StackModel } from '../render/stack';

interface VoxelFile {
  id: string;
  kind: string;
  sx: number;
  sy: number;
  sz: number;
  palette: number[];
  emissive: number[];
  engines: number[][];
  rle: string;
}

const files = new Map<string, VoxelFile>();
const models = new Map<string, StackModel>();

export async function loadVoxelModels(ids: string[], onProgress?: (done: number, total: number) => void): Promise<void> {
  let done = 0;
  await Promise.all(
    ids.map(async (id) => {
      try {
        const r = await fetch(`${import.meta.env.BASE_URL}models/${id}.json`);
        if (r.ok) files.set(id, (await r.json()) as VoxelFile);
      } catch {
        // Missing model: callers fall back to the hand-painted stacks.
      }
      onProgress?.(++done, ids.length);
    }),
  );
}

export function hasVoxelModel(id: string): boolean {
  return files.has(id);
}

/** The sprite stack for a voxelized model, built on first use (null if not loaded). */
export function voxelModel(id: string): StackModel | null {
  const cached = models.get(id);
  if (cached) return cached;
  const f = files.get(id);
  if (!f) return null;
  const canvas = new StackCanvas(f.sx, f.sy, f.sz);
  const bin = atob(f.rle);
  let p = 0;
  for (let i = 0; i < bin.length; i += 2) {
    const n = bin.charCodeAt(i), v = bin.charCodeAt(i + 1);
    canvas.data.fill(v, p, p + n);
    p += n;
  }
  const m = new StackModel(f.id, canvas, { colors: f.palette, emissive: f.emissive, pivot: [f.sx / 2, f.sy / 2, f.sz / 2] });
  models.set(id, m);
  return m;
}

/** Engine nozzles (x, y, z triples in texels relative to the pivot) found by the voxelizer. */
export function voxelEngines(id: string): number[] {
  const f = files.get(id);
  if (!f || !f.engines.length) return [];
  return f.engines.flat();
}

/** Hull extents in texels: [width, length, height]. */
export function voxelSize(id: string): [number, number, number] | null {
  const f = files.get(id);
  return f ? [f.sx - 3, f.sy - 3, f.sz - 3] : null;
}
