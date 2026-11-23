/**
 * What a pad adds over every screen (docs/controllers.md): the toasts when a pad comes or goes, the
 * on-screen keyboard and the pointer. Drawn last in each frame onto the sharp text layer (main.ts's
 * drawTurn), from a framebuffer-sized buffer of its own scaled up like the game's pixels, so it sits
 * over the title and pause menus' text as well as the game.
 */
import { FrameBuffer } from '../render/framebuffer';
import { hex } from '../render/color';
import { drawText, shadeRect, textWidth, fillRect } from './font';
import { Osk } from './osk';
import { PadPointer } from './padPointer';
import { PadReader } from '../core/gamepad';
import { Rumble } from '../core/rumble';

export class PadLayer {
  reader = new PadReader();
  rumble = new Rumble();
  osk = new Osk();
  pointer = new PadPointer();
  private toasts: { text: string; left: number }[] = [];
  private buf = new FrameBuffer();
  private canvas: HTMLCanvasElement | null = null;
  private last = 0;

  toast(text: string, seconds = 3): void {
    this.toasts = this.toasts.filter((t) => t.text !== text);
    this.toasts.push({ text, left: seconds });
    if (this.toasts.length > 3) this.toasts.shift();
  }

  /** What there is to draw this frame. */
  busy(): boolean { return this.toasts.length > 0 || this.osk.open || this.pointer.on; }

  /** Draw the layer into a framebuffer-sized buffer (also the stills' way in). */
  drawInto(fb: FrameBuffer, dt: number): void {
    const W = fb.width, H = fb.height;
    let y = 4;
    for (const t of this.toasts) {
      t.left -= dt;
      const text = t.text;
      const w = textWidth(text) + 10;
      shadeRect(fb, Math.floor((W - w) / 2), y, w, 11, hex(0x05060c));
      fillRect(fb, Math.floor((W - w) / 2), y + 10, w, 1, hex(0x3a8fb7));
      drawText(fb, text, Math.floor((W - w) / 2) + 5, y + 3, hex(0xdfe6f2));
      y += 14;
    }
    this.toasts = this.toasts.filter((t) => t.left > 0);
    if (this.osk.open) {
      const s = Osk.size();
      this.osk.draw(fb, Math.floor((W - s.w) / 2), H - s.h - 4);
    }
    this.pointer.draw(fb);
  }

  /** Over the frame, on the text layer `ctx` (device pixels; `scale` device pixels a game pixel). */
  present(ctx: CanvasRenderingContext2D, w: number, h: number, scale: number): void {
    const t = performance.now(), dt = Math.min(0.1, Math.max(0, (t - this.last) / 1000));
    this.last = t;
    if (!this.busy()) return;
    const b = this.buf;
    b.resize(w, h);
    b.color.fill(0);
    this.drawInto(b, dt);
    if (!this.canvas) this.canvas = document.createElement('canvas');
    const c = this.canvas;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    c.getContext('2d')!.putImageData(b.image, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(c, 0, 0, w * scale, h * scale);
    ctx.restore();
  }
}
