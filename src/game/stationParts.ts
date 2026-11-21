/**
 * Station parts: the moving pieces of a station model (a turning ring, sweeping turrets, sliding
 * cranes, blinking lights) and its particle emitters (flare flames, weld sparks, ore dust).
 *
 * Each station model may have a sidecar, public/models/<model>.parts.json, written by
 * tools/voxelize.mjs from the Blender generators (tools/models/stations/, kit.part / kit.fx).
 * Every part is its own voxel model at the station's texel scale, drawn as an extra sprite-stack
 * instance placed by the station's transform. Motion is a pure function of the world clock (and the
 * music's beat for lights), so it is cosmetic: host and guests compute the same picture and nothing
 * goes over the network. The parts belong to a model, not a station type, so a styled model
 * (a race's architecture) brings its own.
 */
import { makeInstance, type StackInstance, type StackModel, type StackRenderer } from '../render/stack';
import type { Particles } from '../render/particles';
import { hex } from '../render/color';

/** How a part moves. Angles in radians, distances in the station model's texels, times in seconds. */
export interface PartMotion {
  /** Turn rate about the axis (rad/s). */
  spin?: number;
  /** 'z' (vertical, the default) or 'x' (the part's own X axis, e.g. a drill built along X). */
  axis?: 'z' | 'x';
  /** Swing back and forth about the axis by this much either way, once per `period`. */
  sweep?: number;
  period?: number;
  /** Where in its cycle the part starts (0..1). */
  phase?: number;
  /** A fixed tilt about the part's X axis (a dish looking up and out). */
  tilt?: number;
  /** Travel back and forth along this offset (station model axes), once per period; `chase`: run one way and jump back. */
  slide?: [number, number, number];
  chase?: boolean;
  /** Rise and fall by this much. */
  bob?: number;
  /** On for `duty` of every `blink` seconds (or of every beat of the music, with `beat`). */
  blink?: number;
  duty?: number;
  beat?: boolean;
}

export interface PartDef {
  model: string;
  /** The part's pivot, texels from the station model's pivot. */
  at: [number, number, number];
  /** The pivot inside the part's own model (texels from its centre). */
  pivot: [number, number, number];
  /** Its fixed turn about the vertical (the game's yaw convention). */
  yaw: number;
  motion: PartMotion;
}

export interface EmitterDef {
  fx: 'flame' | 'sparks' | 'dust';
  at: [number, number, number];
  dir: [number, number, number];
  /** Particles a second. */
  rate: number;
}

export interface PartsFile {
  /** The station model these belong to. */
  id: string;
  kind: 'parts';
  parts: PartDef[];
  fx: EmitterDef[];
  /** Where ships dock (tools/models/stations kit.pad / kit.berth); none in older sidecars. */
  points?: DockPointDef[];
}

/**
 * A docking point, in the station model's texels about its pivot (it turns with the station). A pad
 * (light hulls) is the deck spot under the ship's middle; a berth (capital hulls) is the docking
 * collar the hull lies alongside, on its outboard side. `yaw` is the way her nose points once down,
 * `app` the way she flies in, both clockwise from above like the parts' yaws: direction (cos, -sin).
 */
export interface DockPointDef {
  name: string;
  at: [number, number, number];
  cap: boolean;
  yaw: number;
  app: number;
}

const files = new Map<string, PartsFile>();

/** Register a sidecar already parsed (shipModels.addVoxelFile hands these over). */
export function addParts(f: PartsFile): void {
  files.set(f.id, f);
}

