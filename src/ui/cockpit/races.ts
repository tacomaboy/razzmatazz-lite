/**
 * The small details that make each race recognisable: filigree, pipes, sacs, veins,
 * crystal glyphs, tape and clutter. `wallFlair` decorates the structure around the glass,
 * `cockpitFlair` and `bridgeFlair` place the personal and workplace props.
 */
import { hex, mix } from '../../render/color';
import { Ctx, conduit, h32 } from './kit';

export interface CockGeom {
  lip: (x: number) => number;
  top: number;
  band: number;
  sy: number;
  sh: number;
  sw: number;
  uy: number;
  uh: number;
  rr: number;
  nw: number;
}

export interface BridgeGeom {
  sill: number;
  cTop: number;
  cBot: number;
  floorTop: number;
  slot: number;
  crew: number;
  r: number;
}

/** First glass row from the top at column x. */
function topOf(ctx: Ctx, x: number): number {
  for (let y = 0; y < ctx.H; y++) if (!ctx.L.get(x, y)) return y;
  return 0;
}

/** Decorates the structure around the window by race (pipes, filigree, sacs, tendrils, inlay). */
export function wallFlair(ctx: Ctx): void {
  const { L, R, W, H, st, TRIM, win, dist } = ctx;
  const struts = win.struts;
  switch (st.motif) {
    case 'sun': {
      // Gilt filigree curling up the walls, medallions in the upper corners, a dotted inlay hugging the glass.
      for (const s of [-1, 1]) {
        const ex = s < 0 ? W * 0.026 : W * 0.974;
        for (let y = H * 0.1; y < H * 0.56; y += 0.5) {
          const x = ex + Math.sin(y * 0.28) * 3 * s, k = Math.floor(y * 0.28 / Math.PI);
          L.on(x, y, TRIM);
          if (Math.abs(Math.sin(y * 0.28)) > 0.97 && k >= 0) L.disc(x + s, y, 1.4, TRIM, true);
        }
        const mx = s < 0 ? W * 0.05 : W * 0.95, my = H * 0.075, mr = H * 0.028;
        L.disc(mx, my, mr + 1, R[0], true);
        L.disc(mx, my, mr, TRIM, true);
        L.disc(mx, my, mr * 0.55, (_x, y) => (y < my ? hex(0xfff0b0) : mix(TRIM, R[0], 0.3)), true);
        for (let a = 0; a < 16; a++) L.on(mx + Math.cos(a * 0.3927) * (mr + 3), my + Math.sin(a * 0.3927) * (mr + 3), TRIM);
      }
      L.fill((x, y) => { const d = dist[y * W + x]; return L.get(x, y) !== 0 && d >= 14 && d <= 15 && (x + y) % 3 === 0; }, TRIM);
      break;
    }
    case 'slit':
    case 'rivet':
    case 'patch': {
      // Exposed conduits following the pillars and mullions, bolted with clamps.
      const brass = hex(0xb08a3a), steel = mix(R[2], R[3], 0.3);
      const base = st.motif === 'rivet' ? brass : st.motif === 'patch' ? hex(0x6a4a3a) : steel;
      for (let i = 0; i + 3 < struts.length; i += 4) {
        const wd = st.motif === 'rivet' ? 4 : 3;
        conduit(L, [struts[i], struts[i + 1], struts[i + 2], struts[i + 3]], wd, base, mix(base, hex(0xffffff), 0.3), mix(base, R[0], 0.6), st.motif === 'rivet' ? R[0] : null);
      }
      const y = Math.max(6, win.roof * 0.5);
      conduit(L, [W * 0.02, y, W * 0.98, y], 3, base, mix(base, hex(0xffffff), 0.3), mix(base, R[0], 0.6), R[0]);
      if (st.motif === 'patch') for (let k = 0; k < 9; k++) { const x = h32(k, 1) * W, yy = h32(k, 2) * H * 0.6; L.rect(x, yy, x + 6, yy + 2, hex(0xc8c0a0), true); }
      break;
    }
    case 'chitin': {
      // Amber sacs swelling on the ribs, webbed with resin.
      for (let i = 0; i + 3 < struts.length; i += 4)
        for (let q = 0; q < 3; q++) {
          const t = 0.25 + q * 0.28 + (i % 8 ? 0.06 : 0), sx = struts[i] + (struts[i + 2] - struts[i]) * t, sy = struts[i + 1] + (struts[i + 3] - struts[i + 1]) * t;
          if (!L.get(sx | 0, sy | 0)) continue;
          L.disc(sx, sy, 3, hex(0x4a1a08), true);
          L.disc(sx, sy, 2, hex(0x8a3a10), true);
          for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) ctx.glow(sx + ox, sy + oy, (i + q) * 1.3, 1.6, 0);
        }
      for (let k = 0; k < 7; k++) {
        const x0 = h32(k, 3) * W, y0 = h32(k, 4) * H * 0.5, ang = h32(k, 5) * 6.28;
        for (let s = 0; s < 14; s++) L.on(x0 + Math.cos(ang) * s + Math.sin(s * 0.7), y0 + Math.sin(ang) * s, hex(0xb86a30));
      }
      break;
    }
    case 'vine': {
      // Tendril cables creeping up the pillars with pods that pulse.
      for (let i = 0; i + 3 < struts.length; i += 4)
        for (let c = 0; c < 2; c++) {
          let px = struts[i] + c * 3, py = struts[i + 1];
          for (let s = 0; s < 64; s++) {
            const t = s / 64, nx = struts[i] + (struts[i + 2] - struts[i]) * t + Math.sin(s * 0.45 + c * 3) * 2.2 + c * 3, ny = struts[i + 1] + (struts[i + 3] - struts[i + 1]) * t;
            L.line(px, py, nx, ny, 1.4, c ? R[3] : mix(R[2], ctx.TRIM, 0.3), true);
            if (s % 11 === 5) { L.disc(nx + 2, ny, 2.2, mix(R[1], ctx.TRIM, 0.3), true); ctx.glow(nx + 2, ny, s * 0.4 + c, 1.2, 0); }
            px = nx; py = ny;
          }
        }
      break;
    }
    case 'deco': {
      // Double inlaid gold line following the glass edge.
      L.fill((x, y) => { const d = dist[y * W + x]; return L.get(x, y) !== 0 && ((d >= 12 && d <= 13) || (d >= 17 && d <= 18)); }, TRIM);
      break;
    }
    case 'facet': {
      L.fill((x, y) => { const d = dist[y * W + x]; return L.get(x, y) !== 0 && d >= 10 && d <= 11 && (x + y) % 2 === 0; }, mix(R[3], hex(0xffffff), 0.5));
      break;
    }
    default: break;
  }
}

