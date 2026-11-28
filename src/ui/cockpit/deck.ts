/**
 * The capital-ship bridge interior in three depth layers. Far: the window wall's sill,
 * ceiling structure and converging wall seams. Middle: the deck receding to the window,
 * the console row with crew at their stations, the holographic table on the big hulls.
 * Near: the side consoles, railing and steps, and the captain's chair with its armrests.
 */
import { hex, mix } from '../../render/color';
import { Ctx, Kind, bevel, h32, keypad, switchBank, vent } from './kit';
import { bridgeFlair } from './races';
import { bridgeHullFar, bridgeHullMid, bridgeHullNear } from './hull';
import { radial, shadow } from './persp';
import type { Station } from './design';
import { BAYER4 } from '../../core/math';

const HEADS = ['round', 'antenna', 'square', 'tendril', 'diamond', 'hood', 'dome'];
/** Station roles: 0 the helm, 1 gunnery, 2 shields, 3 engines, 4 sensors, 5 the comm (6: the target's picture, ATTACK and FIRE CTL). */
const ROLE_SEQ = [1, 4, 3, 5, 2, 0];
const roleOf = (s: Station, i: number): number => (s.kind === 'speed' ? 0 : s.kind === 'target' ? 6 : s.kind === 'status' ? 2 : ROLE_SEQ[i % ROLE_SEQ.length]);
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

/** Layout numbers shared by the three bridge layers, from the race's own bridge (cockpit/design.ts). */
export function deckGeom(ctx: Ctx): DeckGeom {
  const { H } = ctx;
  const plan = ctx.deck!, st = plan.stations;
  const cTop = Math.min(...st.map((s) => s.y0)), cBot = Math.max(...st.map((s) => s.y1));
  const slot = st.reduce((a, s) => a + s.x1 - s.x0, 0) / st.length;
  return { sill: plan.sill, floorTop: Math.round(plan.sill + 5), cTop, cBot, crew: st.length, slot, r: Math.max(3, H * 0.019), k: ctx.cls - 4 };
}

/** Far layer: the window wall's sill, ceiling structure, converging wall and ceiling seams, an underlay. */
export function deckFar(ctx: Ctx, g: DeckGeom): void {
  const { L, R, W, H, TRIM } = ctx;
  const lo = mix(R[0], hex(0x000000), 0.35);
  const well = ctx.deck!.well, out = (x: number, y: number) => !well || x < well[0] || x >= well[1] || y >= well[2];
  L.rect(0.04 * W, g.sill, 0.96 * W, g.sill + 3, (x, y) => (out(x, y) ? TRIM : 0));
  L.rect(0.04 * W, g.sill + 3, 0.96 * W, g.sill + 5, (x, y) => (out(x, y) ? R[3] : 0));
  L.rect(0, g.floorTop, W, H, (x, y) => (out(x, y) ? mix(R[1], R[0], 0.6) : 0));
  ceiling(ctx);
  bridgeHullFar(ctx, g);
  // Walls and ceiling run back to the window wall: seams converge on the vanishing point.
  for (let i = 0; i < 9; i++) {
    const y = H * (0.02 + i * 0.07);
    for (const x of [1, W - 2]) { radial(ctx, x, y, W * 0.07, lo); radial(ctx, x, y + 1, W * 0.07, mix(R[2], R[3], 0.4)); }
  }
  for (let i = 0; i < 12; i++) { const x = W * (0.04 + i * 0.08); radial(ctx, x, 0, H * 0.12, lo); radial(ctx, x + 1, 0, H * 0.12, mix(R[2], R[3], 0.4)); }
}

