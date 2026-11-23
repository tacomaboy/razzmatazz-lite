/**
 * The pad's pointer (docs/controllers.md): for whatever on a screen only a click reaches (a map's
 * systems, a grid, a link), the right stick brings up a pointer and moves it; A clicks where it is, the
 * d-pad hops it to the next button that way, and it goes away when the left stick (the menu's own
 * steps) or a real mouse is used, or after a while left alone. Main.ts puts it where the mouse would
 * be, so every screen that reads clicks works by pad with no changes.
 */
import type { FrameBuffer } from '../render/framebuffer';
import { hex } from '../render/color';
import type { PadFrame } from '../core/gamepad';

export interface Rect { x: number; y: number; w: number; h: number }
/** Full push moves it this many framebuffer pixels a second. */
export const POINTER_SPEED = 230;
/** Left alone this long (seconds), it goes. */
export const POINTER_IDLE = 8;

/** The nearest rectangle that way (0 up, 1 right, 2 down, 3 left) from (x, y), by the centres; or null. */
export function hop(x: number, y: number, dir: number, rects: readonly Rect[]): Rect | null {
  const dx = [0, 1, 0, -1][dir], dy = [-1, 0, 1, 0][dir];
  let best: Rect | null = null, bestCost = Infinity;
  for (const r of rects) {
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    const along = (cx - x) * dx + (cy - y) * dy;
    if (along < 3) continue;
    const across = Math.abs((cx - x) * dy - (cy - y) * dx);
    const cost = along + across * 2.5;
    if (cost < bestCost) { bestCost = cost; best = r; }
  }
  return best;
}

export class PadPointer {
  on = false;
  x = 0;
  y = 0;
  private idle = 0;

  /** One frame in the menus. `w`, `h`: the framebuffer; `rects`: the click regions on screen. Returns whether A clicked. */
  update(f: PadFrame, dt: number, w: number, h: number, rects: readonly Rect[]): boolean {
    const stickNav = f.navStick;
    if (f.look && Math.hypot(f.look.x, f.look.y) > 0.05) {
      if (!this.on) { this.on = true; if (this.x <= 0 && this.y <= 0) { this.x = w / 2; this.y = h / 2; } }
      // Slower over a button, so a small one is easy to stop on.
      const over = rects.some((r) => this.x >= r.x && this.x < r.x + r.w && this.y >= r.y && this.y < r.y + r.h);
      const v = POINTER_SPEED * dt * (over ? 0.6 : 1);
      this.x = Math.max(0, Math.min(w - 1, this.x + f.look.x * v));
      this.y = Math.max(0, Math.min(h - 1, this.y + f.look.y * v));
      this.idle = 0;
    } else if (this.on) {
      this.idle += dt;
      if (f.nav >= 0 && !stickNav) {
        const r = hop(this.x, this.y, f.nav, rects);
        if (r) { this.x = r.x + r.w / 2; this.y = r.y + r.h / 2; }
        this.idle = 0;
      }
      if (f.click) this.idle = 0;
    }
    const click = this.on && f.click;
    if (this.on && ((stickNav && f.nav >= 0) || this.idle > POINTER_IDLE)) this.on = false;
    return click;
  }

  hide(): void { this.on = false; }

  draw(fb: FrameBuffer): void {
    if (!this.on) return;
    const ART = ['x.......', 'xx......', 'xox.....', 'xoox....', 'xooox...', 'xoooox..', 'xooxxx..', 'xx.ox...', 'x..ox...', '....x...'];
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
