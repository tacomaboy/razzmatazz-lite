/**
 * A pad's buttons as little pictures inside the 3x5 font (docs/controllers.md): a token character in
 * text (`glyph(id)`) draws the button's icon in place, in the colours and shapes of the pad in hand
 * (Xbox letters by default, PlayStation shapes, Nintendo letters). Each token is followed by filler
 * characters so that it takes whole letter cells: `text.length * 4` (and textWidth) still measure it,
 * and centring, wrapping and right-aligning work unchanged. Icons are 7 pixels tall, one above and one
 * below the letters' 5, so they fit any line the font is set on.
 */
import type { FrameBuffer } from '../render/framebuffer';
import { hex } from '../render/color';
import { glyphBits, setTokenDrawer, TOKEN_BASE, TOKEN_FILL } from './font';
import type { PadKind } from '../core/gamepad';

/** The icons: the standard layout's buttons 0..15, then the d-pad and sticks drawn as wholes. */
export const G = {
  A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, L3: 10, R3: 11,
  UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15, DPAD: 16, DPAD_UD: 17, DPAD_LR: 18, LS: 19, RS: 20,
} as const;
export type GlyphId = number;

/** How many letter cells each icon takes (its width is cells * 4 - 1). */
export function glyphCells(id: GlyphId): number {
  return id >= 4 && id <= 7 ? 3 : 2;
}
/** The token for an icon, with its fillers. */
export function glyph(id: GlyphId): string {
  return String.fromCharCode(TOKEN_BASE + id) + String.fromCharCode(TOKEN_FILL).repeat(glyphCells(id) - 1);
}
/** Text without its icons (the tokens out, for logs and tests). */
export function stripGlyphs(s: string): string {
  return s.replace(/[\uE000-\uE0FF]/g, '');
}
/** The icons in a string, in order. */
export function glyphsIn(s: string): GlyphId[] {
  const out: GlyphId[] = [];
  for (const ch of s) { const c = ch.charCodeAt(0); if (c >= TOKEN_BASE && c < TOKEN_FILL) out.push(c - TOKEN_BASE); }
  return out;
}

let kind: PadKind = 'xbox';
/** Which pad's pictures to draw (main.ts: the pad last pressed). */
export function setGlyphKind(k: PadKind): void { kind = k; }
export function glyphKind(): PadKind { return kind; }

/** A face button's name on this kind of pad (south, east, west, north). */
export function faceName(id: GlyphId, k: PadKind = kind): string {
  if (k === 'ps') return ['CROSS', 'CIRCLE', 'SQUARE', 'TRIANGLE'][id] ?? '';
  if (k === 'nintendo') return ['B', 'A', 'Y', 'X'][id] ?? '';
  return ['A', 'B', 'X', 'Y'][id] ?? '';
}
/** Any icon's name in words (the options page, the docs). */
export function glyphName(id: GlyphId, k: PadKind = kind): string {
  if (id <= 3) return faceName(id, k);
  const sh = k === 'ps' ? ['L1', 'R1', 'L2', 'R2'] : k === 'nintendo' ? ['L', 'R', 'ZL', 'ZR'] : ['LB', 'RB', 'LT', 'RT'];
  if (id <= 7) return sh[id - 4];
  if (id === G.BACK) return k === 'ps' ? 'SHARE' : k === 'nintendo' ? 'MINUS' : 'VIEW';
  if (id === G.START) return k === 'ps' ? 'OPTIONS' : k === 'nintendo' ? 'PLUS' : 'MENU';
  return ['L3', 'R3', 'UP', 'DOWN', 'LEFT', 'RIGHT', 'D-PAD', 'D-PAD UP/DOWN', 'D-PAD LEFT/RIGHT', 'LEFT STICK', 'RIGHT STICK'][id - 10] ?? '';
}

const DARK = hex(0x14161e), RIM = hex(0x05060a);
const GREY = hex(0xa8b0c0), DIM = hex(0x5c6272), LIT = hex(0xf4f6fa);
const XBOX = [hex(0x62c85a), hex(0xe8584e), hex(0x4a8ef0), hex(0xf2c230)];
const PS = [hex(0x8cb4f4), hex(0xff6e6e), hex(0xec8ede), hex(0x4fd6a8)];
const NIN = hex(0xdfe3ea);

