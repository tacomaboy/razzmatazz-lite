/**
 * A new game's short arcade scene, between the starter-ship page and the flight sim (docs/tutorial-plan.md).
 *
 *   1. The arcade by the flight deck at Kestrel Haven: neon cabinets glowing in the dark, their
 *      attract screens running, a couple of regulars hunched over the sticks, and the robot duo from
 *      the bars (off duty, two-player at a table cabinet). Razz walks in with Corwin's case, sets it
 *      down and climbs into STARHAND DELUXE, a sit-down flight-sim cabinet.
 *   2. Close on the cabinet's screen: it boots, reads Razz's docking record, loads the very ship just
 *      picked, takes a coin and says READY. Then the sim (game/tutorial.ts) takes over in flight.
 *
 * Drawn in the opening's style and scale (ui/opening.ts), in the game's framebuffer, a few seconds
 * long. Enter or a tap moves on a shot, Esc skips. main.ts carries the opening's answers through it.
 */
import type { FrameBuffer } from '../render/framebuffer';
import { Camera } from '../render/camera';
import { makeInstance, type StackRenderer } from '../render/stack';
import { hex, mix, shade } from '../render/color';
import { sfx } from '../audio/sound';
import { drawTextScaled, fillRect, textWidth } from './font';
import { border, region, text } from './menus';
import { CLASSES, RACES, modelId } from '../game/races';
import { voxelModel } from '../game/shipModels';
import { SIM_NAME } from '../game/tutorial';
import { INK, bayer, disc, glow, hash2, line, poly, put, rect, type Surf } from './scenes/kit';
import { drawFigure } from './scenes/figures';
import { robotDJ } from './scenes/rooms';
import type { OpeningInput, Starter } from './opening';

const H_ = hex;
const WHITE = H_(0xeef2f6), GOLD = H_(0xf2d36b), PINK = H_(0xff4fa8), CYAN = H_(0x5ff0ff), DIM = H_(0x6b7288);
/** The attract screens' and marquees' colours, cabinet by cabinet. */
const NEON = [0xff4fa8, 0x5ff0ff, 0xffd84a, 0x7aff7a, 0xff8a3a, 0xb27aff].map(H_);
const C = {
  ceil: H_(0x07060e), wall: H_(0x110d20), wallLo: H_(0x0d0a19), seam: H_(0x1a1530), floor: H_(0x0c0d26), floorLo: H_(0x090a1c),
  cab: H_(0x1e1838), cabLo: H_(0x141026), cabHi: H_(0x2e2654), glass: H_(0x05060c), metal: H_(0x5a5e70),
  // Razz (as in the cabin).
  skin: H_(0xb07a52), hair: H_(0x2a1e2a), streak: H_(0x3ad8c8), tee: H_(0x8a909c), jacket: H_(0xd8742c), jacketLo: H_(0xa0541e), pants: H_(0x3a4050), boots: H_(0x24242c),
  case: H_(0x3a3e4a), caseTrim: H_(0xb08a3a),
  // The sim cabinet: deep blue with a gold star.
  sim: H_(0x1c2a6a), simLo: H_(0x121c4a), simHi: H_(0x3a52b0), seat: H_(0x2a2a34), seatHi: H_(0x44444f),
};

/** Seconds: the room shot, and the screen shot. */
const ROOM_T = 4.7, SCREEN_T = 3.4;
/** Beats a second for the robots' nodding (the bar song's tempo). */
const BPS = 116 / 60;

export class Arcade {
  shot: 'room' | 'screen' = 'room';
  /** Seconds into the shot, and into the scene. */
  t = 0;
  all = 0;
  done = false;
  private W = 0;
  private H = 0;
  private bg = new Uint32Array(0);
  private cam = new Camera();
  /** Scratch for Razz, copied out with an ink outline. */
  private fig: Surf = { width: 56, height: 72, color: new Uint32Array(56 * 72) };
  // Layout (set by build).
  private cx = 0; private fl = 0; private lane = 0; private simX = 0; private simB = 0; private door = 0;
  private cabs: { x: number; k: number }[] = [];

  constructor(readonly ship: Starter, readonly flags: string[], readonly log: string[]) {}

