/**
 * The pad drawn with its buttons (OPTIONS > CONTROLLER > BUTTONS, docs/controllers.md): a pad's body in
 * the game's pixels, each button's picture where it sits on the pad in hand (the sticks and d-pad change
 * places on a PlayStation pad), and under it what each button does in flight with the map as it stands.
 */
import type { FrameBuffer } from '../render/framebuffer';
import { hex } from '../render/color';
import { drawText } from './font';
import { G, drawGlyph, glyph } from './glyphs';
import { PAD_ACTIONS, type PadBinds, type PadKind } from '../core/gamepad';

/** The picture's size in game pixels. */
export const PAD_PIC_W = 150, PAD_PIC_H = 161;

const BODY = hex(0x2c3142), EDGE = hex(0x05060a), LIGHT = hex(0x454c62), INK = hex(0xdfe6f2), DIM = hex(0x9aa4c8);
const SHORT: Record<string, string> = { fire: 'FIRE', boost: 'BOOST', missile: 'MISSILE', special: 'SPECIAL', use: 'PROMPT', view: 'VIEW', camL: 'CAMERA L', camR: 'CAMERA R' };

function inBody(x: number, y: number): boolean {
  // A wide rounded body and two grips hanging under it (pad-local pixels, 0..100 x 0..56).
  const dx = Math.max(0, Math.abs(x - 50) - 30), dy = Math.max(0, Math.abs(y - 22) - 6);
  if (dx * dx + dy * dy <= 13 * 13 && y >= 9) return true;
  for (const gx of [24, 76]) if ((x - gx) ** 2 / 15 ** 2 + (y - 40) ** 2 / 15 ** 2 <= 1) return true;
  return false;
}

/** Draw the pad and its legend with the top-left at (x, y). */
export function drawPadPicture(fb: FrameBuffer, x: number, y: number, binds: PadBinds, kind: PadKind): void {
  const ox = x + 25, oy = y + 18;
  const W = fb.width, H = fb.height, px = fb.color;
  const put = (xx: number, yy: number, c: number): void => { if (xx >= 0 && yy >= 0 && xx < W && yy < H) px[yy * W + xx] = c; };
  for (let j = -1; j < 58; j++)
    for (let i = -1; i < 102; i++) {
      const on = inBody(i, j);
      if (on) put(ox + i, oy + j, j < 13 && inBody(i, j - 2) && !inBody(i, j - 3) ? LIGHT : BODY);
      else if (inBody(i - 1, j) || inBody(i + 1, j) || inBody(i, j - 1) || inBody(i, j + 1)) put(ox + i, oy + j, EDGE);
    }
  // The shoulders over the body: triggers on top, bumpers under them.
  drawGlyph(fb, G.LT, ox + 8, oy - 15, 1, kind);
  drawGlyph(fb, G.LB, ox + 8, oy - 6, 1, kind);
  drawGlyph(fb, G.RT, ox + 81, oy - 15, 1, kind);
  drawGlyph(fb, G.RB, ox + 81, oy - 6, 1, kind);
  // Sticks and d-pad: an Xbox or Nintendo pad has the left stick high; a PlayStation pad the d-pad.
  const ps = kind === 'ps';
  drawGlyph(fb, ps ? G.DPAD : G.LS, ox + 18, oy + 17, 1, kind);
  drawGlyph(fb, ps ? G.LS : G.DPAD, ox + 32, oy + 30, 1, kind);
  drawGlyph(fb, G.RS, ox + 61, oy + 30, 1, kind);
  drawGlyph(fb, G.BACK, ox + 39, oy + 15, 1, kind);
  drawGlyph(fb, G.START, ox + 54, oy + 15, 1, kind);
  // The face buttons in their diamond.
  drawGlyph(fb, G.Y, ox + 72, oy + 12, 1, kind);
  drawGlyph(fb, G.X, ox + 65, oy + 19, 1, kind);
  drawGlyph(fb, G.B, ox + 79, oy + 19, 1, kind);
  drawGlyph(fb, G.A, ox + 72, oy + 26, 1, kind);
  // The legend: the swappable actions, then the fixed ones.
  const rows: [string, string][] = PAD_ACTIONS.map((a) => [glyph(binds[a]), SHORT[a]]);
  rows.push([glyph(G.LS), 'FLY/JINK'], [glyph(G.RS), 'AIM'], [glyph(G.UP), 'FAST 180'], [glyph(G.DPAD_LR), 'ROLL'],
    [glyph(G.DOWN), 'KICK'], [glyph(G.L3), 'JOURNAL'], [glyph(G.R3), 'TARGET'], [glyph(G.BACK), 'MAP/HELP'], [glyph(G.START), 'PAUSE']);
  const ly = oy + 60;
  rows.forEach(([g, t], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const lx = x + 4 + col * 76, yy = ly + row * 9;
    drawText(fb, g, lx, yy, INK);
    drawText(fb, t, lx + 14, yy, i < PAD_ACTIONS.length ? INK : DIM);
  });
}
