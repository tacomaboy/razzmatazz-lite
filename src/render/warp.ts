/**
 * Jump-gate transit, drawn over the finished frame in screen space.
 *
 *   charge  (phase 1, 2.2 s)  star streaks start to stream out from the ship and
 *                             the frame edges flare just before the jump
 *   transit (phase 2, 0.55 s) a full warp tunnel over a darkened frame, then a
 *                             white-out
 *   arrive  (phase 3, 1.1 s)  the white dissolves away and the streaks die down
 *
 * No alpha blending anywhere: fades are ordered (Bayer) dither thresholds and the
 * streaks are hard one-pixel lines, so the effect stays as crisp as the world.
 */
import type { FrameBuffer } from './framebuffer';
import { BAYER4 } from '../core/math';
import { hex, mix } from './color';

const N = 240;
const ANG = new Float32Array(N), SPD = new Float32Array(N), OFF = new Float32Array(N), HUE = new Uint8Array(N);
{
  let seed = 0x9e3779b9;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < N; i++) {
    ANG[i] = rnd() * Math.PI * 2;
    SPD[i] = 0.55 + rnd() * 1.3;
    OFF[i] = rnd();
    HUE[i] = Math.floor(rnd() * 3);
  }
}
const TAIL = [hex(0x6ff3ff), hex(0xa890ff), hex(0x5aa0ff)];
const HEAD = hex(0xffffff);
const FLASH = hex(0xf4f8ff);
const VOID = hex(0x060818);

function smooth(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** `cx, cy`: the vanishing point (the player's ship on screen). */
export function drawWarp(fb: FrameBuffer, phase: number, t: number, cx: number, cy: number, time: number): void {
  if (phase === 0) return;
  const W = fb.width, H = fb.height, px = fb.color;
  const maxR = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy));
  let count = 0, len = 0, speed = 1, white = 0, edge = 0, dark = false;
  if (phase === 1) {
    const k = Math.min(1, t / 2.2);
    count = Math.floor(N * 0.5 * smooth(0.2, 1, k));
    len = 2 + 18 * k * k;
    speed = 0.3 + 1.2 * k;
    edge = smooth(0.8, 1, k) * 0.9;
  } else if (phase === 2) {
    const k = Math.min(1, t / 0.55);
    count = N;
    len = 22 + 60 * k;
    speed = 2.6;
    dark = true;
    white = smooth(0.4, 1, k);
  } else {
    const k = Math.min(1, t / 1.1);
    count = Math.floor(N * 0.45 * (1 - k));
    len = 34 * (1 - k);
    speed = 1.6 * (1 - k) + 0.2;
    white = 1 - smooth(0, 0.65, k);
  }

  // Transit: the outside world drops away behind a dithered void.
  if (dark)
    for (let y = 0; y < H; y++)
      for (let x = y & 1; x < W; x += 2) px[y * W + x] = mix(px[y * W + x], VOID, 0.75);

  // Star streaks racing outward from the vanishing point.
  for (let i = 0; i < count; i++) {
    const f = (OFF[i] + time * SPD[i] * speed) % 1;
    const r0 = f * f * maxR;
    const r1 = r0 + len * (0.25 + f * 1.2);
    const ca = Math.cos(ANG[i]), sa = Math.sin(ANG[i]);
    const steps = Math.ceil(r1 - r0);
    for (let s = 0; s <= steps; s++) {
      const r = r0 + s;
      const x = Math.round(cx + ca * r), y = Math.round(cy + sa * r);
      if (x < 0 || y < 0 || x >= W || y >= H) break;
      px[y * W + x] = s >= steps - 1 ? HEAD : TAIL[HUE[i]];
    }
  }

  // Edge flare (charge) and white-out (transit/arrival), both dithered.
  if (edge > 0 || white > 0) {
    const inv = 1 / (maxR * maxR);
    for (let y = 0; y < H; y++) {
      const dy = y - cy;
      for (let x = 0; x < W; x++) {
        const th = BAYER4[((y & 3) << 2) | (x & 3)];
        let a = white;
        if (edge > 0) {
          const dx = x - cx;
          a = Math.max(a, edge * (dx * dx + dy * dy) * inv * 1.6 - 0.25);
        }
        if (th < a) px[y * W + x] = FLASH;
      }
    }
  }
}
