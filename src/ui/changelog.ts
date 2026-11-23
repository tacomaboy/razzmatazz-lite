/**
 * CHANGELOG (in the title menu's corner, and on the pause menu): every build that went live, newest
 * first, each with its date and name and what it ADDED, CHANGED and FIXED (the entries are in
 * data/changelog.ts). The build being played wears a PLAYING NOW tag. Drawn on the overlay canvas
 * like the other menu pages: a panel over the screen with the list scrolling inside it, BACK below.
 *
 * Scrolling: W/S or the up and down arrows (held, it runs on), PageUp / PageDown / Space, Home / End;
 * A/D or the left and right arrows jump a build at a time (a pad's d-pad and stick scroll, LB / RB
 * jump); the mouse wheel; dragging the list (a finger flicks it on) or the bar at its right edge.
 * Esc, Backspace, Enter, BACK (a pad's B, START or A) go back to the menu.
 */
import type { Input } from '../core/input';
import { CHANGELOG, currentEntry, showDate } from '../data/changelog';
import { keys } from './prompts';
import { fillGlyphText } from './glyphs';

/** The running build: the hash Vite puts in the game script's name ('dev' from the dev server). */
const build = /index-([A-Za-z0-9_-]{4,16})\.js/.exec(import.meta.url)?.[1] ?? 'dev';

const MONO = 'Consolas, "Cascadia Mono", ui-monospace, monospace';
const BLACK = '"Arial Black", "Segoe UI Black", Impact, sans-serif';

const GROUPS = [
  { key: 'added', label: 'ADDED', color: '#8fe08a' },
  { key: 'changed', label: 'CHANGED', color: '#7ac0ff' },
  { key: 'fixed', label: 'FIXED', color: '#ffb36b' },
] as const;

/** The panel's fill: the list's edges fade into it. */
const PANEL: [number, number, number, number] = [14, 8, 34, 0.95];
const rgba = (a: number): string => `rgba(${PANEL[0]},${PANEL[1]},${PANEL[2]},${a})`;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** Split `text` into lines no wider than `max` (by `measure`), between words where it can. */
export function wrap(text: string, max: number, measure: (s: string) => number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (measure(next) <= max) { line = next; continue; }
    if (line) out.push(line);
    // A word wider than a whole line is cut where it has to be.
    let w = word;
    while (w.length > 1 && measure(w) > max) {
      let k = w.length - 1;
      while (k > 1 && measure(w.slice(0, k)) > max) k--;
      out.push(w.slice(0, k));
      w = w.slice(k);
    }
    line = w;
  }
  if (line) out.push(line);
  return out;
}

/**
 * A menu button in the menus' style: on, a slanted neon plate (brighter on the kick drum) under
 * chrome-gradient letters; off, pale violet. `x, y` is its middle. Returns its width and height.
 */
