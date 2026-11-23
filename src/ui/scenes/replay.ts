/**
 * Replays a built stage every frame: blits the cached backdrop, runs the
 * animations, the glass layer, the people on their lanes (sorted by depth with
 * the actor animations), the foreground layer, the effects and the blinking
 * lamps; and draws the blinking hover outline with its label plate. Shared by
 * the port scenes and the room scenes.
 */
import type { FrameBuffer } from '../../render/framebuffer';
import { darken, hex, shade } from '../../render/color';
import { worldBeat } from '../../render/worldBeat';
import { drawText, textWidth } from '../font';
import { GOLD, INK, Sp, WHITE, rect, type Rect, type Surf } from './kit';
import { walkerSprite } from './actors';
import type { Anim, Lane, Stage } from './stage';

/** Runs of opaque pixels in an overlay layer, as (start index, length) pairs. */
function spans(s: Surf): Int32Array {
  const out: number[] = [];
  const c = s.color, W = s.width;
  for (let y = 0; y < s.height; y++) {
    let i = y * W;
    const end = i + W;
    while (i < end) {
      while (i < end && c[i] === 0) i++;
      const a = i;
      while (i < end && c[i] !== 0) i++;
      if (i > a) out.push(a, i - a);
    }
  }
  return Int32Array.from(out);
}

type Layer = { y: number; lane: Lane | null; anim: Anim | null };

export class Replay {
  private glassSpans: Int32Array;
  private foreSpans: Int32Array;
  private mid: Layer[] = [];
  private front: Anim[] = [];
  private sp = new Sp();

  constructor(readonly st: Stage) {
    this.glassSpans = spans(st.glass);
    this.foreSpans = spans(st.fore);
    for (const l of st.lanes) this.mid.push({ y: l.y, lane: l, anim: null });
    for (const a of st.anims) if (a.z === 1) this.mid.push({ y: a.y, lane: null, anim: a });
    this.mid.sort((a, b) => a.y - b.y);
    // Over the foreground, nearer things last (a stable sort keeps the sets' own order).
    this.front = st.anims.filter((a) => a.z === 2).sort((a, b) => a.y - b.y);
  }

  /** Paint the whole frame at `time`; `under` paints what is seen behind the glass (the pilot's ship in the bay). */
  frame(fb: FrameBuffer, time: number, under?: (fb: FrameBuffer) => void): void {
    const st = this.st, px = fb.color;
    px.set(st.bg.color);
    for (const a of st.anims) if (a.z === 0) a.draw(fb, time);
    if (under) under(fb);
    this.blit(px, st.glass.color, this.glassSpans);
    for (const m of this.mid) {
      if (m.anim) m.anim.draw(fb, time);
      else if (m.lane) this.drawLane(fb, m.lane, time);
    }
    this.blit(px, st.fore.color, this.foreSpans);
    for (const a of this.front) a.draw(fb, time);
    for (const bl of st.blinks) {
      if (worldBeat.enabled) {
        // Keep beacons visible between kicks so the marker can always be read.
        rect(fb, bl.x, bl.y, bl.w, bl.h, shade(bl.c, 0.77 + worldBeat.kick * 0.18));
        continue;
      }
      const f = (((time * bl.rate + bl.ph) % 1) + 1) % 1;
      if (f < bl.duty) rect(fb, bl.x, bl.y, bl.w, bl.h, bl.c);
    }
  }

  private blit(px: Uint32Array, src: Uint32Array, sp: Int32Array): void {
    for (let i = 0; i < sp.length; i += 2) px.set(src.subarray(sp[i], sp[i] + sp[i + 1]), sp[i]);
  }

  /** The people on one lane: walkers pace its length and turn at the ends; idlers stand and look about. */
  private drawLane(fb: FrameBuffer, ln: Lane, t: number): void {
    const sp = this.sp, len = Math.max(1, ln.x1 - ln.x0), W = fb.width;
    for (const p of this.st.people) {
      if (p.lane !== ln) continue;
      let x: number, dir: number, fr = 0;
      if (p.idle) {
        x = p.x;
        dir = ((Math.floor(t * 0.25 + p.ph) * 2654435761) >>> 0) % 3 === 0 ? -1 : 1;
      } else {
        const q = (p.ph + p.speed * t) % (2 * len);
        x = q < len ? ln.x0 + q : ln.x1 - (q - len);
        dir = q < len ? 1 : -1;
        fr = (((t * p.speed + p.ph) / 3) | 0) & 1;
      }
      // contact shadow (two rows), then the inked figure
      const xi = Math.round(x);
      for (let r = 0; r < 2; r++) {
        const row = ln.y + 1 + r;
        if (row < 0 || row >= fb.height) continue;
        for (let i = -2 - ln.t + r; i <= 2 + ln.t - r; i++) { const xx = xi + i; if (xx >= 0 && xx < W) fb.color[row * W + xx] = darken(fb.color[row * W + xx], r ? 0.7 : 0.5); }
      }
      sp.clear();
      walkerSprite(sp, p.race, fr, ln.t, p.skin, p.garb);
      sp.flush(fb, x, ln.y, dir, true);
    }
  }
}

/** The blinking outline and label plate on a hovered hotspot. */
export function hoverBox(fb: FrameBuffer, h: Rect, label: string, time: number): void {
  const on = ((time * 3) | 0) & 1;
  const c = on ? GOLD : hex(0xfff4c0);
  rect(fb, h.x - 1, h.y - 1, h.w + 2, 1, INK); rect(fb, h.x - 1, h.y + h.h, h.w + 2, 1, INK);
  rect(fb, h.x - 1, h.y - 1, 1, h.h + 2, INK); rect(fb, h.x + h.w, h.y - 1, 1, h.h + 2, INK);
  rect(fb, h.x, h.y, h.w, 1, c); rect(fb, h.x, h.y + h.h - 1, h.w, 1, c);
  rect(fb, h.x, h.y, 1, h.h, c); rect(fb, h.x + h.w - 1, h.y, 1, h.h, c);
  const pw = textWidth(label) + 6, ph = 9;
  let lx = Math.round(h.x + h.w / 2 - pw / 2);
  lx = Math.max(2, Math.min(fb.width - pw - 2, lx));
  let ly = h.y - ph - 3;
  if (ly < 23) ly = h.y + h.h + 3;
  ly = Math.max(23, Math.min(fb.height - 12 - ph, ly));
  rect(fb, lx - 1, ly - 1, pw + 2, ph + 2, INK);
  rect(fb, lx, ly, pw, ph, hex(0x14182a));
  rect(fb, lx, ly, pw, 1, GOLD); rect(fb, lx, ly + ph - 1, pw, 1, GOLD);
  rect(fb, lx, ly, 1, ph, GOLD); rect(fb, lx + pw - 1, ly, 1, ph, GOLD);
  drawText(fb, label, lx + 3, ly + 2, WHITE);
}
