/**
 * The game's menus: the title menu (continue, new game, load, options) and the pause menu
 * (resume, save, load, options, quit to title). Drawn at full resolution on the overlay canvas
 * in the logo's style; the selected item rides a neon bar that pulses with the kick drum.
 *
 * W/S or the arrows (or the mouse) pick, Enter or a click chooses, A/D change an option, Esc
 * goes back a page.
 */
import type { Input } from '../core/input';
import type { MusicPos } from '../audio/music';
import { sfx } from '../audio/sound';
import { SLOTS, describe, latestSave, readSave, type SlotId } from '../game/save';

export type MenuAction =
  | { type: 'continue' } | { type: 'new' } | { type: 'load'; slot: SlotId } | { type: 'save'; slot: SlotId }
  | { type: 'resume' } | { type: 'quit' };

/** The settings the options page shows and changes. */
export interface MenuOptions {
  sfx(): number;
  sfxStep(d: number): void;
  music(): number;
  musicStep(d: number): void;
  sharp(): boolean;
  sharpToggle(): void;
  outlines(): boolean;
  outlinesToggle(): void;
}

type Page = 'main' | 'load' | 'save' | 'options' | 'quit' | 'new';
interface Item { id: string; label: string; detail?: string; value?: string; off?: boolean }

export class GameMenu {
  page: Page = 'main';
  private sel = 0;
  private flash = '';
  private flashT = 0;
  private rects: { x: number; y: number; w: number; h: number }[] = [];
  /** When the title menu first showed (music bars), for its entrance. */
  private shownAt = -1;
  private lastMx = -1;
  private lastMy = -1;

  constructor(readonly mode: 'title' | 'pause', private opts: MenuOptions) {}

  reset(): void {
    this.page = 'main';
    this.sel = 0;
    this.shownAt = -1;
    this.flash = '';
  }

  private items(): Item[] {
    const pct = (v: number): string => `${Math.round(v * 10)}`;
    switch (this.page) {
      case 'main': {
        if (this.mode === 'pause') return [
          { id: 'resume', label: 'RESUME' }, { id: 'save', label: 'SAVE GAME' }, { id: 'load', label: 'LOAD GAME' },
          { id: 'options', label: 'OPTIONS' }, { id: 'quit', label: 'QUIT TO TITLE' },
        ];
        const last = latestSave();
        const out: Item[] = [];
        if (last) { const d = describe(last.data); out.push({ id: 'continue', label: 'CONTINUE', detail: `${d.title}  -  ${d.detail}` }); }
        out.push({ id: 'new', label: 'NEW GAME' }, { id: 'load', label: 'LOAD GAME', off: !last }, { id: 'options', label: 'OPTIONS' });
        return out;
      }
      case 'load':
      case 'save': {
        const slots = this.page === 'save' ? SLOTS.filter((s) => s !== 'auto') : SLOTS;
        const out: Item[] = slots.map((s) => {
          const d = readSave(s);
          const name = s === 'auto' ? 'AUTOSAVE' : `SLOT ${s}`;
          if (!d) return { id: `slot:${s}`, label: name, detail: 'EMPTY', off: this.page === 'load' };
          const t = describe(d);
          return { id: `slot:${s}`, label: name, detail: `${t.title}  -  ${t.detail}  -  ${t.when}` };
        });
        out.push({ id: 'back', label: 'BACK' });
        return out;
      }
      case 'options': return [
        { id: 'sfx', label: 'SOUND EFFECTS', value: pct(this.opts.sfx()) },
        { id: 'music', label: 'MUSIC', value: pct(this.opts.music()) },
        { id: 'sharp', label: 'TEXT', value: this.opts.sharp() ? 'SHARP' : 'PIXEL' },
        { id: 'outlines', label: 'SHIP OUTLINES', value: this.opts.outlines() ? 'ON' : 'OFF' },
        { id: 'back', label: 'BACK' },
      ];
      case 'quit': return [{ id: 'quit-yes', label: 'QUIT TO TITLE', detail: 'PROGRESS SINCE YOUR LAST SAVE IS LOST' }, { id: 'back', label: 'STAY' }];
      case 'new': return [{ id: 'new-yes', label: 'START A NEW GAME' }, { id: 'back', label: 'BACK' }];
    }
  }

  private go(page: Page): void {
    this.page = page;
    this.sel = 0;
    const it = this.items();
    while (this.sel < it.length - 1 && it[this.sel].off) this.sel++;
  }