/** Middle layer: the deck, the race's stations with their screens, crew and chairs, the table. */
export function deckMid(ctx: Ctx, g: DeckGeom, saveBase?: () => void): void {
  const { L, R, W, H, cls, SCREEN } = ctx;
  const { r, k } = g;
  const plan = ctx.deck!;
  const lo = mix(R[0], hex(0x000000), 0.35);
  floor(ctx, g.floorTop);
  saveBase?.();
  const lights: number[] = [];
  if (k === 2 || k === 5) ctx.widget('walker', W * 0.14, g.cBot - 4, W * 0.72, H * 0.16, k);
  // Farthest first: a nearer station and its officer stand in front of a farther one.
  const order = plan.stations.map((_s, i) => i).sort((a, b) => plan.stations[a].y1 - plan.stations[b].y1);
  for (const i of order) {
    const s = plan.stations[i];
    const { x0, x1, y0, y1 } = s, w = x1 - x0, hh = y1 - y0;
    stationBody(ctx, s);
    const sh = Math.max(6, hh - 11), x = Math.round(x0 + w * 0.08), mw = Math.round(w * 0.5);
    const kind: Kind = s.kind === 'hex' ? STATION[(i * 2 + cls) % STATION.length] : s.kind;
    // Each station has its role (docs/dashboards.md): the helm, gunnery, shields, engines, sensors, the comm; its
    // main screen shows that one thing, a bar, a ring or a tape, live.
    const role = roleOf(s, i);
    ctx.screen('role', x, y0 + 4, mw, sh, role);
    const x2 = x + mw + 3, w2 = Math.round(w * 0.2);
    ctx.screen(i % 2 ? 'bars' : kind === 'hex' ? 'wave' : 'hex', x2, y0 + 4, w2, sh);
    const gx = x2 + w2 + 4;
    if (gx + 8 < x1 - 2) {
      bevel(L, gx - 1, y0 + 4, gx + 7, y0 + 4 + sh, R[0], mix(R[1], R[3], 0.3), lo, false);
      L.rect(gx, y0 + 5, gx + 6, y0 + 3 + sh, SCREEN);
      ctx.widget('bars', gx, y0 + 5, 6, sh - 2);
    }
    const ky = y1 - 5;
    for (let kx = x; kx < x + mw; kx += 3) L.rect(kx, ky, kx + 2, ky + 2, h32(kx, i) > 0.82 ? ctx.GLOW : mix(R[1], R[3], 0.25));
    switchBank(ctx, x2, ky - 1, Math.max(2, Math.floor(w2 / 5)), 1, 5, 70 + i, R[1], R[3]);
    for (let q = 0; q < 3; q++) lights.push(Math.round(x0 + w * 0.78 + q * 4), y0 + 3);
    // Raise each seat to clear the near furniture, with room below the sill for antennae.
    const rr = r, hx = x0 + w * 0.6;
    // (At a station on a raised tier, nearer down the deck, the officer sits at it.)
    const hy = y0 > g.sill + H * 0.07 ? y0 - rr * 0.6 : Math.max(g.sill + rr * 2.7 + 1, Math.min(y0 + rr, g.sill + rr * 3.1));
    chairBack(ctx, hx, hy, rr);
    ctx.widget('crew', hx, hy, rr, y0 + 5, i, Math.max(0, HEADS.indexOf(ctx.st.head)) | ((role + 1) << 4));
  }
  for (let i = 0; i < lights.length; i += 2) ctx.rlamp(lights[i], lights[i + 1], i % 3 === 0 ? 3 : 1, 400 + i);
  bridgeHullMid(ctx, g);
  ctx.lamp(W * 0.2 - 8, Math.round(g.sill + H * 0.02), 2, 1, 0, 0, 8, 3);
  bridgeFlair(ctx, { sill: g.sill, cTop: g.cTop, cBot: g.cBot, floorTop: g.floorTop, slot: g.slot, crew: g.crew, r });
}

