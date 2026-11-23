/**
 * How the flight sim looks (game/tutorial.ts): the view as a cabinet's screen (scanlines, a bezel,
 * the SIMULATION tag), the practice drone boxed as a hologram, the step and its control hint at the
 * top, the announcer's comms panel at the foot, and the SIMULATION COMPLETE card with its arcade rank.
 */
import type { FrameBuffer } from '../render/framebuffer';
import type { Camera } from '../render/camera';
import { projectPoint } from '../render/particles';
import { hex, mix, shade } from '../render/color';
import { drawTextScaled, fillRect, textWidth } from './font';
import { border, button, region, text, wrap } from './menus';
import { PH, PW } from './portraits';
import { SIM_NAME, SIM_VOICE, type Tutorial } from '../game/tutorial';
import { padWords } from './prompts';
import { G, glyph } from './glyphs';
import { bayer, disc, put, rect, type Surf } from './scenes/kit';

const WHITE = hex(0xeef2f6), GOLD = hex(0xf2d36b), PINK = hex(0xff4fa8), CYAN = hex(0x5ff0ff), GREEN = hex(0x7aff7a), RED = hex(0xff4040);
const BEZEL = hex(0x120e20);
const proj = { sx: 0, sy: 0, zc: 0, scale: 0 };

export function handleSimClick(sim: Tutorial | null, clicked: string | null): void {
  if (sim?.phase === 'run' && clicked === 'simleave') sim.leave();
}

/** Three quarters as bright (a scanline). */
const dim = (c: number): number => (((c >>> 1) & 0x7f7f7f) + ((c >>> 2) & 0x3f3f3f)) | 0xff000000;

/** Over the 3D view, under the HUD: scanlines, and the drone boxed in hologram brackets. */
export function drawSimView(fb: FrameBuffer, sim: Tutorial, cam: Camera, time: number): void {
  const W = fb.width, H = fb.height, px = fb.color;
  for (let y = 1; y < H; y += 2) for (let i = y * W, e = i + W; i < e; i++) px[i] = dim(px[i]);
  // A bright scan rolling slowly down the glass.
  const ry = Math.floor((time * 40) % (H + 40)) - 20;
  for (let y = Math.max(0, ry); y < Math.min(H, ry + 2); y++) for (let i = y * W, e = i + W; i < e; i++) px[i] = mix(px[i], CYAN, 0.08);
  const d = sim.drone;
  if (!d || !d.alive || !projectPoint(cam, d.x, d.y, d.z, proj)) return;
  const r = Math.max(8, Math.round(d.length * proj.scale * 0.7)), x = Math.round(proj.sx), y = Math.round(proj.sy);
  const c = Math.floor(time * 6) % 2 ? CYAN : mix(CYAN, WHITE, 0.5), k = Math.max(3, r >> 2);
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const cx = x + sx * r, cy = y + sy * r;
    fillRect(fb, Math.min(cx, cx - sx * k), cy, k, 1, c);
    fillRect(fb, cx, Math.min(cy, cy - sy * k), 1, k, c);
  }
  const t = 'HOLO TARGET';
  text(fb, t, x - (textWidth(t) >> 1), y + r + 3, CYAN);
}

/** The cabinet's own face for the comms panel: a little screen with eyes and a talking mouth. */
function drawFace(fb: FrameBuffer, x: number, y: number, time: number, talking: boolean): void {
  const s = fb as unknown as Surf;
  rect(s, x, y, PW, PH, hex(0x1a1430));
  rect(s, x + 2, y + 2, PW - 4, PH - 6, hex(0x06101a));
  const blink = Math.floor(time * 10) % 37 === 0;
  for (const ex of [x + 8, x + PW - 10]) {
    if (blink) rect(s, ex, y + 11, 3, 1, CYAN);
    else { rect(s, ex, y + 8, 3, 4, CYAN); put(s, ex + 1, y + 9, WHITE); }
  }
  // The mouth: a wave while it talks, a flat smile when it does not.
  for (let i = 0; i < 12; i++) {
    const mx = x + 7 + i, h = talking ? Math.round(Math.sin(i * 0.9 + time * 18) * 2) : i === 0 || i === 11 ? -1 : 0;
    put(s, mx, y + 18 + h, PINK);
  }
  for (let yy = y + 3; yy < y + PH - 4; yy += 2) for (let xx = x + 2; xx < x + PW - 2; xx++) fb.color[yy * fb.width + xx] = dim(fb.color[yy * fb.width + xx]);
  rect(s, x + 4, y + PH - 3, PW - 8, 1, GOLD);
}