  /** Enter or a tap: on to the screen, then into the sim. Esc: straight into the sim. */
  handle(input: OpeningInput, clicked: string | null): void {
    if (input.pressed('Escape') || clicked === 'op:skip') { sfx('uiBack'); this.finish(); return; }
    if (input.pressed('Enter') || input.pressed('Space') || clicked === 'op:scene') this.next();
  }

  next(): void {
    if (this.shot === 'room') this.go('screen');
    else this.finish();
  }

  private go(s: 'room' | 'screen'): void {
    this.shot = s;
    this.t = 0;
    if (s === 'screen') sfx('uiTab');
  }

  private finish(): void {
    this.done = true;
  }

  update(dt: number): void {
    if (this.done) return;
    const was = this.t;
    this.t += dt;
    this.all += dt;
    const at = (s: number): boolean => was < s && this.t >= s;
    if (this.shot === 'room') {
      if (at(0.5)) sfx('door');
      if (at(3.35)) sfx('pickup');
      if (at(3.75)) sfx('uiSelect');
      if (this.t >= ROOM_T) this.go('screen');
    } else {
      if (at(0.05)) sfx('mapOpen');
      if (at(1.9)) sfx('credits');
      if (at(2.4)) sfx('objective');
      if (this.t >= SCREEN_T) this.finish();
    }
  }

  draw(fb: FrameBuffer, stacks: StackRenderer | null, _dt: number): void {
    if (fb.width !== this.W || fb.height !== this.H) this.build(fb.width, fb.height);
    region(0, 0, this.W, this.H, 'op:scene');
    if (this.shot === 'room') this.drawRoom(fb);
    else this.drawScreen(fb, stacks);
    // SKIP, quietly in the corner (as in the opening).
    const W = this.W, sk = 'ESC  SKIP', sx = W - textWidth(sk) - 6;
    const hot = region(sx - 3, 3, textWidth(sk) + 6, 10, 'op:skip');
    fillRect(fb, sx - 3, 3, textWidth(sk) + 6, 10, hot ? H_(0x2a3150) : H_(0x0c0e18));
    border(fb, sx - 3, 3, textWidth(sk) + 6, 10, hot ? WHITE : H_(0x3a4060));
    text(fb, sk, sx, 5, hot ? WHITE : H_(0x9aa4c8));
  }

  // ---- the room, painted once per size ------------------------------------------------------------

  private build(W: number, H: number): void {
    this.W = W;
    this.H = H;
    this.bg = new Uint32Array(W * H);
    const s: Surf = { width: W, height: H, color: this.bg };
    const cx = (this.cx = W >> 1);
    const fl = (this.fl = H - 74);
    this.lane = fl + 30;
    this.simB = fl + 34;
    this.simX = cx + 58;
    this.door = cx - 226;
    // Ceiling, back wall with panel seams, the carpet.
    rect(s, 0, 0, W, 20, C.ceil);
    rect(s, 0, 20, W, fl - 20, C.wall);
    for (let x = (cx % 40) - 40; x < W; x += 40) rect(s, x, 22, 1, fl - 22, C.seam);
    rect(s, 0, fl - 8, W, 8, C.wallLo);
    rect(s, 0, fl, W, H - fl, C.floor);
    // The carpet: dark, with the neon confetti every arcade has underfoot.
    for (let y = fl + 1; y < H; y++)
      for (let x = 0; x < W; x++) {
        const h = hash2(x >> 1, y >> 1, 7);
        if (h < 0.018) put(s, x, y, shade(NEON[Math.floor(h * 1000) % NEON.length], 0.55));
        else if (((x + y) & 15) === 0 && h < 0.3) put(s, x, y, C.floorLo);
      }
    rect(s, 0, fl, W, 1, H_(0x2a2350));
    // A doorway on the left, light from the promenade spilling in.
    const dx = this.door;
    rect(s, dx - 2, fl - 64, 34, 64, H_(0x2a2a3a));
    rect(s, dx, fl - 62, 30, 62, H_(0x8a8aa0));
    rect(s, dx + 2, fl - 60, 26, 60, H_(0xb4b0c0));
    poly(s, [dx, fl, dx + 30, fl, dx + 48, H, dx - 14, H], mix(C.floor, H_(0x8a8aa0), 0.22));
    // The cabinets along the back wall (every other one has a marquee colour of its own).
    this.cabs = [-188, -158, -128, -2, 28, 196, 226].map((o, k) => ({ x: cx + o, k }));
    for (const c of this.cabs) this.cabinet(s, c.x, fl + 2, c.k);
    // The cocktail table the robots play at.
    // (Painted per frame: they stand behind it.)
  }

