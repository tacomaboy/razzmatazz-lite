/**
 * Stills of the pad's prompts at the game's own size (480 x 270, saved 3x): the button pictures for each
 * kind of pad, prompts and hint lines as the game shows them by pad, the on-screen keyboard, the pad
 * help, the CONTROLLER page's pad picture, a toast and the pointer (docs/controllers.md).
 *
 *   npm run gallery:pads    (writes gallery/pads/*.png)
 */
import { savePng, saveManifest, type Shot } from './common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { hex } from '../../src/render/color';
import { drawText, fillRect, textWidth } from '../../src/ui/font';
import { G, drawGlyph, glyphName, setGlyphKind } from '../../src/ui/glyphs';
import { padText, setPromptDevice } from '../../src/ui/prompts';
import { drawHelp } from '../../src/ui/hud';
import { drawPadPicture } from '../../src/ui/padPicture';
import { PadLayer } from '../../src/ui/padLayer';
import { DEFAULT_BINDS, bindSwap, type PadKind } from '../../src/core/gamepad';

const W = 480, H = 270, SET = 'pads';
const shots: Shot[] = [];
const fb = new FrameBuffer();
fb.resize(W, H);

/** A busy space-ish backdrop: the glyphs must read over it. */
function backdrop(seed = 1): void {
  let r = seed * 9301 + 49297;
  const rnd = (): number => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const t = y / H, n = rnd();
      const c = n > 0.996 ? 0xffffff : n > 0.985 ? 0x8890b0 : ((Math.round(12 + 30 * t + 10 * Math.sin(x * 0.03)) << 16) | (Math.round(10 + 14 * t) << 8) | Math.round(40 + 40 * (1 - t)));
      fb.color[y * W + x] = hex(c);
    }
  // A planet's limb and a station's bright hull under the text.
  for (let y = 150; y < H; y++) for (let x = 0; x < W; x++) if ((x - 360) ** 2 + (y - 420) ** 2 < 260 ** 2) fb.color[y * W + x] = hex((x + y) % 7 < 3 ? 0x6a8a5a : 0x4c6a48);
  fillRect(fb, 40, 200, 140, 18, hex(0xb8bcc8));
}
const shot = (name: string, what: string, tags: Record<string, string> = {}): void => {
  savePng(SET, name, fb.color, W, H);
  shots.push({ name, what, tags });
};

// 1. Every picture, for each kind of pad.
{
  fillRect(fb, 0, 0, W, H, hex(0x0b1024));
  drawText(fb, 'PAD BUTTON PICTURES AT 1X (480 X 270)', 8, 6, hex(0xf2c230));
  const kinds: PadKind[] = ['xbox', 'ps', 'nintendo'];
  kinds.forEach((k, row) => {
    setGlyphKind(k);
    const y = 24 + row * 44;
    drawText(fb, k.toUpperCase(), 8, y, hex(0x9aa4c8));
    let x = 70;
    for (let id = 0; id <= 20; id++) {
      drawGlyph(fb, id, x, y, 1, k);
      const nm = glyphName(id, k).replace('D-PAD ', '').slice(0, 5);
      drawText(fb, nm, x, y + 9 + (id % 2) * 7, hex(0x6b7288));
      x += id >= 4 && id <= 7 ? 18 : 14;
      if (x > W - 20) { x = 70; }
    }
  });
  setGlyphKind('xbox');
  // Scaled 2x (the title cards) and over a bright ground.
  fillRect(fb, 8, 160, W - 16, 30, hex(0xd8dce6));
  for (let id = 0; id < 12; id++) drawGlyph(fb, id, 16 + id * 30, 168, 2, 'ps');
  drawText(fb, 'OVER A BRIGHT GROUND, AND AT 2X (PLAYSTATION)', 8, 194, hex(0x9aa4c8));
  shot('pads_glyphs', 'Every pad button picture for Xbox, PlayStation and Nintendo pads at the game\'s 1x pixel size, then PlayStation ones at 2x over a bright ground: they must read at 480x270.');
}

// 2. Prompts as flight and the port show them by pad.
for (const k of ['xbox', 'ps'] as PadKind[]) {
  backdrop(k === 'xbox' ? 1 : 2);
  setPromptDevice('pad', k, DEFAULT_BINDS);
  const lines: [string, 'menu' | 'flight' | 'deck'][] = [
    ['ENTER - DOCK AT HELIOS STATION', 'flight'], ['ENTER - BOARD THE CORSAIR', 'flight'], ['WING  READY (L)', 'flight'], ['Z SHIELD BURST', 'flight'],
    ['H - HELP', 'flight'], ['W/S CHOOSE   A/D CHANGE   ENTER SELECT   ESC BACK', 'menu'], ['CLICK OR W/S + D BUY / A SELL  SHIFT X10', 'menu'],
    ['ENTER REPAIR   F REFUEL', 'menu'], ['REPLY: 1-3, W/S + ENTER OR CLICK', 'menu'], ['ESC  SKIP', 'menu'], ['WASD MOVE  MOUSE AIM  LMB FIRE  E USE  C VIEW', 'deck'],
  ];
  lines.forEach(([l, ctx], i) => {
    const t = padText(l, ctx), y = 12 + i * 15;
    drawText(fb, l, 8, y, hex(0x6b7288), hex(0x05060a));
    drawText(fb, t, 250, y, hex(0xdfe6f2), hex(0x05060a));
  });
  // A prompt line as the HUD sets it, over the station's bright hull.
  const p = padText('ENTER - DOCK AT HELIOS STATION', 'flight');
  drawText(fb, p, 46, 205, hex(0xf2c230), hex(0x05060a));
  shot(`pads_prompts_${k}`, `Key hints (left, as the keyboard shows them) and the same lines by ${k} pad (right): buttons as pictures, mouse-only words gone. Bottom left: a dock prompt over a bright hull.`, { kind: k });
}

