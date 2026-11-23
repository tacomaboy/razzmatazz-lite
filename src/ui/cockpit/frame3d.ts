/**
 * The window frame in depth (docs/views-3d.md).
 *
 * The struts, posts and side walls between the dash and the roof are painted flat, like the rest of
 * the interior. Here they are lifted off the picture: every painted pixel of the frame becomes a point
 * on a curved shell in front of the eye (farthest at the foot of the windscreen, nearer overhead and
 * out to the sides, as a canopy is), and the pixels along the edge of the glass get more points behind
 * them, which is the strut's thickness. Seen from the head's rest position each point lands exactly on
 * the pixel it was painted at, so the picture at rest is the painted one, to the pixel. When the head
 * moves, near points slide farther than far ones: the frame travels against the stars and the hull
 * outside, turns in perspective, and shows the sides of its struts, lit on the side the sun is.
 *
 * Only translation does this (turning the head moves near and far alike), so the head is only ever
 * moved, never turned. The console faces are planes with thickness drawn over the lower shell.
 */
import type { FrameBuffer } from '../../render/framebuffer';
import { hex, mix } from '../../render/color';
import { BAYER4 } from '../../core/math';
import { MARGIN, type DepthLayer } from './kit';

export interface Frame3d {
  /** Points: the pixel each was painted at (it may be off the screen's edge: the frame carries on past it). */
  x: Int16Array;
  y: Int16Array;
  /** Distance along the pixel's ray, as a fraction of the reach to the foot of the windscreen. */
  g: Float32Array;
  /** Colour, and for a strut's side its colour in the sun. */
  c: Uint32Array;
  lit: Uint32Array;
  /** 0 the painted face, 1 a side facing right, 2 a side facing left, 3 a side facing up or down. */
  side: Uint8Array;
  n: number;
}

/**
 * The shell the frame is lifted onto: how far along its ray the pixel painted at (x, y) stands, as a
 * fraction of the reach. A bridge's window wall is nearly flat; a canopy comes in overhead and at the sides.
 */
export function shell(x: number, y: number, W: number, top: number, bottom: number, bridge: boolean): number {
  const ty = Math.max(0, Math.min(1, (bottom - y) / Math.max(1, bottom - top)));
  const ux = Math.min(1.3, Math.abs((x + 0.5) / W - 0.5) * 2);
  return bridge ? 1 - 0.2 * ux * ux - 0.08 * ty : Math.max(0.45, 1 - 0.34 * ty - 0.24 * ux * ux);
}

/** Where the pixel painted at (x, y), standing `g` along its ray, is seen from where the head is (as drawFrame3d places it). */
export function placed(x: number, y: number, g: number, W: number, H: number, hx: number, hy: number, hz: number, fov: number, out: { x: number; y: number }): void {
  const f = H / 2 / Math.tan(fov / 2), inv = 1 / (g - hz), m = g * inv;
  out.x = Math.round(W / 2 + m * (x - W / 2) - f * hx * inv);
  out.y = Math.round(H / 2 + m * (y - H / 2) + f * hy * inv);
}

/** How far off a painted bow stands, in reaches. */
const BEYOND = 2.6;
/** How deep a strut is, as a fraction of its distance, and in how many steps. */
const DEEP = 0.24, STEPS = 6;

/**
 * Lift the frame out of the far layer: its pixels between `top` and `lip(x)` (the foot of the glass),
 * with a few rows past both ends (which the painted dash and ceiling cover) and columns past the
 * screen's sides, so that no edge shows when it slides. `beyond` marks pixels that are not frame but
 * something out past the glass (a small craft's painted bow): they stand well beyond the frame, so they
 * move less than it does, and have no sides.
 */
