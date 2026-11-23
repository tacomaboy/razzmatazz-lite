/**
 * The capital-ship bridge interior in three depth layers. Far: the window wall's sill,
 * ceiling structure and converging wall seams. Middle: the deck receding to the window,
 * the console row with crew at their stations, the holographic table on the big hulls.
 * Near: the side consoles, railing and steps, and the captain's chair with its armrests.
 */
import { hex, mix } from '../../render/color';
import { Ctx, Kind, bevel, h32, keypad, switchBank, vent } from './kit';
import { bridgeFlair } from './races';
import { box, radial, shadow } from './persp';
import { BAYER4 } from '../../core/math';

const HEADS = ['round', 'antenna', 'square', 'tendril', 'diamond', 'hood', 'dome'];
const STATION: Kind[] = ['hex', 'wave', 'schem', 'comms', 'engine', 'shield', 'hull'];

export interface DeckGeom {
  sill: number;
  floorTop: number;
  cTop: number;
  cBot: number;
  crew: number;
  slot: number;
  r: number;
  k: number;
}

/** Layout numbers shared by the three bridge layers. */
export function deckGeom(ctx: Ctx): DeckGeom {
  const { W, H, cls } = ctx;
  const sill = ctx.win.sill, k = cls - 5, crew = [2, 3, 4, 4, 5][k];
  return { sill, floorTop: Math.round(sill + 5), cTop: Math.round(sill + H * 0.04), cBot: Math.round(sill + H * 0.12), crew, slot: (W * 0.8) / crew, r: Math.max(3, H * 0.019), k };
}

/** Far layer: the window wall's sill, ceiling structure, converging wall and ceiling seams, an underlay. */
export function deckFar(ctx: Ctx, g: DeckGeom): void {
  const { L, R, W, H, TRIM } = ctx;
  const lo = mix(R[0], hex(0x000000), 0.35);
  L.rect(0.04 * W, g.sill, 0.96 * W, g.sill + 3, TRIM);
  L.rect(0.04 * W, g.sill + 3, 0.96 * W, g.sill + 5, R[3]);
  L.rect(0, g.floorTop, W, H, mix(R[1], R[0], 0.6));
  ceiling(ctx);
  // Walls and ceiling run back to the window wall: seams converge on the vanishing point.
  for (let i = 0; i < 9; i++) {
    const y = H * (0.02 + i * 0.07);
    for (const x of [1, W - 2]) { radial(ctx, x, y, W * 0.07, lo); radial(ctx, x, y + 1, W * 0.07, mix(R[2], R[3], 0.4)); }
  }
  for (let i = 0; i < 12; i++) { const x = W * (0.04 + i * 0.08); radial(ctx, x, 0, H * 0.12, lo); radial(ctx, x + 1, 0, H * 0.12, mix(R[2], R[3], 0.4)); }
}