/** A station's body in the race's manner: its lit top receding toward the window, a faced front and kick plate. */
function stationBody(ctx: Ctx, s: Station): void {
  const { L, R, W, st, TRIM, GLOW } = ctx;
  const { x0, x1, y0, y1 } = s, w = x1 - x0, mx = (x0 + x1) / 2, lo = mix(R[0], hex(0x000000), 0.35);
  const front = (_x: number, y: number) => (y < y0 + 2 ? R[3] : y < y0 + 4 ? mix(R[2], R[3], 0.4) : mix(R[2], R[1], ((y - y0) / (y1 - y0)) * 0.8));
  let inside: (x: number, y: number) => boolean;
  switch (st.motif) {
    case 'sun': inside = (x, y) => y >= y0 + Math.abs(x - mx) / (w / 2) * -2 && x >= x0 && x < x1 && y < y1 + 4; break; // a lectern, its top bowed
    case 'chitin': inside = (x, y) => x >= x0 && x < x1 - Math.max(0, (y0 + 6 - y)) * 2 && y >= y0 && y < y1 + 4; break; // its end hooked
    case 'vine': inside = (x, y) => ((x - mx) / (w / 2)) ** 2 + ((y - (y0 + y1) / 2 - 2) / ((y1 - y0) / 2 + 3)) ** 2 < 1; break; // a pod
    case 'facet': inside = (x, y) => y >= y0 && y < y1 + 4 && x >= x0 + Math.max(0, y1 - y) * (mx < W / 2 ? 0.4 : 0) && x < x1 - Math.max(0, y1 - y) * (mx < W / 2 ? 0 : 0.4); break; // a prism leaning in
    case 'hex': inside = (x, y) => { const dx = Math.abs(x - mx), dy = Math.abs(y - (y0 + y1) / 2 - 1), r = Math.max(w / 2 / 0.866, (y1 - y0 + 6) / 2); return dx <= w / 2 && dx * 0.5 + dy * 0.866 <= r * 0.866 && dy <= (y1 - y0) / 2 + 3; }; break;
    case 'patch': inside = (x, y) => x >= x0 && x < x1 && y >= y0 + (x > x0 + w * 0.7 ? 3 : 0) && y < y1 + 4; break; // a notch where something was cut off
    default: inside = (x, y) => x >= x0 && x < x1 && y >= y0 && y < y1 + 4; break;
  }
  L.fill((x, y) => x >= x0 - 2 && x < x1 + 2 && inside(x, y), (x, y) => {
    if (!inside(x, y - 1)) return mix(R[3], TRIM, 0.2);
    if (!inside(x - 1, y)) return mix(R[2], R[3], 0.5);
    if (!inside(x + 1, y)) return R[1];
    if (y >= y1 + 2) return lo;
    if (y >= y1) return R[0];
    return front(x, y);
  }, y0 - 3, y1 + 5);
  switch (st.motif) {
    case 'rivet': for (let x = x0; x < x1; x++) for (let y = y1; y < y1 + 2; y++) L.on(x, y, ((x + y) >> 1) & 1 ? hex(0xf2c14e) : hex(0x1a1a1a)); break;
    case 'deco': L.rect(x0, y0 + 2, x1, y0 + 3, TRIM, true); L.rect(x0, y1 - 1, x1, y1, TRIM, true); break;
    case 'slit': for (let x = x0 + 2; x < x1 - 1; x += 6) { L.on(x, y0 + 2, R[3]); L.on(x, y1 + 2, R[3]); } break;
    case 'vine': for (let x = x0 + 3; x < x1 - 3; x += 3) ctx.glow(x, y1 + 1, x * 0.2, 1.3, 0); break;
    case 'facet': L.line(x0 + 2, y0 + 1, x1 - 2, y0 + 1, 1, mix(R[3], GLOW, 0.4), true); break;
    default: break;
  }
  shadow(L, x0, x1, y1 + 4, 5, hex(0x05050a));
}

