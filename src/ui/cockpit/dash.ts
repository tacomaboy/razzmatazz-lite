/**
 * The small-craft cockpit interior, painted in three depth layers. Far: the glare-shield
 * top surface running back to the windshield, the roof and overhead panel, canopy
 * hardware. Middle: the instrument binnacle (a dark face under its overhang, glowing
 * instruments), wing boxes with their top and side faces, side consoles and the pedestal
 * receding to the vanishing point. Near: the seat bolsters, knees, the stick boot, and
 * the pilot's controls drawn live by `live.ts`.
 */
import { hex, mix } from '../../render/color';
import { BAYER4 } from '../../core/math';
import { Ctx, annunciator, bevel, bezel, keypad, switchBank, vent, wear } from './kit';
import { copilot, type Pod } from './design';
import { radial, shadow, vanish } from './persp';
import { cockpitFlair } from './races';
import { armPlate, cockpitHullMid, cockpitHullNear } from './hull';
import { S_BST, S_COM, S_ENG, S_FUEL, S_LOCK, S_PWR } from './sig';

export interface DashGeom {
  lip: (x: number) => number;
  /** Highest point of the lip (pixels). */
  top: number;
  band: number;
  binTop: number;
  binBot: number;
  sy: number;
  sh: number;
  sw: number;
  uy: number;
  uh: number;
  rr: number;
  nw: number;
  /** Console inner edge: x of the left console's edge at row y (the right one mirrors it). */
  edge: (y: number) => number;
}

/** The throttle's slot: its near end and its far end (the left hand's, beside the left knee, under the lip). */
export function throttleSlot(W: number, H: number, cls: number): [[number, number], [number, number]] {
  // (A two-seat hull's pilot has the left 85% of the panel: cockpit/design.ts.)
  const pw = copilot(cls) ? W * 0.85 : W;
  SLOT[0][0] = pw * 0.335; SLOT[0][1] = H * 0.99; SLOT[1][0] = pw * 0.385; SLOT[1][1] = H * 0.915;
  return SLOT;
}
const SLOT: [[number, number], [number, number]] = [[0, 0], [0, 0]];

/** Layout numbers shared by the three layers, from the race's own dash (cockpit/design.ts). */
export function dashGeom(ctx: Ctx): DashGeom {
  const { W, H } = ctx;
  const plan = ctx.dash!, lip = plan.lip;
  let top = H;
  for (let x = 0; x < W; x += 2) top = Math.min(top, lip(x));
  const band = Math.round(H * 0.05), sh = Math.round(H * 0.097), uh = Math.round(H * 0.028);
  const st = plan.slots.find((s) => s.kind === 'left');
  const sy = st ? st.y : Math.round(top + band + 4);
  const y0 = H * 0.745;
  return {
    lip, top, band, binTop: Math.round(top + band), binBot: Math.round(sy + sh + uh + 6), sy, sh, sw: st ? st.w : W * 0.15, uy: sy + sh + 3, uh,
    rr: plan.radar.r, nw: Math.min(W * 0.15, H * 0.16),
    edge: (y: number) => W * (0.23 - 0.185 * Math.max(0, Math.min(1, (y - y0) / (H - y0)))),
  };
}

/** The overhead switches' labels: what their lamps read, in the same order on every race's panel (four when narrow). */
const OVERHEAD = ['PWR', 'BST', 'ENG', 'FUL', 'COM', 'LCK'], OVERHEAD_NARROW = ['PWR', 'ENG', 'FUL', 'LCK'];