/** Middle layer: the deck, the console row with its stations, crew and chairs, the table. */
export function deckMid(ctx: Ctx, g: DeckGeom, saveBase?: () => void): void {
  const { L, R, W, H, cls, SCREEN } = ctx;
  const { cTop, cBot, crew, slot, r, k } = g;
  const cx = W / 2, lo = mix(R[0], hex(0x000000), 0.35);
  floor(ctx, g.floorTop);
  saveBase?.();
  // Console row: its lit top surface recedes toward the window, then a faced body and a dark kick plate.
  const x0 = Math.round(W * 0.1), x1 = Math.round(W * 0.9);
  box(ctx, x0, cTop, x1, cBot, 0.06, (_x, y) => (y < cTop + 2 ? R[3] : y < cTop + 4 ? mix(R[2], R[3], 0.4) : mix(R[2], R[1], ((y - cTop) / (cBot - cTop)) * 0.8)), mix(R[2], R[3], 0.5), R[1]);
  L.rect(x0, cBot, x1, cBot + 2, R[0]);
  L.rect(x0, cBot + 2, x1, cBot + 4, lo);
  L.rect(x0 - 2, cTop, x0, cBot + 4, R[1]);
  L.rect(x1, cTop, x1 + 2, cBot + 4, R[1]);
  shadow(L, x0, x1, cBot + 4, 6, hex(0x05050a));
  const lights: number[] = [];
  if (cls >= 7) ctx.widget('walker', W * 0.14, cBot - 4, W * 0.72, H * 0.16, k);
  for (let i = 0; i < crew; i++) {
    const sx = W * 0.1 + slot * i;
    const x = Math.round(sx + slot * 0.1), w = Math.round(slot * 0.52), sh = cBot - 7 - (cTop + 4);
    L.rect(sx - 1, cTop + 2, sx, cBot, lo);
    L.rect(sx, cTop + 2, sx + 1, cBot, mix(R[2], R[3], 0.4));
    const kind: Kind = i === 0 ? 'status' : i === crew - 1 ? 'speed' : STATION[(i * 2 + cls) % STATION.length];
    ctx.screen(kind, x, cTop + 4, w, sh);
    const x2 = x + w + 3, w2 = Math.round(slot * 0.2);
    ctx.screen(i % 2 ? 'bars' : kind === 'hex' ? 'wave' : 'hex', x2, cTop + 4, w2, sh);
    const gx = x2 + w2 + 4;
    if (gx + 8 < sx + slot - 2) {
      bevel(L, gx - 1, cTop + 4, gx + 7, cTop + 4 + sh, R[0], mix(R[1], R[3], 0.3), lo, false);
      L.rect(gx, cTop + 5, gx + 6, cTop + 3 + sh, SCREEN);
      ctx.widget('bars', gx, cTop + 5, 6, sh - 2);
    }
    const ky = cBot - 5;
    for (let kx = x; kx < x + w; kx += 3) L.rect(kx, ky, kx + 2, ky + 2, h32(kx, i) > 0.82 ? ctx.GLOW : mix(R[1], R[3], 0.25));
    switchBank(ctx, x2, ky - 1, Math.max(2, Math.floor(w2 / 5)), 1, 5, 70 + i, R[1], R[3]);
    for (let q = 0; q < 3; q++) lights.push(Math.round(sx + slot * 0.78 + q * 4), cTop + 3);
    // The officer: stations nearer the ends of the arc are nearer the viewer and drawn larger.
    const near = 1 + 0.35 * Math.abs((i + 0.5) / crew - 0.5) * 2;
    const rr = r * near, hx = sx + slot * 0.5, hy = cBot + H * 0.035 - rr * 0.2 + (near - 1) * H * 0.02;
    chairBack(ctx, hx, hy, rr);
    ctx.widget('crew', hx, hy, rr, cBot - 3 - hy + rr, i, Math.max(0, HEADS.indexOf(ctx.st.head)));
  }
  for (let i = 0; i < lights.length; i += 2) ctx.rlamp(lights[i], lights[i + 1], i % 3 === 0 ? 3 : 1, 400 + i);
  if (cls >= 7) {
    const tw = W * 0.2, tcy = H * 0.745;
    ctx.widget('table', cx - tw / 2, cTop, tw, tcy + 4 - cTop, W * 0.035, H * (0.79 - k * 0.01));
  }
  ctx.lamp(W * 0.2 - 8, Math.round(g.sill + H * 0.045), 2, 1, 0, 0, 8, 3);
  bridgeFlair(ctx, { sill: g.sill, cTop, cBot, floorTop: g.floorTop, slot, crew, r });
}

/** Near layer: the side consoles, the railing and steps, the captain's chair and armrests. */
export function deckNear(ctx: Ctx): void {
  const { L, R, W } = ctx, cx = W / 2;
  sideConsoles(ctx);
  rails(ctx, cx);
  captainChair(ctx, cx);
  void L; void R;
}

