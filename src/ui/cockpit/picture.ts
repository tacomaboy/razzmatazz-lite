/**
 * The target's live picture on the TGT page (docs/dashboards.md): her own model, rendered small with the
 * game's renderer, seen from where the pilot sees her (her aspect: which way she points across the line of
 * sight) and banked as she banks. Each picture is 64 x 48, orthographic, lit from a fixed side; the screen
 * turns its brightness into the race's picture (cockpit/screens.ts). The SHIP and DMG pages draw the pilot's
 * own ship the same way (`planPicture`: from above, her nose to the right).
 *
 * Pictures are kept by model, aspect (sixteen steps round) and bank (five steps), the last 48 used, looked up
 * by number (nothing is allocated once a model has been seen). At most one is worked on a frame, and a big
 * model (a capital's hundred thousand texels) is drawn over several frames, a slice of its texels each
 * (StackRenderer.slices), so no frame pays for the whole of it. Until hers is ready the screen shows the
 * nearest view of her that is kept, else her footprint (cockpit/outline.ts).
 */
import type { FrameBuffer } from '../../render/framebuffer';
import { Camera } from '../../render/camera';
import { StackRenderer, makeInstance, type StackInstance, type StackModel } from '../../render/stack';

export const PIC_W = 64, PIC_H = 48;
const ASPECTS = 16, ROLLS = 5, VIEWS = ASPECTS * ROLLS, KEEP = 48, PLANS = 12;
/** Texels a frame may visit drawing a picture: a model with more is drawn over several frames (at most eight). */
const BUDGET = 5000, MAX_SLICES = 8;
/**
 * The own-ship picture: seen from this far above (radians below the horizon; PI / 2 straight down), her nose to the
 * right (a plan nose up reads as a hand at 24 px: docs/dashboards.md).
 */
const PLAN_PITCH = 1.1, PLAN_YAW = Math.PI / 2;

export interface Picture {
  /** Packed colours (0 where there is no hull). */
  px: Uint32Array;
  /** 0..255 brightness of each pixel (0: empty), for the race's picture converters. */
  lum: Uint8Array;
  /** The box her pixels fill (x0, y0 inclusive; x1, y1 exclusive). */
  x0: number; y0: number; x1: number; y1: number;
}

const fb = { width: PIC_W, height: PIC_H, color: new Uint32Array(PIC_W * PIC_H), depth: new Float32Array(PIC_W * PIC_H), ids: new Uint16Array(PIC_W * PIC_H) } as unknown as FrameBuffer;
const cam = new Camera();
let stacks: StackRenderer | null = null;
let inst: StackInstance | null = null;
let frame = 0, spent = -1;
/** Pictures finished since start, and slices drawn (tools/dash/test.ts). */
export const pictureStats = { rendered: 0, slices: 0 };

// The kept target pictures: KEEP slots, each a model's view; per model, each view's slot (-1: none).
const slotPic: Picture[] = [];
const slotModel: (StackModel | null)[] = new Array(KEEP).fill(null);
const slotView = new Int16Array(KEEP);
const slotUsed = new Float64Array(KEEP);
let slotsFilled = 0;
const index = new WeakMap<StackModel, Int16Array>();
// The own ship's pictures, by model (a handful of hulls: the oldest goes first).
const plans = new Map<StackModel, Picture>();

/** The picture being drawn, a slice a frame: whose, which view (-1 the plan), how far, and when it was last asked for. */
const job = { model: null as StackModel | null, view: 0, slice: 0, slices: 1, asked: -1 };

/** A new frame: one more slice may be drawn. */
export function pictureFrame(): void {
  frame++;
}

/** The aspect and bank buckets a view falls in. */
export const aspectStep = (aspect: number): number => ((Math.round((aspect / (Math.PI * 2)) * ASPECTS) % ASPECTS) + ASPECTS) % ASPECTS;
export const rollStep = (roll: number): number => Math.max(-(ROLLS >> 1), Math.min(ROLLS >> 1, Math.round(roll / 0.35)));

/**
 * Her picture: `aspect` her heading off the line of sight (0: her tail toward the eye, PI: her nose), `roll` her
 * bank. Until hers is drawn, the nearest view of her that is kept; null if there is none yet.
 */
export function picture(model: StackModel, aspect: number, roll: number): Picture | null {
  const a = aspectStep(aspect), r = rollStep(roll);
  const view = a * ROLLS + r + (ROLLS >> 1);
  let ix = index.get(model);
  if (!ix) { ix = new Int16Array(VIEWS).fill(-1); index.set(model, ix); }
  const s = ix[view];
  if (s >= 0) { slotUsed[s] = frame; return slotPic[s]; }
  if (work(model, view)) {
    const pic = keep(model, view, ix);
    return pic;
  }
  return nearest(ix, a, r);
}

/** The pilot's own ship from above, a little from her side, her nose to the right (the SHIP and DMG pages). Null until it is drawn. */
export function planPicture(model: StackModel): Picture | null {
  const p = plans.get(model);
  if (p) return p;
  if (!work(model, -1)) return null;
  const pic = finish(null);
  if (plans.size >= PLANS) plans.delete(plans.keys().next().value as StackModel);
  plans.set(model, pic);
  return pic;
}

