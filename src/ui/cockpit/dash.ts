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
import { Ctx, annunciator, bevel, dial, hazard, keypad, switchBank, vent, wear } from './kit';
import { box, radial, shadow, vanish } from './persp';
import { cockpitFlair } from './races';

/** Dash lip height (pixels) at x for this hull class. */
export function dashLip(cls: number, W: number, H: number): (x: number) => number {
  const dashC = [0.71, 0.7, 0.69, 0.67, 0.68][cls], dashS = dashC - 0.09;
  return (x: number) => (dashC + (dashS - dashC) * ((x / W - 0.5) * 2) ** 2) * H;
}

export interface DashGeom {
  lip: (x: number) => number;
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

/** Layout numbers shared by the three layers. */
export function dashGeom(ctx: Ctx): DashGeom {
  const { W, H, cls } = ctx;
  const dashC = [0.71, 0.7, 0.69, 0.67, 0.68][cls];
  const top = dashC * H, band = Math.round(H * 0.05), binTop = Math.round(top + band);
  const sy = binTop + 4, sh = Math.round(H * 0.097), uy = sy + sh + 3, uh = Math.round(H * 0.028);
  const y0 = H * 0.745;
  return {
    lip: dashLip(cls, W, H), top, band, binTop, binBot: uy + uh + 3, sy, sh, sw: W * 0.15, uy, uh,
    rr: Math.min(H * 0.075, W * 0.062), nw: Math.min(W * 0.15, H * 0.16),
    edge: (y: number) => W * (0.23 - 0.185 * Math.max(0, Math.min(1, (y - y0) / (H - y0)))),
  };
}

const ANN = ['HUL', 'SHD', 'FUL', 'O2', 'TMP', 'COM'];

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
  const { L, R, W, H, TRIM, GLOW, SCREEN, narrow } = ctx;
  const lo = mix(R[0], hex(0x000000), 0.35), hi = mix(R[1], R[3], 0.3), dark = hex(0x05050a);
  // Consoles and pedestal receding to the vanishing point, below the glare shield.
  L.fill((_x, y) => y >= g.binTop, (x, y) => surface(ctx, g, x, y), g.binTop);
  saveBase?.();
  const xb0 = Math.round(W * 0.19), xb1 = Math.round(W * 0.81);
  // The binnacle: a dark face under its overhang (it faces the pilot, away from the window).
  L.rect(xb0, g.binTop, xb1, g.binBot, (_x, y) => mix(mix(R[1], R[0], 0.55), R[0], ((y - g.binTop) / (g.binBot - g.binTop)) * 0.6));
  L.rect(xb0, g.binTop, xb1, g.binTop + 1, hi);
  L.rect(xb0, g.binTop + 1, xb1, g.binTop + 4, mix(R[0], hex(0x000000), 0.5));
  L.rect(xb0, g.binBot - 1, xb1, g.binBot, lo);
  L.rect(xb0, g.binTop, xb0 + 1, g.binBot, hi);
  L.rect(xb1 - 1, g.binTop, xb1, g.binBot, lo);
  for (const sx of [Math.round(W * 0.375), Math.round(W * 0.625)]) {
    L.rect(sx, g.binTop + 4, sx + 1, g.binBot - 1, lo);
    L.rect(sx + 1, g.binTop + 4, sx + 2, g.binBot - 1, mix(R[1], R[3], 0.15));
  }
  shadow(L, xb0, xb1, g.binBot, 7, dark);
  // Hood over the radar: a raised lump on the glare shield with its own shadow.
  const hw = W * 0.11, hy = g.top;
  L.fill((x, y) => Math.abs(x - W / 2) < hw - (hy - y) * 0.6 && y > hy - H * 0.05 && y < hy + 2, (_x, y) => (y < hy - H * 0.05 + 2 ? R[3] : y < hy - H * 0.05 + 3 ? mix(R[2], R[3], 0.5) : mix(R[1], R[0], (y - hy + H * 0.05) / (H * 0.07))));
  L.rect(W / 2 - hw + 1, hy - 2, W / 2 + hw - 1, hy, R[0], true);
  shadow(L, W / 2 - hw - 8, W / 2 - hw + 3, g.lip(W / 2 - hw) + 4, 6, dark, 0.7);
  shadow(L, W / 2 + hw - 3, W / 2 + hw + 8, g.lip(W / 2 + hw) + 4, 6, dark, 0.7);
  const cw = Math.min(64, (hw * 1.5) | 0);
  ctx.screen('compass', Math.round(W / 2 - cw / 2), Math.round(hy - H * 0.036), cw, 8);