/** A crew chair back: cushion, headrest, stitching and armrests. */
function chairBack(ctx: Ctx, x: number, hy: number, r: number): void {
  const { L, R, TRIM, st } = ctx;
  const back = mix(R[1], R[2], 0.45), hi = mix(R[2], R[3], 0.6), top = hy - r * 0.2;
  L.rect(x - r * 2.3, top + r * 0.9, x + r * 2.3, hy + r * 3.9, back);
  L.rect(x - r * 2.3, top + r * 0.9, x + r * 2.3, top + r * 0.9 + 1, hi);
  L.rect(x - r * 2.3, top + r * 0.9, x - r * 2.3 + 1, hy + r * 3.9, hi);
  L.rect(x + r * 2.3 - 1, top + r * 0.9, x + r * 2.3, hy + r * 3.9, R[0]);
  L.rect(x - r * 1.2, top - r * 1.5, x + r * 1.2, top + r * 0.9, mix(back, R[3], 0.15));
  L.rect(x - r * 1.2, top - r * 1.5, x + r * 1.2, top - r * 1.5 + 1, hi);
  L.rect(x - r * 1.2, top - r * 1.5, x - r * 1.2 + 1, top + r * 0.9, hi);
  for (const s of [-1.6, 1.6]) for (let y = top + r * 1.2; y < hy + r * 3.8; y += 2) L.set(x + s * r, y, mix(back, R[0], 0.4));
  for (const s of [-1, 1]) L.rect(x + s * r * 2.3 - 1, hy + r * 1.8, x + s * r * 2.3 + 2, hy + r * 2.6, R[3]);
  if (st.motif === 'sun' || st.motif === 'deco') L.rect(x - r * 2.3, hy + r * 3.9 - 1, x + r * 2.3, hy + r * 3.9, TRIM);
}

/** Deck plating with the race's inlay, in perspective. */
function floor(ctx: Ctx, floorTop: number): void {
  const { L, R, W, H, st, TRIM, race } = ctx;
  const cx = W / 2, span = H - floorTop;
  const hz = hex(0x1a1a1a), yel = hex(0xf2c14e);
  L.fill((_x, y) => y >= floorTop, (x, y) => {
    const t = (y - floorTop) / span;
    const wz = 1 / (t * 1.1 + 0.12), wx = (x - cx) * wz * 0.05;
    const tx = Math.floor(wx / 3), tz = Math.floor(wz * 2.2), fx = wx / 3 - tx, fz = wz * 2.2 - tz;
    let base = mix(R[1], R[0], 0.25 + t * 0.4);
    const edge = fx < 0.06 || fz < 0.1;
    const g = h32(tx + race * 5, tz);
    if (g > 0.8) base = mix(base, R[2], 0.2);
    if (edge) return mix(R[0], R[1], 0.15);
    if (fx > 0.94 || fz > 0.92) base = mix(base, R[3], 0.12);
    switch (st.motif) {
      case 'sun': {
        const ring = Math.abs(Math.hypot(wx * 0.55, (wz - 5.5) * 1.1) - 2.8);
        if (ring < 0.1 || (Math.abs(wx) < 0.1 && wz > 3 && wz < 8.3)) return TRIM;
        if ((tx + tz) % 4 === 0 && (fx < 0.14 || fz < 0.16)) return mix(base, TRIM, 0.6);
        return base;
      }
      case 'slit': return fx > 0.3 && fx < 0.7 && fz > 0.3 && fz < 0.8 ? mix(R[0], hex(0x000000), 0.4) : base;
      case 'chitin': return Math.sin(wx * 0.8 + wz * 1.3) > 0.72 ? mix(R[0], R[2], 0.2) : base;
      case 'rivet': return Math.abs(wx) < 1.4 ? (((Math.floor(wz * 4) + Math.floor(wx * 3 + 100)) & 1) ? yel : hz) : fx > 0.4 && fx < 0.55 && fz > 0.4 && fz < 0.5 ? R[3] : base;
      case 'vine': return Math.abs(Math.sin(wx * 0.6 + Math.sin(wz * 0.7) * 1.8)) < 0.1 ? mix(R[1], TRIM, 0.5) : base;
      case 'facet': return fx + fz < 1 ? mix(base, R[3], 0.2) : mix(base, R[0], 0.25);
      case 'patch': return (tx * 3 + tz) % 4 === 0 ? mix(base, hex(0x6a4a2a), 0.4) : Math.abs(wx - 3) < 0.08 ? hex(0xc8c0a0) : base;
      case 'deco': return ((tx + tz) & 1) ? mix(base, TRIM, 0.18) : mix(base, R[0], 0.2);
      default: return ((tx + (tz & 1)) & 1) ? mix(base, R[3], 0.15) : base;
    }
  }, floorTop);
  // Atmosphere: the far deck is paler and bluer; a soft pool of window light lies on it.
  const hazeC = hex(0x8090b0), poolC = mix(R[3], TRIM, 0.3);
  for (let y = floorTop; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x, t = (y - floorTop) / span;
      let c = L.px[i];
      c = mix(c, hazeC, (1 - t) * 0.16);
      const pool = 1 - Math.hypot((x - cx) / (W * 0.42), (y - floorTop) / (H * 0.26));
      if (pool > 0 && BAYER4[((y & 3) << 2) | (x & 3)] < pool * 0.45) c = mix(c, poolC, 0.22);
      L.px[i] = c;
    }
}