  /** An upright cabinet, 26 wide, feet at `by`: side panel, marquee, screen bezel, control deck, coin door. */
  private cabinet(s: Surf, x: number, by: number, k: number): void {
    const w = 26, h = 56, top = by - h, col = NEON[k % NEON.length];
    rect(s, x - 1, top - 1, w + 2, h + 1, INK);
    rect(s, x, top, w, h, C.cab);
    rect(s, x, top, 3, h, C.cabLo);
    rect(s, x + w - 2, top, 2, h, C.cabHi);
    // Marquee.
    rect(s, x + 1, top + 1, w - 2, 8, shade(col, 0.75));
    rect(s, x + 3, top + 3, w - 6, 1, mix(col, WHITE, 0.6));
    rect(s, x + 5, top + 5, w - 10, 2, shade(col, 0.45));
    // Screen bezel (the picture is drawn per frame).
    rect(s, x + 3, top + 11, w - 6, 18, INK);
    // Control deck: a sloped ledge with a stick and buttons.
    rect(s, x - 2, top + 31, w + 4, 5, C.cabHi);
    rect(s, x - 2, top + 36, w + 4, 1, INK);
    rect(s, x + 6, top + 29, 1, 3, C.metal);
    disc(s, x + 6, top + 28, 1, H_(0xd04040));
    for (let b = 0; b < 3; b++) put(s, x + 12 + b * 3, top + 32, NEON[(k + b + 1) % NEON.length]);
    // Coin door, two lit slots.
    rect(s, x + 8, by - 14, 10, 9, C.cabLo);
    put(s, x + 11, by - 11, H_(0xff7a2a));
    put(s, x + 15, by - 11, H_(0xff7a2a));
  }

  /** An attract-mode picture, on an 20x16 screen at (x, y): every cabinet shows something of its own. */
  private attract(s: Surf, x: number, y: number, k: number, t: number): void {
    const w = 20, h = 16, col = NEON[k % NEON.length];
    rect(s, x, y, w, h, C.glass);
    const kind = k % 5, f = Math.floor(t * 12);
    if (kind === 0) {
      // A starfield streaming by, a ship weaving through it.
      for (let i = 0; i < 9; i++) put(s, x + ((i * 7 + f * (1 + (i % 3))) % w), y + ((i * 5) % h), DIM);
      const sy = y + 8 + Math.round(Math.sin(t * 3) * 4);
      rect(s, x + 6, sy, 3, 1, col); put(s, x + 9, sy, WHITE);
    } else if (kind === 1) {
      // Bricks dropping and stacking, cleared every few seconds.
      const n = f % 40;
      for (let i = 0; i < n; i++) put(s, x + 1 + ((i * 7) % (w - 2)), y + h - 1 - Math.floor(i / (w - 2) * 3) - (i % 2), NEON[i % NEON.length]);
      put(s, x + 1 + (((n + 1) * 7) % (w - 2)), y + (f * 2) % h, WHITE);
    } else if (kind === 2) {
      // A ball bouncing about with its trail.
      for (let i = 4; i >= 0; i--) {
        const tt = t - i * 0.05;
        const bx = Math.abs(((tt * 23) % (2 * (w - 2))) - (w - 2)), by = Math.abs(((tt * 17) % (2 * (h - 2))) - (h - 2));
        put(s, x + 1 + Math.round(bx), y + 1 + Math.round(by), i ? shade(col, 0.5) : WHITE);
      }
    } else if (kind === 3) {
      // HI SCORE, the digits rolling.
      rect(s, x + 2, y + 3, w - 4, 1, col);
      for (let i = 0; i < 5; i++) rect(s, x + 3 + i * 3, y + 7, 2, 3, (f + i) % 4 ? col : WHITE);
      if (f % 6 < 3) rect(s, x + 4, y + 12, w - 8, 1, GOLD);
    } else {
      // A road rushing at the viewer.
      for (let i = 0; i < 6; i++) {
        const yy = y + 4 + ((i * 3 + f) % 12);
        const half = Math.round((yy - y - 3) * 0.7);
        put(s, x + 10 - half, yy, col); put(s, x + 10 + half, yy, col);
        if ((i + f) % 2) put(s, x + 10, yy, WHITE);
      }
    }
    // Scanlines.
    for (let yy = y + 1; yy < y + h; yy += 2) for (let xx = x; xx < x + w; xx++) {
      const i = yy * s.width + xx;
      if (xx >= 0 && xx < s.width && yy >= 0 && yy < s.height) s.color[i] = shade(s.color[i], 0.7);
    }
  }