/** Far layer: the glare-shield top surface, an underlay for the nearer layers, roof hardware. */
export function dashFar(ctx: Ctx, g: DashGeom): void {
  const { L, R, W, st, cls, TRIM } = ctx;
  const hi = mix(R[2], R[3], 0.5), lo = mix(R[0], hex(0x000000), 0.35);
  L.fill((x, y) => y >= g.lip(x), (x, y) => {
    const d = y - g.lip(x);
    if (d < 1.2) return TRIM;
    if (d < 2.6) return R[3];
    if (d < g.band) return BAYER4[((y & 3) << 2) | (x & 3)] < 0.45 * (1 - d / g.band) ? hi : mix(R[2], R[1], (d / g.band) * 0.35);
    return mix(R[1], R[0], 0.7);
  });
  if (st.motif === 'rivet') L.fill((x, y) => { const d = y - g.lip(x); return d >= 3.5 && d < 7; }, (x, y) => (((x + y) >> 2) & 1 ? hex(0xf2c14e) : hex(0x1a1a1a)));
  // The top surface runs back to the windshield: seams converge on the vanishing point.
  for (let x = 0; x < W; x += Math.round(W / 16)) {
    const y = g.lip(x) + g.band;
    radial(ctx, x, y, g.band - 2, lo);
    radial(ctx, x + 1, y, g.band - 2, mix(R[2], R[3], 0.55));
  }
  if (st.motif === 'patch' || st.motif === 'rivet' || st.motif === 'slit') wear(L, 0, Math.round(g.top + 2), W, Math.round(g.top + g.band), 0.3, 91, mix(R[2], R[3], 0.6), R[0]);
  if (cls >= 1) overhead(ctx);
  canopyHardware(ctx);
}

/** The colour of the console tops and pedestal: lit and pale far away, dark and saturated near. */
function surface(ctx: Ctx, g: DashGeom, x: number, y: number): number {
  const { R, W, H } = ctx;
  const [vx, vy] = vanish(ctx);
  const t = Math.max(0, Math.min(1, (y - H * 0.745) / (H * 0.255)));
  const e = g.edge(y), dxL = x - e, dxR = x - (W - e);
  const onL = dxL <= 0, onR = dxR >= 0;
  const k = y - vy;
  const q = ((x - vx) / k) * 1.1, radialSeam = Math.abs(q - Math.round(q)) * k < 0.55;
  const rowSeam = Math.floor(1300 / k) !== Math.floor(1300 / (k - 1));
  if (onL || onR) {
    const edgeD = onL ? -dxL : dxR;
    let c = mix(mix(R[2], R[3], 0.2), mix(R[1], R[0], 0.35), t * 0.85);
    if (edgeD < 1) return R[3];
    if (edgeD < 2.5) return mix(R[3], R[2], 0.5);
    if (radialSeam || rowSeam) c = mix(c, R[0], 0.45);
    else if (BAYER4[((y & 3) << 2) | (x & 3)] < 0.12 * (1 - t)) c = mix(c, R[3], 0.3);
    return c;
  }
  const outside = Math.min(dxL, -dxR);
  if (outside < 4) return mix(R[1], R[0], 0.6);
  let c = mix(R[1], R[0], 0.55 + t * 0.35);
  if (radialSeam) c = mix(c, R[3], 0.16);
  if (rowSeam) c = mix(c, R[0], 0.4);
  return c;
}

