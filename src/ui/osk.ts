/**
 * The on-screen keyboard (docs/controllers.md): while a text field is being typed (a pilot name, a
 * session code, chat, the feedback form) and the pad is the device, a keyboard comes up that the pad
 * drives. The d-pad or left stick moves over the keys, A types the key, X rubs out, Y is a space, START
 * (or the DONE key) is Enter and B goes back as Esc. What it types arrives as typed text and keys, the
 * way a real keyboard's would, so the fields need nothing new.
 */
import type { FrameBuffer } from '../render/framebuffer';
import { hex } from '../render/color';
import { drawText, fillRect, shadeRect, textWidth } from './font';
import { G, glyph } from './glyphs';
import { B, type PadFrame } from '../core/gamepad';

export const OSK_ROWS = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL-', "ZXCVBNM.,'", '!?_:/@#()+'];
/** The last row's wide keys. */
export const OSK_WIDE = ['SPACE', 'DEL', 'DONE'] as const;
const KW = 13, KH = 11, GAP = 2;

/** Where its typing goes (core/input.ts). */
export interface OskSink {
  type(text: string): void;
  tapKey(code: string): void;
}

export class Osk {
  open = false;
  /** What the field is (shown over the keys). */
  label = '';
  row = 1;
  col = 0;

  show(label: string): void {
    if (!this.open) { this.row = 1; this.col = 0; }
    this.open = true;
    this.label = label;
  }
  hide(): void { this.open = false; }

  /** The key under the cursor. */
  current(): string {
    if (this.row < OSK_ROWS.length) return OSK_ROWS[this.row][this.col];
    return OSK_WIDE[Math.min(this.col, OSK_WIDE.length - 1)];
  }

  /** One pad frame (polled in 'osk' mode). */
  update(f: PadFrame, sink: OskSink): void {
    if (!this.open) return;
    const rows = OSK_ROWS.length + 1;
    if (f.nav === 0 || f.nav === 2) {
      const wasWide = this.row === OSK_ROWS.length;
      this.row = (this.row + (f.nav === 2 ? 1 : rows - 1)) % rows;
      const isWide = this.row === OSK_ROWS.length;
      // Into the wide row: the key under the column; out of it: that key's middle column.
      if (isWide && !wasWide) this.col = Math.min(2, Math.floor(this.col / 3.4));
      else if (wasWide && !isWide) this.col = [1, 5, 8][this.col] ?? 0;
    } else if (f.nav === 1 || f.nav === 3) {
      const n = this.row === OSK_ROWS.length ? OSK_WIDE.length : OSK_ROWS[this.row].length;
      this.col = (this.col + (f.nav === 1 ? 1 : n - 1)) % n;
    }
    for (const e of f.edges) {
      if (e === B.A) this.press(this.current(), sink);
      else if (e === B.X) sink.tapKey('Backspace');
      else if (e === B.Y) sink.type(' ');
      else if (e === B.START) sink.tapKey('Enter');
      else if (e === B.B) sink.tapKey('Escape');
      else if (e === B.LB) sink.tapKey('ArrowLeft');
      else if (e === B.RB) sink.tapKey('ArrowRight');
    }
  }

  private press(k: string, sink: OskSink): void {
    if (k === 'SPACE') sink.type(' ');
    else if (k === 'DEL') sink.tapKey('Backspace');
    else if (k === 'DONE') sink.tapKey('Enter');
    else sink.type(k);
  }

  /** The panel's size. */
  static size(): { w: number; h: number } {
    return { w: 10 * (KW + GAP) - GAP + 8, h: 12 + (OSK_ROWS.length + 1) * (KH + GAP) + 12 };
  }

  /** Draw it with its top-left at (x, y). */
  draw(fb: FrameBuffer, x: number, y: number): void {
    if (!this.open) return;
    const { w, h } = Osk.size();
    shadeRect(fb, x, y, w, h, hex(0x05060c));
    fillRect(fb, x, y, w, 1, hex(0x3a8fb7));
    fillRect(fb, x, y + h - 1, w, 1, hex(0x3a8fb7));
    drawText(fb, this.label.toUpperCase().slice(0, 20), x + 4, y + 4, hex(0x9fdcff));
    const ky = y + 12;
    for (let r = 0; r <= OSK_ROWS.length; r++) {
      const wide = r === OSK_ROWS.length;
      const keys: readonly string[] = wide ? OSK_WIDE : OSK_ROWS[r].split('');
      const kw = wide ? Math.floor((10 * (KW + GAP) - GAP - GAP * 2) / 3) : KW;
      for (let c = 0; c < keys.length; c++) {
        const kx = x + 4 + c * (kw + GAP), yy = ky + r * (KH + GAP);
        const on = this.row === r && this.col === c;
        fillRect(fb, kx, yy, kw, KH, on ? hex(0xf2c230) : hex(0x1c2233));
        if (!on) { fillRect(fb, kx, yy + KH - 1, kw, 1, hex(0x2c3448)); }
        const t = keys[c];
        drawText(fb, t, kx + Math.floor((kw - textWidth(t)) / 2), yy + 3, on ? hex(0x14161e) : hex(0xdfe6f2));
      }
    }
    const hint = `${glyph(G.X)} DEL ${glyph(G.Y)} SPACE ${glyph(G.START)} DONE ${glyph(G.B)} BACK`;
    drawText(fb, hint, x + Math.floor((w - textWidth(hint)) / 2), y + h - 10, hex(0x9aa4c8));
  }
}