  // Instrument row on the binnacle face.
  const { sy, sh, sw, uy, uh, rr } = g, mx = W / 2, rcy = sy + sh / 2;
  ctx.screen('status', W * 0.2, sy, sw, sh);
  L.disc(mx, rcy, rr + 2, R[0]);
  L.disc(mx, rcy, rr + 3, (_x, y) => (y < rcy - rr * 0.4 ? mix(R[0], R[3], 0.3) : R[0]), true);
  L.disc(mx, rcy, rr, SCREEN);
  ctx.widget('radar', mx - rr, rcy - rr, rr * 2, rr * 2);
  ctx.screen('speed', W * 0.65, sy, sw, sh * 0.48);
  ctx.screen('target', W * 0.65, sy + sh * 0.56, sw, sh * 0.44);
  const gx = W * 0.2 + sw + 4, gw = mx - rr - 4 - gx;
  if (gw >= 14) {
    ctx.screen('shield', gx, sy, Math.min(gw, sh * 0.55), sh * 0.55);
    ctx.screen('engine', gx, sy + sh * 0.62, gw, sh * 0.38);
  }
  const hx = mx + rr + 4, hw2 = W * 0.65 - 4 - hx;
  if (hw2 >= 14) {
    ctx.screen('hull', hx, sy, Math.min(hw2, sh * 0.55), sh * 0.55);
    ctx.screen('wave', hx, sy + sh * 0.62, hw2, sh * 0.38);
  }
  ctx.screen('hex', W * 0.2, uy, sw, uh);
  ctx.screen('comms', W * 0.65, uy, sw * 0.62, uh);
  if (!narrow) ctx.screen('wire', W * 0.65 + sw * 0.62 + 3, uy, sw * 0.34, uh);
  if (!narrow) for (let i = 0; i < 3; i++) {
    const gr = 3.4, gcx = W * 0.35 + i * 9;
    dial(ctx, gcx, uy + uh * 0.5 - 0.5, gr, hex(0x0a0a0e), mix(R[2], R[3], 0.4), GLOW);
    ctx.widget('gauge', gcx - gr, uy + uh * 0.5 - 0.5 - gr, gr * 2, gr * 2, i === 0 ? 3 : 4, 0);
  }
  const mcx = Math.round(W * 0.2) - 6;
  L.rect(mcx - 1, sy - 1, mcx + 4, sy + 5, R[0]);
  ctx.lamp(mcx, sy, 2, 1, 0, 0, 8, 3);
  ctx.text('!', mcx + 5, sy, mix(hex(0xff4a3a), R[0], 0.4));