export function buildFrame3d(far: Uint32Array, W: number, H: number, top: number, lip: (x: number) => number, bridge: boolean, dark: number, beyond: Uint8Array | null): Frame3d {
  // (As far as the nearest part of the shell slides with the head at its farthest: game/seat.ts.)
  const pad = Math.ceil(H * 0.2) + 2, over = Math.ceil(H * 0.035) + 2;
  const xs: number[] = [], ys: number[] = [], gs: number[] = [], cs: number[] = [], ls: number[] = [], ss: number[] = [];
  const cl = (v: number, m: number): number => (v < 0 ? 0 : v >= m ? m - 1 : v);
  /** The far layer's pixel at (x, y), carried on past the screen's edges; 0 outside the frame's zone. */
  const at = (x: number, y: number): number => {
    const cx = cl(x, W);
    if (y <= top - over || y >= lip(cx) + over) return 0;
    return far[cl(y, H) * W + cx];
  };
  const lit = hex(0xfff6e0), y0 = Math.min(0, Math.floor(top) - over);
  for (let y = y0 - pad; y < H; y++)
    for (let x = -pad; x < W + pad; x++) {
      const c = at(x, y);
      if (!c) continue;
      const cx = cl(x, W);
      const out = beyond !== null && beyond[cl(y, H) * W + cx] === 1;
      const g = out ? BEYOND : shell(x, y, W, top, lip(cx), bridge);
      xs.push(x); ys.push(y); gs.push(g); cs.push(c); ls.push(c); ss.push(0);
      if (out) continue;
      // Along the glass: the strut's side, behind its edge.
      const side = !at(x + 1, y) ? 1 : !at(x - 1, y) ? 2 : !at(x, y + 1) || !at(x, y - 1) ? 3 : 0;
      if (!side) continue;
      // (The edge itself is an ink line: the side takes the strut's own colour, from just inside it.)
      const b = (side === 1 ? at(x - 3, y) : side === 2 ? at(x + 3, y) : !at(x, y + 1) ? at(x, y - 3) : at(x, y + 3)) || c;
      for (let j = 1; j <= STEPS; j++) {
        const shade = 0.3 + 0.25 * (j / STEPS);
        xs.push(x); ys.push(y); gs.push(g * (1 + (DEEP * j) / STEPS)); ss.push(side);
        cs.push(mix(b, dark, side === 3 ? shade + 0.1 : shade)); ls.push(mix(b, lit, 0.3 - 0.2 * (j / STEPS)));
      }
    }
  return { x: Int16Array.from(xs), y: Int16Array.from(ys), g: Float32Array.from(gs), c: Uint32Array.from(cs), lit: Uint32Array.from(ls), side: Uint8Array.from(ss), n: xs.length };
}

/**
 * Draw the frame from where the head is: `hx`, `hy`, `hz` are the head off its rest along the view's
 * right, up and forward, as fractions of the reach; `fov` the view's; `sun` how far round to the right
 * the sun stands (-1..1). Depth-tested against itself (the world is all farther off than the eye's own cabin).
 */
export function drawFrame3d(fb: FrameBuffer, fr: Frame3d, hx: number, hy: number, hz: number, fov: number, sun: number, alpha: number): void {
  const W = fb.width, H = fb.height, out = fb.color, depth = fb.depth;
  const f = H / 2 / Math.tan(fov / 2), cx = W / 2, cy = H / 2;
  const { x, y, g, c, lit, side, n } = fr;
  const still = hx === 0 && hy === 0 && hz === 0;
  // (Depths just in front of the eye, in the camera's own terms: its eye is 60 units behind the target plane.)
  const Z0 = -60;
  // With no fore-aft motion each texel still covers one pixel, even during a turn.
  if (hz === 0 && alpha === 1) {
    const dx = -f * hx, dy = f * hy;
    for (let i = 0; i < n; i++) {
      const s = side[i];
      if (s && still) continue;
      const inv = 1 / g[i];
      const px = Math.round(x[i] + dx * inv), py = Math.round(y[i] + dy * inv);
      if (px < 0 || px >= W || py < 0 || py >= H) continue;
      const idx = py * W + px, zc = Z0 + g[i];
      if (zc >= depth[idx]) continue;
      depth[idx] = zc;
      out[idx] = (s === 1 && sun > 0.15) || (s === 2 && sun < -0.15) ? lit[i] : c[i];
    }
    return;
  }
  for (let i = 0; i < n; i++) {
    const s = side[i];
    if (s && still) continue;
    const inv = 1 / (g[i] - hz), m = g[i] * inv;
    const xl = cx + m * (x[i] - cx) - f * hx * inv, yt = cy + m * (y[i] - cy) + f * hy * inv;
    let x0 = Math.round(xl), x1 = Math.round(xl + m), y0 = Math.round(yt), y1 = Math.round(yt + m);
    if (x1 <= 0 || y1 <= 0 || x0 >= W || y0 >= H) continue;
    if (x0 < 0) x0 = 0;
    if (y0 < 0) y0 = 0;
    if (x1 > W) x1 = W;
    if (y1 > H) y1 = H;
    const col = s === 1 ? (sun > 0.15 ? lit[i] : c[i]) : s === 2 ? (sun < -0.15 ? lit[i] : c[i]) : c[i];
    const zc = Z0 + g[i] - hz;
    for (let py = y0; py < y1; py++)
      for (let px = x0, idx = py * W + x0; px < x1; px++, idx++) {
        if (zc >= depth[idx]) continue;
        if (alpha < 1 && BAYER4[((py & 3) << 2) | (px & 3)] >= alpha) continue;
        depth[idx] = zc;
        out[idx] = col;
      }
  }
}

