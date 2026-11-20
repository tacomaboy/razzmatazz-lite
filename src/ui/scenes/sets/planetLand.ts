/**
 * The landscape of a planet port, by planet kind: the sky (tinted by the
 * atmosphere, or black and starry where there is none), far landforms in
 * haze, the ground in perspective with its own texture, middle-distance
 * features, foreground detail, weather and the life that suits the world.
 * The port's buildings are set into this afterwards (see planet.ts).
 */
import { hex, mix, shade } from '../../../render/color';
import { INK, Sp, TAU, WHITE, bayer, dgrad, disc, dome, ell, glow, hash2, line, put, rect, spike, type Rect, type Surf } from '../kit';
import { birdSprite, critterSprite, jellySprite, walkerSprite } from '../actors';
import { pipeH, steam, traffic } from '../props';
import type { Stage } from '../stage';

const sp = new Sp();

/** How buildings meet this ground. */
export type Foot = 'ground' | 'sand' | 'snow' | 'stilts' | 'pylons' | 'float' | 'bunker' | 'dome';

export interface Land {
  hor: number;
  /** Haze colour toward the horizon. */
  haze: number;
  /** Local building material the race's cladding is blended toward. */
  material: number;
  /** Ground colour near the viewer (for pads, aprons and paths). */
  near: number;
  foot: Foot;
  /** Water under (x, y)? (ocean only) */
  water: (x: number, y: number) => boolean;
  /** Ground row of the walkable middle band and foreground, for paths. */
  midY: number;
}

const DEF_ATMO: Record<string, number> = {
  ocean: 0x5aa0e0, desert: 0xe8c890, inhabited: 0x70a8e0, industrial: 0x8a8070, ice: 0xb8d8f0,
  rock: 0x6a6a88, toxic: 0xa8c050, crystal: 0x8a78e0, lava: 0xb03a20, gas: 0xd8a868,
};

