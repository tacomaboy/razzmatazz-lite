/**
 * One-point perspective helpers for the interiors: the vanishing point at the centre of
 * the view, polygon fills, boxes that show their top and inner side faces, radial seams,
 * contact shadows, the pillar depth faces, the ship's own nose seen through the glass,
 * and the per-layer haze.
 */
import { BAYER4 } from '../../core/math';
import { hex, mix } from '../../render/color';
import { Ctx, Layer, h32 } from './kit';

type Paint = number | ((x: number, y: number) => number);

/** The vanishing point: where the pilot looks. */
export function vanish(ctx: Ctx): [number, number] {
  return [ctx.W / 2, ctx.H * (ctx.bridge ? 0.33 : 0.36)];
}

/** Fill a polygon (even-odd) with a colour or colour function. */
export function poly(L: Layer, pts: number[], c: Paint, onto = false): void {
  let y0 = 1e9, y1 = -1e9;
  for (let i = 1; i < pts.length; i += 2) { y0 = Math.min(y0, pts[i]); y1 = Math.max(y1, pts[i]); }
  const n = pts.length / 2, xs: number[] = [];
  for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(L.h - 1, Math.ceil(y1)); y++) {
    xs.length = 0;
    const sy = y + 0.5;
    for (let i = 0; i < n; i++) {
      const ax = pts[i * 2], ay = pts[i * 2 + 1], bx = pts[((i + 1) % n) * 2], by = pts[((i + 1) % n) * 2 + 1];
      if ((ay <= sy && by > sy) || (by <= sy && ay > sy)) xs.push(ax + ((sy - ay) / (by - ay)) * (bx - ax));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2)
      for (let x = Math.max(0, Math.round(xs[k])); x < Math.min(L.w, Math.round(xs[k + 1])); x++) {
        const i = y * L.w + x;
        if (onto && !L.px[i]) continue;
        L.px[i] = typeof c === 'number' ? c : c(x, y);
      }
  }
}

/**
 * A box seen in perspective: its front face is a flat rectangle facing the pilot; its
 * top (or underside, above the horizon) and the side facing the centre recede toward
 * the vanishing point by the fraction `f`.
 */
export function box(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, f: number, front: Paint, top: Paint, side: Paint): void {
  const { L } = ctx;
  const [vx, vy] = vanish(ctx);
  const tw = (x: number, y: number): [number, number] => [x + (vx - x) * f, y + (vy - y) * f];
  if (y0 > vy) { const a = tw(x0, y0), b = tw(x1, y0); poly(L, [x0, y0, x1, y0, b[0], b[1], a[0], a[1]], top); }
  else if (y1 < vy) { const a = tw(x0, y1), b = tw(x1, y1); poly(L, [x0, y1, x1, y1, b[0], b[1], a[0], a[1]], top); }
  if (x1 < vx) { const a = tw(x1, y0), b = tw(x1, y1); poly(L, [x1, y0, x1, y1, b[0], b[1], a[0], a[1]], side); }
  else if (x0 > vx) { const a = tw(x0, y0), b = tw(x0, y1); poly(L, [x0, y0, x0, y1, b[0], b[1], a[0], a[1]], side); }
  L.rect(x0, y0, x1, y1, front);
}

/** A seam running from (x,y) toward the vanishing point for `len` pixels. */
export function radial(ctx: Ctx, x: number, y: number, len: number, c: number, onto = true): void {
  const [vx, vy] = vanish(ctx);
  const d = Math.hypot(vx - x, vy - y) || 1;
  ctx.L.line(x, y, x + ((vx - x) / d) * len, y + ((vy - y) / d) * len, 1, c, onto);
}

/** A dithered contact shadow under a raised edge: darkest at the edge, fading over `rows`. */
export function shadow(L: Layer, x0: number, x1: number, y: number, rows: number, dark: number, strength = 0.9): void {
  for (let r = 0; r < rows; r++)
    for (let x = Math.max(0, Math.round(x0)); x < Math.min(L.w, Math.round(x1)); x++) {
      const yy = Math.round(y) + r, i = yy * L.w + x;
      if (yy < 0 || yy >= L.h || !L.px[i]) continue;
      if (BAYER4[((yy & 3) << 2) | (x & 3)] < strength * (1 - r / rows)) L.px[i] = mix(L.px[i], dark, 0.55);
    }
}