  // Wing boxes: each a front face with a lit top and a darker inner side receding.
  const wl0 = Math.round(W * 0.015), wl1 = Math.round(W * 0.185), wr0 = Math.round(W * 0.815), wr1 = Math.round(W * 0.985);
  const wingBot = Math.round(g.binTop + (narrow ? 38 : 34));
  const face = (_x: number, y: number) => mix(mix(R[1], R[0], 0.5), R[0], (y - g.binTop) / 60);
  const topC = mix(R[2], R[3], 0.45), sideC = mix(R[1], R[0], 0.5);
  box(ctx, wl0, g.binTop, wl1, wingBot, 0.05, face, topC, sideC);
  L.rect(wl0, g.binTop, wl1, g.binTop + 1, hi);
  L.rect(wl0, g.binTop, wl0 + 1, wingBot, hi);
  L.rect(wl1 - 1, g.binTop, wl1, wingBot, lo);
  L.rect(wl0, wingBot - 1, wl1, wingBot, lo);
  shadow(L, wl0 + 2, wl1 + 4, wingBot, 6, dark);
  const nav = Math.round(g.nw), navBot = Math.round(g.binTop + 3 + nav + 5);
  box(ctx, wr0, g.binTop, wr1, navBot, 0.05, face, topC, sideC);
  L.rect(wr0, g.binTop, wr1, g.binTop + 1, hi);
  L.rect(wr1 - 1, g.binTop, wr1, navBot, lo);
  L.rect(wr0, g.binTop, wr0 + 1, navBot, hi);
  L.rect(wr0, navBot - 1, wr1, navBot, lo);
  shadow(L, wr0 - 4, wr1 - 2, navBot, 6, dark);
  const lx = wl0 + 4, ay = g.binTop + 4;
  annunciator(ctx, lx, ay, narrow ? 2 : 3, narrow ? ANN.slice(0, 4) : ANN, 40 + ctx.race, [0, 1]);
  switchBank(ctx, lx + 1, ay + 20, narrow ? 4 : 7, 1, 5, 5 + ctx.race, R[2], R[3]);
  ctx.screen('nav', W * 0.83, g.binTop + 3, nav, nav);
  // Console surface: keypad and trim wheels (right), a throttle slot receding along a seam (left).
  keypad(ctx, Math.round(W * 0.895), Math.round(H * 0.925), 3, 2, mix(R[2], R[3], 0.2), R[0]);
  for (let k = 0; k < 2; k++) {
    const wxc = Math.round(W * 0.865 - k * 11), wyc = Math.round(H * 0.955);
    L.disc(wxc, wyc, 4, R[0]);
    L.disc(wxc, wyc, 3, mix(R[1], R[3], 0.3));
    for (let a = 0; a < 6; a++) L.set(wxc + Math.cos(a * 1.05) * 3, wyc + Math.sin(a * 1.05) * 3, R[0]);
  }
  const tn: [number, number] = [W * 0.04, H * 0.985], tf: [number, number] = [W * 0.11, H * 0.9];
  L.line(tn[0] + 1, tn[1] + 1, tf[0] + 1, tf[1] + 1, 5, mix(R[1], hex(0x000000), 0.5));
  L.line(tn[0], tn[1], tf[0], tf[1], 4, dark);
  for (let k = 0; k <= 6; k++) L.set(tn[0] + ((tf[0] - tn[0]) * k) / 6 - 3 - (6 - k) * 0.3, tn[1] + ((tf[1] - tn[1]) * k) / 6, mix(R[3], R[1], 0.4));
  ctx.text('THR', Math.round(tf[0]) - 4, Math.round(tf[1]) - 8, mix(GLOW, R[0], 0.5));
  ctx.cur = 2;
  ctx.widget('throttle', tn[0], tn[1], tf[0] - tn[0], tf[1] - tn[1], ctx.race);
  ctx.cur = 1;
  // A vent and a hazard plate on the pedestal under the binnacle, in the shadow (the centre stays calm).
  vent(L, Math.round(W * 0.25), g.binBot + 6, 14, 5, dark, mix(R[1], R[0], 0.4));
  hazard(L, Math.round(W * 0.68), g.binBot + 6, 14, 4, mix(R[2], TRIM, 0.5), R[0], 3);
  cockpitFlair(ctx, { lip: g.lip, top: g.top, band: g.band, sy, sh, sw, uy, uh, rr, nw: g.nw });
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
  // The lap and the bottom edge fall into shadow: near things are darkest (and the help text reads over it).
  for (let y = Math.round(H * 0.9); y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x, p = Math.pow((y - H * 0.9) / (H * 0.1), 1.4) * 0.8;
      if (L.px[i] && BAYER4[((y & 3) << 2) | (x & 3)] < p) L.px[i] = mix(L.px[i], black, 0.6);
    }
  ctx.cur = 2;
  if (cls <= 1) ctx.widget('stick', W / 2, H * 0.905, 8, H - H * 0.905, ctx.race);
  else ctx.widget('yoke', W / 2, H * 0.915, W * 0.12, H - H * 0.915, ctx.race);
  if (cls >= 1) {
    // An overhead grab handle at the top, nearest to the pilot's head.
    L.rect(W * 0.09, 0, W * 0.2, 6, mix(R[0], hex(0x000000), 0.4), true);
    L.rect(W * 0.1, 0, W * 0.19, 3, mix(R[1], R[0], 0.2), true);
    L.rect(W * 0.1, 0, W * 0.19, 1, R[3], true);
  }
}

/** Overhead panel in the roof band: switch rows, labels, lamps. */
function overhead(ctx: Ctx): void {
  const { L, R, W, cls, GLOW, narrow, H } = ctx;
  const roofV = [-0.2, 0.08, 0.1, 0.13, 0.1][cls];
  const rb = Math.round(roofV * H) - 3;
  if (rb < 14) return;
  const half = W * [0, 0.2, 0.22, 0.27, 0.24][cls];
  const x0 = Math.round(W / 2 - half), x1 = Math.round(W / 2 + half);
  bevel(L, x0, 2, x1, rb, mix(R[1], R[0], 0.5), mix(R[1], R[3], 0.3), R[0], false, true);
  const labels = ['NAV', 'LGT', 'ENG', 'FUEL', 'COM', 'IFF'];
  const n = narrow ? 4 : 6, step = (x1 - x0 - 8) / n;
  for (let i = 0; i < n; i++) {
    const x = Math.round(x0 + 5 + i * step);
    ctx.text(labels[i], x, 4, mix(GLOW, R[0], 0.55));
    switchBank(ctx, x + 2, 11, 1, 1, 5, 20 + i, R[2], R[3]);
    if (rb > 24) ctx.rlamp(x + 7, 14, i % 2 ? 1 : 3, 300 + i, 0);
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