/** Per-race props on the cockpit dashboard and canopy. */
export function cockpitFlair(ctx: Ctx, g: CockGeom): void {
  const { L, R, W, H, st, TRIM, GLOW } = ctx;
  const lipY = (x: number) => Math.round(g.lip(x));
  const charmAt = (fx: number, kind: number, len: number) => ctx.widget('charm', W * fx, topOf(ctx, Math.round(W * fx)), 1, len, kind);
  const scr = (x: number, y: number) => ctx.lamp(x, y, 0, 1, 0, 0, 16);
  switch (st.motif) {
    case 'sun': {
      charmAt(0.64, 0, 13);
      const x = Math.round(W * 0.915), y = lipY(x);
      L.rect(x - 1, y - 4, x + 2, y + 1, TRIM);
      L.disc(x, y - 6, 3.2, hex(0xe8a050));
      L.disc(x, y - 6, 3.2, (_xx, yy) => (yy < y - 7 ? hex(0xffe0a0) : hex(0xe8a050)));
      ctx.lamp(x - 1, y - 7, 0, 1, 1, 0, 2 | 4);
      for (let xx = 8; xx < W - 8; xx += 1) { const gy = lipY(xx) + 6 + Math.round(Math.sin(xx * 0.4) * 1.5); L.on(xx, gy, TRIM); if (xx % 11 === 0) L.on(xx, gy - 2, TRIM); }
      break;
    }
    case 'slit': {
      const x = Math.round(W * 0.745), y = Math.round(H - 20);
      L.rect(x, y, x + 9, y + 11, hex(0xe0dcc8));
      L.rect(x + 3, y - 1, x + 6, y + 1, hex(0xb8a878));
      ctx.text('RTB', x - 1 + 1, y + 3, hex(0x4a4a60));
      L.rect(x + 1, y + 9, x + 8, y + 10, hex(0xa8a490));
      const fx = Math.round(W * 0.935), fy = lipY(fx) + 5;
      L.disc(fx + 4, fy + 4, 5.2, R[0]);
      L.disc(fx + 4, fy + 4, 4.4, hex(0x0a0a10));
      ctx.widget('fan', fx, fy, 9, 9, 0);
      break;
    }
    case 'chitin': {
      charmAt(0.62, 2, 12);
      for (const [fx, r] of [[0.1, 2.6], [0.145, 1.8], [0.9, 2.4]]) {
        const x = W * fx, y = g.lip(x) - 1;
        L.disc(x, y, r + 1, hex(0x3a1008), true);
        L.disc(x, y, r, hex(0x7a3010), true);
        // (The sacs swell with the lock: dim, filling as it builds, burning red when it holds.)
        for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) ctx.glow(x + ox, y + oy, fx * 11, 1.5, 3);
      }
      for (let k = 0; k < 4; k++) L.line(W * 0.055 + k * 5, g.lip(W * 0.055) + 2, W * 0.055 + k * 5 - 3, g.lip(W * 0.055) - 5 - k, 2 - k * 0.3, R[3]);
      break;
    }
    case 'rivet': {
      charmAt(0.38, 6, 10);
      const x = Math.round(W * 0.905), y = lipY(x);
      L.disc(x + 3, y + 1, 5, R[0], true);
      L.rect(x, y - 5, x + 7, y + 2, hex(0xc89a4a));
      L.rect(x, y - 5, x + 7, y - 4, hex(0xf0d890));
      L.rect(x + 7, y - 3, x + 9, y, hex(0xc89a4a));
      L.rect(x + 8, y - 2, x + 9, y - 1, R[0]);
      L.rect(x + 1, y - 4, x + 6, y - 3, hex(0x3a1a0a));
      ctx.widget('steam', x + 3, y - 6, 1, 8);
      break;
    }
    case 'vine': {
      charmAt(0.65, 3, 12);
      for (let c = 0; c < 2; c++) {
        let px = W * 0.02, py = H * (0.88 + c * 0.05);
        for (let s = 0; s < 36; s++) { const nx = W * 0.02 + s * (W * 0.17 / 36), ny = H * (0.88 + c * 0.05) - Math.sin(s * 0.28 + c * 2) * 4; L.line(px, py, nx, ny, 1.6, c ? mix(R[3], R[1], 0.3) : mix(R[2], TRIM, 0.35), true); px = nx; py = ny; }
      }
      break;
    }
    case 'facet': {
      charmAt(0.63, 4, 12);
      for (const gx of [0.215, 0.665, 0.285]) {
        const x0 = Math.round(W * gx), y0 = Math.round(g.top + g.band + 3 + (gx === 0.285 ? 0 : 0));
        for (let k = 0; k < 3; k++)
          // (Lit as strong as the shields are, flaring as they take a hit.)
          for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if (h32(k * 7 + r + gx * 100, c) > 0.55) ctx.glow(x0 + k * 6 + c, y0 + r, h32(k * 5 + r, c + gx * 50), 2.2, 4);
      }
      break;
    }
    case 'patch': {
      charmAt(0.78, 5, 11);
      const x = Math.round(W * 0.94), y = lipY(x) + 6;
      L.disc(x + 4, y + 4, 5.2, hex(0x2a2018), true);
      ctx.widget('fan', x, y, 9, 9, 0);
      for (let k = 0; k < 2; k++) {
        const x0 = W * (0.04 + k * 0.13), y0 = g.top + g.band + 14 + k * 4;
        for (let s = 0; s < 24; s++) { const t = s / 24; L.on(x0 + t * W * 0.11, y0 + Math.sin(t * Math.PI) * 4, hex(0x14100c)); L.on(x0 + t * W * 0.11, y0 + Math.sin(t * Math.PI) * 4 + 1, hex(0x4a3a20)); if (s % 8 === 4) L.rect(x0 + t * W * 0.11, y0 + Math.sin(t * Math.PI) * 4 - 1, x0 + t * W * 0.11 + 3, y0 + Math.sin(t * Math.PI) * 4 + 2, hex(0xc8c0a0), true); }
      }
      for (let k = 0; k < 5; k++) scr(Math.round(W * 0.2 + h32(k, 1) * g.sw), Math.round(g.sy + h32(k, 2) * g.sh));
      for (let k = 0; k < 3; k++) scr(Math.round(W * 0.65 + h32(k, 5) * g.sw), Math.round(g.sy + h32(k, 6) * g.sh * 0.45));
      L.rect(W * 0.2 + g.sw - 5, g.sy - 3, W * 0.2 + g.sw + 3, g.sy, hex(0xc8c0a0), true);
      L.rect(W * 0.2 - 3, g.sy + g.sh, W * 0.2 + 5, g.sy + g.sh + 3, hex(0xc8c0a0), true);
      break;
    }
    case 'deco': {
      const x = Math.round(W * 0.115), y = lipY(x);
      L.rect(x - 4, y - 3, x + 5, y + 1, hex(0xd88a30));
      L.disc(x, y - 4, 4.2, hex(0xd88a30));
      L.rect(x - 1, y - 11, x + 2, y - 6, hex(0xe8d8b0));
      L.rect(x - 2, y - 12, x + 3, y - 10, TRIM);
      L.rect(x - 3, y - 4, x - 2, y, hex(0xffe8b0));
      L.rect(x - 5, y + 1, x + 6, y + 2, TRIM);
      // The mission clock on the right tower: a gilt dial, its hands the time since she launched.
      const fx = Math.round(W * 0.93), fy = lipY(fx) + 5;
      L.disc(fx + 4, fy + 4, 5.2, TRIM, true);
      L.disc(fx + 4, fy + 4, 4.4, hex(0xf0e2c0), true);
      for (let k = 0; k < 12; k++) L.on(fx + 4 + Math.cos(k * 0.5236) * 3.6, fy + 4 + Math.sin(k * 0.5236) * 3.6, hex(0x5a3a40));
      ctx.widget('gauge', fx, fy, 9, 9, 9, 0);
      break;
    }
    case 'hex': {
      const x = Math.round(W * 0.115), y = lipY(x) + 5;
      for (const [ox, oy] of [[0, 0], [6, 3], [0, 6]]) {
        L.disc(x + ox, y + oy, 3.2, R[1], true);
        L.disc(x + ox, y + oy, 2.2, R[3], true);
        // (The cells wake while the swarm is out, and glow ready when it can be called.)
        ctx.glow(x + ox, y + oy, ox * 0.9 + oy, 1.9, 5);
        ctx.glow(x + ox + 1, y + oy, ox * 0.9 + oy, 1.9, 5);
      }
      break;
    }
  }
  void GLOW;
}

