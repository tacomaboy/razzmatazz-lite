/**
 * The opening: RAZZMATAZZ slams in from the right on the downbeat of the title music's drop.
 *
 * Everything is timed by the music clock (music.pos()), in bars, so what is seen lands on what is
 * heard: the title song builds for two bars, the logo flies in across the last beat of the build
 * and lands exactly on bar 2, then it pulses on every kick, and at bar 3 the subtitle fades up and
 * the title menu slides in, an item a beat. Starting a game leaves on the next bar line, as the
 * music crosses into the flight song.
 *
 * Two layers: the backdrop (a neon synthwave horizon whose grid scrolls one line per beat) is
 * pixel art in the game's framebuffer; the logo is drawn at the display's full resolution on the
 * overlay canvas, in 80s chrome with an extrusion, a neon glow and a glint that sweeps it each bar.
 */
import type { FrameBuffer } from '../render/framebuffer';
import { hex, mix } from '../render/color';
import { BAYER4 } from '../core/math';
import type { MusicPos } from '../audio/music';
import { Camera } from '../render/camera';
import { makeInstance, type StackRenderer } from '../render/stack';
import { voxelModel } from '../game/shipModels';
import { modelId } from '../game/races';

/** Title ships: one per two-bar SLOT (8 beats), appearing on a beat and flying FLIGHT beats into the sun. */
const SLOT = 8, FLIGHT = 6.5;
/** Classes the title ships are drawn from (mostly small craft, now and then a frigate or destroyer). */
const TITLE_CLASSES = [0, 0, 1, 1, 2, 3, 4, 5];