// 7x7 masks, rows top first.
const DISC = ['..xxx..', '.xxxxx.', 'xxxxxxx', 'xxxxxxx', 'xxxxxxx', '.xxxxx.', '..xxx..'];
const RING = ['..xxx..', '.x...x.', 'x.....x', 'x.....x', 'x.....x', '.x...x.', '..xxx..'];
const PAD7 = ['.xxxxx.', 'xxxxxxx', 'xxxxxxx', 'xxxxxxx', 'xxxxxxx', 'xxxxxxx', '.xxxxx.'];
// 5x5 shapes for the PlayStation face buttons and the BACK / START pictures.
const SHAPES: Record<string, string[]> = {
  cross: ['x...x', '.x.x.', '..x..', '.x.x.', 'x...x'],
  circle: ['.xxx.', 'x...x', 'x...x', 'x...x', '.xxx.'],
  square: ['xxxxx', 'x...x', 'x...x', 'x...x', 'xxxxx'],
  triangle: ['..x..', '.x.x.', '.x.x.', 'x...x', 'xxxxx'],
  menu: ['.....', 'xxxxx', '.....', 'xxxxx', '.....'],
  menu3: ['xxxxx', '.....', 'xxxxx', '.....', 'xxxxx'],
  view: ['xxx..', 'x.xxx', 'xxx.x', '..x.x', '..xxx'],
  plus: ['.....', '..x..', '.xxx.', '..x..', '.....'],
  minus: ['.....', '.....', '.xxx.', '.....', '.....'],
};
// The d-pad: a cross; each arm is the cells it lights.
const CROSS = ['..xxx..', '..xxx..', 'xxxxxxx', 'xxx.xxx', 'xxxxxxx', '..xxx..', '..xxx..'];
const ARM = (r: number, c: number): number => (r < 2 ? 0 : r > 4 ? 2 : c < 2 ? 3 : c > 4 ? 1 : -1);

function put(fb: FrameBuffer, x: number, y: number, s: number, color: number): void {
  const W = fb.width, H = fb.height, px = fb.color;
  for (let dy = 0; dy < s; dy++) {
    const yy = y + dy;
    if (yy < 0 || yy >= H) continue;
    for (let dx = 0; dx < s; dx++) { const xx = x + dx; if (xx >= 0 && xx < W) px[yy * W + xx] = color; }
  }
}
function mask(fb: FrameBuffer, m: string[], x: number, y: number, s: number, color: number | ((r: number, c: number) => number)): void {
  for (let r = 0; r < m.length; r++)
    for (let c = 0; c < m[r].length; c++)
      if (m[r][c] === 'x') put(fb, x + c * s, y + r * s, s, typeof color === 'number' ? color : color(r, c));
}
function letters(fb: FrameBuffer, text: string, x: number, y: number, s: number, color: number): void {
  for (let n = 0; n < text.length; n++) {
    const bits = glyphBits(text[n]);
    for (let r = 0; r < 5; r++)
      for (let c = 0; c < 3; c++) if ((bits >> (14 - r * 3 - c)) & 1) put(fb, x + (n * 4 + c) * s, y + r * s, s, color);
  }
}
/** A dark outline one pixel round a mask, so an icon reads over anything. */
function outline(fb: FrameBuffer, m: string[], x: number, y: number, s: number): void {
  const at = (r: number, c: number): boolean => r >= 0 && r < m.length && c >= 0 && c < m[r].length && m[r][c] === 'x';
  for (let r = -1; r <= m.length; r++)
    for (let c = -1; c <= (m[0]?.length ?? 0); c++)
      if (!at(r, c) && (at(r - 1, c) || at(r + 1, c) || at(r, c - 1) || at(r, c + 1))) put(fb, x + c * s, y + r * s, s, RIM);
}

/** Draw icon `id` with its letter cells' top-left at (x, y) (the letters' top; the icon starts a pixel above). */
export function drawGlyph(fb: FrameBuffer, id: GlyphId, x: number, y: number, s = 1, k: PadKind = kind): void {
  const top = y - s;
  if (id <= 3) {
    outline(fb, DISC, x, top, s);
    if (k === 'ps') {
      mask(fb, DISC, x, top, s, DARK);
      mask(fb, SHAPES[['cross', 'circle', 'square', 'triangle'][id]], x + s, top + s, s, PS[id]);
    } else if (k === 'nintendo') {
      mask(fb, DISC, x, top, s, NIN);
      letters(fb, faceName(id, k), x + 2 * s, top + s, s, DARK);
    } else {
      mask(fb, DISC, x, top, s, XBOX[id]);
      letters(fb, faceName(id, k), x + 2 * s, top + s, s, DARK);
    }
    return;
  }
  if (id <= 7) {
    // A shoulder: a pill 11 wide, the bumpers squarer on top, the triggers rounder.
    const w = 11, name = glyphName(id, k);
    const pill = Array.from({ length: 7 }, (_, r) => Array.from({ length: w }, (_, c) => ((r === 0 || r === 6) && (c === 0 || c === w - 1)) || (id >= 6 && r === 0 && (c === 1 || c === w - 2)) ? '.' : 'x').join(''));
    outline(fb, pill, x, top, s);
    mask(fb, pill, x, top, s, GREY);
    letters(fb, name, x + Math.floor((w - (name.length * 4 - 1)) / 2) * s, top + s, s, DARK);
    return;
  }
  if (id === G.BACK || id === G.START) {
    const shape = k === 'nintendo' ? (id === G.START ? 'plus' : 'minus') : id === G.START ? (k === 'ps' ? 'menu3' : 'menu') : 'view';
    outline(fb, PAD7, x, top, s);
    mask(fb, PAD7, x, top, s, GREY);
    mask(fb, SHAPES[shape], x + s, top + s, s, DARK);
    return;
  }
  if (id === G.L3 || id === G.R3 || id === G.LS || id === G.RS) {
    const click = id === G.L3 || id === G.R3, l = id === G.L3 || id === G.LS ? 'L' : 'R';
    outline(fb, DISC, x, top, s);
    mask(fb, DISC, x, top, s, click ? GREY : DARK);
    if (!click) mask(fb, RING, x, top, s, GREY);
    letters(fb, l, x + 2 * s, top + s, s, click ? DARK : LIT);
    return;
  }
  // The d-pad, its pressed arm(s) lit.
  const lit = (a: number): boolean =>
    id === G.DPAD ? a >= 0 : id === G.DPAD_UD ? a === 0 || a === 2 : id === G.DPAD_LR ? a === 1 || a === 3 : false;
  const one = id >= G.UP && id <= G.RIGHT ? [0, 2, 3, 1][id - G.UP] : -2;
  outline(fb, CROSS, x, top, s);
  // (One way lit: the others go darker, so the lit arm reads at 1x.)
  const dark = one >= 0 ? hex(0x3a3f4e) : DIM;
  mask(fb, CROSS, x, top, s, (r, c) => { const a = ARM(r, c); return a === one || lit(a) ? LIT : dark; });
}