/**
 * Over everything in flight: the bezel and tag, the step and its hint, and the announcer while it speaks.
 * `top`: rows left clear at the top (the touch controls' button row). `backing`: darken the glass behind
 * the step and hint (aboard, where the deck under them is bright).
 */
export function drawSimHud(fb: FrameBuffer, sim: Tutorial, time: number, panel: boolean, top = 0, backing = false, keep = 0): void {
  const W = fb.width, H = fb.height, s = fb as unknown as Surf;
  // The bezel: dark plastic, rounded inside, a pink trim line.
  const b = 2;
  rect(s, 0, 0, W, b, BEZEL); rect(s, 0, H - b, W, b, BEZEL); rect(s, 0, 0, b, H, BEZEL); rect(s, W - b, 0, b, H, BEZEL);
  const R = 5;
  for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) {
    const dd = Math.hypot(R - x - 0.5, R - y - 0.5);
    if (dd <= R) continue;
    for (const [X, Y] of [[b + x, b + y], [W - b - 1 - x, b + y], [b + x, H - b - 1 - y], [W - b - 1 - x, H - b - 1 - y]]) fb.color[Y * W + X] = BEZEL;
  }
  const trim = mix(PINK, BEZEL, 0.45);
  rect(s, b + R, b, W - 2 * (b + R), 1, trim); rect(s, b + R, H - b - 1, W - 2 * (b + R), 1, trim);
  rect(s, b, b + R, 1, H - 2 * (b + R), trim); rect(s, W - b - 1, b + R, 1, H - 2 * (b + R), trim);
  // The tag: SIMULATION, with a red light blinking.
  const tag = 'SIMULATION', tw = textWidth(tag) + 14, tx = (W - tw) >> 1, ty = 3 + top;
  fillRect(fb, tx, ty, tw, 10, hex(0x1a0a18));
  border(fb, tx, ty, tw, 10, PINK);
  if (Math.floor(time * 2) % 2 === 0) disc(s, tx + 5, ty + 5, 1, RED);
  text(fb, tag, tx + 10, ty + 3, WHITE);
  if (sim.phase !== 'run') return;
  if (panel) {
    button(fb, 'LEAVE SIM', tx + tw + 4, ty, 'simleave', CYAN);
    if (sim.mode === 'pad') { const m = `${glyph(G.START)} MENU`; text(fb, m, tx - textWidth(m) - 4, ty + 3, CYAN); }
  }
  // The step, what to do, and how (in the words of the controls last used).
  const o = sim.objective;
  const clear = sim.clear >= 0;
  const line1 = clear ? `${o.head}  CLEAR` : `${o.head}  ${o.title}`;
  if (backing) {
    const hl = clear ? [] : wrap(sim.mode === 'pad' ? padWords(o.hint) : o.hint, W - 150);
    const bw = Math.max(textWidth(line1), ...hl.map((l) => textWidth(l))) + 12, bx = (W - bw) >> 1, by = 14 + top, bh = 9 + hl.length * 7 + 2;
    for (let y = Math.max(0, by); y < Math.min(H, by + bh); y++) for (let i = y * W + Math.max(0, bx), e = y * W + Math.min(W, bx + bw); i < e; i++) fb.color[i] = dim(dim(fb.color[i]));
  }
  if (!clear || Math.floor(time * 4) % 2 === 0) {
    const x = (W - textWidth(line1)) >> 1;
    text(fb, o.head, x, 16 + top, GOLD);
    text(fb, line1.slice(o.head.length), x + textWidth(o.head), 16 + top, clear ? GREEN : WHITE);
  }
  if (!clear) {
    const hl = wrap(sim.mode === 'pad' ? padWords(o.hint) : o.hint, W - 150);
    hl.forEach((l, i) => text(fb, l, (W - textWidth(l)) >> 1, 24 + top + i * 7, CYAN));
  }
  // Progress pips under the tag's foot.
  for (let i = 0; i < sim.stepCount; i++) rect(s, (W >> 1) - sim.stepCount * 2 + i * 4, 13 + top, 3, 1, i + 1 < sim.stepNumber || (i + 1 === sim.stepNumber && clear) ? GREEN : i + 1 === sim.stepNumber ? GOLD : hex(0x3a3450));
  // The announcer, while the line types out and for a few seconds after.
  if (!panel || !sim.say || sim.sayT > sim.say.length / 48 + 5) return;
  // (`keep`: a column at each side left clear, for the touch buttons on foot.)
  const pw = Math.min(W - 8 - 2 * keep, 340), tx2 = PW + 10;
  const lines = wrap(sim.say, pw - tx2 - 6);
  const ph = Math.max(PH + 8, 12 + lines.length * 7 + 6);
  const px = (W - pw) >> 1, py = H - ph - 6;
  fillRect(fb, px, py, pw, ph, hex(0x0c0e18));
  border(fb, px, py, pw, ph, PINK);
  region(px, py, pw, ph, 'panel');
  drawFace(fb, px + 4, py + 4, time, sim.chars < sim.say.length);
  text(fb, `${SIM_VOICE} - CABINET VOICE`, px + tx2, py + 4, PINK);
  let left = Math.floor(sim.chars);
  lines.forEach((l, i) => {
    text(fb, l.slice(0, Math.max(0, left)), px + tx2, py + 12 + i * 7, WHITE);
    left -= l.length + 1;
  });
}