/** Near layer: the side consoles, the railing and steps, the captain's chair and armrests. */
export function deckNear(ctx: Ctx): void {
  const { L, R, W } = ctx, cx = W / 2;
  sideConsoles(ctx);
  if (ctx.deck!.rails) rails(ctx, cx);
  // A carrier's air boss stands at the rail over the well; every other bridge has its chair, a dreadnought an admiral's.
  if (!ctx.deck!.well) captainChair(ctx, cx);
  bridgeHullNear(ctx);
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
  const well = ctx.deck!.well;
  L.fill((x, y) => y >= floorTop && (!well || x < well[0] || x >= well[1] || y >= well[2]), (x, y) => {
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
      if (!c) continue;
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
  const { sill, sideTop: top } = ctx.deck!;
  const sideTop = H * top, lo = mix(R[0], hex(0x000000), 0.35);
  const clear = sill + Math.max(3, H * 0.019) * 5.5;
  for (const s of [-1, 1]) {
    const f = (x: number) => (s < 0 ? x / W : 1 - x / W);
    const edge = (x: number) => Math.max(clear, sideEdge(ctx.st.motif, 0.3 - f(x), sideTop, H));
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
  // The side consoles' screens (docs/dashboards.md), 0.2 of the width by 0.19 of the height: TAC, DMG, WPN on the
  // scope's side, NAV, TGT, COM on the other (mirrored on a bridge whose scope is on the right: cockpit/pages.ts).
  const sw = Math.round(W * 0.2), y0 = Math.round(Math.max(H * top + 2, H * 0.81 - 2)), sh = Math.min(Math.round(H * 0.19), Math.round(H - 2 - y0));
  // (In from the frame's edges, so a lean of the head or a hit's flinch does not take them off it.)
  ctx.dashScreen('left', Math.round(W * 0.06), y0, sw, sh, 0);
  ctx.dashScreen('right', Math.round(W * 0.94) - sw, y0, sw, sh, 1);
  void SCREEN; void keypad;
}

/** The top edge of a side console, d in from its inner end (fractions of the width): each race shapes it. */
function sideEdge(m: string, d: number, top: number, H: number): number {
  const e = top - d * H * 0.18;
  switch (m) {
    case 'vine': return e - Math.sin((d / 0.3) * Math.PI) * H * 0.035; // a swelling
    case 'facet': return top - (d < 0.12 ? d * 0.45 : 0.054 - (d - 0.12) * 0.1) * H; // a ridge, then a falling facet
    case 'slit': case 'rivet': case 'patch': return top - Math.round((d * 0.18) / 0.02) * 0.02 * H; // stepped plate
    case 'hex': return top - Math.min(d, 0.16) * H * 0.3; // a level hex shelf
    case 'chitin': return e - (d > 0.24 ? (d - 0.24) * H * 0.9 : 0); // hooked up at the wall
    case 'deco': return top - Math.round((d * 0.18) / 0.012) * 0.012 * H; // fine deco steps
    default: return e;
  }
}

/** A railing with posts on either side of the captain's pit, and steps going down beyond it. */
function rails(ctx: Ctx, cx: number): void {
  const { L, R, W, H, TRIM } = ctx;
  const chairW = W * 0.07 * [0.8, 0.92, 1.08, 1.16, 1, 1.2][Math.max(0, Math.min(5, ctx.cls - 4))] * 1.5;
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
  const big = [0.8, 0.92, 1.08, 1.16, 1, 1.2][Math.max(0, Math.min(5, cls - 4))];
  // The captain's headrest and its crest must also clear the middle officer's shoulders.
  const w = W * 0.07 * big, top = cls >= 9 ? H * 0.88 : Math.max(H * 0.82, ctx.deck!.sill + Math.max(3, H * 0.019) * 5.5 + H * 0.04);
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
    // Live: the left one the master caution and the speed, the right one a beat strip a battery.
    ctx.cur = 2;
    ctx.widget('armrest', ax + 1, H * 0.92, aw - 2, Math.max(3, H * 0.015), s < 0 ? 0 : 1);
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
