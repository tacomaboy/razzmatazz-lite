/**
 * SHIPYARD: the view from a working gantry into the dry dock. An enormous
 * half-built hull fills the background (ribs bare at one end, plated at the
 * other) behind scaffolds with tiny welders and falling sparks, while crane
 * trolleys run along the top rail swinging plates into place. On the gantry:
 * the yard office with blueprints in its window, the lift down to the slip,
 * a stack of converted containers (hiring hall below, canteen above), the
 * chandler's counter in front, and the pilot's ship on a cradle with repair
 * arms off the end of the gantry.
 */
import { hex, mix, shade } from '../../../render/color';
import { HAZ, INK, RC, Sp, WHITE, bayer, box3, dgrad, disc, ell, glow, hash2, line, poly, put, rect, type Rect, type Surf } from '../kit';
import { Garb, walkerSprite } from '../actors';
import { barrel, bottles, cone, counter, crates, hazard, spaceView, sparks, steam, stool } from '../props';
import { SIGN_C, type Stage } from '../stage';

const sp = new Sp();

/** A corrugated shipping container front (w x h) with an opening for a counter or door. */
function container(s: Surf, x: number, y: number, w: number, h: number, c: number): void {
  rect(s, x - 1, y - 1, w + 2, h + 2, INK);
  for (let i = 0; i < w; i++) rect(s, x + i, y, 1, h, i % 3 === 0 ? shade(c, 0.75) : i % 3 === 1 ? c : shade(c, 1.1));
  rect(s, x, y, w, 2, shade(c, 1.25)); rect(s, x, y + h - 2, w, 2, shade(c, 0.6));
  rect(s, x, y, 2, h, shade(c, 0.85)); rect(s, x + w - 2, y, 2, h, shade(c, 0.6));
  for (const cx of [x + 1, x + w - 3]) for (const cy of [y + 1, y + h - 3]) rect(s, cx, cy, 2, 2, shade(c, 0.45));
}