/** The end card: SIMULATION COMPLETE, the rank, the numbers, and how to go on. */
export function drawSimCard(fb: FrameBuffer, sim: Tutorial, time: number, touch: boolean): void {
  const W = fb.width, H = fb.height, s = fb as unknown as Surf, t = sim.cardT;
  rect(s, 0, 0, W, H, hex(0x060818));
  for (let i = 0; i < 90; i++) {
    const x = (i * 97 + Math.floor(time * (20 + (i % 4) * 25))) % W, y = (i * 61) % H;
    put(s, x, y, i % 6 ? hex(0x3a3f5a) : WHITE);
  }
  const cx = W >> 1;
  const at = (y: number, str: string, c: number, k = 1): void => {
    const w = textWidth(str) * k;
    if (k === 1) text(fb, str, cx - (w >> 1), y, c);
    else drawTextScaled(fb, str, cx - (w >> 1), y, c, k, k <= 2 ? shade(c, 0.3) : undefined);
  };
  const y0 = Math.max(16, Math.round(H * 0.14));
  // A high-score frame round the lot.
  const fw = Math.min(W - 16, 280), fh = Math.min(H - y0 - 30, 126);
  border(fb, cx - (fw >> 1), y0 - 8, fw, fh, mix(PINK, hex(0x060818), 0.4));
  at(y0, SIM_NAME, PINK);
  at(y0 + 10, 'SIMULATION COMPLETE', GOLD, 2);
  // The rank lands with a flash, then glows in cycling neon.
  if (t > 0.5) {
    const k = Math.min(W < 420 ? 4 : 5, 2 + Math.floor((t - 0.5) * 12));
    const cols = [GOLD, PINK, CYAN, WHITE];
    at(y0 + 32, sim.rank, cols[Math.floor(time * 6) % cols.length], k);
    if (t < 0.7) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (bayer(x, y) < (0.7 - t) * 3) fb.color[y * W + x] = mix(fb.color[y * W + x], WHITE, 0.5);
  }
  const m = Math.floor(sim.time / 60), sec = Math.floor(sim.time % 60);
  const rows = [
    `TIME   ${m}:${sec < 10 ? '0' : ''}${sec}`,
    `HITS   ${sim.hits}`,
    `SCORE  ${String(sim.score).padStart(6, '0')}`,
  ];
  if (t > 0.9) rows.forEach((r, i) => at(y0 + 68 + i * 9, r, WHITE));
  const quip = sim.left ? `LEFT AT STEP ${sim.stepNumber} OF ${sim.stepCount}. THE CABINET SAVED YOUR SEAT.`
    : sim.rank === 'ACE' ? 'THE CABINET HAS NOTHING LEFT TO TEACH YOU.'
    : sim.rank === 'HOTSHOT' ? 'SOLID FLYING. THE CABINET IS QUIETLY IMPRESSED.'
    : 'EVERYONE STARTS SOMEWHERE. USUALLY RIGHT HERE.';
  if (t > 1.2) wrap(quip, fw - 12).forEach((l, i) => at(y0 + 100 + i * 8, l, CYAN));
  const key = sim.mode === 'pad' ? glyph(G.A) : touch ? 'TAP' : 'ENTER';
  const go = `${key} - ${sim.lesson === 'all' ? 'LAUNCH FOR REAL' : 'RETURN TO ARCADE'}`;
  if (t > 1.5 && Math.floor(time * 2.5) % 2 === 0) at(H - 22, go, GOLD);
  region(0, 0, W, H, 'simcard');
  // Scanlines over the lot.
  for (let y = 1; y < H; y += 2) for (let i = y * W, e = i + W; i < e; i++) fb.color[i] = dim(fb.color[i]);
}
