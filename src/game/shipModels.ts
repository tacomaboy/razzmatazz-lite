/**
 * Loader for the sprite stacks voxelized from the original Razzmatazz 3D models
 * (public/models/<id>.json, written by tools/voxelize.mjs). Files are fetched at
 * boot; each StackModel is built lazily the first time a ship of that type
 * appears, so boot stays quick even with ~100 models.
 */
import { StackCanvas, StackModel } from '../render/stack';
import { addParts, type PartsFile } from './stationParts';
import { metalTables } from '../render/metal';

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

function decode(f: VoxelFile): StackCanvas {
  const canvas = new StackCanvas(f.sx, f.sy, f.sz);
  const bin = atob(f.rle);
  let p = 0;
  for (let i = 0; i < bin.length; i += 2) {
    const n = bin.charCodeAt(i), v = bin.charCodeAt(i + 1);
    canvas.data.fill(v, p, p + n);
    p += n;
  }
  return canvas;
}

/**
 * The voxel grid a ship's model was built from, whatever its tint or finish, and its pivot in cells
 * (the first-person seat rebuilds the hull round the eye from it: render/detail.ts). Null for a
 * model that did not come from a file.
 */
export function voxelSource(model: StackModel): { canvas: StackCanvas; pivot: [number, number, number]; palette: readonly number[] } | null {
  const f = files.get(model.name.split('#')[0]);
  return f ? { canvas: decode(f), palette: f.palette, pivot: [f.sx / 2, f.sy / 2, f.sz / 2] } : null;
}

/** The sprite stack for a voxelized model, built on first use (null if not loaded). */
export function voxelModel(id: string): StackModel | null {
  const cached = models.get(id);
  if (cached) return cached;
  const f = files.get(id);
  if (!f) return null;
  const m = new StackModel(f.id, decode(f), { colors: f.palette, emissive: f.emissive, pivot: [f.sx / 2, f.sy / 2, f.sz / 2] });
  models.set(id, m);
  return m;
}

/**
 * The same model with its (non-glowing) colors pulled a little toward `tint` (0xRRGGBB):
 * one station model per type, dressed in the colors of the race that owns it.
 */
export function voxelModelTinted(id: string, tint: number, amount = 0.22): StackModel | null {
  const key = `${id}#${tint.toString(16)}`;
  const cached = models.get(key);
  if (cached) return cached;
  const f = files.get(id);
  if (!f) return null;
  const tr = (tint >> 16) & 255, tg = (tint >> 8) & 255, tb = tint & 255;
  const colors = f.palette.map((c, i) => {
    if (f.emissive.includes(i)) return c;
    const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
    return (Math.round(r + (tr - r) * amount) << 16) | (Math.round(g + (tg - g) * amount) << 8) | Math.round(b + (tb - b) * amount);
  });
  const m = new StackModel(key, decode(f), { colors, emissive: f.emissive, pivot: [f.sx / 2, f.sy / 2, f.sz / 2] });
  models.set(key, m);
  return m;
}

/**
 * The same model in a metal finish (metal.ts: FIN_GOLD, FIN_CHROME), built once and kept; FIN_STOCK
 * is the model itself. The voxels are the model's own: only the colours and how light falls change.
 */
export function voxelModelFinish(id: string, finish: number): StackModel | null {
  if (!finish) return voxelModel(id);
  const key = `${id}#fin${finish}`;
  const cached = models.get(key);
  if (cached) return cached;
  const f = files.get(id);
  if (!f) return null;
  const m = new StackModel(key, decode(f), { colors: f.palette, emissive: f.emissive, pivot: [f.sx / 2, f.sy / 2, f.sz / 2], metal: metalTables(f.palette, f.emissive, finish) });
  models.set(key, m);
  return m;
}

/** A dead hull: the same model charred and rusted, with every light out. */
export function voxelModelWreck(id: string): StackModel | null {
  const key = `${id}#wreck`;
  const cached = models.get(key);
  if (cached) return cached;
  const f = files.get(id);
  if (!f) return null;
  const colors = f.palette.map((c, i) => {
    // Lights and engine glow go dark; hull plates lose most of their colour to soot, some to rust.
    if (f.emissive.includes(i)) return 0x16161c;
    const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
    const grey = (r * 0.3 + g * 0.5 + b * 0.2) * 0.62;
    const rust = (i * 7) % 5 === 0 ? 16 : 0;
    return (Math.round(Math.min(255, grey * 0.8 + r * 0.14 + rust)) << 16) | (Math.round(grey * 0.78 + g * 0.1) << 8) | Math.round(grey * 0.8 + b * 0.1);
  });
  const m = new StackModel(key, decode(f), { colors, emissive: [], pivot: [f.sx / 2, f.sy / 2, f.sz / 2] });
  models.set(key, m);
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

/** Register a model file that was read some other way (the headless gallery tools read public/models from disk). */
export function addVoxelFile(json: string): void {
  const f = JSON.parse(json) as VoxelFile | PartsFile;
  // A station model's parts sidecar (<model>.parts.json) sits among the models: file it there.
  if (f.kind === 'parts') { addParts(f as PartsFile); return; }
  files.set(f.id, f as VoxelFile);
}

const footprints = new Map<string, { sx: number; sy: number; cols: Uint8Array }>();

/**
 * A hull's plan seen from above: how many solid voxels each (x, y) column holds (x across the
 * beam, port to starboard; y along the hull, stern to bow). Null if the model is not loaded.
 */
export function voxelFootprint(id: string): { sx: number; sy: number; cols: Uint8Array } | null {
  const cached = footprints.get(id);
  if (cached) return cached;
  const f = files.get(id);
  if (!f) return null;
  const plane = f.sx * f.sy, cols = new Uint8Array(plane);
  const bin = atob(f.rle);
  let p = 0;
  for (let i = 0; i < bin.length; i += 2) {
    const n = bin.charCodeAt(i), v = bin.charCodeAt(i + 1);
    if (v) for (let k = 0; k < n; k++) { const c = (p + k) % plane; if (cols[c] < 255) cols[c]++; }
    p += n;
  }
  const out = { sx: f.sx, sy: f.sy, cols };
  footprints.set(id, out);
  return out;
}