/**
 * Depth faces on the far structure: pixels of the frame that border the glass on the
 * side facing the vanishing point are the lit inner face of the pillar, bow or sill,
 * with a dark seam between it and the front face.
 */
export function pillarFaces(ctx: Ctx, arr: Uint32Array): void {
  const { W, H, R, TRIM, dist } = ctx;
  const [vx, vy] = vanish(ctx);
  const lit = mix(R[3], TRIM, 0.35), seam = mix(R[0], hex(0x000000), 0.3);
  const glassAt = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H ? false : arr[y * W + x] === 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!arr[i] || dist[i] > 14) continue;
      const dx = x < vx ? 1 : -1, dy = y < vy ? 1 : -1;
      let face = 0;
      for (let k = 2; k <= 3; k++) if (glassAt(x + dx * k, y) || glassAt(x, y + dy * k)) { face = k; break; }
      if (face) arr[i] = mix(arr[i], lit, 0.42 + (3 - face) * 0.12);
      else if (glassAt(x + dx * 4, y) || glassAt(x, y + dy * 4)) arr[i] = mix(arr[i], seam, 0.55);
    }
}

/**
 * The ship's own bow seen through the glass: a foreshortened strip of hull rising from
 * the bottom of the window, panel seams running to the vanishing point.
 */
export function nose(ctx: Ctx, widthF: number, heightF: number, ySillIn = 0): number {
  const { L, W, R, TRIM, st } = ctx;
  const [vx, vy] = vanish(ctx);
  const cx = Math.round(vx), sx = cx - Math.round(W * 0.03);
  let yTop = 0, ySill = 0;
  for (let y = 0; y < ctx.H; y++) if (!L.get(sx, y)) { yTop = y; break; }
  for (let y = ctx.H - 1; y > 0; y--) if (!L.get(sx, y)) { ySill = y + 1; break; }
  if (ySill <= yTop) ySill = Math.round(ctx.win.sill);
  if (ySillIn > 0) ySill = ySillIn;
  const hn = Math.max(5, Math.round((ySill - yTop) * heightF)), wb = W * widthF;
  const hull = mix(R[1], R[2], 0.45), hullDark = mix(R[1], R[0], 0.45);
  let count = 0;
  for (let k = 0; k < hn; k++) {
    const t = k / hn, y = ySill - 1 - k;
    // The bow narrows quickly (a rounded wedge) and its colour goes lighter and greyer with distance.
    const half = (wb / 2) * (1 - t * 0.8) * (1 - t * t * 0.3);
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      if (L.get(x, y) !== 0) continue;
      const u = (x - cx) / half;
      let c = u < -0.2 ? hullDark : hull;
      if (Math.abs(u) < 0.12) c = mix(hull, R[3], 0.5);
      if (Math.abs(Math.abs(u) - 1) < 1.6 / Math.max(2, half)) c = mix(R[3], TRIM, 0.4);
      const q = ((x - vx) / Math.max(8, y - vy)) * 9;
      if (Math.abs(q - Math.round(q)) * Math.max(8, y - vy) < 0.5 && Math.abs(u) > 0.15) c = mix(c, R[0], 0.55);
      if (k % 5 === 4) c = mix(c, R[0], 0.3);
      if (k === hn - 1 || k === 0 || Math.abs(Math.abs(u) - 1) < 0.9 / Math.max(2, half)) c = mix(c, R[0], 0.5);
      c = mix(c, hex(0x8898b8), 0.1 + t * 0.2);
      L.px[y * W + x] = c;
      count++;
    }
  }
  if (st.motif === 'slit' || st.motif === 'rivet') {
    // Armoured plates get a pair of gun barrels along the bow.
    for (const s of [-1, 1]) for (let k = 2; k < hn; k++) L.on(cx + s * wb * 0.33 * (1 - k / hn * 0.3), ySill - 1 - k, R[0]);
  }
  void vy; void h32;
  return count;
}

/** Atmospheric depth: mix a layer toward a haze colour (far) or toward shadow (near). */
export function haze(arr: Uint32Array, k: number, color: number): void {
  for (let i = 0; i < arr.length; i++) if (arr[i]) arr[i] = mix(arr[i], color, k);
}