  private drawRoom(fb: FrameBuffer): void {
    const s = fb as unknown as Surf, W = this.W, H = this.H, fl = this.fl, cx = this.cx, t = this.t, all = this.all;
    fb.color.set(this.bg);
    // Neon tubes along the ceiling, and the sign.
    for (let x = 0; x < W; x++) {
      put(s, x, 14, (x >> 3) % 2 ? PINK : shade(PINK, 0.8));
      if ((x & 3) !== 0) put(s, x, 17, shade(CYAN, 0.7));
    }
    glow(s, W / 2, 15, W * 0.6, 8, PINK, 0.35);
    const sign = 'ARCADE', sw = textWidth(sign) * 3, sx = cx - 62 - (sw >> 1), sy = 34;
    // One letter flickers now and then.
    const flick = hash2(Math.floor(all * 8), 3, 5) < 0.12 ? 3 : -1;
    glow(s, sx + sw / 2, sy + 7, sw * 0.8, 16, PINK, 0.5);
    for (let i = 0; i < sign.length; i++) drawTextScaled(fb, sign[i], sx + i * 12, sy, i === flick ? shade(PINK, 0.35) : PINK, 3, shade(PINK, 0.3));
    text(fb, 'PLAY  PLAY  PLAY', cx - 62 - (textWidth('PLAY  PLAY  PLAY') >> 1), sy + 20, (Math.floor(all * 2) % 2) ? CYAN : shade(CYAN, 0.5));
    // The attract screens, each throwing its colour on the carpet.
    for (const c of this.cabs) {
      const top = fl + 2 - 56;
      glow(s, c.x + 13, fl + 8, 22, 6, NEON[c.k % NEON.length], 0.4);
      glow(s, c.x + 13, top + 20, 18, 14, NEON[c.k % NEON.length], 0.2);
      this.attract(s, c.x + 3, top + 12, c.k, all + c.k * 1.7);
    }
    // Regulars at two of the cabinets, backs to us.
    drawFigure(s, this.cabs[1].x + 13, fl + 12, { race: 2, role: 'spacer', h: 34, view: 'back', dir: 1, pose: 'tap', t: all, tone: 1 });
    drawFigure(s, this.cabs[4].x + 13, fl + 12, { race: 0, role: 'civilian', h: 32, view: 'back', dir: 1, pose: 'tap', t: all + 0.4, tone: 3 });
    // The robot duo, off duty: two-player at a table cabinet, nodding along.
    const tx = cx - 62, tb = fl + 18, K = 3.2, beat = all * BPS;
    // (A wash of light on the wall behind them, so their black jackets stand out.)
    glow(s, tx, tb - 30, 44, 26, mix(PINK, CYAN, 0.5), 0.55);
    robotDJ(s, tx - 14, tb, K, true, beat);
    robotDJ(s, tx + 14, tb, K, false, beat + 0.5);
    const tw = 66, ttop = tb - Math.round(4.4 * K);
    rect(s, tx - (tw >> 1) - 1, ttop - 1, tw + 2, tb - ttop + 2, INK);
    rect(s, tx - (tw >> 1), ttop, tw, tb - ttop, C.cab);
    rect(s, tx - (tw >> 1), ttop, tw, 2, mix(CYAN, WHITE, (Math.floor(all * 10) % 3) * 0.2));
    for (let i = 0; i < 8; i++) put(s, tx - 21 + i * 6, ttop + 6, NEON[(i + Math.floor(beat)) % NEON.length]);
    glow(s, tx, ttop - 4, 30, 10, CYAN, 0.35);
    // Razz, then the sim cabinet around the seat.
    this.drawSimBack(s);
    this.drawRazz(fb);
    this.drawSimFront(s);
    // The caption, typed in as in the opening.
    const l1 = 'KESTREL HAVEN - THE ARCADE BY BERTH 14', l2 = 'BEFORE LAUNCH: ONE PRACTICE RUN.';
    const n1 = Math.max(0, Math.floor((t - 0.3) * 26)), n2 = Math.max(0, Math.floor((t - 1.5) * 26));
    text(fb, l1.slice(0, n1), 8, 8 + 16, GOLD);
    text(fb, l2.slice(0, n2), 8, 16 + 16, WHITE);
    // In from black, and the cabinet's glow taking over at the end.
    const fadeIn = Math.min(1, t / 0.5);
    const out = Math.max(0, (t - (ROOM_T - 0.5)) / 0.5);
    if (fadeIn < 1 || out > 0)
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
        if (bayer(x, y) >= fadeIn) fb.color[y * W + x] = INK;
        else if (bayer(x, y) < out) fb.color[y * W + x] = mix(fb.color[y * W + x], H_(0x0a1440), 0.8);
  }