  /**
   * Keys and the pointer (in overlay pixels). Returns what was chosen, if anything.
   * `clicked`: the pointer was pressed this frame.
   */
  handle(input: Input, mx: number, my: number, clicked: boolean): MenuAction | null {
    const items = this.items();
    const n = items.length;
    if (this.sel >= n) this.sel = n - 1;
    const move = (d: number): void => {
      let k = this.sel;
      for (let i = 0; i < n; i++) { k = (k + d + n) % n; if (!items[k].off) break; }
      if (k !== this.sel) { this.sel = k; sfx('uiMove'); }
    };
    if (input.pressed('KeyW') || input.pressed('ArrowUp')) move(-1);
    if (input.pressed('KeyS') || input.pressed('ArrowDown')) move(1);
    // The pointer: moving over an item picks it, a click chooses. A mouse left resting over the
    // menu does not hold the selection, so the keys still work.
    const moved = Math.abs(mx - this.lastMx) + Math.abs(my - this.lastMy) > 2;
    this.lastMx = mx;
    this.lastMy = my;
    let clickedItem = -1;
    for (let i = 0; i < this.rects.length && i < n; i++) {
      const r = this.rects[i];
      if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h && !items[i].off) {
        if ((moved || clicked) && this.sel !== i) { this.sel = i; sfx('uiMove'); }
        if (clicked) clickedItem = i;
      }
    }
    const it = items[this.sel];
    const left = input.pressed('KeyA') || input.pressed('ArrowLeft'), right = input.pressed('KeyD') || input.pressed('ArrowRight');
    const choose = input.pressed('Enter') || input.pressed('Space') || clickedItem >= 0;
    if (input.pressed('Escape') || input.pressed('Backspace')) {
      if (this.page !== 'main') { sfx('uiBack'); this.go('main'); return null; }
      if (this.mode === 'pause') { sfx('uiBack'); return { type: 'resume' }; }
      return null;
    }
    // Options change with A/D, or a click on the left or right half of the row.
    if (this.page === 'options' && it && it.value !== undefined) {
      let d = left ? -1 : right ? 1 : 0;
      if (clickedItem >= 0) { const r = this.rects[clickedItem]; d = mx < r.x + r.w / 2 ? -1 : 1; }
      if (d) {
        if (it.id === 'sfx') this.opts.sfxStep(d * 0.1);
        else if (it.id === 'music') this.opts.musicStep(d * 0.1);
        else if (it.id === 'sharp') this.opts.sharpToggle();
        else if (it.id === 'outlines') this.opts.outlinesToggle();
        sfx('uiTab');
        return null;
      }
    }
    if (!choose || !it || it.off) return null;
    sfx('uiSelect');
    if (it.id === 'back') { this.go('main'); return null; }
    switch (it.id) {
      case 'continue': return { type: 'continue' };
      case 'new': if (this.mode === 'pause') { this.go('new'); return null; } return { type: 'new' };
      case 'new-yes': return { type: 'new' };
      case 'load': this.go('load'); return null;
      case 'save': this.go('save'); return null;
      case 'options': this.go('options'); return null;
      case 'resume': return { type: 'resume' };
      case 'quit': this.go('quit'); return null;
      case 'quit-yes': return { type: 'quit' };
    }
    if (it.id.startsWith('slot:')) {
      const slot = it.id.slice(5) as SlotId;
      if (this.page === 'load') return { type: 'load', slot };
      this.flash = `SAVED TO ${slot === 'auto' ? 'AUTOSAVE' : `SLOT ${slot}`}`;
      this.flashT = 1.6;
      return { type: 'save', slot };
    }
    return null;
  }

  /**
   * Draw on the overlay. `top`: where the menu starts (a fraction of the height); `enter`: the
   * music bar the title menu began at (items slide in one per beat after it).
   */
  draw(ctx: CanvasRenderingContext2D, pos: MusicPos, dt: number, top: number): void {
    const W = ctx.canvas.width, H = ctx.canvas.height;
    const items = this.items();
    if (this.shownAt < 0) this.shownAt = pos.bars;
    const kick = Math.exp(-pos.frac * 7);
    const size = H * 0.042, gap = H * 0.072, cx = W / 2;
    this.flashT = Math.max(0, this.flashT - dt);
    ctx.save();
    if (this.mode === 'pause') {
      // A dark glass panel over the paused game.
      ctx.fillStyle = 'rgba(8,4,20,0.72)';
      ctx.fillRect(0, 0, W, H);
      this.chrome(ctx, this.page === 'options' ? 'OPTIONS' : this.page === 'save' ? 'SAVE GAME' : this.page === 'load' ? 'LOAD GAME' : 'PAUSED', cx, H * 0.2, H * 0.075);
    } else if (this.page !== 'main') {
      this.chrome(ctx, this.page === 'options' ? 'OPTIONS' : this.page === 'load' ? 'LOAD GAME' : '', cx, H * (top - 0.06), H * 0.05);
    }
    this.rects.length = 0;
    items.forEach((it, i) => {
      const y = H * top + i * gap * (items.some((q) => q.detail) ? 1.45 : 1);
      // On the title, items slide in from the right, one per beat.
      const since = this.mode === 'title' ? (pos.bars - this.shownAt) * 4 - i * 0.5 : 9;
      const p = Math.max(0, Math.min(1, since));
      if (p <= 0) { this.rects.push({ x: 0, y: 0, w: 0, h: 0 }); return; }
      const slide = (1 - (1 - p) ** 3) * 1;
      const x = cx + (1 - slide) * W * 0.6;
      const on = i === this.sel;
      ctx.globalAlpha = p;
      ctx.font = `italic 900 ${size.toFixed(0)}px "Arial Black", "Segoe UI Black", Impact, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const text = it.value !== undefined ? `${it.label}   <  ${it.value}  >` : it.label;
      const tw = ctx.measureText(text).width;
      const bw = Math.max(tw + size * 2.2, W * 0.28), bh = size * 1.45;
      this.rects.push({ x: x - bw / 2, y: y - bh / 2, w: bw, h: bh + (it.detail ? size * 0.6 : 0) });
      if (on) {
        // The neon bar: a slanted plate, brighter on the kick.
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
      // The label: chrome when chosen, pale violet otherwise, grey when unavailable.
      ctx.lineJoin = 'round';
      ctx.lineWidth = size * 0.14;
      ctx.strokeStyle = '#0a0418';
      ctx.strokeText(text, x, y);
      if (on) {
        const g = ctx.createLinearGradient(0, y - size * 0.5, 0, y + size * 0.5);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#9ad4ff'); g.addColorStop(0.5, '#2a1a5a'); g.addColorStop(0.58, '#ff6ab8'); g.addColorStop(1, '#ffe6a8');
        ctx.fillStyle = g;
      } else ctx.fillStyle = it.off ? 'rgba(150,140,170,0.45)' : '#d8c8ff';
      ctx.fillText(text, x, y);
      if (it.detail) {
        ctx.font = `bold ${(size * 0.5).toFixed(0)}px Consolas, "Cascadia Mono", ui-monospace, monospace`;
        ctx.fillStyle = on ? '#bff4ff' : 'rgba(190,220,255,0.6)';
        ctx.fillText(it.detail, x, y + size * 1.05);
      }
    });
    ctx.globalAlpha = 1;
    if (this.flashT > 0) this.chrome(ctx, this.flash, cx, H * 0.9, H * 0.04);
    // The keys, quietly, at the foot of the screen.
    ctx.font = `bold ${(H * 0.022).toFixed(0)}px Consolas, ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(200,190,240,0.55)';
    const hint = this.page === 'options' ? 'W/S CHOOSE   A/D CHANGE   ESC BACK' : this.page === 'main' && this.mode === 'title' ? 'W/S CHOOSE   ENTER SELECT' : 'W/S CHOOSE   ENTER SELECT   ESC BACK';
    ctx.fillText(hint, cx, H * 0.965);
    ctx.restore();
  }

  /** A heading in the logo's chrome. */
  private chrome(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number): void {
    if (!text) return;
    ctx.save();
    ctx.font = `italic 900 ${size.toFixed(0)}px "Arial Black", "Segoe UI Black", Impact, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.12;
    ctx.strokeStyle = '#0a0418';
    ctx.shadowColor = '#ff2fd0';
    ctx.shadowBlur = size * 0.5;
    ctx.strokeText(text, x, y);
    ctx.shadowBlur = 0;
    const g = ctx.createLinearGradient(0, y - size * 0.5, 0, y + size * 0.5);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#7ac0ff'); g.addColorStop(0.5, '#1a1240'); g.addColorStop(0.58, '#ff4fa8'); g.addColorStop(1, '#ffd890');
    ctx.fillStyle = g;
    ctx.fillText(text, x, y);
    ctx.restore();
  }
}
