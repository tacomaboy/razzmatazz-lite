/**
 * TRADING POST: a tall bazaar atrium. Gallery tiers of little shops climb the
 * back wall around a great skylight; the ground arcade holds the cantina (up a
 * few steps) and the launch gate; the floor has a job-board kiosk mobbed by
 * spacers, a cluster of awninged market stalls in front, and the pilot's ship
 * down in a sunken bay under a repair gantry.
 */
import { hex, mix, shade } from '../../../render/color';
import { GOODS, INK, skinOf, Sp, WHITE, box3, dgrad, glow, hash2, line, put, rect, type Rect, type Surf } from '../kit';
import { walkerSprite } from '../actors';
import { bottles, counter, crates, figure, sitter, spaceView, steam, stool, sunkenBay, traffic } from '../props';
import { SIGN_C, type Stage } from '../stage';

const sp = new Sp();

/** Striped market awning: a sloped canopy w wide, d deep, with a scalloped hem. */
export function awning(s: Surf, x: number, y: number, w: number, d: number, c1: number, c2: number): void {
  for (let j = 0; j < d; j++) {
    const xs = x - Math.round(j * 0.3), ww = w + Math.round(j * 0.6);
    rect(s, xs - 1, y + j, ww + 2, 1, INK);
    for (let i = 0; i < ww; i++) put(s, xs + i, y + j, ((i / 5) | 0) & 1 ? shade(c2, 1 - j * 0.03) : shade(c1, 1 - j * 0.03));
  }
  const xs = x - Math.round(d * 0.3), ww = w + Math.round(d * 0.6);
  for (let i = 0; i < ww; i++) {
    const c = ((i / 5) | 0) & 1 ? c2 : c1;
    const sc = (i % 5 === 0 || i % 5 === 4) ? 0 : 1;
    put(s, xs + i, y + d, shade(c, 0.8));
    if (sc) put(s, xs + i, y + d + 1, shade(c, 0.7)); else put(s, xs + i, y + d + 1, INK);
  }
  rect(s, x - 1, y - 1, w + 2, 1, INK);
}

/** A little shop interior seen through an arcade opening. */
function shopFill(st: Stage, kind: number, keeper: boolean): (s: Surf, r: Rect) => void {
  const rnd = st.rnd, p = st.p;
  return (s: Surf, r: Rect): void => {
    const warm = [hex(0x5a3020), hex(0x2a3a4a), hex(0x4a2a40), hex(0x3a3a20), hex(0x203a30), hex(0x2a2a3a)][kind % 6];
    dgrad(s, r.x, r.y, r.w, r.h, shade(warm, 0.45), mix(warm, p.light, 0.3), 3);
    const fl = r.y + r.h - 4;
    switch (kind % 6) {
      case 0: // bottles and jars
        for (let y = r.y + 8; y < fl - 4; y += 6) bottles(s, r.x + 1, y, r.w - 2, rnd, shade(warm, 0.6));
        break;
      case 1: // bolts of cloth hanging
        for (let x = r.x + 2; x < r.x + r.w - 2; x += 3) { const c = GOODS[(rnd() * GOODS.length) | 0], hh = Math.max(3, ((r.h - 10) * (0.5 + rnd() * 0.5)) | 0); rect(s, x, r.y + 3, 2, hh, c); put(s, x, r.y + 3, shade(c, 1.4)); }
        break;
      case 2: // fruit pyramids on a table
        for (let x = r.x + 2; x < r.x + r.w - 5; x += 6) { const c = GOODS[(rnd() * GOODS.length) | 0]; for (let j = 0; j < 3; j++) rect(s, x + j, fl - 2 - j, 5 - j * 2, 1, shade(c, 1 + j * 0.15)); }
        rect(s, r.x + 1, fl - 1, r.w - 2, 1, shade(warm, 0.3));
        break;
      case 3: { // shuttered for the shift
        const sy = r.y + Math.round(r.h * 0.25);
        for (let y = sy; y < fl; y++) rect(s, r.x, y, r.w, 1, (y - sy) % 3 === 0 ? shade(p.metal, 0.55) : shade(p.metal, 0.8));
        rect(s, r.x + (r.w >> 1) - 1, fl - 3, 3, 2, INK);
        return;
      }
      case 4: { // hanging lamps for sale
        for (let x = r.x + 3; x < r.x + r.w - 3; x += 5) { const y = r.y + 4 + ((rnd() * 6) | 0); rect(s, x, r.y, 1, y - r.y, INK); const c = GOODS[(rnd() * GOODS.length) | 0]; rect(s, x - 1, y, 3, 2, c); put(s, x, y + 2, shade(c, 1.5)); }
        break;
      }
      default: // a tech counter with a screen
        rect(s, r.x + 2, r.y + 5, r.w - 4, Math.max(3, r.h >> 2), hex(0x0a2a3a));
        for (let x = r.x + 3; x < r.x + r.w - 3; x += 2) put(s, x, r.y + 6 + ((x * 7) % 3), hex(0x6ff3ff));
        break;
    }
    if (keeper && r.w > 12) figure(s, r.x + (r.w >> 1), fl, st.race, (rnd() * 30) | 0, 6, rnd() < 0.5 ? 1 : -1);
    rect(s, r.x, fl, r.w, 4, shade(warm, 0.4));
    rect(s, r.x, fl, r.w, 1, shade(p.trim, 0.9));
  };
}

