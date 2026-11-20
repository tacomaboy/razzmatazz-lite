/**
 * Tiny 3x5 bitmap font rendered straight into the framebuffer, so HUD text is
 * made of the same crisp pixels as the world. Lowercase maps to uppercase.
 */
import type { FrameBuffer } from '../render/framebuffer';

// Each glyph: 5 rows of 3 bits, top row first ("1" = ink).
const SRC: Record<string, string> = {
  A: '010 101 111 101 101', B: '110 101 110 101 110', C: '011 100 100 100 011', D: '110 101 101 101 110',
  E: '111 100 110 100 111', F: '111 100 110 100 100', G: '011 100 101 101 011', H: '101 101 111 101 101',
  I: '111 010 010 010 111', J: '001 001 001 101 010', K: '101 101 110 101 101', L: '100 100 100 100 111',
  M: '101 111 111 101 101', N: '110 101 101 101 101', O: '010 101 101 101 010', P: '110 101 110 100 100',
  Q: '010 101 101 110 011', R: '110 101 110 101 101', S: '011 100 010 001 110', T: '111 010 010 010 010',
  U: '101 101 101 101 111', V: '101 101 101 101 010', W: '101 101 111 111 101', X: '101 101 010 101 101',
  Y: '101 101 010 010 010', Z: '111 001 010 100 111',
  '0': '111 101 101 101 111', '1': '010 110 010 010 111', '2': '110 001 010 100 111', '3': '110 001 010 001 110',
  '4': '101 101 111 001 001', '5': '111 100 110 001 110', '6': '011 100 111 101 111', '7': '111 001 010 010 010',
  '8': '111 101 111 101 111', '9': '111 101 111 001 110',
  '.': '000 000 000 000 010', ',': '000 000 000 010 100', ':': '000 010 000 010 000', ';': '000 010 000 010 100',
  '-': '000 000 111 000 000', '+': '000 010 111 010 000', '/': '001 001 010 100 100', '%': '101 001 010 100 101',
  '!': '010 010 010 000 010', '?': '110 001 010 000 010', '(': '010 100 100 100 010', ')': '010 001 001 001 010',
  '[': '110 100 100 100 110', ']': '011 001 001 001 011', "'": '010 010 000 000 000', '=': '000 111 000 111 000',
  '>': '100 010 001 010 100', '<': '001 010 100 010 001', _: '000 000 000 000 111', '#': '101 111 101 111 101',
  '*': '101 010 101 000 000', '"': '101 101 000 000 000', '|': '010 010 010 010 010', '^': '010 101 000 000 000',
  ' ': '000 000 000 000 000',
};

const GLYPH = new Map<string, number>();
for (const [ch, rows] of Object.entries(SRC)) GLYPH.set(ch, parseInt(rows.replace(/ /g, ''), 2));

export const GLYPH_W = 3;
export const GLYPH_H = 5;
export const ADVANCE = 4;

export function textWidth(text: string): number {
  return text.length > 0 ? text.length * ADVANCE - 1 : 0;
}

/**
 * Draw text with its top-left at (x, y). `shadow` (if given) is drawn one pixel
 * down-right first for legibility over busy terrain.
 */
export function drawText(fb: FrameBuffer, text: string, x: number, y: number, color: number, shadow?: number): void {
  if (shadow !== undefined) drawRaw(fb, text, x + 1, y + 1, shadow, 1);
  drawRaw(fb, text, x, y, color, 1);
}

/** Text with every font pixel drawn as a `scale` x `scale` block (title cards). */
export function drawTextScaled(fb: FrameBuffer, text: string, x: number, y: number, color: number, scale: number, shadow?: number): void {
  if (shadow !== undefined) drawRaw(fb, text, x + scale, y + scale, shadow, scale);
  drawRaw(fb, text, x, y, color, scale);
}

function drawRaw(fb: FrameBuffer, text: string, x: number, y: number, color: number, s: number): void {
  const W = fb.width, H = fb.height, px = fb.color;
  x = Math.round(x);
  y = Math.round(y);
  for (let n = 0; n < text.length; n++) {
    const bits = GLYPH.get(text[n].toUpperCase()) ?? GLYPH.get('?')!;
    const gx = x + n * ADVANCE * s;
    for (let r = 0; r < 5; r++)
      for (let c = 0; c < 3; c++) {
        if (!((bits >> (14 - r * 3 - c)) & 1)) continue;
        for (let dy = 0; dy < s; dy++) {
          const yy = y + r * s + dy;
          if (yy < 0 || yy >= H) continue;
          for (let dx = 0; dx < s; dx++) {
            const xx = gx + c * s + dx;
            if (xx >= 0 && xx < W) px[yy * W + xx] = color;
          }
        }
      }
  }
}

/** Filled rectangle (screen space, no depth). */
export function fillRect(fb: FrameBuffer, x: number, y: number, w: number, h: number, color: number): void {
  const W = fb.width, H = fb.height, px = fb.color;
  let x0 = Math.round(x), y0 = Math.round(y);
  let x1 = x0 + Math.round(w), y1 = y0 + Math.round(h);
  if (x0 < 0) x0 = 0;
  if (y0 < 0) y0 = 0;
  if (x1 > W) x1 = W;
  if (y1 > H) y1 = H;
  for (let yy = y0; yy < y1; yy++) px.fill(color, yy * W + x0, yy * W + x1);
}

/** Darken a rectangle (50% ordered checker toward `color`) for translucent panels. */
export function shadeRect(fb: FrameBuffer, x: number, y: number, w: number, h: number, color: number): void {
  const W = fb.width, H = fb.height, px = fb.color;
  let x0 = Math.round(x), y0 = Math.round(y);
  let x1 = x0 + Math.round(w), y1 = y0 + Math.round(h);
  if (x0 < 0) x0 = 0;
  if (y0 < 0) y0 = 0;
  if (x1 > W) x1 = W;
  if (y1 > H) y1 = H;
  for (let yy = y0; yy < y1; yy++)
    for (let xx = x0 + ((yy + x0) & 1); xx < x1; xx += 2) px[yy * W + xx] = color;
}
