/**
 * The pad's pointer (docs/controllers.md): only on the screens with targets only a click reaches (the
 * map's chart, the shipyard's paint, OUTFIT: main.ts says which), a deliberate push of the right stick
 * (well past the dead zone, held a moment) brings up a pointer and moves it; A clicks where it is. Any
 * d-pad or left-stick step puts it away (the step moves the menu's own highlight), as does a real mouse
 * or a while left alone. A nudge or a drifting stick never brings it up. Main.ts puts it where the mouse
 * would be, so every screen that reads clicks works by pad with no changes.
 */
import type { FrameBuffer } from '../render/framebuffer';
import { hex } from '../render/color';
import type { PadFrame } from '../core/gamepad';

export interface Rect { x: number; y: number; w: number; h: number }
/** Full push moves it this many framebuffer pixels a second. */
export const POINTER_SPEED = 230;
/** Left alone this long (seconds), it goes. */
export const POINTER_IDLE = 8;
/** To bring it up, the right stick pushed past this (0..1, after the dead zone and curve) ... */
export const POINTER_PUSH = 0.6;
/** ... for this long (seconds). */
export const POINTER_HOLD = 0.2;

/** The pointer's arrow: x ink, o fill. */
const ART = ['x.......', 'xx......', 'xox.....', 'xoox....', 'xooox...', 'xoooox..', 'xooxxx..', 'xx.ox...', 'x..ox...', '....x...'];

export class PadPointer {
  on = false;
  x = 0;
  y = 0;
  private idle = 0;
  /** How long the right stick has been pushed deliberately while the pointer is down. */
  private push = 0;

  /**
   * One frame in the menus. `w`, `h`: the framebuffer; `rects`: the click regions on screen; `allowed`:
   * this screen has targets only a click reaches (main.ts). Returns whether A clicked.
   */
  update(f: PadFrame, dt: number, w: number, h: number, rects: readonly Rect[], allowed = true): boolean {
    if (!allowed) { this.hide(); return false; }
    const mag = f.look ? Math.hypot(f.look.x, f.look.y) : 0;
    if (!this.on) {
      this.push = mag > POINTER_PUSH ? this.push + dt : 0;
      if (this.push < POINTER_HOLD) return false;
      this.on = true; this.idle = 0;
      if (this.x <= 0 && this.y <= 0) { this.x = w / 2; this.y = h / 2; }
    }
    // A step of the menu's own (d-pad or left stick) puts it away: the step moves the highlight.
    if (f.nav >= 0) { this.hide(); return false; }
    if (f.look && mag > 0.05) {
      // Slower over a button, so a small one is easy to stop on.
      const over = rects.some((r) => this.x >= r.x && this.x < r.x + r.w && this.y >= r.y && this.y < r.y + r.h);
      const v = POINTER_SPEED * dt * (over ? 0.6 : 1);
      this.x = Math.max(0, Math.min(w - 1, this.x + f.look.x * v));
      this.y = Math.max(0, Math.min(h - 1, this.y + f.look.y * v));
      this.idle = 0;
    } else this.idle += dt;
    if (f.click) this.idle = 0;
    const click = f.click;
    if (this.idle > POINTER_IDLE) this.hide();
    return click;
  }

  hide(): void { this.on = false; this.push = 0; }

  draw(fb: FrameBuffer): void {
    if (!this.on) return;
    const W = fb.width, H = fb.height, px = fb.color;
    const ink = hex(0x05060a), fill = hex(0xf2c230);
    const x0 = Math.round(this.x), y0 = Math.round(this.y);
    for (let r = 0; r < ART.length; r++)
      for (let c = 0; c < ART[r].length; c++) {
        const ch = ART[r][c];
        if (ch === '.') continue;
        const xx = x0 + c, yy = y0 + r;
        if (xx >= 0 && yy >= 0 && xx < W && yy < H) px[yy * W + xx] = ch === 'o' ? fill : ink;
      }
  }
}