/** Fetch the sidecars of these station models; resolves to the part model ids to load. */
export async function loadStationParts(ids: string[]): Promise<string[]> {
  const out: string[] = [];
  await Promise.all(ids.map(async (id) => {
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}models/${id}.parts.json`);
      if (!r.ok) return;
      const f = (await r.json()) as PartsFile;
      files.set(f.id ?? id, f);
      for (const p of f.parts) out.push(p.model);
    } catch {
      // No sidecar: the station has no moving parts.
    }
  }));
  return out;
}

/** Register a sidecar read some other way (tools); returns its part model ids. */
export function addPartsFile(json: string): string[] {
  const f = JSON.parse(json) as PartsFile;
  files.set(f.id, f);
  return f.parts.map((p) => p.model);
}

/** A station model's docking points (null: its sidecar names none, or it has no sidecar). */
export function dockPointsOf(id: string): DockPointDef[] | null {
  const p = files.get(id)?.points;
  return p && p.length ? p : null;
}

export function partsFile(id: string): PartsFile | null {
  return files.get(id) ?? null;
}

/** A part on a station: its instance, and whether it is showing (a blinking light may be off). */
export interface StationPart {
  def: PartDef;
  inst: StackInstance;
  shown: boolean;
}

/**
 * The parts of a station model as instances. `model` gives a part's sprite stack (tinted like the
 * station); parts share the station's object id, so they outline with it.
 */
export function makeParts(stationModel: string, station: StackInstance, model: (id: string) => StackModel | null): StationPart[] {
  const f = files.get(stationModel);
  if (!f) return [];
  const out: StationPart[] = [];
  for (const def of f.parts) {
    const m = model(def.model);
    if (!m) continue;
    const inst = makeInstance(m, station.id);
    inst.scale = station.scale;
    out.push({ def, inst, shown: true });
  }
  return out;
}

const TAU = Math.PI * 2;
const tmp = { x: 0, y: 0, z: 0 };
const cyc = (t: number, m: PartMotion) => (m.period ? t / m.period : 0) + (m.phase ?? 0);

/** Pose a station's parts for the world clock `t` (and the music's beat count, if it is playing). */
export function poseParts(parts: StationPart[], station: StackInstance, t: number, beat: number | null, stacks: StackRenderer): void {
  for (const p of parts) {
    const m = p.def.motion, inst = p.inst;
    // Lights: on for part of each blink (or beat).
    if (m.blink || m.beat) {
      const ph = beat !== null && m.beat ? beat + (m.phase ?? 0) : t / (m.blink || 0.5) + (m.phase ?? 0);
      p.shown = ph - Math.floor(ph) < (m.duty ?? 0.5);
    }
    // Turning: about the vertical (yaw) or the part's own X axis (pitch).
    let turn = 0;
    if (m.spin) turn += m.spin * t + (m.phase ?? 0) * TAU;
    if (m.sweep) turn += m.sweep * Math.sin(TAU * cyc(t, m));
    const aboutX = m.axis === 'x';
    inst.yaw = station.yaw + p.def.yaw + (aboutX ? 0 : turn);
    inst.pitch = (m.tilt ?? 0) + (aboutX ? turn : 0);
    inst.roll = 0;
    inst.bright = station.bright;
    inst.flash = station.flash;
    inst.scale = station.scale;
    // Where the pivot is now: slid along its track, bobbing.
    let [ax, ay, az] = p.def.at;
    if (m.slide) {
      const c = cyc(t, m);
      const k = m.chase ? c - Math.floor(c) : 0.5 - 0.5 * Math.cos(TAU * c);
      ax += m.slide[0] * k; ay += m.slide[1] * k; az += m.slide[2] * k;
    }
    if (m.bob) az += m.bob * Math.sin(TAU * cyc(t, m));
    stacks.localToWorld(station, ax, ay, az, tmp);
    const px = tmp.x, py = tmp.y, pz = tmp.z;
    // The part's model is centred on its bounding box: put its pivot on that point.
    inst.x = 0; inst.y = 0; inst.z = 0;
    stacks.localToWorld(inst, -p.def.pivot[0], -p.def.pivot[1], -p.def.pivot[2], tmp);
    inst.x = px + tmp.x; inst.y = py + tmp.y; inst.z = pz + tmp.z;
  }
}

const FLAME = Uint32Array.from([0xffffff, 0xfff3b0, 0xffd04a, 0xff8a2e, 0xd8432b, 0x7a3a33].map(hex));
const SPARKS = Uint32Array.from([0xffffff, 0xe6fbff, 0x9ff8ff, 0xffd04a].map(hex));
const DUST = Uint32Array.from([0xd8c8a8, 0xb0a088, 0x8a8070, 0x625c54].map(hex));

/** A cosmetic random number from a counter (the game's own generator is left alone). */
function noise(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
let seq = 1;

/**
 * Run a station's emitters for `dt` seconds (call only when someone is near enough to see them).
 * Flames lick up and flicker out, sparks spray and fall away, dust drifts.
 */
export function emitParts(stationModel: string, station: StackInstance, dt: number, particles: Particles, stacks: StackRenderer): void {
  const f = files.get(stationModel);
  if (!f) return;
  const s = station.scale;
  for (const e of f.fx) {
    // Whole particles this frame, with the fraction carried by chance.
    let n = e.rate * dt;
    while (n > 0) {
      if (n < 1 && noise(seq++) > n) break;
      n -= 1;
      stacks.localToWorld(station, e.at[0], e.at[1], e.at[2], tmp);
      const x = tmp.x, y = tmp.y, z = tmp.z;
      stacks.localToWorld(station, e.at[0] + e.dir[0], e.at[1] + e.dir[1], e.at[2] + e.dir[2], tmp);
      const dx = (tmp.x - x) / s, dy = (tmp.y - y) / s, dz = (tmp.z - z) / s;
      const r1 = noise(seq++) - 0.5, r2 = noise(seq++) - 0.5, r3 = noise(seq++);
      if (e.fx === 'flame') {
        const v = s * (6 + 6 * r3);
        particles.spawn(x + r1 * s * 2, y + r2 * s * 2, z, dx * v + r1 * s * 3, dy * v + r2 * s * 3, dz * v, 0.35 + 0.35 * r3, s * (1.6 + r3), FLAME, 0, 1.5);
      } else if (e.fx === 'sparks') {
        const v = s * 14;
        particles.spawn(x, y, z, (dx + r1 * 1.6) * v, (dy + r2 * 1.6) * v, (dz + (r3 - 0.3)) * v, 0.25 + 0.3 * r3, s * 0.7, SPARKS, s * 20, 0.5);
      } else {
        const v = s * 3;
        particles.spawn(x + r1 * s * 4, y + r2 * s * 4, z, (dx + r1) * v, (dy + r2) * v, (dz + r3 * 0.5) * v, 1.2 + r3, s * (0.8 + r3), DUST, 0, 0.6);
      }
    }
  }
}
