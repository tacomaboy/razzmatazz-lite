import type { FrameBuffer } from '../render/framebuffer';
import type { PromptMode } from '../game/tutorial';
import { hex, PAL } from '../render/color';
import { drawText, fillRect, shadeRect, textWidth } from './font';
import { border, region } from './menus';

export function drawCommandConfirm(fb: FrameBuffer, shipName: string, sale: number, mode: PromptMode = 'keys'): void {
  const w = 180, h = 78;
  const x = (fb.width - w) >> 1, y = (fb.height - h) >> 1;
  const gold = hex(PAL.gold), white = hex(PAL.white), cyan = hex(PAL.cyan);
  const center = (line: string, dy: number, color: number): void => {
    drawText(fb, line, x + ((w - textWidth(line)) >> 1), y + dy, color);
  };
  shadeRect(fb, 0, 0, fb.width, fb.height, hex(PAL.ink));
  fillRect(fb, x, y, w, h, hex(PAL.panel));
  border(fb, x, y, w, h, gold);
  center('TAKE COMMAND', 7, gold);
  center('THIS WILL REMOVE YOUR PREVIOUS SHIP.', 19, white);
  center('ARE YOU SURE?', 27, white);
  center(`${shipName.toUpperCase()} SELLS FOR ${sale} CR`, 39, cyan);
  const yes = mode === 'pad' ? 'YES [A]' : mode === 'keys' ? 'YES [Y/ENTER]' : 'YES';
  const no = mode === 'pad' ? 'NO [B]' : mode === 'keys' ? 'NO [N/ESC]' : 'NO';
  for (const [id, label, dx, tone] of [['command:yes', yes, 21, gold], ['command:no', no, 99, cyan]] as const) {
    const bx = x + dx, by = y + 51, bw = 60, bh = 20;
    const hot = region(bx, by, bw, bh, id);
    fillRect(fb, bx, by, bw, bh, hex(hot ? 0x3a4470 : 0x161a2c));
    border(fb, bx, by, bw, bh, tone);
    drawText(fb, label, bx + ((bw - textWidth(label)) >> 1), by + 7, hot ? white : tone);
  }
}