/** Ceiling structure: ribs, a light strip pulsing slowly, hanging monitors. */
function ceiling(ctx: Ctx): void {
  const { L, R, W, win } = ctx;
  const ceil = win.roof;
  if (ceil < 8) return;
  const ly = 2;
  L.rect(W * 0.03, ly, W * 0.97, ly + 2, mix(R[0], R[3], 0.5), true);
  for (let x = Math.round(W * 0.04); x < W * 0.96; x += 2) ctx.glow(x, ly, x * 0.05, 1.1, 2);
  for (let x = Math.round(W * 0.05); x < W * 0.95; x += Math.round(W * 0.09)) {
    L.rect(x, ly + 3, x + 2, ceil, R[0], true);
    L.rect(x, ly + 3, x + 1, ceil, mix(R[1], R[3], 0.3), true);
  }
  if (ceil < 18) return;
  for (const f of [0.22, 0.78]) {
    const mw = Math.round(W * 0.085), mx = Math.round(W * f - mw / 2), my = ly + 5, mh = Math.min(10, ceil - my - 3);
    if (mh < 6) continue;
    L.rect(mx + 3, 0, mx + 4, my, R[0], true);
    L.rect(mx + mw - 4, 0, mx + mw - 3, my, R[0], true);
    ctx.screen(f < 0.5 ? 'hex' : 'wave', mx, my, mw, mh);
  }
}

