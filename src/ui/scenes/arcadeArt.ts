/**
 * The arcade's cabinets, shared by the opening's arcade scene (ui/arcade.ts) and the arcade room
 * at the ports (rooms.ts), so both are the same place: neon upright cabinets, each with an attract
 * picture of its own.
 */
import { hex, mix, shade } from '../../render/color';
import { INK, disc, glow, put, rect, type Surf } from './kit';
import type { Stage } from './stage';

const WHITE = hex(0xeef2f6), GOLD = hex(0xf2d36b), DIM = hex(0x6b7288);
/** The attract screens' and marquees' colours, cabinet by cabinet. */
export const NEON = [0xff4fa8, 0x5ff0ff, 0xffd84a, 0x7aff7a, 0xff8a3a, 0xb27aff].map(hex);
export const CAB = {
  cab: hex(0x1e1838), cabLo: hex(0x141026), cabHi: hex(0x2e2654), glass: hex(0x05060c), metal: hex(0x5a5e70),
};

/** An upright cabinet, 26 wide, feet at `by`: side panel, marquee, screen bezel, control deck, coin door. */
export function cabinetArt(s: Surf, x: number, by: number, k: number): void {
  const C = CAB, w = 26, h = 56, top = by - h, col = NEON[k % NEON.length];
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
  disc(s, x + 6, top + 28, 1, hex(0xd04040));
  for (let b = 0; b < 3; b++) put(s, x + 12 + b * 3, top + 32, NEON[(k + b + 1) % NEON.length]);
  // Coin door, two lit slots.
  rect(s, x + 8, by - 14, 10, 9, C.cabLo);
  put(s, x + 11, by - 11, hex(0xff7a2a));
  put(s, x + 15, by - 11, hex(0xff7a2a));
}

/** An attract-mode picture, on a 20x16 screen at (x, y): every cabinet shows something of its own. */
export function attractArt(s: Surf, x: number, y: number, k: number, t: number): void {
  const w = 20, h = 16, col = NEON[k % NEON.length];
  rect(s, x, y, w, h, CAB.glass);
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

/**
 * The arcade's door on a port's concourse, for the bases that have one (game/arcadePlay.ts). Each
 * set lays out its own services, so this finds a stretch of wall no other door, sign or ship is
 * using and puts a neon doorway there, standing on the line the other doors stand on.
 */
export function arcadeDoor(st: Stage): void {
  if (!st.has.has('arcade') || st.hot.some((h) => h.id === 'arcade')) return;
  const s = st.bg, W = st.W, k = st.kit, planet = st.ctx.kind === 'planet';
  const doors = st.hot.filter((h) => h.id !== 'repair');
  const bottoms = (doors.length ? doors : st.hot).map((h) => h.y + h.h).sort((a, b) => a - b);
  const base = bottoms.length ? bottoms[bottoms.length >> 1] : st.bot - 8;
  const w = 28, h = 30, pad = planet ? 6 : 0;
  const avoid = [...st.hot, ...(st.ship ? [st.ship] : [])];
  let best = -1, bestGap = -1, y0 = 0;
  // The free spot with the most room round it (nearest the middle on a tie). On the concourse the
  // doorway stands on the doors' own line, or close to it; on a planet it is a shed on whatever
  // open ground there is. A narrow screen may leave no room for the sign too: then the door alone.
  const pref = Math.max(st.top + 14, base - h);
  const rows: number[] = [];
  for (let row = st.top + 14; row + h <= st.bot - 2; row += 2) if (planet || Math.abs(row - pref) <= 36) rows.push(row);
  rows.sort((a, b) => Math.abs(a - pref) - Math.abs(b - pref));
  for (const up of [12, 0]) {
    for (const row of rows) {
      for (let x = 4 + pad; x + w < W - 4 - pad; x += 2) {
        const r = { x: x - pad, y: row - up, w: w + 2 * pad, h: h + up + (planet ? 4 : 0) };
        let gap = 1e9;
        for (const a of avoid) {
          if (r.x < a.x + a.w + 3 && r.x + r.w > a.x - 3 && r.y < a.y + a.h && r.y + r.h > a.y) { gap = -1; break; }
          gap = Math.min(gap, Math.abs(a.x + a.w / 2 - (x + w / 2)));
        }
        if (gap > bestGap || (gap === bestGap && Math.abs(x - W / 2) < Math.abs(best - W / 2))) { bestGap = gap; best = x; y0 = row; }
      }
      if (bestGap >= 0) break;
    }
    if (bestGap >= 0) break;
  }
  if (best < 0 || bestGap < 0) return;
  const x = best;
  const pink = NEON[0], cyan = NEON[1];
  if (planet) {
    // A low prefab shed round the door, in the port's colours.
    const p = st.p;
    rect(s, x - pad - 1, y0 - 6, w + 2 * pad + 2, h + 10, INK);
    rect(s, x - pad, y0 - 5, w + 2 * pad, h + 8, p.wall);
    rect(s, x - pad, y0 - 5, w + 2 * pad, 3, p.trim);
    rect(s, x - pad, y0 + h + 1, w + 2 * pad, 2, shade(p.wall, 0.6));
  }
  rect(s, x - 2, y0 - 2, w + 4, h + 3, INK);
  rect(s, x - 1, y0 - 1, w + 2, h + 1, shade(pink, 0.7));
  rect(s, x, y0, w, h, hex(0x120a24));
  glow(s, x + w / 2, y0 + h * 0.6, w, h * 0.8, pink, 0.4);
  // A doorway full of cabinet glow: two screens, seen from the dark.
  for (let i = 0; i < 2; i++) attractArt(s, x + 4 + i * 2, y0 + 8 + i * 3, i + 1, 0);
  rect(s, x + 2, y0 + h - 4, w - 4, 4, hex(0x0c0d26));
  const sg = k.sign(s, x + w / 2, y0 - 12, 'ARCADE', pink, 'arcade');
  rect(s, x + 1, y0, w - 2, 1, cyan);
  st.blink(x + 1, y0 + 2, cyan, 1.1, 0, 0.5, 2, 2);
  st.blink(x + w - 3, y0 + 2, pink, 1.1, 0.5, 0.5, 2, 2);
  st.spot('arcade', Math.min(x, sg.x), sg.y - 1, Math.max(x + w, sg.x + sg.w) - Math.min(x, sg.x), y0 + h - sg.y + 1);
}