/** Work on (model, view) this frame, if no other picture has the frame: true once the whole of it is drawn into the buffer. */
function work(model: StackModel, view: number): boolean {
  if (job.model && (job.model !== model || job.view !== view)) {
    // (Another picture is part drawn: it keeps the work while it is still wanted.)
    if (job.asked >= frame - 1) return false;
    job.model = null;
  }
  if (job.model) job.asked = frame;
  if (spent === frame) return false;
  spent = frame;
  if (!stacks) {
    stacks = new StackRenderer(fb, cam);
    stacks.setSun(0.55, 0.35, -0.75);
  }
  const plan = view < 0;
  const span = Math.max(8, model.radius * 2);
  const zoom = (plan ? Math.min(PIC_W * 0.95, PIC_H * 1.4) : Math.min(PIC_W * 0.92, PIC_H * 1.15)) / span;
  if (!job.model) {
    // A new picture: how many frames it takes (the texels a whole draw visits, at the renderer's own level of detail).
    const lod = zoom >= 0.8 ? 1 : zoom >= 0.45 ? 2 : zoom >= 0.24 ? 3 : 4;
    job.model = model; job.view = view; job.slice = 0; job.asked = frame;
    job.slices = Math.max(1, Math.min(MAX_SLICES, Math.ceil(model.count / lod / BUDGET)));
    fb.color.fill(0);
    fb.depth.fill(Infinity);
    fb.ids.fill(0);
  }
  // Seen a little from above, looking along +y: her nose along +y (yaw 0) points away from the eye. The plan: from
  // well above, her nose turned to the right.
  cam.set({ tx: 0, ty: 0, tz: model.height * 0.4, yaw: 0, pitch: plan ? PLAN_PITCH : 0.38, roll: 0, fov: 0, zoom });
  cam.update(PIC_W, PIC_H);
  // (One instance, kept: nothing is allocated drawing a slice.)
  inst ??= makeInstance(model, 1);
  inst.model = model;
  const a = plan ? 0 : Math.floor(view / ROLLS), r = plan ? 0 : (view % ROLLS) - (ROLLS >> 1);
  inst.yaw = plan ? PLAN_YAW : (a / ASPECTS) * Math.PI * 2;
  inst.roll = r * 0.35;
  stacks.slices = job.slices; stacks.slice = job.slice;
  stacks.draw(inst);
  stacks.slices = 1; stacks.slice = 0;
  pictureStats.slices++;
  job.slice++;
  if (job.slice < job.slices) return false;
  job.model = null;
  return true;
}

/** The buffer into a picture (`out`'s arrays drawn over when given). */
function finish(out: Picture | null): Picture {
  const px = out?.px ?? new Uint32Array(PIC_W * PIC_H), lum = out?.lum ?? new Uint8Array(PIC_W * PIC_H);
  px.fill(0);
  lum.fill(0);
  let x0 = PIC_W, y0 = PIC_H, x1 = 0, y1 = 0;
  for (let i = 0; i < px.length; i++) {
    if (fb.depth[i] === Infinity) continue;
    const c = fb.color[i];
    px[i] = c;
    lum[i] = Math.max(1, Math.min(255, Math.round(((c & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + ((c >> 16) & 255) * 0.11) * 1.15)));
    const x = i % PIC_W, y = (i / PIC_W) | 0;
    if (x < x0) x0 = x; if (x >= x1) x1 = x + 1;
    if (y < y0) y0 = y; if (y >= y1) y1 = y + 1;
  }
  if (x1 <= x0) { x0 = 0; y0 = 0; x1 = PIC_W; y1 = PIC_H; }
  pictureStats.rendered++;
  if (out) { out.x0 = x0; out.y0 = y0; out.x1 = x1; out.y1 = y1; return out; }
  return { px, lum, x0, y0, x1, y1 };
}

/** The finished picture into a slot: a free one, else the least recently used (its arrays drawn over). */
function keep(model: StackModel, view: number, ix: Int16Array): Picture {
  let s: number;
  if (slotsFilled < KEEP) s = slotsFilled++;
  else {
    s = 0;
    for (let k = 1; k < KEEP; k++) if (slotUsed[k] < slotUsed[s]) s = k;
    const old = slotModel[s];
    const oix = old ? index.get(old) : undefined;
    if (oix) oix[slotView[s]] = -1;
  }
  const pic = finish(slotPic[s] ?? null);
  slotPic[s] = pic; slotModel[s] = model; slotView[s] = view; slotUsed[s] = frame;
  ix[view] = s;
  return pic;
}

/** The kept view of a model nearest (aspect a, bank r), or null. */
function nearest(ix: Int16Array, a: number, r: number): Picture | null {
  let best = -1, bd = Infinity;
  for (let v = 0; v < VIEWS; v++) {
    const s = ix[v];
    if (s < 0) continue;
    const da = Math.abs(Math.floor(v / ROLLS) - a), dr = Math.abs((v % ROLLS) - (ROLLS >> 1) - r);
    const d = Math.min(da, ASPECTS - da) * 2 + dr;
    if (d < bd) { bd = d; best = s; }
  }
  if (best < 0) return null;
  slotUsed[best] = frame;
  return slotPic[best];
}

/** Forget every picture (tools/dash/test.ts). */
export function clearPictures(): void {
  for (let s = 0; s < slotsFilled; s++) {
    const m = slotModel[s];
    const ix = m ? index.get(m) : undefined;
    if (ix) ix.fill(-1);
    slotModel[s] = null;
  }
  slotsFilled = 0;
  slotPic.length = 0;
  plans.clear();
  job.model = null;
  spent = -1;
}

export function picturesKept(): number {
  return slotsFilled;
}