setTokenDrawer((fb, code, x, y, s) => drawGlyph(fb, code - TOKEN_BASE, x, y, s));

// ---- on the sharp text layer (the title and pause menus draw with the canvas's own text) ----------------

const iconCache = new Map<string, HTMLCanvasElement>();
/** An icon drawn once at 1x into a little canvas of its own (transparent round it). */
function iconCanvas(id: GlyphId, k: PadKind): HTMLCanvasElement {
  const key = `${k}:${id}`;
  let c = iconCache.get(key);
  if (c) return c;
  const w = glyphCells(id) * 4 + 1, h = 9;
  const img = new ImageData(w, h);
  const fb = { width: w, height: h, color: new Uint32Array(img.data.buffer) } as unknown as FrameBuffer;
  drawGlyph(fb, id, 1, 2, 1, k);
  c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d')!.putImageData(img, 0, 0);
  iconCache.set(key, c);
  return c;
}

/**
 * `fillText` that draws the icons in `text` as pictures (scaled so an icon is about as tall as a capital
 * letter and a half). Uses the context's font, fill and textAlign (left, center or right) as fillText would.
 */
export function fillGlyphText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth?: number): void {
  if (!/[\uE000-\uE0FE]/.test(text)) { if (maxWidth !== undefined) ctx.fillText(text, x, y, maxWidth); else ctx.fillText(text, x, y); return; }
  const px = parseFloat(/(\d+(?:\.\d+)?)px/.exec(ctx.font)?.[1] ?? '12');
  const k = (px * 1.05) / 7;
  const parts: (string | GlyphId)[] = [];
  let buf = '';
  for (const ch of text) {
    const c = ch.charCodeAt(0);
    if (c >= TOKEN_BASE && c < TOKEN_FILL) { if (buf) parts.push(buf); buf = ''; parts.push(c - TOKEN_BASE); }
    else if (c !== TOKEN_FILL) buf += ch;
  }
  if (buf) parts.push(buf);
  const widthOf = (p: string | GlyphId): number => (typeof p === 'string' ? ctx.measureText(p).width : (glyphCells(p) * 4 + 1) * k + px * 0.15);
  let total = 0;
  for (const p of parts) total += widthOf(p);
  const squeeze = maxWidth !== undefined && total > maxWidth ? maxWidth / total : 1;
  total *= squeeze;
  const align = ctx.textAlign;
  let cx = align === 'center' ? x - total / 2 : align === 'right' || align === 'end' ? x - total : x;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.imageSmoothingEnabled = false;
  const base = ctx.textBaseline;
  // Where the capitals sit for this baseline: the icon is centred on them.
  const mid = base === 'middle' ? y : base === 'top' || base === 'hanging' ? y + px * 0.38 : y - px * 0.36;
  for (const p of parts) {
    const w = widthOf(p) * squeeze;
    if (typeof p === 'string') ctx.fillText(p, cx, y, w + 0.5);
    else {
      const img = iconCanvas(p, kind);
      const iw = img.width * k * squeeze, ih = img.height * k;
      ctx.drawImage(img, Math.round(cx + px * 0.075), Math.round(mid - ih / 2 - k * 0.5), Math.round(iw), Math.round(ih));
    }
    cx += w;
  }
  ctx.restore();
}