function hashN(n: number, k: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(k + 0x632be5ab, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** Bars (music time) of each moment. */
const FLY = 1.75, LAND = 2, SUBTITLE = 3;

export class Intro {
  /** 'wait': before the first key (browsers start sound only then); 'play'; 'leave': going into the game; 'done'. */
  stage: 'wait' | 'play' | 'leave' | 'done' = 'wait';
  private leaveBar = 0;
  /** The music bar the title song (re)started on: every moment below is counted from it. */
  private origin = 0;
  private logo: HTMLCanvasElement | null = null;
  private glow: HTMLCanvasElement | null = null;
  private tintC: HTMLCanvasElement | null = null;
  private tintM: HTMLCanvasElement | null = null;
  private shine: HTMLCanvasElement | null = null;
  private sizeKey = '';
  private stars: Float32Array;
  private shipCam = new Camera();
  /** Trail glow, accumulated per frame (the strongest stamp wins). */
  private trail: Float32Array | null = null;

  constructor() {
    const n = 260;
    this.stars = new Float32Array(n * 3);
    let s = 7;
    const r = (): number => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) { this.stars[i * 3] = r(); this.stars[i * 3 + 1] = r(); this.stars[i * 3 + 2] = r(); }
  }

  get active(): boolean { return this.stage !== 'done'; }
  /** The logo has landed and the game may be started. */
  ready(pos: MusicPos): boolean { return this.stage === 'play' && pos.bars - this.origin >= LAND + 0.25; }
  /** The title menu is showing (from the subtitle on). */
  menuShown(pos: MusicPos): boolean { return this.stage === 'play' && pos.bars - this.origin >= SUBTITLE; }
  /** Play the titles again from `bar` (back to the title screen from the game). */
  restart(bar: number): void {
    this.stage = 'play';
    this.origin = bar;
  }
  /** The moment the music clock says we are leaving: start the game on the next bar line. */
  leave(pos: MusicPos): void {
    if (this.stage !== 'play') return;
    this.stage = 'leave';
    this.leaveBar = Math.floor(pos.bars) + 1;
  }
  /** Bars still to go before the game shows (the leave animation runs half a bar past the bar line). */
  update(pos: MusicPos): void {
    if (this.stage === 'leave' && pos.bars >= this.leaveBar + 0.5) this.stage = 'done';
  }
  get leavingAt(): number { return this.leaveBar; }

  // ---- the backdrop (framebuffer, pixel art) --------------------------------------------------------

  /**
   * One ship at a time sweeping away from the viewer into the sunset. Ships appear on the beat (the
   * downbeat of every other bar, from the drop on), then move smoothly: a swoosh in, big, from above,
   * diving down one side of the sun and curling in, nose angled into the distance along its path,
   * shrinking on and on until it is a pinpoint far away in the sun. Each leaves a glowing trail, brightest just behind
   * it, that fades slowly and is gone as the next ship appears. Real hull models through a fixed
   * camera behind them; the distance is laid on by hand (position and size by 1 / depth).
   */
  drawShips(fb: FrameBuffer, stacks: StackRenderer, pos: MusicPos): void {
    if (this.stage === 'wait') return;
    const W = fb.width, H = fb.height;
    const beats = (pos.bars - this.origin) * 4, first = LAND * 4;
    if (beats < first) return;
    const horizon = Math.round(H * 0.62), sr = H * 0.24;
    const vx = W / 2, vy = horizon - sr * 0.3;
    // Two-bar slots: the ship appears on the downbeat and is a speck in the sun before the next one.
    const launchOf = (m: number): number => first + m * SLOT;
    const classOf = (m: number): number => TITLE_CLASSES[Math.floor(hashN(m, 2) * TITLE_CLASSES.length)];
    const lengthOf = (m: number): number => {
      const cls = classOf(m);
      return cls >= 4 ? 180 : cls >= 2 ? 150 : 130;
    };
    // Where ship m is at flight time t (0..1): screen point of its centre, its length on screen, its depth.
    const P = { x: 0, y: 0, L: 0, z: 1 };
    const at = (m: number, t: number): void => {
      const side = m % 2 ? 1 : -1;
      // Depth grows geometrically: a fast swoosh up close, then on and on, far into the sun (a pinpoint).
      const z = 0.32 * Math.pow(420, t);
      // Round the sun: it comes in from above (off the top of the screen), sweeps down its side and
      // curls in toward the sun, the angle swinging from overhead to the side as it closes.
      const r0 = (0.24 + hashN(m, 4) * 0.08) * W, e = 1 - (1 - t) * (1 - t);
      // A gentle arc: from above and to its side, swinging a little further out as it comes in.
      const a0 = -Math.PI / 2 + side * (0.35 + hashN(m, 5) * 0.2), a1 = a0 + side * 0.45;
      const ang = a0 + (a1 - a0) * e;
      P.x = vx + (r0 * Math.cos(ang)) / z;
      P.y = vy + (r0 * Math.sin(ang)) / z;
      P.L = lengthOf(m) / z;
      P.z = z;
    };

    // ---- The trails: this ship's so far, and the last one's while it fades.
    if (!this.trail || this.trail.length !== W * H) this.trail = new Float32Array(W * H);
    const acc = this.trail;
    acc.fill(0);
    let bx0 = W, by0 = H, bx1 = -1, by1 = -1;
    const stamp = (x: number, y: number, r: number, w: number): void => {
      const R = Math.ceil(r);
      const xa = Math.max(0, Math.floor(x - R)), xb = Math.min(W - 1, Math.ceil(x + R));
      const ya = Math.max(0, Math.floor(y - R)), yb = Math.min(H - 1, Math.ceil(y + R));
      if (xa > xb || ya > yb) return;
      if (xa < bx0) bx0 = xa;
      if (xb > bx1) bx1 = xb;
      if (ya < by0) by0 = ya;
      if (yb > by1) by1 = yb;
      for (let yy = ya; yy <= yb; yy++)
        for (let xx = xa; xx <= xb; xx++) {
          const d = Math.hypot(xx + 0.5 - x, yy + 0.5 - y) / (r + 0.5);
          if (d >= 1) continue;
          const v = w * (1 - d * d), i = yy * W + xx;
          if (v > acc[i]) acc[i] = v;
        }
    };
    const n = Math.floor((beats - first) / SLOT);
    for (const m of [n - 1, n]) {
      if (m < 0) continue;
      const lm = launchOf(m), tNow = Math.min(1, (beats - lm) / FLIGHT);
      if (tNow <= 0) continue;
      const end = lm + FLIGHT, next = launchOf(m + 1);
      // It fades out from the moment the ship reaches the sun until the next one appears.
      const fade = beats <= end ? 1 : Math.max(0, 1 - (beats - end) / Math.max(0.5, next - end));
      if (fade <= 0) continue;
      const after = Math.max(0, beats - end);
      let qx = 0, qy = 0, qr = 0, qw = 0, have = false;
      const steps = 140;
      for (let i = 0; i <= steps; i++) {
        const tt = (tNow * i) / steps;
        at(m, tt);
        // The trail streams from the engines; older stretches are dimmer.
        const x = P.x, y = P.y + P.L * 0.08, r = Math.min(4.5, Math.max(0.7, P.L * 0.045));
        const age = (tNow - tt) * FLIGHT + after, w = fade * Math.exp(-age / 2.6);
        if (have) {
          const off = (x < -8 && qx < -8) || (x > W + 8 && qx > W + 8) || (y < -8 && qy < -8) || (y > H + 8 && qy > H + 8);
          if (!off) {
            const k = Math.min(400, Math.ceil(Math.hypot(x - qx, y - qy) / 1.1));
            for (let j = 1; j <= k; j++) {
              const f = j / k;
              stamp(qx + (x - qx) * f, qy + (y - qy) * f, qr + (r - qr) * f, qw + (w - qw) * f);
            }
          }
        }
        qx = x; qy = y; qr = r; qw = w; have = true;
      }
    }
    // Lay the trails on: magenta where faint, white-hot cyan where fresh.
    const px = fb.color;
    for (let y = by0; y <= by1; y++)
      for (let x = bx0; x <= bx1; x++) {
        const i = y * W + x, v = acc[i];
        if (v < 0.01) continue;
        const c = px[i];
        const tr = 255 * (0.9 - 0.25 * v), tg = 80 + 170 * v, tb = 255, a = v * 0.85;
        const cr = Math.min(255, (c & 255) + tr * a), cg = Math.min(255, ((c >>> 8) & 255) + tg * a), cb = Math.min(255, ((c >>> 16) & 255) + tb * a);
        px[i] = (0xff000000 | (cb << 16) | (cg << 8) | cr) >>> 0;
      }

    // ---- The ship itself.
    const t = (beats - launchOf(n)) / FLIGHT;
    if (t < 0 || t >= 1) return;
    const race = Math.floor(hashN(n, 1) * 9);
    const model = voxelModel(modelId(race, classOf(n)));
    if (!model) return;
    // Which way it is heading on screen (a step ahead along the path).
    at(n, Math.min(0.999, t + 0.01));
    const ax = P.x, ay = P.y;
    at(n, t);
    const sx = P.x, sy = P.y, L = P.L, z = P.z, side = n % 2 ? 1 : -1;
    if (L < 0.6) return;
    let hx = ax - sx, hy = ay - sy;
    const hl = Math.hypot(hx, hy) || 1;
    hx /= hl; hy /= hl;
    // A fixed orthographic camera looking along +y, a little from above (so screen x is world x).
    const cam = this.shipCam, pitch = 0.32, sp = Math.sin(pitch), cp = Math.cos(pitch);
    cam.set({ tx: 0, ty: 0, tz: 0, yaw: 0, pitch, fov: 0, zoom: 1 });
    cam.update(W, H);
    cam.cx = 0;
    cam.cy = 0;
    const saved = stacks.camera, lx = stacks.lx, ly = stacks.ly, lz = stacks.lz, light = stacks.light;
    stacks.camera = cam;
    // Lit from above and behind the viewer, so the stern reads against the dusk.
    const ll = Math.hypot(-0.35, -0.55, 0.75);
    stacks.lx = -0.35 / ll; stacks.ly = -0.55 / ll; stacks.lz = 0.75 / ll;
    stacks.light = 1.15;
    const inst = makeInstance(model, 64000 + (n % 1000));
    inst.scale = L / Math.max(8, model.radius * 2);
    // The nose points the way it is going: along its path across the screen while it swoops (turning
    // as the path arcs), more and more into the distance as it closes on the sun. In camera terms the
    // nose is (right, up, forward) = (sin a * hx, sin a * -hy, cos a); then into world yaw and pitch.
    const al = 0.16 + 0.72 * Math.pow(1 - t, 1.2);
    const nR = Math.sin(al) * hx, nU = -Math.sin(al) * hy, nF = Math.cos(al);
    const dx = nR, dy = nU * sp + nF * cp, dz = nU * cp - nF * sp;
    inst.yaw = Math.atan2(dx, dy);
    inst.pitch = Math.asin(Math.max(-1, Math.min(1, dz)));
    // Banked into the turn, levelling out as it straightens.
    inst.roll = side * 0.35 * (1 - t) * (1 - t);
    const Y = z * 200;
    inst.x = sx;
    inst.y = Y;
    inst.z = (-sy - Y * sp) / cp;
    stacks.draw(inst);
    stacks.camera = saved;
    stacks.lx = lx; stacks.ly = ly; stacks.lz = lz;
    stacks.light = light;
    // A steady engine glow at the stern.
    const gx = sx, gy = sy + L * 0.08, r = Math.max(1.4, L * 0.1), R = Math.ceil(r * 2.2);
    for (let y = Math.floor(gy - R); y <= gy + R; y++) {
      if (y < 0 || y >= H) continue;
      for (let x = Math.floor(gx - R); x <= gx + R; x++) {
        if (x < 0 || x >= W) continue;
        const d = Math.hypot(x + 0.5 - gx, y + 0.5 - gy) / (r * 2.2);
        if (d >= 1) continue;
        const w = 0.8 * (1 - d) * (1 - d), c = px[y * W + x];
        const cr = Math.min(255, (c & 255) + 150 * w), cg = Math.min(255, ((c >>> 8) & 255) + 230 * w), cb = Math.min(255, ((c >>> 16) & 255) + 255 * w);
        px[y * W + x] = (0xff000000 | (cb << 16) | (cg << 8) | cr) >>> 0;
      }
    }
  }

  drawFb(fb: FrameBuffer, pos: MusicPos, time: number): void {
    const W = fb.width, H = fb.height, px = fb.color;
    const bars = this.stage === 'wait' ? 0 : pos.bars - this.origin;
    const kick = this.stage === 'wait' ? 0 : Math.exp(-pos.frac * 7) * (bars >= LAND ? 1 : 0.5);
    const horizon = Math.round(H * 0.62);
    // Sky: deep violet into a magenta glow at the horizon, ordered-dithered in 24 steps.
    const top = hex(0x05030f), mid = hex(0x1a0630), low = hex(0x5a1050);
    for (let y = 0; y < horizon; y++) {
      const v = y / horizon, row = y * W, brow = (y & 3) << 2;
      for (let x = 0; x < W; x++) {
        const q = Math.min(1, v * v * 1.2 + (BAYER4[brow | (x & 3)] - 0.5) / 24);
        px[row + x] = q < 0.5 ? mix(top, mid, q * 2) : mix(mid, low, (q - 0.5) * 2);
      }
    }
    // Stars: streaming out from behind the sun (drawn first, so the disc hides where they start and
    // they show through its stripes), up and outward across the sky, streaking through the build.
    const streak = this.stage === 'wait' ? 0 : bars < LAND ? Math.max(0, bars - 0.5) * 6 : Math.max(0, 3 - (bars - LAND) * 6);
    const cx = W / 2, cy = horizon, r0 = H * 0.24 * 0.45;
    for (let i = 0; i < this.stars.length / 3; i++) {
      // Only the upper half: the floor is below the horizon.
      const a = Math.PI * (1.04 + this.stars[i * 3] * 0.92), d0 = this.stars[i * 3 + 1], b = this.stars[i * 3 + 2];
      const d = (d0 + time * 0.03 * (1 + streak)) % 1;
      const r = r0 + d * d * W * 0.75;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.7;
      const len = 1 + Math.floor(streak * d * 6);
      const c = mix(hex(0x8a7ac8), hex(0xffffff), b * d);
      for (let k = 0; k < len; k++) {
        const xx = Math.round(x - Math.cos(a) * k), yy = Math.round(y - Math.sin(a) * k * 0.7);
        if (xx >= 0 && yy >= 0 && xx < W && yy < horizon - 2) px[yy * W + xx] = c;
      }
    }
    // The sun: a striped disc sinking into the horizon, swelling on the kick.
    const sr = Math.round(H * 0.24 * (1 + kick * 0.03)), sx = Math.round(W / 2), sy = horizon;
    for (let y = sy - sr; y < sy; y++) {
      if (y < 0) continue;
      const dy = y - sy, hw = Math.round(Math.sqrt(Math.max(0, sr * sr - dy * dy)));
      const v = (y - (sy - sr)) / sr;
      // Gaps that widen toward the horizon.
      const band = Math.floor((sy - y) / Math.max(2, sr * 0.11));
      if (v > 0.45 && ((sy - y) % Math.max(3, Math.round(sr * 0.11))) < Math.round((v - 0.45) * 7)) continue;
      void band;
      const c = mix(hex(0xffe066), hex(0xff2d8a), v);
      for (let x = Math.max(0, sx - hw); x < Math.min(W, sx + hw); x++) px[y * W + x] = c;
    }
    // The floor: a neon grid scrolling one line per beat, toward the viewer.
    const floorTop = hex(0x12041e), floorLow = hex(0x05020a);
    for (let y = horizon; y < H; y++) {
      const v = (y - horizon) / (H - horizon), row = y * W;
      px.fill(mix(floorTop, floorLow, v), row, row + W);
    }
    const lineC = mix(hex(0xff3fd8), hex(0xffffff), kick * 0.6), lineDim = mix(hex(0x6a1a7a), lineC, 0.4);
    const scroll = (this.stage === 'wait' ? time * 0.5 : pos.bars * 4) % 1;
    for (let i = 0; i < 14; i++) {
      // Lines at depth z = i - scroll; screen row by perspective.
      const z = i + 1 - scroll;
      const y = Math.round(horizon + (H - horizon) * (1.6 / (z + 0.6)) - (H - horizon) * 0.05);
      if (y <= horizon || y >= H) continue;
      px.fill(z < 3 ? lineC : lineDim, y * W, y * W + W);
    }
    for (let i = -14; i <= 14; i++) {
      const xb = W / 2 + i * W * 0.11;
      for (let y = horizon + 1; y < H; y++) {
        const v = (y - horizon) / (H - horizon);
        const x = Math.round(W / 2 + (xb - W / 2) * v);
        if (x >= 0 && x < W) px[y * W + x] = v > 0.4 ? lineC : lineDim;
      }
    }
    // The horizon line itself, hot.
    px.fill(mix(hex(0xff7ad8), hex(0xffffff), 0.5 + kick * 0.5), horizon * W, horizon * W + W);
    // Leaving: the picture dissolves away (the game is drawn under it next).
    if (this.stage === 'leave') {
      const a = Math.max(0, Math.min(1, (pos.bars - this.leaveBar) * 2));
      if (a > 0) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (BAYER4[((y & 3) << 2) | (x & 3)] < a) px[y * W + x] = 0;
    }
  }

  // ---- the logo (overlay canvas, full resolution) --------------------------------------------------

  private build(w: number, h: number): void {
    const key = `${w}x${h}`;
    if (key === this.sizeKey && this.logo) return;
    this.sizeKey = key;
    const F = Math.round(h * 0.16);
    const font = `italic 900 ${F}px "Arial Black", "Segoe UI Black", Impact, "Helvetica Neue", sans-serif`;
    const probe = document.createElement('canvas').getContext('2d')!;
    probe.font = font;
    const tw = probe.measureText('RAZZMATAZZ').width;
    const depth = Math.round(F * 0.14), pad = Math.round(F * 0.5);
    const cw = Math.ceil(tw + F * 0.4 + pad * 2), ch = Math.ceil(F * 1.25 + depth + pad * 2);
    const make = (): [HTMLCanvasElement, CanvasRenderingContext2D] => {
      const c = document.createElement('canvas');
      c.width = cw; c.height = ch;
      const g = c.getContext('2d')!;
      g.font = font;
      g.textBaseline = 'alphabetic';
      g.setTransform(1, 0, -0.16, 1, pad + F * 0.25, pad + F);
      return [c, g];
    };
    const [logo, g] = make();
    // Extrusion: stacked copies, darkest at the back.
    for (let d = depth; d >= 1; d--) {
      const t = d / depth;
      g.fillStyle = `rgb(${Math.round(120 - 95 * t)},${Math.round(20 - 12 * t)},${Math.round(150 - 100 * t)})`;
      g.fillText('RAZZMATAZZ', d * 0.55, d);
    }
    g.lineJoin = 'round';
    g.lineWidth = F * 0.09;
    g.strokeStyle = '#0a0418';
    g.strokeText('RAZZMATAZZ', 0, 0);
    // 80s chrome: sky above a hard horizon, sunset below.
    const gr = g.createLinearGradient(0, -F * 0.78, 0, F * 0.06);
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(0.2, '#cfeaff');
    gr.addColorStop(0.46, '#5aa8ff');
    gr.addColorStop(0.5, '#1a1240');
    gr.addColorStop(0.53, '#3a1a5a');
    gr.addColorStop(0.62, '#ff4fa8');
    gr.addColorStop(0.82, '#ffb347');
    gr.addColorStop(1, '#fff3c0');
    g.fillStyle = gr;
    g.fillText('RAZZMATAZZ', 0, 0);
    // A bright rim on the upper edges.
    g.lineWidth = F * 0.022;
    const rim = g.createLinearGradient(0, -F * 0.78, 0, -F * 0.2);
    rim.addColorStop(0, 'rgba(255,255,255,0.95)');
    rim.addColorStop(1, 'rgba(255,255,255,0)');
    g.strokeStyle = rim;
    g.strokeText('RAZZMATAZZ', 0, 0);
    this.logo = logo;
    // The neon glow (drawn under the logo) and two flat tints for the RGB split.
    const [glow, gg] = make();
    gg.setTransform(1, 0, 0, 1, 0, 0);
    gg.shadowColor = '#ff2fd0';
    gg.shadowBlur = F * 0.45;
    gg.drawImage(logo, 0, 0);
    gg.shadowColor = '#2fe8ff';
    gg.shadowBlur = F * 0.18;
    gg.drawImage(logo, 0, 0);
    this.glow = glow;
    const tint = (col: string): HTMLCanvasElement => {
      const [c, t] = make();
      t.setTransform(1, 0, 0, 1, 0, 0);
      t.drawImage(logo, 0, 0);
      t.globalCompositeOperation = 'source-in';
      t.fillStyle = col;
      t.fillRect(0, 0, cw, ch);
      return c;
    };
    this.tintC = tint('#00f0ff');
    this.tintM = tint('#ff1aa8');
    this.shine = make()[0];
  }

  drawOverlay(ctx: CanvasRenderingContext2D, pos: MusicPos, time: number): void {
    const W = ctx.canvas.width, H = ctx.canvas.height;
    if (this.stage === 'wait') {
      // Before sound may start: the prompt only.
      const a = 0.55 + 0.45 * Math.sin(time * 3);
      this.caption(ctx, 'PRESS ANY KEY', W / 2, H * 0.83, H * 0.04, `rgba(255,255,255,${a.toFixed(2)})`);
      return;
    }
    this.build(W, H);
    const logo = this.logo!, glow = this.glow!, bars = pos.bars - this.origin;
    if (bars < FLY) return;
    const lw = logo.width, lh = logo.height;
    const cx = W / 2, cy = H * 0.36;
    // Arrival: from off the right edge to the centre across the last beat of the build, slowing hard.
    let x = cx - lw / 2, trail = 0;
    if (bars < LAND) {
      const p = (bars - FLY) / (LAND - FLY);
      const e = 1 - Math.pow(1 - p, 4);
      x = W + (cx - lw / 2 - W) * e;
      trail = (1 - e) * W * 0.25;
    }
    const since = bars - LAND;
    // The slam: shake, then settle with a little overshoot.
    let sx = 0, sy = 0, scale = 1;
    if (since >= 0 && since < 0.5) {
      const d = Math.exp(-since * 14);
      sx = Math.sin(since * 210) * H * 0.012 * d;
      sy = Math.cos(since * 170) * H * 0.008 * d;
      scale = 1 + 0.08 * Math.exp(-since * 20) * Math.cos(since * 60);
    }
    // Every kick after the drop.
    if (since >= 0) scale *= 1 + 0.03 * Math.exp(-pos.frac * 8);
    let alpha = 1;
    if (this.stage === 'leave' && pos.bars >= this.leaveBar) {
      const q = Math.min(1, (pos.bars - this.leaveBar) * 2);
      scale *= 1 + q * q * 1.8;
      alpha = 1 - q;
    }
    const y = cy - lh / 2;
    ctx.save();
    ctx.globalAlpha = alpha;
    // Speed lines and the motion trail while it flies.
    if (bars < LAND) {
      ctx.fillStyle = 'rgba(255,120,230,0.55)';
      for (let i = 0; i < 18; i++) {
        const ly = y + ((i * 0.618) % 1) * lh, len = W * (0.1 + ((i * 0.37) % 1) * 0.3);
        ctx.fillRect(x + lw * 0.3, ly, len, Math.max(1, H * 0.003));
      }
      for (let k = 5; k >= 1; k--) {
        ctx.globalAlpha = alpha * 0.12 * (6 - k) / 5;
        ctx.drawImage(logo, x + trail * k * 0.4, y, lw * (1 + k * 0.04), lh);
      }
      ctx.globalAlpha = alpha;
    }
    const dw = lw * scale, dh = lh * scale, dx = x + (lw - dw) / 2 + sx, dy = y + (lh - dh) / 2 + sy;
    // Glow, pulsing on the beat.
    if (since >= 0) {
      ctx.globalAlpha = alpha * (0.55 + 0.45 * Math.exp(-pos.frac * 5));
      ctx.drawImage(glow, dx, dy, dw, dh);
      ctx.globalAlpha = alpha;
    }
    // The RGB split, wide on the slam and narrowing to nothing.
    const split = since >= 0 && since < 0.6 ? H * 0.02 * Math.exp(-since * 9) : bars < LAND ? H * 0.006 : 0;
    if (split > 0.5) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.7;
      ctx.drawImage(this.tintC!, dx - split, dy, dw, dh);
      ctx.drawImage(this.tintM!, dx + split, dy, dw, dh);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = alpha;
    }
    // The logo, with a glint sweeping across it in the first half of every bar.
    const shine = this.shine!, sg = shine.getContext('2d')!;
    sg.setTransform(1, 0, 0, 1, 0, 0);
    sg.globalCompositeOperation = 'source-over';
    sg.clearRect(0, 0, lw, lh);
    sg.drawImage(logo, 0, 0);
    const gp = since >= 0 ? (((bars % 1) + 1) % 1) * 2 : -1;
    if (gp >= 0 && gp <= 1) {
      sg.globalCompositeOperation = 'source-atop';
      const gx = -lw * 0.3 + gp * lw * 1.6;
      const band = sg.createLinearGradient(gx - lh * 0.4, 0, gx + lh * 0.4, lh);
      band.addColorStop(0, 'rgba(255,255,255,0)');
      band.addColorStop(0.5, 'rgba(255,255,255,0.85)');
      band.addColorStop(1, 'rgba(255,255,255,0)');
      sg.fillStyle = band;
      sg.fillRect(0, 0, lw, lh);
    }
    ctx.drawImage(shine, dx, dy, dw, dh);
    // The slam's flash and shockwave.
    if (since >= 0 && since < 0.35) {
      const f = Math.exp(-since * 12);
      ctx.fillStyle = `rgba(255,240,255,${(0.75 * f).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = `rgba(255,120,240,${(0.9 * f).toFixed(3)})`;
      ctx.lineWidth = H * 0.012 * f + 1;
      ctx.beginPath();
      ctx.ellipse(cx, cy, W * since * 2.2, H * since * 1.1, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // The subtitle, and PRESS ENTER blinking on the beat.
    if (bars >= SUBTITLE && this.stage === 'play') {
      const a = Math.min(1, (bars - SUBTITLE) * 3);
      this.caption(ctx, 'THE INHERITANCE', cx, cy + H * 0.13, H * 0.028, `rgba(180,240,255,${(0.85 * a).toFixed(2)})`);
    }
    ctx.restore();
  }

  private caption(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string): void {
    ctx.save();
    ctx.font = `bold ${size.toFixed(0)}px Consolas, "Cascadia Mono", ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Letter-spaced, with a magenta glow.
    const spaced = text.split('').join(' ');
    ctx.shadowColor = '#ff2fd0';
    ctx.shadowBlur = size * 0.6;
    ctx.fillStyle = color;
    ctx.fillText(spaced, x, y);
    ctx.restore();
  }
}
