/**
 * MINING PLATFORM: a hangar hewn out of an asteroid. Raw rock with strata and
 * ore veins frames everything; the cavern's back face holds the canteen dug
 * into the rock, the launch tunnel and the hangar door, with a drill rig
 * boring into the face beside them. A conveyor hauls ore up into a shaft,
 * carts run the rails, floodlamps on the race's props throw dusty light.
 * In front: the company store shack, the shift board on its timber frame,
 * and the pilot's ship on a plated pad by a scaffold tower (REPAIR).
 */
import { hex, mix, shade } from '../../../render/color';
import { HAZ, INK, WHITE, bayer, box3, disc, glow, hash2, line, put, rect, tint, type Rect } from '../kit';
import { Garb } from '../actors';
import { bottles, cone, counter, crates, figure, hazard, sitter, sparks, stool } from '../props';
import { SIGN_C, type Stage } from '../stage';

/** Smooth value noise in 0..1. */
function vnoise(x: number, y: number, s: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** Rock face pixel: strata bands, cracks and ore veins; `lit` sets the brightness. */
function rockPix(x: number, y: number, base: number, ore: number, lit: number, seed: number): number {
  const n = vnoise(x * 0.06, y * 0.06, seed), n2 = vnoise(x * 0.2, y * 0.2, seed + 1);
  const band = Math.floor((y + n * 14 + x * 0.12) / 7);
  let f = lit * (0.82 + 0.18 * ((band * 7) % 3) / 2) * (0.85 + n2 * 0.3);
  const vein = Math.abs(vnoise(x * 0.04, y * 0.09, seed + 2) - 0.5);
  if (vein < 0.008 && vnoise(x * 0.03, y * 0.03, seed + 4) > 0.55) return shade(ore, 0.5 + lit * 0.4);
  if (n2 > 0.78 && ((x + y) & 1)) f *= 0.7;
  if (Math.abs(n - 0.5) < 0.012) f *= 0.55;
  return shade(base, Math.max(0.2, Math.min(1.4, f + (bayer(x, y) - 0.5) * 0.08)));
}

export function buildMining(st: Stage): void {
  const { W, H, kit: k, p, rnd } = st;
  const s = st.bg, f = st.fore;
  const T = st.top, B = st.bot, U = B - T;
  const fy = Math.round(T + U * 0.55);
  const seed = (st.ctx.seed * 7) | 0;
  const rockC = mix(hex(0x6a5a4a), p.wall, 0.2);
  const ore = [hex(0xff9a40), hex(0x6ff3ff), hex(0xf2d36b)][st.variant];
  const L = (x: number, w: number): number => st.mx(Math.round(x), Math.round(w));

  // The cavern: lit near rock frames a darker back face.
  const roof = (x: number): number => T + U * 0.06 + ((Math.abs(x - W / 2) / (W / 2)) ** 2.2) * U * 0.42 + (vnoise(x * 0.05, 3, seed) - 0.5) * 16;
  const side = (y: number, left: boolean): number => (left ? 0 : W) + (left ? 1 : -1) * (W * 0.03 + vnoise(y * 0.06, left ? 5 : 9, seed) * W * 0.05);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const inCave = y > roof(x) && x > side(y, true) && x < side(y, false);
    if (!inCave) {
      const edge = Math.max(0, 1 - Math.min(Math.abs(y - roof(x)), Math.abs(x - side(y, true)), Math.abs(x - side(y, false))) / 10);
      s.color[y * W + x] = rockPix(x, y, rockC, ore, 0.62 + edge * 0.45, seed);
    } else if (y < fy) {
      s.color[y * W + x] = rockPix(x + 300, y, shade(rockC, 0.85), ore, 0.5 + 0.15 * (y - roof(x)) / Math.max(1, fy - roof(x)), seed + 5);
    }
  }
  for (let x = 0; x < W; x++) { const y = Math.round(roof(x)); put(s, x, y, INK); put(s, x, y + 1, shade(rockC, 0.4)); }
  // Floor: packed rock seen in perspective, the rails across it.
  for (let y = fy; y < H; y++) {
    const z = (H - fy) / Math.max(1, y - fy + 6);
    for (let x = 0; x < W; x++) {
      if (x <= side(y, true) || x >= side(y, false)) continue;
      const u = (x - W / 2) * z;
      s.color[y * W + x] = rockPix(Math.round(u + 600), Math.round(z * 30 + 400), shade(rockC, 0.8), ore, 0.55 + 0.3 * (y - fy) / (H - fy), seed + 9);
    }
  }
  rect(s, 0, fy, W, 1, shade(rockC, 0.35));
  const railY = fy + Math.round((B - fy) * 0.2);
  for (let x = 2; x < W; x += 6) rect(s, x, railY - 1, 3, 7, hex(0x4a3420));
  for (const ry of [railY, railY + 4]) { rect(s, 0, ry, W, 1, shade(p.metal, 1.2)); rect(s, 0, ry + 1, W, 1, INK); }

  // Race props holding up the roof, a timber crossbeam, floodlamps with dust in the light.
  for (const px of [0.12, 0.88]) {
    const x = Math.round(W * px) - 3, top = Math.round(roof(W * px)) - 4;
    k.column(s, x, top, fy + 2, 6, st.blink);
  }
  const tb = Math.round(roof(W * 0.12) + 4);
  rect(s, Math.round(W * 0.12) - 6, tb - 1, Math.round(W * 0.76) + 12, 6, INK);
  for (let x = Math.round(W * 0.12) - 5; x < Math.round(W * 0.88) + 6; x++) rect(s, x, tb, 1, 4, ((x * 3) % 11) < 2 ? hex(0x5a3a1c) : x % 2 ? hex(0x8a5a2c) : hex(0x7a4e26));
  rect(s, Math.round(W * 0.12) - 5, tb, Math.round(W * 0.76) + 10, 1, hex(0xa87a44));
  for (const lx of [0.25, 0.5, 0.75]) {
    const x = Math.round(W * lx);
    cone(s, x, tb + 8, fy + Math.round((B - fy) * 0.5), W * 0.09, p.light, 0.32);
    k.lamp(s, x, tb + 4, st.blink, 3);
    const ph = rnd() * 10;
    st.anim(2, (o, t) => {
      for (let i = 0; i < 6; i++) {
        const q = (t * 0.05 + i / 6 + ph) % 1, yy = tb + 14 + q * (fy - tb), xx = x + Math.sin(t * 0.7 + i * 2 + ph) * (4 + q * W * 0.06);
        put(o, Math.round(xx), Math.round(yy), mix(p.light, WHITE, 0.4));
      }
    });
  }

  // Back face: canteen dug into the rock, the launch tunnel, the hangar door, the drill rig.
  const bw = Math.max(46, Math.round(W * 0.16)), lw = Math.max(48, Math.round(W * 0.17)), yw = Math.max(36, Math.round(W * 0.12));
  const bx = L(W * 0.3, bw), lx = L(W * 0.48, lw), yx = L(W * 0.67, yw);
  {
    const bh = Math.round((fy - roof(bx + bw / 2)) * 0.62), r: Rect = { x: bx, y: fy - bh, w: bw, h: bh };
    glow(s, r.x + bw / 2, r.y + bh / 2, bw, bh, hex(0xff9a50), 0.4);
    k.opening(s, r, (o, q) => {
      for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) o.color[y * o.width + x] = rockPix(x, y, hex(0x5a3a28), ore, 0.55, seed + 3);
      glow(o, q.x + q.w / 2, q.y + q.h * 0.6, q.w * 0.6, q.h * 0.6, hex(0xffa050), 0.6);
      bottles(o, q.x + 4, q.y + Math.round(q.h * 0.42), q.w - 8, rnd, hex(0x5a3a1c));
      counter(o, q.x + 2, q.y + q.h - 9, q.w - 4, 9, hex(0x8a5a2c), hex(0x4a2e16));
      figure(o, q.x + (q.w >> 1), q.y + q.h - 9, st.race, 3, Garb.Apron);
      for (let x = q.x + 6; x < q.x + q.w - 4; x += 10) stool(o, x, q.y + q.h, hex(0x8a5a2c));
      sitter(o, q.x + 6, q.y + q.h - 1, (st.race + 2) % 9, 1, 1);
    }, 3, true, true);
    const sg = k.sign(s, bx + bw / 2, r.y - 11, 'CANTEEN', SIGN_C.bar, bw > 50 ? 'bar' : undefined);
    st.blink(sg.x + 1, sg.y + 1, SIGN_C.bar, 0.5, 0.3, 0.8, 1, 1);
    st.spot('bar', Math.min(bx, sg.x), sg.y - 1, Math.max(bw, sg.w), fy - sg.y + 1);
  }
  {
    const lh = Math.round((fy - roof(lx + lw / 2)) * 0.75), r: Rect = { x: lx, y: fy - lh, w: lw, h: lh };
    k.opening(s, r, (o, q) => {
      for (let y = q.y; y < q.y + q.h; y++) rect(o, q.x, y, q.w, 1, shade(hex(0x14141c), 0.6 + ((y - q.y) / q.h) * 0.5));
      for (let i = 1; i < 5; i++) { const inset = Math.round(q.w * 0.09 * i), yy = q.y + Math.round(q.h * 0.12 * i); rect(o, q.x + inset, yy, q.w - 2 * inset, 1, shade(p.metal, 0.5)); put(o, q.x + inset, yy + 1, hex(0xffd060)); put(o, q.x + q.w - inset - 1, yy + 1, hex(0xffd060)); }
      const m = q.x + (q.w >> 1);
      for (let c = 0; c < 2; c++) { const cy = q.y + q.h - 12 + c * 4; line(o, m - 5, cy + 3, m, cy, SIGN_C.launch); line(o, m + 5, cy + 3, m, cy, SIGN_C.launch); }
      hazard(o, q.x, q.y + q.h - 3, q.w, 3, 2);
    }, 3, true, true);
    k.sign(s, lx + lw / 2, r.y + 6, 'LAUNCH', SIGN_C.launch, 'launch');
    st.blink(lx + 3, r.y + lh - 8, hex(0xff4a3a), 1.2, 0, 0.5, 2, 2);
    st.blink(lx + lw - 5, r.y + lh - 8, hex(0xff4a3a), 1.2, 0.5, 0.5, 2, 2);
    st.spot('launch', lx, r.y, lw, lh + 1);
  }
  {
    const yh = Math.round((fy - roof(yx + yw / 2)) * 0.55), r: Rect = { x: yx, y: fy - yh, w: yw, h: yh };
    if (st.has.has('shipyard')) {
      k.door(s, r);
      const mx = r.x + r.w / 2, my = r.y + r.h * 0.55, hl = hex(0x8fe8ff);
      rect(s, r.x + 4, r.y + Math.round(r.h * 0.35), r.w - 8, Math.round(r.h * 0.4), hex(0x0a2a4a));
      line(s, mx - 10, my, mx + 6, my - 3, hl); line(s, mx - 10, my, mx + 6, my + 3, hl); line(s, mx + 6, my - 3, mx + 10, my, hl); line(s, mx + 6, my + 3, mx + 10, my, hl);
      const sg = k.sign(s, mx, r.y - 11, 'SHIPYARD', SIGN_C.shipyard, yw > 50 ? 'shipyard' : undefined);
      st.spot('shipyard', Math.min(r.x, sg.x), sg.y - 1, Math.max(yw, sg.w), fy - sg.y + 1);
    } else {
      for (let i = 0; i < 3; i++) box3(s, r.x + 2 + i * 11, fy - 8 - (i & 1) * 8, 10, 8, hex(0x6a5a3a));
    }
  }
  {
    // drill rig boring into the face
    const dx = L(W * 0.84, 0), dy = fy - Math.round(U * 0.1), dirx = st.mirror ? -1 : 1;
    box3(s, dx - 14, fy - 10, 28, 10, HAZ);
    for (let x = dx - 13; x < dx + 14; x += 4) rect(s, x, fy - 3, 2, 3, INK);
    rect(s, dx - 3, dy, 7, fy - 10 - dy, INK); rect(s, dx - 2, dy, 5, fy - 10 - dy, shade(p.metal, 0.8));
    const hx0 = dx + dirx * 4, hx1 = dx + dirx * Math.round(W * 0.07), len = Math.abs(hx1 - hx0);
    rect(s, Math.min(hx0, hx1), dy - 5, len, 11, INK);
    st.anim(1, (o, t) => {
      const ph = (t * 10) | 0;
      for (let i = 0; i < len; i++) {
        const x = Math.min(hx0, hx1) + i, rr = 4 - Math.round(((st.mirror ? len - i : i) / len) * 3);
        for (let j = -rr; j <= rr; j++) put(o, x, dy + j, ((i + j + ph) & 3) === 0 ? INK : j < 0 ? shade(p.metal, 1.2) : shade(p.metal, 0.75));
      }
      for (let i = 0; i < 8; i++) { const q = ((t * 0.8 + i / 8) % 1); put(o, hx1 + dirx * Math.round(2 + q * 6), dy - 6 - Math.round(q * 10) + ((i * 5) % 7), shade(rockC, 1.3)); }
    }, fy);
  }

  // Conveyor hauling ore up into a shaft.
  {
    const x0 = L(W * 0.28, 0), y0 = fy + 4, x1 = L(W * 0.04, 0), y1 = Math.round(roof(W * 0.04) + 18);
    const n = Math.hypot(x1 - x0, y1 - y0), nx = (y1 - y0) / n, ny = -(x1 - x0) / n;
    for (let j = -3; j <= 3; j++) line(s, x0 + nx * j, y0 + ny * j, x1 + nx * j, y1 + ny * j, Math.abs(j) === 3 ? INK : j < 0 ? shade(p.metal, 1.1) : shade(p.metal, 0.55));
    for (let q = 0.1; q < 1; q += 0.22) { const lx2 = x0 + (x1 - x0) * q, ly2 = y0 + (y1 - y0) * q; rect(s, Math.round(lx2) - 1, Math.round(ly2), 3, fy - Math.round(ly2), INK); rect(s, Math.round(lx2), Math.round(ly2), 1, fy - Math.round(ly2), shade(p.metal, 0.7)); }
    st.anim(1, (o, t) => {
      for (let i = 0; i < 14; i++) {
        const q = ((t * 0.06 + i / 14) % 1), x = x0 + (x1 - x0) * q - nx * 4, y = y0 + (y1 - y0) * q - ny * 4;
        rect(o, Math.round(x) - 1, Math.round(y) - 1, 3, 2, i % 4 === 0 ? ore : shade(rockC, 1.1)); put(o, Math.round(x) - 1, Math.round(y) - 2, INK);
      }
    }, fy);
  }

  // Ore carts on the rails.
  for (let i = 0; i < 2; i++) {
    const ph = rnd() * 400, spd = 9 + rnd() * 6;
    st.anim(1, (o, t) => {
      const span = W + 60, x = ((ph + t * spd * (i ? -1 : 1)) % span + span) % span - 30;
      for (let c = 0; c < 2; c++) {
        const cx = Math.round(x) + c * 20 * (i ? 1 : -1);
        rect(o, cx - 8, railY - 9, 17, 9, INK); rect(o, cx - 7, railY - 8, 15, 7, hex(0x6a5a48)); rect(o, cx - 7, railY - 8, 15, 1, shade(hex(0x6a5a48), 1.3));
        for (let q = 0; q < 6; q++) put(o, cx - 6 + q * 2 + (q & 1), railY - 10 - (q % 2), q % 3 === 0 ? ore : shade(rockC, 1.2));
        disc(o, cx - 4, railY + 1, 2, INK); disc(o, cx + 4, railY + 1, 2, INK);
      }
    }, railY);
  }

  // The pilot's ship on a plated pad by a scaffold tower.
  const sw = Math.max(100, Math.min(165, Math.round(W * 0.36))), shh = Math.round(sw / 2), keel = B - 11;
  const ship: Rect = { x: st.mx(W - sw - 10, sw), y: keel - Math.round(shh * 0.6), w: sw, h: shh };
  st.ship = ship;
  {
    const pr: Rect = { x: ship.x - 10, y: keel - 8, w: sw + 20, h: H - keel + 8 };
    for (let y = pr.y; y < H; y++) for (let x = pr.x; x < pr.x + pr.w; x++) put(s, x, y, k.floorPix(Math.round((x - (pr.x + pr.w / 2)) * 1.5), Math.round((y - pr.y) * 3)));
    tint(s, pr.x, pr.y, pr.w, H - pr.y, 0.62);
    for (let x = pr.x + 8; x < pr.x + pr.w; x += 16) rect(s, x, pr.y, 1, H - pr.y, INK);
    rect(s, pr.x - 1, pr.y - 1, pr.w + 2, 1, INK); hazard(s, pr.x, pr.y, pr.w, 2, 2);
    for (let x = pr.x + 4; x < pr.x + pr.w; x += 12) st.blink(x, pr.y + 3, hex(0xffd060), 1.3, x / pr.w, 0.3);
    glow(s, ship.x + sw / 2, keel, sw * 0.45, 4, INK, 0.8);
    const tx = st.mirror ? ship.x + sw + 2 : ship.x - 20, top = ship.y - Math.round(shh * 0.4);
    for (const px of [tx, tx + 14]) { rect(s, px - 1, top, 4, keel - top, INK); rect(s, px, top, 2, keel - top, hex(0x8a5a2c)); }
    for (let y = top + 4; y < keel; y += 10) { rect(s, tx, y, 16, 2, hex(0x7a4e26)); line(s, tx + 1, y + 2, tx + 14, y + 9, shade(p.metal, 0.6)); }
    figure(s, tx + 8, top + 14, st.race, 7, Garb.Miner);
    sparks(st, st.mirror ? ship.x + sw - 6 : ship.x + 6, ship.y + Math.round(shh * 0.3), 14, hex(0x9ad8ff), 2);
    const rs = k.sign(s, ship.x + sw / 2, Math.max(fy + 4, top - 12), 'REPAIR', SIGN_C.repair, 'repair');
    const x0 = Math.min(pr.x, tx - 2), x1 = Math.max(pr.x + pr.w, tx + 18);
    st.spot('repair', x0, rs.y - 1, x1 - x0, keel + 4 - rs.y + 1);
  }

  // Company store shack and the shift board in front.
  {
    const mw = Math.max(76, Math.round(W * 0.27)), mx0 = st.mx(6, mw), base = B - 3, top = base - 46;
    rect(f, mx0 - 1, top - 1, mw + 2, base - top + 2, INK);
    for (let x = mx0; x < mx0 + mw; x++) rect(f, x, top, 1, base - top, ((x - mx0) % 9) === 0 ? hex(0x3a2614) : (x & 1) ? hex(0x7a4e26) : hex(0x6a4420));
    rect(f, mx0 - 3, top - 4, mw + 6, 4, INK); rect(f, mx0 - 2, top - 3, mw + 4, 2, shade(p.metal, 0.7));
    const win: Rect = { x: mx0 + 6, y: top + 12, w: mw - 12, h: 18 };
    rect(f, win.x - 1, win.y - 1, win.w + 2, win.h + 2, INK); rect(f, win.x, win.y, win.w, win.h, hex(0x2a1a0e));
    glow(f, win.x + win.w / 2, win.y + win.h / 2, win.w * 0.6, win.h * 0.7, p.light, 0.5);
    for (let x = win.x + 2; x < win.x + win.w - 3; x += 5) box3(f, x, win.y + 10, 3, 3, [hex(0x8a8a98), hex(0xd08030), hex(0x4a7ad0), hex(0xc8b090)][(x >> 2) & 3]);
    figure(f, win.x + (win.w >> 1), win.y + win.h - 1, (st.race + 1) % 9, 2, Garb.Apron);
    counter(f, mx0 + 2, win.y + win.h, mw - 4, 6, hex(0x9a6a3a), hex(0x5a3a20));
    crates(f, mx0 + mw - 16, base, 2, hex(0x8a6a3a), rnd);
    const sg = k.sign(f, mx0 + mw / 2, top + 1, mw > 70 ? 'COMPANY STORE' : 'STORE', SIGN_C.market, mw > 84 ? 'market' : undefined);
    st.spot('market', mx0, Math.min(sg.y, top - 4) - 1, mw, base - Math.min(sg.y, top - 4) + 1);
  }
  {
    const bxc = st.mx(Math.round(W * 0.42), 0), base = B - 6, top = base - 40, bw2 = 32;
    for (const px of [bxc - (bw2 >> 1) - 2, bxc + (bw2 >> 1)]) { rect(s, px - 1, top - 4, 4, base - top + 4, INK); rect(s, px, top - 4, 2, base - top + 4, hex(0x8a5a2c)); }
    rect(s, bxc - (bw2 >> 1) - 5, top - 6, bw2 + 10, 4, INK); rect(s, bxc - (bw2 >> 1) - 4, top - 5, bw2 + 8, 2, hex(0x7a4e26));
    const bd: Rect = { x: bxc - (bw2 >> 1), y: top + 10, w: bw2, h: 20 };
    rect(s, bd.x - 1, bd.y - 1, bd.w + 2, bd.h + 2, INK); rect(s, bd.x, bd.y, bd.w, bd.h, hex(0x2a2a20));
    for (let r = 0; r < 4; r++) { rect(s, bd.x + 2, bd.y + 2 + r * 4, 2, 2, hex(0xe8e0c0)); rect(s, bd.x + 6, bd.y + 3 + r * 4, bd.w - 9 - ((r * 5) % 7), 1, shade(SIGN_C.contracts, 0.6)); }
    st.blink(bd.x + 2, bd.y + 2, SIGN_C.contracts, 0.6, 0.2, 0.5, 2, 2);
    const sg = k.sign(s, bxc, top - 1, 'SHIFTS', SIGN_C.contracts, 'contracts');
    st.lane(base + 1, bxc - 20, bxc + 20, 0, 3, Garb.Miner, 1, 0.6);
    st.spot('contracts', Math.min(bd.x - 6, sg.x), sg.y - 1, Math.max(bw2 + 12, sg.w), base + 2 - sg.y + 1);
  }

  // Miners.
  st.lane(fy + 4, W * 0.15, W * 0.85, 0, 4, Garb.Miner, 0.2, 0.6);
  st.lane(Math.round(railY + (B - railY) * 0.35), st.mirror ? ship.x + sw + 24 : W * 0.3, st.mirror ? W * 0.7 : ship.x - 26, 1, 2, Garb.Miner, 0.2, 0.6);
}