export function buildShipyard(st: Stage): void {
  const { W, H, kit: k, p, rnd } = st;
  const s = st.bg, f = st.fore;
  const T = st.top, B = st.bot, U = B - T;
  const gd = Math.round(T + U * 0.58);
  const enclosed = st.variant !== 0;

  // The dock beyond: open space, or the dark vault of an enclosed dock.
  if (enclosed) {
    dgrad(s, 0, 0, W, gd, hex(0x07080e), mix(hex(0x10141c), p.dark, 0.4), 4);
    for (let y = 30; y < gd; y += 22) for (let x = (y * 7) % 30; x < W; x += 30) { put(s, x, y, shade(p.light, 0.5)); if (bayer(x, y) < 0.3) put(s, x + 1, y, shade(p.light, 0.35)); }
    for (let x = 0; x < W; x += 60) rect(s, x, 0, 3, gd, shade(p.metal, 0.3));
  } else {
    spaceView(st, true, true)(s, { x: 0, y: 0, w: W, h: gd });
  }

  // The hull on the slip: plated stern with its bridge tower, bare frames toward the bow.
  const dir = st.mirror ? -1 : 1;
  const hcx = Math.round(W * (0.5 - dir * 0.04)), hcy = Math.round(T + U * 0.25);
  const hl = Math.round(W * 0.5), hh = Math.round(U * 0.12);
  const hullC = mix(RC[st.race], hex(0x6a7280), 0.7);
  const inner = shade(p.dark, 0.35);
  const ribEnd = st.variant === 2 ? -0.05 : 0.2;
  const topAt = (t: number): number => hcy - hh * (t > 0.45 ? 1 - ((t - 0.45) / 0.55) ** 2 * 0.8 : 1);
  const botAt = (t: number): number => hcy + hh * 0.9 * (t > 0.2 ? 1 - ((t - 0.2) / 0.8) ** 1.5 : 1);
  for (let x = -hl; x <= hl; x++) {
    const t = (x / hl) * dir, sx = hcx + x;
    if (sx < 0 || sx >= W) continue;
    const top = Math.round(topAt(t)), bot = Math.round(botAt(t));
    if (bot <= top) continue;
    const plated = t < ribEnd;
    for (let y = top; y <= bot; y++) {
      const v = (y - top) / Math.max(1, bot - top);
      let c: number;
      if (plated) {
        const pu = Math.floor((x + 400) / 12), pv = Math.floor((y - top) / 8);
        const missing = t > ribEnd - 0.35 && hash2(pu, pv, 5) < 0.3;
        if (missing) c = ((x % 10 + 10) % 10) < 2 ? shade(p.metal, 0.8) : inner;
        else {
          c = v < 0.12 ? shade(hullC, 1.3) : v < 0.3 ? shade(hullC, 1.1) : v > 0.8 ? shade(hullC, 0.55) : v > 0.6 ? shade(hullC, 0.8) : hullC;
          if (((x + 400) % 12) === 0 || ((y - top) % 8) === 0) c = shade(c, 0.82);
          if (Math.abs(v - 0.42) < 0.05) c = shade(RC[st.race], v < 0.42 ? 1 : 0.8);
          if (v > 0.24 && v < 0.29 && ((x + 400) % 7) === 3) c = shade(p.light, 0.85);
        }
      } else {
        const rib = ((x % 10) + 10) % 10 < 2;
        c = rib ? (v < 0.5 ? shade(p.metal, 1.15) : shade(p.metal, 0.7)) : Math.abs(v - 0.33) < 0.03 || Math.abs(v - 0.66) < 0.03 ? shade(p.metal, 0.6) : bayer(sx, y) < 0.7 ? inner : shade(inner, 1.4);
      }
      put(s, sx, y, c);
    }
    put(s, sx, top - 1, INK); put(s, sx, bot + 1, INK); put(s, sx, bot + 2, INK);
  }
  {
    // bridge tower
    const t0 = -0.62, t1 = -0.32;
    const xa = hcx + Math.round(hl * t0 * dir), xb = hcx + Math.round(hl * t1 * dir);
    const x0 = Math.min(xa, xb), x1 = Math.max(xa, xb), top = Math.round(topAt(-0.5));
    for (let k2 = 0; k2 < 3; k2++) {
      const inset = k2 * Math.round((x1 - x0) * 0.16), y0 = top - (k2 + 1) * 6;
      rect(s, x0 + inset - 1, y0 - 1, x1 - x0 - 2 * inset + 2, 7, INK);
      rect(s, x0 + inset, y0, x1 - x0 - 2 * inset, 6, shade(hullC, 1.1 - k2 * 0.1));
      rect(s, x0 + inset, y0, x1 - x0 - 2 * inset, 1, shade(hullC, 1.35));
      for (let x = x0 + inset + 2; x < x1 - inset - 2; x += 3) put(s, x, y0 + 3, shade(p.light, 0.8));
    }
    rect(s, Math.round((x0 + x1) / 2), top - 26, 1, 8, INK);
    st.blink(Math.round((x0 + x1) / 2), top - 27, hex(0xff4a3a), 0.8, 0.2, 0.4);
  }
  {
    // engine bells at the stern
    const sx0 = hcx - dir * hl, ew = Math.round(hh * 0.45);
    for (let i = 0; i < 3; i++) {
      const eh = Math.round(hh * 0.5), ey = hcy - hh + Math.round(hh * 0.1) + i * Math.round(hh * 0.58);
      const ex = dir > 0 ? sx0 - ew : sx0;
      rect(s, ex - 1, ey - 1, ew + 2, eh + 2, INK);
      dgrad(s, ex, ey, ew, eh, shade(p.metal, 0.9), shade(p.metal, 0.45), 2);
      rect(s, dir > 0 ? ex : ex + ew - 2, ey + 2, 2, eh - 4, shade(hex(0x5a8ad8), 0.6));
    }
  }
  {
    // scaffolds around the open frames, with welders
    const xa = hcx + Math.round(hl * (ribEnd - 0.1) * dir), xb = hcx + Math.round(hl * 0.85 * dir);
    const x0 = Math.min(xa, xb), x1 = Math.max(xa, xb), y0 = Math.round(topAt(0.3)) - 8, y1 = gd;
    const sc = shade(p.metal, 0.6);
    for (let x = x0; x <= x1; x += 24) { rect(s, x - 1, y0, 3, y1 - y0, INK); rect(s, x, y0, 1, y1 - y0, sc); }
    for (let y = y0; y < y1; y += 16) { rect(s, x0, y - 1, x1 - x0, 3, INK); rect(s, x0, y, x1 - x0, 1, HAZ); }
    for (let i = 0; i < 6; i++) {
      const wx = x0 + 5 + ((rnd() * (x1 - x0 - 10)) | 0), wy = y0 + 16 * (1 + ((rnd() * Math.max(1, (y1 - y0) / 16 - 1)) | 0));
      rect(s, wx, wy - 4, 1, 3, i & 1 ? hex(0xf0c020) : hex(0xd07a2a)); put(s, wx, wy - 5, hex(0xf0c020));
      if (i < 4) sparks(st, wx + 1, wy - 3, 16 + ((rnd() * 20) | 0), hex(0xffd070), 0);
    }
  }
  // floodlights on the hull
  cone(s, Math.round(W * 0.08), T + 4, gd, W * 0.12, p.light, 0.18);
  cone(s, Math.round(W * 0.92), T + 4, gd, W * 0.12, p.light, 0.18);

  // Crane rail and travelling cranes carrying plates.
  rect(s, 0, T + 1, W, 5, INK); rect(s, 0, T + 2, W, 3, shade(p.metal, 0.7)); for (let x = 0; x < W; x += 8) rect(s, x, T + 2, 4, 3, HAZ);
  for (let i = 0; i < 2; i++) {
    const ph = rnd() * 50, spd = 3 + rnd() * 3, plateW = 16 + ((rnd() * 10) | 0);
    st.anim(0, (o, t) => {
      const span = W + 60, x = ((ph * 10 + t * spd * (i ? -1 : 1)) % span + span) % span - 30;
      const drop = 18 + Math.round((Math.sin(t * 0.3 + ph) + 1) * 14) + i * 10;
      const sw = Math.sin(t * 0.9 + ph) * 2;
      rect(o, Math.round(x) - 7, T + 5, 15, 5, INK); rect(o, Math.round(x) - 6, T + 6, 13, 3, HAZ);
      line(o, Math.round(x), T + 10, Math.round(x + sw), T + 10 + drop, INK);
      const py = T + 10 + drop, px = Math.round(x + sw);
      line(o, px, py, px - (plateW >> 1), py + 4, INK); line(o, px, py, px + (plateW >> 1), py + 4, INK);
      rect(o, px - (plateW >> 1) - 1, py + 4, plateW + 2, 5, INK); rect(o, px - (plateW >> 1), py + 5, plateW, 3, shade(hullC, 0.9)); rect(o, px - (plateW >> 1), py + 5, plateW, 1, shade(hullC, 1.3));
    });
  }

  // Gantry deck: railing at its far edge, plated floor toward us.
  k.floor(s, 0, W, gd, H, W / 2, gd - Math.round((H - gd) * 1.1), 1, 0.3);
  hazard(s, 0, gd, W, 3, 2);
  k.railing(s, 0, W, gd, 8);
  rect(s, 0, gd + 3, W, 1, INK);

  // Pilot's ship on a cradle off the end of the gantry.
  const sw = Math.max(100, Math.min(165, Math.round(W * 0.35))), shh = Math.round(sw / 2);
  const keel = Math.round(gd + Math.min(26, (B - gd) * 0.3));
  const ship: Rect = { x: st.mx(W - sw - 6, sw), y: keel - Math.round(shh * 0.6), w: sw, h: shh };
  st.ship = ship;
  {
    const cx0 = ship.x - 6, cw = sw + 12;
    rect(s, cx0 - 1, keel, cw + 2, 7, INK); rect(s, cx0, keel + 1, cw, 5, shade(p.metal, 0.8)); rect(s, cx0, keel + 1, cw, 1, shade(p.metal, 1.3));
    hazard(s, cx0, keel + 5, cw, 2, 2);
    for (const sx of [cx0 + 8, cx0 + cw - 12]) { rect(s, sx - 1, keel + 6, 5, B - keel, INK); rect(s, sx, keel + 6, 3, B - keel, shade(p.metal, 0.6)); }
    for (const sx of [ship.x + Math.round(sw * 0.25), ship.x + Math.round(sw * 0.7)]) box3(s, sx, keel - 4, 6, 4, p.metal);
    glow(s, ship.x + sw / 2, keel, sw * 0.45, 4, INK, 0.7);
    // repair arms
    for (const side of [0, 1]) {
      const bx = side ? cx0 + cw - 4 : cx0 + 4, by = keel + 2;
      const ex = ship.x + sw * (side ? 0.72 : 0.3), ey = ship.y - 4;
      const mx2 = (bx + ex) / 2 + (side ? 14 : -14), my2 = Math.min(by, ey) - 10;
      for (let o2 = -1; o2 <= 1; o2++) { line(s, bx + o2, by, mx2 + o2, my2, o2 ? INK : HAZ); line(s, mx2 + o2, my2, ex + o2, ey, o2 ? INK : HAZ); }
      disc(s, Math.round(mx2), Math.round(my2), 2, INK); disc(s, Math.round(mx2), Math.round(my2), 1, p.metal);
      rect(s, Math.round(ex) - 2, Math.round(ey), 5, 2, INK);
      sparks(st, Math.round(ex), Math.round(ey) + 3, 10, hex(0x9ad8ff), 2);
    }
    const rs = k.sign(s, ship.x + sw / 2, Math.max(T + 12, ship.y - Math.round(shh * 0.35) - 14), 'REPAIR', SIGN_C.repair, 'repair');
    st.spot('repair', ship.x - 6, rs.y - 1, sw + 12, keel + 8 - rs.y + 1);
  }

  // Left side: the yard office, the lift, the container stack.
  const L = st.mirror ? W - 4 : 4;
  const at = (x: number, w: number): number => (st.mirror ? L - x - w : L + x);
  const ow = Math.max(56, Math.round(W * 0.19)), lw = Math.max(30, Math.round(W * 0.08)), cw = Math.max(36, Math.round(W * 0.13));
  const base = gd + 24;
  {
    const ox = at(0, ow), oy = T + 8;
    rect(s, ox - 1, oy - 1, ow + 2, base - oy + 2, INK);
    k.wall(s, ox, oy, ow, base - oy, 0.2, 0.85);
    k.beam(s, ox - 2, ox + ow + 2, oy - 2, 4);
    const win: Rect = { x: ox + 4, y: oy + 14, w: ow - 8, h: Math.round((base - oy) * 0.42) };
    if (st.has.has('shipyard')) {
      k.window(s, st.glass, win, (o, r) => {
        dgrad(o, r.x, r.y, r.w, r.h, hex(0x0a2a5a), hex(0x1a4a8a), 3);
        for (let x = r.x + 2; x < r.x + r.w; x += 6) rect(o, x, r.y, 1, r.h, hex(0x2a5a9a));
        for (let y = r.y + 2; y < r.y + r.h; y += 6) rect(o, r.x, y, r.w, 1, hex(0x2a5a9a));
        const mx = r.x + r.w / 2, my = r.y + r.h / 2, bl = hex(0xd8ecff);
        line(o, mx - 15, my, mx + 9, my - 6, bl); line(o, mx - 15, my, mx + 9, my + 6, bl); line(o, mx + 9, my - 6, mx + 15, my, bl); line(o, mx + 9, my + 6, mx + 15, my, bl);
        for (let i = -10; i <= 6; i += 4) line(o, mx + i, my - 4, mx + i, my + 4, shade(bl, 0.7));
        ell(o, Math.round(mx - 6), Math.round(my), 3, 2, bl);
      }, null, 2);
      k.sign(s, ox + ow / 2, oy + 3, 'SHIPYARD', SIGN_C.shipyard, ow > 54 ? 'shipyard' : undefined);
      st.spot('shipyard', ox, oy, ow, win.y + win.h + 3 - oy);
    } else {
      k.window(s, st.glass, win, (o, r) => {
        dgrad(o, r.x, r.y, r.w, r.h, hex(0x10202a), hex(0x2a4a5a), 3);
        for (let i = 0; i < 3; i++) rect(o, r.x + 3 + i * 8, r.y + r.h - 6, 6, 4, hex(0x0a1a20));
        walk(o, r.x + Math.round(r.w * 0.6), r.y + r.h - 1, st.race, Garb.HardHat);
      }, null, 2);
      k.sign(s, ox + ow / 2, oy + 3, 'YARD CTRL', hex(0xb0c0d0));
    }
    const dr: Rect = { x: ox + (ow >> 1) - 7, y: base - 22, w: 14, h: 22 };
    k.door(s, dr);
  }
  {
    const lx = at(ow + 4, lw), top = T + 26;
    for (const px of [lx, lx + lw - 3]) { rect(s, px - 1, top, 5, base - top, INK); rect(s, px, top, 3, base - top, shade(p.metal, 0.75)); }
    for (let y = top; y < base - 26; y += 8) line(s, lx + 2, y, lx + lw - 3, y + 8, shade(p.metal, 0.5));
    rect(s, lx - 2, top - 3, lw + 4, 4, INK); rect(s, lx - 1, top - 2, lw + 2, 2, HAZ);
    const car: Rect = { x: lx + 2, y: base - 26, w: lw - 4, h: 26 };
    rect(s, car.x - 1, car.y - 1, car.w + 2, car.h + 1, INK); rect(s, car.x, car.y, car.w, car.h, shade(p.metal, 0.45));
    for (let x = car.x + 1; x < car.x + car.w - 1; x += 3) rect(s, x, car.y + 1, 1, car.h - 2, shade(p.metal, 0.75));
    const m = car.x + (car.w >> 1);
    for (let q = 0; q < 2; q++) { const cy = car.y + 13 + q * 4; line(s, m - 3, cy + 3, m, cy, SIGN_C.launch); line(s, m + 3, cy + 3, m, cy, SIGN_C.launch); }
    line(s, m, top, m, car.y - 1, INK);
    const sg = k.sign(s, lx + lw / 2, car.y - 12, 'LAUNCH', SIGN_C.launch);
    st.blink(car.x, car.y + 2, SIGN_C.launch, 1.2, 0, 0.5, 2, 2);
    st.spot('launch', Math.min(lx, sg.x), sg.y - 1, Math.max(lw, sg.w), base - sg.y + 1);
  }
  {
    const cx = at(ow + lw + 8, cw), chh = Math.max(26, Math.round(U * 0.12));
    const lo: Rect = { x: cx, y: base - chh, w: cw, h: chh }, hi: Rect = { x: cx, y: base - 2 * chh - 3, w: cw, h: chh };
    container(s, lo.x, lo.y, lo.w, lo.h, hex([0x3a6aa0, 0x2a7a5a, 0x8a3a2a][st.variant]));
    container(s, hi.x, hi.y, hi.w, hi.h, hex([0xc06a2a, 0xb08a2a, 0x3a6aa0][st.variant]));
    // hiring hall: open door and a notice board
    const dw = Math.round(cw * 0.36);
    rect(s, lo.x + 4, lo.y + 11, dw, lo.h - 11, hex(0x1a1408)); glow(s, lo.x + 4 + dw / 2, lo.y + lo.h - 4, dw, 8, p.light, 0.4);
    walk(s, lo.x + 4 + (dw >> 1), lo.y + lo.h - 1, (st.race + 3) % 9, Garb.HardHat);
    const nb: Rect = { x: lo.x + dw + 7, y: lo.y + 12, w: lo.w - dw - 11, h: lo.h - 15 };
    rect(s, nb.x - 1, nb.y - 1, nb.w + 2, nb.h + 2, INK); rect(s, nb.x, nb.y, nb.w, nb.h, hex(0x6a4a2a));
    for (let i = 0; i < 6; i++) rect(s, nb.x + 1 + ((rnd() * (nb.w - 4)) | 0), nb.y + 1 + ((rnd() * (nb.h - 4)) | 0), 3, 3, i & 1 ? WHITE : hex(0xe8d890));
    k.sign(s, lo.x + lo.w / 2, lo.y + 1, 'HIRING', SIGN_C.contracts, cw > 44 ? 'contracts' : undefined);
    // canteen: serving hatch with a striped shutter, steam
    const hw2 = lo.w - 8;
    rect(s, hi.x + 4, hi.y + 9, hw2, hi.h - 14, hex(0x3a1a10)); glow(s, hi.x + 4 + hw2 / 2, hi.y + hi.h - 6, hw2 * 0.6, 6, hex(0xff9a50), 0.5);
    bottles(s, hi.x + 5, hi.y + 14, hw2 - 2, rnd, hex(0x2a1008));
    for (let x = 0; x < hw2; x++) rect(s, hi.x + 4 + x, hi.y + 6, 1, 3, ((x >> 2) & 1) ? hex(0xd04a3a) : WHITE);
    counter(s, hi.x + 3, hi.y + hi.h - 6, hw2 + 2, 4, hex(0x9a6a3a), hex(0x5a3a20));
    steam(st, hi.x + hi.w - 6, hi.y - 1, 16, hex(0xe0e0e8), 0.8, 0);
    const sb = k.sign(s, hi.x + hi.w / 2, hi.y - 11, 'CANTEEN', SIGN_C.bar, cw > 48 ? 'bar' : undefined);
    // stair up to the canteen
    const stx = st.mirror ? lo.x - 8 : lo.x + lo.w + 1;
    for (let i = 0; i < 6; i++) rect(s, stx + (st.mirror ? 6 - i : i), base - 4 - i * Math.round(chh / 6), 3, 2, shade(p.metal, 0.9));
    st.spot('contracts', lo.x - 1, lo.y - 1, lo.w + 2, base - lo.y + 1);
    st.spot('bar', hi.x - 1, sb.y - 1, hi.w + 2, hi.y + hi.h - sb.y + 1);
    void sb;
  }

  // The armoury: a plated booth on the gantry deck in the gap between the container stack and
  // the ship's cradle (measured from the left edge, then mirrored; left out where the gap is too narrow).
  if (st.has.has('armory')) {
    const gapL = ow + lw + cw + 8 + 4 + 14, gapR = W - sw - 12 - 6, gw = gapR - gapL;
    if (gw >= 34) {
      const bw = Math.min(58, gw - 6), bhh = Math.max(34, Math.round(U * 0.17));
      const bx = st.mx(Math.round(gapL + (gw - bw) / 2), bw), by = base - bhh, red = hex(0xff6a4a);
      // hull plates bolted on a frame, with a hazard-striped lintel
      rect(s, bx - 1, by - 1, bw + 2, bhh + 2, INK);
      for (let y = 0; y < bhh; y++) for (let x = 0; x < bw; x++) {
        const pl = ((x / 14) | 0) + (y < bhh / 2 ? 0 : 1);
        put(s, bx + x, by + y, x % 14 === 0 || y === (bhh >> 1) ? INK : shade(shade(p.metal, 0.75), 0.9 + 0.2 * hash2(x >> 2, y >> 2, 11 + pl)));
      }
      for (let x = 3; x < bw; x += 14) { put(s, bx + x, by + 3, shade(p.metal, 1.4)); put(s, bx + x, by + bhh - 4, shade(p.metal, 1.4)); }
      hazard(s, bx, by, bw, 3, 2);
      // the hatch: red light, a rack of rifles, the armourer at the sill
      const hx = bx + 4, hy = by + 6, hw = bw - 8, hh = bhh - 14;
      rect(s, hx - 1, hy - 1, hw + 2, hh + 2, INK); rect(s, hx, hy, hw, hh, hex(0x1e0a08));
      glow(s, hx + hw / 2, hy + hh * 0.5, hw * 0.6, hh * 0.7, red, 0.45);
      for (let gx = hx + 2; gx < hx + hw - 8; gx += 4) { rect(s, gx, hy + 2, 1, hh - 6, shade(p.metal, 0.5)); rect(s, gx - 1, hy + hh - 7, 2, 4, hex(0x5a3a24)); }
      walk(s, hx + hw - 5, hy + hh - 1, st.race, Garb.HardHat);
      rect(s, hx - 2, hy + hh - 2, hw + 4, 3, INK); rect(s, hx - 1, hy + hh - 2, hw + 2, 1, shade(p.metal, 1.1));
      // a crate and a lamp post at the foot
      crates(s, st.mirror ? bx - 10 : bx + bw + 2, base - 1, 1, hex(0x9a6a3a), rnd);
      const sg = k.sign(s, bx + bw / 2, by - 16, 'ARMOURY', SIGN_C.armory, bw > 46 ? 'armory' : undefined);
      st.blink(bx + 2, by + 4, red, 1.1, 0.2, 0.5, 2, 2); st.blink(bx + bw - 3, by + 4, red, 1.1, 0.7, 0.5, 2, 2);
      st.spot('armory', Math.min(bx, sg.x), sg.y - 1, Math.max(bw, sg.w), base - sg.y + 1);
    }
  }

  // The chandler's counter in front.
  {
    const mw = Math.max(80, Math.round(W * 0.3)), mx0 = st.mx(6, mw), cb = B - 3;
    for (let i = 0; i < 2; i++) {
      const rx = mx0 + 4 + i * Math.round(mw * 0.5);
      rect(f, rx - 1, cb - 34, Math.round(mw * 0.42) + 2, 22, INK); rect(f, rx, cb - 33, Math.round(mw * 0.42), 20, shade(p.metal, 0.5));
      for (let y = cb - 30; y < cb - 14; y += 6) { rect(f, rx, y, Math.round(mw * 0.42), 1, shade(p.metal, 0.8)); for (let x = rx + 1; x < rx + Math.round(mw * 0.42) - 2; x += 4) box3(f, x, y - 3, 3, 3, [hex(0x8a8a98), hex(0xd08030), hex(0x4a7ad0), hex(0x9a6a3a)][(x + y) & 3]); }
    }
    counter(f, mx0, cb - 12, mw, 12, hex(0x9aa2ae), shade(p.metal, 0.6));
    crates(f, mx0 + mw - 18, cb - 11, 2, hex(0x9a6a3a), rnd);
    barrel(f, mx0 + 4, cb - 11, hex(0x8a3a2a));
    const sg = k.sign(f, mx0 + mw / 2, cb - 46, 'CHANDLER', SIGN_C.market, 'market');
    st.spot('market', mx0, sg.y - 1, mw, cb - sg.y + 1);
  }

  // Dockers on the gantry.
  st.lane(base + 3, 6, ship.x - 8 > 20 && !st.mirror ? ship.x - 8 : W - 6, 0, 4, Garb.HardHat, 0.2, 0.7);
  st.lane(Math.round(base + (B - base) * 0.5), st.mirror ? ship.x + ship.w + 4 : st.mx(6, 0) + 10, st.mirror ? W - 8 : ship.x - 10, 1, 2, Garb.HardHat, 0.3, 0.7);
  for (let i = 0; i < 2; i++) k.lamp(s, Math.round(W * (0.35 + i * 0.3)), T + 6, st.blink, 6);
  void hash2; void poly; void stool;
}

function walk(s: Surf, x: number, by: number, race: number, garb: number): void {
  sp.clear(); walkerSprite(sp, race, 0, 0, 5, garb); sp.flush(s, x, by, 1, true);
}