/** Side consoles angled toward the captain: radar left, sector map right. */
function sideConsoles(ctx: Ctx): void {
  const { L, R, W, H, SCREEN, narrow } = ctx;
  const sideTop = H * 0.76, lo = mix(R[0], hex(0x000000), 0.35);
  for (const s of [-1, 1]) {
    const f = (x: number) => (s < 0 ? x / W : 1 - x / W);
    const edge = (x: number) => sideTop - (0.3 - f(x)) * H * 0.18;
    L.fill((x, y) => y > edge(x) && f(x) < 0.3, (x, y) => (y < edge(x) + 2 ? R[3] : y < edge(x) + 4 ? mix(R[2], R[3], 0.4) : mix(R[2], R[1], Math.min(1, (y - edge(x)) / (H * 0.2)))));
    L.fill((x, y) => Math.abs(f(x) - 0.3) < 0.004 && y > edge(x) + 1, lo);
    // Console face: sloped inset panels with seams, a label plate, screws and a lamp row.
    const x0 = Math.round(s < 0 ? W * 0.02 : W * 0.7), x1 = Math.round(s < 0 ? W * 0.3 : W * 0.98);
    for (let py = Math.round(H * 0.8); py < H - 4; py += 15) {
      for (let px = x0; px < x1 - 14; px += 34) {
        if (!L.get(px, py) || !L.get(px + 30, py + 11) || (px < W * 0.3 && px + 30 > W * 0.07 && py < H * 0.83)) continue;
        if ((s < 0 && px + 30 > W * 0.1 && px < W * 0.27 && py > H * 0.78 && py < H * 0.96) || (s > 0 && px + 30 > W * 0.7 && px < W * 0.82 && py > H * 0.82 && py < H * 0.9)) continue;
        bevel(L, px, py, px + 30, py + 11, mix(R[2], R[1], 0.5), mix(R[2], R[3], 0.5), lo, false, true);
        for (const [fx, fy] of [[px + 2, py + 2], [px + 27, py + 2], [px + 2, py + 8], [px + 27, py + 8]]) L.on(fx, fy, R[3]);
        if (h32(px, py) > 0.5) ctx.text(['AUX', 'PWR', 'LIFE', 'COM', 'SYS'][Math.floor(h32(py, px) * 5)], px + 6, py + 3, mix(ctx.GLOW, R[1], 0.5));
        else for (let q = 0; q < 5; q++) ctx.rlamp(px + 6 + q * 4, py + 5, q % 2 ? 1 : 3, px * 7 + py + q, 0);
      }
    }
    // A vent and breakers on the console face.
    const vx = s < 0 ? W * 0.045 : W * 0.935 - 22;
    vent(L, Math.round(vx), Math.round(H * 0.8), narrow ? 14 : 22, 8, ctx.INK, mix(R[1], R[0], 0.4));
    switchBank(ctx, Math.round(s < 0 ? W * 0.215 : W * 0.7), Math.round(H * 0.85), narrow ? 3 : 5, 2, 5, 90 + (s > 0 ? 1 : 0), R[1], R[3]);
  }
  const ss = H * 0.15;
  L.disc(W * 0.14, H * 0.87, ss / 2 + 2, R[0]);
  L.disc(W * 0.14, H * 0.87, ss / 2, SCREEN);
  ctx.widget('radar', W * 0.14 - ss / 2, H * 0.87 - ss / 2, ss, ss);
  const ns = Math.min(W * 0.17, H * 0.19);
  ctx.screen('nav', W * 0.86 - ns / 2, H * 0.87 - ns / 2, ns, ns);
  keypad(ctx, Math.round(W * 0.05), Math.round(H * 0.91), 3, 2, mix(R[2], R[3], 0.2), R[0]);
  ctx.rlamp(W * 0.05 + 12, H * 0.92, 3, 31, 0);
  ctx.rlamp(W * 0.05 + 14, H * 0.92, 1, 32, 0);
}

/** A railing with posts on either side of the captain's pit, and steps going down beyond it. */
function rails(ctx: Ctx, cx: number): void {
  const { L, R, W, H, TRIM } = ctx;
  const chairW = W * 0.07 * (1 + (ctx.cls - 5) * 0.08) * 1.5;
  for (const s of [-1, 1]) {
    const a = s < 0 ? W * 0.31 : cx + chairW + 2, b = s < 0 ? cx - chairW - 2 : W * 0.69;
    const ry = Math.round(H * 0.835);
    L.rect(a, ry, b, ry + 2, mix(R[2], R[3], 0.5));
    L.rect(a, ry + 2, b, ry + 3, R[0]);
    L.rect(a, ry + 6, b, ry + 7, R[1]);
    for (let x = Math.round(a); x < b; x += 9) {
      L.rect(x, ry + 3, x + 2, Math.round(H * 0.9), R[0]);
      L.rect(x, ry + 3, x + 1, Math.round(H * 0.9), mix(R[1], R[3], 0.3));
    }
    L.rect(a - 1, ry - 1, a + 2, ry + 4, TRIM);
    L.rect(b - 2, ry - 1, b + 1, ry + 4, TRIM);
    // Steps: three treads with a light nose and a dark riser, each a little wider than the last.
    for (let st = 0; st < 3; st++) {
      const y = Math.round(H * (0.905 + st * 0.032)), ins = (2 - st) * 3;
      const xa = s < 0 ? a + ins : a, xb = s < 0 ? b : b - ins;
      L.rect(xa, y, xb, y + 2, mix(R[2], R[3], 0.5));
      L.rect(xa, y + 2, xb, y + 4, mix(R[1], R[0], 0.2));
      L.rect(xa, y + 4, xb, y + 5, R[0]);
        }
  }
}