export function buildTrading(st: Stage): void {
  const { W, H, kit: k, p, rnd } = st;
  const s = st.bg, f = st.fore;
  const T = st.top, B = st.bot, U = B - T;
  const fy = Math.round(T + U * 0.55);
  const g2 = Math.round(T + U * 0.36);
  const g3 = Math.round(T + U * 0.17);
  const sx0 = Math.round(W * 0.3), sx1 = Math.round(W * 0.7);

  // Ship bay geometry first: everything else keeps clear of it.
  const sw = Math.max(100, Math.min(170, Math.round(W * 0.36)));
  const sh = Math.round(sw / 2);
  const keel = B - 12;
  const ship: Rect = { x: st.mx(W - sw - 10, sw), y: keel - Math.round(sh * 0.6), w: sw, h: sh };
  st.ship = ship;
  const pit: Rect = { x: ship.x - 12, y: fy + 9, w: sw + 24, h: H - fy - 9 };

  // Back wall and the light falling from the skylight.
  k.wall(s, 0, 0, W, fy, 0.75, 0.92);

  // The great skylight.
  const sky: Rect = { x: sx0, y: T + 2, w: sx1 - sx0, h: g2 - 8 - (T + 2) };
  k.window(s, st.glass, sky, spaceView(st), null, 4);
  traffic(st, { x: sky.x + 4, y: sky.y + 4, w: sky.w - 8, h: sky.h - 8 }, 3);

  // Gallery tiers either side of the skylight: shops behind railings.
  const tier = (y0: number, y1: number, x0: number, x1: number, keeperOdds: number): void => {
    rect(s, x0, y0, x1 - x0, y1 - y0, shade(p.wall, 0.55));
    k.wall(s, x0, y0, x1 - x0, y1 - y0 - 3, 0.2, 0.62);
    const oh = Math.round((y1 - y0) * 0.68), ow = Math.max(16, Math.min(28, Math.round(oh * 0.8)));
    const n = Math.max(1, Math.floor((x1 - x0 - 6) / (ow + 8)));
    const gap = (x1 - x0 - n * ow) / (n + 1);
    for (let i = 0; i < n; i++) {
      const ox = Math.round(x0 + gap + i * (ow + gap));
      k.opening(s, { x: ox, y: y1 - 3 - oh, w: ow, h: oh }, shopFill(st, (rnd() * 6) | 0, rnd() < keeperOdds), 2, true, false);
      if (rnd() < 0.5) {
        const ac = [p.accent, hex(0xd04a3a), hex(0x4a7ad0), hex(0x4aa84a)][(rnd() * 4) | 0];
        awning(s, ox + 1, y1 - 3 - oh + 3, ow - 2, 3, ac, WHITE);
      }
    }
    k.beam(s, x0, x1, y1, 4);
    k.railing(f, x0, x1, y1, 6);
  };
  const lz1 = sx0 - 8, rz0 = sx1 + 8;
  tier(T - 4, g3, 0, lz1, 0.3);
  tier(T - 4, g3, rz0, W, 0.3);
  tier(g3 + 4, g2, 0, lz1, 0.6);
  tier(g3 + 4, g2, rz0, W, 0.6);
  // Skylight flanking piers.
  const cw = Math.max(5, Math.round(W * 0.014));
  k.column(s, lz1 + 2, T - 6, fy, cw, st.blink);
  k.column(s, rz0 - 2 - cw, T - 6, fy, cw, st.blink);

  // Ground arcade.
  rect(s, 0, g2 + 4, W, fy - g2 - 4, shade(p.wall, 0.6));
  k.wall(s, 0, g2 + 4, W, fy - g2 - 4, 0.3, 0.8);
  k.beam(s, 0, W, g2, 4);
  k.railing(f, 0, W, g2, 6);

  // Bar alcove (opposite the bay), raised a few steps.
  const bw = Math.max(46, Math.round(W * 0.17)), bh = fy - g2 - 6;
  const bar: Rect = { x: st.mx(6, bw), y: g2 + 6, w: bw, h: bh - 5 };
  k.opening(s, bar, (o, r) => {
    dgrad(o, r.x, r.y, r.w, r.h, hex(0x2a0c10), hex(0xa04a20), 3);
    for (let y = r.y + 8; y < r.y + r.h - 12; y += 5) bottles(o, r.x + 3, y, r.w - 6, rnd, hex(0x4a2010));
    glow(o, r.x + r.w / 2, r.y + r.h * 0.4, r.w * 0.5, r.h * 0.5, hex(0xff9a50), 0.35);
    figure(o, r.x + (r.w >> 1), r.y + r.h - 9, st.race, 3, 6);
    counter(o, r.x + 1, r.y + r.h - 9, r.w - 2, 9, hex(0x8a5030), hex(0x4a2012));
    for (let x = r.x + 6; x < r.x + r.w - 4; x += 9) stool(o, x, r.y + r.h, hex(0xc08040));
    sitter(o, r.x + 7, r.y + r.h - 1, (st.race + 3) % 9, 1, 1);
    sitter(o, r.x + r.w - 9, r.y + r.h - 1, (st.race + 5) % 9, 2, -1);
  }, 2, true, true);
  for (let i = 0; i < 3; i++) rect(s, bar.x - 2 - i * 2, bar.y + bar.h + i * 3, bar.w + 4 + i * 4, 3, shade(p.trim, 0.8 - i * 0.1));
  for (let i = 0; i < 3; i++) rect(s, bar.x - 2 - i * 2, bar.y + bar.h + i * 3, bar.w + 4 + i * 4, 1, shade(p.trim, 1.1));
  const barSign = k.sign(s, bar.x + bar.w / 2, bar.y - 2, 'CANTINA', SIGN_C.bar, 'bar');
  st.blink(barSign.x + 1, barSign.y + 1, SIGN_C.bar, 0.6, 0.2, 0.8, 1, 1);
  st.spot('bar', bar.x - 2, Math.min(barSign.y, bar.y) - 1, bar.w + 4, bar.y + bar.h + 9 - Math.min(barSign.y, bar.y) + 1);

  // Launch gate in the back wall beyond the bay.
  const gw = Math.max(36, Math.round(W * 0.13)), gate: Rect = { x: st.mx(W - gw - 8, gw), y: g2 + 6, w: gw, h: fy - g2 - 6 };
  k.door(s, gate);
  const gm = gate.x + (gate.w >> 1);
  for (let kq = 0; kq < 2; kq++) { const cy = gate.y + gate.h - 12 + kq * 4; line(s, gm - 4, cy, gm, cy + 3, SIGN_C.launch); line(s, gm + 4, cy, gm, cy + 3, SIGN_C.launch); }
  k.sign(s, gm, gate.y + 8, 'LAUNCH', SIGN_C.launch, 'launch');
  st.blink(gate.x + 2, gate.y + 4, hex(0xff4a3a), 1.3, 0, 0.5, 2, 2);
  st.blink(gate.x + gate.w - 4, gate.y + 4, SIGN_C.launch, 1.3, 0.5, 0.5, 2, 2);
  st.spot('launch', gate.x, gate.y, gate.w, gate.h);

  // Remaining ground arcade: shops between the bar and the gate.
  {
    const a0 = Math.min(bar.x + bar.w, gate.x + gate.w) + 10, a1 = Math.max(bar.x, gate.x) - 10;
    const oh = fy - g2 - 12, ow = Math.max(18, Math.min(30, Math.round(oh * 0.75)));
    const n = Math.max(0, Math.floor((a1 - a0) / (ow + 10)));
    const gap = (a1 - a0 - n * ow) / (n + 1);
    for (let i = 0; i < n; i++) {
      const ox = Math.round(a0 + gap + i * (ow + gap));
      k.opening(s, { x: ox, y: fy - oh - 1, w: ow, h: oh }, shopFill(st, (rnd() * 6) | 0, rnd() < 0.7), 2, true, false);
    }
  }

  // Ship broker on the middle gallery, bay side (or one more shop when there is no yard).
  {
    const ow = Math.max(32, Math.round(W * 0.09)), oh = g2 - g3 - 10;
    const ox = st.mirror ? Math.round(lz1 - ow - 10) : rz0 + 10;
    if (st.has.has('shipyard')) {
      k.opening(s, { x: ox, y: g2 - 3 - oh, w: ow, h: oh }, (o, r) => {
        dgrad(o, r.x, r.y, r.w, r.h, hex(0x061a30), hex(0x1a5a8a), 3);
        const cx = r.x + r.w / 2, cy = r.y + r.h * 0.55, hl = hex(0x8fe8ff);
        line(o, cx - 10, cy, cx + 8, cy - 3, hl); line(o, cx - 10, cy, cx + 8, cy + 3, hl);
        line(o, cx + 8, cy - 3, cx + 12, cy, hl); line(o, cx + 8, cy + 3, cx + 12, cy, hl);
        line(o, cx - 10, cy, cx + 12, cy, shade(hl, 0.6));
        for (let kq = -6; kq <= 6; kq += 4) line(o, cx + kq, cy - 2, cx + kq, cy + 2, shade(hl, 0.6));
      }, 2, true, false);
      k.sign(s, ox + ow / 2, g3 + 6, 'SHIPYARD', SIGN_C.shipyard);
      st.spot('shipyard', ox - 2, g3 + 4, ow + 4, g2 - g3 - 4);
    }
  }

  // Banners from the top gallery.
  const nb = st.variant === 2 ? 4 : 2;
  for (let i = 0; i < nb; i++) {
    const bx = i < nb / 2 ? Math.round(lz1 * (0.3 + (i * 0.4))) : Math.round(rz0 + (W - rz0) * (0.3 + ((i - nb / 2) * 0.4)));
    if (st.has.has('shipyard') && Math.abs(bx - (st.mirror ? lz1 - 30 : rz0 + 26)) < 24) continue;
    k.banner(s, bx, g3 + 5, 8, Math.round((g2 - g3) * 0.55), i & 1 ? p.accent : shade(p.trim, 0.9));
  }

  // Floor.
  const vy = fy - Math.round((H - fy) * 0.9);
  k.floor(s, 0, W, fy, H, W / 2, vy, 1, 0.4);
  rect(s, 0, fy, W, 1, INK);
  glow(s, W / 2, fy + (H - fy) * 0.35, sky.w * 0.55, (H - fy) * 0.4, p.light, 0.22);

  // Lantern strings (or canopies) across the atrium.
  if (st.variant !== 1) {
    for (let r = 0; r < 2; r++) {
      const y0 = g3 + 8 + r * 14, xa = 4, xb = W - 4, sag = 10 + r * 4;
      let lastX = -99;
      for (let x = xa; x < xb; x++) {
        const t = (x - xa) / (xb - xa), y = Math.round(y0 + Math.sin(t * Math.PI) * sag);
        if (x > sky.x && x < sky.x + sky.w && y < sky.y + sky.h) put(st.glass, x, y, hex(0x2a2a30)); else put(s, x, y, hex(0x2a2a30));
        if (x - lastX >= 14) {
          lastX = x;
          const lc = [hex(0xff6a4a), hex(0xffd060), hex(0x6ad0ff), hex(0xff6ad0)][(x / 14 + r) & 3];
          const tgt = x > sky.x && x < sky.x + sky.w && y < sky.y + sky.h ? st.glass : s;
          rect(tgt, x - 1, y + 1, 3, 3, INK); put(tgt, x, y + 2, shade(lc, 0.6));
          st.blink(x, y + 2, lc, 0.25 + hash2(x, r, 1) * 0.3, hash2(x, r, 2), 0.8);
        }
      }
    }
  } else {
    for (let i = 0; i < 6; i++) { // hanging planters along the gallery
      const x = Math.round(i < 3 ? lz1 * (0.2 + i * 0.3) : rz0 + (W - rz0) * (0.2 + (i - 3) * 0.3));
      const y = g3 + 4;
      line(s, x - 3, y, x, y + 7, INK); line(s, x + 3, y, x, y + 7, INK);
      rect(s, x - 3, y + 7, 7, 4, INK); rect(s, x - 2, y + 7, 5, 3, shade(p.trim, 0.8));
      for (let j = 0; j < 9; j++) put(s, x - 4 + j, y + 6 - ((j * 5) % 3), hex(j & 1 ? 0x4aa84a : 0x2a7a3a));
      for (let j = 0; j < 3; j++) rect(s, x - 3 + j * 3, y + 11, 1, 3 + ((j * 7) % 5), hex(0x2a7a3a));
    }
  }

  // The sunken bay: pit, ramp, rim lights, gantry.
  {
    const pr = pit;
    sunkenBay(st, pr, Math.max(10, Math.round((ship.y - pr.y) * 0.5)), W / 2);
    // cradle and shadow
    const cy = ship.y + Math.round(ship.h * 0.6);
    glow(s, ship.x + ship.w / 2, cy + 2, ship.w * 0.45, 6, INK, 0.8);
    box3(s, ship.x + Math.round(ship.w * 0.2), cy, 6, 6, p.metal);
    box3(s, ship.x + Math.round(ship.w * 0.75), cy, 6, 6, p.metal);
    // gantry
    const gy = Math.max(fy + 22, ship.y - Math.round(ship.h * 0.45));
    const lx0 = pr.x + 2, lx1 = pr.x + pr.w - 7;
    for (const lx of [lx0, lx1]) {
      rect(s, lx - 1, gy, 7, cy + 6 - gy, INK);
      rect(s, lx, gy, 5, cy + 6 - gy, p.metal);
      rect(s, lx, gy, 1, cy + 6 - gy, shade(p.metal, 1.3));
      for (let y = gy + 4; y < cy; y += 6) line(s, lx, y, lx + 4, y + 5, shade(p.metal, 0.6));
    }
    k.beam(s, lx0 - 2, lx1 + 7, gy - 5, 5);
    const rs = k.sign(s, pr.x + pr.w / 2, gy - 17, 'REPAIR', SIGN_C.repair, 'repair');
    rect(s, Math.round(pr.x + pr.w / 2) - 8, rs.y + rs.h, 1, gy - 5 - rs.y - rs.h, INK); rect(s, Math.round(pr.x + pr.w / 2) + 8, rs.y + rs.h, 1, gy - 5 - rs.y - rs.h, INK);
    st.blink(lx0 + 1, gy - 8, hex(0xffa040), 0.8, 0, 0.5, 3, 2);
    st.blink(lx1 + 1, gy - 8, hex(0xffa040), 0.8, 0.5, 0.5, 3, 2);
    const tw0 = lx0 + 8, tw1 = lx1 - 8;
    st.anim(1, (o, t) => {
      const q = (Math.sin(t * 0.21) + 1) / 2, x = Math.round(tw0 + (tw1 - tw0) * q);
      rect(o, x - 4, gy - 1, 9, 4, INK); rect(o, x - 3, gy, 7, 2, hex(0xe8b020));
      const drop = 6 + Math.round((Math.sin(t * 0.5) + 1) * 4);
      rect(o, x, gy + 3, 1, drop, INK);
      rect(o, x - 1, gy + 3 + drop, 3, 2, hex(0xb0b8c0));
    }, gy);
    st.spot('repair', pr.x, Math.min(rs.y, gy - 6) - 1, pr.w, cy + 4 - (Math.min(rs.y, gy - 6) - 1));
  }

  // Job board kiosk in the middle of the floor.
  {
    const kx = st.mx(Math.round(W * 0.43), 0), by = Math.round(fy + (B - fy) * 0.48);
    const kw = 30, kh = 34, top = by - kh;
    rect(s, kx - 2, top + 8, 4, kh - 8, INK); rect(s, kx - 1, top + 8, 2, kh - 8, p.metal);
    rect(s, kx - (kw >> 1) - 1, top + 5, kw + 2, 19, INK);
    rect(s, kx - (kw >> 1), top + 6, kw, 17, hex(0x6a4a2a));
    for (let i = 0; i < 9; i++) {
      const nx = kx - (kw >> 1) + 2 + ((rnd() * (kw - 7)) | 0), ny = top + 8 + ((rnd() * 10) | 0);
      rect(s, nx, ny, 4, 4, i & 1 ? WHITE : hex(0xe8d890)); put(s, nx + 1, ny, hex(0xd04a3a)); put(s, nx + 1, ny + 2, hex(0x403020));
    }
    k.sign(s, kx, top - 4, 'JOBS', SIGN_C.contracts, 'contracts');
    rect(s, kx - 5, by - 2, 11, 3, INK); rect(s, kx - 4, by - 2, 9, 2, p.trim);
    st.blink(kx - (kw >> 1) + 1, top + 7, SIGN_C.contracts, 0.7, 0.3, 0.5, 1, 1);
    st.lane(by + 2, kx - 18, kx + 18, 0, 4, 0, 1, 0.3);
    st.spot('contracts', kx - (kw >> 1) - 3, top - 6, kw + 6, kh + 9);
  }

  // Market stall cluster in front.
  {
    const mw = Math.max(80, Math.round(W * 0.32)), mx0 = st.mx(4, mw), base = B - 3;
    const n = mw > 120 ? 3 : 2, cw2 = Math.floor((mw - 4) / n);
    for (let i = 0; i < n; i++) {
      const x = mx0 + 2 + i * cw2, ww = cw2 - 4, y = base - 30 - (i & 1) * 4;
      const ac = [p.accent, hex(0xd04a3a), hex(0x4a7ad0), hex(0x4aa84a)][(i + st.variant) & 3];
      rect(f, x, y + 4, 2, base - y - 4, INK); rect(f, x + ww - 2, y + 4, 2, base - y - 4, INK);
      counter(f, x, base - 11, ww, 11, hex(0x9a6a3a), hex(0x5a3a20));
      for (let xx = x + 2; xx < x + ww - 3; xx += 4) { const gc = GOODS[(rnd() * GOODS.length) | 0]; rect(f, xx, base - 14, 3, 3, gc); put(f, xx, base - 14, shade(gc, 1.4)); }
      awning(f, x, y, ww, 6, ac, WHITE);
      if (i === 0) crates(f, x + ww - 10, base + 1, 2, hex(0x9a6a3a), rnd);
    }
    const sx = mx0 + 2 + Math.floor(n / 2) * cw2 + 6;
    steam(st, sx, base - 16, 34, hex(0xe8e8f0), 1, 2);
    const signX = mx0 + mw / 2;
    k.sign(f, signX, base - 46, 'MARKET', SIGN_C.market, 'market');
    // the hawker
    const hx = mx0 + 2 + cw2 - 2;
    st.anim(1, (o, t) => {
      sp.clear();
      walkerSprite(sp, st.race, 0, 1, 4, 6);
      const up = ((t * 2.2) | 0) & 1;
      sp.add(2, -9 - up * 2, skinOf(st.race, 4)); sp.add(2, -8 - up, skinOf(st.race, 4));
      sp.flush(o, hx, base - 13, -1, true);
    }, base - 13);
    st.spot('market', mx0, base - 48, mw, 46);
  }

  // People.
  st.lane(g3 - 1, 4, lz1 - 4, 0, 2, 0, 0.3);
  st.lane(g3 - 1, rz0 + 4, W - 4, 0, 2, 0, 0.3);
  st.lane(g2 - 1, 4, W - 4, 0, 4, 0, 0.2);
  st.lane(fy + 5, 0, W, 0, 5, 0, 0.1);
  const nearY = Math.round(fy + (B - fy) * 0.66);
  st.lane(nearY, st.mirror ? pit.x + pit.w + 4 : 4, st.mirror ? W - 4 : pit.x - 30, 1, 4, 0, 0.1, 0.4);

  // A warm lamp or two on the piers.
  k.lamp(s, lz1 + 2 + (cw >> 1), g3 + 6, st.blink, 6);
  k.lamp(s, rz0 - 2 - (cw >> 1), g3 + 6, st.blink, 6);
}


