/**
 * The touch flight controls on screen (core/touch.ts): translucent pixel-art rings and tabs over
 * the game, fading back when no finger has touched them for a few seconds.
 */
import type { TouchPad, TouchButton, TouchFrame } from '../core/touch';
import type { FrameBuffer } from '../render/framebuffer';
import { hex, mix } from '../render/color';
import { drawText, textWidth } from './font';

const INK = hex(0x0b0c16), WHITE = hex(0xeef2f6), GOLD = hex(0xf2d36b), CYAN = hex(0x6ff3ff);
const COLORS: Record<TouchButton, number> = {
  boost: hex(0xffa040), missile: hex(0xff5a5a), special: hex(0xc890ff), wing: hex(0x8fe08a), context: GOLD,
  view: CYAN, map: CYAN, journal: CYAN, chat: CYAN, mute: CYAN, pause: CYAN, fire: hex(0xff6a4a), use: GOLD,
};

function blend(fb: FrameBuffer, x: number, y: number, c: number, a: number): void {
  x = Math.round(x);
  y = Math.round(y);
  if (x < 0 || y < 0 || x >= fb.width || y >= fb.height) return;
  const i = y * fb.width + x;
  fb.color[i] = mix(fb.color[i], c, a);
}

function ring(fb: FrameBuffer, cx: number, cy: number, r: number, c: number, a: number, dotted = false): void {
  const n = Math.max(16, Math.round(r * 6.4));
  for (let k = 0; k < n; k++) {
    if (dotted && k % 3) continue;
    const t = (k / n) * Math.PI * 2;
    blend(fb, cx + Math.cos(t) * r, cy + Math.sin(t) * r, c, a);
  }
}

function disc(fb: FrameBuffer, cx: number, cy: number, r: number, c: number, a: number): void {
  for (let y = Math.ceil(-r); y <= r; y++)
    for (let x = Math.ceil(-r); x <= r; x++)
      // A checker keeps it see-through in the game's own way (as the HUD's panels are).
      if (x * x + y * y <= r * r && ((x + y) & 1) === 0) blend(fb, cx + x, cy + y, c, a);
}

export interface TouchHudState {
  now: number;
  /** Buttons to show lit: the special ready, a missile lock held, something to USE aboard. */
  lit: ReadonlySet<TouchButton>;
  /** Only the top row (a map or the journal is open over the flight). */
  topOnly: boolean;
}

export function drawTouchHud(fb: FrameBuffer, pad: TouchPad, f: TouchFrame, s: TouchHudState): void {
  // Full strength while touched, then easing back to a ghost of itself.
  const idle = s.now - pad.lastTouch;
  const k = idle < 3 ? 1 : Math.max(0.4, 1 - (idle - 3) * 0.3);
  for (const b of pad.buttons) {
    const round = b.round;
    if (s.topOnly && (round || b.id === 'context')) continue;
    const c = COLORS[b.id], held = f.held.has(b.id), lit = s.lit.has(b.id);
    if (round) {
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2, r = b.w / 2;
      disc(fb, cx, cy, r - 1, held ? c : INK, (held ? 0.55 : 0.6) * k);
      ring(fb, cx, cy, r, lit || held ? mix(c, WHITE, 0.4) : c, (lit ? 0.95 : 0.7) * k);
      if (lit) ring(fb, cx, cy, r + 2, c, 0.35 * k, true);
      const w = textWidth(b.label);
      drawText(fb, b.label, Math.round(cx - w / 2), Math.round(cy - 2), mix(INK, held || lit ? WHITE : c, 0.35 + 0.65 * k));
    } else {
      const ctx = b.id === 'context';
      // The prompt's button throbs, so it is noticed.
      const pulse = ctx ? 0.75 + 0.25 * Math.sin(s.now * 6) : 1;
      for (let y = b.y; y < b.y + b.h; y++)
        for (let x = b.x; x < b.x + b.w; x++) {
          const edge = y === b.y || y === b.y + b.h - 1 || x === b.x || x === b.x + b.w - 1;
          if (edge) blend(fb, x, y, c, 0.8 * k * pulse);
          else if (((x + y) & 1) === 0) blend(fb, x, y, INK, 0.7 * k);
        }
      drawText(fb, b.label, b.x + Math.round((b.w - textWidth(b.label)) / 2), b.y + 3, mix(INK, ctx ? GOLD : WHITE, 0.35 + 0.65 * k));
    }
  }
  if (s.topOnly) return;
  // The stick: its base and the thumb while held; a faint ring where the thumb usually goes otherwise.
  const st = f.stickBase, R = pad.stickR;
  if (st) {
    ring(fb, st.x, st.y, R, CYAN, 0.55);
    const dx = st.tx - st.x, dy = st.ty - st.y, d = Math.hypot(dx, dy), m = d > R ? R / d : 1;
    disc(fb, st.x + dx * m, st.y + dy * m, R * 0.42, CYAN, 0.6);
  } else if (k > 0.5) {
    const h = pad.home();
    ring(fb, h.x, h.y, R, CYAN, 0.3 * k, true);
  }
}
