/**
 * Jump-gate transit and in-sector warp, drawn over the finished frame in screen space.
 * Each phase is driven by its progress k (0..1), so both drives share it:
 *
 *   charge  (phase 1)  star streaks start to stream out from the ship and the
 *                      frame edges flare just before the jump
 *   transit (phase 2)  a full warp tunnel over a darkened frame, then a white-out
 *   arrive  (phase 3)  the white dissolves away and the streaks die down
 *
 * Seen from behind the ship the streaks open out of the point she is flying at; seen
 * from above they stream past along her course (a burst out of the ship in every
 * direction would read as an explosion, not as speed).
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
const GATE_GLOW = hex(0x547ba6);

interface WarpBeat {
  beat: number;
  first?: number;
  blackout?: number;
  last?: number;
  foreground?: ReadonlySet<number>;
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * `k`: progress through the phase (0..1); `cx, cy`: the vanishing point (the ship on screen, or the point she is
 * flying at). With `radial` false the streaks run parallel instead, along the unit screen direction (`ux`, `uy`) of her course.
 * Gate jumps use a dark transit with a soft edge glow.
 */
export function drawWarp(fb: FrameBuffer, phase: number, k: number, cx: number, cy: number, time: number, ux = 0, uy = -1, radial = true, gate = false, sync?: WarpBeat): void {
  if (phase === 0) return;
  const W = fb.width, H = fb.height, px = fb.color;
  const foreground = sync?.foreground;
  const maxR = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy));
  let count = 0, len = 0, speed = 1, white = 0, edge = 0, dark = 0;
  k = Math.max(0, Math.min(1, k));
  if (phase === 1) {
    count = Math.floor(N * 0.5 * smooth(0.2, 1, k));
    len = 2 + 18 * k * k;
    speed = 0.3 + 1.2 * k;
    edge = smooth(0.8, 1, k) * 0.9;
  } else if (phase === 2) {
    count = N;
    len = 22 + 60 * k;
    speed = 2.6;
    dark = 0.75;
    white = smooth(0.4, 1, k);
  } else {
    count = Math.floor(N * 0.45 * (1 - k));
    len = 34 * (1 - k);
    speed = 1.6 * (1 - k) + 0.2;
    white = 1 - smooth(0, 0.65, k);
  }
  if (sync) {
    const first = sync.first ?? 0;
    const fraction = sync.beat - Math.floor(sync.beat);
    const kick = Math.max(0, 1 - fraction * 2.5) ** 2;
    len *= 1 + kick * (phase === 1 ? 0.85 : 0.35);
    edge = phase === 1 ? Math.min(1, edge * 0.35 + kick * k * 0.75) : 0;
    white = Math.max(sync.blackout ?? 0, (sync.last ?? 0) * 0.34);
    dark = phase === 2 ? 0.76 * smooth(0, 0.14, k) : 0;
    if (gate && phase === 3) dark = 0.68 * (1 - smooth(0, 0.5, k));
    if (phase === 2) {
      edge = kick * 0.77;
      // Each beat launches a ring. The older rings expand past the window.
      const ringColor = mix(GATE_GLOW, HEAD, 0.3 + kick * 0.5);
      for (let ring = 0; ring < 3; ring++) {
        const depth = (ring + fraction) / 2.45;
        if (depth > 1) continue;
        const radius = maxR * (0.07 + depth * depth);
        const steps = Math.min(1024, Math.ceil(radius * 3));
        for (let i = 0; i < steps; i++) {
          if ((i & 7) >= 5) continue;
          const a = i * (2 * Math.PI / steps);
          const x = Math.round(cx + Math.cos(a) * radius);
          const y = Math.round(cy + Math.sin(a) * radius * (0.7 + first * 0.3));
          if (x >= 0 && y >= 0 && x < W && y < H) {
            const at = y * W + x;
            if (!foreground?.has(fb.ids[at])) px[at] = ringColor;
          }
        }
      }
    }
  } else if (gate) {
    edge = phase === 1 ? edge * 0.55 : white * 0.5;
    dark = phase === 2 ? 0.75 * smooth(0, 0.3, k) : phase === 3 ? 0.75 * white : 0;
    white = 0;
  }

  // Transit: the outside world drops away behind a dithered void.
  if (dark)
    for (let y = 0; y < H; y++)
      for (let x = y & 1; x < W; x += 2) px[y * W + x] = mix(px[y * W + x], VOID, dark);

  // Seen from above: stars streaming astern along the course, each in its own lane.
  if (!radial) {
    const span = Math.hypot(W, H);
    for (let i = 0; i < count; i++) {
      const travel = OFF[i] + (sync ? sync.beat * SPD[i] * 0.43 : time * SPD[i] * speed * 0.8);
      const f = travel - Math.floor(travel);
      const lane = (ANG[i] / (Math.PI * 2) - 0.5) * span;
      const along = (0.5 - f) * span;
      const sx = W / 2 - uy * lane + ux * along, sy = H / 2 + ux * lane + uy * along;
      const steps = Math.ceil(len * (0.4 + SPD[i] * 0.8));
      for (let s = 0; s <= steps; s++) {
        const x = Math.round(sx + ux * s), y = Math.round(sy + uy * s);
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const at = y * W + x;
        if (!foreground?.has(fb.ids[at])) px[at] = s <= 1 ? HEAD : TAIL[HUE[i]];
      }
    }
    count = 0;
  }
  // Seen from behind (and through a gate): star streaks racing outward from the vanishing point.
  for (let i = 0; i < count; i++) {
    const travel = OFF[i] + (sync ? sync.beat * SPD[i] * 0.54 : time * SPD[i] * speed);
    const f = travel - Math.floor(travel);
    const r0 = (f * f + (sync?.first ?? 0) * 0.055) * maxR;
    const r1 = r0 + len * (0.25 + f * 1.2);
    const ca = Math.cos(ANG[i]), sa = Math.sin(ANG[i]);
    const steps = Math.ceil(r1 - r0);
    for (let s = 0; s <= steps; s++) {
      const r = r0 + s;
      const x = Math.round(cx + ca * r), y = Math.round(cy + sa * r);
      if (x < 0 || y < 0 || x >= W || y >= H) break;
      const at = y * W + x;
      if (!foreground?.has(fb.ids[at])) px[at] = s >= steps - 1 ? HEAD : TAIL[HUE[i]];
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
        const at = y * W + x;
        // The burst lights the hull from outside the window, leaving its shape visible.
        if (foreground?.has(fb.ids[at])) {
          if (white > 0) px[at] = mix(px[at], FLASH, white * 0.38);
        } else if (th < a) {
          px[at] = (gate && !sync) || (sync && th >= white) ? mix(px[at], GATE_GLOW, 0.3) : FLASH;
        }
      }
    }
  }
}