export function drawButton(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, on: boolean, kick: number, minW = 0): { w: number; h: number } {
  ctx.save();
  ctx.font = `italic 900 ${size.toFixed(0)}px ${BLACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const bw = Math.max(ctx.measureText(text).width + size * 2.2, minW), bh = size * 1.45;
  if (on) {
    ctx.save();
    ctx.translate(x, y);
    ctx.transform(1, 0, -0.25, 1, 0, 0);
    const g = ctx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
    g.addColorStop(0, 'rgba(255,40,170,0)');
    g.addColorStop(0.15, `rgba(255,40,170,${(0.55 + 0.35 * kick).toFixed(2)})`);
    g.addColorStop(0.85, `rgba(120,40,255,${(0.55 + 0.35 * kick).toFixed(2)})`);
    g.addColorStop(1, 'rgba(120,40,255,0)');
    ctx.fillStyle = g;
    ctx.shadowColor = '#ff2fd0';
    ctx.shadowBlur = size * (0.6 + kick * 0.6);
    ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
    ctx.restore();
  }
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.14;
  ctx.strokeStyle = '#0a0418';
  ctx.strokeText(text, x, y);
  if (on) {
    const g = ctx.createLinearGradient(0, y - size * 0.5, 0, y + size * 0.5);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#9ad4ff'); g.addColorStop(0.5, '#2a1a5a'); g.addColorStop(0.58, '#ff6ab8'); g.addColorStop(1, '#ffe6a8');
    ctx.fillStyle = g;
  } else ctx.fillStyle = '#d8c8ff';
  ctx.fillText(text, x, y);
  ctx.restore();
  return { w: bw, h: bh };
}

/** A piece of laid-out text; `y` is the middle of its line, from the top of the list. */
interface Piece { x: number; y: number; text: string; font: string; color: string }
interface Box { x: number; y: number; w: number; h: number }

export class ChangelogView {
  /** How far down the list is scrolled, and where it is heading (in overlay pixels). */
  private scroll = 0;
  private target = 0;
  /** A flick's speed, after the finger lifts (pixels a second). */
  private vel = 0;
  /** Up or down held (-1, 0, 1), and for how long. */
  private hold = 0;
  private holdT = 0;
  private drag: 'list' | 'bar' | null = null;
  private dragY = 0;
  private dragFrom = 0;
  private flick = 0;
  private lastT = 0;

  /** The list, laid out for one size of screen (`key`). */
  private key = '';
  private pieces: Piece[] = [];
  private rules: number[] = [];
  private tag: Box | null = null;
  /** Where each build's entry starts, for jumping between them. */
  private tops: number[] = [];
  private height = 0;
  private lh = 16;

  /** Where things are on screen (overlay pixels), from the last draw, for the pointer. */
  private view: Box = { x: 0, y: 0, w: 0, h: 0 };
  private bar: Box = { x: 0, y: 0, w: 0, h: 0 };
  private back: Box = { x: 0, y: 0, w: 0, h: 0 };
  /** Overlay pixels to a CSS pixel (the wheel's steps are CSS pixels). */
  private k = 1;
  private readonly current = currentEntry(build);

  /** Opened: from the top (the newest build). */
  open(): void {
    this.scroll = this.target = this.vel = this.flick = 0;
    this.hold = this.holdT = 0;
    this.drag = null;
    this.lastT = 0;
  }

  private get max(): number {
    return Math.max(0, this.height - this.view.h);
  }

  private thumb(): Box {
    const b = this.bar, h = this.height > 0 ? clamp(b.h * (this.view.h / this.height), this.lh * 1.5, b.h) : b.h;
    return { x: b.x, y: b.y + (b.h - h) * (this.max > 0 ? this.scroll / this.max : 0), w: b.w, h };
  }

  /** Keys, the wheel and the pointer (in overlay pixels; `clicked`: pressed this frame). 'back' to leave. */
  handle(input: Input, mx: number, my: number, clicked: boolean): 'back' | null {
    const now = performance.now() / 1000;
    const dt = this.lastT ? Math.min(0.1, now - this.lastT) : 0;
    this.lastT = now;
    if (input.pressed('Escape') || input.pressed('Backspace') || input.pressed('Enter')) { this.drag = null; return 'back'; }
    const lh = this.lh, page = Math.max(lh, this.view.h * 0.85);
    const nudge = (d: number): void => { this.vel = 0; this.target = clamp(this.target + d, 0, this.max); };
    if (input.pressed('KeyW') || input.pressed('ArrowUp')) nudge(-lh * 2.5);
    if (input.pressed('KeyS') || input.pressed('ArrowDown')) nudge(lh * 2.5);
    this.hold = (input.down('KeyS') || input.down('ArrowDown') ? 1 : 0) - (input.down('KeyW') || input.down('ArrowUp') ? 1 : 0);
    if (input.pressed('PageDown') || input.pressed('Space')) nudge(page);
    if (input.pressed('PageUp')) nudge(-page);
    if (input.pressed('Home')) nudge(-this.target);
    if (input.pressed('End')) nudge(this.max);
    // A build at a time: the next entry's top below where the list is now, or the one above.
    if (input.pressed('KeyD') || input.pressed('ArrowRight')) nudge((this.tops.find((y) => y > this.target + 2) ?? this.max) - this.target);
    if (input.pressed('KeyA') || input.pressed('ArrowLeft')) nudge(([...this.tops].reverse().find((y) => y < this.target - 2) ?? 0) - this.target);
    // (The wheel is the list's here, not the camera's behind the menu.)
    if (input.wheel) { nudge(input.wheel * this.k); input.wheel = 0; }

    const inside = (r: Box, slack = 0): boolean => mx >= r.x - slack && mx <= r.x + r.w + slack && my >= r.y - slack && my <= r.y + r.h + slack;
    if (clicked) {
      if (inside(this.back)) { this.drag = null; return 'back'; }
      if (this.max > 0 && inside(this.bar, this.lh * 0.6)) {
        // The bar: the thumb is taken where it was grabbed (a press beside it centres it there).
        const t = this.thumb();
        this.drag = 'bar';
        this.dragY = my >= t.y && my <= t.y + t.h ? my - t.y : t.h / 2;
        this.vel = 0;
      } else if (inside(this.view)) {
        this.drag = 'list';
        this.dragY = my;
        this.dragFrom = this.scroll;
        this.vel = this.flick = 0;
      }
    }
    // Follow the pointer (on the frame it lets go too: a finger's last move can arrive with its lift),
    // while it is on the screen.
    if (this.drag === 'list' && mx > -50) {
      const s = clamp(this.dragFrom - (my - this.dragY), 0, this.max);
      if (dt > 0) this.flick = this.flick * 0.5 + ((s - this.scroll) / dt) * 0.5;
      this.scroll = this.target = s;
    } else if (this.drag === 'bar' && mx > -50) {
      const t = this.thumb(), room = this.bar.h - t.h;
      this.scroll = this.target = room > 0 ? clamp((my - this.dragY - this.bar.y) / room, 0, 1) * this.max : 0;
    }
    if (this.drag && !input.mouseDown(0)) {
      // Let go: a list flicked on keeps going a little.
      if (this.drag === 'list' && Math.abs(this.flick) > lh * 4) this.vel = clamp(this.flick, -lh * 120, lh * 120);
      this.drag = null;
    }
    return null;
  }

  /** Lay the list out `width` wide in `fs`-pixel text. */
  private layout(ctx: CanvasRenderingContext2D, fs: number, width: number): void {
    const lh = (this.lh = fs * 1.4);
    const body = `bold ${fs.toFixed(1)}px ${MONO}`;
    const small = `bold ${(fs * 0.82).toFixed(1)}px ${MONO}`;
    const head = `bold ${(fs * 1.08).toFixed(1)}px ${MONO}`;
    const named = `italic 900 ${(fs * 1.05).toFixed(1)}px ${BLACK}`;
    const pieces: Piece[] = [], rules: number[] = [], tops: number[] = [];
    let tag: Box | null = null;
    const measure = (font: string, s: string): number => { ctx.font = font; return ctx.measureText(s).width; };
    const labelW = Math.max(...GROUPS.map((g) => measure(small, g.label))) + fs;
    const bulletW = measure(body, '- ');
    // On a narrow panel the ADDED / CHANGED / FIXED labels sit over their lines, not beside them.
    const stacked = width < fs * 34;
    let y = 0;
    CHANGELOG.forEach((e, i) => {
      if (i > 0) { y += lh * 0.6; rules.push(y); y += lh * 0.6; }
      tops.push(Math.max(0, y - lh * 0.3));
      // Its date and name, and the tag on the build being played.
      const mid = y + lh * 0.6, date = showDate(e.date);
      pieces.push({ x: 0, y: mid, text: date, font: head, color: '#ffe6a8' });
      let x = measure(head, date) + fs;
      if (e.name) {
        const name = e.name.toUpperCase();
        pieces.push({ x, y: mid, text: name, font: named, color: '#ff8fd6' });
        x += measure(named, name);
      }
      y += lh * 1.2;
      if (i === this.current) {
        const text = 'PLAYING NOW', w = measure(small, text) + fs * 0.9, h = lh * 0.9;
        // At the line's end, or under it when the name leaves no room.
        const tx = x + fs <= width - w ? width - w : 0;
        if (tx === 0) y += lh;
        const ty = tx === 0 ? y - lh * 0.5 : mid;
        tag = { x: tx, y: ty - h / 2, w, h };
        pieces.push({ x: tx + fs * 0.45, y: ty, text, font: small, color: '#6ff3ff' });
      }
      y += lh * 0.15;
      for (const g of GROUPS) {
        const items = e[g.key];
        if (!items?.length) continue;
        if (stacked) { pieces.push({ x: 0, y: y + lh / 2, text: g.label, font: small, color: g.color }); y += lh; }
        else pieces.push({ x: 0, y: y + lh / 2, text: g.label, font: small, color: g.color });
        const tx = stacked ? fs * 0.6 : labelW;
        ctx.font = body;
        for (const item of items) {
          pieces.push({ x: tx, y: y + lh / 2, text: '-', font: body, color: g.color });
          for (const line of wrap(item.toUpperCase(), width - tx - bulletW, (s) => ctx.measureText(s).width)) {
            pieces.push({ x: tx + bulletW, y: y + lh / 2, text: line, font: body, color: '#ece6ff' });
            y += lh;
          }
        }
        y += lh * 0.3;
      }
    });
    this.pieces = pieces;
    this.rules = rules;
    this.tops = tops;
    this.tag = tag;
    this.height = y + lh * 0.4;
  }

  /**
   * Draw over everything on the overlay. `kick`: the kick drum's pulse (0..1) for BACK's plate;
   * `touch`: by touch (bigger text, and the hint speaks of dragging); `heading`: the menus' chrome title.
   */
  draw(ctx: CanvasRenderingContext2D, kick: number, dt: number, touch: boolean, heading: (text: string, x: number, y: number, size: number) => void): void {
    const W = ctx.canvas.width, H = ctx.canvas.height, cx = W / 2;
    const css = (ctx.canvas as HTMLCanvasElement).clientHeight;
    const k = (this.k = css > 0 ? H / css : 1);
    // Text big enough to read on a phone, not huge on a big screen; lines of about ninety letters at most.
    const fs = clamp(H * 0.03, (touch ? 13 : 12) * k, 24 * k);
    const pad = fs * 1.1;
    const width = Math.min(W * 0.94 - pad * 2, fs * 50);
    const panel: Box = { x: cx - width / 2 - pad, y: H * 0.135, w: width + pad * 2, h: H * 0.71 };
    this.view = { x: panel.x + pad, y: panel.y + fs * 0.6, w: width, h: panel.h - fs * 1.2 };
    this.bar = { x: panel.x + panel.w - pad * 0.62, y: this.view.y, w: Math.max(3 * k, fs * 0.28), h: this.view.h };
    const key = `${W}x${H}:${fs.toFixed(2)}:${width.toFixed(0)}`;
    if (key !== this.key) { this.key = key; this.layout(ctx, fs, width); }

    // Held keys run the list on; a flick coasts and slows; the list eases to where it is heading.
    if (!this.drag) {
      if (this.hold) { this.holdT += dt; if (this.holdT > 0.3) this.target += this.hold * this.lh * 16 * dt; } else this.holdT = 0;
      if (this.vel) {
        this.target += this.vel * dt;
        this.vel *= Math.exp(-dt * 4);
        if (Math.abs(this.vel) < this.lh || this.target <= 0 || this.target >= this.max) this.vel = 0;
      }
      this.target = clamp(this.target, 0, this.max);
      this.scroll += (this.target - this.scroll) * (1 - Math.exp(-dt * 16));
      if (Math.abs(this.target - this.scroll) < 0.5) this.scroll = this.target;
    }
    this.scroll = clamp(this.scroll, 0, this.max);

    ctx.save();
    // Over the menu (and the title's logo): the game dimmed, the panel nearly solid.
    ctx.fillStyle = 'rgba(8,4,20,0.82)';
    ctx.fillRect(0, 0, W, H);
    heading('CHANGELOG', cx, H * 0.072, H * 0.06);
    ctx.fillStyle = rgba(PANEL[3]);
    ctx.fillRect(panel.x, panel.y, panel.w, panel.h);
    ctx.strokeStyle = 'rgba(255,79,200,0.55)';
    ctx.lineWidth = Math.max(1, k);
    ctx.shadowColor = '#ff2fd0';
    ctx.shadowBlur = fs * 0.6;
    ctx.strokeRect(panel.x, panel.y, panel.w, panel.h);
    ctx.shadowBlur = 0;

    // The list, inside the panel.
    const v = this.view, top = v.y - this.scroll;
    ctx.save();
    ctx.beginPath();
    ctx.rect(v.x - fs * 0.2, v.y, v.w + fs * 0.4, v.h);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255,79,200,0.3)';
    ctx.lineWidth = Math.max(1, k);
    for (const r of this.rules) {
      const y = Math.round(top + r) + 0.5;
      if (y < v.y - 2 || y > v.y + v.h + 2) continue;
      ctx.beginPath(); ctx.moveTo(v.x, y); ctx.lineTo(v.x + v.w, y); ctx.stroke();
    }
    if (this.tag) {
      const t = this.tag;
      ctx.fillStyle = `rgba(111,243,255,${(0.1 + 0.1 * kick).toFixed(2)})`;
      ctx.fillRect(v.x + t.x, top + t.y, t.w, t.h);
      ctx.strokeStyle = 'rgba(111,243,255,0.8)';
      ctx.strokeRect(v.x + t.x, top + t.y, t.w, t.h);
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    let font = '';
    for (const p of this.pieces) {
      const y = top + p.y;
      if (y < v.y - this.lh || y > v.y + v.h + this.lh) continue;
      if (p.font !== font) { ctx.font = p.font; font = p.font; }
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, v.x + p.x, y);
    }
    ctx.restore();
    // The edges fade where there is more to scroll to.
    const fade = this.lh * 1.2;
    if (this.scroll > 1) {
      const g = ctx.createLinearGradient(0, v.y, 0, v.y + fade);
      g.addColorStop(0, rgba(PANEL[3])); g.addColorStop(1, rgba(0));
      ctx.fillStyle = g;
      ctx.fillRect(v.x - fs * 0.2, v.y, v.w + fs * 0.4, fade);
    }
    if (this.scroll < this.max - 1) {
      const g = ctx.createLinearGradient(0, v.y + v.h - fade, 0, v.y + v.h);
      g.addColorStop(0, rgba(0)); g.addColorStop(1, rgba(PANEL[3]));
      ctx.fillStyle = g;
      ctx.fillRect(v.x - fs * 0.2, v.y + v.h - fade, v.w + fs * 0.4, fade);
    }
    // The scroll bar.
    if (this.max > 0) {
      const b = this.bar, t = this.thumb();
      ctx.fillStyle = 'rgba(200,190,240,0.12)';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = this.drag === 'bar' ? '#ff8fd6' : 'rgba(255,90,200,0.7)';
      ctx.fillRect(t.x, t.y, t.w, t.h);
    }

    // BACK, always the one chosen; by touch the whole foot of the screen around it is the target.
    const size = H * 0.042, by = H * 0.915;
    const bb = drawButton(ctx, 'BACK', cx, by, size, true, kick, W * 0.2);
    const tw = touch ? Math.max(bb.w, W * 0.4) : bb.w, th = touch ? H * 0.11 : bb.h;
    this.back = { x: cx - tw / 2, y: by - th / 2, w: tw, h: th };
    // The keys, quietly, at the foot of the screen.
    ctx.font = `bold ${(H * 0.022).toFixed(0)}px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(200,190,240,0.55)';
    fillGlyphText(ctx, touch ? 'DRAG TO SCROLL   TAP BACK TO RETURN' : keys('W/S OR WHEEL SCROLL   A/D BUILD BY BUILD   ESC BACK'), cx, H * 0.965);
    ctx.restore();
  }
}