  // ---- STARHAND DELUXE: a sit-down cabinet in profile, facing right --------------------------------

  /** The plinth, the seat, the floor glow: behind Razz. */
  private drawSimBack(s: Surf): void {
    const x0 = this.simX, b = this.simB, x1 = x0 + 128;
    glow(s, x0 + 64, b + 2, 80, 8, PINK, 0.5);
    rect(s, x0 - 1, b - 11, x1 - x0 + 2, 12, INK);
    rect(s, x0, b - 10, x1 - x0, 10, C.simLo);
    rect(s, x0, b - 2, x1 - x0, 1, PINK);
    // The bucket seat: pan and a backrest leaning back.
    const sx = x0 + 30;
    rect(s, sx - 1, b - 25, 22, 6, INK);
    rect(s, sx, b - 24, 20, 4, C.seat);
    rect(s, sx, b - 24, 20, 1, C.seatHi);
    rect(s, sx + 6, b - 20, 6, 10, C.seat);
    poly(s, [sx - 2, b - 24, sx + 4, b - 24, sx, b - 52, sx - 6, b - 50], C.seat);
    line(s, sx - 6, b - 50, sx, b - 52, C.seatHi);
    // The screen's light on the seat once it is on.
    const on = this.t > 3.6 ? Math.min(1, (this.t - 3.6) / 0.8) : 0;
    if (on > 0) glow(s, x0 + 52, b - 40, 40, 26, CYAN, 0.55 * on);
  }