/** Middle layer: binnacle, instruments, wing boxes, consoles and pedestal. */
export function dashMid(ctx: Ctx, g: DashGeom, saveBase?: () => void): void {
  const { L, R, W, H, GLOW, SCREEN } = ctx;
  const plan = ctx.dash!;
  const dark = hex(0x05050a);
  // The console floor receding to the vanishing point, below the glare shield.
  L.fill((x, y) => y >= g.lip(x) + g.band, (x, y) => surface(ctx, g, x, y), Math.floor(g.top + g.band));
  saveBase?.();
  // The race's pods, each lit along its top and carrying the race's trim, then the readouts set into them.
  for (const p of plan.pods) pod(ctx, p);
  for (const s of plan.slots) {
    if (s.kind === 'left' || s.kind === 'right' || s.kind === 'strip') ctx.dashScreen(s.kind, s.x, s.y, s.w, s.h, s.kind === 'left' ? 0 : 1);
    else ctx.screen(s.kind, s.x, s.y, s.w, s.h);
  }
  const { cx, cy, r } = plan.radar;
  bezel(ctx, cx, cy, r);
  // (The scope's face a shade lighter than the glass round it, so the sweep and the contacts stand out on it.)
  L.disc(cx, cy, r, mix(SCREEN, GLOW, 0.1));
  ctx.widget('radar', cx - r, cy - r, r * 2, r * 2);
  // (A negative column count: the four cells, whatever the size: cockpit/design.ts.)
  for (let i = 0; i < plan.ann.length; i += 3) annunciator(ctx, plan.ann[i], plan.ann[i + 1], Math.abs(plan.ann[i + 2]), ctx.narrow || plan.ann[i + 2] < 0);
  for (let i = 0; i < plan.sw.length; i += 3) switchBank(ctx, plan.sw[i], plan.sw[i + 1], plan.sw[i + 2], 1, 5, 5 + ctx.race + i, R[2], R[3]);
  // Console surface: a keypad (right), a throttle slot receding along a seam by the left knee (the left hand's).
  keypad(ctx, Math.round(W * 0.895), Math.round(H * 0.94), 3, 2, mix(R[2], R[3], 0.2), R[0]);
  const [tn, tf] = throttleSlot(W, H, ctx.cls);
  L.line(tn[0] + 1, tn[1] + 1, tf[0] + 1, tf[1] + 1, 5, mix(R[1], hex(0x000000), 0.5));
  L.line(tn[0], tn[1], tf[0], tf[1], 4, dark);
  for (let k = 0; k <= 6; k++) L.set(tn[0] + ((tf[0] - tn[0]) * k) / 6 - 3 - (6 - k) * 0.3, tn[1] + ((tf[1] - tn[1]) * k) / 6, mix(R[3], R[1], 0.4));
  // (The label beside the slot's far end, where the hand on the knob never covers it.)
  ctx.text('THR', Math.round(tf[0]) + 6, Math.round(tf[1]) - 3, mix(GLOW, R[0], 0.4));
  ctx.cur = 2;
  ctx.widget('throttle', tn[0], tn[1], tf[0] - tn[0], tf[1] - tn[1], ctx.race);
  ctx.cur = 1;
  cockpitFlair(ctx, { lip: g.lip, top: g.top, band: g.band, sy: g.sy, sh: g.sh, sw: g.sw, uy: g.uy, uh: g.uh, rr: g.rr, nw: g.nw });
  cockpitHullMid(ctx, g);
  ctx.cur = 1;
}

/** A console pod in the race's manner: lit along its top, a face darkening downward, the race's trim on it. */
function pod(ctx: Ctx, p: Pod): void {
  const { L, R, TRIM, st, GLOW } = ctx;
  const ins = (x: number, y: number) => x >= p.x0 - 1 && x <= p.x1 + 1 && p.inside(x, y);
  const h = Math.max(1, p.y1 - p.y0), lo = mix(R[0], hex(0x000000), 0.35);
  // (How far below the pod's top edge, up to 6.)
  const depth = (x: number, y: number) => { let k = 1; while (k < 6 && ins(x, y - k)) k++; return k; };
  const face = (x: number, y: number): number => {
    const d = depth(x, y), t = (y - p.y0) / h;
    if (d === 1) return mix(R[3], TRIM, 0.25);
    if (!ins(x - 1, y)) return mix(R[2], R[3], 0.4);
    if (!ins(x + 1, y) || !ins(x, y + 1)) return lo;
    let c = d < 4 ? mix(R[2], R[3], 0.5 - d * 0.08) : mix(mix(R[2], R[1], 0.4), R[0], Math.min(1, t) * 0.65);
    switch (st.motif) {
      case 'sun': if (d === 4 || d === 5 && (x & 3) === 0) c = TRIM; break; // a gilt band under the edge
      case 'slit': if (d === 4 && x % 7 === 0) c = R[3]; else if (d < 3 && (y & 3) === 0) c = mix(c, GLOW, 0.3); break; // bolt ring, edge light
      case 'chitin': if (Math.floor((x + y * 0.6) / 5) % 3 === 0 && d > 3) c = mix(c, R[0], 0.4); break; // ribs
      case 'rivet': if (d >= 3 && d <= 5) c = ((x + y) >> 2) & 1 ? hex(0xf2c14e) : hex(0x1a1a1a); break; // hazard band
      case 'vine': if (d === 3 && (x + y) % 3 === 0) c = mix(c, TRIM, 0.6); break;
      case 'facet': if (d > 3 && ((x - y * 2) % 13 === 0 || (x + y * 2) % 17 === 0)) c = mix(c, R[3], 0.45); break; // facet edges
      case 'patch': { const k = Math.floor(x / 11) * 7 + Math.floor(y / 9); if (d > 3 && k % 5 === 0) c = mix(c, hex(0x6a4a2a), 0.35); break; }
      case 'deco': if (d === 3 || d === 5) c = TRIM; else if (d > 5 && x % 6 === 0) c = mix(c, R[0], 0.3); break; // double line, fluting
      case 'hex': if (d === 3) c = mix(c, TRIM, 0.45); break;
    }
    return c;
  };
  L.fill(ins, face, Math.max(0, Math.floor(p.y0)), Math.min(L.h, Math.ceil(p.y1) + 1));
  shadow(L, p.x0, p.x1, Math.round(p.y1), 4, hex(0x05050a), 0.5);
}