function vnoise(x: number, y: number, s: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** Fill the ground below the horizon: fn gets plane coords (u across, v depth) and depth z (1 = bottom row). */
function ground(st: Stage, hor: number, haze: number, fn: (x: number, y: number, u: number, v: number, z: number) => number): void {
  const s = st.bg, W = st.W, H = st.H, D = H - hor;
  for (let y = hor + 1; y < H; y++) {
    const z = D / Math.max(0.8, y - hor), v = z * 40, fog = Math.min(0.8, (z - 1) / 9);
    for (let x = 0; x < W; x++) {
      let c = fn(x, y, (x - W / 2) * z, v, z);
      if (bayer(x, y) < fog) c = mix(c, haze, 0.55);
      s.color[y * W + x] = c;
    }
  }
}

/** A range of hills or mountains on row `base`, height from fn, with a lit flank. */
function range(s: Surf, base: number, col: number, edge: number, fn: (x: number) => number, lit = 0): void {
  let prev = fn(0);
  for (let x = 0; x < s.width; x++) {
    const h = fn(x), y0 = Math.round(base - h);
    const c = lit && h > prev ? mix(col, edge, lit) : col;
    for (let y = y0; y <= base; y++) put(s, x, y, c);
    put(s, x, y0, edge);
    prev = h;
  }
}

/** A cloud puff cluster. */
function cloud(s: Surf, cx: number, cy: number, rx: number, top: number, under: number): void {
  for (let i = 0; i < 5; i++) {
    const ox = Math.round(cx + (i - 2) * rx * 0.4), r = Math.round(rx * (0.35 + (i === 2 ? 0.25 : (i & 1) * 0.1)));
    for (let y = -r; y <= Math.round(r * 0.4); y++) for (let x = -r; x <= r; x++) {
      if (x * x + y * y > r * r) continue;
      if (bayer(ox + x, cy + y) < 0.85) put(s, ox + x, cy + y, y > -r * 0.2 ? under : top);
    }
  }
}

/** Something flying in from the sky to a distant pad and lifting off again, on a long cycle. */
function lander(st: Stage, x: number, y: number, hull: number): void {
  const ph = st.rnd() * 20;
  st.anim(0, (o, t) => {
    const q = ((t + ph) % 24) / 24;
    let dy: number;
    if (q < 0.3) dy = (1 - q / 0.3) * 60; else if (q < 0.6) dy = 0; else if (q < 0.9) dy = ((q - 0.6) / 0.3) * 60; else return;
    const yy = Math.round(y - dy);
    rect(o, x - 4, yy - 3, 9, 3, INK); rect(o, x - 3, yy - 2, 7, 1, hull);
    if (q < 0.3 || q > 0.6) { put(o, x - 2, yy + 1, hex(0xffc060)); put(o, x + 2, yy + 1, hex(0xffc060)); if (((t * 12) | 0) & 1) put(o, x, yy + 2, hex(0xffe0a0)); }
    if (q >= 0.3 && q < 0.6 && ((t * 2) | 0) & 1) put(o, x, yy - 4, hex(0xff4a3a));
  });
}

/** A caravan or herd walking a path across the middle distance. */
function caravan(st: Stage, y: number, kind: number, col: number, n: number, lead: boolean, speed: number): void {
  const ph = st.rnd() * 500, W = st.W;
  st.anim(1, (o, t) => {
    const span = W + 80, x = ((ph + t * speed) % span + span) % span - 40;
    for (let i = 0; i < n; i++) {
      sp.clear(); critterSprite(sp, kind, col, (((t * 4 + i) | 0) & 1)); sp.flush(o, x - i * 10, y, 1, true);
    }
    if (lead) { sp.clear(); walkerSprite(sp, st.race, ((t * 3) | 0) & 1, 0, 3, 5); sp.flush(o, x + 8, y, 1, true); }
  }, y);
}

/** Birds wheeling (or jellies drifting) through the sky. */
function fliers(st: Stage, hor: number, n: number, jelly: boolean, col: number): void {
  const ar = st.ar, W = st.W;
  for (let i = 0; i < n; i++) {
    const f = { dir: ar() < 0.5 ? -1 : 1, speed: 6 + ar() * 12, ph: ar() * (W + 20), y: st.top + 8 + ar() * Math.max(4, hor - st.top - 20), amp: 2 + ar() * 4 };
    st.anim(0, (o, t) => {
      const span = W + 40, x = ((((f.ph + f.dir * f.speed * t) % span) + span) % span) - 20, y = f.y + Math.sin(t * 0.8 + f.ph) * f.amp;
      sp.clear(); const fr = ((t * (jelly ? 2 : 6) + f.ph) | 0) & 1;
      if (jelly) jellySprite(sp, fr, col); else birdSprite(sp, fr, col);
      sp.flush(o, x, y, f.dir, jelly);
    });
  }
}

/** Falling or blowing particles over a region (snow, ash, sand). */
function particles(st: Stage, r: Rect, n: number, c: number, vx: number, vy: number, streak = 0): void {
  const ph = st.rnd() * 100;
  st.anim(2, (o, t) => {
    for (let i = 0; i < n; i++) {
      const sx = hash2(i, 1, ph | 0), sy = hash2(i, 2, ph | 0), sv = 0.6 + hash2(i, 3, ph | 0) * 0.8;
      const x = r.x + ((((sx * r.w + t * vx * sv) % r.w) + r.w) % r.w), y = r.y + ((((sy * r.h + t * vy * sv) % r.h) + r.h) % r.h);
      put(o, Math.round(x), Math.round(y), c);
      for (let k2 = 1; k2 <= streak; k2++) put(o, Math.round(x - Math.sign(vx) * k2), Math.round(y), mix(c, o.color[Math.round(y) * o.width + Math.round(x)] ?? c, 0.4));
    }
  });
}

export function paintLand(st: Stage): Land {
  const s = st.bg, W = st.W, H = st.H, rnd = st.rnd, ctx = st.ctx;
  const T = st.top, B = st.bot, U = B - T;
  const kind = ctx.planetKind ?? 'rock';
  const gas = kind === 'gas';
  const hor = Math.round(T + U * (gas ? 0.42 : 0.3));
  const starry = ctx.atmo === undefined || ctx.atmo < 0;
  const atmo = hex(starry ? (DEF_ATMO[kind] ?? 0x5080c0) : (ctx.atmo as number));
  const seed = (ctx.seed * 13 + 7) | 0;
  // Sky.
  const zen = starry ? hex(0x03040a) : shade(atmo, kind === 'desert' ? 0.75 : 0.5);
  const skyH = starry ? mix(hex(0x03040a), atmo, 0.25) : mix(atmo, WHITE, kind === 'desert' ? 0.6 : 0.42);
  dgrad(s, 0, 0, W, hor + 1, zen, skyH, 5);
  if (starry) {
    for (let i = 0; i < (W * hor) / 90; i++) { const q = rnd(); put(s, (rnd() * W) | 0, (rnd() * hor) | 0, q < 0.6 ? hex(0x7080a0) : q < 0.92 ? WHITE : hex(0xffd8a0)); }
    if (kind === 'rock' || kind === 'ice' || kind === 'crystal') { // a big neighbour in the black sky
      const px = Math.round(W * (0.2 + rnd() * 0.6)), py = T + Math.round(U * 0.1), pr = Math.round(U * 0.09), pc = hex([0x6a8ac0, 0xc08a50, 0x9a7aa0][(rnd() * 3) | 0]);
      for (let y = -pr; y <= pr; y++) for (let x = -pr; x <= pr; x++) { const d = (x * x + y * y) / (pr * pr); if (d > 1) continue; const lit = (x - y) / pr; put(s, px + x, py + y, lit > 0.3 ? shade(pc, 1.15) : lit > -0.4 ? pc : bayer(px + x, py + y) < 0.5 ? shade(pc, 0.5) : shade(pc, 0.35)); }
    }
  }
  const low = kind === 'ice';
  const sunC = kind === 'lava' ? hex(0xff6a30) : kind === 'toxic' ? hex(0xe8f070) : low ? hex(0xffe0b0) : hex(0xfff4d0);
  const sr = kind === 'desert' ? 9 : low ? 8 : 5 + ((rnd() * 3) | 0);
  const sx = Math.round(W * (0.15 + rnd() * 0.7)), sy = low ? hor - 10 : T + 12 + ((rnd() * Math.max(4, hor - T - 40)) | 0);
  glow(s, sx, sy, sr * 3, sr * 3, sunC, kind === 'desert' ? 0.7 : 0.45); disc(s, sx, sy, sr, sunC);
  if (low) glow(s, sx, hor, W * 0.3, 10, hex(0xffd0a0), 0.5);
  if (!starry && kind !== 'desert' && kind !== 'lava') for (let i = 0; i < (kind === 'inhabited' || gas || kind === 'ocean' ? 5 : 2); i++) cloud(s, (rnd() * W) | 0, T + 10 + ((rnd() * Math.max(4, hor - T - 30)) | 0), 14 + ((rnd() * 22) | 0), mix(skyH, WHITE, 0.65), mix(skyH, zen, 0.15));
  traffic(st, { x: 0, y: T + 2, w: W, h: Math.max(12, hor - T - 16) }, 2);

  const D = H - hor;
  const gy = (g: number): number => Math.round(hor + g * (B - hor));
  const haze = mix(skyH, atmo, 0.2);
  let tone = hex(0x6a6670), material = hex(0x9a9088), foot: Foot = 'ground';
  let water = (_x: number, _y: number): boolean => false;
  const a = rnd() * 6, b = rnd() * 6, c3 = rnd() * 6;

  switch (kind) {
    case 'desert': {
      tone = hex(0xd8b070); material = hex(0xc89a68); foot = 'sand';
      const far = mix(skyH, hex(0xc07848), 0.45);
      for (let k = 0; k < 3; k++) { // mesas in haze
        const mx = (rnd() * W) | 0, mw = 26 + ((rnd() * 34) | 0), mh = 16 + ((rnd() * 22) | 0), mc = mix(far, skyH, 0.25 + k * 0.1);
        rect(s, mx, hor - mh, mw, mh + 1, mc); rect(s, mx - 4, hor - 7, mw + 8, 8, mc); rect(s, mx, hor - mh, mw, 2, shade(mc, 1.15));
        for (let y = hor - mh; y < hor; y += 2) for (let x = mx + mw - 7; x < mx + mw; x++) if (bayer(x, y) < 0.5) put(s, x, y, shade(mc, 0.85));
      }
      { // a rock arch
        const ax = Math.round(W * (rnd() < 0.5 ? 0.18 : 0.78)), ar0 = Math.round(U * 0.09), ac = mix(hex(0xb86a3a), skyH, 0.35);
        for (let y = -ar0 - 6; y <= 0; y++) for (let x = -ar0 - 6; x <= ar0 + 6; x++) { const d = Math.hypot(x, y * 1.2); if (d > ar0 && d < ar0 + 7 && (y < -2 || Math.abs(x) > ar0)) put(s, ax + x, hor + y, d < ar0 + 2 ? shade(ac, 0.8) : ac); }
        rect(s, ax - ar0 - 7, hor - 3, 10, 4, ac); rect(s, ax + ar0 - 2, hor - 3, 10, 4, ac);
      }
      ground(st, hor, haze, (x, y, u, v, z) => {
        const r = Math.sin(v * 0.8 + u * 0.06 + vnoise(u * 0.02, v * 0.02, seed) * 6);
        const base = mix(tone, hex(0xf0d8a8), Math.max(0, 0.5 - z * 0.05));
        return r > 0.86 ? shade(base, 0.8) : r > 0.55 ? shade(base, 1.07) : y > H - D * 0.4 && hash2(x, y, 3) < 0.01 ? shade(base, 0.7) : base;
      });
      for (let k = 0; k < 3; k++) { // dunes with lit and shadowed flanks
        const yb = gy(0.12 + k * 0.11), cx = (rnd() * W) | 0, wd = Math.round(W * (0.25 + rnd() * 0.25)), hd = Math.round(U * (0.06 + k * 0.025));
        const lightLeft = sx < cx;
        for (let x = cx - wd; x <= cx + wd; x++) {
          const t = (x - cx) / wd, sk = t < 0 ? -t : t * 1.6, top = Math.round(yb - hd * Math.max(0, 1 - sk ** 1.4));
          if (top >= yb) continue;
          for (let y = top; y <= yb; y++) {
            const lit = (t < 0) === lightLeft;
            const cc = lit ? mix(tone, hex(0xf8e4b8), 0.35) : shade(tone, 0.82);
            put(s, x, y, ((y + Math.round(x * 0.3)) % 5 === 0) ? shade(cc, 0.93) : cc);
          }
          put(s, x, top, shade(tone, 1.25));
        }
      }
      for (let k = 0; k < 6; k++) { const x = (rnd() * W) | 0, y = gy(0.5 + rnd() * 0.45); for (let i = -3; i <= 3; i++) line(s, x, y, x + i * 2, y - 3 - (i & 1) * 2, hex(0x7a6a3a)); }
      particles(st, { x: 0, y: gy(0.36), w: W, h: H - gy(0.36) }, 22, mix(tone, WHITE, 0.4), 60, 3, 3);
      { // dust devil
        const ph = rnd() * 50, y0 = gy(0.2);
        st.anim(2, (o, t) => {
          const x0 = ((ph + t * 6) % (W + 40)) - 20;
          for (let j = 0; j < 30; j++) { const yy = y0 - j, w = 2 + j * 0.25, xx = x0 + Math.sin(t * 6 + j * 0.5) * w; if (bayer(Math.round(xx), yy) < 0.6) put(o, Math.round(xx), yy, mix(tone, WHITE, 0.25)); }
        });
      }
      st.anim(2, (o, t) => { // heat shimmer along the horizon
        for (let y = hor + 1; y < hor + 5; y++) { const sh = Math.round(Math.sin(y * 0.9 + t * 5)); if (!sh) continue; const row = y * W; if (sh > 0) o.color.copyWithin(row + 1, row, row + W - 1); else o.color.copyWithin(row, row + 1, row + W); }
      });
      caravan(st, gy(0.2), 0, hex(0xb08858), 4, true, 4);
      fliers(st, hor, 2, false, hex(0x3a2a20));
      break;
    }
    case 'ocean': {
      tone = hex(0x7a7468); material = hex(0xd8d0c0); foot = 'stilts';
      const sea = mix(hex(0x1c5a9a), atmo, 0.25);
      const landL = !st.mirror, quay = gy(0.62);
      const coast = (y: number): number => { const t = (y - hor) / (quay - hor); return W * (0.12 + t * 0.2) + (vnoise(y * 0.08, 1, seed) - 0.5) * 14; };
      water = (x, y) => y > hor && y < quay && (landL ? x > coast(y) : x < W - coast(y));
      for (let k = 0; k < 3; k++) { const ix = (rnd() * W) | 0; dome(s, ix, hor, 10 + ((rnd() * 18) | 0), 3 + ((rnd() * 6) | 0), mix(hex(0x5a6a5a), skyH, 0.5)); }
      ground(st, hor, haze, (x, y, u, v) => {
        if (y >= quay) { const c = st.kit.floorPix(Math.round(u), Math.round(v)); return mix(c, hex(0x8a8478), 0.5); }
        if (!water(x, y)) { const r = vnoise(x * 0.04, y * 0.06, seed), edge = landL ? coast(y) - x : x - (W - coast(y)); if (edge < 3) return bayer(x, y) < 0.5 ? WHITE : hex(0xc8d8e0); if (edge < 7) return hex(0x3a3630); const band = ((y + Math.round(r * 8)) % 6) === 0; return r > 0.66 ? (bayer(x, y) < 0.5 ? hex(0x5a7a3a) : hex(0x4a6a32)) : band ? hex(0x4a453e) : shade(hex(0x6a6458), 0.9 + r * 0.3); }
        const w = Math.sin(v * 1.4 + u * 0.1 + vnoise(u * 0.03, v * 0.05, seed) * 5), glit = Math.abs(x - sx) < 6 + (y - hor) * 0.3 && bayer(x, y) < 0.3;
        const base = mix(sea, skyH, Math.max(0, 0.6 - (y - hor) / (D * 0.6)));
        return glit ? mix(base, WHITE, 0.6) : w > 0.9 ? mix(base, WHITE, 0.35) : w < -0.8 ? shade(base, 0.85) : base;
      });
      rect(s, 0, quay, W, 2, INK); rect(s, 0, quay + 2, W, 1, shade(hex(0x8a8478), 1.3));
      { // breakwater with a light
        const by = gy(0.3), x0 = landL ? Math.round(coast(by)) : Math.round(W * 0.35), x1 = landL ? Math.round(W * 0.65) : Math.round(W - coast(by));
        for (let x = x0; x < x1; x += 6) { rect(s, x, by - 4, 7, 5, INK); rect(s, x + 1, by - 3, 5, 3, shade(hex(0x8a8478), 0.9 + ((x / 6) & 1) * 0.15)); }
        const lx = landL ? x1 : x0; rect(s, lx - 1, by - 16, 4, 13, INK); rect(s, lx, by - 15, 2, 12, WHITE); rect(s, lx, by - 11, 2, 3, hex(0xd04a3a));
        st.blink(lx - 1, by - 18, hex(0xfff0a0), 0.5, 0, 0.3, 4, 2);
      }
      st.anim(0, (o, t) => { // waves rolling in
        for (let i = 0; i < 40; i++) {
          const q = (hash2(i, 1, seed) + t * 0.03 * (0.5 + hash2(i, 2, seed))) % 1, y = Math.round(hor + 2 + q * q * (quay - hor - 4)), x = Math.round(hash2(i, 3, seed) * W);
          if (!water(x, y)) continue;
          const len = 2 + Math.round(q * 6);
          for (let k2 = 0; k2 < len; k2++) if (water(x + k2, y)) put(o, x + k2, y, mix(o.color[y * W + x + k2], WHITE, 0.5));
        }
      });
      for (let i = 0; i < 2; i++) { // boats
        const by = gy(0.18 + i * 0.16), ph = rnd() * 300, spd = 3 + rnd() * 3, sc = i ? 1 : 0.7;
        st.anim(0, (o, t) => {
          const x = Math.round(((ph + t * spd * (i ? 1 : -1)) % (W + 40) + W + 40) % (W + 40) - 20), y = by + Math.round(Math.sin(t * 2 + ph));
          if (!water(x, by)) return;
          const L = Math.round(14 * sc);
          rect(o, x - (L >> 1), y - 2, L, 3, INK); rect(o, x - (L >> 1) + 1, y - 2, L - 2, 2, hex(0xe8e0d0));
          rect(o, x, y - 2 - Math.round(10 * sc), 1, Math.round(10 * sc), INK);
          for (let j = 0; j < Math.round(8 * sc); j++) rect(o, x + 1, y - 3 - j, Math.round((8 * sc - j) * 0.7), 1, i ? hex(0xd04a3a) : WHITE);
          put(o, x - (L >> 1) - 1, y + 1, mix(hex(0x1c5a9a), WHITE, 0.5));
        });
      }
      { const rx = landL ? Math.round(coast(gy(0.45))) : Math.round(W - coast(gy(0.45))), ry = gy(0.45); steam(st, rx, ry, 10, WHITE, 1.5, 2); }
      fliers(st, hor, 5, false, WHITE);
      break;
    }
    case 'inhabited': {
      tone = hex(0x5a9a40); material = hex(0xd8cbb0); foot = 'ground';
      range(s, hor, mix(hex(0x5a7a8a), skyH, 0.45), mix(hex(0x7a9aaa), skyH, 0.5), (x) => 16 + 12 * Math.sin(x * 0.015 + a) + 6 * Math.sin(x * 0.05 + b));
      for (let i = 0; i < 26; i++) { const x = (rnd() * W) | 0, y = hor - 4 - ((rnd() * 10) | 0); rect(s, x, y, 3, 3, mix(hex(0xb8a890), skyH, 0.3)); if (rnd() < 0.5) put(s, x + 1, y + 1, hex(0xffe090)); }
      range(s, hor + 2, mix(hex(0x4a8a3a), skyH, 0.3), mix(hex(0x6aaa4a), skyH, 0.3), (x) => 8 + 6 * Math.sin(x * 0.03 + c3), 0.2);
      const rvx = (y: number): number => { const t = (y - hor) / D; return (st.mirror ? W * 0.75 : W * 0.25) + Math.sin(t * 5 + a) * W * 0.12 * t; };
      ground(st, hor, haze, (x, y, u, v, z) => {
        const rw = 1 + (y - hor) * 0.22;
        if (Math.abs(x - rvx(y)) < rw) return Math.abs(x - rvx(y)) > rw - 1.2 ? hex(0x8a7a50) : bayer(x, y) < 0.2 ? hex(0xa8d8f0) : mix(hex(0x3a7ab8), skyH, 0.2);
        const field = Math.floor(u / 90 + vnoise(v * 0.01, 2, seed)) + Math.floor(v / 60);
        const fc = [hex(0x5a9a40), hex(0x7aaa48), hex(0xa8a048), hex(0x4a8a38)][((field % 4) + 4) % 4];
        const row = Math.sin(u * 0.4) > 0.6 ? shade(fc, 0.88) : fc;
        return z > 6 ? row : hash2(x, y, 4) < 0.08 ? shade(fc, 0.8) : fc;
      });
      for (let i = 0; i < 18; i++) { // trees
        const y = gy(0.05 + rnd() * 0.5), x = (rnd() * W) | 0, sc = 0.5 + (y - hor) / D * 1.6, r = Math.max(2, Math.round(4 * sc));
        if (Math.abs(x - rvx(y)) < 6 + r) continue;
        rect(s, x, y - r, 1, r, hex(0x4a3020));
        if (i % 3) { disc(s, x, y - r - r, r + 1, INK); disc(s, x, y - r - r, r, hex(0x2a6a2a)); disc(s, x - 1, y - r - r - 1, Math.max(1, r - 2), hex(0x4a9a3a)); }
        else { spike(s, x, y - r + 1, r + 1, r * 3, INK); spike(s, x, y - r, r, r * 3 - 1, hex(0x1a5a2a)); }
      }
      { // cloud shadows drifting over the fields
        const ph = rnd() * 100;
        st.anim(0, (o, t) => {
          for (let i = 0; i < 2; i++) {
            const cx = ((ph * (i + 1) + t * 5) % (W + 160)) - 80, cy = gy(0.25 + i * 0.3), rx = 50 + i * 20, ry = 6 + i * 4;
            for (let y = Math.round(cy - ry); y <= cy + ry; y++) for (let x = Math.round(cx - rx); x <= cx + rx; x++) {
              if (x < 0 || x >= W || y < 0 || y >= H) continue;
              const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
              if (d < 1 && bayer(x, y) < 0.5) o.color[y * W + x] = shade(o.color[y * W + x], 0.8);
            }
          }
        });
      }
      caravan(st, gy(0.35), 0, hex(0xa08060), 3, false, 3);
      fliers(st, hor, 4, false, hex(0x20243a));
      break;
    }
    case 'industrial': {
      tone = hex(0x4a4642); material = hex(0x7a7a80); foot = 'ground';
      range(s, hor, mix(hex(0x3a3a40), skyH, 0.5), mix(hex(0x5a5a60), skyH, 0.5), (x) => 8 + 4 * Math.sin(x * 0.05 + a) + (((x >> 4) & 1) ? 6 : 0));
      for (let k = 0; k < 5; k++) { // chimneys and flare stacks
        const x = 10 + ((rnd() * (W - 20)) | 0), h = 26 + ((rnd() * 34) | 0), cc = mix(hex(0x6a6a70), skyH, 0.3);
        rect(s, x - 1, hor - h - 1, 7, h + 1, INK); rect(s, x, hor - h, 5, h, cc);
        for (let y = hor - h; y < hor - h + 10; y += 4) rect(s, x, y, 5, 2, hex(y & 4 ? 0xc03a30 : 0xd8d8d8));
        if (k & 1) steam(st, x + 2, hor - h - 2, 30, hex(0x4a4448), 0.5, 0);
        else st.anim(0, (o, t) => { const fr = (t * 12) | 0; for (let i = 0; i < 4; i++) { const hh = 2 + ((hash2(fr, i, k) * 6) | 0); for (let y = hor - h - hh; y < hor - h; y++) put(o, x + i, y, y < hor - h - hh + 2 ? hex(0xffe070) : hex(0xff8a20)); } });
      }
      for (let y = hor - 26; y <= hor + 10; y++) for (let x = 0; x < W; x++) if (bayer(x, y) < (1 - Math.abs(y - hor + 8) / 18) * 0.5) put(s, x, y, mix(s.color[y * W + x], hex(0x6a5a48), 0.6));
      ground(st, hor, haze, (x, y, u, v) => {
        const n = vnoise(u * 0.03, v * 0.03, seed), crack = Math.abs(vnoise(u * 0.05, v * 0.08, seed + 1) - 0.5) < 0.015;
        if (crack) return shade(tone, 0.5);
        if (n > 0.72) return bayer(x, y) < 0.3 ? hex(0x3a3a5a) : hex(0x1a1a22);
        return shade(tone, 0.85 + n * 0.3);
      });
      for (let k = 0; k < 3; k++) { // slag heaps with glowing streaks
        const x = (rnd() * W) | 0, y = gy(0.08 + k * 0.1), r = Math.round(U * (0.05 + rnd() * 0.04));
        spike(s, x, y, r * 2, r, hex(0x2a2624)); for (let j = 0; j < r; j += 2) rect(s, x - r * 2 + j * 2 + 1, y - j - 1, Math.max(1, Math.round(r * 2 * (1 - j / r))), 1, shade(hex(0x2a2624), 1.2));
        for (let j = 0; j < 4; j++) line(s, x + ((rnd() * r) | 0) - (r >> 1), y - r + 2, x + ((rnd() * r * 2) | 0) - r, y, hex(0xc04a1a));
      }
      const py = gy(0.22); // pipeline on trestles
      for (let x = 0; x < W; x += 24) { rect(s, x, py - 7, 2, 8, INK); }
      pipeH(s, 0, W, py - 10, 4, hex(0x8a6a4a), 40);
      { // ore train
        const ty = gy(0.3); rect(s, 0, ty + 1, W, 1, shade(tone, 1.4));
        const ph = rnd() * 300;
        st.anim(1, (o, t) => { const x0 = ((ph + t * 14) % (W + 160)) - 120; for (let i = 0; i < 6; i++) { const x = Math.round(x0 - i * 15); rect(o, x - 6, ty - 7, 13, 7, INK); rect(o, x - 5, ty - 6, 11, 5, i ? hex(0x5a4a3a) : hex(0xd8b030)); if (i) for (let j = 0; j < 4; j++) put(o, x - 4 + j * 3, ty - 7, hex(0x8a8a90)); } }, ty);
      }
      fliers(st, hor, 2, false, hex(0x20202a));
      break;
    }
    case 'ice': {
      tone = hex(0xe0ecf8); material = hex(0x8a92a0); foot = 'snow';
      for (let layer = 0; layer < 2; layer++) for (let k = 0; k < 6 - layer * 2; k++) {
        const cx = (rnd() * W) | 0, hh = (layer ? 14 : 24) + ((rnd() * 28) | 0), hw = Math.round(hh * 0.9);
        const lc = mix(hex(0xf0f8ff), skyH, layer ? 0.2 : 0.45), dc = mix(hex(0x7a9ac8), skyH, layer ? 0.2 : 0.45);
        for (let r = 0; r < hh; r++) { const w = Math.round(hw * (1 - r / hh)); rect(s, cx - w, hor - r - 1, w + 1, 1, lc); rect(s, cx + 1, hor - r - 1, w, 1, dc); }
      }
      ground(st, hor, haze, (x, y, u, v) => {
        const n = vnoise(u * 0.02, v * 0.03, seed), sast = n > 0.55 ? shade(tone, 0.92) : tone;
        if (hash2(x, y, 5) < 0.012) return WHITE;
        return Math.sin(v * 0.5 + u * 0.03) > 0.93 ? mix(sast, hex(0x9ab8e0), 0.3) : sast;
      });
      for (let k = 0; k < 4; k++) { // crevasses
        let x = (rnd() * W) | 0, y = gy(0.15 + rnd() * 0.7);
        const len = 20 + ((rnd() * 40) | 0), w = 1 + Math.round((y - hor) / D * 3);
        for (let i = 0; i < len; i++) { x += rnd() < 0.5 ? 1 : 2; y += rnd() < 0.3 ? 1 : 0; rect(s, x, y, 2, w, hex(0x2a4a8a)); put(s, x, y - 1, hex(0x9ac8f0)); }
      }
      particles(st, { x: 0, y: 0, w: W, h: H }, 70, WHITE, 18, 22, 0);
      caravan(st, gy(0.22), 1, hex(0xdde8f0), 3, false, 2);
      break;
    }
    case 'toxic': {
      tone = hex(0x5a6230); material = hex(0x8a9a80); foot = 'pylons';
      range(s, hor, mix(hex(0x4a5a2a), skyH, 0.5), mix(hex(0x8aa040), skyH, 0.5), (x) => 10 + 8 * Math.abs(Math.sin(x * 0.03 + a)));
      ground(st, hor, haze, (x, y, u, v) => {
        const n = vnoise(u * 0.03, v * 0.03, seed), pool = vnoise(x * 0.04, y * 0.15, seed + 3);
        if (pool > 0.8) return pool > 0.84 && bayer(x, y) < 0.4 ? hex(0xb8ff40) : hex(0x5a8a20);
        return shade(tone, 0.8 + n * 0.4);
      });
      for (let k = 0; k < 10; k++) { const x = (rnd() * W) | 0, y = gy(0.05 + rnd() * 0.6), h = 6 + ((rnd() * 18) | 0) * (y - hor) / D * 2; spike(s, x, y, 1, Math.round(h), hex(0x3a3a20)); put(s, x, y - Math.round(h), hex(0xb8ff40)); }
      for (let k = 0; k < 4; k++) { const x = (rnd() * W) | 0, y = gy(0.15 + rnd() * 0.5); ell(s, x, y, 4, 1, hex(0x1a1a10)); steam(st, x, y - 1, 26, hex(0xa8d040), 0.7, 2); }
      for (let y = hor - 10; y < gy(0.45); y++) for (let x = 0; x < W; x++) if (bayer(x, y) < 0.18 + 0.12 * Math.sin(y * 0.15 + x * 0.01)) put(s, x, y, mix(s.color[y * W + x], hex(0xc8e060), 0.45));
      caravan(st, gy(0.4), 1, hex(0x90c040), 2, false, 2);
      fliers(st, hor, 4, true, hex(0xb8ff40));
      break;
    }
    case 'crystal': {
      tone = hex(0x4a3a6a); material = hex(0x8a80b0); foot = 'ground';
      const cc = [0xc060e0, 0x60e0ff, 0xff90d0].map(hex);
      ground(st, hor, haze, (x, y, u, v) => { const n = vnoise(u * 0.03, v * 0.03, seed); return hash2(x, y, 9) < 0.01 ? cc[(x + y) % 3] : shade(tone, 0.8 + n * 0.4); });
      const glints: [number, number][] = [];
      for (let k = 0; k < 16; k++) { // towering formations, far to near
        const y = gy(k < 8 ? 0.02 + rnd() * 0.05 : 0.08 + rnd() * 0.3), x = (rnd() * W) | 0, sc = 0.6 + (y - hor) / D * 3;
        const h = Math.round((18 + rnd() * 40) * sc), hw = Math.max(2, Math.round((3 + rnd() * 4) * sc)), c = cc[k % 3], base = k < 8 ? mix(c, skyH, 0.4) : c;
        const lean = (rnd() - 0.5) * 0.4;
        for (let r = 0; r < h; r++) { const w = Math.round(hw * (1 - r / h)), ox = Math.round(lean * r); rect(s, x + ox - w - 1, y - r - 1, 2 * w + 3, 1, INK); rect(s, x + ox - w, y - r - 1, w, 1, shade(base, 1.2)); rect(s, x + ox, y - r - 1, w + 1, 1, shade(base, 0.7)); }
        put(s, x + Math.round(lean * h), y - h, WHITE);
        glints.push([x + Math.round(lean * h * 0.6), y - Math.round(h * 0.6)]);
      }
      st.anim(2, (o, t) => { for (let i = 0; i < glints.length; i++) { if (((t * 0.7 + i * 0.37) % 1) > 0.12) continue; const [gx, gyy] = glints[i]; put(o, gx, gyy, WHITE); put(o, gx - 1, gyy, cc[i % 3]); put(o, gx + 1, gyy, cc[(i + 1) % 3]); put(o, gx, gyy - 1, cc[(i + 2) % 3]); put(o, gx, gyy + 1, WHITE); } });
      caravan(st, gy(0.3), 2, hex(0xc080e0), 2, false, 3);
      fliers(st, hor, 3, true, hex(0xff90d0));
      break;
    }
    case 'lava': {
      tone = hex(0x2a2022); material = hex(0x4a4448); foot = 'bunker';
      const vx = Math.round(W * (0.2 + rnd() * 0.6)), vh = Math.round(U * 0.2);
      spike(s, vx, hor, Math.round(vh * 1.6), vh, hex(0x2a1a1a));
      for (let k = 0; k < 4; k++) line(s, vx + ((rnd() * 6) | 0) - 3, hor - vh + 2, vx + ((rnd() * vh * 1.6) | 0) - vh * 0.8, hor - 1, hex(0xff7a30));
      steam(st, vx, hor - vh - 2, 34, hex(0x4a3a38), 0.4, 0);
      st.anim(0, (o, t) => { for (let i = 0; i < 8; i++) { const q = (t * 0.6 + i / 8) % 1, ang = -Math.PI / 2 + (hash2(i, (t * 0.6 + i / 8) | 0, 3) - 0.5) * 1.4; put(o, Math.round(vx + Math.cos(ang) * q * 20), Math.round(hor - vh + Math.sin(ang) * q * 20 + q * q * 18), q < 0.5 ? hex(0xffe070) : hex(0xff6a20)); } });
      const riv = (y: number): number => (st.mirror ? W * 0.7 : W * 0.3) + Math.sin(y * 0.06 + a) * W * 0.1;
      ground(st, hor, haze, (x, y, u, v) => {
        const rw = 1 + (y - hor) * 0.12, d = Math.abs(x - riv(y));
        if (d < rw) return d < rw * 0.5 ? hex(0xffd060) : hex(0xff7a20);
        if (d < rw + 3) return hex(0x8a2a10);
        const hx = ((u / 22 + (Math.floor(v / 14) & 1) * 0.5) % 1 + 1) % 1, hy = ((v / 14) % 1 + 1) % 1;
        if (hx < 0.05 || hy < 0.06) return hash2(Math.floor(u / 22), Math.floor(v / 14), 5) < 0.3 ? hex(0x8a2a10) : hex(0x140e10);
        return shade(tone, 0.85 + vnoise(u * 0.05, v * 0.05, seed) * 0.4);
      });
      st.anim(0, (o, t) => { for (let y = hor + 2; y < H; y += 3) { const x = Math.round(riv(y) + Math.sin(t * 2 + y) * (1 + (y - hor) * 0.05)); put(o, x, y, ((t * 4 + y) | 0) & 1 ? hex(0xffffa0) : hex(0xffd060)); } });
      particles(st, { x: 0, y: 0, w: W, h: H }, 50, hex(0x8a8480), 4, 10, 0);
      break;
    }
    case 'gas': {
      tone = hex(0xd8b888); material = hex(0xb0a8a0); foot = 'float';
      const deep = mix(skyH, hex(0x3a4a7a), 0.55);
      dgrad(s, 0, hor, W, H - hor, mix(deep, skyH, 0.5), deep, 4);
      for (let row = 0; row < 8; row++) { // the cloud sea: puffy banks stacked toward us, nothing below
        const yb = hor + 2 + Math.round((row / 7) ** 1.5 * (H - hor - 6)), r0 = 2 + row * 2.6;
        const body = mix(mix(skyH, WHITE, 0.55), tone, 0.12 + row * 0.02), hi = mix(body, WHITE, 0.6), sh = mix(body, hex(0x6a78a8), 0.4);
        for (let cx = -r0 + ((row * 37) % 9); cx < W + r0; cx += Math.round(r0 * 1.5) + 2) {
          const r = Math.round(r0 * (0.8 + hash2(cx, row, seed) * 0.5));
          for (let dy = -r; dy <= r * 3; dy++) for (let dx = -r; dx <= r; dx++) {
            if (dy < 0 && dx * dx + dy * dy > r * r) continue;
            const yy = yb + dy, xx = cx + dx;
            put(s, xx, yy, dy < -r * 0.45 ? hi : dy > r * 0.6 || dx > r * 0.4 ? (bayer(xx, yy) < 0.5 ? sh : body) : body);
          }
        }
        for (let x = 0; x < W; x++) if (bayer(x, yb) < 0.3) put(s, x, yb - Math.round(r0) - 1, hi);
      }
      st.anim(0, (o, t) => { for (let i = 0; i < 6; i++) { const y = hor + 6 + i * ((H - hor) / 6), x0 = ((t * (3 + i) + i * 97) % (W + 80)) - 40; for (let x = 0; x < 30 + i * 6; x++) if (bayer(x, y | 0) < 0.5) put(o, Math.round(x0 + x), Math.round(y), mix(o.color[Math.round(y) * W + Math.max(0, Math.min(W - 1, Math.round(x0 + x)))] ?? WHITE, WHITE, 0.4)); } });
      fliers(st, hor, 6, true, hex(0xffe0a0));
      break;
    }
    default: { // rock
      tone = hex(0x6a6670); material = hex(0x9098a0); foot = 'dome';
      range(s, hor, mix(hex(0x4a4650), skyH, 0.35), mix(hex(0x8a8690), skyH, 0.3), (x) => 14 + 22 * Math.abs(Math.sin(x * 0.03 + a)) * (0.6 + 0.4 * Math.abs(Math.sin(x * 0.11 + b))), 0.4);
      range(s, hor + 1, hex(0x4a4650), hex(0x7a7680), (x) => 6 + 10 * Math.abs(Math.sin(x * 0.05 + c3)), 0.3);
      ground(st, hor, haze, (x, y, u, v) => { const n = vnoise(u * 0.04, v * 0.04, seed); return hash2(x >> 1, y >> 1, 7) < 0.05 ? shade(tone, 0.6) : shade(tone, 0.75 + n * 0.45); });
      for (let k = 0; k < 6; k++) { // craters
        const y = gy(0.1 + rnd() * 0.8), x = (rnd() * W) | 0, r = Math.round(3 + (y - hor) / D * 16), ry = Math.max(1, Math.round(r * 0.3));
        ell(s, x, y, r, ry, shade(tone, 0.55)); ell(s, x, y + 1, r - 1, Math.max(1, ry - 1), shade(tone, 0.75));
        for (let i = -r; i <= r; i++) put(s, x + i, y - ry - 1 + Math.round(Math.abs(i) / r * ry), shade(tone, 1.3));
      }
      for (let k = 0; k < 40; k++) { const y = gy(0.4 + rnd() * 0.6), x = (rnd() * W) | 0; rect(s, x, y, 2, 1, shade(tone, 0.5)); put(s, x, y - 1, shade(tone, 1.3)); }
      if (!starry) particles(st, { x: 0, y: hor, w: W, h: H - hor }, 12, mix(tone, WHITE, 0.3), 30, 2, 2);
      break;
    }
  }
  if (!gas) lander(st, Math.round(W * (st.mirror ? 0.8 : 0.2)), gy(0.06), hex(0xb0b8c0));
  return { hor, haze, material, near: tone, foot, water, midY: gy(0.3) };
}

export { TAU };