  /** The hood over the controls and the screen, and the marquee: in front of Razz's hands. */
  private drawSimFront(s: Surf): void {
    const x0 = this.simX, b = this.simB, x1 = x0 + 128, hx = x0 + 58, all = this.all;
    // The hood's side: a shell sloping up toward the screen end.
    const pts = [hx, b - 34, hx, b - 54, hx + 20, b - 74, x1, b - 80, x1, b - 10, hx + 10, b - 10, hx + 10, b - 34];
    const ink: number[] = [];
    for (let i = 0; i < pts.length; i += 2) ink.push(pts[i] + (pts[i] < hx + 30 ? -1 : 1), pts[i + 1] + (pts[i + 1] < b - 40 ? -1 : 1));
    poly(s, ink, INK);
    poly(s, pts, C.sim);
    // Side art: racing stripes and a gold star.
    poly(s, [hx + 14, b - 40, x1 - 4, b - 66, x1 - 4, b - 60, hx + 14, b - 34], C.simHi);
    poly(s, [hx + 14, b - 30, x1 - 4, b - 52, x1 - 4, b - 49, hx + 14, b - 27], PINK);
    const stx = x0 + 104, sty = b - 30;
    const star: number[] = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 3.5 : 8;
      star.push(stx + Math.cos(a) * r, sty + Math.sin(a) * r);
    }
    poly(s, star, GOLD);
    rect(s, hx, b - 54, 2, 20, C.simHi);
    // The yoke, sticking out under the hood's edge.
    rect(s, hx - 6, b - 36, 8, 2, C.metal);
    rect(s, hx - 7, b - 39, 2, 6, H_(0x2a2a30));
    // The marquee on the hood: the sim's name in gold neon.
    const mw = textWidth(SIM_NAME) + 10, mx = Math.round(x0 + 96 - mw / 2), my = b - 96;
    rect(s, mx - 1, my - 1, mw + 2, 13, INK);
    rect(s, mx, my, mw, 11, H_(0x120a24));
    const lit = Math.floor(all * 3) % 7 !== 0;
    rect(s, mx, my, mw, 1, lit ? PINK : shade(PINK, 0.5));
    rect(s, mx, my + 10, mw, 1, lit ? PINK : shade(PINK, 0.5));
    glow(s, mx + mw / 2, my + 5, mw * 0.7, 10, GOLD, 0.35);
    text(s as unknown as FrameBuffer, SIM_NAME, mx + 5, my + 3, GOLD);
    rect(s, mx + (mw >> 1) - 1, my + 11, 2, b - 80 - my - 11 + 4, INK);
  }

  // ---- Razz ---------------------------------------------------------------------------------------

  private limb(x0: number, y0: number, x1: number, y1: number, w: number, c: number): void {
    const f = this.fig;
    for (let k = 0; k < w; k++) line(f, x0 + k, y0, x1 + k, y1, c);
  }

  /** In profile, facing right: walking (phase ph), stepping up, or seated. `by` the feet (or the seat). */
  private drawRazz(fb: FrameBuffer): void {
    const t = this.t, f = this.fig;
    if (t < 0.45) return;
    f.color.fill(0);
    const ox = 28, oy = 58;
    const startX = Math.max(-10, this.door + 15), stopX = this.simX + 20;
    const walkEnd = 3.3, sitAt = 3.75, seatY = this.simB - 25;
    let x: number, by: number, seated = false, ph = 0, carry = true;
    if (t < walkEnd) {
      const u = (t - 0.45) / (walkEnd - 0.45);
      x = startX + (stopX - startX) * u;
      by = this.lane;
      ph = (t - 0.45) * 8;
    } else if (t < sitAt) {
      // Case down, a step up into the seat.
      const u = (t - walkEnd) / (sitAt - walkEnd);
      x = stopX + 20 * u;
      by = this.lane + (seatY + 15 - this.lane) * u;
      carry = false;
      ph = u > 0.5 ? 0.6 : 0;
    } else {
      x = this.simX + 40;
      by = seatY;
      seated = true;
      carry = false;
    }
    if (!carry) {
      // Corwin's case, on the floor by the cabinet.
      const s = fb as unknown as Surf, cx0 = stopX - 8, cy0 = this.lane;
      rect(s, cx0 - 1, cy0 - 9, 14, 10, INK);
      rect(s, cx0, cy0 - 8, 12, 8, C.case);
      rect(s, cx0, cy0 - 8, 12, 1, C.caseTrim);
      rect(s, cx0 + 4, cy0 - 10, 4, 1, C.caseTrim);
    }
    if (seated) {
      // Thigh along the seat, shin down to the pedals, back straight, hands on the yoke.
      this.limb(ox, oy - 2, ox + 11, oy - 2, 3, C.pants);
      this.limb(ox + 10, oy - 1, ox + 13, oy + 10, 3, C.pants);
      rect(f, ox + 12, oy + 10, 5, 2, C.boots);
      this.razzTop(ox, oy - 1, 0.12, 'yoke');
    } else {
      const sw = Math.sin(ph) * 5;
      this.limb(ox - 1, oy - 15, ox - 1 - sw, oy - 2, 3, shade(C.pants, 0.75));
      rect(f, ox - 1 - Math.round(sw), oy - 2, 5, 2, shade(C.boots, 0.8));
      this.limb(ox - 1, oy - 15, ox - 1 + sw, oy - 2, 3, C.pants);
      rect(f, ox - 1 + Math.round(sw), oy - 2, 5, 2, C.boots);
      this.razzTop(ox, oy - 15 + (Math.abs(Math.cos(ph)) > 0.8 ? -1 : 0), 0, carry ? 'case' : 'swing', ph);
    }
    // Copied out with an ink outline, the neon catching the top and back edges.
    const s = fb as unknown as Surf, W = s.width, Hh = s.height, src = f.color, FW = f.width;
    const dx0 = Math.round(x) - ox, dy0 = Math.round(by) - oy;
    for (let pass = 0; pass < 2; pass++)
      for (let yy = 1; yy < f.height - 1; yy++)
        for (let xx = 1; xx < FW - 1; xx++) {
          const i = yy * FW + xx, v = src[i];
          const X = dx0 + xx, Y = dy0 + yy;
          if (X < 0 || Y < 0 || X >= W || Y >= Hh) continue;
          if (pass === 0) { if (!v && (src[i - 1] || src[i + 1] || src[i - FW] || src[i + FW])) s.color[Y * W + X] = INK; }
          else if (v) s.color[Y * W + X] = !src[i - FW] || !src[i - 1] ? mix(v, PINK, 0.3) : v;
        }
  }

  /** Jacket, arms and head, from the hips (hx, hy) up; `lean` tips the torso forward. */
  private razzTop(hx: number, hy: number, lean: number, arm: 'case' | 'swing' | 'yoke', ph = 0): void {
    const f = this.fig, sx = Math.round(lean * 8);
    // The far arm, behind the body.
    if (arm === 'yoke') this.limb(hx + sx - 1, hy - 12, hx + 11, hy - 9, 2, C.jacketLo);
    else this.limb(hx + sx - 1, hy - 12, hx - 2 - Math.sin(ph) * 4, hy - 2, 2, C.jacketLo);
    // The jacket, open over the grey tee, collar up.
    for (let y = 0; y < 14; y++) {
      const o = Math.round(sx * (1 - y / 14));
      rect(f, hx - 4 + o, hy - 14 + y, 8, 1, C.jacket);
      put(f, hx - 4 + o, hy - 14 + y, C.jacketLo);
      if (y > 1 && y < 11) put(f, hx + 3 + o, hy - 14 + y, C.tee);
    }
    rect(f, hx - 4, hy - 2, 8, 1, C.jacketLo);
    rect(f, hx - 3 + sx, hy - 15, 5, 1, C.jacketLo);
    // The head: skin, the hair over the top and back with its teal streak, an eye, the nose.
    const top = hy - 23;
    rect(f, hx - 3 + sx, top, 7, 8, C.skin);
    put(f, hx + 4 + sx, top + 4, C.skin);
    rect(f, hx - 3 + sx, top - 1, 7, 3, C.hair);
    rect(f, hx - 4 + sx, top, 3, 7, C.hair);
    rect(f, hx - 1 + sx, top - 1, 4, 1, C.streak);
    put(f, hx + 2 + sx, top + 4, INK);
    put(f, hx + 2 + sx, top + 6, shade(C.skin, 0.8));
    // The near arm: on the yoke, swinging, or the case in hand.
    if (arm === 'yoke') {
      this.limb(hx + sx, hy - 12, hx + 12, hy - 8, 2, C.jacket);
      rect(f, hx + 13, hy - 9, 2, 2, C.skin);
    } else if (arm === 'case') {
      this.limb(hx + sx, hy - 12, hx + 1, hy - 3, 2, C.jacket);
      rect(f, hx + 1, hy - 3, 2, 2, C.skin);
      rect(f, hx - 4, hy - 1, 12, 8, C.case);
      rect(f, hx - 4, hy - 1, 12, 1, C.caseTrim);
      rect(f, hx - 4, hy + 6, 12, 1, shade(C.case, 0.7));
    } else {
      const sw = Math.sin(ph + Math.PI) * 4;
      this.limb(hx + sx, hy - 12, hx + sw, hy - 2, 2, C.jacket);
      rect(f, hx + Math.round(sw), hy - 2, 2, 2, C.skin);
    }
  }

  // ---- close on the screen ------------------------------------------------------------------------

  private drawScreen(fb: FrameBuffer, stacks: StackRenderer | null): void {
    const s = fb as unknown as Surf, W = this.W, H = this.H, t = this.t;
    // The cabinet around the screen: blue plastic, the bezel, the screen inset.
    rect(s, 0, 0, W, H, C.simLo);
    for (let y = 0; y < H; y += 6) rect(s, 0, y, W, 1, mix(C.simLo, C.sim, 0.5));
    const mx = Math.round(W * 0.11), my = Math.round(H * 0.1), sw = W - mx * 2, sh = H - my * 2 - 16;
    rect(s, mx - 6, my - 6, sw + 12, sh + 12, INK);
    rect(s, mx - 5, my - 5, sw + 10, sh + 10, H_(0x16161e));
    rect(s, mx, my, sw, sh, C.glass);
    // The control deck along the foot.
    rect(s, 0, H - 18, W, 18, C.sim);
    rect(s, 0, H - 18, W, 1, C.simHi);
    for (let i = 0; i < 4; i++) disc(s, (W >> 1) - 30 + i * 20, H - 9, 3, NEON[i]);
    // Power on: a line, then the picture opening out of it.
    const open = Math.min(1, t / 0.35);
    const ch = Math.max(1, Math.round(sh * open)), cy0 = my + ((sh - ch) >> 1);
    if (open < 1) {
      rect(s, mx, cy0, sw, ch, mix(C.glass, CYAN, 0.25));
      rect(s, mx, my + (sh >> 1), sw, 1, WHITE);
      return;
    }
    // Stars streaming past behind everything.
    for (let i = 0; i < 70; i++) {
      const sx = mx + ((i * 97 + Math.floor(t * (40 + (i % 5) * 30))) % sw), sy = my + ((i * 53) % sh);
      put(s, sx, sy, i % 7 ? DIM : WHITE);
    }
    const cx = W >> 1;
    // The logo.
    const lw = textWidth('STARHAND') * 3;
    drawTextScaled(fb, 'STARHAND', cx - (lw >> 1), my + 8, GOLD, 3, PINK);
    const dw = textWidth('DELUXE') * 2;
    drawTextScaled(fb, 'DELUXE', cx - (dw >> 1), my + 28, CYAN, 2);
    // The ship loaded: Razz's own hull, turning on the screen.
    const st = this.ship, name = `${RACES[st.race].name} ${CLASSES[st.cls].name}`;
    const bx = cx - 50, by = my + 42, bw = 100, bh = Math.max(30, sh - 92);
    if (stacks) this.turntable(fb, stacks, modelId(st.race, st.cls), bx, by, bw, bh);
    const lines = ['PILOT ......... RAZZ', `SHIP .......... ${name}`, 'LOADED FROM YOUR DOCKING RECORD'];
    const ty = by + bh + 2;
    lines.forEach((l, i) => {
      const n = Math.max(0, Math.floor((t - 0.6 - i * 0.35) * 40));
      text(fb, l.slice(0, n), cx - (textWidth(lines[1].length > l.length ? lines[1] : l) >> 1), ty + i * 8, i === 2 ? DIM : WHITE);
    });
    // INSERT COIN, the coin, READY.
    const msg = t < 1.9 ? (Math.floor(t * 3) % 2 ? 'INSERT COIN' : '') : t < 2.4 ? '1 CREDIT' : 'READY';
    if (msg) text(fb, msg, cx - (textWidth(msg) >> 1), my + sh - 10, msg === 'READY' ? GOLD : PINK);
    // Scanlines, and the corners dark where the glass curves away.
    for (let y = my; y < my + sh; y++) {
      const dy = (y - my) / sh - 0.5;
      for (let x = mx; x < mx + sw; x++) {
        const dx = (x - mx) / sw - 0.5, i = y * W + x;
        const v = dx * dx + dy * dy;
        if ((y & 1) || (v > 0.36 && bayer(x, y) < (v - 0.36) * 6)) fb.color[i] = shade(fb.color[i], (y & 1) ? 0.72 : 0.4);
      }
    }
    // Into the sim: the picture flares white.
    const flare = Math.max(0, (t - (SCREEN_T - 0.45)) / 0.45);
    if (flare > 0) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (bayer(x, y) < flare) fb.color[y * W + x] = mix(fb.color[y * W + x], WHITE, 0.85);
  }

  private turntable(fb: FrameBuffer, stacks: StackRenderer, id: string, bx: number, by: number, bw: number, bh: number): void {
    const model = voxelModel(id);
    if (!model) return;
    const cam = this.cam;
    cam.set({ tx: 0, ty: 0, tz: 0, yaw: 0.6 + this.t * 0.9, pitch: 0.55, fov: 0, zoom: (Math.min(bw, bh) * 1.25) / Math.max(20, model.radius * 2) });
    cam.update(fb.width, fb.height);
    cam.cx = bx + bw / 2;
    cam.cy = by + bh / 2;
    for (let yy = by + 1; yy < by + bh - 1; yy++) fb.depth.fill(Infinity, yy * fb.width + bx + 1, yy * fb.width + bx + bw - 1);
    const inst = makeInstance(model, 65001);
    inst.z = 0;
    const saved = stacks.camera;
    stacks.camera = cam;
    stacks.draw(inst);
    stacks.camera = saved;
  }
}