/** Near layer: seat bolsters, knees, the stick boot, and the live controls. */
export function dashNear(ctx: Ctx, g: DashGeom): void {
  const { L, R, W, H, cls } = ctx;
  void g;
  const black = hex(0x040408), rim = mix(R[1], R[0], 0.4);
  // Seat bolsters: thin dark wedges at the bottom corners, with a lit top edge and stitching.
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? 0 : W - 1;
    L.fill((x, y) => { const k = (y - H * 0.8) / (H * 0.2); return k > 0 && Math.abs(x - x0) < k * W * 0.08; }, (x, y) => {
      const k = (y - H * 0.8) / (H * 0.2), e = Math.abs(x - x0) / (k * W * 0.08);
      return e > 0.9 ? rim : mix(black, R[0], 0.25 + (1 - e) * 0.1 + (((x + y) & 7) === 0 ? 0.15 : 0));
    });
  }
  // Knees: two dark humps rising from the bottom edge on either side of the stick.
  for (const f of [0.26, 0.74]) {
    const cx = W * f, rx = W * 0.1, ry = H * 0.065, cy = H + H * 0.02;
    L.fill((x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, (x, y) => {
      const e = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      return e > 0.82 ? rim : BAYER4[((y & 3) << 2) | (x & 3)] < 0.25 * (1 - e) ? mix(R[0], R[1], 0.4) : mix(black, R[0], 0.2);
    });
  }
  // The stick boot at the bottom centre, kept dark so the game's help text reads over it.
  L.fill((x, y) => y > H * 0.955 && Math.abs(x - W / 2) < 3 + (y - H * 0.955) * 0.5, (x, y) => mix(black, R[0], 0.15 + ((y & 1) ? 0.08 : 0) + (Math.abs(x - W / 2) < 1.5 ? 0.1 : 0)));
  // The lap and the bottom edge fall into shadow: near things are darkest (and the help text reads over it). The scope
  // and a fighter's ARM / SPC plate stay lit: they are read at a glance.
  const rd0 = ctx.dash!.radar, ap = cls === 0 ? armPlate(ctx.race, W, H) : null;
  for (let y = Math.round(H * 0.9); y < H; y++)
    for (let x = 0; x < W; x++) {
      if ((x - rd0.cx) ** 2 + (y - rd0.cy) ** 2 <= (rd0.r + 3) ** 2) continue;
      if (ap && x >= ap[0] - 1 && x <= ap[0] + ap[2] + 1 && y <= ap[1] + ap[3] + 1) continue;
      const i = y * W + x, p = Math.pow((y - H * 0.9) / (H * 0.1), 1.4) * 0.8;
      if (L.px[i] && BAYER4[((y & 3) << 2) | (x & 3)] < p) L.px[i] = mix(L.px[i], black, 0.6);
    }
  ctx.cur = 2;
  // (The stick to the right of the scope when the scope is in the middle: the right hand flies, the left has the throttle.)
  const rd = ctx.dash!.radar, pw = copilot(cls) ? W * 0.85 : W;
  const sx = rd.cx > pw * 0.35 && rd.cx < pw * 0.65 ? rd.cx + rd.r + 12 : pw * 0.56;
  if (cls <= 1) ctx.widget('stick', sx, H * 0.905, 8, H - H * 0.905, ctx.race);
  else ctx.widget('yoke', W / 2, H * 0.915, W * 0.12, H - H * 0.915, ctx.race);
  cockpitHullNear(ctx);
  if (cls >= 1) {
    // An overhead grab handle at the top, nearest to the pilot's head.
    L.rect(W * 0.09, 0, W * 0.2, 6, mix(R[0], hex(0x000000), 0.4), true);
    L.rect(W * 0.1, 0, W * 0.19, 3, mix(R[1], R[0], 0.2), true);
    L.rect(W * 0.1, 0, W * 0.19, 1, R[3], true);
  }
}