/** Per-race props on the bridge consoles and ceiling. */
export function bridgeFlair(ctx: Ctx, g: BridgeGeom): void {
  const { L, R, W, H, st, TRIM, win } = ctx;
  const ends = [W * 0.075, W * 0.925];
  const scr = (x: number, y: number) => ctx.lamp(x, y, 0, 1, 0, 0, 16);
  switch (st.motif) {
    case 'sun':
      for (const x of ends) {
        L.rect(x - 1, g.cTop - 9, x + 2, g.cTop, TRIM);
        L.disc(x + 0.5, g.cTop - 10, 3.4, hex(0xe8a050), true);
        ctx.lamp(x - 0.5, g.cTop - 11, 0, 1, 1, 0, 2 | 4);
      }
      break;
    case 'slit':
      for (const x of ends) { ctx.rlamp(x, g.cTop + 6, 4, 600 + x); L.disc(x, g.cTop + 12, 4, mix(R[1], R[3], 0.4), true); ctx.widget('gauge', x - 3, g.cTop + 9, 6, 6, 4, 0); L.disc(x, g.cTop + 12, 3, hex(0x0a0a10), true); }
      break;
    case 'chitin':
      for (const x of [W * 0.12, W * 0.31, W * 0.69, W * 0.9]) {
        const y = g.cTop - 1;
        L.disc(x, y, 3.4, hex(0x3a1008), true); L.disc(x, y, 2.6, hex(0x8a3a10), true);
        for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) ctx.glow(x + ox, y + oy, x * 0.07, 1.4, 0);
        L.line(x + 5, y + 2, x + 8, y - 6, 2, R[3], true);
      }
      break;
    case 'rivet':
      for (const x of ends) {
        L.rect(x - 4, g.cTop - 2, x + 5, g.cTop + 2, R[0], true);
        L.line(x, g.cTop - 1, x + (x < W / 2 ? 4 : -4), g.cTop - 13, 3, hex(0x4a3a2a), true);
        L.disc(x + (x < W / 2 ? 4 : -4), g.cTop - 14, 3.3, hex(0xc03828), true);
        L.rect(x + (x < W / 2 ? 3 : -5), g.cTop - 16, x + (x < W / 2 ? 5 : -3), g.cTop - 15, hex(0xff8a70), true);
      }
      break;
    case 'vine':
      for (let i = 0; i < 12; i++) {
        const x = W * 0.1 + i * W * 0.067, y = g.cTop + 5;
        L.disc(x, y, 2, mix(R[1], TRIM, 0.3), true);
        ctx.glow(x, y, i * 0.9, 1.5, 0);
      }
      for (const f of [0.18, 0.5, 0.82]) {
        let px = W * f, py = 0;
        for (let s = 0; s < 14; s++) { const nx = W * f + Math.sin(s * 0.6 + f * 9) * 3, ny = s * 2; L.line(px, py, nx, ny, 1.6, mix(R[3], R[1], 0.3), true); px = nx; py = ny; }
      }
      break;
    case 'facet':
      for (const f of [0.22, 0.4, 0.6, 0.78]) {
        const x0 = Math.round(W * f), y0 = Math.round(g.cTop - 9);
        for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) if (h32(f * 100 + r, c) > 0.5) ctx.tint(x0 + c, y0 + r, hex(0x9ff8ff), 11);
      }
      break;
    case 'patch':
      ctx.widget('charm', W * 0.71, win.roof, 1, 12, 5);
      for (let k = 0; k < 6; k++) scr(W * 0.14 + h32(k, 9) * W * 0.2, g.cTop + 5 + h32(k, 10) * 8);
      for (const f of [0.31, 0.69]) L.rect(W * f - 4, g.cTop + 1, W * f + 4, g.cTop + 4, hex(0xc8c0a0), true);
      break;
    case 'deco':
      for (const x of ends) {
        L.rect(x - 4, g.cTop - 3, x + 5, g.cTop, hex(0xd88a30), true);
        L.disc(x, g.cTop - 5, 4.2, hex(0xd88a30), true);
        L.rect(x - 1, g.cTop - 12, x + 2, g.cTop - 8, hex(0xe8d8b0), true);
        L.rect(x - 2, g.cTop - 13, x + 3, g.cTop - 11, TRIM, true);
      }
      break;
    case 'hex':
      for (let i = 0; i < 6; i++) { const x = W * 0.16 + i * W * 0.135, y = g.cBot + 3; L.disc(x, y, 2.4, R[1], true); ctx.glow(x, y, i * 1.1, 1.7, 0); }
      break;
  }
  void H;
}