/** Lift the edge of a painted console into a side running back toward the deck. */
export function consoleSides(px: Uint32Array, W: number, H: number, g: number, back: number, dark: number, solid: (x: number, y: number) => boolean): Frame3d {
  const xs: number[] = [], ys: number[] = [], gs: number[] = [], cs: number[] = [], ls: number[] = [], ss: number[] = [];
  const light = hex(0xfff6e0);
  // At the limits of head travel, consecutive samples still cover the projected side.
  const steps = Math.ceil(H * 0.04);
  for (let y = 1; y < H - 1; y++)
    for (let x = 1, i = y * W + 1; x < W - 1; x++, i++) {
      if (!solid(x, y)) continue;
      const side = !solid(x + 1, y) ? 1 : !solid(x - 1, y) ? 2 : !solid(x, y - 1) || !solid(x, y + 1) ? 3 : 0;
      if (!side) continue;
      const texel = px[i] || dark;
      const c = mix(texel, dark, side === 3 ? 0.4 : 0.48), lit = mix(texel, light, 0.22);
      for (let j = 1; j <= steps; j++) {
        xs.push(x); ys.push(y); gs.push(g + (back - g) * j / steps);
        cs.push(c); ls.push(lit); ss.push(side);
      }
    }
  return { x: Int16Array.from(xs), y: Int16Array.from(ys), g: Float32Array.from(gs), c: Uint32Array.from(cs), lit: Uint32Array.from(ls), side: Uint8Array.from(ss), n: xs.length };
}

/** A painted face at one depth. Project whole runs so the display texture has no holes when magnified. */
let sourceX = new Int32Array(0);
export function drawConsolePlane(fb: FrameBuffer, layer: DepthLayer, g: number, hx: number, hy: number, hz: number, fov: number, alpha: number, lift = 0): void {
  const W = fb.width, H = fb.height, FW = W + 2 * MARGIN;
  const { px, runs } = layer, out = fb.color, depth = fb.depth;
  const inv = 1 / (g - hz), m = g * inv, f = H / 2 / Math.tan(fov / 2);
  const ax = (1 - m) * W / 2 - f * hx * inv - m * MARGIN;
  const ay = (1 - m) * H / 2 + f * hy * inv - m * MARGIN + lift;
  const zc = -60 + g - hz;
  const shift = Math.round(ax), solid = alpha === 1;
  const still = hz === 0 && hx === 0 && hy === 0;
  if (hz !== 0) {
    if (sourceX.length < W) sourceX = new Int32Array(W);
    for (let x = 0; x < W; x++) sourceX[x] = Math.ceil((x + 0.5 - ax) / m) - 1;
  }
  for (let r = 0; r < runs.length; r += 3) {
    const row = runs[r], start = runs[r + 1], end = runs[r + 2];
    // Interior paint carries on beyond the screen's edges, just as the frame does.
    const y0 = row === 0 ? 0 : Math.max(0, Math.round(ay + row * m));
    const y1 = row === H + 2 * MARGIN - 1 ? H : Math.min(H, Math.round(ay + (row + 1) * m));
    if (y0 >= y1) continue;
    const x0 = start === 0 ? 0 : Math.max(0, Math.round(ax + start * m));
    const x1 = end === FW ? W : Math.min(W, Math.round(ax + end * m));
    const source = row * FW;
    for (let y = y0; y < y1; y++) {
      if (hz === 0 && solid && x0 - shift >= start && x1 - shift <= end) {
        for (let x = x0, i = y * W + x0, s = source + x0 - shift; x < x1; x++, i++, s++) {
          if (!still && zc >= depth[i]) continue;
          depth[i] = zc;
          out[i] = px[s];
        }
      } else {
        for (let x = x0, i = y * W + x0; x < x1; x++, i++) {
          if ((!still && zc >= depth[i]) || (!solid && BAYER4[((y & 3) << 2) | (x & 3)] >= alpha)) continue;
          const s = Math.max(start, Math.min(end - 1, hz === 0 ? x - shift : sourceX[x]));
          depth[i] = zc;
          out[i] = px[source + s];
        }
      }
    }
  }
}