/** The captain's chair, seen from behind, with armrest controls. */
function captainChair(ctx: Ctx, cx: number): void {
  const { L, R, W, H, st, cls, TRIM } = ctx;
  const big = 1 + (cls - 5) * 0.08;
  const w = W * 0.07 * big, top = H * (0.79 - (cls - 5) * 0.01);
  const back = mix(R[0], R[1], 0.5), hi = mix(R[1], R[3], 0.3);
  L.rect(cx - w, top + H * 0.05, cx + w, H, (x, y) => (x < cx - w + 2 ? hi : x > cx + w - 3 ? mix(back, R[0], 0.5) : ((x + y) % 10 === 0 || (x - y + 1000) % 10 === 0) ? mix(back, R[0], 0.45) : ((x + y) % 10 === 1 && (x - y + 1000) % 10 < 5) ? mix(back, hi, 0.25) : back));
  L.rect(cx - w * 0.6, top, cx + w * 0.6, top + H * 0.06, mix(back, R[2], 0.25));
  L.rect(cx - w * 0.6, top, cx + w * 0.6, top + 1, hi);
  // Stitching down the back and rivets on the headrest.
  for (const s of [-0.55, 0, 0.55]) for (let y = top + H * 0.07; y < H; y += 3) L.set(cx + s * w, y, mix(back, hi, 0.5));
  // Armrests with a little control pad each.
  for (const s of [-1, 1]) {
    const ax = s < 0 ? cx - w * 1.55 : cx + w, aw = w * 0.55;
    bevel(L, ax, H * 0.915, ax + aw, H * 0.955, R[2], mix(R[2], R[3], 0.5), R[0], true);
    L.rect(ax + 1, H * 0.92, ax + aw - 1, H * 0.935, ctx.SCREEN);
    ctx.rlamp(ax + 2, H * 0.94, s < 0 ? 1 : 3, 500 + s, 0);
    ctx.rlamp(ax + 4, H * 0.94, 0, 510 + s, 0);
    ctx.rlamp(ax + 6, H * 0.94, 4, 520 + s, 0);
  }
  L.rect(cx - w, top + H * 0.05, cx + w, top + H * 0.05 + 1, TRIM);
  switch (st.motif) {
    case 'sun': for (let a = 0; a < 7; a++) { const ang = Math.PI + (a / 6) * Math.PI; L.line(cx, top + 2, cx + Math.cos(ang) * w, top + 2 + Math.sin(ang) * w * 0.7, 1.4, TRIM); } break;
    case 'deco': L.rect(cx - w * 0.6, top - 3, cx + w * 0.6, top - 1, TRIM); L.rect(cx - w * 0.3, top - 6, cx + w * 0.3, top - 3, TRIM); break;
    case 'chitin': for (const s of [-1, 1]) L.line(cx + s * w * 0.6, top + 4, cx + s * w * 1.2, top - H * 0.04, 2, R[2]); break;
    case 'vine': L.disc(cx, top + H * 0.03, w * 0.42, mix(back, TRIM, 0.25)); ctx.glow(cx, top + H * 0.03, 0, 1.2, 0); break;
    case 'facet': L.line(cx - w * 0.6, top, cx, top - H * 0.035, 2, R[3]); L.line(cx + w * 0.6, top, cx, top - H * 0.035, 2, R[3]); break;
    case 'hex': L.disc(cx, top + 4, w * 0.75, back); break;
    case 'rivet': L.rect(cx - w * 1.1, top + H * 0.05, cx + w * 1.1, top + H * 0.07, R[2]); break;
    case 'patch': L.rect(cx - w * 0.4, top + H * 0.08, cx + w * 0.2, top + H * 0.12, mix(back, TRIM, 0.3)); break;
    default: break;
  }
}