// 3. The same with a swapped map (FIRE on A, the prompt on RT): the prompts follow it.
{
  backdrop(3);
  const b = bindSwap(DEFAULT_BINDS, 'fire', 0);
  setPromptDevice('pad', 'xbox', b);
  ['ENTER - LAND AT KESTREL', 'LMB / SPACE', 'HOLD W + SHIFT', 'F'].forEach((l, i) => drawText(fb, `${l}  >  ${padText(l, 'flight')}`, 10, 20 + i * 14, hex(0xdfe6f2), hex(0x05060a)));
  shot('pads_prompts_swapped', 'With FIRE swapped onto A (and the prompt onto RT), the flight prompts show the swapped buttons.');
}

// 4. The on-screen keyboard over a menu.
{
  backdrop(4);
  setPromptDevice('pad', 'xbox', DEFAULT_BINDS);
  drawText(fb, 'JOIN A SESSION', (W - textWidth('JOIN A SESSION')) / 2, 30, hex(0xf2c230));
  drawText(fb, 'CODE   K7Q_..', 190, 60, hex(0xdfe6f2));
  const layer = new PadLayer();
  layer.osk.show('SESSION CODE');
  layer.osk.row = 2; layer.osk.col = 4;
  layer.drawInto(fb, 0);
  shot('pads_keyboard', 'The on-screen keyboard (a session code being typed by pad): the key under the cursor lit, its buttons hinted along the bottom.');
  setGlyphKind('ps');
  backdrop(5);
  layer.osk.row = 5; layer.osk.col = 2;
  layer.drawInto(fb, 0);
  shot('pads_keyboard_ps', 'The keyboard by a PlayStation pad, on the DONE key: the hint row shows the PlayStation shapes.');
  setGlyphKind('xbox');
}

// 5. The help by pad.
{
  backdrop(6);
  setPromptDevice('pad', 'xbox', DEFAULT_BINDS);
  // Every page by an Xbox pad (the map changed after the first real-pad play), and the first by a Nintendo pad.
  for (const [i, k] of ([[0, 'xbox'], [1, 'xbox'], [2, 'xbox'], [3, 'xbox'], [4, 'xbox'], [0, 'nintendo']] as [number, PadKind][])) {
    setGlyphKind(k);
    drawHelp(fb, i, true);
    shot(`pads_help_${i}_${k}`, `The help (BACK held) by ${k} pad, page ${i + 1}: each row a pad button picture.`, { kind: k });
  }
  setGlyphKind('xbox');
}

// 6. OPTIONS > CONTROLLER's pad picture, for each kind.
{
  fillRect(fb, 0, 0, W, H, hex(0x10081e));
  (['xbox', 'ps', 'nintendo'] as PadKind[]).forEach((k, i) => {
    setGlyphKind(k);
    drawPadPicture(fb, 6 + i * 158, 30, k === 'ps' ? bindSwap(DEFAULT_BINDS, 'missile', 3) : DEFAULT_BINDS, k);
    drawText(fb, k.toUpperCase(), 10 + i * 158, 12, hex(0xf2c230));
  });
  setGlyphKind('xbox');
  shot('pads_controller_page', 'The CONTROLLER page\'s pad picture for Xbox, PlayStation (with MISSILE swapped onto TRIANGLE) and Nintendo pads, with the legend of what each button does.');
}

// 7. A toast and the pointer over a button.
{
  backdrop(7);
  const layer = new PadLayer();
  layer.toast('XBOX WIRELESS CONTROLLER CONNECTED');
  layer.toast('PLAYSTATION PAD DISCONNECTED');
  fillRect(fb, 200, 120, 60, 12, hex(0x2a3460));
  drawText(fb, 'PAINT', 220, 124, hex(0xdfe6f2));
  layer.pointer.on = true; layer.pointer.x = 226; layer.pointer.y = 126;
  layer.drawInto(fb, 0);
  shot('pads_toast_pointer', 'Two toasts at the top (a pad connected, another gone) and the pad\'s pointer over a click-only button.');
}

saveManifest(SET, shots);
console.log(`${shots.length} stills in gallery/${SET}`);