/** Overhead panel in the roof band: switch rows, labels, lamps. */
function overhead(ctx: Ctx): void {
  const { L, R, W, cls, GLOW, narrow } = ctx;
  const rb = Math.round(ctx.win.roof) - 3;
  if (rb < 14) return;
  const half = W * [0, 0.2, 0.22, 0.27, 0.24][cls];
  const x0 = Math.round(W / 2 - half), x1 = Math.round(W / 2 + half);
  bevel(L, x0, 2, x1, rb, mix(R[1], R[0], 0.5), mix(R[1], R[3], 0.3), R[0], false, true);
  const labels = narrow ? OVERHEAD_NARROW : OVERHEAD;
  const n = narrow ? 4 : 6, step = (x1 - x0 - 8) / n;
  // Each switch has its lamp, and the lamps read the ship, labelled for what they read: power, boost, engines, fuel,
  // comms, lock (four on a narrow screen: power, engines, fuel, lock).
  const sigs = narrow ? [S_PWR, S_ENG, S_FUEL, S_LOCK] : [S_PWR, S_BST, S_ENG, S_FUEL, S_COM, S_LOCK];
  for (let i = 0; i < n; i++) {
    const x = Math.round(x0 + 5 + i * step);
    ctx.text(labels[i], x, 4, mix(GLOW, R[0], 0.3));
    switchBank(ctx, x + 2, 11, 1, 1, 5, 20 + i, R[2], R[3], 1, false);
    if (rb > 18) ctx.slamp(x + 7, 12, sigs[i], 2);
  }
  if (rb > 20) {
    vent(L, x0 + 3, rb - 8, 14, 5, ctx.INK, mix(R[1], R[0], 0.4));
    vent(L, x1 - 17, rb - 8, 14, 5, ctx.INK, mix(R[1], R[0], 0.4));
    L.rect(x0 + 22, rb - 6, x1 - 22, rb - 5, mix(R[1], R[3], 0.3), true);
    for (let x = x0 + 26; x < x1 - 24; x += 6) ctx.rlamp(x, rb - 3, x % 12 ? 1 : 3, 800 + x, 0);
  }
}

/** Latches and hinge pins on the canopy pillars. */
function canopyHardware(ctx: Ctx): void {
  const { L, R, W, H, TRIM } = ctx;
  for (const fy of [0.3, 0.5]) {
    const y = Math.round(H * fy);
    for (const s of [-1, 1]) {
      let x = s < 0 ? 0 : W - 1;
      while (x > 0 && x < W - 1 && L.get(x, y)) x -= s;
      x += s * 2;
      L.rect(x - 1, y - 2, x + 2, y + 3, R[0], true);
      L.rect(x - 1, y - 2, x + 2, y - 1, mix(R[2], R[3], 0.5), true);
      L.on(x, y, TRIM);
    }
  }
}
